/* ================= MODULE 10A · CONTROL PANEL & LIFECYCLE ================= */

function syncReadouts() {
    el('roomsVal').textContent = String(params.rooms);
    el('ageVal').textContent = params.age + ' yr';
    el('dayVal').textContent = pad(params.day, 3);
    el('horizonVal').textContent = params.horizon + ' d';
    el('occVal').textContent = Math.round(params.occupancy * 100) + '%';
    el('crewVal').textContent = pad(params.crew, 2);
    el('kanbanVal').textContent = params.pull ? pad(params.kanban, 2) : 'PUSH';
    el('kanbanCtl').disabled = !params.pull;
    el('batchVal').textContent = params.batch === 1 ? '1 · level' : (params.batch + ' · batch');
    el('smedVal').textContent = params.smed + ' s';
    el('placardSeed').textContent = String(params.seed);
}

function renderCensus(census) {
    el('census').innerHTML = census.map(row =>
        '<div class="census-row"><span>' + row.id + '</span>'
        + '<span><strong>' + pad(row.assets, 2) + '</strong> ast</span>'
        + '<span><strong>' + pad(row.open, 2) + '</strong> open</span>'
        + '<span><strong>' + pad(row.crew, 2) + '</strong> crew</span></div>'
    ).join('');
}

function renderRegister(orders) {
    const list = el('register');
    const shown = orders.filter(o => !completedWOs.has(o.key)).sort((a, b) => {
        const rank = s => (s === 'OPEN' ? 0 : s === 'CREW' ? 1 : 2);
        if (rank(a.state) !== rank(b.state)) return rank(a.state) - rank(b.state);
        if (a.days !== b.days) return a.days - b.days;
        return a.room.n - b.room.n;
    });
    el('regCount').textContent = pad(shown.length, 2);
    if (!shown.length) {
        list.innerHTML = '<li class="empty" style="display:block;cursor:default;border:none;padding:0">No orders in this window.</li>';
        return;
    }
    list.innerHTML = shown.map(o => {
        const on = o.key === focusKey ? ' is-on' : '';
        const wo = o.wo == null ? 'PM' : ('WO' + o.wo);
        const prof = OEM_PROFILE[o.room.program];
        const oemTag = prof ? prof.oem : (SUPPORT_OEM[o.room.program] || 'PLANT');
        const room = pad(o.room.n, 2) + ' ' + o.room.program + ' · ' + oemTag;
        const canDone = o.state === 'OPEN' || o.state === 'CREW';
        const stateCell = canDone
            ? '<button type="button" class="mini-btn ok wo-done" data-wo-key="' + escHtml(o.key) + '" data-wo-room="' + o.room.n + '" data-wo-lbl="' + escHtml(wo + ' ' + o.svc.id) + '" title="Complete work order & clear derate">Done</button>'
            : '<span>' + o.state + '</span>';
        return '<li class="' + on.trim() + '" data-key="' + o.key + '">'
            + '<span>' + wo + '</span>'
            + '<span>' + o.svc.id + '</span>'
            + '<span>' + room + '</span>'
            + '<span>' + pad(o.days, 2) + 'd</span>'
            + stateCell + '</li>';
    }).join('');
}

/* ---- Senior Reliability Engineer Workbench (Deterministic Sample Data) ---- */
function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function selectStation(roomN, openFanuc) {
    inspectCell = roomN;
    if (openFanuc) switchWbTab('fanuc');
    renderWorkbench();
    if (window.__maint3d && window.__maint3d.isActive()) {
        window.__maint3d.flyToStation(roomN);
    } else if (view) {
        drawSheet(view.geom, view.duty, motion.t, lineMetrics());
    }
}

function switchWbTab(tab) {
    activeWbTab = tab;
    document.querySelectorAll('.wb-tab').forEach(b => {
        const on = b.dataset.wb === tab;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.wb-pane').forEach(p => {
        p.classList.toggle('is-on', p.id === 'wb-' + tab);
    });
    if (wbDirty[tab] && reliabilityModel) renderWbTab(tab);
    else if (reliabilityModel) renderFocusRibbon(reliabilityModel);
    if (tab === 'fanuc' && lineState) syncAxisLive(lineMetrics());
    if (tab === 'rca') renderAndonTable();
}

function buildWeibullSvg(gates) {
    const w = 440, h = 164, pl = 38, pr = 12, pt = 14, pb = 26;
    const iw = w - pl - pr, ih = h - pt - pb;
    /* Composite bathtub hazard curve h(t): infant mortality + useful life + wear-out */
    const pts = [];
    for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        const infant = 0.72 * Math.exp(-u * 10.5);
        const flat = 0.16;
        const wear = 0.84 * Math.pow(Math.max(0, (u - 0.50) / 0.50), 2.35);
        const yv = Math.min(1.0, infant + flat + wear);
        pts.push([(pl + u * iw).toFixed(1), (pt + (1 - yv) * ih).toFixed(1)].join(','));
    }
    const z1 = pl + 0.18 * iw, z2 = pl + 0.62 * iw;
    let dots = '';
    let labels = '';
    let labelIdx = 0;
    gates.forEach(st => {
        const r = st.rel;
        const u = r.prof.beta < 1 ? (0.04 + Math.min(0.13, (r.virtualAge / r.prof.eta) * 0.12))
            : (r.prof.beta < 1.6 ? (0.22 + Math.min(0.36, (r.virtualAge / r.prof.eta) * 0.34))
            : (0.64 + Math.min(0.33, (r.virtualAge / r.prof.eta) * 0.28)));
        const infant = 0.72 * Math.exp(-u * 10.5);
        const wear = 0.84 * Math.pow(Math.max(0, (u - 0.50) / 0.50), 2.35);
        const yv = Math.min(0.96, infant + 0.16 + wear);
        const cxN = pl + u * iw;
        const cyN = pt + (1 - yv) * ih;
        const cx = cxN.toFixed(1);
        const cy = cyN.toFixed(1);
        const fill = st.down ? '#a33226' : (st.degraded ? '#b87a24' : '#245938');
        const rad = (st.down || st.degraded) ? 4.5 : 3.2;
        dots += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rad + '" fill="' + fill + '" stroke="#fcfbf8" stroke-width="1.2">'
            + '<title>' + r.stnId + ' ' + st.rm.program + ' (β=' + r.prof.beta.toFixed(2) + ', η=' + r.prof.eta + 'h)</title></circle>';
        if ((st.down || st.degraded) && labelIdx < 3) {
            const lxN = Math.max(pl + 44, cxN - 22 - labelIdx * 32);
            const lyN = pt + 24 + labelIdx * 13;
            labels += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (lxN + 2).toFixed(1) + '" y2="' + (lyN - 3).toFixed(1) + '" stroke="' + fill + '" stroke-width="0.8" opacity="0.7"/>'
                + '<text x="' + lxN.toFixed(1) + '" y="' + lyN.toFixed(1) + '" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="8.5" font-weight="700" fill="' + fill + '">' + r.stnId + '</text>';
            labelIdx++;
        }
    });
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" aria-label="Weibull bathtub hazard curve">'
        + '<rect x="' + pl + '" y="' + pt + '" width="' + (z1 - pl).toFixed(1) + '" height="' + ih + '" fill="rgba(67,76,86,0.06)"/>'
        + '<rect x="' + z2.toFixed(1) + '" y="' + pt + '" width="' + (pl + iw - z2).toFixed(1) + '" height="' + ih + '" fill="rgba(163,50,38,0.06)"/>'
        + '<line x1="' + pl + '" y1="' + (pt + ih) + '" x2="' + (pl + iw) + '" y2="' + (pt + ih) + '" stroke="#181b1f" stroke-width="1.1"/>'
        + '<line x1="' + pl + '" y1="' + pt + '" x2="' + pl + '" y2="' + (pt + ih) + '" stroke="#181b1f" stroke-width="1.1"/>'
        + '<line x1="' + z1.toFixed(1) + '" y1="' + pt + '" x2="' + z1.toFixed(1) + '" y2="' + (pt + ih) + '" stroke="#b8b4aa" stroke-dasharray="3 3"/>'
        + '<line x1="' + z2.toFixed(1) + '" y1="' + pt + '" x2="' + z2.toFixed(1) + '" y2="' + (pt + ih) + '" stroke="#b8b4aa" stroke-dasharray="3 3"/>'
        + '<polyline fill="none" stroke="#434c56" stroke-width="2" points="' + pts.join(' ') + '"/>'
        + dots + labels
        + '<g font-family="IBM Plex Mono, monospace" font-size="9" fill="#6b7178">'
        + '<text x="' + (pl + 4) + '" y="' + (pt + 10) + '">β&lt;1 INFANT</text>'
        + '<text x="' + (z1 + 8).toFixed(1) + '" y="' + (pt + 10) + '">β≈1 USEFUL LIFE</text>'
        + '<text x="' + (z2 + 6).toFixed(1) + '" y="' + (pt + 10) + '" fill="#a33226">β&gt;1 WEAR-OUT</text>'
        + '<text x="' + pl + '" y="' + (h - 6) + '">0 h</text>'
        + '<text x="' + (pl + iw / 2) + '" y="' + (h - 6) + '" text-anchor="middle">VIRTUAL AGE t / η</text>'
        + '<text x="' + (pl + iw) + '" y="' + (h - 6) + '" text-anchor="end">3000+ h</text>'
        + '<text x="6" y="' + (pt + 10) + '">h(t)</text>'
        + '</g></svg>'
        + '<div class="svg-foot"><span>Green: Nominal</span><span>Amber: CBM Derate</span><span>Red: Active Fault</span></div>';
}

function buildLambdaSvg(gates) {
    const w = 440, h = 164, pl = 38, pr = 12, pt = 14, pb = 26;
    const iw = w - pl - pr, ih = h - pt - pb;
    const ageScale = 0.65 + 0.55 * (params.age / 34);
    const downCount = gates.filter(s => s.down).length;
    const degCount = gates.filter(s => s.degraded).length;

    /* Keep a stable 30-day scrub window so dragging inside the window never jumps out from under your finger */
    if (!lambdaScrubbing) {
        if (params.day > lambdaWindowEnd || params.day < lambdaWindowEnd - 29) {
            lambdaWindowEnd = Math.min(365, Math.max(30, params.day));
        }
    }
    const winStart = Math.max(1, lambdaWindowEnd - 29);
    const series = [];
    for (let i = 0; i < 30; i++) {
        const dNum = winStart + i;
        const rd = mulberry32(mix(mix(params.seed, 881), dNum));
        const trend = (i / 29) * (0.28 + downCount * 0.16 + degCount * 0.08);
        const spike = (rd() > 0.84 ? (0.58 + rd() * 0.32) : 0);
        const val = +(Math.max(0.25, (0.55 + rd() * 0.42) * ageScale + trend + spike)).toFixed(2);
        series.push({ idx: i, day: dNum, val, isSpike: val > 1.40 });
    }
    lambdaSeries = series;

    const maxV = Math.max(2.6, Math.ceil(Math.max(...series.map(s => s.val)) * 1.15 * 2) / 2);
    const targetV = 1.4;
    const ty = (pt + (1 - targetV / maxV) * ih).toFixed(1);
    const pts = series.map((s, i) => [
        (pl + (i / 29) * iw).toFixed(1),
        (pt + (1 - Math.min(1, s.val / maxV)) * ih).toFixed(1),
    ].join(','));
    const area = pl + ',' + (pt + ih) + ' ' + pts.join(' ') + ' ' + (pl + iw) + ',' + (pt + ih);

    const activeIdx = Math.max(0, Math.min(29, params.day - winStart));
    const curItem = series[activeIdx] || series[series.length - 1];
    const ax = (pl + (activeIdx / 29) * iw).toFixed(1);
    const ay = (pt + (1 - Math.min(1, curItem.val / maxV)) * ih).toFixed(1);
    const avg = (series.reduce((a, b) => a + b.val, 0) / series.length).toFixed(2);
    const spikes = series.filter(s => s.isSpike);
    const peakSpike = series.slice().sort((a, b) => b.val - a.val)[0];

    const spikeDots = spikes.map(s => {
        const sx = (pl + (s.idx / 29) * iw).toFixed(1);
        const sy = (pt + (1 - Math.min(1, s.val / maxV)) * ih).toFixed(1);
        return '<circle cx="' + sx + '" cy="' + sy + '" r="3.1" fill="#a33226" stroke="#fcfbf8" stroke-width="1">'
            + '<title>Day ' + pad(s.day, 3) + ' Spike · λ=' + s.val.toFixed(2) + '/100h</title></circle>';
    }).join('');

    return '<svg class="scrub-svg" id="lambdaSvg" viewBox="0 0 ' + w + ' ' + h + '" data-pl="' + pl + '" data-iw="' + iw + '" data-start="' + winStart + '" aria-label="Interactive 30-day failure rate trend. Drag or touch to scrub days.">'
        + '<polygon points="' + area + '" fill="rgba(67,76,86,0.10)"/>'
        + '<line x1="' + pl + '" y1="' + ty + '" x2="' + (pl + iw) + '" y2="' + ty + '" stroke="#b87a24" stroke-dasharray="4 3" stroke-width="1.2"/>'
        + '<line x1="' + pl + '" y1="' + (pt + ih) + '" x2="' + (pl + iw) + '" y2="' + (pt + ih) + '" stroke="#181b1f" stroke-width="1.1"/>'
        + '<line x1="' + pl + '" y1="' + pt + '" x2="' + pl + '" y2="' + (pt + ih) + '" stroke="#181b1f" stroke-width="1.1"/>'
        + '<polyline fill="none" stroke="#181b1f" stroke-width="2" points="' + pts.join(' ') + '"/>'
        + spikeDots
        + '<line x1="' + ax + '" y1="' + pt + '" x2="' + ax + '" y2="' + (pt + ih) + '" stroke="#434c56" stroke-width="1.4" stroke-dasharray="2 2"/>'
        + '<circle cx="' + ax + '" cy="' + ay + '" r="5" fill="' + (curItem.val > targetV ? '#a33226' : '#245938') + '" stroke="#fcfbf8" stroke-width="1.6"/>'
        + '<g font-family="IBM Plex Mono, monospace" font-size="9" fill="#6b7178">'
        + '<text x="' + (pl + iw - 4) + '" y="' + (pt + 9) + '" text-anchor="end" fill="#9a651a">TARGET λ≤1.40 /100h</text>'
        + '<text x="4" y="' + (pt + 9) + '">' + maxV.toFixed(1) + '</text>'
        + '<text x="4" y="' + (pt + ih) + '">0.0</text>'
        + '<text x="' + pl + '" y="' + (h - 6) + '">D' + pad(winStart, 3) + '</text>'
        + '<text x="' + (pl + iw / 2) + '" y="' + (h - 6) + '" text-anchor="middle">DRAG TO SCRUB · DAY ' + pad(params.day, 3) + '</text>'
        + '<text x="' + (pl + iw) + '" y="' + (h - 6) + '" text-anchor="end">D' + pad(winStart + 29, 3) + '</text>'
        + '</g></svg>'
        + '<div class="scrub-bar">'
        + '<span>D' + pad(params.day, 3) + ' λ: <strong>' + curItem.val.toFixed(2) + '</strong>/100h · Mean ' + avg + ' · ' + spikes.length + ' spikes</span>'
        + '<button type="button" class="mini-btn warn jump-spike" data-day="' + peakSpike.day + '" title="Jump to highest fault-spike day in window">Peak D' + pad(peakSpike.day, 3) + ' (' + peakSpike.val.toFixed(2) + ')</button>'
        + '</div>';
}

function scrubLambdaToClientX(svg, clientX) {
    const rect = svg.getBoundingClientRect();
    const pl = parseFloat(svg.dataset.pl) || 38;
    const iw = parseFloat(svg.dataset.iw) || 390;
    const winStart = parseInt(svg.dataset.start, 10) || 1;
    const viewX = ((clientX - rect.left) / Math.max(1, rect.width)) * 440;
    const frac = Math.max(0, Math.min(1, (viewX - pl) / iw));
    const idx = Math.round(frac * 29);
    const targetDay = Math.max(1, Math.min(365, winStart + idx));
    if (targetDay !== params.day) {
        if (running) { running = false; carry = 0; syncRun(); }
        setDay(targetDay);
    }
}

function attachLambdaScrub() {
    const box = el('lambdaBox');
    if (!box || box.dataset.bound) return;
    box.dataset.bound = '1';
    box.addEventListener('pointerdown', e => {
        const svg = e.target.closest('#lambdaSvg');
        if (!svg) return;
        lambdaScrubbing = true;
        try { box.setPointerCapture(e.pointerId); } catch (_) {}
        scrubLambdaToClientX(svg, e.clientX);
    });
    box.addEventListener('pointermove', e => {
        if (!lambdaScrubbing) return;
        const svg = el('lambdaSvg');
        if (svg) scrubLambdaToClientX(svg, e.clientX);
    });
    const endScrub = e => {
        if (!lambdaScrubbing) return;
        lambdaScrubbing = false;
        try { box.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    box.addEventListener('pointerup', endScrub);
    box.addEventListener('pointercancel', endScrub);
}

