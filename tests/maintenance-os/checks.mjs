import { ROBOTS, STATIONS } from './expected.mjs';

const near = (a, b, tolerance = 0.01) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance;
const fmt = b => `[${[b.x0, b.y0, b.x1, b.y1].map(v => v.toFixed(1)).join(', ')}]`;
const numbers = text => (text.match(/\d+(?:\.\d+)?/g) || []).map(Number);

export function polygonsOverlap(a, b, tolerance = 0.75) {
  for (const polygon of [a, b]) {
    for (let i = 0; i < polygon.length; i++) {
      const p = polygon[i], q = polygon[(i + 1) % polygon.length];
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (!length) continue;
      const axis = [-(q[1] - p[1]) / length, (q[0] - p[0]) / length];
      const project = points => points.map(v => v[0] * axis[0] + v[1] * axis[1]);
      const pa = project(a), pb = project(b);
      const overlap = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
      if (overlap <= tolerance) return false;
    }
  }
  return true;
}

function inside(inner, outer, tolerance = 1) {
  return inner.x0 >= outer.x0 - tolerance && inner.y0 >= outer.y0 - tolerance &&
    inner.x1 <= outer.x1 + tolerance && inner.y1 <= outer.y1 + tolerance;
}

function parseDimensions(view) {
  const result = {};
  for (const label of view.labels) {
    const text = label.text.trim();
    if (!/\bmm\b/i.test(text)) continue;
    const pair = text.match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*[×x]\s*(\d+(?:\.\d+)?)\s*mm/i);
    if (/^(PART|WORKPIECE)\b/i.test(text)) {
      if (pair) {
        result.width = { value: Number(pair[1]), label };
        result[view.kind === 'elevation' ? 'height' : 'depth'] = { value: Number(pair[2]), label };
      } else {
        const value = numbers(text)[0];
        if (/\b(W|WIDTH)\b/i.test(text)) result.width = { value, label };
        else if (/\b(H|HEIGHT)\b/i.test(text)) result.height = { value, label };
        else if (/\b(D|DEPTH)\b/i.test(text)) result.depth = { value, label };
      }
    } else if (/^(FIX(?:TURE)?)\b/i.test(text)) {
      if (/\b(H|HEIGHT)\b/i.test(text)) result.fixtureHeight = { value: numbers(text)[0], label };
      else if (/\b(D|DEPTH)\b/i.test(text)) result.fixtureDepth = { value: numbers(text)[0], label };
    } else if (/^INNER\b/i.test(text)) {
      result.inner = { value: numbers(text)[0], label };
    } else if (/^OUTER\b/i.test(text)) {
      result.outer = { value: numbers(text)[0], label };
    } else if (/^REACH\b/i.test(text)) {
      result.reach = { value: numbers(text)[0], label };
    }
  }
  return result;
}

export function checkCell(r) {
  const failures = [];
  const fail = (category, message) => failures.push({ category, message });
  const expect = (condition, category, message) => { if (!condition) fail(category, message); };
  const e = STATIONS[r.prog];

  expect(r.telemetry.model === e.model, 'robot',
    `telemetry selects ${r.telemetry.model}; expected ${e.model}`);
  expect(r.telemetry.reachMm === e.reach, 'robot',
    `telemetry reach is ${r.telemetry.reachMm}; expected ${e.reach} mm`);

  const kinds = r.views.map(v => v.kind).sort();
  expect(JSON.stringify(kinds) === JSON.stringify(['elevation', 'plan']), 'panels',
    `expected one visible elevation and one visible plan; found ${JSON.stringify(kinds)}`);

  expect(r.titles.length > 0, 'robot', 'no title block found');
  for (const title of r.titles) {
    const text = title.labels.map(l => l.text).join(' | ');
    const models = Object.keys(ROBOTS).filter(model => text.includes(model));
    expect(models.length === 1 && models[0] === e.model, 'robot',
      `title block models ${JSON.stringify(models)}; expected ${e.model}`);
    expect(new RegExp(`\\b${r.prog}\\b`).test(text) && text.includes(r.station), 'robot',
      `title block does not identify ${r.station} ${r.prog}: ${text}`);
    if (r.scenario === 'fault') {
      expect(/\bFAULT\b/i.test(text), 'state', `fault is missing from title block: ${text}`);
    } else {
      expect(!/\bFAULT\b/i.test(text), 'state', `unexpected fault in title block: ${text}`);
      if (r.scenario === 'normal') {
        expect(/\b(ACTIVE|RUNNING|WORKING|RUN)\b/i.test(text) || text.includes(r.telemetry.phase),
          'state', `normal operation is missing from title block: ${text}`);
      }
    }
  }
  for (const text of r.unassigned) fail('labels', `title label ${JSON.stringify(text)} is outside every title block`);

  if (r.scenario === 'fault') {
    expect(r.telemetry.down && !r.telemetry.working, 'state', 'fault did not stop the robot');
  } else if (r.scenario === 'normal') {
    expect(!r.telemetry.down && r.telemetry.working, 'state', 'robot is not performing normal work');
  } else if (r.scenario === 'carry') {
    expect(r.telemetry.holding, 'state', 'carrying scenario does not hold a part');
  }

  const parsed = {};
  for (const view of r.views) {
    const name = view.kind;
    const d = parsed[name] = parseDimensions(view);
    for (const label of view.labels) {
      const single = parseDimensions({ kind: name, labels: [label] });
      for (const [key, entry] of Object.entries(single)) {
        if (d[key] && entry.value !== d[key].value) {
          fail('dimensions', `${name}: conflicting ${key} labels ${JSON.stringify(label.text)} and ${JSON.stringify(d[key].label.text)}`);
        }
      }
    }
    const required = name === 'elevation'
      ? { width: e.part.width, height: e.part.height, fixtureHeight: e.fixture.height }
      : { width: e.part.width, depth: e.part.depth, fixtureDepth: e.fixture.depth };
    for (const [key, value] of Object.entries(required)) {
      if (!d[key]) fail('dimensions', `${name}: missing ${key} dimension`);
      else expect(d[key].value === value, 'dimensions',
        `${name}: ${key} is ${d[key].value} mm; expected ${value} mm (${d[key].label.text})`);
    }

    for (const key of ['outer', 'reach']) {
      expect(d[key]?.value === e.reach, 'robot',
        `${name}: ${key} label ${JSON.stringify(d[key]?.label.text ?? null)}; expected ${e.reach} mm`);
    }
    if (!d.inner) fail('robot', `${name}: missing inner reach label`);
    else {
      const publishedInner = {
        'R-2000iC/210F': 581,
        'M-710iC/50': 368,
        'M-410iC/185': 725,
        'P-250iB/15': 365,
        'LR Mate 200iD': 200
      }[e.model];
      if (publishedInner != null) {
        expect(d.inner.value === publishedInner && /\bFANUC\b/.test(d.inner.label.text), 'robot',
          `${name}: inner reach must show FANUC value ${publishedInner} mm: ${JSON.stringify(d.inner.label.text)}`);
      } else {
        expect(/EST|APPROX|≈|~|≃/i.test(d.inner.label.text), 'robot',
          `${name}: inner reach must be marked as estimated: ${JSON.stringify(d.inner.label.text)}`);
      }
      expect(d.inner.value > 0 && d.inner.value < e.reach, 'robot',
        `${name}: invalid inner reach ${d.inner.value} mm`);
    }

    const radii = view.arcs.map(a => a.radius / view.scale);
    const outer = radii.length ? Math.max(...radii) : NaN;
    const inner = radii.length ? Math.min(...radii) : NaN;
    expect(near(outer, e.reach * e.k, 0.6), 'scale',
      `${name}: outer reach is drawn at ${outer.toFixed(2)} units; expected ${(e.reach * e.k).toFixed(2)}`);
    if (d.inner) {
      expect(near(inner, d.inner.value * e.k, Math.max(0.6, e.k)), 'scale',
        `${name}: inner reach drawing (${inner.toFixed(2)}) disagrees with ${d.inner.label.text}`);
    }
    view.drawingScale = outer / e.reach;

    // The base plate is centered on the robot's horizontal origin in both views.
    const origin = view.arcs[0]?.center;
    const expectedWidth = (name === 'elevation' ? 64 : 36) * e.base;
    const base = origin && view.rects.find(rect => {
      const b = rect.box;
      const w = (b.x1 - b.x0) / view.scale, h = (b.y1 - b.y0) / view.scale;
      const centered = near((b.x0 + b.x1) / 2, origin[0], 1);
      const shape = name === 'elevation' ? near(h, 9, 0.5) : near(w, h, 0.5) &&
        near((b.y0 + b.y1) / 2, origin[1], 1);
      return centered && shape && near(w, expectedWidth, 0.6);
    });
    expect(!!base, 'robot', `${name}: drawn robot base does not match ${e.model}`);

    // Verify that the dimension lines themselves use the same physical scale.
    for (const key of ['width', 'fixtureHeight', 'fixtureDepth', 'reach']) {
      if (!d[key]) continue;
      if (r.scenario !== 'normal' && r.scenario !== 'fault' && key === 'width') continue;
      const label = d[key].label;
      if (!Number.isFinite(label.dimensionLength)) {
        fail('scale', `${name}: no dimension line found for ${JSON.stringify(label.text)}`);
        continue;
      }
      const measured = label.dimensionLength / e.k;
      expect(Math.abs(measured - d[key].value) <= Math.max(2, d[key].value * 0.015), 'scale',
        `${name}: ${JSON.stringify(label.text)} dimension line measures ${measured.toFixed(1)} mm at the common scale`);
    }

    if (r.scenario === 'fault') {
      expect(view.rects.some(rect => /rgba?\(/.test(rect.color) &&
        (rect.box.x1 - rect.box.x0) > (view.box.x1 - view.box.x0) * 0.7),
      'state', `${name}: fault overlay is missing`);
    }
  }

  if (parsed.elevation && parsed.plan) {
    const a = parsed.elevation, b = parsed.plan;
    for (const key of ['width', 'height', 'depth', 'fixtureHeight', 'fixtureDepth', 'inner', 'outer', 'reach']) {
      if (a[key] && b[key]) {
        expect(a[key].value === b[key].value, 'dimensions',
          `${key} differs: elevation ${a[key].value} mm, plan ${b[key].value} mm`);
      }
    }
    const [ev, pv] = ['elevation', 'plan'].map(k => r.views.find(v => v.kind === k));
    expect(near(ev.drawingScale, pv.drawingScale, 0.0001), 'scale',
      `elevation and plan scales differ: ${ev.drawingScale?.toFixed(5)} vs ${pv.drawingScale?.toFixed(5)} units/mm`);
  }

  const regions = [...r.views, ...r.titles];
  for (const region of regions) {
    expect(region.labels.length > 0, 'labels', `${region.kind}: no labels captured`);
    expect(inside(region.box, r.canvas, 1.5), 'labels', `${region.kind}: panel extends outside the canvas`);
    for (const label of region.labels) {
      expect(inside(label.box, region.box), 'labels',
        `${region.kind}: ${JSON.stringify(label.text)} ${fmt(label.box)} leaves panel ${fmt(region.box)}`);
      if (label.clip) {
        expect(inside(label.box, label.clip), 'labels',
          `${region.kind}: ${JSON.stringify(label.text)} ${fmt(label.box)} is clipped by ${fmt(label.clip)}`);
      }
    }
  }
  const all = regions.flatMap(region => region.labels.map(label => ({ ...label, region: region.kind })));
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      // Held parts can be redrawn over the tool; an identical repaint is one label.
      const identical = all[i].text === all[j].text &&
        all[i].polygon.every((p, n) => Math.abs(p[0] - all[j].polygon[n][0]) < 0.1 &&
          Math.abs(p[1] - all[j].polygon[n][1]) < 0.1);
      if (!identical && polygonsOverlap(all[i].polygon, all[j].polygon)) {
        fail('overlap', `${all[i].region}: ${JSON.stringify(all[i].text)} overlaps ${all[j].region}: ${JSON.stringify(all[j].text)}`);
      }
    }
  }
  return failures;
}

export function checkShared(r) {
  const failures = [];
  const e = STATIONS[r.prog];
  const add = message => failures.push({ category: 'shared', message });
  if (!r.shared) {
    add('CELL_PHYSICAL_MM and cellPhysicalDimensions(prog) are not available');
    return failures;
  }
  const entries = [['CELL_PHYSICAL_MM', r.shared.table]];
  if (!r.shared.encapsulated) entries.push(['cellPhysicalDimensions', r.shared.resolved]);
  else if (!r.shared.hasFunction) add('cellPhysicalDimensions(prog) is missing');
  for (const [name, data] of entries) {
    if (!data) { add(`${name} has no dimensions for ${r.prog}`); continue; }
    for (const group of ['part', 'fixture']) {
      for (const [key, value] of Object.entries(e[group])) {
        const actual = data[group]?.[key];
        if (!Number.isInteger(actual) || actual !== value) {
          add(`${name}.${r.prog}.${group}.${key} is ${actual}; expected ${value} mm`);
        }
      }
    }
  }
  return failures;
}
