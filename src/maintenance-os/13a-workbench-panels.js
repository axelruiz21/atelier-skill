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
        const visiblePms = R.pmTasks.slice(0, 10);
        if (linkedCellPm && inspectCell === linkedCellPm.roomN) {
            const linked = R.pmTasks.find(t => t.roomN === linkedCellPm.roomN && t.task === linkedCellPm.task);
            if (linked && !visiblePms.includes(linked)) visiblePms.push(linked);
        }
        el('pmBody').innerHTML = visiblePms.map(t => {
            const cls = t.overdue ? 'fault' : (t.soon ? 'derate' : 'run');
            const lbl = t.overdue ? 'OVERDUE' : (t.soon ? 'DUE SOON' : 'ON TRACK');
            const actionCell = (t.overdue || t.soon)
                ? '<button type="button" class="mini-btn ' + (t.overdue ? 'warn' : 'ok') + ' pm-done" data-pm-room="' + t.roomN + '" data-pm-task="' + escHtml(t.task) + '" data-pm-stn="' + escHtml(t.stnId + ' ' + t.prog) + '">' + (t.overdue ? 'Overdue · Done' : 'Complete') + '</button>'
                : '<span class="badge ' + cls + '">' + lbl + '</span>';
            return '<tr class="is-click" data-room="' + t.roomN + '" data-pm-key="' + escHtml(t.roomN + ':' + t.task).replace(/"/g, '&quot;') + '">'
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
        const linkedSt = focusedRcaRoom != null && inspectCell === focusedRcaRoom
            ? R.gates.find(g => g.rm.n === focusedRcaRoom) : null;
        const rcaSt = linkedSt || byCodeSt
            || ((focusSt && (focusSt.down || focusSt.degraded || focusSt.rel.isRepeat))
                ? focusSt
                : (R.repeatStations[0] || focusSt || R.gates[0]));
        if (rcaSt && rcaSt.rel) {
            const rr = rcaSt.rel;
            const code = linkedSt && linkedCellRcaCode
                ? linkedCellRcaCode
                : (focusedAlarmCode && ALARM_BY_CODE[focusedAlarmCode])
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
    el('hoMeta').textContent = 'Hartwell Assembly Plant · Line 04 · Seed ' + params.seed + ' · ' + (ad.isSample ? 'SAMPLE PLANT DATA' : ('LIVE ' + ad.protocol)) + ' · Outgoing: ' + currentOperator();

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
        '# Hartwell Assembly Plant · Line 04 — Shift 1 → Shift 2 Handover (' + p.dataSource + ')',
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

