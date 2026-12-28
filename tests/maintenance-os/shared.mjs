import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

// A modular build may keep the shared literal inside a closure.
// Read that literal from the generated HTML or its local scripts.
export function readSharedSource(root) {
  const htmlPath = path.join(root, 'works/maintenance-os.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const sources = [html];
  const seen = new Set([htmlPath]);

  function visit(file) {
    if (seen.has(file) || !file.startsWith(root + path.sep) || !fs.existsSync(file)) return;
    seen.add(file);
    const source = fs.readFileSync(file, 'utf8');
    sources.push(source);
    for (const m of source.matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      visit(path.resolve(path.dirname(file), m[1]));
    }
  }
  for (const m of html.matchAll(/<script\b[^>]*\bsrc=['"]([^'"]+)['"][^>]*>/gi)) {
    if (!/^(?:https?:)?\/\//.test(m[1])) {
      visit(m[1].startsWith('/') ? path.join(root, m[1]) : path.resolve(path.dirname(htmlPath), m[1]));
    }
  }

  for (const source of sources) {
    const match = /\b(?:const|let|var)\s+CELL_PHYSICAL_MM\s*=\s*(?:Object\.freeze\s*\(\s*)?\{/.exec(source);
    if (!match) continue;
    const start = match.index + match[0].length - 1;
    let depth = 0, quote = null, escaped = false, comment = null;
    for (let i = start; i < source.length; i++) {
      const c = source[i], next = source[i + 1];
      if (comment === 'line') { if (c === '\n') comment = null; continue; }
      if (comment === 'block') { if (c === '*' && next === '/') { comment = null; i++; } continue; }
      if (quote) {
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === quote) quote = null;
        continue;
      }
      if (c === '/' && next === '/') { comment = 'line'; i++; continue; }
      if (c === '/' && next === '*') { comment = 'block'; i++; continue; }
      if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
      if (c === '{') depth++;
      if (c === '}' && --depth === 0) {
        const table = vm.runInNewContext(`(${source.slice(start, i + 1)})`, Object.create(null), { timeout: 1000 });
        return { table, hasFunction: sources.some(s => /\b(?:function\s+cellPhysicalDimensions|cellPhysicalDimensions\s*=)/.test(s)) };
      }
    }
  }
  return null;
}
