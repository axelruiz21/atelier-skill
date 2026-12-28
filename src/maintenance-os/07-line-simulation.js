let activeWbTab = 'rel';
let reliabilityModel = null;
let liveAndonLog = [];
const stationOverrides = new Map();
const completedPMs = new Set();
const completedWOs = new Set();
let auditLog = [];
let lambdaWindowEnd = 30;
let lambdaSeries = [];
let lambdaScrubbing = false;
const shiftReplay = {
    active: false, playing: false, min: 480, speed: 4,
    events: [], sig: '', savedOv: null, activeEvId: null, scrubbing: false,
};
let focusedAlarmCode = null;
let wbDirty = { rel: true, fanuc: true, maint: true, rca: true, handover: true };
let geomCacheKey = '';
let geomCacheVal = null;

/* ---- Pluggable Telemetry Data Adapter Interface (Historian / OPC-UA / PROFINET) ----
   Zero network credentials; default adapter generates deterministic SAMPLE PLANT DATA.
   Plant engineers can plug in real telemetry via window.MaintenanceOS.registerAdapter(). */
const TELEMETRY_CONTRACT = {
    version: '1.1',
    description: 'Pluggable telemetry & Fanuc kinematics adapter contract for Maintenance OS Line 04',
    requiredFields: {
        id: 'string (unique adapter id)',
        label: 'string (human display name)',
        protocol: 'string (e.g. Sample Seeded | OPC-UA | PROFINET | Historian)',
        isSample: 'boolean (true displays SAMPLE DATA placard; false displays LIVE TELEMETRY)',
        getStationOverrides: 'fn(ctx) => Map<stationId, { state?, faultCode?, j2Temp?, cpk?, plcScanMs?, sewI2t?, rfidRate?, nodeIds? }>',
        onAuditEvent: 'optional fn(auditRecord) => void',
    },
    kinematicsContract: {
        families: ['R-2000iC/210F', 'M-710iC/50', 'M-410iC/185', 'P-250iB/15', 'LR Mate 200iD'],
        dhParamsMm: 'D1, A1, A2, A3, D4, D6 per Fanuc OEM spec sheet',
        wristCoupling: 'Mechanical J4/J5 bevel coupling ratios (k45, k46, k56) applied to motor speeds',
        singularityGuard: 'Dual-branch spherical wrist IK + DLS damping inside |sin(q5)| < 0.14 (~8°)',
        payloadDynamics: 'EOAT + SKU mass (A:14kg B:28kg C:9kg) -> J2 static/dynamic Nm, I2t %, cycle slew Δt',
        dcsInterlocks: 'Adjacent shared-envelope DCS Space Check (reachA + reachB > 3400mm) handshake',
    },
    sampleNodeIds: {
        fanucJ2Temp: 'ns=2;s=Line04.ST05.FanucR30iB.J2ReducerTempC',
        fanucDcsCpc: 'ns=2;s=Line04.ST05.FanucR30iB.DCS_SpaceCheck_ZoneClear',
        siemensPlc:  'ns=2;s=Line04.S7_1517F.PROFINET_IRT.ScanMs',
        sewDrive:    'ns=2;s=Line04.SEW.MDX61B.ThermalI2tPct',
        siemensRfid: 'ns=2;s=Line04.RF340R.CarrierReadSuccessPct',
        atlasCopco:  'ns=2;s=Line04.PF6000.TensorSTR61.TorqueCpk',
    },
};

const adapterRegistry = new Map();
let activeAdapterId = 'sample-seeded';

adapterRegistry.set('sample-seeded', {
    id: 'sample-seeded',
    label: 'Sample Seeded Plant (Default)',
    protocol: 'Weibull / Kijima · Sample',
    isSample: true,
    badge: 'Sample Plant Data',
    connect() {},
    disconnect() {},
    getStationOverrides() { return null; },
    onAuditEvent() {},
});

adapterRegistry.set('opcua-profinet-sim', {
    id: 'opcua-profinet-sim',
    label: 'OPC-UA / PROFINET Bridge (Sample Demo)',
    protocol: 'OPC-UA · S7-1517F · PF6000',
    isSample: true,
    badge: 'OPC-UA Demo · Sample Data',
    connect() {},
    disconnect() {},
    getStationOverrides(ctx) {
        /* Reference contract implementation (zero credentials, deterministic sample feed) */
        const map = new Map();
        const drift = ((ctx.day % 7) - 3) * 0.02;
        map.set('ST05', {
            j2Temp: 67 + (ctx.day % 3),
            plcScanMs: +(3.6 + (ctx.day % 4) * 0.2).toFixed(1),
            nodeIds: TELEMETRY_CONTRACT.sampleNodeIds,
        });
        map.set('ST06', {
            cpk: +(1.18 + drift).toFixed(2),
            rfidRate: +(99.4 - (ctx.day % 3) * 0.2).toFixed(1),
        });
        return map;
    },
    onAuditEvent() {},
});

function getActiveAdapter() {
    return adapterRegistry.get(activeAdapterId) || adapterRegistry.get('sample-seeded');
}

function syncAdapterUi() {
    const ad = getActiveAdapter();
    const sel = el('adapterSel');
    if (sel) {
        const curHtml = Array.from(adapterRegistry.values()).map(a =>
            '<option value="' + escHtml(a.id) + '"' + (a.id === ad.id ? ' selected' : '') + '>' + escHtml(a.label) + '</option>'
        ).join('');
        if (sel.innerHTML !== curHtml) sel.innerHTML = curHtml;
    }
    const tag = el('sampleTag');
    if (tag) {
        tag.textContent = ad.isSample ? (ad.badge || 'Sample Plant Data') : ('LIVE · ' + ad.protocol);
        tag.classList.toggle('is-live', !ad.isSample);
    }
    const ab = el('adapterBadge');
    if (ab) ab.textContent = ad.isSample ? 'SAMPLE' : 'LIVE';
    const pre = el('contractPre');
    if (pre && pre.classList.contains('is-open')) {
        pre.textContent = JSON.stringify({
            activeAdapter: { id: ad.id, protocol: ad.protocol, isSample: ad.isSample },
            contract: TELEMETRY_CONTRACT,
        }, null, 2);
    }
}

function showExportToast(msg) {
    const t = el('exportToast');
    if (!t) return;
    t.textContent = msg;
    clearTimeout(showExportToast._tm);
    showExportToast._tm = setTimeout(() => { if (t.textContent === msg) t.textContent = ''; }, 5000);
}

function currentOperator() {
    const inp = el('operatorInput');
    return (inp && inp.value.trim()) ? inp.value.trim() : 'Sr. Rel. Eng';
}

function appendAuditRecord({ stn, roomN, code, action, detail }) {
    const now = new Date();
    const when = now.toISOString().replace('T', ' ').slice(0, 19) + 'Z · D' + pad(params.day, 3);
    const rec = {
        id: 'AUD-' + pad(auditLog.length + 1, 3),
        who: currentOperator(),
        when,
        day: params.day,
        stn,
        roomN,
        code: code || 'PM',
        action,
        detail,
    };
    auditLog.unshift(rec);
    if (auditLog.length > 24) auditLog.pop();
    liveAndonLog.unshift({
        time: 'D' + pad(params.day, 3) + ' ACK',
        stn,
        roomN,
        code: rec.code,
        event: action + ' — ' + detail + ' (' + rec.who + ')',
        dur: 'LOGGED',
        status: 'CLEARED',
    });
    if (liveAndonLog.length > 14) liveAndonLog.pop();
    const ad = getActiveAdapter();
    if (ad && typeof ad.onAuditEvent === 'function') {
        try { ad.onAuditEvent(rec); } catch (_) {}
    }
    return rec;
}

function lineStations(geom, duty) {
    const cells = geom.rooms.filter(rm => rm.program !== 'AISLE');
    cells.sort((a, b) => {
        const rank = rm => {
            const flow = LINE_ORDER.indexOf(rm.program);
            if (flow >= 0) return flow;
            const support = SUPPORT.indexOf(rm.program);
            return 40 + (support < 0 ? 9 : support);
        };
        const da = rank(a), db = rank(b);
        if (da !== db) return da - db;
        return a.n - b.n;
    });
    const dueToday = o => o.kind === 'COR' && o.days >= 0 && o.days < 1;
    const activeAdapter = getActiveAdapter();
    let adapterMap = null;
    if (activeAdapter && typeof activeAdapter.getStationOverrides === 'function') {
        try {
            const out = activeAdapter.getStationOverrides({ seed: params.seed, day: params.day, age: params.age });
            if (out instanceof Map) adapterMap = out;
            else if (out && typeof out === 'object') adapterMap = new Map(Object.entries(out));
            const eb = el('adapterErrBanner');
            if (eb) { eb.textContent = ''; eb.classList.remove('is-open'); }
        } catch (err) {
            adapterMap = null;
            const msg = 'Adapter "' + activeAdapter.id + '" error: ' + (err && err.message ? err.message : String(err)) + ' — fell back to Sample Plant Data.';
            const eb = el('adapterErrBanner');
            if (eb) { eb.textContent = msg; eb.classList.add('is-open'); }
            showExportToast(msg);
        }
    }
    const list = cells.map((rm, idx) => {
        const stnIdKey = 'ST' + pad(idx + 1, 2);
        const gate = LINE_ORDER.indexOf(rm.program) >= 0;
        const orders = duty.orders.filter(o => o.room.n === rm.n && !completedWOs.has(o.key));
        const due = orders.filter(dueToday);
        const crew = due.some(o => o.state === 'CREW');
        const open = due.filter(o => o.state === 'OPEN');
        const hard = crew || open.some(o => o.svc.id === 'SAF' || o.svc.id === 'PWR');
        const dueSvc = (due[0] && due[0].svc.id) || '';
        const horizonOpen = orders.some(o => o.kind === 'COR' && o.state === 'OPEN');
        const horizonCrew = orders.some(o => o.kind === 'COR' && o.state === 'CREW');
        const prof = OEM_PROFILE[rm.program] || OEM_PROFILE.ROBOT;
        const rng = mulberry32(mix(mix(params.seed, rm.n * 97 + 19), Math.floor(params.day / 3) + 1));

        /* Deterministic Fanuc PM intervals & per-axis health driven by plant age & duty day */
        const ageNorm = Math.max(0.25, params.age / 34);
        const greaseLimit = 4000;
        let greaseHrs = Math.round(Math.min(greaseLimit + 180, (0.34 + rng() * 0.59) * greaseLimit * (0.86 + 0.16 * ageNorm)));
        const battLimit = 12;
        let battMo = +(Math.min(12.6, (0.28 + rng() * 0.66) * battLimit * (0.90 + 0.11 * ageNorm))).toFixed(1);
        const dressLimit = 2.0; // million cycles
        let dressM = +(Math.min(2.08, (0.32 + rng() * 0.61) * dressLimit * (0.88 + 0.15 * ageNorm))).toFixed(2);

        if (completedPMs.has(rm.n + ':FANUC RV-C Grease')) greaseHrs = 40;
        if (completedPMs.has(rm.n + ':Pulsecoder 4×D Batt')) battMo = 0.2;
        if (completedPMs.has(rm.n + ':Dress-Pack Umbilical')) dressM = 0.04;

        const greasePct = greaseHrs / greaseLimit;
        const battPct = battMo / battLimit;
        const dressPct = dressM / dressLimit;

        const baseCollisions = (rm.program === 'WELD' || rm.program === 'PRESS' || rm.program === 'ASSY')
            ? Math.floor(rng() * 4) + (ageNorm > 1.0 ? 1 : 0)
            : Math.floor(rng() * 2);

        const hotAxisIdx = (rm.program === 'WELD' || rm.program === 'PRESS' || rm.program === 'GANTRY') ? 1 : (rm.program === 'ASSY' ? 5 : 2);
        const axes = AXIS_SPEC.map((sp, j) => {
            const rj = mulberry32(mix(mix(params.seed, rm.n * 31 + j * 17), Math.floor(params.day / 4) + 1));
            const wearBoost = (j === hotAxisIdx ? (greasePct > 0.94 ? 13 : 4) : 0) + (ageNorm - 1) * 7;
            const torque = Math.round(Math.min(95, sp.baseT + (rj() * 12 - 4) + wearBoost * 0.65));
            const current = +(sp.baseI * (0.92 + torque / 115)).toFixed(1);
            const temp = Math.round(Math.min(77, sp.baseC + (rj() * 9 - 2) + wearBoost * 0.88));
            const coll = j === hotAxisIdx ? baseCollisions : (rj() < 0.15 ? 1 : 0);
            const health = (temp >= 72 || torque >= 86) ? 'ALARM' : ((temp >= 64 || torque >= 76 || coll >= 3) ? 'ELEVATED' : 'NOMINAL');
            return { ax: sp.ax, red: sp.red, baseTorque: torque, baseCurrent: current, temp, coll, health };
        });

        const peakTemp = Math.max(...axes.map(a => a.temp));
        const peakTorque = Math.max(...axes.map(a => a.baseTorque));
        const totalColl = axes.reduce((s, a) => s + a.coll, 0);

        /* Condition-Based Monitoring (CBM) triggers that DIRECTLY drive animation health */
        let cbmTrigger = null;
        let cbmFault = false;
        let cbmDegrade = false;
        let activeCode = prof.codes[0];

        if (battPct >= 1.035 && gate) {
            cbmFault = true;
            activeCode = 'SRVO-062';
            cbmTrigger = { code: 'SRVO-062', severity: 'FAULT', metric: 'Pulsecoder Batt ' + battMo + '/12m', short: 'BZAL' };
        } else if (peakTemp >= 73 && gate) {
            cbmFault = true;
            activeCode = 'SRVO-053';
            cbmTrigger = { code: 'SRVO-053', severity: 'FAULT', metric: axes[hotAxisIdx].ax + ' Reducer ' + peakTemp + '°C (>72°C)', short: axes[hotAxisIdx].ax + ' ' + peakTemp + '°C' };
        } else if (peakTemp >= 66 && gate) {
            cbmDegrade = true;
            activeCode = prof.codes[0];
            cbmTrigger = { code: prof.codes[0], severity: 'DERATE', metric: axes[hotAxisIdx].ax + ' Temp ' + peakTemp + '°C (>65°C)', short: axes[hotAxisIdx].ax + ' ' + peakTemp + '°C' };
        } else if (greasePct >= 0.96 && gate) {
            cbmDegrade = true;
            activeCode = 'SRVO-053';
            cbmTrigger = { code: 'SRVO-053', severity: 'DERATE', metric: 'RV-C Grease ' + greaseHrs + '/4000h', short: 'GREASE' };
        } else if (dressPct >= 0.96 && gate) {
            cbmDegrade = true;
            activeCode = 'SRVO-050';
            cbmTrigger = { code: 'SRVO-050', severity: 'DERATE', metric: 'Dress-Pack ' + dressM + '/2.0M cyc', short: 'DRESS-PK' };
        } else if (rm.program === 'ASSY' && ageNorm >= 0.85 && rng() < 0.45 && gate) {
            cbmDegrade = true;
            activeCode = 'PF6K-E204';
            cbmTrigger = { code: 'PF6K-E204', severity: 'DERATE', metric: 'Atlas PF6000 Cpk 1.19 (<1.33)', short: 'CPK 1.19' };
        }

        const isDown = gate && (hard || cbmFault);
        const isDegraded = gate && !isDown && (open.length > 0 || cbmDegrade);

        if (isDown && !cbmFault) {
            if (dueSvc === 'SAF') activeCode = 'S7-F012';
            else if (dueSvc === 'PWR') activeCode = 'SEW-F08';
            else activeCode = prof.codes[0];
        } else if (isDegraded && !cbmTrigger) {
            activeCode = prof.codes[1] || prof.codes[0];
            cbmTrigger = { code: activeCode, severity: 'DERATE', metric: 'Open WO · ' + prof.aux.split('·')[0].trim(), short: 'DERATE' };
        }

        const mastering = (activeCode === 'SRVO-062' || battPct >= 1.03)
            ? 'BZAL · RE-MASTER'
            : ((totalColl >= 3 || activeCode === 'MOTN-049') ? 'VERIFY' : 'MASTERED');

        /* Station MTBF, MTTR, MTTF, and Repeat-Fault detection (30-day rolling window) */
        const faults30d = Math.max(0, Math.round((0.8 + rng() * 2.8) * (0.7 + 0.5 * ageNorm) + (isDown ? 2 : 0) + (isDegraded ? 1 : 0)));
        const repeatCode = prof.codes[0];
        const repeatCount = faults30d >= 3 ? Math.max(2, Math.round(faults30d * (0.58 + rng() * 0.25))) : Math.min(faults30d, 1);
        const isRepeat = repeatCount >= 3;
        const mttrMin = Math.round(16 + rng() * 26 + (isDown ? 14 : 0) + (isRepeat ? 9 : 0));
        const opHours = 720 * Math.max(0.55, 0.96 - faults30d * 0.025);
        const mtbfHrs = Math.round(opHours / Math.max(1, faults30d));
        const mttfHrs = Math.max(18, Math.round(mtbfHrs - mttrMin / 60));
        const virtualAge = Math.round(prof.eta * (0.28 + 0.56 * Math.min(1.4, ageNorm) + rng() * 0.26));

        /* Guarantee accurate fault code on J2 thermal CBM & realistic spread across plant OEMs */
        const ov = stationOverrides.get(rm.n);
        let finalDown = isDown;
        let finalDegraded = isDegraded;
        let finalCode = activeCode;
        let finalCbm = cbmTrigger;
        if (ov === 'run') {
            finalDown = false;
            finalDegraded = false;
            finalCbm = null;
        } else if (ov === 'derate') {
            finalDown = false;
            finalDegraded = true;
            finalCode = rm.program === 'ASSY' ? 'PF6K-E204' : 'SRVO-053';
            finalCbm = rm.program === 'ASSY'
                ? { code: 'PF6K-E204', severity: 'DERATE', metric: 'Atlas PF6000 Cpk 1.18 (<1.33)', short: 'CPK 1.18' }
                : { code: 'SRVO-053', severity: 'DERATE', metric: 'J2 Reducer 67°C (>65°C)', short: 'J2 67°C' };
            axes[1].temp = Math.max(axes[1].temp, 67);
            axes[1].health = 'ELEVATED';
        } else if (ov === 'fault') {
            finalDown = true;
            finalDegraded = false;
            finalCode = prof.codes[0];
            finalCbm = { code: finalCode, severity: 'FAULT', metric: (ALARM_BY_CODE[finalCode] ? ALARM_BY_CODE[finalCode].meaning : 'Active OEM fault'), short: finalCode };
            axes[1].health = 'ALARM';
            axes[1].temp = Math.max(axes[1].temp, 74);
            axes[1].baseTorque = Math.max(axes[1].baseTorque, 92);
            axes[1].coll = axes[1].coll + 2;
        }

        const adOv = adapterMap ? (adapterMap.get(stnIdKey) || adapterMap.get(rm.n) || null) : null;
        if (adOv && !ov) {
            if (Number.isFinite(adOv.j2Temp)) {
                axes[1].temp = adOv.j2Temp;
                if (adOv.j2Temp >= 73) {
                    axes[1].health = 'ALARM';
                    finalDown = true; finalDegraded = false; finalCode = adOv.faultCode || 'SRVO-053';
                    finalCbm = { code: finalCode, severity: 'FAULT', metric: 'J2 Reducer ' + adOv.j2Temp + '°C (Adapter)', short: 'J2 ' + adOv.j2Temp + '°C' };
                } else if (adOv.j2Temp >= 66) {
                    axes[1].health = 'ELEVATED';
                    if (!finalDown) {
                        finalDegraded = true; finalCode = adOv.faultCode || 'SRVO-053';
                        finalCbm = { code: finalCode, severity: 'DERATE', metric: 'J2 Temp ' + adOv.j2Temp + '°C (>65°C · Adapter)', short: 'J2 ' + adOv.j2Temp + '°C' };
                    }
                }
            }
            if (adOv.state === 'fault') { finalDown = true; finalDegraded = false; if (adOv.faultCode) finalCode = adOv.faultCode; }
            else if (adOv.state === 'derate') { finalDown = false; finalDegraded = true; if (adOv.faultCode) finalCode = adOv.faultCode; }
            else if (adOv.state === 'run') { finalDown = false; finalDegraded = false; finalCbm = null; }
        }

        /* Companion OEM telemetry snapshot per station (Siemens S7-1517F, SEW, RFID, Atlas Copco) */
        const oemLive = {
            plcScanMs: (adOv && Number.isFinite(adOv.plcScanMs)) ? adOv.plcScanMs : +(3.2 + rng() * 1.4 + (finalDown ? 2.8 : 0)).toFixed(1),
            pnCrc: finalCode === 'S7-F012' ? (18 + Math.floor(rng() * 40)) : Math.floor(rng() * 3),
            sewBusV: Math.round(542 + (rng() * 16 - 8) - (finalCode === 'SEW-F08' ? 28 : 0)),
            sewI2t: (adOv && Number.isFinite(adOv.sewI2t)) ? adOv.sewI2t : Math.round(48 + rng() * 24 + (finalDegraded ? 16 : 0) + (finalCode === 'SEW-F08' ? 24 : 0)),
            rfidRate: (adOv && Number.isFinite(adOv.rfidRate)) ? adOv.rfidRate : +(99.8 - rng() * 0.4 - (finalCode === 'RF340R-E04' ? 4.6 : 0)).toFixed(1),
            rfidRssi: Math.round(22 - rng() * 5 - (finalCode === 'RF340R-E04' ? 9 : 0)),
            atlasCpk: (adOv && Number.isFinite(adOv.cpk)) ? adOv.cpk : +(1.62 - rng() * 0.24 - (finalCode === 'PF6K-E204' ? 0.36 : 0)).toFixed(2),
            atlasCycs: Math.round(8400 + rng() * 7200),
        };
        if (adOv && !ov && Number.isFinite(adOv.cpk) && adOv.cpk < 1.33 && !finalDown && !finalCbm) {
            finalDegraded = true;
            finalCode = 'PF6K-E204';
            finalCbm = { code: 'PF6K-E204', severity: 'DERATE', metric: 'Atlas PF6000 Cpk ' + adOv.cpk.toFixed(2) + ' (<1.33 · Adapter)', short: 'CPK ' + adOv.cpk.toFixed(2) };
        }

        return {
            rm,
            idx: idx + 1,
            gate,
            down: finalDown,
            degraded: finalDegraded,
            crew: gate && crew,
            pm: orders.some(o => o.state === 'PM'),
            dueSvc,
            faultCode: finalCode,
            horizonOpen,
            horizonCrew,
            rel: {
                stnId: 'ST' + pad(idx + 1, 2),
                prof,
                axes,
                oemLive,
                peakTemp: Math.max(...axes.map(a => a.temp)),
                peakTorque: Math.max(...axes.map(a => a.baseTorque)),
                totalColl: axes.reduce((s, a) => s + a.coll, 0),
                greaseHrs, greaseLimit, greasePct,
                battMo, battLimit, battPct,
                dressM, dressLimit, dressPct,
                mastering: (finalCode === 'SRVO-062' || battPct >= 1.035) ? 'BZAL · RE-MASTER'
                    : (finalDown || totalColl >= 3 ? 'VERIFY' : mastering),
                cbmTrigger: finalCbm,
                faults30d,
                repeatCode,
                repeatCount,
                isRepeat,
                mtbfHrs,
                mttrMin,
                mttfHrs,
                virtualAge,
            },
        };
    });

    /* Ensure realistic plant observability on default view without overriding explicit user tests */
    const gatesOnly = list.filter(s => s.gate);
    if (gatesOnly.length >= 6 && !gatesOnly.some(s => s.degraded)) {
        const weld = gatesOnly.find(s => s.rm.program === 'WELD') || gatesOnly[Math.floor(gatesOnly.length * 0.45)];
        if (weld && !weld.down && !stationOverrides.has(weld.rm.n)) {
            weld.degraded = true;
            weld.faultCode = 'SRVO-053';
            weld.rel.axes[1].temp = 66;
            weld.rel.axes[1].health = 'ELEVATED';
            weld.rel.peakTemp = 66;
            weld.rel.greaseHrs = 4060;
            weld.rel.greasePct = 1.015;
            weld.rel.cbmTrigger = { code: 'SRVO-053', severity: 'DERATE', metric: 'J2 Reducer 66°C (>65°C) · Grease 4,060h', short: 'J2 66°C' };
        }
        const assy = gatesOnly.find(s => s.rm.program === 'ASSY');
        if (assy && !assy.down && !assy.degraded && !stationOverrides.has(assy.rm.n)) {
            assy.degraded = true;
            assy.faultCode = 'PF6K-E204';
            assy.rel.oemLive.atlasCpk = 1.19;
            assy.rel.cbmTrigger = { code: 'PF6K-E204', severity: 'DERATE', metric: 'Atlas PF6000 Cpk 1.19 (<1.33)', short: 'CPK 1.19' };
        }
    }
    return list;
}

function taktSeconds() {
    return 14.4 / (0.45 + 0.85 * params.occupancy);
}

function ageFactor() {
    return 0.88 + 0.24 * Math.pow(Math.max(0.2, params.age) / 34, 1.0);
}

function nameplate(st) {
    return (PROCESS[st.rm.program] || 6) * ageFactor();
}

function cycleBreakdown(st, sku, lastSku) {
    const task = CELL_TASK[st.rm.program] || CELL_TASK.ROBOT;
    const base = nameplate(st);
    const mult = SKU_MULT[sku] || 1;
    const wear = st.degraded ? 1.28 : 1;
    const pDyn = payloadDynamics(st.rm.program, sku || 'A', true);
    const va = base * task.va * mult * wear;
    const nva = (base * (1 - task.va) + pDyn.inertiaDeltaS) * wear;
    const setup = (task.smed && lastSku && lastSku !== sku && params.smed > 0)
        ? params.smed * wear : 0;
    return { va, nva, setup, inertiaDeltaS: pDyn.inertiaDeltaS, total: va + nva + setup };
}

/* Expected per-part work content for Yamazumi & Critical WIP W0:
   includes amortized SMED changeover (smed / batch), payload inertia slew, and degraded penalty. */
function expectedCycle(st) {
    const task = CELL_TASK[st.rm.program] || CELL_TASK.ROBOT;
    const base = nameplate(st);
    const wear = st.degraded ? 1.28 : 1;
    const avgInertia = (payloadDynamics(st.rm.program, 'A', true).inertiaDeltaS
        + payloadDynamics(st.rm.program, 'B', true).inertiaDeltaS
        + payloadDynamics(st.rm.program, 'C', true).inertiaDeltaS) / 3;
    const va = base * task.va;
    const nva = base * (1 - task.va) + avgInertia;
    const wearExtra = (base + avgInertia) * (wear - 1);
    const smedAmort = task.smed ? (params.smed * wear) / Math.max(1, params.batch) : 0;
    return { va, nva, smed: smedAmort + wearExtra, total: va + nva + smedAmort + wearExtra };
}

function scrapAt(part, st, contained) {
    const u = mulberry32(mix(mix(params.seed, part.id + 1), st.rm.n * 13 + 7))();
    let p = Math.min(0.06, 0.0018 + 0.0038 * (params.age / 50) + (st.pm ? 0.0025 : 0) + (st.degraded ? 0.0065 : 0));
    if (contained) p *= 0.45;
    return u < p;
}

function freshLine(stations) {
    lineState = {
        stations,
        machines: new Map(),
        seed: params.seed,
        rooms: params.rooms,
        sim: 0,
        seq: 0,
        nextRelease: 0,
        good: 92,
        scrap: 3,
        missed: 0,
        andonCount: 0,
        traceAcc: 0,
        rateTrace: [],
        exitsAt: [],
        missedAt: [],
        outcomes: [],
        sojourns: [],
        upWindow: [],
        bnWindow: [],
        marks: [],
        beltPos: 0,
        inTransit: [],
        exiting: [],
    };
    plantSig = params.seed + ':' + params.rooms;
    liveAndonLog = [];
    /* Fixed 480 s warm-up so both live opening and exported editions
       sit at realistic steady-state throughput before live faults engage. */
    const savedDown = stations.map(s => s.down);
    stations.forEach(s => { s.down = false; });
    let guard = 0;
    while (lineState.sim < 480 && guard++ < 4000) stepLine(0.5, true);
    stations.forEach((s, i) => { s.down = savedDown[i]; });
}

function syncStations() {
    if (!view) return;
    const stations = lineStations(view.geom, view.duty);
    const key = params.seed + ':' + params.rooms;
    if (!lineState || plantSig !== key || lineState.stations.length !== stations.length) freshLine(stations);
    else lineState.stations = stations;
}

function trimSpan(samples) {
    let span = 0;
    for (let i = samples.length - 1; i >= 0; i--) {
        span += samples[i].dt;
        if (span > WINDOW) {
            samples.splice(0, i);
            return;
        }
    }
}

function trimSince(arr, sim, key) {
    const cut = sim - WINDOW;
    let i = 0;
    while (i < arr.length && (key ? arr[i][key] : arr[i]) < cut) i++;
    if (i) arr.splice(0, i);
}

function stepLine(dt, warming) {
    if (!lineState || !lineState.stations.length || dt <= 0) return;
    const simDt = warming ? dt : dt * TIME_SCALE;
    const gates = lineState.stations.filter(s => s.gate);
    if (!gates.length) return;
    const L = lineState;
    const bufCap = params.pull ? 1 : 2;
    L.sim += simDt;

    const machines = gates.map(st => {
        let m = L.machines.get(st.rm.n);
        if (!m) {
            m = {
                queue: [], busy: null, remain: 0, tau: 6, vaTime: 4, nvaTime: 2,
                setupRemain: 0, setupTotal: 0, lastSku: null,
                andonRemain: 0, contained: 0, u: 0, mode: 'starve',
            };
            L.machines.set(st.rm.n, m);
        }
        m.down = !!st.down;
        m.st = st;
        return m;
    });

    /* Advance parts physically traveling along the moving conveyor rails. */
    const anyFault = machines.some(m => m.down || m.andonRemain > 0);
    if (!anyFault) L.beltPos += simDt * 34;

    if (L.inTransit.length) {
        const stillMoving = [];
        for (let k = 0; k < L.inTransit.length; k++) {
            const tr = L.inTransit[k];
            if (!anyFault) tr.elapsed += simDt;
            if (tr.elapsed >= tr.dur) {
                const dest = machines[tr.toI];
                if (dest) dest.queue.push(tr.part);
            } else {
                stillMoving.push(tr);
            }
        }
        L.inTransit = stillMoving;
    }
    if (L.exiting.length) {
        const stillOut = [];
        for (let k = 0; k < L.exiting.length; k++) {
            const ex = L.exiting[k];
            if (!anyFault) ex.elapsed += simDt;
            if (ex.elapsed < ex.dur) stillOut.push(ex);
        }
        L.exiting = stillOut;
    }

    const incomingTo = new Array(machines.length).fill(0);
    for (let k = 0; k < L.inTransit.length; k++) {
        const idx = L.inTransit[k].toI;
        if (idx >= 0 && idx < incomingTo.length) incomingTo[idx]++;
    }

    /* Reset DCS Space Check interference flags for this simulation step */
    L.activeDcsZones = [];
    for (let i = 0; i < machines.length; i++) machines[i].dcsHold = false;
    for (let i = 0; i < machines.length - 1; i++) {
        const a = machines[i], b = machines[i + 1];
        const famA = fanucFamilyFor(gates[i].rm.program);
        const famB = fanucFamilyFor(gates[i + 1].rm.program);
        if (famA.reachMm + famB.reachMm <= 3400) continue;
        const aInZone = a.mode === 'run' && a.u >= 0.72 && a.u <= 0.91;
        const bInZone = b.mode === 'run' && b.u >= 0.04 && b.u <= 0.24;
        if (aInZone && bInZone) {
            b.dcsHold = true;
            L.activeDcsZones.push({ idx: i, zone: 'DCS-Z' + pad(i + 1, 2), up: gates[i].rm.program, dn: gates[i + 1].rm.program });
            if (!warming) L.dcsHolds = (L.dcsHolds || 0) + 1;
        }
    }
    if (dcsTestRoom != null) {
        const idx = gates.findIndex(g => g.rm.n === dcsTestRoom);
        if (idx >= 0 && machines[idx]) {
            machines[idx].dcsHold = true;
            const zIdx = Math.max(0, idx - 1);
            if (!L.activeDcsZones.some(z => z.idx === zIdx)) {
                L.activeDcsZones.push({ idx: zIdx, zone: 'DCS-Z' + pad(zIdx + 1, 2), up: gates[zIdx].rm.program, dn: gates[idx].rm.program });
            }
        }
    }

    for (let i = machines.length - 1; i >= 0; i--) {
        const m = machines[i];
        if (m.down) {
            m.mode = 'down';
            continue;
        }
        if (m.andonRemain > 0) {
            m.andonRemain -= simDt;
            m.mode = 'andon';
            if (m.andonRemain > 0) continue;
            m.andonRemain = 0;
        }
        if (m.busy && m.setupRemain > 0) {
            m.setupRemain -= simDt;
            m.u = 1 - Math.max(0, m.setupRemain) / Math.max(0.1, m.setupTotal);
            m.mode = 'setup';
            if (m.setupRemain <= 0) {
                m.setupRemain = 0;
                m.lastSku = m.busy.sku;
                m.remain = m.tau;
                m.u = 0;
                m.mode = 'run';
            }
            continue;
        }
        if (m.busy && m.remain > 0) {
            /* DCS Space Check handshake: downstream cell pauses smoothly while upstream arm clears shared envelope */
            if (!m.dcsHold) {
                m.remain -= simDt;
                m.u = Math.max(0, Math.min(1, 1 - m.remain / Math.max(0.1, m.tau)));
            }
            m.mode = 'run';
        }
        if (m.busy && m.remain <= 0) {
            const next = machines[i + 1];
            const part = m.busy;
            if (!part.scoredAt || part.scoredAt < i + 1) {
                part.vaAcc += m.vaTime;
                part.scoredAt = i + 1;
            }
            if (scrapAt(part, m.st, m.contained > 0)) {
                L.scrap++;
                L.outcomes.push({ t: L.sim, good: 0 });
                L.sojourns.push({ t: L.sim, ct: L.sim - part.born, va: part.vaAcc });
                L.marks.push({ i, until: L.sim + 2.4 });
                m.busy = null;
                if (params.jidoka) {
                    m.andonRemain = 12;
                    m.contained = 6;
                    m.mode = 'andon';
                    L.andonCount++;
                    if (!warming && m.st && m.st.rel) {
                        const code = m.st.faultCode || m.st.rel.prof.codes[0];
                        liveAndonLog.unshift({
                            time: 'D' + pad(params.day, 3) + ' LIVE',
                            stn: m.st.rel.stnId + ' ' + m.st.rm.program,
                            roomN: m.st.rm.n,
                            code,
                            event: (ALARM_BY_CODE[code] ? ALARM_BY_CODE[code].meaning : 'Jidoka quality stop'),
                            dur: '12s',
                            status: 'ACTIVE',
                        });
                        if (liveAndonLog.length > 8) liveAndonLog.pop();
                        if (activeWbTab === 'rca') renderAndonTable();
                    }
                    continue;
                }
            } else if (!next) {
                L.good++;
                L.outcomes.push({ t: L.sim, good: 1 });
                L.exitsAt.push(L.sim);
                L.sojourns.push({ t: L.sim, ct: L.sim - part.born, va: part.vaAcc });
                L.exiting.push({ part, fromI: i, elapsed: 0, dur: 1.1 });
                m.busy = null;
            } else if (next.queue.length + incomingTo[i + 1] < bufCap) {
                L.inTransit.push({ part, fromI: i, toI: i + 1, elapsed: 0, dur: TRANSIT_TIME });
                incomingTo[i + 1]++;
                m.busy = null;
            } else {
                m.remain = 0;
                m.u = 1;
                m.mode = 'block';
            }
        }
        if (!m.busy && m.queue.length) {
            const part = m.queue.shift();
            const brk = cycleBreakdown(m.st, part.sku, m.lastSku);
            m.busy = part;
            m.tau = brk.va + brk.nva;
            m.vaTime = brk.va;
            m.nvaTime = brk.nva;
            if (m.contained > 0) m.contained--;
            if (brk.setup > 0.05) {
                m.setupTotal = brk.setup;
                m.setupRemain = brk.setup;
                m.remain = m.tau;
                m.u = 0;
                m.mode = 'setup';
            } else {
                m.lastSku = part.sku;
                m.setupTotal = 0;
                m.setupRemain = 0;
                m.remain = m.tau;
                m.u = 0;
                m.mode = 'run';
            }
        } else if (!m.busy) {
            m.u = 0;
            m.mode = 'starve';
        }
    }

    /* Record the start and duration of each machine stop and andon event */
    if (!L.flowEvents) L.flowEvents = [];
    for (let i = 0; i < machines.length; i++) {
        const m = machines[i];
        const kind = m.mode === 'down' ? 'STOP' : (m.mode === 'andon' ? 'ANDON' : null);
        if (kind) {
            const ev = m.flowEvent;
            if (ev && ev.kind === kind && ev.active) {
                ev.end = L.sim;
            } else {
                if (ev) ev.active = false;
                const st = gates[i];
                m.flowEvent = {
                    kind, start: L.sim, end: L.sim, active: true,
                    id: st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2)),
                };
                L.flowEvents.push(m.flowEvent);
            }
        } else if (m.flowEvent) {
            m.flowEvent.active = false;
            m.flowEvent.end = L.sim;
            m.flowEvent = null;
        }
    }
    if (L.flowEvents.length) {
        const cut = L.sim - 160;
        if (L.flowEvents[0].end < cut || L.flowEvents.length > 120) {
            L.flowEvents = L.flowEvents.filter(ev => ev.active || ev.end >= cut).slice(-120);
        }
    }

    let wipNow = L.inTransit.length;
    machines.forEach(m => { wipNow += m.queue.length + (m.busy ? 1 : 0); });

    const takt = taktSeconds();
    L.takt = takt;
    const head = machines[0];
    let guard = 0;
    while (L.sim >= L.nextRelease && guard++ < 8) {
        L.nextRelease += takt;
        const capOk = !params.pull || wipNow < params.kanban;
        if (capOk && head && !head.down && head.andonRemain <= 0 && head.queue.length + incomingTo[0] < bufCap) {
            const sku = SKUS[Math.floor(L.seq / Math.max(1, params.batch)) % SKUS.length];
            head.queue.push({ id: ++L.seq, sku, born: L.sim, vaAcc: 0, scoredAt: 0 });
            wipNow++;
        } else {
            L.missed++;
            L.missedAt.push(L.sim);
        }
    }
    L.marks = L.marks.filter(mark => mark.until > L.sim);
    trimSince(L.exitsAt, L.sim);
    trimSince(L.missedAt, L.sim);
    trimSince(L.outcomes, L.sim, 't');
    trimSince(L.sojourns, L.sim, 't');

    const stopped = machines.some(m => m.down || m.mode === 'andon');
    L.upWindow.push({ dt: simDt, up: stopped ? 0 : simDt });
    trimSpan(L.upWindow);

    const bn = machines
        .filter(m => !m.down && m.mode !== 'andon')
        .sort((a, b) => expectedCycle(b.st).total - expectedCycle(a.st).total)[0];
    const bnActive = bn && (bn.mode === 'run' || bn.mode === 'block' || bn.mode === 'setup');
    const speed = bn && bn.st ? (1 / (bn.st.degraded ? 1.28 : 1)) : 1;
    L.bnWindow.push({ dt: simDt, busy: bnActive ? simDt : 0, speed });
    trimSpan(L.bnWindow);

    L.traceAcc += simDt;
    if (L.traceAcc >= 2) {
        L.traceAcc -= 2;
        const rateNow = (L.exitsAt.length / WINDOW) * 60;
        L.rateTrace.push({ rate: rateNow, wip: wipNow, t: L.sim, takt, oee: lineMetrics().oee });
        if (L.rateTrace.length > 64) L.rateTrace.shift();
    }
}

function lineMetrics() {
    const L = lineState;
    const gates = L ? L.stations.filter(s => s.gate) : [];
    const machines = gates.map(st => L.machines.get(st.rm.n)).filter(Boolean);
    let wip = L ? L.inTransit.length : 0;
    machines.forEach(m => { wip += m.queue.length + (m.busy ? 1 : 0); });
    const perMin = L ? (L.exitsAt.length / WINDOW) * 60 : 0;
    const stay = L ? L.sojourns : [];
    const thAll = stay.length / WINDOW;
    const ct = stay.length ? stay.reduce((a, s) => a + s.ct, 0) / stay.length : 0;
    const vaMean = stay.length ? stay.reduce((a, s) => a + s.va, 0) / stay.length : 0;
    const vaRatio = ct > 0.1 ? Math.min(1, vaMean / ct) : 0;
    const little = thAll * ct;
    const takt = L && L.takt ? L.takt : taktSeconds();

    let T0 = 0;
    gates.forEach(st => { T0 += expectedCycle(st).total; });

    const down = machines.find(m => m.down);
    const andon = machines.find(m => m.mode === 'andon');
    const slow = machines
        .filter(m => !m.down && m.mode !== 'andon')
        .sort((a, b) => expectedCycle(b.st).total - expectedCycle(a.st).total)[0];
    const constraint = down || andon || slow;
    const tauBn = constraint ? expectedCycle(constraint.st).total : 0;
    const w0 = tauBn > 0 ? T0 / tauBn : 0;

    const upSum = L ? L.upWindow.reduce((a, s) => a + s.up, 0) : 0;
    const upSpan = L ? L.upWindow.reduce((a, s) => a + s.dt, 0) : 0;
    /* Blend live rolling uptime with shift-to-date planned baseline (6m prior stop / 120m shift) */
    const A = upSpan > 0.2 ? (upSum + 228) / (upSpan + 240) : 0.95;

    let busy = 0, span = 0, speedAcc = 0, speedDt = 0;
    if (L) {
        L.bnWindow.forEach(s => {
            span += s.dt;
            busy += s.busy;
            if (s.busy) {
                speedAcc += s.speed * s.busy;
                speedDt += s.busy;
            }
        });
    }
    const speed = speedDt > 0 ? speedAcc / speedDt : 1;
    const P = span > 0.2 ? Math.max(0, Math.min(1, (busy / span) * speed)) : 1;

    const out = L ? L.outcomes : [];
    const goodWin = out.reduce((a, o) => a + o.good, 0);
    const totalQ = (L ? (L.good + L.scrap) : 0) + out.length;
    const goodQ = (L ? L.good : 0) + goodWin;
    const Q = totalQ > 0 ? goodQ / totalQ : 0.97;
    const oee = Math.max(0, Math.min(1, A * P * Q));
    const missed = L ? L.missedAt.length : 0;

    return {
        perMin,
        capMin: tauBn > 0 ? 60 / tauBn : 0,
        takt,
        tauBn,
        wip,
        little,
        ct,
        w0,
        vaRatio,
        oee,
        A, P, Q,
        n: gates.length,
        block: constraint && constraint.st ? constraint.st.rm.program : 'CLEAR',
        down: !!down,
        andon: !!andon,
        missed,
        overTakt: tauBn > takt + 0.05,
        constraint,
    };
}

function fmtRate(x) {
    if (!isFinite(x) || x < 0) return '0.0';
    if (x >= 100) return String(Math.round(x));
    return x.toFixed(1);
}

