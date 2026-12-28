const domCache = {};
function setTextCached(id, val) {
    if (domCache[id] === val) return;
    domCache[id] = val;
    const node = el(id);
    if (node) node.textContent = val;
}
function setWidthCached(id, pct) {
    const val = Math.round(pct) + '%';
    if (domCache[id] === val) return;
    domCache[id] = val;
    const node = el(id);
    if (node) node.style.width = val;
}

function syncBoard(mtr) {
    const m = mtr || lineMetrics();
    if (!el('gRate')) return;
    const demand = 60 / Math.max(0.1, m.takt);
    const jph = Math.round(m.perMin * 60);
    const targetJph = Math.round(demand * 60);
    const fpyPct = Math.max(0, Math.min(100, m.Q * 100));
    const bnSt = m.constraint && m.constraint.st;
    const bnId = bnSt && bnSt.rel ? (bnSt.rel.stnId + ' ' + bnSt.rm.program) : m.block;

    setTextCached('gDown', pad(Math.round(m.oee * 100), 2) + '%');
    const aPct = Math.round(m.A * 100), pPct = Math.round(m.P * 100), qPct = Math.round(m.Q * 100);
    setTextCached('gOeeA', pad(aPct, 2) + '%');
    setTextCached('gOeeP', pad(pPct, 2) + '%');
    setTextCached('gOeeQ', pad(qPct, 2) + '%');
    setWidthCached('gOeeABar', aPct);
    setWidthCached('gOeePBar', pPct);
    setWidthCached('gOeeQBar', qPct);

    const faultTag = (bnSt && (m.down || m.andon) && bnSt.faultCode) ? (' · ' + bnSt.faultCode) : '';
    const reason = m.down ? (faultTag || ' · fault') : (m.andon ? (faultTag || ' · andon') : (' · va ' + Math.round(m.vaRatio * 100) + '%'));
    setTextCached('gBlock', bnId.toLowerCase() + reason);

    setTextCached('gRate', fmtRate(m.perMin));
    setTextCached('gRateUnit', 'pcs / min');
    setTextCached('gJph', String(jph));
    setTextCached('gTargetJph', String(targetJph));

    setTextCached('gTakt', m.tauBn.toFixed(1) + 's');
    setTextCached('gTaktUnit', m.overTakt ? 'over takt · constrained' : 'within takt');
    setTextCached('gTaktVal', m.takt.toFixed(1) + 's');
    setTextCached('gBnId', bnSt && bnSt.rel ? bnSt.rel.stnId : m.block);

    setTextCached('gWip', fpyPct.toFixed(1) + '%');
    setTextCached('gWipUnit', 'first pass yield');
    setTextCached('gWipVal', pad(m.wip, 2) + (params.pull ? ('/' + params.kanban) : ''));
    setTextCached('gCtVal', Math.round(m.ct) + 's');

    setTextCached('placardLaw', 'A ' + pad(aPct, 2) + '%'
        + ' · P ' + pad(pPct, 2) + '%'
        + ' · Q ' + pad(qPct, 2) + '%'
        + ' · FPY ' + fpyPct.toFixed(1) + '%');

    setWidthCached('gRateBar', Math.min(100, demand ? (m.perMin / demand) * 100 : 0));
    setWidthCached('gTaktBar', Math.min(100, m.takt ? (m.tauBn / m.takt) * 100 : 0));
    setWidthCached('gWipBar', fpyPct);
    setWidthCached('gDownBar', Math.min(100, m.oee * 100));
    el('gTaktCard').classList.toggle('is-down', m.overTakt || m.down || m.andon);
    el('gDownCard').classList.toggle('is-down', m.down || m.andon || m.oee < 0.5);
    if (view) {
        const open = view.duty.orders.filter(o => o.state === 'OPEN').length;
        setTextCached('topMeta', view.geom.site
            + '  ·  Fanuc / S7-1517F / SEW / RFID / Atlas'
            + '  ·  Day ' + pad(params.day, 3)
            + '  ·  OEE ' + pad(Math.round(m.oee * 100), 2) + '%'
            + '  ·  ' + pad(open, 2) + ' Open · Sample Data');
    }
    if (activeWbTab === 'fanuc') syncAxisLive(m);
}

function stationX(i, n) {
    const x0 = 96, x1 = 1864;
    return x0 + (i + 0.5) * ((x1 - x0) / Math.max(1, n));
}

function activeRobotStation(gates, mtr) {
    if (!gates.length) return null;
    if (inspectCell != null) {
        const picked = gates.find(s => s.rm.n === inspectCell);
        if (picked) return picked;
    }
    const stopped = gates.find(s => {
        const m = lineState.machines.get(s.rm.n);
        return m && (m.down || m.mode === 'andon');
    });
    if (stopped) return stopped;
    if (mtr.constraint && mtr.constraint.st) return mtr.constraint.st;
    const robots = gates.filter(s => (CELL_TASK[s.rm.program] || {}).robot);
    return robots[0] || gates[0];
}

/* Detailed beveled SKU workpieces seated on dark-slate carrier pallets. */
function drawSkuPart(x, y, sz, sku, fault, outline) {
    drawSkuPartBody(x, y, sz, sku, fault);
    if (outline) {
        ctx.save();
        ctx.strokeStyle = fault ? PAL.fault : PAL.ink;
        ctx.lineWidth = outline;
        ctx.strokeRect(Math.round(x - sz / 2), Math.round(y - sz / 2), sz, sz);
        ctx.restore();
    }
}

function drawSkuPartBody(x, y, sz, sku, fault) {
    const half = sz / 2;
    const rx = Math.round(x - half);
    const ry = Math.round(y - half);

    /* Subtle cast shadow + dark carrier pallet edge */
    ctx.fillStyle = PAL.castShadow;
    ctx.fillRect(rx + 2, ry + 2, sz, sz);
    ctx.fillStyle = fault ? PAL.fault : PAL.shadow;
    ctx.fillRect(rx - 1, ry - 1, sz + 2, sz + 2);

    if (sku === 'B') {
        /* Machined brushed-steel frame with muted ochre inner insert */
        ctx.fillStyle = PAL.steelHi;
        ctx.fillRect(rx, ry, sz, sz);
        ctx.fillStyle = PAL.steelMid;
        ctx.fillRect(rx, ry + Math.round(sz * 0.65), sz, Math.ceil(sz * 0.35));
        const inset = Math.max(3, Math.round(sz * 0.24));
        ctx.fillStyle = fault ? PAL.fault : PAL.fanucMid;
        ctx.fillRect(rx + inset, ry + inset, sz - inset * 2, sz - inset * 2);
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 1;
        ctx.strokeRect(rx + 0.5, ry + 0.5, sz - 1, sz - 1);
    } else if (sku === 'C') {
        /* Angled cast housing: warm paper-steel face + slate diagonal flange */
        ctx.fillStyle = PAL.paper;
        ctx.fillRect(rx, ry, sz, sz);
        ctx.fillStyle = fault ? PAL.fault : PAL.slate;
        ctx.beginPath();
        ctx.moveTo(rx, ry + sz);
        ctx.lineTo(rx + sz, ry);
        ctx.lineTo(rx + sz, ry + sz);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 1;
        ctx.strokeRect(rx + 0.5, ry + 0.5, sz - 1, sz - 1);
    } else {
        /* SKU A: chamfered dark-slate billet with top-left warm highlight & brass boss */
        ctx.fillStyle = fault ? PAL.fault : PAL.slate;
        ctx.fillRect(rx, ry, sz, sz);
        ctx.fillStyle = fault ? '#c96256' : PAL.steelHi;
        ctx.fillRect(rx + 1, ry + 1, sz - 2, Math.max(2, Math.round(sz * 0.24)));
        ctx.fillStyle = fault ? PAL.paper : PAL.fanucHi;
        const b = Math.max(2, Math.round(sz * 0.22));
        ctx.fillRect(Math.round(x - b / 2), Math.round(y - b / 2) + 1, b, b);
    }
}

/* Value-hierarchy color theme for each robot state (active ochre, receded idle, terracotta fault). */
function armTheme(mode) {
    if (mode === 'down' || mode === 'andon') {
        return {
            hi: '#8b949d', mid: PAL.faultSlate, sh: '#4a525b',
            metalHi: '#9ea6ae', metalMid: '#5b636c', slate: '#333a42',
            line: PAL.fault, panel: 'rgba(163,50,38,0.45)',
            bolt: PAL.paper, cable: '#333a42', cableRib: '#6e767f',
            isFault: true, isIdle: false,
        };
    }
    if (mode === 'starve') {
        return {
            hi: PAL.idleHi, mid: PAL.idleMid, sh: PAL.idleSh,
            metalHi: '#d4d7da', metalMid: PAL.idleSlate, slate: '#989fa6',
            line: PAL.idleLine, panel: 'rgba(120,126,132,0.38)',
            bolt: PAL.paper, cable: '#a2a7ad', cableRib: '#c5c9cd',
            isFault: false, isIdle: true,
        };
    }
    return {
        hi: PAL.fanucHi, mid: PAL.fanucMid, sh: PAL.fanucSh,
        metalHi: PAL.steelHi, metalMid: PAL.steelMid, slate: PAL.slate,
        line: PAL.ink, panel: 'rgba(36,32,24,0.42)',
        bolt: PAL.steelHi, cable: PAL.shadow, cableRib: '#555e68',
        isFault: false, isIdle: false,
    };
}

/* Corrugated flexible dress-pack conduit bundle with live secondary sway. */
function drawDressPack(x0, y0, cpx, cpy, x1, y1, width, theme, outline) {
    ctx.save();
    ctx.globalAlpha *= 0.48;
    ctx.lineCap = 'round';
    const path = () => {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cpx, cpy, x1, y1);
    };
    if (outline) {
        ctx.strokeStyle = theme.line;
        path();
        strokeCellBody(width, outline * 2);
        ctx.strokeStyle = theme.isIdle ? PAL.idleHi : (theme.isFault ? PAL.faultSlate : PAL.steelMid);
        path();
        strokeCellBody(width);
        ctx.strokeStyle = theme.isIdle ? PAL.idleLine : PAL.slate;
    } else {
        ctx.strokeStyle = theme.cable;
        path();
        strokeCellBody(width);
        ctx.strokeStyle = theme.cableRib;
    }

    /* Corrugated conduit ribbing highlight */
    ctx.lineWidth = Math.max(1, width * 0.52);
    ctx.setLineDash([Math.max(1.5, width * 0.45), Math.max(2, width * 0.65)]);
    path();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
}

/* Machined AC servo motor cap with top-left highlight and concentric bolt circle. */
function drawMotorCap(cx, cy, r, theme, isCell) {
    ctx.fillStyle = theme.slate;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    /* Warm upper-left lit bevel crescent */
    ctx.strokeStyle = theme.metalHi;
    ctx.lineWidth = isCell ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, r - (isCell ? 1.6 : 1), Math.PI * 0.9, Math.PI * 1.65);
    ctx.stroke();

    /* Outer housing ring */
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = isCell ? 1.6 : 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    /* Inner flange + bolt dots */
    ctx.fillStyle = theme.metalMid;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.line;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.1, r * 0.2), 0, Math.PI * 2);
    ctx.fill();

    if (isCell || r >= 4.2) {
        const bolts = isCell ? 6 : 4;
        const br = r * 0.78;
        ctx.fillStyle = theme.bolt;
        const motorBoltAlpha = ctx.globalAlpha;
        ctx.globalAlpha = motorBoltAlpha * .45;
        for (let b = 0; b < bolts; b++) {
            const a = (b / bolts) * Math.PI * 2 + 0.35;
            ctx.fillRect(cx + Math.cos(a) * br - 0.8, cy + Math.sin(a) * br - 0.8, 1.6, 1.6);
        }
        ctx.globalAlpha = motorBoltAlpha;
    }
}

/* Sculpted cast-aluminum Fanuc link with consistent upper-left lighting, cool shadow bevel,
   recessed structural pocket contour, panel seam, and fastener dots. */
function drawSculptedLink(ax, ay, bx, by, w0, w1, theme, isCell, waisted) {
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len, uy = dy / len;
    /* Choose normal pointing upper-left (dot with [-0.707, -0.707] > 0) for consistent key light */
    let nx = -uy, ny = ux;
    if (nx * -0.707 + ny * -0.707 < 0) { nx = -nx; ny = -ny; }

    const midX = (ax + bx) * 0.5, midY = (ay + by) * 0.5;
    const wm = (w0 + w1) * 0.5 * (waisted ? 0.84 : 0.96);

    /* 1. Cast midtone body (contoured silhouette) */
    ctx.beginPath();
    ctx.moveTo(ax + nx * w0, ay + ny * w0);
    if (waisted) {
        ctx.quadraticCurveTo(midX + nx * wm, midY + ny * wm, bx + nx * w1, by + ny * w1);
        ctx.lineTo(bx - nx * w1, by - ny * w1);
        ctx.quadraticCurveTo(midX - nx * wm, midY - ny * wm, ax - nx * w0, ay - ny * w0);
    } else {
        ctx.lineTo(bx + nx * w1, by + ny * w1);
        ctx.lineTo(bx - nx * w1, by - ny * w1);
        ctx.lineTo(ax - nx * w0, ay - ny * w0);
    }
    ctx.closePath();
    ctx.fillStyle = theme.mid;
    ctx.fill();

    /* 2. Warm top-left lit facet strip */
    ctx.beginPath();
    ctx.moveTo(ax + nx * w0, ay + ny * w0);
    ctx.lineTo(bx + nx * w1, by + ny * w1);
    ctx.lineTo(bx + nx * (w1 * 0.25), by + ny * (w1 * 0.25));
    ctx.lineTo(ax + nx * (w0 * 0.25), ay + ny * (w0 * 0.25));
    ctx.closePath();
    ctx.fillStyle = theme.hi;
    ctx.fill();

    /* 3. Shadow underside bevel strip */
    ctx.beginPath();
    ctx.moveTo(ax - nx * (w0 * 0.35), ay - ny * (w0 * 0.35));
    ctx.lineTo(bx - nx * (w1 * 0.35), by - ny * (w1 * 0.35));
    ctx.lineTo(bx - nx * w1, by - ny * w1);
    ctx.lineTo(ax - nx * w0, ay - ny * w0);
    ctx.closePath();
    ctx.fillStyle = theme.sh;
    ctx.fill();

    /* 4. Recessed cast structural pocket channel + panel seam & fasteners */
    if (len > (isCell ? 34 : 18)) {
        const p0x = ax + dx * 0.20, p0y = ay + dy * 0.20;
        const p1x = ax + dx * 0.78, p1y = ay + dy * 0.78;
        const pw0 = w0 * 0.36, pw1 = w1 * 0.36;
        ctx.beginPath();
        ctx.moveTo(p0x + nx * pw0, p0y + ny * pw0);
        ctx.lineTo(p1x + nx * pw1, p1y + ny * pw1);
        ctx.lineTo(p1x - nx * pw1, p1y - ny * pw1);
        ctx.lineTo(p0x - nx * pw0, p0y - ny * pw0);
        ctx.closePath();
        ctx.fillStyle = theme.sh;
        ctx.fill();
        ctx.strokeStyle = theme.panel;
        ctx.lineWidth = isCell ? 1 : 0.75;
        ctx.stroke();

        /* Subtle warm lower lip catch-light inside recessed pocket */
        ctx.strokeStyle = theme.hi;
        ctx.lineWidth = isCell ? 1 : 0.7;
        ctx.beginPath();
        ctx.moveTo(p0x - nx * (pw0 - 0.5), p0y - ny * (pw0 - 0.5));
        ctx.lineTo(p1x - nx * (pw1 - 0.5), p1y - ny * (pw1 - 0.5));
        ctx.stroke();

        /* Access panel fastener dots */
        if (isCell) {
            ctx.fillStyle = theme.line;
            [0.24, 0.74].forEach(f => {
                const fx = ax + dx * f, fy = ay + dy * f;
                const fw = (w0 * (1 - f) + w1 * f) * 0.62;
                ctx.fillRect(fx + nx * fw - 0.9, fy + ny * fw - 0.9, 1.8, 1.8);
                ctx.fillRect(fx - nx * fw - 0.9, fy - ny * fw - 0.9, 1.8, 1.8);
            });
        }
    }

    /* 5. Outer architectural drafting ink contour */
    ctx.beginPath();
    ctx.moveTo(ax + nx * w0, ay + ny * w0);
    if (waisted) {
        ctx.quadraticCurveTo(midX + nx * wm, midY + ny * wm, bx + nx * w1, by + ny * w1);
        ctx.lineTo(bx - nx * w1, by - ny * w1);
        ctx.quadraticCurveTo(midX - nx * wm, midY - ny * wm, ax - nx * w0, ay - ny * w0);
    } else {
        ctx.lineTo(bx + nx * w1, by + ny * w1);
        ctx.lineTo(bx - nx * w1, by - ny * w1);
        ctx.lineTo(ax - nx * w0, ay - ny * w0);
    }
    ctx.closePath();
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = isCell ? 1.8 : 1.25;
    ctx.stroke();
}

