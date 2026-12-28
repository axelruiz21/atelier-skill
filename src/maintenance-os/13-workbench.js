function buildForecastSvg(forecast) {
    const w = 380, h = 152, pl = 34, pr = 12, pt = 16, pb = 24;
    const iw = w - pl - pr, ih = h - pt - pb;
    const top5 = forecast.slice(0, 5);
    const grpW = iw / Math.max(1, top5.length);
    const bw = Math.max(8, Math.floor((grpW - 14) / 3));
    let bars = '';
    top5.forEach((f, i) => {
        const gx = pl + i * grpW + 7;
        const vals = [
            { v: f.p30, col: '#434c56' },
            { v: f.p60, col: '#b87a24' },
            { v: f.p90, col: f.p90 >= 65 ? '#a33226' : '#245938' },
        ];
        vals.forEach((b, j) => {
            const bh = (b.v / 100) * ih;
            const bx = gx + j * (bw + 2);
            const by = pt + ih - bh;
            bars += '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + bw + '" height="' + bh.toFixed(1) + '" fill="' + b.col + '" opacity="0.88">'
                + '<title>' + f.stnId + ' ' + f.prog + ' · ' + [30, 60, 90][j] + 'd P(fail)=' + b.v + '%</title></rect>';
        });
        bars += '<text x="' + (gx + bw * 1.5).toFixed(1) + '" y="' + (h - 6) + '" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8.5" fill="#181b1f">' + f.stnId + '</text>';
    });
    const y65 = (pt + ih * 0.35).toFixed(1);
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" aria-label="Weibull 30/60/90 day conditional failure probability forecast">'
        + '<line x1="' + pl + '" y1="' + y65 + '" x2="' + (pl + iw) + '" y2="' + y65 + '" stroke="#a33226" stroke-dasharray="3 3" stroke-width="1"/>'
        + '<line x1="' + pl + '" y1="' + (pt + ih) + '" x2="' + (pl + iw) + '" y2="' + (pt + ih) + '" stroke="#181b1f" stroke-width="1"/>'
        + '<line x1="' + pl + '" y1="' + pt + '" x2="' + pl + '" y2="' + (pt + ih) + '" stroke="#181b1f" stroke-width="1"/>'
        + bars
        + '<g font-family="IBM Plex Mono, monospace" font-size="8.5" fill="#6b7178">'
        + '<text x="3" y="' + (pt + 7) + '">100%</text><text x="7" y="' + (pt + ih) + '">0%</text>'
        + '<text x="' + (pl + iw - 2) + '" y="' + (pt + 9) + '" text-anchor="end" fill="#a33226">65% REORDER GATE</text>'
        + '</g></svg>'
        + '<div class="svg-foot"><span>Slate: 30d</span><span>Amber: 60d</span><span>Terracotta/Sage: 90d</span></div>';
}

function renderAndonTable() {
    if (!reliabilityModel || !el('andonBody')) return;
    const rows = liveAndonLog.concat(reliabilityModel.seededAndon).slice(0, 12);
    el('andonSub').textContent = liveAndonLog.length
        ? (liveAndonLog.length + ' live Jidoka + shift history · click row to drill alarm')
        : 'Shift history + live Jidoka events · click row to drill alarm';
    el('andonBody').innerHTML = rows.map(a =>
        '<tr class="is-click" data-room="' + a.roomN + '" data-alarm-code="' + escHtml(a.code) + '">'
        + '<td>' + escHtml(a.time) + '</td>'
        + '<td><strong>' + escHtml(a.stn) + '</strong></td>'
        + '<td><strong>' + escHtml(a.code) + '</strong></td>'
        + '<td>' + escHtml(a.event) + '</td>'
        + '<td class="num">' + escHtml(a.dur) + '</td>'
        + '<td><span class="badge ' + (a.status === 'ACTIVE' ? 'fault' : 'run') + '">' + a.status + '</span></td>'
        + '</tr>'
    ).join('');
}

function renderFanucPane(focusSt) {
    if (!focusSt || !focusSt.rel || !el('fanucHero') || !reliabilityModel) return;
    const r = focusSt.rel;
    const R = reliabilityModel;
    el('tabFanucCnt').textContent = r.stnId;
    el('fanucTitle').textContent = r.stnId + ' ' + focusSt.rm.program + ' · ' + r.prof.robot + ' (' + r.prof.ctrl + ')';
    el('fanucSub').textContent = r.prof.aux + ' · Tap station pill or arm';

    /* Touch-friendly Station Selector Pill Strip */
    el('stnStrip').innerHTML = R.gates.map(st => {
        const on = st.rm.n === focusSt.rm.n ? ' is-on' : '';
        const dot = st.down ? 'fault' : (st.degraded ? 'derate' : '');
        return '<button type="button" class="stn-pill' + on + '" data-room="' + st.rm.n + '">'
            + '<span class="stn-dot ' + dot + '"></span>'
            + st.rel.stnId + ' ' + st.rm.program + '</button>';
    }).join('');

    /* Live Animation State & Kinematics Stress Toggle (RUN / DERATE / FAULT / DCS TEST + SKU Payload) */
    const curState = focusSt.down ? 'fault' : (focusSt.degraded ? 'derate' : 'run');
    const isDcsTest = dcsTestRoom === focusSt.rm.n;
    el('simCtl').className = 'sim-ctl' + (curState === 'fault' ? ' is-fault' : ((curState === 'derate' || isDcsTest) ? ' is-derate' : ''));
    el('simCtl').innerHTML =
        '<span>LIVE STATE · <strong>' + r.stnId + ' ' + focusSt.rm.program + '</strong> (drives canvas arm, stack light, DCS &amp; OEE)</span>'
        + '<span class="sim-btns">'
        + '<button type="button" class="sim-btn' + (curState === 'run' && !isDcsTest ? ' is-on' : '') + '" data-sim="run" data-room="' + focusSt.rm.n + '">Run</button>'
        + '<button type="button" class="sim-btn is-derate' + (curState === 'derate' ? ' is-on' : '') + '" data-sim="derate" data-room="' + focusSt.rm.n + '">Derate (CBM)</button>'
        + '<button type="button" class="sim-btn is-fault' + (curState === 'fault' ? ' is-on' : '') + '" data-sim="fault" data-room="' + focusSt.rm.n + '">Fault (' + escHtml(r.prof.codes[0]) + ')</button>'
        + '<button type="button" class="sim-btn is-derate' + (isDcsTest ? ' is-on' : '') + '" data-dcs-room="' + focusSt.rm.n + '">' + (isDcsTest ? 'Release DCS' : 'DCS Hold') + '</button>'
        + '<button type="button" class="sim-btn' + (skuTestOverride === null ? ' is-on' : '') + '" data-sku-ovr="">SKU Auto</button>'
        + '<button type="button" class="sim-btn' + (skuTestOverride === 'B' ? ' is-on' : '') + '" data-sku-ovr="B">SKU B 28kg</button>'
        + '<button type="button" class="sim-btn' + (skuTestOverride === 'C' ? ' is-on' : '') + '" data-sku-ovr="C">SKU C 9kg</button>'
        + '</span>';

    const barCls = p => p >= 1 ? 'bad' : (p >= 0.88 ? 'warn' : '');
    const mCls = r.mastering === 'MASTERED' ? 'run' : (r.mastering === 'VERIFY' ? 'derate' : 'fault');
    el('fanucHero').innerHTML =
        '<div><div class="fh-k">Mastering Status</div>'
        + '<div class="fh-v"><span class="badge ' + mCls + '">' + r.mastering + '</span></div>'
        + '<div class="oem-sub">Code: <strong>' + escHtml(focusSt.faultCode) + '</strong> · Collisions: ' + r.totalColl + '</div></div>'
        + '<div><div class="fh-k">RV-C Grease PM</div>'
        + '<div class="fh-v">' + r.greaseHrs.toLocaleString() + ' / ' + r.greaseLimit.toLocaleString() + ' h</div>'
        + '<div class="fh-bar"><i class="' + barCls(r.greasePct) + '" style="width:' + Math.min(100, Math.round(r.greasePct * 100)) + '%"></i></div></div>'
        + '<div><div class="fh-k">Pulsecoder Battery</div>'
        + '<div class="fh-v">' + r.battMo.toFixed(1) + ' / ' + r.battLimit + ' mo</div>'
        + '<div class="fh-bar"><i class="' + barCls(r.battPct) + '" style="width:' + Math.min(100, Math.round(r.battPct * 100)) + '%"></i></div></div>'
        + '<div><div class="fh-k">Dress-Pack PM</div>'
        + '<div class="fh-v">' + r.dressM.toFixed(2) + ' / ' + r.dressLimit.toFixed(1) + 'M cyc</div>'
        + '<div class="fh-bar"><i class="' + barCls(r.dressPct) + '" style="width:' + Math.min(100, Math.round(r.dressPct * 100)) + '%"></i></div></div>';

    /* Companion Plant OEM Live Telemetry (Siemens PLC, SEW Drive, Siemens RFID, Atlas Copco) */
    const ol = r.oemLive;
    const plcCls = ol.pnCrc >= 10 || ol.plcScanMs >= 6.0 ? ' is-bad' : (ol.pnCrc >= 3 ? ' is-warn' : '');
    const sewCls = ol.sewI2t >= 90 ? ' is-bad' : (ol.sewI2t >= 80 ? ' is-warn' : '');
    const rfidCls = ol.rfidRate < 97.5 ? ' is-bad' : (ol.rfidRate < 99.0 ? ' is-warn' : '');
    const acCls = ol.atlasCpk < 1.25 ? ' is-bad' : (ol.atlasCpk < 1.33 ? ' is-warn' : '');
    el('oemStrip').innerHTML =
        '<div class="oem-card' + plcCls + '"><div class="ok">Siemens S7-1517F PLC</div>'
        + '<div class="ov">' + ol.plcScanMs.toFixed(1) + ' ms scan</div>'
        + '<div class="oem-sub">PROFINET IRT · CRC: ' + ol.pnCrc + '</div></div>'
        + '<div class="oem-card' + sewCls + '"><div class="ok">SEW MDX61B Drive</div>'
        + '<div class="ov">' + ol.sewBusV + ' V · ' + ol.sewI2t + '% I&sup2;t</div>'
        + '<div class="oem-sub">Brake BG1.5 · MOVIGEAR</div></div>'
        + '<div class="oem-card' + rfidCls + '"><div class="ok">Siemens RF340R RFID</div>'
        + '<div class="ov">' + ol.rfidRate.toFixed(1) + '% read</div>'
        + '<div class="oem-sub">MDS D424 · ' + ol.rfidRssi + ' dB margin</div></div>'
        + '<div class="oem-card' + acCls + '"><div class="ok">Atlas Copco PF6000</div>'
        + '<div class="ov">Cpk ' + ol.atlasCpk.toFixed(2) + '</div>'
        + '<div class="oem-sub">Tensor STR61 · ' + ol.atlasCycs.toLocaleString() + ' cyc</div></div>';

    /* Live 7-Segment Trapezoidal S-Curve Motion Profile & Kinematics Strip */
    const mNow = lineState ? lineState.machines.get(focusSt.rm.n) : null;
    const telNow = robotCellTelemetry(focusSt, mNow);
    const famNow = telNow.fam || fanucFamilyFor(focusSt.rm.program);
    if (el('dhSpecStrip')) {
        const d = famNow.dhMm;
        const wc = famNow.wristCoupling;
        const pd = telNow.payload || { eoatKg: 14, partKg: 14, totalKg: 28, maxKg: famNow.payloadMax, payloadPct: 20, inertiaDeltaS: 0.14, staticJ2Nm: 180, dynJ2Nm: 40, i2tPct: 48 };
        el('dhSpecStrip').innerHTML =
            '<span><strong>' + escHtml(famNow.model) + '</strong> · Reach <strong>' + famNow.reachMm + 'mm</strong> · Payload <strong id="dhPay">' + pd.totalKg + '/' + pd.maxKg + 'kg</strong> (' + pd.payloadPct + '% · EOAT ' + pd.eoatKg + ' + SKU ' + telNow.sku + ' ' + pd.partKg + 'kg) · Inertia Δt <strong>+' + pd.inertiaDeltaS.toFixed(2) + 's</strong></span>'
            + '<span>DH: D1 ' + d.D1 + ' · A1 ' + d.A1 + ' · A2 ' + d.A2 + ' · D4 ' + d.D4 + ' · D6 ' + d.D6
            + ' · J2 Static/Dyn <strong id="dhJ2Nm">' + pd.staticJ2Nm + '/' + pd.dynJ2Nm + ' Nm</strong> · I²t <strong id="dhI2t">' + pd.i2tPct + '%</strong>'
            + ' · DCS <strong id="dhDcs" style="color:' + (telNow.dcsHold ? '#9a651a' : 'var(--run)') + '">' + (telNow.dcsHold ? 'INTERLOCK HOLD' : 'ZONE CLEAR') + '</strong>'
            + (telNow.singularityGuard ? ' · <strong style="color:#9a651a">SINGULARITY GUARD</strong>' : ' · <strong style="color:var(--run)">WRIST CLEAR</strong>') + '</span>';
    }
    const mpSvg = (() => {
        const w = 420, h = 92, pl = 30, pr = 10, pt = 14, pb = 22;
        const iw = w - pl - pr, ih = h - pt - pb;
        const segs = [
            { name: 'PICK', u0: 0.00, u1: 0.22, peak: 0.72, fill: 'rgba(67,76,86,0.12)', stroke: '#434c56' },
            { name: 'MOVE', u0: 0.22, u1: 0.42, peak: 0.98, fill: 'rgba(203,167,82,0.18)', stroke: '#9a7a33' },
            { name: WORK_VERB[focusSt.rm.program] || 'WORK', u0: 0.42, u1: 0.80, peak: 0.48, fill: 'rgba(36,89,56,0.14)', stroke: '#245938' },
            { name: 'HOME', u0: 0.80, u1: 1.00, peak: 0.82, fill: 'rgba(67,76,86,0.10)', stroke: '#434c56' },
        ];
        let paths = '';
        let labels = '';
        segs.forEach(sg => {
            const pts = [];
            for (let k = 0; k <= 16; k++) {
                const frac = k / 16;
                const v = trapezoidalSCurve(frac, 0.26).vNorm * sg.peak * (telNow.overridePct / 100);
                const px = pl + (sg.u0 + frac * (sg.u1 - sg.u0)) * iw;
                const py = pt + (1 - v) * ih;
                pts.push(px.toFixed(1) + ',' + py.toFixed(1));
            }
            const x0 = (pl + sg.u0 * iw).toFixed(1), x1 = (pl + sg.u1 * iw).toFixed(1), yb = (pt + ih).toFixed(1);
            paths += '<polygon points="' + x0 + ',' + yb + ' ' + pts.join(' ') + ' ' + x1 + ',' + yb + '" fill="' + sg.fill + '"/>'
                + '<polyline fill="none" stroke="' + sg.stroke + '" stroke-width="1.7" points="' + pts.join(' ') + '"/>';
            labels += '<text x="' + (pl + ((sg.u0 + sg.u1) * 0.5) * iw).toFixed(1) + '" y="' + (h - 6) + '" text-anchor="middle">' + sg.name + '</text>';
        });
        const cx = (pl + Math.max(0, Math.min(1, telNow.u || 0)) * iw).toFixed(1);
        return '<svg viewBox="0 0 ' + w + ' ' + h + '" aria-label="7-segment trapezoidal S-curve velocity profile">'
            + '<line x1="' + pl + '" y1="' + (pt + ih) + '" x2="' + (pl + iw) + '" y2="' + (pt + ih) + '" stroke="#181b1f" stroke-width="1"/>'
            + '<line x1="' + pl + '" y1="' + pt + '" x2="' + pl + '" y2="' + (pt + ih) + '" stroke="#181b1f" stroke-width="1"/>'
            + paths
            + '<line id="mpCursor" x1="' + cx + '" y1="' + pt + '" x2="' + cx + '" y2="' + (pt + ih) + '" stroke="#a33226" stroke-width="1.6"/>'
            + '<g font-family="IBM Plex Mono, monospace" font-size="8.5" fill="#6b7178">'
            + '<text x="' + pl + '" y="9" fill="#181b1f" font-weight="700">7-SEG S-CURVE VELOCITY v(t) · CNT/FINE PLANNER</text>'
            + '<text x="4" y="' + (pt + 6) + '">100%</text><text x="12" y="' + (pt + ih) + '">0</text>'
            + labels + '</g></svg>';
    })();
    const ovCls = telNow.overridePct === 0 ? 'bad' : (telNow.overridePct < 100 ? 'warn' : 'good');
    const muCls = telNow.mu < 0.18 ? 'bad' : (telNow.mu < 0.30 ? 'warn' : 'good');
    if (el('motionCard')) {
        el('motionCard').innerHTML = '<div>' + mpSvg + '</div>'
            + '<div class="motion-stats">'
            + '<div class="motion-stat"><div class="mk">TCP Linear Speed</div><div class="mv" id="mpTcpV">' + telNow.tcpSpeedMmS + ' mm/s</div></div>'
            + '<div class="motion-stat"><div class="mk">Fanuc Override</div><div class="mv ' + ovCls + '" id="mpOverride">' + telNow.overridePct + '%</div></div>'
            + '<div class="motion-stat"><div class="mk">Manipulability μ</div><div class="mv ' + muCls + '" id="mpMu">' + telNow.mu.toFixed(2) + '</div></div>'
            + '<div class="motion-stat"><div class="mk">Peak Joint Vel</div><div class="mv" id="mpPeakW">' + telNow.peakVelPct + '% wMax</div></div>'
            + '</div>';
    }

    const jSpecNow = telNow.jSpec || JOINT_SPEC;
    el('axisBody').innerHTML = r.axes.map((a, j) => {
        const cls = a.health === 'ALARM' ? 'fault' : (a.health === 'ELEVATED' ? 'derate' : 'run');
        const wRaw = j === 5 ? telNow.dq6Motor : (j === 4 ? telNow.dq5Motor : telNow.dq[j]);
        const wDeg = Math.round(Math.abs(wRaw * 180 / Math.PI));
        const marg = telNow.softMargins ? telNow.softMargins[j] : 90;
        return '<tr>'
            + '<td><strong>' + a.ax + '</strong></td>'
            + '<td>' + a.red + '</td>'
            + '<td class="num" id="axT' + j + '">' + a.baseTorque + '%</td>'
            + '<td class="num" id="axI' + j + '">' + a.baseCurrent.toFixed(1) + ' A</td>'
            + '<td class="num" id="axW' + j + '">' + wDeg + ' / ' + jSpecNow[j].wMax + '</td>'
            + '<td class="num" id="axM' + j + '">' + marg + '&deg;</td>'
            + '<td class="num">' + a.temp + '&deg;C</td>'
            + '<td class="num">' + a.coll + '</td>'
            + '<td><span class="badge ' + cls + '">' + a.health + '</span></td>'
            + '</tr>';
    }).join('');

    const activeCodes = new Set(reliabilityModel.gates.filter(g => g.down || g.degraded).map(g => g.faultCode));
    el('alarmBookBody').innerHTML = ALARM_PLAYBOOK.map(al => {
        const hit = activeCodes.has(al.code);
        return '<tr class="is-click' + (hit ? ' is-sel' : '') + '" data-alarm-code="' + escHtml(al.code) + '">'
            + '<td><strong>' + al.code + '</strong>' + (hit ? '<span class="oem-sub" style="color:var(--accent)">ACTIVE · CLICK RCA</span>' : '<span class="oem-sub">Click for RCA</span>') + '</td>'
            + '<td>' + al.oem + '</td>'
            + '<td>' + escHtml(al.meaning) + '</td>'
            + '<td>' + escHtml(al.response) + '</td>'
            + '</tr>';
    }).join('');
}

function syncAxisLive(mtr) {
    if (!lineState || !reliabilityModel) return;
    const focusSt = activeRobotStation(reliabilityModel.gates, mtr);
    if (!focusSt || !focusSt.rel) return;
    const m = lineState.machines.get(focusSt.rm.n);
    const tel = robotCellTelemetry(focusSt, m);
    const loadMult = tel.down ? 0.12 : (tel.working ? 1.18 : (tel.mode === 'starve' ? 0.34 : 0.92));
    const jSpec = tel.jSpec || JOINT_SPEC;
    focusSt.rel.axes.forEach((a, j) => {
        const dyn = Math.abs(Math.sin(motion.t * (1.8 + j * 0.37) + tel.q[j]));
        const tq = Math.min(99, Math.max(4, Math.round(a.baseTorque * loadMult + dyn * (tel.down ? 2 : 9))));
        const cur = Math.max(0.4, +(a.baseCurrent * (0.45 + (tq / Math.max(1, a.baseTorque)) * 0.58)).toFixed(1));
        const wRaw = j === 5 ? tel.dq6Motor : (j === 4 ? tel.dq5Motor : tel.dq[j]);
        const wDeg = Math.round(Math.abs(wRaw * 180 / Math.PI));
        const marg = tel.softMargins ? tel.softMargins[j] : 90;
        setTextCached('axT' + j, tq + '%');
        setTextCached('axI' + j, cur.toFixed(1) + ' A');
        setTextCached('axW' + j, wDeg + ' / ' + jSpec[j].wMax);
        setTextCached('axM' + j, marg + '°');
    });
    setTextCached('mpTcpV', tel.tcpSpeedMmS + ' mm/s');
    setTextCached('mpOverride', tel.overridePct + '%');
    setTextCached('mpMu', tel.mu.toFixed(2));
    setTextCached('mpPeakW', tel.peakVelPct + '% wMax');
    if (tel.payload) {
        setTextCached('dhPay', tel.payload.totalKg + '/' + tel.payload.maxKg + 'kg');
        setTextCached('dhJ2Nm', tel.payload.staticJ2Nm + '/' + tel.payload.dynJ2Nm + ' Nm');
        setTextCached('dhI2t', tel.payload.i2tPct + '%');
    }
    setTextCached('dhDcs', tel.dcsHold ? 'INTERLOCK HOLD' : 'ZONE CLEAR');
    const curLine = el('mpCursor');
    if (curLine) {
        const cx = (30 + Math.max(0, Math.min(1, tel.u || 0)) * 380).toFixed(1);
        if (curLine._x !== cx) { curLine.setAttribute('x1', cx); curLine.setAttribute('x2', cx); curLine._x = cx; }
    }
}

function fmtShiftTime(min) {
    const clamped = Math.max(0, Math.min(480, Math.round(min)));
    const hh = 6 + Math.floor(clamped / 60);
    const mm = clamped % 60;
    return pad(hh, 2) + ':' + pad(mm, 2);
}

/* ================= MODULE 07 · SHIFT 1 TIMELINE & LIVE REPLAY ENGINE ================= */

function buildShiftEvents(gates) {
    const key = params.seed + ':' + params.day + ':' + gates.length;
    if (shiftReplay.sig === key && shiftReplay.events.length) return shiftReplay.events;
    const rs = mulberry32(mix(mix(params.seed, 997), params.day * 17 + 5));
    const templates = [
        { start: 34,  dur: 12, kind: 'smed',   prog: 'PRESS', code: 'SMED-B',  desc: 'SKU A → B die & EOAT changeover' },
        { start: 96,  dur: 18, kind: 'derate', prog: 'ST06',  code: 'PF6K-E204', desc: 'Atlas Copco PF6000 torque Cpk drift (1.19)' },
        { start: 162, dur: 14, kind: 'fault',  prog: 'WELD',  code: 'SRVO-050',  desc: 'Collision Detect disturbance spike on J2' },
        { start: 238, dur: 24, kind: 'derate', prog: 'WELD',  code: 'SRVO-053',  desc: 'J2 RV-320C reducer thermal CBM derate (67°C)' },
        { start: 308, dur: 11, kind: 'fault',  prog: 'ASRS',  code: 'SEW-F08',   desc: 'SEW MDX61B roller drive speed monitor trip' },
        { start: 382, dur: 10, kind: 'smed',   prog: 'ASSY',  code: 'SMED-C',  desc: 'SKU B → C fixture nest & socket changeover' },
        { start: 428, dur: 16, kind: 'fault',  prog: 'LASER', code: 'MOTN-017',  desc: 'J5 wrist singularity limit stop during trim' },
    ];
    const events = templates.map((tp, idx) => {
        const st = gates.find(g => g.rm.program === tp.prog || (g.rel && g.rel.stnId === tp.prog))
            || gates[Math.floor(rs() * gates.length)] || gates[0];
        const jitter = Math.round((rs() - 0.5) * 20);
        const start = Math.max(8, Math.min(452, tp.start + jitter));
        const dur = Math.max(6, tp.dur + Math.round((rs() - 0.5) * 6));
        const lostJph = tp.kind === 'fault' ? Math.round(dur * 3.8) : (tp.kind === 'derate' ? Math.round(dur * 1.1) : Math.round(dur * 2.2));
        return {
            id: 'SH-' + (idx + 1),
            start, end: Math.min(478, start + dur), dur,
            kind: tp.kind,
            roomN: st ? st.rm.n : 1,
            stnId: st && st.rel ? st.rel.stnId : 'ST01',
            prog: st ? st.rm.program : 'WELD',
            code: tp.code,
            desc: tp.desc,
            lostJph,
        };
    }).sort((a, b) => a.start - b.start);
    shiftReplay.events = events;
    shiftReplay.sig = key;
    return events;
}

function renderShiftTimeline() {
    if (!reliabilityModel || !el('shiftTrackWrap')) return;
    const events = buildShiftEvents(reliabilityModel.gates);
    const w = 960, h = 44, pl = 14, pr = 14, trackY = 12, trackH = 14;
    const iw = w - pl - pr;
    const xOf = m => pl + (Math.max(0, Math.min(480, m)) / 480) * iw;

    let bars = '<rect x="' + pl + '" y="' + trackY + '" width="' + iw + '" height="' + trackH + '" fill="rgba(36,89,56,0.16)" stroke="#181b1f" stroke-width="0.9"/>';
    events.forEach(ev => {
        const x0 = xOf(ev.start), x1 = xOf(ev.end);
        const col = ev.kind === 'fault' ? '#a33226' : (ev.kind === 'derate' ? '#b87a24' : '#434c56');
        bars += '<rect x="' + x0.toFixed(1) + '" y="' + trackY + '" width="' + Math.max(3, x1 - x0).toFixed(1) + '" height="' + trackH + '" fill="' + col + '" opacity="0.86">'
            + '<title>' + fmtShiftTime(ev.start) + ' ' + ev.stnId + ' ' + ev.code + ' (' + ev.dur + 'm)</title></rect>';
        bars += '<circle cx="' + ((x0 + x1) * 0.5).toFixed(1) + '" cy="' + (trackY - 4) + '" r="2.6" fill="' + col + '"/>';
    });
    let ticks = '';
    for (let hr = 0; hr <= 8; hr += 2) {
        const tx = xOf(hr * 60);
        const anchor = hr === 0 ? 'start' : (hr === 8 ? 'end' : 'middle');
        ticks += '<line x1="' + tx.toFixed(1) + '" y1="' + (trackY + trackH) + '" x2="' + tx.toFixed(1) + '" y2="' + (trackY + trackH + 4) + '" stroke="#6b7178" stroke-width="1"/>'
            + '<text x="' + tx.toFixed(1) + '" y="' + (h - 2) + '" text-anchor="' + anchor + '" font-family="IBM Plex Mono, monospace" font-size="9" fill="#6b7178">' + pad(6 + hr, 2) + ':00</text>';
    }
    const cx = xOf(shiftReplay.min).toFixed(1);
    el('shiftTrackWrap').innerHTML = '<svg id="shiftSvg" viewBox="0 0 ' + w + ' ' + h + '" aria-label="Shift 1 8-hour operational timeline">'
        + bars + ticks
        + '<line id="shiftCursor" x1="' + cx + '" y1="4" x2="' + cx + '" y2="' + (trackY + trackH + 5) + '" stroke="#181b1f" stroke-width="2"/>'
        + '<polygon id="shiftHead" points="' + (parseFloat(cx) - 4).toFixed(1) + ',3 ' + (parseFloat(cx) + 4).toFixed(1) + ',3 ' + cx + ',9" fill="#181b1f"/>'
        + '</svg>';

    const faultCnt = events.filter(e => e.kind === 'fault').length;
    const lostTotal = events.reduce((s, e) => s + e.lostJph, 0);
    setTextCached('shiftSummaryTxt', faultCnt + ' stops · −' + lostTotal + ' JPH impact');
    syncShiftRibbon();
    attachShiftScrub();
}

function syncShiftRibbon() {
    const clk = el('shiftClock');
    if (clk) clk.textContent = fmtShiftTime(shiftReplay.min) + (shiftReplay.active ? ' (REPLAY)' : ' (LIVE)');
    const rib = el('shiftRibbon');
    if (!rib) return;
    const ev = shiftReplay.active
        ? shiftReplay.events.find(e => shiftReplay.min >= e.start && shiftReplay.min <= e.end)
        : null;
    rib.className = 'shift-ribbon' + (ev ? (ev.kind === 'fault' ? ' is-fault' : (ev.kind === 'derate' ? ' is-derate' : '')) : '');
    if (ev) {
        rib.innerHTML = '<span><strong>' + fmtShiftTime(ev.start) + '–' + fmtShiftTime(ev.end) + '</strong> · '
            + escHtml(ev.stnId + ' ' + ev.prog) + ' · <strong>' + escHtml(ev.code) + '</strong> — ' + escHtml(ev.desc)
            + ' (−' + ev.dur + 'm · −' + ev.lostJph + ' JPH)</span>'
            + '<button type="button" class="mini-btn warn shift-drill" data-room="' + ev.roomN + '" data-code="' + escHtml(ev.code) + '">Inspect RCA</button>';
    } else if (shiftReplay.active) {
        rib.innerHTML = '<span><strong>' + fmtShiftTime(shiftReplay.min) + ' REPLAY</strong> · All 10 stations nominal running within 14.7s takt.</span>'
            + '<span id="shiftSummaryTxt">Drag scrubber or tap Next Incident</span>';
    } else {
        const faultCnt = shiftReplay.events.filter(e => e.kind === 'fault').length;
        const lostTotal = shiftReplay.events.reduce((s, e) => s + e.lostJph, 0);
        rib.innerHTML = '<span>Drag timeline or tap <strong>Next Incident</strong> to replay Shift 1 (06:00–14:00) on the live line.</span>'
            + '<span id="shiftSummaryTxt">' + faultCnt + ' stops · −' + lostTotal + ' JPH impact</span>';
    }
}

function exitShiftReplay(silent) {
    shiftReplay.playing = false;
    if (el('shiftPlayBtn')) el('shiftPlayBtn').textContent = 'Replay';
    if (shiftReplay.active) {
        shiftReplay.active = false;
        shiftReplay.activeEvId = null;
        shiftReplay.min = 480;
        stationOverrides.clear();
        if (shiftReplay.savedOv) {
            shiftReplay.savedOv.forEach((v, k) => stationOverrides.set(k, v));
            shiftReplay.savedOv = null;
        }
        if (view && !silent) {
            syncStations();
            renderWorkbench();
            const mtr = lineMetrics();
            drawSheet(view.geom, view.duty, motion.t, mtr);
            syncBoard(mtr);
        }
    }
    renderShiftTimeline();
}

function applyShiftMinute(min) {
    const clamped = Math.max(0, Math.min(480, min));
    if (clamped >= 479) { exitShiftReplay(false); return; }
    if (!shiftReplay.active) {
        shiftReplay.savedOv = new Map(stationOverrides);
        shiftReplay.active = true;
    }
    shiftReplay.min = clamped;
    const ev = shiftReplay.events.find(e => clamped >= e.start && clamped <= e.end) || null;
    const evId = ev ? ev.id : null;
    if (evId !== shiftReplay.activeEvId) {
        shiftReplay.activeEvId = evId;
        stationOverrides.clear();
        if (ev) {
            if (ev.kind === 'fault') stationOverrides.set(ev.roomN, 'fault');
            else if (ev.kind === 'derate') stationOverrides.set(ev.roomN, 'derate');
            inspectCell = ev.roomN;
        }
        if (view) {
            syncStations();
            const mtr = lineMetrics();
            drawSheet(view.geom, view.duty, motion.t, mtr);
            syncBoard(mtr);
        }
    }
    const cur = el('shiftCursor');
    const hd = el('shiftHead');
    if (cur && hd) {
        const cx = (14 + (clamped / 480) * 932).toFixed(1);
        cur.setAttribute('x1', cx); cur.setAttribute('x2', cx);
        hd.setAttribute('points', (parseFloat(cx) - 4).toFixed(1) + ',3 ' + (parseFloat(cx) + 4).toFixed(1) + ',3 ' + cx + ',9');
    }
    syncShiftRibbon();
}

function attachShiftScrub() {
    const wrap = el('shiftTrackWrap');
    if (!wrap || wrap.dataset.bound) return;
    wrap.dataset.bound = '1';
    const scrubTo = clientX => {
        const svg = el('shiftSvg');
        if (!svg) return;
        const r = svg.getBoundingClientRect();
        const vx = ((clientX - r.left) / Math.max(1, r.width)) * 960;
        const frac = Math.max(0, Math.min(1, (vx - 14) / 932));
        applyShiftMinute(frac * 480);
    };
    wrap.addEventListener('pointerdown', e => {
        shiftReplay.scrubbing = true;
        shiftReplay.playing = false;
        if (el('shiftPlayBtn')) el('shiftPlayBtn').textContent = 'Replay';
        try { wrap.setPointerCapture(e.pointerId); } catch (_) {}
        scrubTo(e.clientX);
    });
    wrap.addEventListener('pointermove', e => {
        if (!shiftReplay.scrubbing) return;
        scrubTo(e.clientX);
    });
    const end = e => {
        if (!shiftReplay.scrubbing) return;
        shiftReplay.scrubbing = false;
        try { wrap.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    wrap.addEventListener('pointerup', end);
    wrap.addEventListener('pointercancel', end);
    wrap.addEventListener('keydown', e => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); applyShiftMinute(shiftReplay.min - 15); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); applyShiftMinute(shiftReplay.min + 15); }
        else if (e.key === 'Home') { e.preventDefault(); applyShiftMinute(0); }
        else if (e.key === 'End') { e.preventDefault(); exitShiftReplay(false); }
    });
}

/* ================= MODULE 08 · 5-TAB WORKBENCH & FOCUS RIBBON ================= */

function renderFocusRibbon(R) {
    const box = el('focusRibbon');
    if (!box || !R) return;
    const mtr = lineMetrics();
    const focusSt = activeRobotStation(R.gates, mtr);
    if (!focusSt || !focusSt.rel) return;
    const r = focusSt.rel;
    const stCls = focusSt.down ? 'fault' : (focusSt.degraded ? 'derate' : 'run');
    const stTxt = focusSt.down ? ('FAULT · ' + (focusSt.faultCode || r.activeCode))
        : (focusSt.degraded ? ('DERATE · ' + (focusSt.faultCode || r.activeCode)) : 'NOMINAL');
    const pinTxt = inspectCell != null ? 'PINNED' : 'AUTO BOTTLENECK';
    const liveRpn = R.fmea[0] ? (stationOverrides.get(R.fmea[0].roomN) === 'run' ? R.fmea[0].S * Math.max(1, R.fmea[0].O - 2) * R.fmea[0].D : R.fmea[0].rpn) : 0;
    setTextCached('tabRcaCnt', 'RPN ' + liveRpn);
    box.innerHTML =
        '<div class="fr-meta">'
        + '<span>ACTIVE FOCUS (' + pinTxt + '):</span>'
        + '<strong>' + escHtml(r.stnId + ' ' + focusSt.rm.program) + '</strong>'
        + '<span>' + escHtml(r.prof.robot.replace('FANUC ', '')) + '</span>'
        + '<span class="badge ' + stCls + '">' + escHtml(stTxt) + '</span>'
        + '<span>OEE <strong>' + Math.round((mtr.oee || 0) * 100) + '%</strong> · Takt <strong>' + R.takt.toFixed(1) + 's</strong></span>'
        + '</div>'
        + '<div class="fr-acts">'
        + '<button class="fr-btn' + (activeWbTab === 'fanuc' ? ' is-cur' : '') + '" type="button" data-fr-tab="fanuc">6-Axis Cell</button>'
        + '<button class="fr-btn' + (activeWbTab === 'maint' ? ' is-cur' : '') + '" type="button" data-fr-tab="maint">PM &amp; Spares</button>'
        + '<button class="fr-btn' + (activeWbTab === 'rca' ? ' is-cur' : '') + '" type="button" data-fr-alarm="' + escHtml(focusSt.faultCode || r.activeCode) + '" data-fr-room="' + focusSt.rm.n + '">Inspect RCA</button>'
        + '<button class="fr-btn' + (activeWbTab === 'handover' ? ' is-cur' : '') + '" type="button" data-fr-tab="handover">Handover</button>'
        + (inspectCell != null ? '<button class="fr-btn" type="button" data-fr-clear="1">Auto Focus</button>' : '')
        + '</div>';
}

function renderWorkbench() {
    reliabilityModel = buildReliabilityModel();
    if (!reliabilityModel) return;
    const R = reliabilityModel;
    const focusSt = activeRobotStation(R.gates, lineMetrics());
    /* Update tab badges via dirty-checked cache (zero innerHTML thrash) */
    setTextCached('tabRelCnt', R.lineMtbf + 'h');
    setTextCached('tabFanucCnt', focusSt && focusSt.rel ? focusSt.rel.stnId : 'ST01');
    setTextCached('tabMaintCnt', 'PM ' + R.pmCompliance + '%');
    setTextCached('tabRcaCnt', 'RPN ' + (R.fmea[0] ? R.fmea[0].rpn : 0));
    setTextCached('tabHoCnt', 'S1→S2');
    wbDirty = { rel: true, fanuc: true, maint: true, rca: true, handover: true };
    renderFocusRibbon(R);
    renderWbTab(activeWbTab);
    renderShiftTimeline();
}

function renderWbTab(tab) {
    if (!reliabilityModel) return;
    const R = reliabilityModel;
    renderFocusRibbon(R);
    const focusSt = activeRobotStation(R.gates, lineMetrics());
    wbDirty[tab] = false;

    if (tab === 'rel') {
        el('relSummary').innerHTML =
            '<div class="kpi-mini"><div class="k">Line MTBF</div><div class="v">' + R.lineMtbf + ' h</div></div>'
            + '<div class="kpi-mini"><div class="k">Mean MTTR</div><div class="v">' + R.lineMttr + ' min</div></div>'
            + '<div class="kpi-mini"><div class="k">Mean MTTF</div><div class="v">' + R.lineMttf + ' h</div></div>'
            + '<div class="kpi-mini"><div class="k">Repeat Faults</div><div class="v ' + (R.repeatStations.length ? 'bad' : 'good') + '">' + pad(R.repeatStations.length, 2) + ' stn</div></div>';

        el('relMatrixBody').innerHTML = R.gates.map(st => {
            const r = st.rel;
            const cyc = expectedCycle(st).total;
            const isBn = R.bn && R.bn.rm.n === st.rm.n;
            const isSel = focusSt && focusSt.rm.n === st.rm.n;
            const stCls = st.down ? 'fault' : (st.degraded ? 'derate' : 'run');
            const stTxt = st.down ? ('FAULT · ' + st.faultCode) : (st.degraded ? ('DERATE · ' + (r.cbmTrigger ? r.cbmTrigger.short : 'CBM')) : 'RUNNING');
            return '<tr class="is-click' + (isSel ? ' is-sel' : '') + '" data-room="' + st.rm.n + '">'
                + '<td><strong>' + r.stnId + ' ' + st.rm.program + '</strong>'
                + (isBn ? ' <span class="badge derate">BN</span>' : '')
                + '<span class="oem-sub">' + r.prof.robot + ' · ' + r.prof.aux + '</span></td>'
                + '<td><span class="badge ' + stCls + '">' + stTxt + '</span></td>'
                + '<td class="num"><strong>' + cyc.toFixed(1) + 's</strong> / ' + R.takt.toFixed(1) + 's</td>'
                + '<td class="num">' + r.mtbfHrs + 'h</td>'
                + '<td class="num">' + r.mttrMin + 'm</td>'
                + '<td class="num">' + r.mttfHrs + 'h</td>'
                + '<td>' + (r.isRepeat
                    ? ('<span class="badge repeat">REPEAT &times;' + r.repeatCount + ' · ' + r.repeatCode + '</span>')
                    : ('<span class="oem-sub">β=' + r.prof.beta.toFixed(2) + ' · stable</span>')) + '</td>'
                + '</tr>';
        }).join('');

        el('weibullBox').innerHTML = buildWeibullSvg(R.gates);
        el('lambdaBox').innerHTML = buildLambdaSvg(R.gates);
        attachLambdaScrub();

        let cum = 0;
        const maxMins = Math.max(1, R.pareto[0] ? R.pareto[0].mins : 1);
        el('paretoList').innerHTML = R.pareto.map(p => {
            cum += p.mins;
            const cumPct = Math.round((cum / R.paretoTotal) * 100);
            const wPct = Math.round((p.mins / maxMins) * 100);
            const al = ALARM_BY_CODE[p.code];
            const isRep = p.cnt >= 3;
            return '<div class="pareto-row is-click" data-alarm-code="' + escHtml(p.code) + '" title="Click to drill down to root cause & 5-Why">'
                + '<div><strong>' + p.code + '</strong><span class="oem-sub">' + (al ? al.oem : 'OEM') + '</span></div>'
                + '<div><div class="pareto-bar"><i class="' + (isRep ? 'is-rep' : '') + '" style="width:' + wPct + '%"></i></div>'
                + '<span class="oem-sub">' + (al ? al.meaning : '') + (isRep ? (' · REPEAT ×' + p.cnt) : '') + ' · Click for RCA</span></div>'
                + '<div style="text-align:right"><strong>' + p.mins + 'm</strong></div>'
                + '<div style="text-align:right;color:var(--mute)">' + cumPct + '%</div>'
                + '</div>';
        }).join('');
        return;
    }

    if (tab === 'fanuc') {
        renderFanucPane(focusSt);
        return;
    }

    if (tab === 'maint') {
        const openWo = view.duty.orders.filter(o => o.state === 'OPEN' && !completedWOs.has(o.key)).length;
        const overduePm = R.pmTasks.filter(t => t.overdue).length;
        el('maintSummary').innerHTML =
            '<div class="kpi-mini"><div class="k">PM Compliance</div><div class="v ' + (R.pmCompliance >= 90 ? 'good' : 'bad') + '">' + R.pmCompliance + '%</div></div>'
            + '<div class="kpi-mini"><div class="k">Open WOs</div><div class="v">' + pad(openWo, 2) + '</div></div>'
            + '<div class="kpi-mini"><div class="k">Overdue PMs</div><div class="v ' + (overduePm ? 'bad' : 'good') + '">' + pad(overduePm, 2) + '</div></div>'
            + '<div class="kpi-mini"><div class="k">CBM Active</div><div class="v ' + (R.cbmItems.length ? 'bad' : 'good') + '">' + pad(R.cbmItems.length, 2) + '</div></div>';

        const ms = el('maintStatus');
        if (ms) ms.textContent = auditLog.length
            ? (auditLog.length + ' audit record' + (auditLog.length === 1 ? '' : 's') + ' · latest: ' + auditLog[0].stn + ' ' + auditLog[0].action)
            : 'Click Acknowledge or Complete to clear station derates and write an audit record.';

        el('cbmList').innerHTML = R.cbmItems.length
            ? R.cbmItems.map(c =>
                '<div class="cbm-card ' + (c.severity === 'FAULT' ? 'is-fault' : 'is-trip') + ' is-click" data-room="' + c.roomN + '" style="cursor:pointer">'
                + '<div class="cbm-top"><span>' + c.stnId + ' ' + c.prog + ' · ' + c.code + '</span>'
                + '<span class="badge ' + (c.severity === 'FAULT' ? 'fault' : 'derate') + '">' + c.severity + '</span></div>'
                + '<div>' + escHtml(c.metric) + '</div>'
                + '<div class="cbm-top" style="margin-top:4px">'
                + '<span class="oem-sub">' + c.robot + ' · Clears derate &amp; logs audit</span>'
                + '<button type="button" class="mini-btn ok ack-cbm" data-ack-room="' + c.roomN + '" data-ack-code="' + escHtml(c.code) + '" data-ack-stn="' + escHtml(c.stnId + ' ' + c.prog) + '">Acknowledge</button>'
                + '</div>'
                + '</div>'
            ).join('')
            : '<div class="empty">All CBM channels within normal operating envelope.</div>';

        el('pmCompSub').textContent = R.pmCompliance + '% compliant · ' + overduePm + ' overdue';
        el('pmBody').innerHTML = R.pmTasks.slice(0, 10).map(t => {
            const cls = t.overdue ? 'fault' : (t.soon ? 'derate' : 'run');
            const lbl = t.overdue ? 'OVERDUE' : (t.soon ? 'DUE SOON' : 'ON TRACK');
            const actionCell = (t.overdue || t.soon)
                ? '<button type="button" class="mini-btn ' + (t.overdue ? 'warn' : 'ok') + ' pm-done" data-pm-room="' + t.roomN + '" data-pm-task="' + escHtml(t.task) + '" data-pm-stn="' + escHtml(t.stnId + ' ' + t.prog) + '">' + (t.overdue ? 'Overdue · Done' : 'Complete') + '</button>'
                : '<span class="badge ' + cls + '">' + lbl + '</span>';
            return '<tr class="is-click" data-room="' + t.roomN + '">'
                + '<td><strong>' + t.stnId + '</strong></td>'
                + '<td>' + escHtml(t.task) + '<span class="oem-sub">' + t.prog + ' · ' + t.interval + '</span></td>'
                + '<td class="num">' + t.dueStr + '</td>'
                + '<td>' + actionCell + '</td>'
                + '</tr>';
        }).join('');

        if (el('forecastSvgBox') && R.weibullForecast) {
            el('forecastSvgBox').innerHTML = buildForecastSvg(R.weibullForecast);
            el('forecastBody').innerHTML = R.weibullForecast.slice(0, 6).map(f => {
                const aCls = f.action === 'ORDER NOW' ? 'fault' : (f.action === 'SCHEDULE PM' ? 'derate' : 'run');
                return '<tr class="is-click" data-room="' + f.roomN + '">'
                    + '<td><strong>' + f.stnId + ' ' + f.prog + '</strong><span class="oem-sub">' + f.spare.oem + ' ' + f.spare.part + ' · ' + f.spare.lead + ' lead</span></td>'
                    + '<td class="num">' + f.p30 + '%</td>'
                    + '<td class="num">' + f.p60 + '%</td>'
                    + '<td class="num"><strong>' + f.p90 + '%</strong></td>'
                    + '<td><span class="badge ' + aCls + '">' + f.action + '</span></td>'
                    + '</tr>';
            }).join('');
        }

        renderAuditTable();

        el('sparesBody').innerHTML = R.spares.map(s => {
            const vCls = s.ved === 'VITAL' ? 'vital' : 'ess';
            const rCls = s.risk === 'STOCKOUT' ? 'fault' : (s.risk === 'LOW' ? 'derate' : 'run');
            return '<tr>'
                + '<td><strong>' + s.oem + '</strong> ' + s.part + '<span class="oem-sub">' + s.desc + '</span></td>'
                + '<td><span class="badge ' + vCls + '">' + s.ved + '</span></td>'
                + '<td class="num">' + s.stock + ' / ' + s.min + '</td>'
                + '<td class="num">' + s.lead + '</td>'
                + '<td><span class="badge ' + rCls + '">' + s.risk + '</span></td>'
                + '</tr>';
        }).join('');
        renderRegister(view.duty.orders);
        return;
    }

    if (tab === 'rca') {
        const byCodeSt = focusedAlarmCode
            ? R.gates.find(g => g.faultCode === focusedAlarmCode || g.rel.repeatCode === focusedAlarmCode || g.rel.prof.codes.includes(focusedAlarmCode))
            : null;
        const rcaSt = byCodeSt
            || ((focusSt && (focusSt.down || focusSt.degraded || focusSt.rel.isRepeat))
                ? focusSt
                : (R.repeatStations[0] || focusSt || R.gates[0]));
        if (rcaSt && rcaSt.rel) {
            const rr = rcaSt.rel;
            const code = (focusedAlarmCode && ALARM_BY_CODE[focusedAlarmCode])
                ? focusedAlarmCode
                : (rcaSt.down ? rcaSt.faultCode : rr.repeatCode);
            const alObj = ALARM_BY_CODE[code] || ALARM_PLAYBOOK[0];
            const parObj = R.pareto.find(p => p.code === code);
            const spObj = (code === 'PF6K-E204') ? R.spares[6] : ((code === 'SEW-F08') ? R.spares[5] : ((code === 'S7-F012') ? R.spares[3] : ((code === 'RF340R-E04') ? R.spares[4] : R.spares[1])));
            const specTxt = code === 'PF6K-E204'
                ? ('Cpk ' + rr.oemLive.atlasCpk.toFixed(2) + ' (Spec ≥ 1.33)')
                : (code === 'SEW-F08'
                    ? ('SEW I²t ' + rr.oemLive.sewI2t + '% (Trip ≥ 90%)')
                    : (code === 'S7-F012'
                        ? ('PLC ' + rr.oemLive.plcScanMs.toFixed(1) + 'ms · CRC ' + rr.oemLive.pnCrc)
                        : (code === 'RF340R-E04'
                            ? ('RFID ' + rr.oemLive.rfidRate.toFixed(1) + '% (Spec ≥ 99%)')
                            : ('J2 ' + rr.peakTemp + '°C (CBM 65°C / Fault 72°C)'))));
            const pillHtml = R.pareto.slice(0, 6).map(p =>
                '<button type="button" class="mini-btn' + (p.code === code ? ' warn' : '') + '" data-alarm-code="' + escHtml(p.code) + '">' + escHtml(p.code) + '</button>'
            ).join('');
            if (el('alarmDrillBox')) {
                el('alarmDrillBox').innerHTML =
                    '<div class="drill-head">'
                    + '<span class="drill-title">Alarm Drill-Down · ' + escHtml(code) + ' (' + escHtml(alObj.oem) + ') — ' + escHtml(alObj.meaning) + '</span>'
                    + '<button type="button" class="mini-btn ok drill-contain" data-room="' + rcaSt.rm.n + '" data-code="' + escHtml(code) + '" data-stn="' + escHtml(rr.stnId + ' ' + rcaSt.rm.program) + '">Log Containment &amp; Clear Derate</button>'
                    + '</div>'
                    + '<div class="drill-pills">' + pillHtml + '</div>'
                    + '<div class="drill-meta">'
                    + '<div class="drill-stat"><div class="dk">Primary Station</div><div class="dv">' + rr.stnId + ' ' + rcaSt.rm.program + '</div></div>'
                    + '<div class="drill-stat"><div class="dk">Live Telemetry vs Spec</div><div class="dv">' + escHtml(specTxt) + '</div></div>'
                    + '<div class="drill-stat"><div class="dk">30d Pareto Loss</div><div class="dv">' + (parObj ? (parObj.mins + 'm · ×' + parObj.cnt) : (rr.mttrMin + 'm MTTR')) + '</div></div>'
                    + '<div class="drill-stat"><div class="dk">Mapped VED Spare</div><div class="dv">' + escHtml(spObj ? (spObj.part + ' (' + spObj.stock + '/' + spObj.min + ')') : 'RV-160C-161') + '</div></div>'
                    + '</div>'
                    + '<div style="font-family:var(--mono);font-size:10px;color:#363c42"><strong>OEM PLAYBOOK:</strong> ' + escHtml(alObj.response) + '</div>';
            }
            el('rcaTitle').textContent = 'RCA / 5-Why · ' + rr.stnId + ' ' + rcaSt.rm.program + ' (' + code + ')';
            el('rcaSub').textContent = rr.prof.robot + ' · ' + rr.prof.aux + ' · Sample data';
            const isAtlas = code === 'PF6K-E204';
            const isSew = code === 'SEW-F08';
            const isPlc = code === 'S7-F012';
            const isRfid = code === 'RF340R-E04';
            const whys = isAtlas ? [
                ['SYMPTOM', rr.stnId + ' Atlas Copco PF6000 logged ' + rr.repeatCount + '× PF6K-E204 torque/angle NOK stops on shift.'],
                ['WHY 1', 'Tensor STR61 rundown curve exceeded upper angle window (+18°) at seated torque.'],
                ['WHY 2', 'Socket drive bit showed 0.45 mm flank rounding and reaction bar play.'],
                ['WHY 3', 'High-duty fastener lot increased peak rundown duty by 22% over baseline.'],
                ['WHY 4', 'Bit replacement was calendar-based (30d) rather than cycle-counter gated in PF6000.'],
                ['ROOT', 'PM trigger uncoupled from PF6000 tightening count; fix: bind CBM alert at 15,000 rundowns & enforce Cpk ≥ 1.33 audit.'],
            ] : isSew ? [
                ['SYMPTOM', rr.stnId + ' SEW MOVIDRIVE MDX61B tripped SEW-F08 speed monitoring during carrier index.'],
                ['WHY 1', 'Inverter current spiked to 148% I_N for 420 ms during pallet acceleration.'],
                ['WHY 2', 'Electromagnetic brake disc dragged intermittently on roller drive shaft.'],
                ['WHY 3', 'BG1.5 brake rectifier drop-out voltage sagged under elevated enclosure ambient (48°C).'],
                ['WHY 4', 'Cabinet filter mat clogged on dusty return lane, raising drive thermal load.'],
                ['ROOT', 'Thermal cabinet maintenance gap; fix: add cabinet ΔT CBM alarm & inspect BG1.5 + brake air-gap at 180d PM.'],
            ] : isPlc ? [
                ['SYMPTOM', rr.stnId + ' Siemens S7-1517F dropped PROFIsafe watchdog (S7-F012), halting upstream line.'],
                ['WHY 1', 'ET 200SP F-DI module reported 3 consecutive missed IRT cyclic frames (> 12 ms).'],
                ['WHY 2', 'Scalance X208 port 4 logged 140+ FCS/CRC errors during adjacent weld firing.'],
                ['WHY 3', 'PROFINET green cable shield clamp loosened inside junction box under floor vibration.'],
                ['WHY 4', '360° EMC shield bonding was not verified after last dress-pack routing change.'],
                ['ROOT', 'EMC shield termination defect; fix: re-terminate M12 D-coded PROFINET drop & monitor SNMP port CRC in CBM.'],
            ] : isRfid ? [
                ['SYMPTOM', rr.stnId + ' Siemens RF340R timed out reading MDS D424 pallet tags (RF340R-E04).'],
                ['WHY 1', 'RF186C interface reported intermittent tag presence during carrier stop.'],
                ['WHY 2', 'Reader mounting bracket shifted to 33 mm air gap (spec ≤ 25 mm).'],
                ['WHY 3', 'Conveyor pallet guide rail wear allowed 6 mm lateral pallet skew.'],
                ['WHY 4', 'Guide wear pads were missing from quarterly mechanical PM inspection checklist.'],
                ['ROOT', 'Mechanical skew + unindexed bracket; fix: dowel-pin RF340R mount at 18 mm gap & add guide-rail wear check.'],
            ] : [
                ['SYMPTOM', rr.stnId + ' ' + rr.prof.robot + ' logged ' + Math.max(2, rr.repeatCount) + '× ' + code + ' stops (' + rr.peakTemp + '°C peak reducer temp).'],
                ['WHY 1', 'J2/J3 servo disturbance torque exceeded 82% threshold during rapid transfer decelerations.'],
                ['WHY 2', 'RV-C cycloidal reducer viscosity degraded with elevated Fe debris (> 140 ppm) at ' + rr.greaseHrs + 'h.'],
                ['WHY 3', 'Grease PM interval stayed fixed at 4,000h despite high-demand line duty & 11% cycle uplift.'],
                ['WHY 4', 'No temperature-gated derate or iron-debris trend was tied to R-30iB torque telemetry.'],
                ['ROOT', 'Time-based grease schedule lagged duty severity; fix: enforce 65°C CBM DERATE, 3,200h grease flush & Fe trend check.'],
            ];
            el('whyBox').innerHTML = whys.map((w, idx) =>
                '<div class="why-step' + (idx === whys.length - 1 ? ' root' : '') + '"><b>' + w[0] + '</b><span>' + escHtml(w[1]) + '</span></div>'
            ).join('');
        }

        el('fmeaBody').innerHTML = R.fmea.map(f => {
            const contained = stationOverrides.get(f.roomN) === 'run';
            const liveO = contained ? Math.max(1, f.O - 2) : f.O;
            const liveRpn = f.S * liveO * f.D;
            const cls = liveRpn >= 150 ? 'fault' : (liveRpn >= 100 ? 'derate' : 'run');
            return '<tr class="is-click" data-room="' + f.roomN + '">'
                + '<td><strong>' + f.stnId + '</strong></td>'
                + '<td>' + escHtml(f.mode) + '<span class="oem-sub">' + f.oem + (contained ? ' · CONTAINED' : '') + '</span></td>'
                + '<td class="num">' + f.S + '</td>'
                + '<td class="num">' + (contained ? ('<strong style="color:var(--run)">' + liveO + '</strong>') : f.O) + '</td>'
                + '<td class="num">' + f.D + '</td>'
                + '<td class="num"><span class="badge ' + cls + '">' + liveRpn + '</span></td>'
                + '<td>' + escHtml(f.mit) + '</td>'
                + '</tr>';
        }).join('');

        renderAndonTable();
        return;
    }

    if (tab === 'handover') {
        renderHandoverPane(R);
        return;
    }
}

function renderHandoverPane(R) {
    if (!R || !el('hoSummary')) return;
    const mtr = lineMetrics();
    const ad = getActiveAdapter();
    const events = buildShiftEvents(R.gates);
    const faults = events.filter(e => e.kind === 'fault');
    const lostJph = events.reduce((s, e) => s + e.lostJph, 0);
    const liveJph = Math.round((mtr.perMin || 0) * 60);
    const targetJph = Math.round(3600 / Math.max(1, R.takt));
    const openWo = view ? view.duty.orders.filter(o => o.state === 'OPEN' && !completedWOs.has(o.key)).length : 0;

    el('hoTitle').textContent = 'Shift 1 → Shift 2 Reliability Handover · Day ' + pad(params.day, 3);
    el('hoMeta').textContent = 'Fanuc Line 04 · Seed ' + params.seed + ' · ' + (ad.isSample ? 'SAMPLE PLANT DATA' : ('LIVE ' + ad.protocol)) + ' · Outgoing: ' + currentOperator();

    el('hoSummary').innerHTML =
        '<div class="kpi-mini"><div class="k">Shift OEE</div><div class="v">' + Math.round(mtr.oee * 100) + '%</div></div>'
        + '<div class="kpi-mini"><div class="k">Live / Target JPH</div><div class="v">' + liveJph + ' / ' + targetJph + '</div></div>'
        + '<div class="kpi-mini"><div class="k">Shift Stops · Loss</div><div class="v bad">' + faults.length + ' · −' + lostJph + ' JPH</div></div>'
        + '<div class="kpi-mini"><div class="k">PM / Open WOs</div><div class="v ' + (R.pmCompliance >= 90 ? 'good' : 'bad') + '">' + R.pmCompliance + '% · ' + pad(openWo, 2) + '</div></div>';

    const watch = (R.weibullForecast || []).slice(0, 5);
    el('hoWatchBody').innerHTML = watch.map(f => {
        const st = R.gates.find(g => g.rm.n === f.roomN);
        const trig = st && st.rel && st.rel.cbmTrigger ? st.rel.cbmTrigger.short : ('β=' + f.beta.toFixed(2) + ' wear-out');
        const cls = f.action === 'ORDER NOW' ? 'fault' : (f.action === 'SCHEDULE PM' ? 'derate' : 'run');
        return '<tr class="is-click" data-room="' + f.roomN + '">'
            + '<td><strong>' + f.stnId + ' ' + f.prog + '</strong></td>'
            + '<td>' + escHtml(trig) + '<span class="oem-sub">' + escHtml(f.spare.part) + '</span></td>'
            + '<td class="num"><strong>' + f.p30 + '%</strong></td>'
            + '<td><span class="badge ' + cls + '">' + f.action + '</span></td>'
            + '</tr>';
    }).join('');

    const losses = events.filter(e => e.kind !== 'smed').sort((a, b) => b.lostJph - a.lostJph).slice(0, 5);
    el('hoLossBody').innerHTML = losses.map(ev => {
        const cls = ev.kind === 'fault' ? 'fault' : 'derate';
        return '<tr class="is-click" data-room="' + ev.roomN + '" data-alarm-code="' + escHtml(ev.code) + '">'
            + '<td><strong>' + fmtShiftTime(ev.start) + '</strong><span class="oem-sub">' + escHtml(ev.code) + '</span></td>'
            + '<td><strong>' + escHtml(ev.stnId + ' ' + ev.prog) + '</strong><span class="oem-sub">' + escHtml(ev.desc) + '</span></td>'
            + '<td class="num"><strong>−' + ev.dur + 'm</strong><span class="oem-sub">−' + ev.lostJph + ' JPH</span></td>'
            + '<td><span class="badge ' + cls + '">' + ev.kind.toUpperCase() + '</span></td>'
            + '</tr>';
    }).join('');
}

function buildHandoverPayload() {
    const snap = buildSnapshotData();
    const R = reliabilityModel || buildReliabilityModel();
    const events = R ? buildShiftEvents(R.gates) : [];
    const notes = el('hoNotes') ? el('hoNotes').value.trim() : '';
    const incoming = el('hoIncomingInput') ? el('hoIncomingInput').value.trim() : 'Shift 2 Lead';
    return {
        schema: 'maintenance-os-handover/v1',
        exportedAt: new Date().toISOString(),
        dataSource: snap.dataSource,
        shift: 'Shift 1 (06:00-14:00) -> Shift 2',
        outgoingLead: currentOperator(),
        incomingLead: incoming,
        plant: snap.plant,
        watchlist: (R && R.weibullForecast ? R.weibullForecast.slice(0, 5) : []).map(f => ({
            station: f.stnId + ' ' + f.prog, p30Pct: f.p30, p60Pct: f.p60, p90Pct: f.p90, spare: f.spare.part, action: f.action,
        })),
        shiftIncidents: events,
        auditTrail: auditLog.slice(),
        notes,
    };
}

function buildHandoverMarkdown() {
    const p = buildHandoverPayload();
    const lines = [
        '# Fanuc Line 04 — Shift 1 → Shift 2 Handover (' + p.dataSource + ')',
        '- **Day**: D' + pad(p.plant.day, 3) + ' · **Seed**: ' + p.plant.seed + ' · **Outgoing**: ' + p.outgoingLead + ' · **Incoming**: ' + p.incomingLead,
        '- **KPIs**: OEE **' + p.plant.oeePct + '%** (A ' + p.plant.availabilityPct + '% / P ' + p.plant.performancePct + '% / Q ' + p.plant.qualityPct + '%) · FPY **' + p.plant.fpyPct + '%** · MTBF **' + p.plant.lineMtbfHrs + 'h** · PM **' + p.plant.pmCompliancePct + '%**',
        '',
        '## Shift 2 Priority Watchlist (Weibull 30d Risk)',
        ...p.watchlist.map(w => '- **' + w.station + '**: 30d P(fail) `' + w.p30Pct + '%` / 90d `' + w.p90Pct + '%` · Spare `' + w.spare + '` · **' + w.action + '**'),
        '',
        '## Supervisor Notes',
        p.notes || '(None)',
        '',
        '## Audit Sign-Offs This Shift (' + p.auditTrail.length + ')',
        ...(p.auditTrail.length ? p.auditTrail.slice(0, 8).map(a => '- `' + a.when + '` · **' + a.who + '** · ' + a.stn + ' — ' + a.action + ': ' + a.detail) : ['- No audit actions logged yet.']),
    ];
    return lines.join('\n');
}

let view = null;
let sig = '';
let running = true;
let raf = 0;
let lastTick = 0;
let carry = 0;
const STEP = 1400;

function signature() {
    return [
        params.seed, params.rooms, params.age, params.day, params.horizon,
        params.occupancy, params.crew,
        params.pull ? 1 : 0, params.kanban, params.batch, params.smed, params.jidoka ? 1 : 0,
        params.service,
        params.showPM ? 1 : 0, params.showNames ? 1 : 0,
    ].join(':');
}

function syncRun() {
    const b = el('runBtn');
    b.textContent = running ? 'Hold' : 'Run';
    b.classList.toggle('is-on', running);
    b.setAttribute('aria-pressed', running ? 'true' : 'false');
}

function paint() {
    syncReadouts();
    const gKey = params.seed + ':' + params.rooms;
    if (geomCacheKey !== gKey) {
        geomCacheVal = buildGeometry(params.seed, params.rooms);
        geomCacheKey = gKey;
        stationOverrides.clear();
    }
    const geom = geomCacheVal;
    const duty = buildDuty(params.seed, geom, params);
    view = { geom, duty };
    sig = signature();

    const open = duty.orders.filter(o => o.state === 'OPEN').length;
    const crew = duty.orders.filter(o => o.state === 'CREW').length;
    const pm = duty.orders.filter(o => o.state === 'PM').length;
    el('topMeta').textContent = geom.site + '  ·  Day ' + pad(params.day, 3) + '  ·  ' + pad(open, 2) + ' Open';
    const tail = running ? '  ·  running' : '  ·  held';
    el('status').textContent = pad(open, 2) + ' open  ·  ' + pad(crew, 2) + ' with crew  ·  ' + pad(pm, 2) + ' preventive' + tail;
    renderCensus(duty.census);
    syncStations();
    renderWorkbench();
    syncRun();

    document.querySelectorAll('#svcGrid .btn').forEach(b => {
        b.classList.toggle('is-on', b.dataset.svc === params.service);
    });
}

let lastBoardSync = 0;

function loop(now) {
    if (document.hidden) {
        lastTick = 0;
        raf = requestAnimationFrame(loop);
        return;
    }
    if (!lastTick) lastTick = now;
    const dt = now - lastTick;
    lastTick = now;
    if (running) {
        carry += dt;
        if (carry >= STEP) {
            const jumps = Math.min(6, Math.floor(carry / STEP));
            carry -= jumps * STEP;
            let d = params.day;
            for (let i = 0; i < jumps; i++) d = d >= 365 ? 1 : d + 1;
            el('dayCtl').value = String(d);
        }
    }
    if (!view || signature() !== sig) {
        paint();
        lastBoardSync = 0;
    }
    stepLine(Math.min(0.05, dt / 1000));
    motion.t = now / 1000;
    motion.year = ((params.day - 1) + (running ? carry / STEP : 0)) / 365;
    const mtr = lineMetrics();
    if (window.__maint3d && window.__maint3d.isActive()) {
        window.__maint3d.renderFrame(Math.min(0.05, dt / 1000), mtr);
    } else {
        drawSheet(view.geom, view.duty, motion.t, mtr);
    }
    if (!lastBoardSync || now - lastBoardSync >= 100) {
        if (shiftReplay.playing) {
            const nextMin = shiftReplay.min + shiftReplay.speed * 0.45;
            if (nextMin >= 479) exitShiftReplay(false);
            else applyShiftMinute(nextMin);
        }
        syncBoard(mtr);
        lastBoardSync = now;
    }
    raf = requestAnimationFrame(loop);
}

function setDay(n) {
    const d = Math.max(1, Math.min(365, n));
    el('dayCtl').value = String(d);
    paint();
}

function applySeedFromInput() {
    const n = parseInt(el('seedInput').value, 10);
    params.seed = Number.isFinite(n) ? (Math.abs(n) >>> 0) : 0;
    el('seedInput').value = String(params.seed);
    focusKey = null;
    inspectCell = null;
    paint();
}

el('seedInput').addEventListener('change', applySeedFromInput);
el('seedInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') el('seedInput').blur();
});

el('rerollBtn').addEventListener('click', () => {
    /* The single sanctioned Math.random(): choosing where to look next. */
    params.seed = Math.floor(Math.random() * 100000);
    el('seedInput').value = String(params.seed);
    focusKey = null;
    inspectCell = null;
    paint();
});

['roomsCtl', 'ageCtl', 'dayCtl', 'horizonCtl', 'occCtl', 'crewCtl', 'kanbanCtl', 'batchCtl', 'smedCtl'].forEach(id => {
    el(id).addEventListener('input', () => { focusKey = null; paint(); });
});

['pullCtl', 'jidokaCtl', 'pmCtl', 'namesCtl'].forEach(id => {
    el(id).addEventListener('change', paint);
});

function hitStationAt(cx, cy) {
    return stationHits.find(h => cx >= h.x0 && cx <= h.x1 && cy >= h.y0 && cy <= h.y1);
}

function selectStationHit(hit) {
    if (!hit) return;
    inspectCell = inspectCell === hit.roomN ? null : hit.roomN;
    renderWorkbench();
    if (view) drawSheet(view.geom, view.duty, motion.t);
}

canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * W;
    const cy = ((e.clientY - rect.top) / rect.height) * H;
    selectStationHit(hitStationAt(cx, cy));
});

const sheetLine = document.getElementById('sheetLine');
if (sheetLine) {
    sheetLine.addEventListener('click', e => {
        const rect = sheetLine.getBoundingClientRect();
        const cx = ((e.clientX - rect.left) / rect.width) * W;
        const cy = ((e.clientY - rect.top) / rect.height) * 412;
        selectStationHit(hitStationAt(cx, cy));
    });
}

function renderAuditTable() {
    const body = el('auditBody');
    const sub = el('auditSub');
    if (!body) return;
    if (sub) sub.textContent = auditLog.length
        ? (auditLog.length + ' immutable record' + (auditLog.length === 1 ? '' : 's') + ' · mirrored to Andon history')
        : '0 records · mirrored to Andon history';
    if (!auditLog.length) {
        body.innerHTML = '<tr><td colspan="4" class="empty">No work-order or CBM acknowledgements logged in this session yet.</td></tr>';
        return;
    }
    body.innerHTML = auditLog.slice(0, 12).map(r =>
        '<tr class="is-click" data-room="' + r.roomN + '">'
        + '<td>' + escHtml(r.when) + '</td>'
        + '<td><strong>' + escHtml(r.who) + '</strong></td>'
        + '<td><strong>' + escHtml(r.stn) + '</strong></td>'
        + '<td><span class="badge run">' + escHtml(r.action) + '</span> ' + escHtml(r.detail) + '</td>'
        + '</tr>'
    ).join('');
}

function refreshAfterMaintAction() {
    if (!view) return;
    syncStations();
    renderWorkbench();
    const mtr = lineMetrics();
    drawSheet(view.geom, view.duty, motion.t, mtr);
    syncBoard(mtr);
    renderAndonTable();
}

function acknowledgeCbm(roomN, code, stnLabel) {
    if (!view) return null;
    stationOverrides.set(roomN, 'run');
    inspectCell = roomN;
    const rec = appendAuditRecord({
        stn: stnLabel || ('RM-' + pad(roomN, 2)),
        roomN,
        code: code || 'CBM',
        action: 'CBM ACK',
        detail: 'Cleared ' + (code || 'CBM') + ' derate/fault; returned station to RUN',
    });
    refreshAfterMaintAction();
    showExportToast('CBM acknowledged on ' + rec.stn + ' by ' + rec.who + ' — derate cleared & logged (' + rec.id + ').');
    return rec;
}

function completePm(roomN, task, stnLabel) {
    if (!view) return null;
    completedPMs.add(roomN + ':' + task);
    stationOverrides.set(roomN, 'run');
    inspectCell = roomN;
    const rec = appendAuditRecord({
        stn: stnLabel || ('RM-' + pad(roomN, 2)),
        roomN,
        code: 'PM',
        action: 'PM DONE',
        detail: 'Completed ' + task + '; counter reset & derate cleared',
    });
    refreshAfterMaintAction();
    showExportToast('PM "' + task + '" completed on ' + rec.stn + ' by ' + rec.who + ' (' + rec.id + ').');
    return rec;
}

function completeWorkOrder(woKey, roomN, woLabel) {
    if (!view) return null;
    completedWOs.add(woKey);
    stationOverrides.set(roomN, 'run');
    inspectCell = roomN;
    const st = lineState && lineState.stations.find(s => s.rm.n === roomN);
    const stnLabel = st && st.rel ? (st.rel.stnId + ' ' + st.rm.program) : ('RM-' + pad(roomN, 2));
    const rec = appendAuditRecord({
        stn: stnLabel,
        roomN,
        code: woLabel || 'WO',
        action: 'WO DONE',
        detail: 'Completed ' + (woLabel || woKey) + '; station derate cleared',
    });
    refreshAfterMaintAction();
    showExportToast('Work order ' + (woLabel || woKey) + ' closed on ' + rec.stn + ' by ' + rec.who + ' (' + rec.id + ').');
    return rec;
}

function buildSnapshotData() {
    const R = reliabilityModel || buildReliabilityModel();
    const mtr = lineMetrics();
    const ad = getActiveAdapter();
    const nowIso = new Date().toISOString();
    const matrix = R ? R.gates.map(st => {
        const r = st.rel;
        return {
            stationId: r.stnId,
            program: st.rm.program,
            robot: r.prof.robot,
            controller: r.prof.ctrl,
            auxOem: r.prof.aux,
            state: st.down ? 'FAULT' : (st.degraded ? 'DERATE' : 'RUNNING'),
            activeCode: st.faultCode,
            cycleSec: +expectedCycle(st).total.toFixed(2),
            taktSec: +R.takt.toFixed(2),
            mtbfHrs: r.mtbfHrs,
            mttrMin: r.mttrMin,
            mttfHrs: r.mttfHrs,
            weibullBeta: r.prof.beta,
            weibullEtaHrs: r.prof.eta,
            repeatFault: r.isRepeat,
            repeatCode: r.repeatCode,
            repeatCount30d: r.repeatCount,
            j2TempC: r.axes[1] ? r.axes[1].temp : null,
            siemensPlcScanMs: r.oemLive.plcScanMs,
            sewThermalI2tPct: r.oemLive.sewI2t,
            siemensRfidReadPct: r.oemLive.rfidRate,
            atlasCopcoCpk: r.oemLive.atlasCpk,
        };
    }) : [];
    const pareto = R ? R.pareto.map(p => ({
        code: p.code,
        oem: ALARM_BY_CODE[p.code] ? ALARM_BY_CODE[p.code].oem : 'OEM',
        meaning: ALARM_BY_CODE[p.code] ? ALARM_BY_CODE[p.code].meaning : '',
        downtimeMin: p.mins,
        occurrences30d: p.cnt,
        stations: Array.from(p.stns),
    })) : [];
    const fmea = R ? R.fmea.map(f => ({
        stationId: f.stnId,
        oem: f.oem,
        failureMode: f.mode,
        severity: f.S,
        occurrence: f.O,
        detection: f.D,
        rpn: f.rpn,
        mitigation: f.mit,
    })) : [];
    return {
        schema: 'maintenance-os-snapshot/v1',
        exportedAt: nowIso,
        dataSource: ad.isSample ? 'SAMPLE PLANT DATA' : 'LIVE TELEMETRY',
        adapter: { id: ad.id, label: ad.label, protocol: ad.protocol, isSample: ad.isSample },
        plant: {
            seed: params.seed,
            day: params.day,
            plantAgeYr: params.age,
            cells: params.rooms,
            occupancyPct: Math.round(params.occupancy * 100),
            taktSec: +(R ? R.takt : taktSeconds()).toFixed(2),
            oeePct: Math.round((mtr.oee || 0) * 100),
            availabilityPct: Math.round((mtr.A || 0) * 100),
            performancePct: Math.round((mtr.P || 0) * 100),
            qualityPct: Math.round((mtr.Q || 0) * 100),
            fpyPct: +(Math.max(0, Math.min(100, (mtr.Q || 0) * 100))).toFixed(1),
            liveJph: Math.round((mtr.perMin || 0) * 60),
            lineMtbfHrs: R ? R.lineMtbf : 0,
            meanMttrMin: R ? R.lineMttr : 0,
            pmCompliancePct: R ? R.pmCompliance : 0,
        },
        reliabilityMatrix: matrix,
        downtimePareto: pareto,
        fmeaRegister: fmea,
        auditTrail: auditLog.slice(),
    };
}

function csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? ('"' + s.replace(/"/g, '""') + '"') : s;
}

function buildSnapshotCsv(snap) {
    const lines = [];
    lines.push('# MAINTENANCE OS SNAPSHOT · ' + snap.dataSource + ' · SEED ' + snap.plant.seed + ' · DAY ' + pad(snap.plant.day, 3));
    lines.push('SECTION,FIELD,VALUE,NOTES');
    lines.push(['KPI', 'OEE %', snap.plant.oeePct, 'A ' + snap.plant.availabilityPct + '% / P ' + snap.plant.performancePct + '% / Q ' + snap.plant.qualityPct + '%'].map(csvCell).join(','));
    lines.push(['KPI', 'FPY %', snap.plant.fpyPct, 'Takt ' + snap.plant.taktSec + 's'].map(csvCell).join(','));
    lines.push(['KPI', 'Line MTBF (h)', snap.plant.lineMtbfHrs, 'Mean MTTR ' + snap.plant.meanMttrMin + 'm'].map(csvCell).join(','));
    lines.push(['KPI', 'PM Compliance %', snap.plant.pmCompliancePct, 'Adapter: ' + snap.adapter.label].map(csvCell).join(','));
    lines.push('');
    lines.push('# RELIABILITY MATRIX');
    lines.push('Station,Program,Robot,State,Code,Cycle_s,Takt_s,MTBF_h,MTTR_m,MTTF_h,Beta,Repeat,J2_Temp_C,PLC_ms,SEW_I2t_Pct,RFID_Pct,Atlas_Cpk');
    snap.reliabilityMatrix.forEach(r => {
        lines.push([r.stationId, r.program, r.robot, r.state, r.activeCode, r.cycleSec, r.taktSec, r.mtbfHrs, r.mttrMin, r.mttfHrs, r.weibullBeta, r.repeatFault ? ('REPEAT x' + r.repeatCount30d) : 'STABLE', r.j2TempC, r.siemensPlcScanMs, r.sewThermalI2tPct, r.siemensRfidReadPct, r.atlasCopcoCpk].map(csvCell).join(','));
    });
    lines.push('');
    lines.push('# DOWNTIME PARETO');
    lines.push('Code,OEM,Meaning,Downtime_min,Occurrences_30d,Stations');
    snap.downtimePareto.forEach(p => {
        lines.push([p.code, p.oem, p.meaning, p.downtimeMin, p.occurrences30d, p.stations.join(' ')].map(csvCell).join(','));
    });
    lines.push('');
    lines.push('# FMEA REGISTER');
    lines.push('Station,OEM,Failure_Mode,S,O,D,RPN,Mitigation');
    snap.fmeaRegister.forEach(f => {
        lines.push([f.stationId, f.oem, f.failureMode, f.severity, f.occurrence, f.detection, f.rpn, f.mitigation].map(csvCell).join(','));
    });
    if (snap.auditTrail.length) {
        lines.push('');
        lines.push('# MAINTENANCE AUDIT TRAIL');
        lines.push('ID,When,Who,Station,Action,Code,Detail');
        snap.auditTrail.forEach(a => {
            lines.push([a.id, a.when, a.who, a.stn, a.action, a.code, a.detail].map(csvCell).join(','));
        });
    }
    return lines.join('\r\n') + '\r\n';
}

function triggerDownload(blob, filename) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportSnapshot(fmt) {
    const snap = buildSnapshotData();
    const base = 'maintenance-os-seed-' + params.seed + '-d' + pad(params.day, 3);
    if (fmt === 'csv') {
        const csv = buildSnapshotCsv(snap);
        triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), base + '.csv');
        showExportToast('Exported ' + base + '.csv (' + snap.reliabilityMatrix.length + ' stations, ' + snap.downtimePareto.length + ' Pareto codes, ' + snap.fmeaRegister.length + ' FMEA rows).');
        return csv;
    }
    const json = JSON.stringify(snap, null, 2);
    triggerDownload(new Blob([json], { type: 'application/json;charset=utf-8' }), base + '.json');
    showExportToast('Exported ' + base + '.json (' + snap.reliabilityMatrix.length + ' stations, ' + snap.fmeaRegister.length + ' FMEA rows, ' + snap.auditTrail.length + ' audit records).');
    return snap;
}

/* ================= MODULE 09 · PUBLIC TELEMETRY ADAPTER & KINEMATICS API ================= */
window.MaintenanceOS = {
    contract: TELEMETRY_CONTRACT,
    listAdapters() {
        return Array.from(adapterRegistry.values()).map(a => ({ id: a.id, label: a.label, protocol: a.protocol, isSample: !!a.isSample }));
    },
    getActiveAdapter() {
        const a = getActiveAdapter();
        return { id: a.id, label: a.label, protocol: a.protocol, isSample: !!a.isSample };
    },
    registerAdapter(adapter) {
        if (!adapter || typeof adapter.id !== 'string' || typeof adapter.getStationOverrides !== 'function') {
            throw new Error('Adapter must define string `id` and function `getStationOverrides(ctx)`');
        }
        const normalized = {
            id: adapter.id,
            label: adapter.label || adapter.id,
            protocol: adapter.protocol || 'Custom Adapter',
            isSample: adapter.isSample !== false,
            badge: adapter.badge || (adapter.isSample === false ? ('LIVE · ' + (adapter.protocol || adapter.id)) : (adapter.label || 'Sample Data')),
            connect: adapter.connect || (() => {}),
            disconnect: adapter.disconnect || (() => {}),
            getStationOverrides: adapter.getStationOverrides,
            onAuditEvent: adapter.onAuditEvent || (() => {}),
        };
        adapterRegistry.set(normalized.id, normalized);
        syncAdapterUi();
        return normalized;
    },
    useAdapter(id) {
        if (!adapterRegistry.has(id)) return false;
        const prev = getActiveAdapter();
        if (prev && typeof prev.disconnect === 'function') { try { prev.disconnect(); } catch (_) {} }
        activeAdapterId = id;
        const next = getActiveAdapter();
        if (next && typeof next.connect === 'function') { try { next.connect({ seed: params.seed, day: params.day }); } catch (_) {} }
        syncAdapterUi();
        if (view) {
            syncStations();
            renderWorkbench();
            const mtr = lineMetrics();
            drawSheet(view.geom, view.duty, motion.t, mtr);
            syncBoard(mtr);
        }
        showExportToast('Telemetry adapter switched to: ' + next.label + ' (' + (next.isSample ? 'SAMPLE DATA' : 'LIVE TELEMETRY') + ').');
        return true;
    },
    getSnapshot: buildSnapshotData,
    getKinematicsSummary() {
        if (!lineState || !reliabilityModel) return null;
        const mtr = lineMetrics();
        const st = activeRobotStation(reliabilityModel.gates, mtr);
        if (!st) return null;
        const tel = robotCellTelemetry(st, lineState.machines.get(st.rm.n));
        return {
            station: st.rel ? (st.rel.stnId + ' ' + st.rm.program) : st.rm.program,
            family: tel.fam.model,
            dhMm: tel.fam.dhMm,
            wristCoupling: tel.fam.wristCoupling,
            singularityGuard: tel.singularityGuard,
            manipulabilityMu: +tel.mu.toFixed(3),
            payload: tel.payload,
            dcsHold: tel.dcsHold,
            totalDcsHolds: lineState.dcsHolds || 0,
            activeDcsZones: (lineState.activeDcsZones || []).slice(),
        };
    },
    exportSnapshot,
    acknowledgeCbm,
    completePm,
    completeWorkOrder,
    getAuditLog() { return auditLog.slice(); },
};

/* ================= MODULE 10 · INTERACTIVE CONSOLE & EVENT WIRING ================= */

el('workbench').addEventListener('click', e => {
    const tabBtn = e.target.closest('.wb-tab');
    if (tabBtn) {
        switchWbTab(tabBtn.dataset.wb);
        return;
    }
    const spikeBtn = e.target.closest('.jump-spike');
    if (spikeBtn) {
        const targetDay = parseInt(spikeBtn.dataset.day, 10);
        if (Number.isFinite(targetDay)) {
            if (running) { running = false; carry = 0; syncRun(); }
            setDay(targetDay);
            showExportToast('Jumped to fault-spike Day ' + pad(targetDay, 3) + ' on 30-day λ(t) timeline.');
        }
        return;
    }
    const ackBtn = e.target.closest('.ack-cbm');
    if (ackBtn) {
        e.stopPropagation();
        const roomN = parseInt(ackBtn.dataset.ackRoom, 10);
        if (Number.isFinite(roomN)) acknowledgeCbm(roomN, ackBtn.dataset.ackCode, ackBtn.dataset.ackStn);
        return;
    }
    const pmBtn = e.target.closest('.pm-done');
    if (pmBtn) {
        e.stopPropagation();
        const roomN = parseInt(pmBtn.dataset.pmRoom, 10);
        if (Number.isFinite(roomN)) completePm(roomN, pmBtn.dataset.pmTask, pmBtn.dataset.pmStn);
        return;
    }
    const dcsBtn = e.target.closest('button[data-dcs-room]');
    if (dcsBtn && view) {
        const rn = parseInt(dcsBtn.dataset.dcsRoom, 10);
        dcsTestRoom = (dcsTestRoom === rn) ? null : rn;
        if (lineState) stepLine(0.016, false);
        renderWorkbench();
        drawSheet(view.geom, view.duty, motion.t, lineMetrics());
        return;
    }
    const skuBtn = e.target.closest('button[data-sku-ovr]');
    if (skuBtn && view) {
        skuTestOverride = skuBtn.dataset.skuOvr || null;
        renderWorkbench();
        drawSheet(view.geom, view.duty, motion.t, lineMetrics());
        return;
    }
    const simBtn = e.target.closest('.sim-btn');
    if (simBtn && view) {
        const roomN = parseInt(simBtn.dataset.room, 10);
        const mode = simBtn.dataset.sim;
        if (mode === 'run' && dcsTestRoom === roomN) dcsTestRoom = null;
        if (Number.isFinite(roomN) && mode) {
            stationOverrides.set(roomN, mode);
            inspectCell = roomN;
            syncStations();
            const st = lineState && lineState.stations.find(s => s.rm.n === roomN);
            if (mode === 'fault' && st && st.rel) {
                liveAndonLog.unshift({
                    time: 'D' + pad(params.day, 3) + ' TEST',
                    stn: st.rel.stnId + ' ' + st.rm.program,
                    roomN,
                    code: st.faultCode,
                    event: (ALARM_BY_CODE[st.faultCode] ? ALARM_BY_CODE[st.faultCode].meaning : 'Simulated OEM fault'),
                    dur: 'OPEN',
                    status: 'ACTIVE',
                });
                if (liveAndonLog.length > 14) liveAndonLog.pop();
            }
            renderWorkbench();
            const mtr = lineMetrics();
            drawSheet(view.geom, view.duty, motion.t, mtr);
            syncBoard(mtr);
        }
        return;
    }
    const containBtn = e.target.closest('.drill-contain');
    if (containBtn) {
        e.stopPropagation();
        const roomN = parseInt(containBtn.dataset.room, 10);
        if (Number.isFinite(roomN)) {
            stationOverrides.set(roomN, 'run');
            inspectCell = roomN;
            const rec = appendAuditRecord({
                stn: containBtn.dataset.stn || ('RM-' + pad(roomN, 2)),
                roomN,
                code: containBtn.dataset.code || 'RCA',
                action: 'RCA CONTAIN',
                detail: 'Logged containment for ' + (containBtn.dataset.code || 'alarm') + ' & cleared station derate',
            });
            refreshAfterMaintAction();
            showExportToast('Containment logged for ' + rec.code + ' on ' + rec.stn + ' by ' + rec.who + ' (' + rec.id + ').');
        }
        return;
    }
    const alarmEl = e.target.closest('[data-alarm-code]');
    if (alarmEl) {
        const code = alarmEl.dataset.alarmCode;
        const roomN = parseInt(alarmEl.dataset.room, 10);
        if (Number.isFinite(roomN)) inspectCell = roomN;
        if (code && ALARM_BY_CODE[code]) focusedAlarmCode = code;
        wbDirty.rca = true;
        switchWbTab('rca');
        if (view) drawSheet(view.geom, view.duty, motion.t, lineMetrics());
        return;
    }
    const row = e.target.closest('[data-room]');
    if (row) {
        const roomN = parseInt(row.dataset.room, 10);
        if (Number.isFinite(roomN)) {
            selectStation(roomN, activeWbTab === 'rel');
        }
    }
});

['topCsvBtn', 'exportCsvBtn'].forEach(id => {
    const b = el(id);
    if (b) b.addEventListener('click', () => exportSnapshot('csv'));
});
['topJsonBtn', 'exportJsonBtn'].forEach(id => {
    const b = el(id);
    if (b) b.addEventListener('click', () => exportSnapshot('json'));
});
if (el('adapterSel')) {
    el('adapterSel').addEventListener('change', e => window.MaintenanceOS.useAdapter(e.target.value));
}
if (el('contractBtn')) {
    el('contractBtn').addEventListener('click', () => {
        const pre = el('contractPre');
        if (!pre) return;
        const open = pre.classList.toggle('is-open');
        el('contractBtn').textContent = open ? 'Hide Adapter Contract (JSON)' : 'Inspect Adapter Contract (JSON)';
        if (open) syncAdapterUi();
    });
}

el('dayBack').addEventListener('click', () => setDay(params.day - 1));
el('dayFwd').addEventListener('click', () => setDay(params.day + 1));
el('runBtn').addEventListener('click', () => {
    running = !running;
    carry = 0;
    syncRun();
    if (view) paint();
});

el('svcGrid').addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    params.service = btn.dataset.svc;
    focusKey = null;
    paint();
});

el('register').addEventListener('click', e => {
    const doneBtn = e.target.closest('.wo-done');
    if (doneBtn) {
        e.stopPropagation();
        const roomN = parseInt(doneBtn.dataset.woRoom, 10);
        completeWorkOrder(doneBtn.dataset.woKey, roomN, doneBtn.dataset.woLbl);
        return;
    }
    const row = e.target.closest('li[data-key]');
    if (!row) return;
    focusKey = focusKey === row.dataset.key ? null : row.dataset.key;
    if (focusKey && view) {
        const order = view.duty.orders.find(o => o.key === focusKey);
        if (order && LINE_ORDER.indexOf(order.room.program) >= 0) {
            inspectCell = order.room.n;
        }
    } else {
        inspectCell = null;
    }
    paint();
});

if (el('hoCopyMdBtn')) {
    el('hoCopyMdBtn').addEventListener('click', async () => {
        const md = buildHandoverMarkdown();
        try { if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(md); } catch (_) {}
        showExportToast('Copied Shift 1→2 Markdown handover (' + md.length + ' chars).');
    });
}
if (el('hoJsonBtn')) {
    el('hoJsonBtn').addEventListener('click', () => {
        const payload = buildHandoverPayload();
        const name = 'maintenance-os-handover-seed-' + params.seed + '-d' + pad(params.day, 3) + '.json';
        triggerDownload(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }), name);
        showExportToast('Exported ' + name + ' (' + payload.watchlist.length + ' watchlist items).');
    });
}
if (el('hoPrintBtn')) {
    el('hoPrintBtn').addEventListener('click', () => window.print());
}
if (el('focusRibbon')) {
    el('focusRibbon').addEventListener('click', e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.dataset.frClear) {
            inspectCell = null;
            renderWorkbench();
            if (window.__maint3d && window.__maint3d.isActive()) window.__maint3d.setPreset('overview');
            else if (view) drawSheet(view.geom, view.duty, motion.t, lineMetrics());
            return;
        }
        if (btn.dataset.frAlarm) {
            const rn = btn.dataset.frRoom ? +btn.dataset.frRoom : null;
            if (Number.isFinite(rn)) inspectCell = rn;
            if (ALARM_BY_CODE[btn.dataset.frAlarm]) focusedAlarmCode = btn.dataset.frAlarm;
            wbDirty.rca = true;
            switchWbTab('rca');
            if (view) drawSheet(view.geom, view.duty, motion.t, lineMetrics());
            return;
        }
        if (btn.dataset.frTab) {
            switchWbTab(btn.dataset.frTab);
        }
    });
}
if (el('hoWatchBody')) {
    el('hoWatchBody').addEventListener('click', e => {
        const tr = e.target.closest('tr[data-room]');
        if (!tr) return;
        inspectCell = +tr.dataset.room;
        renderWorkbench();
        switchWbTab('fanuc');
        if (window.__maint3d && window.__maint3d.isActive()) window.__maint3d.flyToStation(inspectCell);
        else if (view) drawSheet(view.geom, view.duty, motion.t, lineMetrics());
    });
}
if (el('hoSignBtn')) {
    el('hoSignBtn').addEventListener('click', () => {
        const inc = el('hoIncomingInput') ? el('hoIncomingInput').value.trim() : 'Shift 2 Lead';
        const rec = appendAuditRecord({
            stn: 'LINE 04',
            roomN: 1,
            code: 'SHIFT-HO',
            action: 'HANDOVER',
            detail: 'Shift 1→2 signed off to ' + inc + ' (' + currentOperator() + ')',
        });
        wbDirty.maint = true;
        wbDirty.rca = true;
        renderAuditTable();
        renderAndonTable();
        showExportToast('Shift 1→2 handover signed off to ' + inc + ' (' + rec.id + ').');
    });
}

if (el('legendBtn') && el('legendDrawer')) {
    el('legendBtn').addEventListener('click', () => {
        const open = el('legendDrawer').classList.toggle('is-open');
        el('legendBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
    });
}
if (el('shiftPlayBtn')) {
    el('shiftPlayBtn').addEventListener('click', () => {
        if (!shiftReplay.events.length && reliabilityModel) buildShiftEvents(reliabilityModel.gates);
        if (shiftReplay.playing) {
            shiftReplay.playing = false;
            el('shiftPlayBtn').textContent = 'Replay';
        } else {
            if (!shiftReplay.active || shiftReplay.min >= 475) applyShiftMinute(0);
            shiftReplay.playing = true;
            el('shiftPlayBtn').textContent = 'Pause';
        }
    });
}
if (el('shiftSpeedBtn')) {
    const speeds = [1, 4, 16];
    el('shiftSpeedBtn').addEventListener('click', () => {
        const idx = (speeds.indexOf(shiftReplay.speed) + 1) % speeds.length;
        shiftReplay.speed = speeds[idx];
        el('shiftSpeedBtn').textContent = shiftReplay.speed + '×';
    });
}
if (el('shiftNextBtn')) {
    el('shiftNextBtn').addEventListener('click', () => {
        if (!shiftReplay.events.length && reliabilityModel) buildShiftEvents(reliabilityModel.gates);
        const cur = shiftReplay.active ? shiftReplay.min : -1;
        const nxt = shiftReplay.events.find(e => e.start > cur + 1) || shiftReplay.events[0];
        if (nxt) {
            shiftReplay.playing = false;
            if (el('shiftPlayBtn')) el('shiftPlayBtn').textContent = 'Replay';
            applyShiftMinute(nxt.start + Math.floor(nxt.dur * 0.4));
        }
    });
}
if (el('shiftLiveBtn')) {
    el('shiftLiveBtn').addEventListener('click', () => exitShiftReplay(false));
}
if (el('shiftRibbon')) {
    el('shiftRibbon').addEventListener('click', e => {
        const btn = e.target.closest('.shift-drill');
        if (!btn) return;
        const roomN = parseInt(btn.dataset.room, 10);
        if (Number.isFinite(roomN)) inspectCell = roomN;
        if (btn.dataset.code && ALARM_BY_CODE[btn.dataset.code]) focusedAlarmCode = btn.dataset.code;
        wbDirty.rca = true;
        switchWbTab('rca');
        if (el('wb-rca')) el('wb-rca').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
}

document.addEventListener('keydown', e => {
    if (e.target === el('seedInput') || e.target === el('operatorInput') || e.target === el('adapterSel') || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'ArrowRight') { e.preventDefault(); setDay(params.day + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setDay(params.day - 1); }
    if (e.key === ' ' && e.target === document.body) {
        e.preventDefault();
        el('runBtn').click();
    }
    if (e.key === '?') {
        e.preventDefault();
        if (el('legendBtn')) el('legendBtn').click();
    }
    if (e.key === 'Escape') {
        if (el('legendDrawer') && el('legendDrawer').classList.contains('is-open')) {
            el('legendDrawer').classList.remove('is-open');
            if (el('legendBtn')) el('legendBtn').setAttribute('aria-expanded', 'false');
        }
    }
    const tabMap = { '1': 'rel', '2': 'fanuc', '3': 'maint', '4': 'rca', '5': 'handover' };
    if (tabMap[e.key] && document.querySelector('.wb-tab[data-wb="' + tabMap[e.key] + '"]')) {
        switchWbTab(tabMap[e.key]);
    }
});

el('exportBtn').addEventListener('click', () => {
    if (window.__maint3d && window.__maint3d.isActive()) {
        window.__maint3d.exportPng(params.seed, lineMetrics());
        return;
    }
    cancelAnimationFrame(raf);
    const saved = lineState;
    const savedSig = plantSig;
    const savedInspect = inspectCell;
    const savedOverrides = new Map(stationOverrides);
    const savedPMs = new Set(completedPMs);
    const savedWOs = new Set(completedWOs);
    const savedAdapter = activeAdapterId;
    stationOverrides.clear();
    completedPMs.clear();
    completedWOs.clear();
    activeAdapterId = 'sample-seeded';
    inspectCell = null;
    syncCanvasSize(true);
    if (view) {
        freshLine(lineStations(view.geom, view.duty));
        motion.year = (params.day - 1) / 365;
        drawLineBoard(view.geom, view.duty, 0, lineMetrics());
        presentPhoneBoard(lineMetrics(), view.duty);
    }
    canvas.toBlob(blob => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = exportName('Line Board', params.seed);
        a.click();
        URL.revokeObjectURL(a.href);
        lineState = saved;
        plantSig = savedSig;
        inspectCell = savedInspect;
        activeAdapterId = savedAdapter;
        savedOverrides.forEach((v, k) => stationOverrides.set(k, v));
        savedPMs.forEach(v => completedPMs.add(v));
        savedWOs.forEach(v => completedWOs.add(v));
        syncCanvasSize(false);
        lastTick = 0;
        raf = requestAnimationFrame(loop);
    }, 'image/png');
});

let resizeTimer = 0;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { syncCanvasSize(false); }, 120);
});

/* Bridge for MODULE 11 (Three.js 3D Atelier Line 01 ES Module) */
window.__maintBridge = {
    getLineState: () => lineState,
    getRelModel: () => reliabilityModel,
    getParams: () => params,
    getInspectCell: () => inspectCell,
    getShiftReplay: () => shiftReplay,
    getView: () => view,
    setInspectCell(roomN, openTab) {
        inspectCell = roomN;
        renderWorkbench();
        if (openTab) switchWbTab(openTab);
        const mtr = lineMetrics();
        syncBoard(mtr);
        if (view && !(window.__maint3d && window.__maint3d.isActive())) {
            drawSheet(view.geom, view.duty, motion.t, mtr);
        }
    },
    robotCellTelemetry,
    fanucFamilyFor,
    activeRobotStation,
    lineMetrics,
    exportName,
    pad,
    PAL,
    ROBOT_DH,
    FANUC_FAMILIES,
    redraw2d() {
        syncCanvasSize(false);
        if (view) drawSheet(view.geom, view.duty, motion.t, lineMetrics());
    },
};

function boot() {
    syncAdapterUi();
    syncCanvasSize(false);
    raf = requestAnimationFrame(loop);
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(boot);
else boot();
