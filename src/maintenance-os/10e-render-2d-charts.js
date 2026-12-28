function drawCycleLabel(cx, top, bottom, total, step, phone, alert, lift) {
    const label = total.toFixed(1) + (phone && step < 36 ? '' : 's');
    const fs = phone ? PHONE_TYPE : (step < 55 ? 10 : 11);
    ctx.save();
    ctx.font = '700 ' + fs + 'px ' + MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(label).width;

    if (!phone || w <= step - 3) {
        const y = top - fs / 2 - 4 - (lift || 0);
        ctx.fillStyle = PAL.paper;
        ctx.fillRect(cx - w / 2 - 2, y - fs / 2 - 1, w + 4, fs + 2);
        ctx.fillStyle = alert ? PAL.fault : PAL.ink;
        ctx.fillText(label, cx, y + 0.5);
    } else {
        /* Narrow phone columns: print the cycle vertically inside the bar */
        const inside = bottom - top >= w + 10;
        ctx.translate(cx, inside ? bottom - 6 : top - 4);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = inside ? 'left' : 'right';
        if (!inside) {
            ctx.fillStyle = PAL.paper;
            ctx.fillRect(-w - 2, -fs / 2 - 1, w + 4, fs + 2);
        } else {
            ctx.fillStyle = alert ? PAL.fault : PAL.slate;
            ctx.fillRect(-2, -fs / 2 - 1, w + 4, fs + 2);
        }
        ctx.fillStyle = inside ? PAL.paper : (alert ? PAL.fault : PAL.ink);
        ctx.fillText(label, 0, 0);
    }
    ctx.restore();
}

function drawYamazumi(gates, mtr) {
    const x0 = 978, x1 = 1864, w = x1 - x0;
    const y = 584;
    const plotY = 604, plotH = 180;
    const n = gates.length || 1;
    const maxCol = Math.max(mtr.takt * 1.6, ...gates.map(st => expectedCycle(st).total), 1) * 1.15;

    ctx.fillStyle = PAL.ink;
    ctx.font = '600 16px ' + SANS;
    ctx.textAlign = 'left';
    ctx.letterSpacing = '3px';
    ctx.fillText('YAMAZUMI', x0, y);
    ctx.letterSpacing = '0px';

    const legend = [
        [PAL.slate, 'VA', false],
        [PAL.floor, 'NVA', true],
        [PAL.fanucHi, 'SMED', false],
    ];
    let lx = x1;
    ctx.font = '700 11px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillStyle = PAL.mute;
    ctx.fillText('VA ' + Math.round(mtr.vaRatio * 100) + '%', lx, y);
    lx -= ctx.measureText('VA ' + Math.round(mtr.vaRatio * 100) + '%').width + 16;
    for (let i = legend.length - 1; i >= 0; i--) {
        const [col, name, hatch] = legend[i];
        ctx.fillStyle = PAL.mute;
        ctx.fillText(name, lx, y);
        lx -= ctx.measureText(name).width + 6;
        ctx.fillStyle = col;
        ctx.fillRect(lx - 12, y - 10, 12, 10);
        if (hatch) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(lx - 12, y - 10, 12, 10);
            ctx.clip();
            ctx.strokeStyle = PAL.steelMid;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let d = -10; d < 16; d += 4) {
                ctx.moveTo(lx - 12 + d, y);
                ctx.lineTo(lx - 12 + d + 10, y - 10);
            }
            ctx.stroke();
            ctx.restore();
        }
        ctx.strokeStyle = PAL.slate;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx - 11.5, y - 9.5, 11, 9);
        lx -= 22;
    }

    /* Plot frame and second ticks */
    ctx.strokeStyle = PAL.floorLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 36, plotY);
    ctx.lineTo(x0 + 36, plotY + plotH);
    ctx.lineTo(x1, plotY + plotH);
    ctx.stroke();
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 10px ' + MONO;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const tickStep = maxCol > 40 ? 10 : 5;
    for (let s = 0; s <= maxCol + 0.01; s += tickStep) {
        const ty = plotY + plotH - (s / maxCol) * plotH;
        ctx.strokeStyle = PAL.slate;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0 + 28, ty);
        ctx.lineTo(x0 + 36, ty);
        ctx.stroke();
        ctx.fillStyle = PAL.mute;
        ctx.fillText(String(s), x0 + 26, ty);
    }
    ctx.textBaseline = 'alphabetic';

    /* Horizontal Takt line */
    const taktY = plotY + plotH - (mtr.takt / maxCol) * plotH;
    ctx.strokeStyle = mtr.overTakt ? PAL.fault : PAL.slate;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 36, taktY);
    ctx.lineTo(x1, taktY);
    ctx.stroke();
    ctx.fillStyle = mtr.overTakt ? PAL.fault : PAL.ink;
    ctx.font = '700 12px ' + MONO;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAKT ' + mtr.takt.toFixed(1) + 's', x0 + 42, taktY - 10);
    ctx.textBaseline = 'alphabetic';

    const leftPad = 94;
    const usable = w - leftPad;
    const step = usable / n;
    const bw = Math.max(14, Math.min(44, step - 12));

    gates.forEach((st, i) => {
        const brk = expectedCycle(st);
        const m = lineState.machines.get(st.rm.n);
        const isAlert = m && (m.mode === 'down' || m.mode === 'andon');
        const cx = x0 + leftPad + (i + 0.5) * step;
        const bx = Math.round(cx - bw / 2);

        const hVa = (brk.va / maxCol) * plotH;
        const hNva = (brk.nva / maxCol) * plotH;
        const hSmed = (brk.smed / maxCol) * plotH;
        const base = plotY + plotH;

        /* VA slice (deep machined slate, or terracotta on fault) */
        ctx.fillStyle = isAlert ? PAL.fault : PAL.slate;
        ctx.fillRect(bx, base - hVa, bw, hVa);

        /* NVA slice (warm parchment with crisp diagonal hatch) */
        const nvaTop = base - hVa - hNva;
        ctx.fillStyle = PAL.floor;
        ctx.fillRect(bx, nvaTop, bw, hNva);
        ctx.save();
        ctx.beginPath();
        ctx.rect(bx, nvaTop, bw, hNva);
        ctx.clip();
        ctx.strokeStyle = isAlert ? PAL.fault : PAL.steelMid;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let d = -hNva; d < bw + hNva; d += 7) {
            ctx.moveTo(bx + d, nvaTop + hNva);
            ctx.lineTo(bx + d + hNva, nvaTop);
        }
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = isAlert ? PAL.fault : PAL.slate;
        ctx.lineWidth = 1.3;
        ctx.strokeRect(bx + 0.5, nvaTop + 0.5, bw - 1, hNva);

        /* SMED / Wear cap (desaturated Fanuc ochre tint) */
        if (hSmed > 1.5) {
            const smedTop = nvaTop - hSmed;
            ctx.fillStyle = isAlert ? PAL.faultSoft : PAL.fanucHi;
            ctx.fillRect(bx, smedTop, bw, hSmed);
            ctx.strokeStyle = (brk.total > mtr.takt + 0.05 || isAlert) ? PAL.fault : PAL.fanucSh;
            ctx.lineWidth = 1.3;
            ctx.strokeRect(bx + 0.5, smedTop + 0.5, bw - 1, hSmed);
        }

        drawCycleLabel(cx, base - hVa - hNva - hSmed, base, brk.total, step, false,
            isAlert || brk.total > mtr.takt + 0.05);

        /* Station short label */
        ctx.fillStyle = isAlert ? PAL.fault : PAL.mute;
        ctx.font = '700 11px ' + MONO;
        ctx.textAlign = 'center';
        ctx.fillText(st.rm.program.slice(0, 6), cx, plotY + plotH + 18);
    });

    const bnSt = mtr.constraint && mtr.constraint.st;
    const bnName = bnSt && bnSt.rel ? (bnSt.rel.stnId + ' ' + bnSt.rm.program) : (mtr.block || 'CLEAR');
    const over = (mtr.tauBn || 0) - mtr.takt;
    const bnLine = over > 0.05
        ? (bnName + '   ' + over.toFixed(1) + 's OVER TAKT')
        : (bnName + '   WITHIN TAKT');
    ctx.fillStyle = over > 0.05 || mtr.overTakt ? PAL.fault : PAL.ink;
    ctx.font = '700 12px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText(bnLine, x0, plotY + plotH + 36);
}

function niceStep(range, target) {
    const raw = Math.max(1e-6, range / Math.max(1, target));
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
}

function drawFlowEventSymbol(x, y, kind, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (kind === 'STOP') {
        ctx.rect(x - 4, y - 4, 8, 8);
    } else {
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x + 5, y);
        ctx.lineTo(x, y + 5);
        ctx.lineTo(x - 5, y);
        ctx.closePath();
    }
    ctx.fill();
}

function drawFlowTrace(mtr, phoneBox) {
    const phone = !!phoneBox;
    const x0 = phone ? phoneBox.x : 978;
    const x1 = phone ? phoneBox.x + phoneBox.w : 1864;
    const y = phone ? phoneBox.y + 16 : 850;
    const fs = phone ? 11 : 12;

    ctx.fillStyle = PAL.ink;
    ctx.font = phone ? ('700 ' + PHONE_TYPE + 'px ' + SANS) : ('600 16px ' + SANS);
    ctx.textAlign = 'left';
    ctx.letterSpacing = phone ? '1px' : '3px';
    ctx.fillText('FLOW TRACE', x0, y);
    ctx.letterSpacing = '0px';

    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + (phone ? 11 : 14) + 'px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillText(phone
        ? ('CT ' + Math.round(mtr.ct) + 's · FPY ' + Math.round(mtr.Q * 100) + '%')
        : ('CT ' + Math.round(mtr.ct) + 's  ·  FPY ' + Math.round(mtr.Q * 100) + '%  ·  W0 ' + mtr.w0.toFixed(1)), x1, y);

    const trace = lineState ? lineState.rateTrace : [];
    const cap = mtr.capMin || 1;
    const rawMax = Math.max(cap * 1.3, ...trace.map(p => p.rate), 2);
    const step = niceStep(rawMax, phone ? 4 : 4);
    const maxV = Math.ceil(rawMax / step) * step;

    const left = x0 + (phone ? 34 : 52);
    const right = x1 - 4;
    const top = y + (phone ? 30 : 24);
    const bottom = phone ? phoneBox.y + phoneBox.h - 32 : 1002;
    const Y = v => bottom - (Math.max(0, v) / maxV) * (bottom - top);

    ctx.fillStyle = PAL.floor;
    ctx.fillRect(left, top, right - left, bottom - top);

    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + fs + 'px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText('pcs/min', left, top - 7);

    /* Event legend beside the rate unit */
    let evX = left + ctx.measureText('pcs/min').width + (phone ? 14 : 24);
    [['STOP', PAL.fault], ['ANDON', PAL.fanucSh]].forEach(([name, color]) => {
        drawFlowEventSymbol(evX + 4, top - 11, name, color);
        ctx.fillStyle = PAL.mute;
        ctx.font = '400 ' + fs + 'px ' + MONO;
        ctx.textAlign = 'left';
        ctx.fillText(name, evX + 13, top - 7);
        evX += 13 + ctx.measureText(name).width + (phone ? 12 : 20);
    });

    const capY = Y(cap);
    for (let v = 0; v <= maxV + step * 0.001; v += step) {
        const ty = Y(v);
        ctx.strokeStyle = PAL.floorLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(left, ty);
        ctx.lineTo(right, ty);
        ctx.stroke();
        ctx.strokeStyle = PAL.slate;
        ctx.beginPath();
        ctx.moveTo(left - 5, ty);
        ctx.lineTo(left, ty);
        ctx.stroke();
        /* Keep the capacity label on the axis clear of nearby rate labels */
        if (Math.abs(ty - capY) >= fs + 2) {
            ctx.fillStyle = PAL.mute;
            ctx.font = '400 ' + fs + 'px ' + MONO;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillText(step < 1 ? v.toFixed(1) : String(Math.round(v * 10) / 10), left - 9, ty);
            ctx.textBaseline = 'alphabetic';
        }
    }

    const now = lineState ? lineState.sim : 0;
    const timeOf = (p, i) => p.t != null ? p.t : now - (trace.length - 1 - i) * 2;
    const tEnd = trace.length ? timeOf(trace[trace.length - 1], trace.length - 1) : now;
    const tStart = trace.length > 1 ? timeOf(trace[0], 0) : tEnd - 126;
    const span = Math.max(2, tEnd - tStart);
    const X = t => left + (t - tStart) / span * (right - left);

    if (trace.length) {
        const pts = trace.map((p, i) => [X(timeOf(p, i)), Y(p.rate)]);
        const isFault = mtr.down || mtr.andon;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], bottom);
        pts.forEach(([px, py]) => ctx.lineTo(px, py));
        ctx.lineTo(pts[pts.length - 1][0], bottom);
        ctx.closePath();
        ctx.fillStyle = isFault ? PAL.faultSoft : PAL.runSoft;
        ctx.fill();

        ctx.strokeStyle = isFault ? PAL.fault : PAL.run;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        pts.forEach(([px, py], i) => {
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        });
        ctx.stroke();
    }

    /* Stops and andon events along the time axis */
    const events = (lineState && lineState.flowEvents ? lineState.flowEvents : [])
        .filter(ev => ev.end >= tStart && ev.start <= Math.max(tEnd, now));
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    const lanes = [];
    const laneCount = phone ? 3 : 2;
    events.forEach(ev => {
        const color = ev.kind === 'STOP' ? PAL.fault : PAL.fanucSh;
        const a = X(Math.max(tStart, ev.start));
        const b = X(Math.min(tEnd, ev.end));
        ctx.fillStyle = ev.kind === 'STOP' ? 'rgba(163,50,38,0.16)' : 'rgba(203,167,82,0.25)';
        ctx.fillRect(a, top, Math.max(2, b - a), bottom - top);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.setLineDash(ev.kind === 'STOP' ? [] : [3, 3]);
        ctx.beginPath();
        ctx.moveTo(a, top);
        ctx.lineTo(a, bottom);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.fillRect(a, bottom - 4, Math.max(3, b - a), 4);
    });
    ctx.restore();

    events.forEach(ev => {
        const color = ev.kind === 'STOP' ? PAL.fault : PAL.fanucSh;
        const a = X(Math.max(tStart, ev.start));
        const label = ev.id;
        ctx.font = '700 ' + fs + 'px ' + MONO;
        const lw = ctx.measureText(label).width;
        const totalW = lw + 14;
        const lx = Math.max(left + 2, Math.min(right - totalW - 2, a - 4));
        let lane = 0;
        while (lane < laneCount && lanes[lane] != null && lanes[lane] > lx - 3) lane++;
        if (lane >= laneCount) {
            drawFlowEventSymbol(Math.max(left + 5, Math.min(right - 5, a)), bottom - 11, ev.kind, color);
            return;
        }
        lanes[lane] = lx + totalW;
        const ly = top + 4 + lane * (fs + 5);
        ctx.fillStyle = PAL.paper;
        ctx.fillRect(lx, ly, totalW, fs + 3);
        drawFlowEventSymbol(lx + 5, ly + (fs + 3) / 2, ev.kind, color);
        ctx.fillStyle = color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx + 12, ly + (fs + 3) / 2 + 0.5);
        ctx.textBaseline = 'alphabetic';
    });

    /* Capacity reference and its marker on the rate axis */
    ctx.strokeStyle = PAL.fanucSh;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(left, capY);
    ctx.lineTo(right, capY);
    ctx.stroke();
    ctx.setLineDash([]);

    const capLabel = 'CAP ' + fmtRate(cap);
    ctx.font = '700 ' + fs + 'px ' + MONO;
    const capW = ctx.measureText(capLabel).width;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(right - capW - 12, capY - fs - 4, capW + 8, fs + 3);
    ctx.fillStyle = PAL.fanucSh;
    ctx.textAlign = 'right';
    ctx.fillText(capLabel, right - 8, capY - 5);

    ctx.fillStyle = PAL.fanucSh;
    ctx.beginPath();
    ctx.moveTo(left, capY);
    ctx.lineTo(left - 7, capY - 4.5);
    ctx.lineTo(left - 7, capY + 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + fs + 'px ' + MONO;
    ctx.fillText(fmtRate(cap), left - 9, capY);
    ctx.textBaseline = 'alphabetic';

    /* Time axis, in seconds before the latest sample */
    let tStep = span > 90 ? 30 : (span > 40 ? 20 : (span > 15 ? 10 : 5));
    if (phone && (right - left) * tStep / span < 58) tStep *= 2;
    ctx.font = '400 ' + fs + 'px ' + MONO;
    for (let ago = 0; ago <= span + 0.001; ago += tStep) {
        const tx = X(tEnd - ago);
        ctx.strokeStyle = PAL.slate;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx, bottom);
        ctx.lineTo(tx, bottom + 6);
        ctx.stroke();
        ctx.fillStyle = PAL.mute;
        ctx.textAlign = ago === 0 ? 'right' : (tx - left < 18 ? 'left' : 'center');
        ctx.fillText(ago === 0 ? '0 s' : ('−' + ago + ' s'), tx, bottom + 19);
    }

    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(left + 0.5, top);
    ctx.lineTo(left + 0.5, bottom + 0.5);
    ctx.lineTo(right, bottom + 0.5);
    ctx.stroke();
}

