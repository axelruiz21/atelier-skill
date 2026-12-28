function phoneBoardActive() {
    const container = document.getElementById('canvas-container');
    return window.innerWidth <= 680 && container && !container.classList.contains('is-3d');
}

let phoneLinePlaced = false;

const PHONE_TYPE = 11;
let phoneLineOnly = false;
let phoneFontScale = 0;
const canvasFontDesc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
let phoneStackContext = null;

let cellStrokeScale = 0;
let cellBodyStroke = false;
const cellStrokeContexts = new WeakSet();

/* Preserve drawing line weights independently of the phone's display scale. */
function installCellStrokeCompensation(g) {
    if (cellStrokeContexts.has(g)) return;
    cellStrokeContexts.add(g);
    const proto = CanvasRenderingContext2D.prototype;
    const stroke = proto.stroke, strokeRect = proto.strokeRect;
    g.stroke = function(path) {
        if (!cellStrokeScale || cellBodyStroke) {
            if (path !== undefined) return stroke.call(this, path);
            return stroke.call(this);
        }
        const width = this.lineWidth;
        this.lineWidth = width / cellStrokeScale;
        if (path !== undefined) stroke.call(this, path); else stroke.call(this);
        this.lineWidth = width;
    };
    g.strokeRect = function(x, y, w, h) {
        if (!cellStrokeScale || cellBodyStroke) return strokeRect.call(this, x, y, w, h);
        const width = this.lineWidth;
        this.lineWidth = width / cellStrokeScale;
        strokeRect.call(this, x, y, w, h);
        this.lineWidth = width;
    };
}

/* Wide strokes that describe the body of a link or cable retain their geometry. */
function strokeCellBody(bodyWidth, outlineWidth) {
    const previous = cellBodyStroke;
    cellBodyStroke = true;
    if (outlineWidth != null) {
        ctx.lineWidth = bodyWidth + outlineWidth / (cellStrokeScale || 1);
    } else {
        ctx.lineWidth = bodyWidth;
    }
    ctx.stroke();
    cellBodyStroke = previous;
}

function getPhoneStackContext(stack) {
    const g = stack.getContext('2d', { alpha: false });
    if (phoneStackContext !== g) {
        Object.defineProperty(g, 'font', {
            configurable: true,
            get() { return canvasFontDesc.get.call(this); },
            set(v) {
                if (phoneFontScale > 0) {
                    v = String(v).replace(/[\d.]+px/, (PHONE_TYPE / phoneFontScale).toFixed(3) + 'px');
                }
                canvasFontDesc.set.call(this, v);
            },
        });
        installCellStrokeCompensation(g);
        phoneStackContext = g;
    }
    return g;
}

function phoneHeading(text, x, y) {
    ctx.fillStyle = PAL.ink;
    ctx.font = '700 ' + PHONE_TYPE + 'px ' + SANS;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.letterSpacing = '1px';
    ctx.fillText(text, x, y);
    ctx.letterSpacing = '0px';
}

function drawPhoneYamazumi(gates, mtr, x0, y0, w, h) {
    const x1 = x0 + w;
    const n = gates.length || 1;
    phoneHeading('YAMAZUMI', x0, y0 + 14);

    /* Legend on its own row, at the same size as the drawing annotations */
    const legend = [
        [PAL.slate, 'VA', false],
        [PAL.floor, 'NVA', true],
        [PAL.fanucHi, 'SMED', false],
    ];
    let lx = x0;
    const ly = y0 + 36;
    ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.textAlign = 'left';
    legend.forEach(([col, name, hatch]) => {
        ctx.fillStyle = col;
        ctx.fillRect(lx, ly - 9, 11, 10);
        if (hatch) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(lx, ly - 9, 11, 10);
            ctx.clip();
            ctx.strokeStyle = PAL.steelMid;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let d = -10; d < 16; d += 4) {
                ctx.moveTo(lx + d, ly + 1);
                ctx.lineTo(lx + d + 10, ly - 9);
            }
            ctx.stroke();
            ctx.restore();
        }
        ctx.strokeStyle = PAL.slate;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx + 0.5, ly - 8.5, 10, 9);
        ctx.fillStyle = PAL.mute;
        ctx.fillText(name, lx + 16, ly);
        lx += 16 + ctx.measureText(name).width + 16;
    });
    ctx.textAlign = 'right';
    ctx.fillStyle = PAL.mute;
    ctx.fillText('VA ' + Math.round(mtr.vaRatio * 100) + '%', x1, ly);

    const cycles = gates.map(st => expectedCycle(st));
    const maxRaw = Math.max(mtr.takt * 1.25, ...cycles.map(c => c.total), 1) * 1.08;
    const tickStep = niceStep(maxRaw, 4);
    const maxCol = Math.ceil(maxRaw / tickStep) * tickStep;

    const left = x0 + 32;
    const top = y0 + 62;
    const plotH = 150;
    const base = top + plotH;
    const step = (x1 - left) / n;
    const bw = Math.max(6, Math.min(30, step * 0.62));
    const Y = v => base - v / maxCol * plotH;

    ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.fillStyle = PAL.mute;
    ctx.textAlign = 'left';
    ctx.fillText('s', left, top - 8);

    for (let s = 0; s <= maxCol + 0.001; s += tickStep) {
        const ty = Y(s);
        ctx.strokeStyle = PAL.floorLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(left, ty);
        ctx.lineTo(x1, ty);
        ctx.stroke();
        ctx.strokeStyle = PAL.slate;
        ctx.beginPath();
        ctx.moveTo(left - 4, ty);
        ctx.lineTo(left, ty);
        ctx.stroke();
        ctx.fillStyle = PAL.mute;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(Math.round(s * 10) / 10), left - 8, ty);
        ctx.textBaseline = 'alphabetic';
    }

    gates.forEach((st, i) => {
        const brk = cycles[i];
        const m = lineState.machines.get(st.rm.n);
        const isAlert = m && (m.mode === 'down' || m.mode === 'andon');
        const cx = left + (i + 0.5) * step;
        const bx = cx - bw / 2;
        const hVa = brk.va / maxCol * plotH;
        const hNva = brk.nva / maxCol * plotH;
        const hSmed = brk.smed / maxCol * plotH;

        ctx.fillStyle = isAlert ? PAL.fault : PAL.slate;
        ctx.fillRect(bx, base - hVa, bw, hVa);

        const nvaTop = base - hVa - hNva;
        ctx.fillStyle = PAL.floor;
        ctx.fillRect(bx, nvaTop, bw, hNva);
        ctx.save();
        ctx.beginPath();
        ctx.rect(bx, nvaTop, bw, hNva);
        ctx.clip();
        ctx.strokeStyle = isAlert ? PAL.fault : PAL.steelMid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let d = -hNva; d < bw + hNva; d += 5) {
            ctx.moveTo(bx + d, nvaTop + hNva);
            ctx.lineTo(bx + d + hNva, nvaTop);
        }
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = isAlert ? PAL.fault : PAL.slate;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, nvaTop, bw, hNva);

        if (hSmed > 0.5) {
            ctx.fillStyle = isAlert ? PAL.faultSoft : PAL.fanucHi;
            ctx.fillRect(bx, nvaTop - hSmed, bw, hSmed);
            ctx.strokeStyle = (brk.total > mtr.takt + 0.05 || isAlert) ? PAL.fault : PAL.fanucSh;
            ctx.strokeRect(bx, nvaTop - hSmed, bw, hSmed);
        }

        /* Vertical station names: each occupies one column of the chart */
        ctx.strokeStyle = PAL.slate;
        ctx.beginPath();
        ctx.moveTo(cx, base);
        ctx.lineTo(cx, base + 4);
        ctx.stroke();
        ctx.save();
        ctx.translate(cx, base + 9);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = isAlert ? PAL.fault : PAL.ink;
        ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const id = st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2));
        ctx.fillText(id + ' ' + st.rm.program, 0, 0);
        ctx.restore();
    });

    const taktY = Y(mtr.takt);
    ctx.strokeStyle = mtr.overTakt ? PAL.fault : PAL.fanucSh;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(left, taktY);
    ctx.lineTo(x1, taktY);
    ctx.stroke();
    ctx.setLineDash([]);

    let prevLabel = null;
    gates.forEach((st, i) => {
        const m = lineState.machines.get(st.rm.n);
        const alert = (m && (m.mode === 'down' || m.mode === 'andon')) || cycles[i].total > mtr.takt + 0.05;
        const cx = left + (i + 0.5) * step;
        const barTop = Y(cycles[i].total);
        ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
        const label = cycles[i].total.toFixed(1) + (step < 36 ? '' : 's');
        const lw = ctx.measureText(label).width;
        let lift = 0;
        if (prevLabel && lw <= step - 3 && cx - prevLabel.cx < (lw + prevLabel.w) / 2 + 5
            && Math.abs(barTop - prevLabel.y) < PHONE_TYPE + 3) {
            lift = Math.max(0, barTop - (prevLabel.y - PHONE_TYPE - 4));
        }
        drawCycleLabel(cx, barTop, base, cycles[i].total, step, true, alert, lift);
        prevLabel = { cx, y: barTop - lift, w: lw };
    });

    ctx.fillStyle = mtr.overTakt ? PAL.fault : PAL.ink;
    ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillText('TAKT ' + mtr.takt.toFixed(1) + ' s', x1, top - 8);

    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(left + 0.5, top);
    ctx.lineTo(left + 0.5, base + 0.5);
    ctx.lineTo(x1, base + 0.5);
    ctx.stroke();

    const bnSt = mtr.constraint && mtr.constraint.st;
    const bnName = bnSt && bnSt.rel ? (bnSt.rel.stnId + ' ' + bnSt.rm.program) : (mtr.block || 'CLEAR');
    const over = (mtr.tauBn || 0) - mtr.takt;
    ctx.fillStyle = over > 0.05 || mtr.overTakt ? PAL.fault : PAL.ink;
    ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText(bnName + '  ' + (over > 0.05 ? (over.toFixed(1) + ' s OVER TAKT') : 'WITHIN TAKT'), x0, y0 + h - 4, w);
}

function phoneConwipHeight(w) {
    const perRow = Math.max(1, Math.floor((w - 12) / 42));
    const rows = Math.max(1, Math.ceil(params.kanban / perRow));
    return 26 + rows * 40 + 24;
}

function drawPhoneConwip(mtr, x, y, w) {
    const total = Math.max(0, params.kanban);
    const free = Math.max(0, total - mtr.wip);
    const cards = conwipCards();
    phoneHeading('CONWIP', x, y + 14);

    ctx.textAlign = 'right';
    ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.fillStyle = free === 0 ? PAL.derate : PAL.ink;
    ctx.fillText(free + ' FREE', x + w, y + 14);

    const perRow = Math.max(1, Math.floor((w - 12) / 42));
    const rows = Math.max(1, Math.ceil(total / perRow));
    const top = y + 23;
    const railH = rows * 40 + 2;
    ctx.fillStyle = PAL.floor;
    ctx.fillRect(x, top, w, railH);
    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, top + 0.5, w - 1, railH - 1);

    const pitch = (w - 12) / perRow;
    const cardW = pitch - 4;
    for (let k = 0; k < total; k++) {
        const row = Math.floor(k / perRow);
        const col = k % perRow;
        const cx = x + 6 + col * pitch + 2;
        const cy = top + 4 + row * 40;
        const h = cards[k];
        const filled = !!h;
        ctx.fillStyle = filled ? PAL.slate : PAL.paper;
        ctx.fillRect(cx, cy, cardW, 34);
        ctx.fillStyle = filled ? PAL.fanucHi : PAL.floorDeep;
        ctx.fillRect(cx + 1, cy + 1, cardW - 2, 15);
        ctx.strokeStyle = filled ? PAL.ink : PAL.slate;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, cy + 0.5, cardW - 1, 33);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = PAL.ink;
        ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
        ctx.fillText(pad(k + 1, 2), cx + cardW / 2, cy + 9);
        ctx.fillStyle = filled ? PAL.paper : PAL.mute;
        ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
        ctx.fillText(filled ? h.at : 'FREE', cx + cardW / 2, cy + 25, cardW - 2);
        ctx.textBaseline = 'alphabetic';
    }

    const ly = top + railH + 17;
    ctx.fillStyle = PAL.slate;
    ctx.fillRect(x, ly - 9, 10, 10);
    ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillStyle = PAL.mute;
    const inUse = mtr.wip + ' IN USE';
    ctx.fillText(inUse, x + 15, ly);
    const ex = x + 15 + ctx.measureText(inUse).width + 16;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(ex, ly - 9, 10, 10);
    ctx.strokeStyle = PAL.slate;
    ctx.strokeRect(ex + 0.5, ly - 8.5, 9, 9);
    ctx.fillStyle = PAL.mute;
    ctx.fillText('EMPTY', ex + 15, ly);
    ctx.textAlign = 'right';
    ctx.fillText(mtr.wip + ' / ' + total + ' CARDS', x + w, ly);
}

let phoneIndexKey = '';

function updatePhoneStationIndex(focusSt) {
    const nav = document.getElementById('phoneStationIndex');
    if (!nav || !lineState) return;
    const gates = lineState.stations.filter(s => s.gate);
    const key = gates.map((st, i) => st.rm.n + ':' + (st.rel ? st.rel.stnId : i) + ':' + st.rm.program).join('|');
    if (key !== phoneIndexKey) {
        phoneIndexKey = key;
        nav.textContent = '';
        gates.forEach((st, i) => {
            const id = st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2));
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.room = String(st.rm.n);
            b.setAttribute('aria-label', 'Show ' + id + ' ' + st.rm.program + ' on the process line');
            const num = document.createElement('b');
            num.textContent = id;
            const name = document.createElement('span');
            name.textContent = st.rm.program;
            b.appendChild(num);
            b.appendChild(name);
            b.addEventListener('click', () => {
                const roomN = Number(b.dataset.room);
                const hit = stationHits.find(h => h.roomN === roomN);
                const scroller = document.getElementById('lineScroll');
                const line = document.getElementById('sheetLine');
                if (!hit || !scroller || !line) return;
                inspectCell = roomN;
                renderWorkbench();
                if (view) drawSheet(view.geom, view.duty, motion.t, lineMetrics());
                const current = stationHits.find(h => h.roomN === roomN) || hit;
                const mid = ((current.x0 + current.x1) / 2) / W * line.clientWidth;
                const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
                scroller.scrollLeft = Math.max(0, Math.min(max, mid - scroller.clientWidth / 2));
                phoneLinePlaced = true;
            });
            nav.appendChild(b);
        });
    }
    const buttons = nav.children;
    for (let i = 0; i < gates.length && i < buttons.length; i++) {
        const st = gates[i];
        const b = buttons[i];
        const m = lineState.machines.get(st.rm.n);
        const mode = m ? m.mode : 'starve';
        const pressed = String(!!focusSt && focusSt.rm.n === st.rm.n);
        if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed);
        b.classList.toggle('is-idle', mode === 'starve');
        b.classList.toggle('is-alert', mode === 'down' || mode === 'andon');
    }
}

let focusedRcaRoom = null;
let linkedCellRcaCode = null;
let linkedCellPm = null;

function cellMaintenanceInfo(st) {
    if (!st) return null;
    const m = lineState && lineState.machines.get(st.rm.n);
    const r = st.rel;
    const station = (r ? r.stnId + ' ' : '') + st.rm.program;
    const orders = (view && view.duty && view.duty.orders ? view.duty.orders : [])
        .filter(o => o.room.n === st.rm.n && !completedWOs.has(o.key))
        .sort((a, b) => a.days - b.days);
    const corrective = orders.filter(o => o.kind === 'COR' && (o.state === 'OPEN' || o.state === 'CREW'));
    const orderLabel = o => {
        const id = o.wo == null ? 'PM' : 'WO' + o.wo;
        const days = Math.max(0, Math.floor(o.days));
        return id + ' · ' + o.svc.name + ' · ' + (days < 1 ? 'due today' : 'in ' + days + ' d')
            + (o.state === 'CREW' ? ' · crew assigned' : '');
    };
    const pms = (reliabilityModel ? reliabilityModel.pmTasks : [])
        .filter(t => t.roomN === st.rm.n && !completedPMs.has(st.rm.n + ':' + t.task))
        .sort((a, b) => b.pct - a.pct);

    const orderTarget = o => ({ tab: 'maint', kind: 'order', key: String(o.key) });
    let next = null;
    if (corrective.length) {
        const o = corrective[0];
        next = {
            title: (o.wo == null ? 'PM' : 'WO' + o.wo) + ' · ' + o.svc.name + ' service',
            detail: (Math.floor(Math.max(0, o.days)) < 1 ? 'Due today' : 'Due in ' + Math.floor(o.days) + ' d')
                + (o.state === 'CREW' ? ' · Crew assigned' : ' · Open work order'),
            target: orderTarget(o),
            link: 'Open ' + (o.wo == null ? 'PM' : 'WO' + o.wo),
        };
    } else if (pms.length) {
        const t = pms[0];
        next = {
            title: t.task,
            detail: t.overdue ? 'Overdue preventive maintenance'
                : 'Remaining ' + t.dueStr + ' · Interval ' + t.interval,
            target: { tab: 'maint', kind: 'pm', key: t.task },
            link: 'Open PM',
        };
    } else if (orders.length) {
        const o = orders[0];
        next = {
            title: 'PM · ' + o.svc.name + ' service',
            detail: (Math.floor(Math.max(0, o.days)) < 1 ? 'Due today' : 'Due in ' + Math.floor(o.days) + ' d')
                + ' · Scheduled preventive maintenance',
            target: orderTarget(o),
            link: 'Open PM',
        };
    } else if (r) {
        /* Every station retains its service counters in the Fanuc cell record. */
        const services = [
            { task: 'FANUC RV-C Grease', pct: r.greasePct, remaining: Math.max(0, r.greaseLimit - r.greaseHrs) + ' h', interval: '4,000 h' },
            { task: 'Pulsecoder 4×D Batt', pct: r.battPct, remaining: Math.max(0, +(r.battLimit - r.battMo).toFixed(1)) + ' mo', interval: '12 mo' },
            { task: 'Dress-Pack Umbilical', pct: r.dressPct, remaining: Math.max(0, +(r.dressLimit - r.dressM).toFixed(2)) + 'M', interval: '2.0M cyc' },
        ].filter(t => !completedPMs.has(st.rm.n + ':' + t.task)).sort((a, b) => b.pct - a.pct);
        if (services.length) {
            const t = services[0];
            next = {
                title: t.task,
                detail: 'Remaining ' + t.remaining + ' · Interval ' + t.interval,
                target: { tab: 'fanuc', kind: 'service', key: t.task },
                link: 'Open service',
            };
        }
    }

    const info = { roomN: st.rm.n, station, state: 'normal', status: 'NORMAL', title: '', detail: '', target: null, link: '' };
    const mode = m ? m.mode : '';
    let code = st.faultCode || '';
    const cbm = r && r.cbmTrigger;
    if (st.down || (!r && mode === 'down')) {
        info.state = 'fault';
        info.status = 'FAULT';
    } else if (mode === 'andon') {
        info.state = 'andon';
        info.status = 'ANDON';
    } else if (st.degraded) {
        info.state = 'derate';
        info.status = 'DERATE';
    }

    if (info.state !== 'normal') {
        const andon = info.state === 'andon'
            ? liveAndonLog.find(a => a.roomN === st.rm.n && a.dur === '12s')
            : null;
        if (andon) code = andon.code;
        const alarm = ALARM_BY_CODE[code];
        const due = corrective.find(o => o.days >= 0 && o.days < 1);
        info.title = [code, alarm ? alarm.meaning : (andon ? andon.event : '')].filter(Boolean).join(' · ');
        const details = [];
        if (info.state === 'andon') {
            details.push('Jidoka quality stop');
            if (andon) details.push(andon.time);
        } else if (cbm && cbm.code === code && (!alarm || cbm.metric !== alarm.meaning)) {
            details.push(cbm.metric);
        } else if (info.state === 'fault' && due) {
            details.push(due.svc.name + (due.state === 'CREW' ? ' repair · crew in cell' : ' service failure'));
        }
        if (info.state === 'derate') details.push('78% override');
        if (due) details.push(orderLabel(due));
        else if (corrective[0]) details.push('Upcoming: ' + orderLabel(corrective[0]));
        info.detail = details.join(' · ');
        info.code = code;
        info.target = { tab: 'rca', kind: 'rca', key: code };
        info.link = 'Open RCA';
        if (info.state === 'derate' && due) {
            info.target = orderTarget(due);
            info.link = 'Open ' + (due.wo == null ? 'PM' : 'WO' + due.wo);
        }
        return info;
    }

    if (next) {
        Object.assign(info, next);
        info.detail = 'Next maintenance · ' + next.detail;
    }
    else {
        info.title = 'No pending maintenance';
        info.detail = 'All recorded tasks for this station are complete.';
        const audit = auditLog.find(a => a.roomN === st.rm.n);
        info.target = audit
            ? { tab: 'maint', kind: 'audit', key: audit.id }
            : { tab: 'fanuc', kind: 'service', key: '' };
        info.link = audit ? 'Open audit' : 'Open service';
    }
    info.status = 'NORMAL';
    return info;
}

function syncCellMaintenance(st, phoneBox) {
    const panel = document.getElementById(phoneBox ? 'cellMaintPhone' : 'cellMaintDesktop');
    if (!panel) return;
    const info = cellMaintenanceInfo(st);
    if (!info) {
        if (!panel.hidden) panel.hidden = true;
        return;
    }
    if (panel.hidden) panel.hidden = false;
    if (phoneBox) {
        const pos = [
            (phoneBox.x / phoneBox.cssW * 100).toFixed(4) + '%',
            (phoneBox.y / phoneBox.cssH * 100).toFixed(4) + '%',
            (phoneBox.w / phoneBox.cssW * 100).toFixed(4) + '%',
            (phoneBox.h / phoneBox.cssH * 100).toFixed(4) + '%',
        ].join('|');
        if (panel.dataset.pos !== pos) {
            const [left, top, width, height] = pos.split('|');
            Object.assign(panel.style, { left, top, width, height });
            panel.dataset.pos = pos;
        }
    }
    const signature = JSON.stringify(info);
    if (panel._cellSignature === signature) return;
    panel._cellSignature = signature;
    panel.dataset.state = info.state;
    panel.dataset.room = String(info.roomN);
    panel.querySelector('.cell-maint-status').textContent = info.status + ' · ' + info.station;
    const title = panel.querySelector('.cell-maint-title');
    const detail = panel.querySelector('.cell-maint-detail');
    title.textContent = info.title;
    detail.textContent = info.detail.replace(/(\d) (h|mo|d|M)\b/g, '$1\u00a0$2');
    detail.hidden = !info.detail;
    const link = panel.querySelector('.cell-maint-link');
    link.textContent = info.link + ' →';
    link.setAttribute('href', '#wb-' + info.target.tab);
    link.setAttribute('aria-label', info.link + ' for ' + info.station + ': ' + info.title);
}

function openCellMaintenance(panel) {
    if (!lineState || !view) return;
    const roomN = Number(panel.dataset.room);
    const st = lineState.stations.find(s => s.rm.n === roomN);
    const info = cellMaintenanceInfo(st);
    if (!info) return;
    inspectCell = roomN;
    const target = info.target;
    linkedCellPm = target.kind === 'pm' ? { roomN, task: target.key } : null;
    if (target.kind === 'rca') {
        focusedRcaRoom = roomN;
        linkedCellRcaCode = target.key;
        focusedAlarmCode = ALARM_BY_CODE[target.key] ? target.key : null;
    }
    if (target.kind === 'order') focusKey = target.key;
    activeWbTab = target.tab;
    renderWorkbench();
    switchWbTab(target.tab);

    let record = null;
    if (target.kind === 'rca') record = document.getElementById('alarmDrillBox');
    else if (target.kind === 'order') {
        record = Array.from(document.querySelectorAll('#register li[data-key]'))
            .find(row => row.dataset.key === target.key);
    } else if (target.kind === 'pm') {
        record = Array.from(document.querySelectorAll('#pmBody tr[data-pm-key]'))
            .find(row => row.dataset.pmKey === roomN + ':' + target.key);
    } else if (target.kind === 'audit') {
        record = Array.from(document.querySelectorAll('#auditBody tr[data-audit-id]'))
            .find(row => row.dataset.auditId === target.key);
    } else if (target.kind === 'service') {
        record = document.getElementById('fanucHero');
    }
    if (!record) record = document.getElementById('wb-' + target.tab);
    document.querySelectorAll('.cell-record-target').forEach(node => node.classList.remove('cell-record-target'));
    if (record) {
        record.classList.add('cell-record-target');
        const register = document.getElementById('register');
        if (register && register.contains(record)) {
            register.scrollTop += record.getBoundingClientRect().top - register.getBoundingClientRect().top
                - Math.max(0, (register.clientHeight - record.offsetHeight) / 2);
        }
        record.setAttribute('tabindex', '-1');
        record.focus({ preventScroll: true });
        record.scrollIntoView({ behavior: 'auto', block: 'center' });
    }
    drawSheet(view.geom, view.duty, motion.t, lineMetrics());
}

['cellMaintPhone', 'cellMaintDesktop'].forEach(id => {
    const panel = document.getElementById(id);
    if (!panel) return;
    panel.querySelector('.cell-maint-link').addEventListener('click', e => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        e.stopPropagation();
        openCellMaintenance(panel);
    });
});

function presentPhoneBoard(mtr, dutyIn) {
    const host = document.getElementById('board2dPhone');
    const container = document.getElementById('canvas-container');
    const line = document.getElementById('sheetLine');
    const stack = document.getElementById('sheetStack');
    if (!host || !container || !line || !stack) return;
    const on = phoneBoardActive();
    container.classList.toggle('is-2d-phone', on);
    host.hidden = !on;
    if (!on) {
        phoneLinePlaced = false;
        return;
    }

    const lineH = 412;
    if (line.width !== W || line.height !== lineH) {
        line.width = W;
        line.height = lineH;
    }
    const lg = line.getContext('2d', { alpha: false });
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.drawImage(canvas, 0, 0, canvas.width, Math.round(lineH * canvasScale), 0, 0, W, lineH);

    if (!phoneLinePlaced && stationHits.length) {
        const focusN = inspectCell != null ? inspectCell : (mtr && mtr.constraint && mtr.constraint.st ? mtr.constraint.st.rm.n : null);
        const hit = stationHits.find(h => h.roomN === focusN) || stationHits[0];
        const scroller = document.getElementById('lineScroll');
        if (scroller && hit) {
            const mid = ((hit.x0 + hit.x1) / 2) / W * line.clientWidth;
            scroller.scrollLeft = Math.max(0, mid - scroller.clientWidth / 2);
            phoneLinePlaced = true;
        }
    }

    const m = mtr || lineMetrics();
    const duty = dutyIn || (view && view.duty) || { orders: [] };
    const cssW = Math.max(300, host.clientWidth || 388);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const gates = lineState ? lineState.stations.filter(s => s.gate) : [];
    const focusSt = activeRobotStation(gates, m);
    updatePhoneStationIndex(focusSt);
    const tel = focusSt && lineState ? robotCellTelemetry(focusSt, lineState.machines.get(focusSt.rm.n)) : null;
    const padX = 10;
    const inner = cssW - padX * 2;

    const figGap = 8;
    const figW = (inner - figGap) / 2;
    const figH = 130;
    const elevDrawH = inner * 268 / 462;
    const planDrawH = inner * 218 / 354;
    const phoneTitleH = 85;
    const elevH = elevDrawH;
    const planH = planDrawH;
    const phoneMaintH = inner < 340 ? 104 : 85;
    const yamaH = 318;
    const flowH = 226;
    const jointH = 320;
    const regRows = stationRegisterRows(gates, duty);
    const regH = 30 + 28 + regRows.reduce((sum, r) => sum + 28 + (r.open ? 24 : 0), 0);

    const sections = [];
    let cursor = 8;
    const add = (name, h) => {
        sections.push({ name, y: cursor, h });
        cursor += h + 16;
    };
    add('figures', figH * 2 + figGap);
    if (params.pull) add('conwip', phoneConwipHeight(inner));
    add('elevation', elevH);
    add('plan', planH);
    add('cell-title', phoneTitleH + 4 + phoneMaintH);
    add('yamazumi', yamaH);
    add('joints', jointH);
    add('flow', flowH);
    add('register', regH);
    const cssH = cursor;
    const bw = Math.round(cssW * dpr);
    const bh = Math.round(cssH * dpr);
    if (stack.width !== bw || stack.height !== bh) {
        stack.width = bw;
        stack.height = bh;
    }

    const sg = getPhoneStackContext(stack);
    const previous = ctx;
    ctx = sg;
    try {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.setLineDash([]);
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'miter';
        ctx.letterSpacing = '0px';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = PAL.paper;
        ctx.fillRect(0, 0, cssW, cssH);

        sections.forEach(sec => {
            const y = sec.y;
            if (sec.name === 'figures') {
                figureData(m).forEach((c, i) => {
                    drawFigureInstrument(c, padX + (i % 2) * (figW + figGap),
                        y + Math.floor(i / 2) * (figH + figGap), figW, figH, true);
                });
            } else if (sec.name === 'conwip') {
                drawPhoneConwip(m, padX, y, inner);
            } else if ((sec.name === 'elevation' || sec.name === 'plan') && focusSt) {
                const sx = sec.name === 'elevation' ? 96 : 576;
                const sw = sec.name === 'elevation' ? 462 : 354;
                const scale = inner / sw;
                const drawH = sec.name === 'elevation' ? elevDrawH : planDrawH;
                ctx.save();
                ctx.beginPath();
                ctx.rect(padX - 1, y - 1, inner + 2, drawH + 2);
                ctx.clip();
                ctx.setTransform(dpr * scale, 0, 0, dpr * scale,
                    dpr * (padX - sx * scale), dpr * (y - 600 * scale));
                phoneFontScale = scale;
                cellStrokeScale = scale;
                try {
                    drawRobotBay(focusSt, m);
                } finally {
                    cellStrokeScale = 0;
                    phoneFontScale = 0;
                    ctx.restore();
                }
                /* Close the drawing frame; both views share the title block below. */
                ctx.save();
                ctx.strokeStyle = tel && tel.down ? PAL.fault : (tel && tel.degraded ? PAL.derate : PAL.ink);
                ctx.lineWidth = 1.5;
                ctx.strokeRect(padX + .5, y + .5, inner - 1, drawH - 1);
                ctx.restore();
            } else if (sec.name === 'cell-title' && focusSt && tel) {
                const views = 'R-Z ELEV · X-Y PLAN · μ ' + tel.mu.toFixed(2);
                drawCellTitleBlock(padX, y, inner, phoneTitleH, focusSt, tel, views, true, true);
                syncCellMaintenance(focusSt, { x: padX, y: y + phoneTitleH + 4, w: inner, h: phoneMaintH, cssW, cssH });
            } else if (sec.name === 'yamazumi') {
                drawPhoneYamazumi(gates, m, padX, y, inner, sec.h);
            } else if (sec.name === 'joints') {
                if (tel) {
                    phoneHeading('J1–J6', padX, y + 14);
                    drawJointFaces(ctx, tel, padX - 3, y + 23, inner + 6, jointH - 23, 3);
                }
            } else if (sec.name === 'flow') {
                drawFlowTrace(m, { x: padX, y: y - 2, w: inner, h: flowH });
            } else if (sec.name === 'register') {
                drawStationRegister(regRows, duty, padX, y, inner, true);
            }
        });
    } finally {
        cellStrokeScale = 0;
        phoneFontScale = 0;
        ctx = previous;
    }
}

function drawSheet(geom, duty, t, mtr) {
    const phone = phoneBoardActive()
        && document.getElementById('board2dPhone')
        && document.getElementById('sheetLine')
        && document.getElementById('sheetStack');
    if (phoneBoardActive()) syncCanvasSize(true);
    phoneLineOnly = !!phone;
    try {
        drawLineBoard(geom, duty, t, mtr);
    } finally {
        phoneLineOnly = false;
    }
    presentPhoneBoard(mtr, duty);
    if (!phone && lineState) {
        const metrics = mtr || lineMetrics();
        syncCellMaintenance(activeRobotStation(lineState.stations.filter(st => st.gate), metrics), null);
    }
}

function stationRegisterRows(gates, duty) {
    const openByRoom = new Map();
    const orders = duty && duty.orders ? duty.orders : [];
    orders.forEach(o => {
        if (o.state === 'OPEN' && !completedWOs.has(o.key)) {
            if (!openByRoom.has(o.room.n)) openByRoom.set(o.room.n, []);
            openByRoom.get(o.room.n).push(o);
        }
    });
    openByRoom.forEach(list => list.sort((a, b) => a.days - b.days));
    return gates.map((st, i) => {
        const m = lineState.machines.get(st.rm.n);
        const mode = m ? m.mode : 'starve';
        let state = mode.toUpperCase();
        if (mode === 'down') state = 'FAULT';
        else if (mode === 'starve') state = 'STARVED';
        else if (mode === 'block') state = 'BLOCKED';
        if (m && m.dcsHold && mode !== 'down' && mode !== 'andon') state = 'DCS HOLD';
        const alert = mode === 'down' || mode === 'andon';
        const list = openByRoom.get(st.rm.n) || [];
        const first = list[0];
        return {
            id: st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2)),
            name: st.rm.program,
            state,
            color: alert ? PAL.fault
                : (mode === 'run' ? PAL.run
                : (mode === 'setup' || mode === 'block' || (m && m.dcsHold) ? PAL.derate : PAL.mute)),
            cycle: expectedCycle(st).total,
            open: list.length,
            work: first ? ((first.wo == null ? 'PM' : ('WO' + first.wo)) + (list.length > 1 ? (' +' + (list.length - 1)) : '')) : '—',
            due: first ? ('D' + pad(params.day + Math.floor(Math.max(0, first.days)), 3)) : '—',
            dueToday: !!first && first.days < 1,
            focus: inspectCell != null && inspectCell === st.rm.n,
        };
    });
}

function drawPhoneRegisterTable(rows, x, y, w) {
    const headH = 28;
    const cols = [0, 0.39, 0.65, 0.84];
    const X = k => x + w * cols[k];
    const p = 6;
    const totalH = headH + rows.reduce((sum, r) => sum + 28 + (r.open ? 24 : 0), 0);

    ctx.fillStyle = PAL.paper;
    ctx.fillRect(x, y, w, totalH);
    ctx.fillStyle = PAL.floor;
    ctx.fillRect(x, y, w, headH);
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '0px';

    ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.fillStyle = PAL.ink;
    ['STATION', 'STATE', 'CYCLE', 'OPEN'].forEach((hd, k) => {
        if (k >= 2) {
            ctx.textAlign = 'right';
            ctx.fillText(hd, (k === 3 ? x + w : X(k + 1)) - p, y + headH / 2);
        } else {
            ctx.textAlign = 'left';
            ctx.fillText(hd, X(k) + p, y + headH / 2);
        }
    });

    let ry = y + headH;
    rows.forEach(r => {
        const cy = ry + 14;
        const h = 28 + (r.open ? 24 : 0);
        if (r.focus) {
            ctx.fillStyle = PAL.floorDeep;
            ctx.fillRect(x + 1, ry, w - 2, h);
        }
        ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
        ctx.textAlign = 'left';
        ctx.fillStyle = PAL.ink;
        ctx.fillText(r.id + ' ' + r.name, x + p, cy, X(1) - x - p * 2);

        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(X(1) + p + 3, cy, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(r.state, X(1) + p + 12, cy, X(2) - X(1) - p * 2 - 12);

        ctx.textAlign = 'right';
        ctx.fillStyle = PAL.ink;
        ctx.fillText(r.cycle.toFixed(1) + ' s', X(3) - p, cy);
        ctx.fillStyle = r.open ? PAL.ink : PAL.mute;
        ctx.font = (r.open ? '700 ' : '400 ') + PHONE_TYPE + 'px ' + MONO;
        ctx.fillText(pad(r.open, 2), x + w - p, cy);

        ctx.strokeStyle = PAL.floorLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let k = 1; k < 4; k++) {
            ctx.moveTo(Math.round(X(k)) + 0.5, ry);
            ctx.lineTo(Math.round(X(k)) + 0.5, ry + 28);
        }
        ctx.stroke();

        if (r.open) {
            ctx.fillStyle = PAL.floor;
            ctx.fillRect(x + 1, ry + 28, w - 2, 24);
            ctx.textAlign = 'left';
            ctx.fillStyle = PAL.ink;
            ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
            ctx.fillText('OPEN ' + r.work, x + p, ry + 40);
            ctx.textAlign = 'right';
            ctx.fillStyle = r.dueToday ? PAL.fault : PAL.ink;
            ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
            ctx.fillText('DUE ' + r.due, x + w - p, ry + 40);
        }

        ry += h;
        ctx.strokeStyle = PAL.floorLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, ry + 0.5);
        ctx.lineTo(x + w, ry + 0.5);
        ctx.stroke();
    });

    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + headH + 0.5);
    ctx.lineTo(x + w, y + headH + 0.5);
    for (let k = 1; k < 4; k++) {
        ctx.moveTo(Math.round(X(k)) + 0.5, y);
        ctx.lineTo(Math.round(X(k)) + 0.5, y + headH);
    }
    ctx.stroke();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, totalH - 1);
    ctx.textBaseline = 'alphabetic';
}

function drawRegisterTable(rows, x, y, w, rowH, phone) {
    const fs = phone ? PHONE_TYPE : 13;
    const headH = phone ? 28 : 24;
    const cols = phone
        ? [0, 0.32, 0.555, 0.705, 0.865]
        : [0, 0.28, 0.48, 0.63, 0.83];
    const X = k => x + w * cols[k];
    const p = phone ? 4 : 10;
    const totalH = headH + rows.length * rowH;

    ctx.fillStyle = PAL.paper;
    ctx.fillRect(x, y, w, totalH);
    ctx.fillStyle = PAL.floor;
    ctx.fillRect(x, y, w, headH);
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '0px';

    const headers = ['STATION', 'STATE', 'CYCLE', phone ? 'WORK' : 'OPEN WORK', 'DUE'];
    ctx.font = '700 ' + (phone ? PHONE_TYPE : 12) + 'px ' + MONO;
    ctx.fillStyle = PAL.ink;
    headers.forEach((hd, k) => {
        const end = k === headers.length - 1 ? x + w : X(k + 1);
        if (k === 2) {
            ctx.textAlign = 'right';
            ctx.fillText(hd, end - p, y + headH / 2, end - X(k) - p * 2);
        } else {
            ctx.textAlign = 'left';
            ctx.fillText(hd, X(k) + p, y + headH / 2, end - X(k) - p * 2);
        }
    });

    rows.forEach((r, i) => {
        const ry = y + headH + i * rowH;
        const cy = ry + rowH / 2;
        if (r.focus) {
            ctx.fillStyle = PAL.floorDeep;
            ctx.fillRect(x + 1, ry, w - 2, rowH);
        }
        ctx.font = '400 ' + fs + 'px ' + MONO;
        ctx.textAlign = 'left';
        ctx.fillStyle = PAL.ink;
        ctx.fillText(r.id + ' ' + r.name, X(0) + p, cy, X(1) - X(0) - p * 2);

        const dot = phone ? 2.5 : 3;
        const stateOff = phone ? 9 : 12;
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(X(1) + p + dot, cy, dot, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(r.state, X(1) + p + stateOff, cy, X(2) - X(1) - p * 2 - stateOff);

        ctx.textAlign = 'right';
        ctx.fillStyle = PAL.ink;
        ctx.fillText(r.cycle.toFixed(1) + ' s', X(3) - p, cy, X(3) - X(2) - p * 2);

        ctx.textAlign = 'left';
        ctx.fillStyle = r.open ? PAL.ink : PAL.mute;
        ctx.font = (r.open ? '700 ' : '400 ') + fs + 'px ' + MONO;
        ctx.fillText(r.work, X(3) + p, cy, X(4) - X(3) - p * 2);
        ctx.fillStyle = r.dueToday ? PAL.fault : (r.open ? PAL.ink : PAL.mute);
        ctx.font = '400 ' + fs + 'px ' + MONO;
        ctx.fillText(r.due, X(4) + p, cy, x + w - X(4) - p * 2);

        ctx.strokeStyle = PAL.floorLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, ry + rowH + 0.5);
        ctx.lineTo(x + w, ry + rowH + 0.5);
        ctx.stroke();
    });

    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + headH + 0.5);
    ctx.lineTo(x + w, y + headH + 0.5);
    for (let k = 1; k < cols.length; k++) {
        ctx.moveTo(Math.round(X(k)) + 0.5, y);
        ctx.lineTo(Math.round(X(k)) + 0.5, y + totalH);
    }
    ctx.stroke();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, totalH - 1);
    ctx.textBaseline = 'alphabetic';
}

function drawStationRegister(rows, duty, x, y, w, phone, site) {
    const open = rows.reduce((sum, r) => sum + r.open, 0);
    if (phone) {
        phoneHeading('STATION REGISTER', x, y + 14);
    } else {
        ctx.fillStyle = PAL.ink;
        ctx.font = '600 16px ' + SANS;
        ctx.textAlign = 'left';
        ctx.letterSpacing = '3px';
        ctx.fillText('STATION REGISTER', x, y + 16);
        ctx.letterSpacing = '0px';
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + (phone ? PHONE_TYPE : 13) + 'px ' + MONO;
    ctx.fillText(pad(open, 2) + ' OPEN' + (!phone && site ? ('   ·   ' + site.toUpperCase()) : ''), x + w, y + (phone ? 14 : 16));

    if (phone) {
        drawPhoneRegisterTable(rows, x, y + 28, w);
        return;
    }

    const groups = Math.max(2, Math.ceil(rows.length / 5));
    const perGroup = Math.ceil(rows.length / groups) || 1;
    const gap = 14;
    const gw = (w - gap * (groups - 1)) / groups;
    const rowH = Math.min(30, Math.floor((1248 - (y + 30) - 24) / Math.max(1, perGroup)));
    for (let g = 0; g < groups; g++) {
        const part = rows.slice(g * perGroup, (g + 1) * perGroup);
        if (part.length) drawRegisterTable(part, x + g * (gw + gap), y + 30, gw, rowH, false);
    }
}

function drawBand(geom, duty, mtr) {
    const y = 1044;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(96, y);
    ctx.lineTo(1864, y);
    ctx.stroke();
    const gates = lineState ? lineState.stations.filter(s => s.gate) : [];
    drawStationRegister(stationRegisterRows(gates, duty), duty, 96, y + 10, 1768, false, geom.site);
}

