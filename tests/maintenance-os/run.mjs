#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { launchBrowser, sleep } from './browser.mjs';
import { installCapture } from './capture.mjs';
import { checkCell, checkShared } from './checks.mjs';
import { STATIONS } from './expected.mjs';
import { readSharedSource } from './shared.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const { values: args } = parseArgs({
  options: {
    browser: { type: 'string' },
    port: { type: 'string' },
    viewport: { type: 'string', default: 'all' },
    station: { type: 'string' },
    'update-baselines': { type: 'boolean', default: false },
    baseline: { type: 'string' },
    artifacts: { type: 'string' },
    report: { type: 'string' },
    'no-sandbox': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (args.help) {
  console.log(`Usage: node tests/maintenance-os/run.mjs [options]

  --browser <path>       Chrome/Chromium executable (or CHROME_PATH / CHROME_BIN)
  --port <number>        Local HTTP port; default 0 chooses a free port
  --viewport <name>      all, desktop, phone, or phone-small
  --station <name>       Run one station, for example METRO
  --update-baselines     Replace visual baselines for the selected cases
  --baseline <path>      Use another baseline JSON file
  --artifacts <dir>      Save rendered PNGs and actual visual snapshots
  --report <path>        Write a JSON report
  --no-sandbox           Disable Chrome sandbox (also MAINTENANCE_TEST_NO_SANDBOX=1)`);
  process.exit(0);
}

const viewports = {
  desktop: { width: 1960, height: 1400 },
  phone: { width: 412, height: 915, mobile: true },
  'phone-small': { width: 320, height: 700, mobile: true },
};
const selectedViewports = args.viewport === 'all' ? ['desktop', 'phone'] : [args.viewport];
if (selectedViewports.some(v => !viewports[v])) throw new Error(`Unknown viewport: ${args.viewport}`);
const stations = args.station ? [args.station.toUpperCase()] : Object.keys(STATIONS);
for (const s of stations) if (!STATIONS[s]) throw new Error(`Unknown station: ${s}`);
const port = Number(args.port ?? process.env.MAINTENANCE_TEST_PORT ?? 0);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`Invalid port: ${port}`);
const baselinePath = path.resolve(args.baseline || path.join(here, 'baselines.json'));
const baseline = fs.existsSync(baselinePath) ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : { version: 1, cases: {} };
const updated = structuredClone(baseline);
const carrying = new Set(['ROBOT', 'GANTRY', 'PACK', 'DOCK', 'KITT', 'ASRS', 'PRESS', 'CNC']);
const visualStations = new Set(['WELD', 'PAINT', 'METRO', 'DOCK']);

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff', '.woff2': 'font/woff2',
};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    const data = await fs.promises.readFile(file);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

let sourceCache;
function sharedSource() {
  if (sourceCache === undefined) sourceCache = readSharedSource(root);
  return sourceCache;
}

const results = [];
let browser;
let interrupted = false;

function record(name, failures) {
  const unique = [...new Map(failures.map(f => [f.category + ':' + f.message, f])).values()];
  results.push({ name, failures: unique });
  if (!unique.length) console.log(`PASS ${name}`);
  else {
    console.log(`FAIL ${name}`);
    for (const f of unique) console.log(`  [${f.category}] ${f.message}`);
  }
}

// Store normalized drawing bounds as signed 16-bit values for compact,
// tolerant comparisons of the actual geometry.
function encodeGeometry(geometry) {
  const buffer = Buffer.alloc(geometry.length * 8);
  geometry.forEach((g, i) => {
    for (let j = 0; j < 4; j++) {
      const value = Number.isFinite(g[j + 1]) ? Math.round(g[j + 1] * 2000) : 0;
      buffer.writeInt16LE(Math.max(-32768, Math.min(32767, value)), i * 8 + j * 2);
    }
  });
  return buffer.toString('base64');
}

function compactSnapshot(snapshot) {
  const out = {};
  for (const [view, data] of Object.entries(snapshot)) {
    if (view === 'titles') { out.titles = data; continue; }
    const counts = {};
    const colors = {};
    for (const g of data.geometry) {
      counts[g[0]] = (counts[g[0]] || 0) + 1;
      if (g[5]) colors[g[5]] = (colors[g[5]] || 0) + 1;
    }
    out[view] = {
      aspect: data.aspect,
      labels: data.labels,
      counts,
      colors: Object.fromEntries(Object.entries(colors).sort(([a], [b]) => a.localeCompare(b))),
      geometry: encodeGeometry(data.geometry),
      pixels: data.pixels,
    };
  }
  return out;
}

function compareSnapshot(expected, actual) {
  const failures = [];
  const fail = message => failures.push({ category: 'visual', message });
  if (!expected) {
    fail('missing visual baseline; run with --update-baselines to create it');
    return failures;
  }
  if (JSON.stringify(expected.titles) !== JSON.stringify(actual.titles)) {
    fail(`title blocks changed: expected ${JSON.stringify(expected.titles)}, got ${JSON.stringify(actual.titles)}`);
  }
  for (const view of ['elevation', 'plan']) {
    const a = expected[view], b = actual[view];
    if (!a || !b) { fail(`${view}: missing snapshot`); continue; }
    if (Math.abs(a.aspect - b.aspect) > 0.01) fail(`${view}: panel aspect ratio changed from ${a.aspect} to ${b.aspect}`);
    const at = a.labels.map(l => l[0]), bt = b.labels.map(l => l[0]);
    if (JSON.stringify(at) !== JSON.stringify(bt)) {
      fail(`${view}: labels changed: expected ${JSON.stringify(at)}, got ${JSON.stringify(bt)}`);
    } else {
      a.labels.forEach((label, i) => {
        if (Math.abs(label[1] - b.labels[i][1]) > 0.015 || Math.abs(label[2] - b.labels[i][2]) > 0.015) {
          fail(`${view}: label ${JSON.stringify(label[0])} moved`);
        }
      });
    }
    const pa = Buffer.from(a.pixels, 'base64'), pb = Buffer.from(b.pixels, 'base64');
    if (pa.length !== pb.length || !pa.length) {
      fail(`${view}: image fingerprint size changed`);
    } else {
      let changed = 0, total = 0;
      for (let i = 0; i < pa.length; i += 3) {
        const d = Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2]));
        total += d;
        if (d > 18) changed++;
      }
      const fraction = changed / (pa.length / 3);
      if (fraction > 0.025 || total / (pa.length / 3) > 3) {
        fail(`${view}: rendered image changed (${(fraction * 100).toFixed(1)}% of sampled pixels)`);
      }
    }
    const ga = Buffer.from(a.geometry || '', 'base64'), gb = Buffer.from(b.geometry || '', 'base64');
    if (ga.length !== gb.length) {
      fail(`${view}: drawing operation count changed from ${ga.length / 8} to ${gb.length / 8}`);
    } else {
      let changed = 0;
      for (let i = 0; i < ga.length; i += 8) {
        for (let j = 0; j < 8; j += 2) {
          if (Math.abs(ga.readInt16LE(i + j) - gb.readInt16LE(i + j)) > 20) {
            changed++;
            break;
          }
        }
      }
      if (changed > Math.max(2, ga.length / 8 * 0.01)) {
        fail(`${view}: ${changed} drawing operations changed geometry`);
      }
    }
    // Geometry counts and colors catch structural changes that a thumbnail may hide.
    for (const field of ['counts', 'colors']) {
      const keys = new Set([...Object.keys(a[field]), ...Object.keys(b[field])]);
      for (const key of keys) {
        const x = a[field][key] || 0, y = b[field][key] || 0;
        const tolerance = field === 'counts' ? Math.max(2, Math.ceil(x * 0.03)) : Math.max(2, Math.ceil(x * 0.05));
        if (Math.abs(x - y) > tolerance) fail(`${view}: ${field} ${key} changed from ${x} to ${y}`);
      }
    }
  }
  return failures;
}

async function runViewport(name, origin) {
  const viewport = viewports[name];
  const page = await browser.newPage(viewport, `(${installCapture.toString()})();`, origin);
  try {
    await page.goto(`${origin}/works/maintenance-os.html`);
    await page.waitFor(`document.readyState !== 'loading' && window.__maintBridge &&
      window.__maintBridge.getLineState() && window.__maintBridge.getView()`);
    await page.evaluate(async () => {
      const container = document.getElementById('canvas-container');
      if (container.classList.contains('is-3d')) document.getElementById('btnMode2d').click();
      const control = document.getElementById('roomsCtl');
      control.value = '20';
      control.dispatchEvent(new Event('input', { bubbles: true }));
      control.dispatchEvent(new Event('change', { bubbles: true }));
      await document.fonts.ready;
    });
    await sleep(300);
    const programs = await page.evaluate(() => {
      window.__cellTest.freeze();
      return [...new Set(window.__maintBridge.getLineState().stations.filter(s => s.gate).map(s => s.rm.program))].sort();
    });
    record(`${name}: station coverage`, JSON.stringify(programs) === JSON.stringify(Object.keys(STATIONS).sort())
      ? [] : [{ category: 'coverage', message: `unexpected station types: ${programs.join(', ')}` }]);

    let sharedReportedMissing = false;
    for (const prog of stations) {
      if (interrupted) break;
      const scenarios = ['normal', ...(carrying.has(prog) ? ['carry'] : []), 'idle', 'fault'];
      const rendered = {};
      for (const scenario of scenarios) {
        const visual = visualStations.has(prog) && ['normal', 'fault'].includes(scenario);
        const options = { mobile: !!viewport.mobile, snapshot: visual, images: visual && !!args.artifacts };
        const r = await page.evaluate((p, s, o) => window.__cellTest.render(p, s, o), prog, scenario, options);
        const failures = checkCell(r);
        if (!r.shared && scenario === 'normal') {
          const source = sharedSource();
          if (source) {
            r.shared = {
              table: source.table[prog] ?? null,
              encapsulated: true,
              hasFunction: source.hasFunction,
            };
          }
        }
        if (scenario === 'normal') {
          const shared = checkShared(r);
          if (!r.shared && sharedReportedMissing) {
            // Report a completely absent shared API once per viewport.
          } else failures.push(...shared);
          if (!r.shared) sharedReportedMissing = true;
        }
        record(`${name}: ${prog} ${scenario}`, failures);
        rendered[scenario] = r;

        if (visual) {
          const key = `${name}-${prog}-${scenario}`;
          const snapshot = compactSnapshot(r.snapshot);
          const repeated = await page.evaluate((p, s, o) => window.__cellTest.render(p, s, o),
            prog, scenario, { mobile: !!viewport.mobile, snapshot: true });
          const repeatFailures = compareSnapshot(snapshot, compactSnapshot(repeated.snapshot))
            .map(f => ({ category: 'determinism', message: f.message }));
          if (args['update-baselines']) {
            updated.cases[key] = snapshot;
            record(`${name}: ${prog} ${scenario} visual baseline update`, repeatFailures);
          } else {
            record(`${name}: ${prog} ${scenario} visual`, [...repeatFailures, ...compareSnapshot(baseline.cases[key], snapshot)]);
          }
          if (args.artifacts) {
            const dir = path.resolve(args.artifacts);
            fs.mkdirSync(dir, { recursive: true });
            for (const [view, url] of Object.entries(r.images)) {
              fs.writeFileSync(path.join(dir, `${key}-${view}.png`), Buffer.from(url.split(',')[1], 'base64'));
            }
            fs.writeFileSync(path.join(dir, `${key}.json`), JSON.stringify(snapshot, null, 2) + '\n');
          }
        }
      }
      if (visualStations.has(prog)) {
        const a = rendered.normal.snapshot, b = rendered.fault.snapshot;
        const failures = [];
        for (const view of ['elevation', 'plan']) {
          if (!a?.[view] || !b?.[view] || a[view].pixels === b[view].pixels) {
            failures.push({ category: 'visual', message: `${view}: normal and fault renderings are indistinguishable` });
          }
        }
        record(`${name}: ${prog} normal/fault distinction`, failures);
      }
    }
    record(`${name}: browser errors`, page.errors.map(message => ({ category: 'browser', message })));
  } finally {
    await page.close();
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    interrupted = true;
    process.exitCode = 1;
    Promise.resolve(browser?.close()).finally(() => process.exit(1));
  });
}

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await launchBrowser({ browser: args.browser, noSandbox: args['no-sandbox'] });
  for (const name of selectedViewports) await runViewport(name, origin);
  if (args['update-baselines'] && !interrupted) {
    updated.cases = Object.fromEntries(Object.entries(updated.cases).sort(([a], [b]) => a.localeCompare(b)));
    fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
    fs.writeFileSync(baselinePath, JSON.stringify(updated, null, 2) + '\n');
    console.log(`Updated visual baselines: ${baselinePath}`);
  }
} catch (error) {
  record('test runner', [{ category: 'runner', message: error.stack || String(error) }]);
} finally {
  try { await browser?.close(); }
  finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

const failed = results.filter(r => r.failures.length);
const categories = {};
for (const r of results) for (const f of r.failures) categories[f.category] = (categories[f.category] || 0) + 1;
console.log(`\n${results.length - failed.length}/${results.length} checks passed; ${failed.length} failed.`);
if (failed.length) console.log('Failures by category:', JSON.stringify(categories));
if (args.report) {
  fs.mkdirSync(path.dirname(path.resolve(args.report)), { recursive: true });
  fs.writeFileSync(path.resolve(args.report), JSON.stringify({ results, categories }, null, 2) + '\n');
}
if (failed.length || interrupted) process.exitCode = 1;
