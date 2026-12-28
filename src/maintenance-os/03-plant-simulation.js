const canvas = document.getElementById('sheet');
const mainCtx = canvas.getContext('2d', { alpha: false });
let ctx = mainCtx;
const el = id => document.getElementById(id);

let canvasScale = 1;
function syncCanvasSize(forceFull) {
    if (forceFull) {
        if (canvas.width !== W || canvas.height !== H) {
            canvas.width = W;
            canvas.height = H;
        }
        canvasScale = 1;
        return;
    }
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width || 980;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.min(W, Math.max(760, Math.round(cssW * dpr)));
    const targetH = Math.round((targetW * H) / W);
    if (Math.abs(canvas.width - targetW) > 16) {
        canvas.width = targetW;
        canvas.height = targetH;
    }
    canvasScale = canvas.width / W;
}

const params = {
    seed: 4271,
    get rooms()     { return +el('roomsCtl').value; },
    get age()       { return +el('ageCtl').value; },
    get day()       { return +el('dayCtl').value; },
    get horizon()   { return +el('horizonCtl').value; },
    get occupancy() { return +el('occCtl').value / 100; },
    get crew()      { return +el('crewCtl').value; },
    get pull()      { return el('pullCtl').checked; },
    get kanban()    { return +el('kanbanCtl').value; },
    get batch()     { return +el('batchCtl').value; },
    get smed()      { return +el('smedCtl').value; },
    get jidoka()    { return el('jidokaCtl').checked; },
    service: 'ALL',
    get showPM()    { return el('pmCtl').checked; },
    get showNames() { return el('namesCtl').checked; },
};

let focusKey = null;
let inspectCell = null;
let skuTestOverride = null;
let dcsTestRoom = null;

function pad(n, w) {
    return String(Math.max(0, Math.round(n))).padStart(w, '0');
}

function cutOne(r, L, minW, minH) {
    const canV = L.w >= minW * 2;
    const canH = L.h >= minH * 2;
    if (!canV && !canH) return null;
    let vertical = canV && (!canH || L.w >= L.h);
    if (canV && canH && r() < 0.18) vertical = !vertical;
    if (vertical && !canV) vertical = false;
    if (!vertical && !canH) vertical = true;
    const size = vertical ? L.w : L.h;
    const min = vertical ? minW : minH;
    let ratio = 0.36 + r() * 0.28;
    const lo = min / size, hi = 1 - lo;
    if (ratio < lo) ratio = lo;
    if (ratio > hi) ratio = hi;
    const cut = Math.max(min, Math.min(size - min, Math.round(size * ratio)));
    if (vertical) {
        return [
            { x: L.x, y: L.y, w: cut, h: L.h },
            { x: L.x + cut, y: L.y, w: L.w - cut, h: L.h },
        ];
    }
    return [
        { x: L.x, y: L.y, w: L.w, h: cut },
        { x: L.x, y: L.y + cut, w: L.w, h: L.h - cut },
    ];
}

function grow(r, roots, count, minW, minH) {
    const leaves = roots.map(x => ({ x: x.x, y: x.y, w: x.w, h: x.h }));
    let guard = 0;
    while (leaves.length < count && guard++ < 400) {
        let idx = -1, area = -1;
        for (let i = 0; i < leaves.length; i++) {
            const L = leaves[i];
            if ((L.w >= minW * 2 || L.h >= minH * 2) && L.w * L.h > area) {
                area = L.w * L.h;
                idx = i;
            }
        }
        if (idx < 0) break;
        const parts = cutOne(r, leaves[idx], minW, minH);
        if (!parts) break;
        leaves.splice(idx, 1, parts[0], parts[1]);
    }
    return leaves;
}

/* Recursive BSP wings around a circulation hall. */
function buildGeometry(seed, roomCount) {
    const r = mulberry32(seed >>> 0);
    const plan = PLAN;
    const vertical = r() < 0.5;
    /* A hall wide enough to carry four risers and a name, never a sliver. */
    const span = vertical ? plan.w : plan.h;
    const thick = Math.round(Math.min(span * 0.22, 168 + r() * 56));
    const t = 0.30 + r() * 0.40;
    let hall, wings;
    if (vertical) {
        const x = Math.round(plan.x + (plan.w - thick) * t);
        hall = { x, y: plan.y, w: thick, h: plan.h };
        wings = [
            { x: plan.x, y: plan.y, w: x - plan.x, h: plan.h },
            { x: x + thick, y: plan.y, w: plan.x + plan.w - (x + thick), h: plan.h },
        ];
    } else {
        const y = Math.round(plan.y + (plan.h - thick) * t);
        hall = { x: plan.x, y, w: plan.w, h: thick };
        wings = [
            { x: plan.x, y: plan.y, w: plan.w, h: y - plan.y },
            { x: plan.x, y: y + thick, w: plan.w, h: plan.y + plan.h - (y + thick) },
        ];
    }
    wings = wings.filter(w => w.w >= 180 && w.h >= 150);
    const rooms = grow(r, wings, Math.max(1, roomCount - 1), 168, 140);
    hall.fixed = true;
    rooms.push(hall);

    rooms.sort((a, b) => (a.y - b.y) || (a.x - b.x));
    rooms.forEach((rm, i) => { rm.n = i + 1; });

    hall.program = 'AISLE';
    hall.crit = 1;
    hall.aff = [0.34, 0.40, 0.12, 0.48];

    const cx = plan.x + plan.w / 2, cy = plan.y + plan.h / 2;
    let mech = null, best = Infinity;
    for (const rm of rooms) {
        if (rm === hall) continue;
        const d = (rm.x + rm.w / 2 - cx) ** 2 + (rm.y + rm.h / 2 - cy) ** 2;
        if (d < best) { best = d; mech = rm; }
    }
    if (mech) {
        mech.program = 'MECH';
        mech.crit = 5;
        mech.aff = [1, 1, 1, 1];
    }

    const deck = DECK.map(d => d.slice());
    rng.shuffle(mulberry32(mix(seed, 2)), deck);
    let k = 0;
    for (const rm of rooms) {
        if (rm.program) continue;
        const p = deck[k % deck.length];
        k++;
        rm.program = p[0];
        rm.crit = p[1];
        rm.aff = p[2];
    }

    doorTree(rooms, hall);
    const site = SITES[mulberry32(mix(seed, 1))() * SITES.length | 0];
    return { rooms, hall, site, vertical: hall.h >= hall.w };
}

function sharedEdge(a, b) {
    if (a.x + a.w === b.x || b.x + b.w === a.x) {
        const x = (a.x + a.w === b.x) ? a.x + a.w : a.x;
        const y1 = Math.max(a.y, b.y);
        const y2 = Math.min(a.y + a.h, b.y + b.h);
        if (y2 - y1 >= 40) return { x1: x, y1, x2: x, y2, vertical: true };
    }
    if (a.y + a.h === b.y || b.y + b.h === a.y) {
        const y = (a.y + a.h === b.y) ? a.y + a.h : a.y;
        const x1 = Math.max(a.x, b.x);
        const x2 = Math.min(a.x + a.w, b.x + b.w);
        if (x2 - x1 >= 40) return { x1, y1: y, x2, y2: y, vertical: false };
    }
    return null;
}

/* One door per room, on the BFS path back to the hall.
   Each child remembers its parent so services can follow the same tree. */
function doorTree(rooms, hall) {
    const n = rooms.length;
    const adj = Array.from({ length: n }, () => []);
    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            const e = sharedEdge(rooms[i], rooms[j]);
            if (!e) continue;
            adj[i].push({ j, e });
            adj[j].push({ j: i, e });
        }
    }
    const hallIdx = rooms.indexOf(hall);
    const seen = new Array(n).fill(false);
    const q = [hallIdx];
    seen[hallIdx] = true;
    hall.parent = null;
    hall.door = null;
    while (q.length) {
        const i = q.shift();
        for (const link of adj[i]) {
            if (seen[link.j]) continue;
            seen[link.j] = true;
            const child = rooms[link.j];
            child.parent = rooms[i];
            child.door = gapOf(link.e, child);
            q.push(link.j);
        }
    }
}

function gapOf(e, child) {
    let x1, y1, x2, y2, mx, my;
    if (e.vertical) {
        const len = e.y2 - e.y1;
        const g = Math.min(84, Math.max(42, len * 0.26));
        const mid = (e.y1 + e.y2) / 2;
        x1 = x2 = e.x1;
        y1 = mid - g / 2;
        y2 = mid + g / 2;
        mx = e.x1;
        my = mid;
    } else {
        const len = e.x2 - e.x1;
        const g = Math.min(84, Math.max(42, len * 0.26));
        const mid = (e.x1 + e.x2) / 2;
        y1 = y2 = e.y1;
        x1 = mid - g / 2;
        x2 = mid + g / 2;
        mx = mid;
        my = e.y1;
    }
    const dx = (child.x + child.w / 2) - mx;
    const dy = (child.y + child.h / 2) - my;
    const hyp = Math.hypot(dx, dy) || 1;
    return { x1, y1, x2, y2, mx, my, nx: dx / hyp, ny: dy / hyp };
}

/* Inverse CDF of a Weibull left-truncated at virtual age T.
   Residual is days after T. Kijima’s Type I repair returns the asset
   at REPAIR of the virtual age it failed at, so the next draw is
   longer than a brand-new life and shorter than no repair at all. */
const REPAIR = 0.72;

function weibullResidual(u, T, lambda, k) {
    const uu = Math.min(1 - 1e-12, Math.max(1e-12, u));
    const age = Math.max(T, 0);
    const Tk = Math.pow(age / lambda, k);
    const tk = Tk - Math.log(1 - uu);
    const t = lambda * Math.pow(Math.max(tk, 0), 1 / k);
    return t - age;
}

function buildDuty(seed, geom, p) {
    const T = p.age * 365;
    const load = 0.55 + 0.90 * p.occupancy;
    const ageFactor = 0.45 + Math.pow(p.age / 32, 1.15);
    const assets = [];
    for (const rm of geom.rooms) {
        for (let si = 0; si < SERVICES.length; si++) {
            const svc = SERVICES[si];
            const ar = mulberry32(mix(mix(seed, rm.n * 13 + 1), si + 5));
            const present = rm.program === 'MECH' || ar() < rm.aff[si];
            if (!present) continue;
            const lambda = svc.life / (load * ageFactor);
            /* Virtual age at the opening of the duty year. A fraction of
               the plant's age, so a repaired asset is worn but not new. */
            let vAge = T * (0.35 + 0.65 * ar());
            const failures = [];
            let clock = 0;
            for (let cycle = 0; cycle < 16 && clock < 420; cycle++) {
                const dt = weibullResidual(ar(), vAge, lambda, svc.k);
                if (!isFinite(dt) || dt < 1) break;
                clock += dt;
                if (clock >= 420) break;
                failures.push(clock);
                vAge = (vAge + dt) * REPAIR;
            }
            const phase = ar();
            assets.push({ rm, si, svc, failures, phase, crit: rm.crit });
        }
    }

    const visible = p.service === 'ALL'
        ? assets
        : assets.filter(a => a.svc.id === p.service);

    const origin = p.day - 1;
    const orders = [];
    for (const a of visible) {
        /* The soonest failure inside the horizon. Later cycles stay on
           the calendar and surface when the window reaches them. */
        let hit = null;
        let cycle = 0;
        for (let i = 0; i < a.failures.length; i++) {
            const due = a.failures[i] - origin;
            if (due < 0) continue;
            if (due < p.horizon) { hit = due; cycle = i; }
            break;
        }
        if (hit != null) {
            orders.push({
                kind: 'COR',
                days: hit,
                room: a.rm,
                svc: a.svc,
                crit: a.crit,
                wo: (mix(seed, a.rm.n * 17 + a.si + 1 + cycle * 97) % 800) + 100,
                key: a.rm.n + '-' + a.svc.id + '-' + cycle,
            });
        }
        if (p.showPM) {
            const every = a.svc.every;
            const pmAt = a.phase * every;
            const mod = ((pmAt - (origin % every)) % every + every) % every;
            if (mod < p.horizon) {
                orders.push({
                    kind: 'PM',
                    days: mod,
                    room: a.rm,
                    svc: a.svc,
                    crit: a.crit,
                    wo: null,
                    key: a.rm.n + '-' + a.svc.id + '-pm',
                    state: 'PM',
                });
            }
        }
    }

    const corrective = orders.filter(o => o.kind === 'COR');
    corrective.sort((a, b) => {
        const pa = a.crit / (1 + a.days);
        const pb = b.crit / (1 + b.days);
        if (pb !== pa) return pb - pa;
        return a.wo - b.wo;
    });
    const crewN = Math.min(p.crew, corrective.length);
    for (let i = 0; i < corrective.length; i++) {
        corrective[i].state = i < crewN ? 'CREW' : 'OPEN';
    }

    const census = SERVICES.map(svc => {
        const mine = orders.filter(o => o.svc.id === svc.id);
        return {
            id: svc.id,
            assets: assets.filter(a => a.svc.id === svc.id).length,
            open: mine.filter(o => o.state === 'OPEN').length,
            crew: mine.filter(o => o.state === 'CREW').length,
            pm: mine.filter(o => o.state === 'PM').length,
        };
    });

    return { assets: visible, orders, census };
}

const motion = { t: 0, year: 0 };

