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
        '<tr class="is-click" data-room="' + r.roomN + '" data-audit-id="' + escHtml(r.id) + '">'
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
        focusedRcaRoom = null;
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
            focusedRcaRoom = null;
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
        focusedRcaRoom = null;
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

/* Bridge for MODULE 11 (Three.js 3D Hartwell Line 04 ES Module) */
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
