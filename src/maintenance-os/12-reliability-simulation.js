/* ================= MODULE 06 · RELIABILITY, WEIBULL & FMEA MODEL ================= */

function buildReliabilityModel() {
    if (!lineState || !view) return null;
    const gates = lineState.stations.filter(s => s.gate);
    const takt = taktSeconds();
    const bn = gates.slice().sort((a, b) => expectedCycle(b).total - expectedCycle(a).total)[0];

    /* Aggregate plant MTBF, MTTR, MTTF & repeat faults */
    const totalFaults = gates.reduce((s, g) => s + g.rel.faults30d, 0);
    const totalDownMin = gates.reduce((s, g) => s + g.rel.faults30d * g.rel.mttrMin, 0);
    const lineMtbf = Math.round((gates.length * 720 * 0.88) / Math.max(1, totalFaults));
    const lineMttr = Math.round(totalDownMin / Math.max(1, totalFaults));
    const lineMttf = Math.max(12, Math.round(lineMtbf - lineMttr / 60));
    const repeatStations = gates.filter(g => g.rel.isRepeat);

    /* Downtime Pareto by Fault Code */
    const codeMap = new Map();
    gates.forEach(st => {
        const r = st.rel;
        const primaryMins = Math.round(r.repeatCount * r.mttrMin);
        const secCode = r.prof.codes[1] || 'S7-F012';
        const secCount = Math.max(0, r.faults30d - r.repeatCount);
        const secMins = Math.round(secCount * (r.mttrMin * 0.72));
        const add = (code, mins, cnt, stnId) => {
            if (!mins) return;
            const cur = codeMap.get(code) || { code, mins: 0, cnt: 0, stns: new Set() };
            cur.mins += mins; cur.cnt += cnt; cur.stns.add(stnId);
            codeMap.set(code, cur);
        };
        add(r.repeatCode, primaryMins, r.repeatCount, r.stnId);
        add(secCode, secMins, secCount, r.stnId);
    });
    const pareto = Array.from(codeMap.values()).sort((a, b) => b.mins - a.mins).slice(0, 7);
    const paretoTotal = Math.max(1, pareto.reduce((s, p) => s + p.mins, 0));

    /* Condition-Based Monitoring (CBM) triggers */
    const cbmItems = gates.filter(g => g.rel.cbmTrigger).map(g => ({
        roomN: g.rm.n,
        stnId: g.rel.stnId,
        prog: g.rm.program,
        robot: g.rel.prof.robot,
        ...g.rel.cbmTrigger,
    }));

    /* PM Schedule & Compliance */
    const pmTasks = [];
    let pmOnTime = 0;
    gates.forEach((g, idx) => {
        const r = g.rel;
        const addPm = (task, interval, pct, dueStr) => {
            const overdue = pct >= 1.0;
            const soon = !overdue && pct >= 0.88;
            if (!overdue) pmOnTime++;
            pmTasks.push({ roomN: g.rm.n, stnId: r.stnId, prog: g.rm.program, task, interval, pct, dueStr, overdue, soon });
        };
        if (idx % 2 === 0 || r.greasePct >= 0.88) {
            addPm('FANUC RV-C Grease', '4,000 h', r.greasePct, Math.max(0, r.greaseLimit - r.greaseHrs) + ' h');
        }
        if (r.battPct >= 0.85 || idx % 3 === 1) {
            addPm('Pulsecoder 4×D Batt', '12 mo', r.battPct, Math.max(0, +(r.battLimit - r.battMo).toFixed(1)) + ' mo');
        }
        if (r.dressPct >= 0.85 || g.rm.program === 'WELD') {
            addPm('Dress-Pack Umbilical', '2.0M cyc', r.dressPct, Math.max(0, +(r.dressLimit - r.dressM).toFixed(2)) + 'M');
        }
        if (g.rm.program === 'ASSY' || g.rm.program === 'TEST') {
            const done = completedPMs.has(g.rm.n + ':Atlas PF6000 Cal');
            const p = done ? 0.04 : (0.72 + ((params.day + idx * 7) % 34) / 100);
            addPm('Atlas PF6000 Cal', '90 d', p, p >= 1 ? 'OVERDUE' : (Math.round((1 - p) * 90) + ' d'));
        }
        if (g.rm.program === 'DOCK' || g.rm.program === 'PACK') {
            const done = completedPMs.has(g.rm.n + ':SEW Brake & RF340R');
            const p = done ? 0.03 : (0.64 + ((params.day + idx * 11) % 30) / 100);
            addPm('SEW Brake & RF340R', '180 d', p, Math.round(Math.max(0, (1 - p) * 180)) + ' d');
        }
    });
    pmTasks.sort((a, b) => b.pct - a.pct);
    const pmCompliance = pmTasks.length ? Math.round((pmOnTime / pmTasks.length) * 100) : 100;

    /* Spares Criticality (VED) */
    const spares = SPARES_CATALOG.map((sp, i) => {
        const rs = mulberry32(mix(params.seed, 419 + i * 29));
        const delta = i === 1 ? -1 : (i === 5 ? 0 : Math.floor(rs() * 3));
        const stock = Math.max(0, sp.min + delta);
        const risk = stock === 0 ? 'STOCKOUT' : (stock < sp.min ? 'LOW' : 'OK');
        return { ...sp, stock, risk };
    });

    /* FMEA (RPN = S × O × D) tied directly to line stations */
    const fmeaSeeds = [
        { prog: 'WELD',   mode: 'J2 RV-320C reducer overheating / SRVO-053', oem: 'FANUC',    S: 8, O: 5, D: 5, mit: 'Fe grease sampling + 62°C CBM derate' },
        { prog: 'ASSY',   mode: 'Atlas PF6000 rundown Cpk drift / PF6K-E204',oem: 'ATLAS',    S: 8, O: 4, D: 5, mit: '25-cyc torque audit & socket wear PM' },
        { prog: 'PRESS',  mode: 'S7-1517F PROFIsafe mute relay / S7-F012',   oem: 'SIEMENS',  S: 9, O: 3, D: 5, mit: 'Dual-channel diagnostics + Scalance SNMP' },
        { prog: 'GANTRY', mode: 'SEW MDX61B conveyor brake slip / SEW-F08',  oem: 'SEW',      S: 7, O: 5, D: 4, mit: 'BG1.5 rectifier check & air-gap gauge' },
        { prog: 'WELD',   mode: 'Dress-pack umbilical snag / SRVO-050',      oem: 'FANUC',    S: 7, O: 5, D: 4, mit: '2.0M cycle PM swap + spring retractor' },
        { prog: 'DOCK',   mode: 'RF340R pallet tag read timeout / RF340R-E04',oem: 'SIEMENS', S: 6, O: 5, D: 4, mit: '25mm gap bracket + EMI braid ground' },
        { prog: 'CNC',    mode: 'Pulsecoder battery zero BZAL / SRVO-062',   oem: 'FANUC',    S: 8, O: 3, D: 4, mit: '11-month power-ON battery PM interlock' },
        { prog: 'LASER',  mode: 'Wrist J5 singularity limit / MOTN-017',     oem: 'FANUC',    S: 6, O: 4, D: 3, mit: 'TP path offset & UTOOL verification' },
    ];
    const fmea = fmeaSeeds.map((item, idx) => {
        const st = gates.find(g => g.rm.program === item.prog) || gates[idx % gates.length];
        const oBoost = (st && (st.down || st.degraded || st.rel.isRepeat)) ? 1 : 0;
        const O = Math.min(9, item.O + oBoost);
        const rpn = item.S * O * item.D;
        return { ...item, O, rpn, stnId: st ? st.rel.stnId : 'ST01', roomN: st ? st.rm.n : 1 };
    }).sort((a, b) => b.rpn - a.rpn);

    /* Seeded shift Andon history */
    const seededAndon = gates.slice(0, 6).map((g, i) => {
        const code = g.down ? g.faultCode : g.rel.repeatCode;
        const al = ALARM_BY_CODE[code] || ALARM_PLAYBOOK[0];
        const hh = pad((6 + i * 2) % 24, 2);
        const mm = pad((14 + i * 19 + (params.seed % 30)) % 60, 2);
        const dur = (g.down ? 'OPEN' : (Math.max(4, Math.round(g.rel.mttrMin * 0.45)) + 'm'));
        return {
            time: 'D' + pad(params.day, 3) + ' ' + hh + ':' + mm,
            stn: g.rel.stnId + ' ' + g.rm.program,
            roomN: g.rm.n,
            code,
            event: al.meaning + ' (' + al.oem + ')',
            dur,
            status: g.down ? 'ACTIVE' : 'CLEARED',
        };
    });

    /* Weibull 30 / 60 / 90-day conditional failure & spare-parts forecast:
       P(fail in Δt | t_v) = 1 - exp(-(((t_v + Δt)/η)^β - (t_v/η)^β)) */
    const spareForProg = prog => {
        if (prog === 'WELD' || prog === 'PRESS') return spares[1] || spares[0]; // RV-160C reducer
        if (prog === 'ASSY' || prog === 'TEST') return spares[6] || spares[0];  // Atlas Copco nutrunner
        if (prog === 'ASRS' || prog === 'GANTRY') return spares[5] || spares[0];// SEW MDX61B drive
        if (prog === 'DOCK' || prog === 'PACK') return spares[4] || spares[0];  // Siemens RF340R reader
        return spares[3] || spares[0];                                          // Siemens S7-1517F / Fanuc amp
    };
    const condProb = (tv, beta, eta, dt) => {
        const dH = Math.pow((tv + dt) / eta, beta) - Math.pow(tv / eta, beta);
        return Math.max(0.02, Math.min(0.98, 1 - Math.exp(-Math.max(0, dH))));
    };
    const weibullForecast = gates.map(g => {
        const r = g.rel;
        const p30 = Math.round(condProb(r.virtualAge, r.prof.beta, r.prof.eta, 480) * 100);
        const p60 = Math.round(condProb(r.virtualAge, r.prof.beta, r.prof.eta, 960) * 100);
        const p90 = Math.round(condProb(r.virtualAge, r.prof.beta, r.prof.eta, 1440) * 100);
        const sp = spareForProg(g.rm.program);
        const action = (p90 >= 65 && (sp.risk !== 'OK' || sp.stock <= sp.min))
            ? 'ORDER NOW'
            : (p60 >= 50 ? 'SCHEDULE PM' : 'MONITOR');
        return {
            roomN: g.rm.n, stnId: r.stnId, prog: g.rm.program,
            beta: r.prof.beta, eta: r.prof.eta, tv: r.virtualAge,
            p30, p60, p90, spare: sp, action,
        };
    }).sort((a, b) => b.p90 - a.p90);

    return {
        gates, takt, bn, lineMtbf, lineMttr, lineMttf, repeatStations,
        pareto, paretoTotal, cbmItems, pmTasks, pmCompliance, spares, fmea, seededAndon,
        weibullForecast,
    };
}

