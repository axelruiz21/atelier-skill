/* Serialized into the page before the application starts. */
export function installCapture() {
  const P = CanvasRenderingContext2D.prototype;
  const states = new WeakMap();
  let recording = null;
  let frozen = false;

  const originalRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => frozen ? 0 : originalRaf(callback);

  const box = (points) => {
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  };
  const intersect = (a, b) => {
    if (!a) return b ? { ...b } : null;
    if (!b) return { ...a };
    const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0);
    return { x0, y0, x1: Math.max(x0, Math.min(a.x1, b.x1)), y1: Math.max(y0, Math.min(a.y1, b.y1)) };
  };
  const area = b => b ? Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0) : 0;
  const contains = (b, x, y, tol = 0) => !!b && x >= b.x0 - tol && x <= b.x1 + tol && y >= b.y0 - tol && y <= b.y1 + tol;
  const center = b => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];

  function state(c) {
    let s = states.get(c);
    if (!s) {
      s = { clip: null, stack: [], path: null, current: null };
      states.set(c, s);
    }
    return s;
  }
  function point(c, x, y) {
    const t = c.getTransform();
    return [t.a * x + t.c * y + t.e, t.b * x + t.d * y + t.f];
  }
  function rect(c, x, y, w, h) {
    return box([point(c, x, y), point(c, x + w, y), point(c, x, y + h), point(c, x + w, y + h)]);
  }
  function addPath(c, points) {
    const s = state(c);
    const b = box(points);
    if (!s.path) s.path = b;
    else {
      s.path.x0 = Math.min(s.path.x0, b.x0);
      s.path.y0 = Math.min(s.path.y0, b.y0);
      s.path.x1 = Math.max(s.path.x1, b.x1);
      s.path.y1 = Math.max(s.path.y1, b.y1);
    }
  }
  function callers() {
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 24;
    const stack = new Error().stack || '';
    Error.stackTraceLimit = limit;
    return stack.split('\n').slice(1).map(line => {
      const m = line.match(/^\s*at (?:async )?(.+?) \(/);
      return m ? m[1] : '';
    }).filter(Boolean);
  }
  function enabled(c) {
    return recording && c.canvas && c.canvas.id === recording.canvasId;
  }
  function color(v) {
    if (typeof v === 'string') return v;
    if (v && v.__testGradient) return v.__testGradient;
    return v ? 'pattern' : '';
  }
  function emit(c, op, data = {}, withStack = false) {
    if (!enabled(c)) return null;
    const t = c.getTransform();
    const item = {
      op, ...data,
      clip: state(c).clip ? { ...state(c).clip } : null,
      scale: Math.sqrt(Math.abs(t.a * t.d - t.b * t.c)),
      alpha: c.globalAlpha,
    };
    if (withStack) item.stack = callers();
    recording.ops.push(item);
    return item;
  }
  function wrap(name, before, after) {
    const original = P[name];
    if (!original) return;
    P[name] = function (...args) {
      if (before) before.call(this, args);
      const result = original.apply(this, args);
      if (after) after.call(this, args, result);
      return result;
    };
  }

  wrap('save', function () {
    const s = state(this);
    s.stack.push(s.clip ? { ...s.clip } : null);
  });
  wrap('restore', function () {
    const s = state(this);
    if (s.stack.length) s.clip = s.stack.pop();
  });
  for (const property of ['width', 'height']) {
    const desc = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, property);
    Object.defineProperty(HTMLCanvasElement.prototype, property, {
      ...desc,
      set(value) {
        desc.set.call(this, value);
        const c = this.__cellTestContext;
        if (c) {
          const s = state(c);
          s.clip = null;
          s.stack = [];
          s.path = null;
        }
      },
    });
  }
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...args) {
    const c = getContext.apply(this, args);
    if (args[0] === '2d' && c) this.__cellTestContext = c;
    return c;
  };

  wrap('beginPath', function () {
    const s = state(this);
    s.path = null;
    s.current = null;
    s.segments = [];
  });
  wrap('moveTo', function ([x, y]) {
    const p = point(this, x, y);
    addPath(this, [p]);
    state(this).current = p;
  });
  wrap('lineTo', function ([x, y]) {
    const s = state(this), p = point(this, x, y);
    addPath(this, [p]);
    if (s.current) (s.segments ||= []).push([s.current, p]);
    s.current = p;
  });
  wrap('closePath', function () { /* bounds are unchanged */ });
  wrap('rect', function ([x, y, w, h]) {
    const b = rect(this, x, y, w, h);
    addPath(this, [[b.x0, b.y0], [b.x1, b.y1]]);
    state(this).current = point(this, x, y);
  });
  wrap('roundRect', function ([x, y, w, h]) {
    const b = rect(this, x, y, w, h);
    addPath(this, [[b.x0, b.y0], [b.x1, b.y1]]);
  });
  wrap('quadraticCurveTo', function ([a, b, x, y]) {
    addPath(this, [point(this, a, b), point(this, x, y)]);
    state(this).current = point(this, x, y);
  });
  wrap('bezierCurveTo', function ([a, b, c, d, x, y]) {
    addPath(this, [point(this, a, b), point(this, c, d), point(this, x, y)]);
    state(this).current = point(this, x, y);
  });

  function curve(c, x, y, rx, ry, rotation, start, end, ccw) {
    let sweep = end - start;
    if (!ccw) {
      if (sweep >= Math.PI * 2) sweep = Math.PI * 2;
      else { sweep %= Math.PI * 2; if (sweep < 0) sweep += Math.PI * 2; }
    } else {
      if (-sweep >= Math.PI * 2) sweep = -Math.PI * 2;
      else { sweep %= Math.PI * 2; if (sweep > 0) sweep -= Math.PI * 2; }
    }
    const points = [];
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const a = start + sweep * i / n;
      const u = rx * Math.cos(a), v = ry * Math.sin(a);
      points.push(point(c, x + u * Math.cos(rotation) - v * Math.sin(rotation),
        y + u * Math.sin(rotation) + v * Math.cos(rotation)));
    }
    addPath(c, points);
    state(c).current = points[points.length - 1];
    return points;
  }
  wrap('arc', function ([x, y, r, start, end, ccw]) {
    const points = curve(this, x, y, r, r, 0, start, end, ccw);
    if (enabled(this)) {
      const dash = this.getLineDash();
      const full = Math.abs(end - start) >= Math.PI * 2 - 1e-6;
      emit(this, 'arc', {
        points, center: point(this, x, y), radius: r * Math.hypot(this.getTransform().a, this.getTransform().b),
        dash, full,
      }, !full && r > 10);
    }
  });
  wrap('ellipse', function ([x, y, rx, ry, rotation, start, end, ccw]) {
    const points = curve(this, x, y, rx, ry, rotation, start, end, ccw);
    emit(this, 'ellipse', { points });
  });
  wrap('arcTo', function ([x1, y1, x2, y2]) {
    addPath(this, [point(this, x1, y1), point(this, x2, y2)]);
    state(this).current = point(this, x2, y2);
  });
  wrap('clip', function (args) {
    const s = state(this);
    if (!(typeof Path2D !== 'undefined' && args[0] instanceof Path2D) && s.path) {
      s.clip = intersect(s.clip, s.path);
    }
  });

  for (const name of ['fillRect', 'strokeRect', 'clearRect']) {
    wrap(name, function ([x, y, w, h]) {
      if (!enabled(this)) return;
      const b = rect(this, x, y, w, h);
      emit(this, name, {
        box: b,
        points: [[b.x0, b.y0], [b.x1, b.y1]],
        color: color(name === 'strokeRect' ? this.strokeStyle : this.fillStyle),
      }, name === 'fillRect' && Math.abs(w * h) > 100);
    });
  }
  for (const name of ['fill', 'stroke']) {
    wrap(name, function () {
      if (!enabled(this)) return;
      const s = state(this);
      if (!s.path) return;
      const item = emit(this, name, {
        box: { ...s.path },
        points: [[s.path.x0, s.path.y0], [s.path.x1, s.path.y1]],
        color: color(name === 'stroke' ? this.strokeStyle : this.fillStyle),
        width: name === 'stroke' ? this.lineWidth * Math.hypot(this.getTransform().a, this.getTransform().b) : 0,
        dash: name === 'stroke' ? this.getLineDash() : [],
      });
      if (item && name === 'stroke' && s.segments?.length) {
        item.segments = s.segments.map(seg => seg.map(p => [...p]));
        // Dimension strokes begin with the measured span followed by end ticks.
        if (s.segments.length >= 3) {
          item.dimension = callers().some(fn => /dimension/i.test(fn));
        }
      }
    });
  }
  wrap('drawImage', function (args) {
    if (!enabled(this)) return;
    const image = args[0];
    let x, y, w, h;
    if (args.length === 3) [x, y, w, h] = [args[1], args[2], image.width, image.height];
    else if (args.length === 5) [, x, y, w, h] = args;
    else [, , , , , x, y, w, h] = args;
    const b = rect(this, x, y, w, h);
    emit(this, 'drawImage', { box: b, points: [[b.x0, b.y0], [b.x1, b.y1]] });
  });

  for (const name of ['fillText', 'strokeText']) {
    wrap(name, function ([value, x, y, maxWidth]) {
      if (!enabled(this)) return;
      const text = String(value);
      if (!text.trim()) return;
      const m = this.measureText(text);
      let l = -m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight;
      const top = -m.actualBoundingBoxAscent, bottom = m.actualBoundingBoxDescent;
      if (maxWidth !== undefined && m.width > maxWidth && m.width > 0) {
        const ratio = Math.max(0, maxWidth) / m.width;
        l *= ratio;
        r *= ratio;
      }
      const polygon = [
        point(this, x + l, y + top), point(this, x + r, y + top),
        point(this, x + r, y + bottom), point(this, x + l, y + bottom),
      ];
      emit(this, 'text', {
        text, polygon, box: box(polygon), anchor: point(this, x, y),
        color: color(name === 'fillText' ? this.fillStyle : this.strokeStyle),
      }, true);
    });
  }

  // Mark drawing components without changing application code. Stack traces also
  // work when a modular build keeps these functions inside a closure.
  function has(item, pattern) {
    return !!item.stack && item.stack.some(name => pattern.test(name));
  }

  function readGlobal(name) {
    try { return (0, eval)(name); } catch { return undefined; }
  }

  function freeze() {
    frozen = true;
    const fixed = Date.UTC(2026, 0, 15, 12, 0, 0);
    Date.now = () => fixed;
    Object.defineProperty(performance, 'now', { configurable: true, value: () => 1000 });
    const motion = readGlobal('motion');
    if (motion) motion.t = 1;
  }

  function visible(item) {
    if (!item.clip) return true;
    if (area(item.clip) <= 0) return false;
    const b = item.box;
    if (!b) return true;
    // Only discard content belonging to a completely clipped-out mobile view.
    return area(intersect(item.clip, b)) > 0;
  }

  function render(prog, scenario, options = {}) {
    const B = window.__maintBridge;
    const L = B.getLineState();
    const st = L.stations.find(s => s.gate && s.rm.program === prog);
    if (!st) throw new Error(`Station ${prog} is missing`);
    const m = L.machines.get(st.rm.n);
    m.mode = 'run';
    m.down = false;
    m.dcsHold = false;
    m.busy = Object.assign({}, m.busy || {}, { id: 1, sku: options.sku || 'A' });
    m.u = 0.60;
    if (scenario === 'carry') m.u = 0.32;
    if (scenario === 'idle') {
      m.mode = 'starve';
      m.busy = null;
      m.u = 0;
    }
    if (scenario === 'fault') {
      m.mode = 'down';
      m.down = true;
    }
    const previousFault = st.faultCode;
    if (scenario === 'fault') st.faultCode = 'TEST-001';
    else delete st.faultCode;

    B.setInspectCell(st.rm.n);
    const canvasId = options.mobile ? 'sheetStack' : 'sheet';
    recording = { canvasId, ops: [] };
    let ops;
    try {
      B.redraw2d();
      ops = recording.ops;
    } finally {
      recording = null;
      if (previousFault === undefined) delete st.faultCode;
      else st.faultCode = previousFault;
    }

    const tel = B.robotCellTelemetry(st, m);
    const canvas = document.getElementById(canvasId);
    const canvasBox = { x0: 0, y0: 0, x1: canvas.width, y1: canvas.height };

    // Reach envelopes identify the two views independently of page coordinates.
    const reachArcs = ops.filter(o => o.op === 'arc' && !o.full &&
      (has(o, /Reach|Annotations/i) || (o.dash && o.dash.length >= 2 && o.radius > 20)));

    const panels = [];
    const texts = ops.filter(o => o.op === 'text');

    // Prefer the clipping region used by the reach annotations.
    for (const label of texts) {
      if (!/^(OUTER|INNER)\b/i.test(label.text)) continue;
      if (!label.clip || area(label.clip) < 100) continue;
      const clip = label.clip;
      const existing = panels.find(p =>
        Math.abs(p.box.x0 - clip.x0) < 3 && Math.abs(p.box.y0 - clip.y0) < 3 &&
        Math.abs(p.box.x1 - clip.x1) < 3 && Math.abs(p.box.y1 - clip.y1) < 3);
      if (existing) continue;

      // A phone clips each pass to one view. Find the largest enclosing clip
      // containing this label among the drawing's reach operations.
      let panelBox = { ...clip };
      const backgrounds = ops.filter(o => o.op === 'drawImage' &&
        contains(o.box, ...label.anchor, 2) &&
        Math.abs(o.box.x0 - clip.x0) < 5 && Math.abs(o.box.y0 - clip.y0) < 5);
      if (backgrounds.length) {
        const bg = backgrounds[backgrounds.length - 1].box;
        panelBox = { x0: bg.x0, y0: bg.y0, x1: bg.x1, y1: Math.max(bg.y0, clip.y1) };
      }
      panels.push({ box: panelBox, clip: { ...clip }, scale: label.scale });
    }

    // Fallback for drawings whose reach labels have moved outside their clips.
    if (panels.length < 2) {
      for (const arc of reachArcs) {
        if (!arc.clip || area(arc.clip) < 1000) continue;
        const c = arc.clip;
        if (panels.some(p => area(intersect(p.box, c)) > 0.5 * Math.min(area(p.box), area(c)))) continue;
        if (!has(arc, /Reach|Annotations/i)) continue;
        panels.push({ box: { ...c }, clip: { ...c }, scale: arc.scale });
      }
    }

    panels.sort((a, b) => options.mobile ? a.box.y0 - b.box.y0 : a.box.x0 - b.box.x0);

    // Title blocks are identified by their field names and surrounding frame.
    const titles = [];
    for (const label of texts) {
      if (!/^STATION\b/i.test(label.text.trim()) || !visible(label)) continue;
      const index = ops.indexOf(label);
      const candidates = [];
      for (let i = 0; i < ops.length; i++) {
        const o = ops[i];
        if (!['fillRect', 'strokeRect'].includes(o.op)) continue;
        if (!contains(o.box, ...label.anchor, 1)) continue;
        const w = o.box.x1 - o.box.x0, h = o.box.y1 - o.box.y0;
        if (w < 80 || h < 20) continue;
        if (panels.some(p => area(intersect(p.box, o.box)) > area(p.box) * 0.5)) continue;
        const inside = texts.filter(t => visible(t) && contains(o.box, ...t.anchor, 1));
        const model = inside.some(t => /^(MODEL|ROBOT)\b/i.test(t.text.trim()));
        const process = inside.some(t => /^(PROCESS|STATUS|STATE)\b/i.test(t.text.trim()));
        if (model && process) candidates.push({ o, i, size: area(o.box) });
      }
      candidates.sort((a, b) => a.size - b.size || Math.abs(a.i - index) - Math.abs(b.i - index));
      if (!candidates.length) continue;
      const chosen = candidates[0].o;
      // Use the largest coincident frame so fill and border agree.
      let b = { ...chosen.box };
      for (const c of candidates) {
        if (Math.abs(c.o.box.x0 - b.x0) <= 3 && Math.abs(c.o.box.y0 - b.y0) <= 3 &&
            Math.abs(c.o.box.x1 - b.x1) <= 3 && Math.abs(c.o.box.y1 - b.y1) <= 3) {
          b = {
            x0: Math.min(b.x0, c.o.box.x0), y0: Math.min(b.y0, c.o.box.y0),
            x1: Math.max(b.x1, c.o.box.x1), y1: Math.max(b.y1, c.o.box.y1),
          };
        }
      }
      if (!titles.some(t => area(intersect(t.box, b)) > 0.8 * Math.min(area(t.box), area(b)))) {
        titles.push({ kind: 'title', box: b, labels: [] });
      }
    }

    const views = panels.map((p, i) => ({ kind: i === 0 ? 'elevation' : 'plan', ...p, labels: [] }));

    // Classify views by their content when possible.
    for (const v of views) {
      const local = texts.filter(t => visible(t) && contains(v.box, ...t.anchor));
      if (local.some(t => /^(FIX(?:TURE)?\s*(?:H|HEIGHT)|.*\bFIXTURE HEIGHT)\b/i.test(t.text))) v.kind = 'elevation';
      else if (local.some(t => /^(FIX(?:TURE)?\s*(?:D|DEPTH)|DCS\b)/i.test(t.text))) v.kind = 'plan';
    }

    const regions = [...views, ...titles];
    const unassigned = [];
    for (const t of texts) {
      const [cx, cy] = center(t.box);

      // Hidden duplicate phone views are clipped away entirely.
      if (t.clip && area(t.clip) === 0) continue;

      // Prefer the drawing that owns the label over the panel where an
      // escaped label happens to land.
      let region = null;
      const drawingLabel = has(t, /drawCellAnnotations|cellAnnotation|cellDimension|drawFanucArm|drawCellPart|drawCell.*Fixture|drawCell.*Hardware|drawCellRobotDetails/i) ||
        (has(t, /^drawRobotBay$/) && /^DCS\b/.test(t.text));
      if (t.clip && drawingLabel) {
        const candidates = views.filter(v => {
          const c = v.clip;
          return Math.abs(c.x0 - t.clip.x0) < 3 && Math.abs(c.y0 - t.clip.y0) < 3 &&
            Math.abs(c.x1 - t.clip.x1) < 3 && Math.abs(c.y1 - t.clip.y1) < 3;
        });
        if (candidates.length === 1) region = candidates[0];
      }
      if (!region) region = regions.find(r => contains(r.box, cx, cy));

      if (!region) {
        // Keep labels that escaped their own drawing or title block.
        const escaped = regions.find(r => {
          if (r.kind === 'title') return has(t, /TitleBlock|Title/i) &&
            contains(r.box, ...t.anchor, 30);
          return has(t, /drawCellAnnotations|cellAnnotation|cellDimension|drawFanucArm|drawCellPart|drawCell.*Fixture/i) &&
            contains(r.clip || r.box, ...t.anchor, 80) &&
            r.clip && t.clip && area(intersect(r.box, t.clip)) > 0;
        });
        if (escaped) {
          // Ignore the duplicate view rendered by the phone under a different clip.
          const own = t.clip;
          const ownVisible = own && area(intersect(own, escaped.box)) > 0;
          if (ownVisible || escaped.kind === 'title') region = escaped;
        }
      }
      if (!region) {
        if (has(t, /^(drawCellTitleBlock|drawCell.*Title.*)$/i) && visible(t)) unassigned.push(t.text);
        continue;
      }

      if (!visible(t)) {
        // A label fully outside the clip may still be a real overflow. Include it
        // when its clip corresponds to this panel.
        if (!(t.clip && region.kind !== 'title' &&
              Math.abs(t.clip.x0 - region.clip.x0) < 3 &&
              Math.abs(t.clip.y0 - region.clip.y0) < 3 &&
              Math.abs(t.clip.x1 - region.clip.x1) < 3)) continue;
      }
      region.labels.push({
        text: t.text, box: t.box, polygon: t.polygon, anchor: t.anchor,
        color: t.color, clip: t.clip,
      });
    }

    for (const v of views) {
      const inView = o => {
        if (o.clip && area(o.clip) === 0) return false;
        if (o.clip && area(intersect(o.clip, v.box)) === 0) return false;
        const b = o.box || (o.points ? box(o.points) : null);
        if (!b) return false;
        return area(intersect(b, v.box)) > 0 || contains(v.box, ...center(b));
      };
      v.arcs = reachArcs.filter(o => inView(o) && contains(v.box, ...o.center, 2))
        .map(o => ({ center: o.center, radius: o.radius, dash: o.dash,
          annotation: has(o, /Reach|Annotations/i) }));
      const annotated = v.arcs.filter(a => a.annotation);
      if (annotated.length) v.arcs = annotated;
      if (v.arcs.length) {
        const largest = v.arcs.reduce((a, b) => a.radius >= b.radius ? a : b);
        v.arcs = v.arcs.filter(a => Math.hypot(a.center[0] - largest.center[0],
          a.center[1] - largest.center[1]) < 1);
      }

      v.rects = ops.filter(o => o.op === 'fillRect' && inView(o))
        .map(o => ({ box: o.box, color: o.color, robot: has(o, /drawFanucArm|drawRobotBay/i) }));

      // Dimension lines are the first segment of each dimension stroke.
      v.dimensions = [];
      for (let i = 0; i < ops.length; i++) {
        const o = ops[i];
        if (o.op !== 'stroke' || !o.dimension || !inView(o)) continue;
        const [a, b] = o.segments[0];
        v.dimensions.push({ a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) / v.scale, index: i });
      }
      for (const label of v.labels) {
        if (!/\d\s*mm\b/i.test(label.text) || /^(INNER|OUTER)\b/i.test(label.text)) continue;
        const index = ops.findIndex(o => o.op === 'text' && o.text === label.text &&
          o.anchor[0] === label.anchor[0] && o.anchor[1] === label.anchor[1]);
        const previous = v.dimensions.filter(d => d.index < index).pop();
        if (previous) label.dimensionLength = previous.length;
      }
      v.rects = v.rects.filter(r => {
        const w = r.box.x1 - r.box.x0, h = r.box.y1 - r.box.y0;
        return w <= (v.box.x1 - v.box.x0) + 3 && h <= (v.box.y1 - v.box.y0) + 3;
      });
    }

    const physical = readGlobal('CELL_PHYSICAL_MM') ?? B.CELL_PHYSICAL_MM;
    const physicalFn = readGlobal('cellPhysicalDimensions') ?? B.cellPhysicalDimensions;
    let shared = null;
    if (physical || physicalFn) {
      shared = {
        table: physical ? physical[prog] ?? null : null,
        resolved: typeof physicalFn === 'function' ? physicalFn(prog) : null,
        hasTable: !!physical,
        hasFunction: typeof physicalFn === 'function',
      };
    }

    const result = {
      prog, scenario,
      station: st.rel ? st.rel.stnId : 'ST',
      telemetry: {
        model: tel.fam.key, reachMm: tel.fam.reachMm, axes: tel.fam.axes,
        down: tel.down, working: tel.working, holding: tel.holding, phase: tel.phase,
      },
      shared,
      faultColor: B.PAL.fault,
      canvas: canvasBox,
      views, titles, unassigned,
    };

    if (options.snapshot) {
      result.snapshot = {};
      const normalize = (v, p) => [
        +((p[0] - v.box.x0) / (v.box.x1 - v.box.x0)).toFixed(3),
        +((p[1] - v.box.y0) / (v.box.y1 - v.box.y0)).toFixed(3),
      ];
      for (const v of views) {
        const width = 64, height = 40;
        const out = document.createElement('canvas');
        out.width = width; out.height = height;
        const g = out.getContext('2d', { willReadFrequently: true });
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, width, height);
        g.drawImage(canvas, v.box.x0, v.box.y0, v.box.x1 - v.box.x0, v.box.y1 - v.box.y0,
          0, 0, width, height);
        const data = g.getImageData(0, 0, width, height).data;
        const rgb = new Uint8Array(width * height * 3);
        for (let i = 0; i < width * height; i++) {
          rgb[i * 3] = data[i * 4];
          rgb[i * 3 + 1] = data[i * 4 + 1];
          rgb[i * 3 + 2] = data[i * 4 + 2];
        }
        let binary = '';
        for (const value of rgb) binary += String.fromCharCode(value);

        // Record normalized geometry as well as pixels, retaining enough detail
        // to detect changes that a small thumbnail could miss.
        const geometry = [];
        for (const o of ops) {
          if (o.op === 'text') continue;
          if (o.clip && (area(o.clip) === 0 || area(intersect(o.clip, v.box)) === 0)) continue;
          const b = o.box || (o.points ? box(o.points) : null);
          if (!b || area(intersect(b, v.box)) === 0) continue;
          if (!o.clip && o.op !== 'drawImage') {
            // Borders surround the panel; ignore unrelated desktop content.
            if (!contains({ x0: v.box.x0 - 3, y0: v.box.y0 - 3, x1: v.box.x1 + 3, y1: v.box.y1 + 3 },
              b.x0, b.y0) ||
              !contains({ x0: v.box.x0 - 3, y0: v.box.y0 - 3, x1: v.box.x1 + 3, y1: v.box.y1 + 3 },
                b.x1, b.y1)) continue;
          }
          if (o.clip && area(intersect(o.clip, v.box)) < area(o.clip) * 0.5) continue;
          geometry.push([o.op, ...normalize(v, [b.x0, b.y0]), ...normalize(v, [b.x1, b.y1]),
            o.color || '', o.dash ? o.dash.join(',') : '']);
        }
        result.snapshot[v.kind] = {
          aspect: +((v.box.x1 - v.box.x0) / (v.box.y1 - v.box.y0)).toFixed(3),
          labels: v.labels.map(l => [l.text, ...normalize(v, center(l.box))]),
          geometry,
          pixels: btoa(binary),
        };
      }
      result.snapshot.titles = titles.map(t => t.labels.map(l => l.text));
    }
    if (options.images) {
      result.images = {};
      for (const v of views) {
        const out = document.createElement('canvas');
        out.width = Math.max(1, Math.ceil(v.box.x1 - v.box.x0));
        out.height = Math.max(1, Math.ceil(v.box.y1 - v.box.y0));
        out.getContext('2d').drawImage(canvas, v.box.x0, v.box.y0, out.width, out.height,
          0, 0, out.width, out.height);
        result.images[v.kind] = out.toDataURL('image/png');
      }
    }
    return result;
  }

  window.__cellTest = { freeze, render };
}
