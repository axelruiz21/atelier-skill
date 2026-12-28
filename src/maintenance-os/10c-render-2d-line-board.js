let bayBgCanvas = null;
let bayBgKey = '';

function getBayBackdrop(n, colSpan, guardTopY, armBaseY, beltY) {
    const key = n + ':' + canvasScale.toFixed(3);
    if (bayBgCanvas && bayBgKey === key) return bayBgCanvas;
    const bw = Math.round(W * canvasScale);
    const bh = Math.round(340 * canvasScale);
    if (!bayBgCanvas) bayBgCanvas = document.createElement('canvas');
    bayBgCanvas.width = bw;
    bayBgCanvas.height = bh;
    bayBgKey = key;
    const bc = bayBgCanvas.getContext('2d', { alpha: false });
    bc.setTransform(canvasScale, 0, 0, canvasScale, 0, 0);
    bc.fillStyle = PAL.paper;
    bc.fillRect(0, 0, W, 340);

    /* 1. Architectural Bay Floor, Upper-Left Skylight Wash, Overhead Busway & Guarding */
    bc.fillStyle = PAL.floor;
    bc.fillRect(96, guardTopY, 1768, armBaseY - guardTopY + 14);
    /* Baked directional upper-left warm skylight to lower-right slate shadow (zero per-frame cost) */
    const bayWash = bc.createLinearGradient(96, guardTopY, 1864, armBaseY + 14);
    bayWash.addColorStop(0, 'rgba(255,253,246,0.52)');
    bayWash.addColorStop(0.55, 'rgba(243,240,232,0.0)');
    bayWash.addColorStop(1, 'rgba(67,76,86,0.08)');
    bc.fillStyle = bayWash;
    bc.fillRect(96, guardTopY, 1768, armBaseY - guardTopY + 14);

    bc.fillStyle = PAL.floorDeep;
    bc.fillRect(96, armBaseY - 8, 1768, 22);

    /* Subtle architectural safety curb diagonal ticks along bay threshold */
    bc.strokeStyle = 'rgba(154,122,51,0.28)';
    bc.lineWidth = 1;
    bc.beginPath();
    for (let hx = 102; hx < 1858; hx += 16) {
        bc.moveTo(hx, armBaseY + 14);
        bc.lineTo(hx + 6, armBaseY + 9);
    }
    bc.stroke();

    /* Overhead 480V / PROFINET gantry busway rail above safety perimeter */
    bc.fillStyle = PAL.slate;
    bc.fillRect(96, guardTopY - 8, 1768, 5);
    bc.fillStyle = PAL.steelHi;
    bc.fillRect(96, guardTopY - 8, 1768, 1.5);
    bc.fillStyle = PAL.fanucMid;
    for (let i = 0; i < n; i++) {
        const cx = Math.round(96 + (i + 0.5) * colSpan);
        bc.fillRect(cx - 8, guardTopY - 7, 16, 3);
        /* Baked pedestal cast contact shadow on concrete floor */
        bc.fillStyle = 'rgba(24,27,31,0.09)';
        bc.fillRect(cx - 24, armBaseY + 1, 54, 6);
        bc.fillStyle = PAL.fanucMid;
    }

    bc.strokeStyle = PAL.guardLine;
    bc.lineWidth = 1;
    bc.beginPath();
    for (let gx = 108; gx < 1860; gx += 18) {
        bc.moveTo(gx, guardTopY + 4);
        bc.lineTo(gx, armBaseY - 8);
    }
    for (let gy = guardTopY + 26; gy < armBaseY - 12; gy += 28) {
        bc.moveTo(96, gy);
        bc.lineTo(1864, gy);
    }
    bc.stroke();

    bc.fillStyle = PAL.steelMid;
    bc.fillRect(96, guardTopY, 1768, 4);
    bc.fillStyle = PAL.steelHi;
    bc.fillRect(96, guardTopY, 1768, 1.5);
    bc.strokeStyle = PAL.floorLine;
    bc.lineWidth = 1;
    bc.beginPath();
    bc.moveTo(96, armBaseY - 8.5);
    bc.lineTo(1864, armBaseY - 8.5);
    bc.moveTo(96, armBaseY + 1.5);
    bc.lineTo(1864, armBaseY + 1.5);
    bc.stroke();

    for (let i = 0; i <= n; i++) {
        const px = Math.round(96 + i * colSpan);
        bc.fillStyle = PAL.guardPost;
        bc.fillRect(px - 2.5, guardTopY - 2, 5, armBaseY - guardTopY - 4);
        bc.fillStyle = PAL.steelHi;
        bc.fillRect(px - 2.5, guardTopY - 2, 1.6, armBaseY - guardTopY - 4);
        bc.fillStyle = PAL.fanucMid;
        bc.fillRect(px - 4.5, armBaseY - 12, 9, 4);
        bc.strokeStyle = PAL.floorLine;
        bc.lineWidth = 1;
        bc.beginPath();
        bc.moveTo(px + 0.5, armBaseY - 8);
        bc.lineTo(px + 0.5, armBaseY + 14);
        bc.stroke();
    }

    /* Conveyor floor shadow & recess bed */
    bc.fillStyle = PAL.castShadow;
    bc.fillRect(102, beltY + 24, 1764, 7);
    bc.fillStyle = '#dfe3e7';
    bc.fillRect(96, beltY - 22, 1768, 44);
    return bayBgCanvas;
}

function drawLineBoard(geom, duty, t, mtrIn) {
    ctx.setTransform(canvasScale, 0, 0, canvasScale, 0, 0);
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(0, 0, W, H);
    ctx.setLineDash([]);
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.letterSpacing = '0px';
    ctx.textBaseline = 'alphabetic';

    if (!lineState) syncStations();
    const stations = lineState.stations;
    const gates = stations.filter(s => s.gate);
    const n = Math.max(1, gates.length);
    const mtr = mtrIn || lineMetrics();
    const focusSt = activeRobotStation(gates, mtr);
    const colSpan = 1768 / n;
    const guardTopY = 128;
    const armBaseY = 266;
    const beltY = 298;
    const bufCap = params.pull ? 1 : 2;
    const beltPos = lineState.beltPos || 0;
    const lineFault = mtr.down || mtr.andon;

    /* Blit cached static bay floor, wire-mesh guarding, stanchions & conveyor recess (1 drawImage!) */
    const bg = getBayBackdrop(n, colSpan, guardTopY, armBaseY, beltY);
    ctx.drawImage(bg, 0, 0, W, 340);

    /* ---- Section Header: process line title block and scale ---- */
    const armScaleNow = Math.min(0.098, Math.max(0.066, colSpan / 1540));
    drawProcessTitleBlock(96, 12, geom, gates, params.pull);

    const leanTag = (params.pull ? ('PULL ' + params.kanban) : 'PUSH')
        + '  ·  ' + (params.batch === 1 ? 'HEIJUNKA' : ('BATCH ' + params.batch))
        + '  ·  SMED ' + params.smed + 'S';
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 15px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillText(leanTag, 1864, 40);

    drawProcessScale(1110, 46, armScaleNow);

    /* Subtle ambient overhead 5-Ton bridge crane trolley gliding along baked gantry busway */
    const craneX = 260 + (0.5 + 0.44 * Math.sin(lineState.sim * 0.045 + params.seed * 0.13)) * 1440;
    ctx.fillStyle = PAL.slate;
    ctx.fillRect(craneX - 18, 63, 36, 7);
    ctx.fillStyle = PAL.fanucMid;
    ctx.fillRect(craneX - 12, 65, 24, 3);
    ctx.fillStyle = PAL.derate;
    ctx.fillRect(craneX - 2, 61, 4, 2);

    /* ---- 2. Detailed Cylindrical Roller Conveyor ---- */

    /* Rollers with end caps and axle pins, cached as one repeating tile */
    if (!rollerPattern) {
        const rt = document.createElement('canvas');
        rt.width = 16; rt.height = 32;
        const rctx = rt.getContext('2d');
        rctx.fillStyle = '#d5d3ca'; rctx.fillRect(0, 0, 16, 32);
        /* Axle pins extending into both rails */
        rctx.fillStyle = '#434c56';
        rctx.fillRect(5, 0, 2, 32);
        /* Roller body */
        rctx.fillStyle = '#b8bec3'; rctx.fillRect(2, 3, 9, 26);
        rctx.fillStyle = '#eef0ef'; rctx.fillRect(3, 4, 3, 24);
        rctx.fillStyle = '#7d858d'; rctx.fillRect(9, 4, 2, 24);
        rctx.strokeStyle = '#434c56'; rctx.lineWidth = 1;
        rctx.strokeRect(1.5, 2.5, 10, 27);
        /* Roller end caps */
        rctx.fillStyle = '#525b64';
        rctx.fillRect(1, 2, 11, 4);
        rctx.fillRect(1, 26, 11, 4);
        rctx.fillStyle = '#dfe3e7';
        rctx.fillRect(3, 3, 6, 1);
        rctx.fillRect(3, 27, 6, 1);
        rollerPattern = ctx.createPattern(rt, 'repeat');
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(128, beltY - 16, 1704, 32);
    ctx.clip();
    const rollerPitch = 16;
    const rOff = beltPos % rollerPitch;
    ctx.translate(122 + rOff, beltY - 16);
    ctx.fillStyle = rollerPattern;
    ctx.fillRect(-16, 0, 1732, 32);
    ctx.restore();

    /* Extruded brushed-aluminum upper & lower conveyor side rails */
    const railColor = lineFault ? PAL.fault : PAL.slate;
    const railHi = lineFault ? '#cc6c62' : PAL.steelHi;
    [beltY - 24, beltY + 16].forEach(ry => {
        ctx.fillStyle = railColor;
        ctx.fillRect(96, ry, 1768, 8);
        ctx.fillStyle = railHi;
        ctx.fillRect(96, ry, 1768, 1.5);
        ctx.strokeStyle = lineFault ? PAL.fault : PAL.ink;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(96.5, ry + 0.5, 1767, 7);

        /* Rail fasteners: hex bolts at regular intervals, with rail splice plates */
        ctx.fillStyle = PAL.paper;
        ctx.beginPath();
        for (let fx = 144; fx < 1830; fx += 48) {
            ctx.moveTo(fx + 2.2, ry + 4);
            ctx.arc(fx, ry + 4, 2.2, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.fillStyle = PAL.ink;
        ctx.beginPath();
        for (let fx = 144; fx < 1830; fx += 48) {
            ctx.moveTo(fx + 0.9, ry + 4);
            ctx.arc(fx, ry + 4, 0.9, 0, Math.PI * 2);
        }
        ctx.fill();
    });
    /* Splice plates and support brackets beneath the lower rail */
    ctx.strokeStyle = lineFault ? PAL.fault : PAL.slate;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < n; i++) {
        const sx = Math.round(96 + i * colSpan) + 0.5;
        ctx.moveTo(sx - 3, beltY + 24);
        ctx.lineTo(sx - 3, beltY + 29);
        ctx.lineTo(sx + 3, beltY + 29);
        ctx.lineTo(sx + 3, beltY + 24);
    }
    ctx.stroke();

    /* Left & right machined drive-head end housings with rotating spoked pulleys */
    const rollAng = beltPos * 0.085;
    [112, 1848].forEach(rx => {
        ctx.fillStyle = PAL.slate;
        ctx.fillRect(rx - 16, beltY - 23, 32, 46);
        ctx.fillStyle = PAL.steelMid;
        ctx.fillRect(rx - 15, beltY - 22, 10, 44);
        ctx.strokeStyle = lineFault ? PAL.fault : PAL.ink;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx - 15.5, beltY - 22.5, 31, 45);
        /* Rotating spoked drive drum */
        ctx.fillStyle = PAL.paper;
        ctx.beginPath();
        ctx.arc(rx, beltY, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = lineFault ? PAL.fault : PAL.ink;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        for (let sp = 0; sp < 2; sp++) {
            const a = rollAng + sp * (Math.PI / 2);
            ctx.moveTo(rx - Math.cos(a) * 8.5, beltY - Math.sin(a) * 8.5);
            ctx.lineTo(rx + Math.cos(a) * 8.5, beltY + Math.sin(a) * 8.5);
        }
        ctx.stroke();
        ctx.fillStyle = lineFault ? PAL.fault : PAL.slate;
        ctx.beginPath();
        ctx.arc(rx, beltY, 3, 0, Math.PI * 2);
        ctx.fill();
    });

    /* ---- 3. Stations: Stack Lights, Fixtures, Fanuc 6-Axis Arms & Status Labels ---- */
    stationHits = [];
    const armScale = Math.min(0.098, Math.max(0.066, colSpan / 1540));
    const poses = new Array(n);

    gates.forEach((st, i) => {
        const x = stationX(i, n);
        const bw = Math.max(26, Math.min(86, colSpan - 22));
        const m = lineState.machines.get(st.rm.n);
        const mode = m ? m.mode : 'starve';
        const isAlert = mode === 'down' || mode === 'andon';
        const isIdle = mode === 'starve';
        const isFocus = focusSt && focusSt.rm.n === st.rm.n;
        const postX = Math.round(96 + i * colSpan) + 12;

        stationHits.push({ x0: x - colSpan / 2, x1: x + colSpan / 2, y0: 72, y1: 382, roomN: st.rm.n });

        /* Fault bay illuminated safety light-curtain zone with fine diagonal hatch */
        if (isAlert) {
            const bx0 = x - colSpan * 0.45, by0 = guardTopY + 3, bW = colSpan * 0.90, bH = armBaseY - guardTopY + 4;
            ctx.fillStyle = PAL.faultSoft;
            ctx.fillRect(bx0, by0, bW, bH);
            ctx.save();
            ctx.beginPath();
            ctx.rect(bx0, by0, bW, bH);
            ctx.clip();
            ctx.strokeStyle = 'rgba(163,50,38,0.20)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let d = -bH; d < bW + bH; d += 12) {
                ctx.moveTo(bx0 + d, by0 + bH);
                ctx.lineTo(bx0 + d + bH, by0);
            }
            ctx.stroke();
            ctx.restore();
            ctx.strokeStyle = PAL.fault;
            ctx.lineWidth = 1.6;
            ctx.setLineDash([5, 4]);
            ctx.strokeRect(bx0 + 0.5, by0 + 0.5, bW - 1, bH - 1);
            ctx.setLineDash([]);
        }

        /* 3-lens industrial stack-light tower on station guarding post */
        drawStackLight(postX, guardTopY, mode, st.degraded);

        /* Plant plate: ruled program and model, status lamp and state, cycle bar. */
        const fam = fanucFamilyFor(st.rm.program);
        const plateW = Math.max(54, colSpan - 8);
        const plateX = x - plateW / 2;
        ctx.save();
        if (isIdle) {
            ctx.fillStyle = 'rgba(67,76,86,0.055)';
            ctx.fillRect(x - colSpan / 2 + 1, 73, colSpan - 2, beltY - 25 - 73);
            ctx.fillRect(x - colSpan / 2 + 1, beltY + 25, colSpan - 2, 374 - (beltY + 25));
            ctx.setLineDash([5, 4]);
        }
        ctx.strokeStyle = isIdle ? 'rgba(67,76,86,0.65)' : 'rgba(24,27,31,0.32)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x - colSpan / 2 + 0.5, 72.5, colSpan - 1, 302);
        ctx.restore();

        ctx.fillStyle = isIdle ? PAL.floorDeep : PAL.paper;
        ctx.fillRect(plateX, 76, plateW, 50);

        const plateState = mode === 'down' ? 'FAULT'
            : mode === 'andon' ? 'ANDON'
            : (m && m.dcsHold ? 'DCS HOLD'
            : mode === 'starve' ? 'IDLE'
            : mode === 'block' ? 'BLOCKED'
            : mode === 'setup' ? 'SETUP'
            : mode === 'run' ? 'RUN' : mode.toUpperCase());
        const lamp = isAlert ? PAL.fault
            : (m && m.dcsHold ? PAL.derate
            : (mode === 'setup' || mode === 'block' ? PAL.derate
            : (isIdle ? PAL.paper
            : (st.degraded ? PAL.derate : PAL.run))));

        ctx.fillStyle = isAlert ? PAL.faultSoft : (isIdle ? PAL.slate : PAL.floor);
        ctx.fillRect(plateX + 1, 105, plateW - 2, 20);

        ctx.save();
        if (isIdle && !isFocus) ctx.setLineDash([4, 3]);
        ctx.strokeStyle = isFocus ? PAL.ink : (isIdle ? PAL.slate : 'rgba(24,27,31,0.5)');
        ctx.lineWidth = isFocus ? 1.5 : 1;
        ctx.strokeRect(plateX + 0.5, 76.5, plateW - 1, 49);
        ctx.setLineDash([]);
        ctx.strokeStyle = isIdle ? PAL.slate : 'rgba(24,27,31,0.5)';
        ctx.beginPath();
        ctx.moveTo(plateX + 4, 90.5);
        ctx.lineTo(plateX + plateW - 4, 90.5);
        ctx.moveTo(plateX, 105.5);
        ctx.lineTo(plateX + plateW, 105.5);
        ctx.stroke();

        ctx.beginPath();
        ctx.rect(plateX + 3, 77, plateW - 6, 28);
        ctx.clip();
        ctx.fillStyle = isAlert ? PAL.fault : PAL.ink;
        ctx.font = '700 ' + (n > 16 ? '10px ' : '11px ') + MONO;
        ctx.textAlign = 'left';
        ctx.fillText((st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2))) + '  ' + st.rm.program, plateX + 4, 88, plateW - 8);
        ctx.fillStyle = isIdle ? PAL.slate : PAL.mute;
        ctx.font = '400 ' + (n > 16 ? '9px ' : '10px ') + MONO;
        ctx.fillText(fam.key, plateX + 4, 102, plateW - 8);
        ctx.restore();

        const lampX = plateX + 11, lampY = 115.5;
        ctx.fillStyle = lamp;
        ctx.beginPath();
        ctx.arc(lampX, lampY, 5.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isIdle ? PAL.paper : PAL.ink;
        ctx.lineWidth = 1;
        ctx.stroke();
        if (isIdle) {
            ctx.fillStyle = PAL.slate;
            ctx.fillRect(lampX - 2.8, lampY - 1, 5.6, 2);
        } else {
            ctx.fillStyle = 'rgba(255,255,255,0.65)';
            ctx.beginPath();
            ctx.arc(lampX - 1.7, lampY - 1.8, 1.6, 0, Math.PI * 2);
            ctx.fill();
        }

        const stateSize = plateW < 125 ? 10 : 11;
        ctx.font = '700 ' + stateSize + 'px ' + MONO;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isIdle && !isAlert && !(m && m.dcsHold) ? PAL.paper
            : (isAlert ? PAL.fault : PAL.ink);
        const stateMax = plateW - 28;
        ctx.fillText(plateState, plateX + 21, lampY + 0.5, stateMax);
        ctx.textBaseline = 'alphabetic';
        const stateW = Math.min(stateMax, ctx.measureText(plateState).width);

        let fill = 0;
        if (mode === 'down' || mode === 'andon' || mode === 'block') fill = 1;
        else if (mode === 'run' || mode === 'setup') fill = Math.max(0, Math.min(1, m.u));
        const barX = plateX + 21 + stateW + 8;
        const barW = plateX + plateW - 5 - barX;
        if (barW >= 12) {
            ctx.fillStyle = isIdle ? '#59616a' : PAL.floorDeep;
            ctx.fillRect(barX, 112.5, barW, 6);
            if (fill > 0) {
                ctx.fillStyle = isAlert ? PAL.fault : (mode === 'setup' || st.degraded ? PAL.derate : PAL.fanucMid);
                ctx.fillRect(barX, 112.5, barW * fill, 6);
            }
            ctx.strokeStyle = isIdle ? PAL.idleSlate : PAL.slate;
            ctx.lineWidth = 1;
            ctx.strokeRect(barX + 0.5, 113, barW - 1, 5);
        } else if (fill > 0) {
            ctx.fillStyle = isAlert ? PAL.fault : PAL.fanucMid;
            ctx.fillRect(plateX + 2, 123, (plateW - 4) * fill, 2);
        }

        /* Solve live 6-axis pose (memoized for static idle/faulted poses to save mobile CPU) */
        const pose = sampleCellPose(st.rm.program, m, m ? m.u : 0);
        /* Station-specific fixture and the part currently in this cell */
        const cellState = cellPartState(m, pose);
        if (phoneLineOnly) {
            installCellStrokeCompensation(ctx);
            cellStrokeScale = 1680 / W;
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - colSpan / 2 + 1, 127, colSpan - 2, armBaseY - 127 + 7);
        ctx.clip();
        drawStationFixture(x, armBaseY, st.rm.program, colSpan, isAlert, isIdle,
            cellState.sku, cellState.held, cellState);
        poses[i] = pose;
        let q, fk;
        if (isIdle || isAlert || (m && m.dcsHold)) {
            const pKey = st.rm.program + ':' + Math.round(pose.pos[0]) + ':' + Math.round(pose.pos[1]) + ':' + Math.round(pose.pos[2]) + ':' + Math.round(pose.pitch * 100);
            let cached = staticIkCache.get(pKey);
            if (!cached) {
                q = ik6(pose.pos, pose.pitch, pose.yaw, pose.roll, null, fanucFamilyFor(st.rm.program));
                fk = fk6(q);
                cached = { q, fk };
                if (staticIkCache.size > 128) staticIkCache.clear();
                staticIkCache.set(pKey, cached);
            } else {
                q = cached.q; fk = cached.fk;
            }
        } else {
            q = ik6(pose.pos, pose.pitch, pose.yaw, pose.roll, null, fanucFamilyFor(st.rm.program));
            fk = fk6(q);
        }
        const sku = cellState.sku;
        const baseX = x - Math.min(34, colSpan * 0.21);
        drawCellRobotFootprint(baseX, armBaseY,
            17 * (CELL_ROBOT_DRAW[fam.key] || CELL_ROBOT_DRAW['M-710iC/50']).base,
            cellState, false);
        const projLine = p => [
            baseX + (p[0] * 0.56 + p[1] * 0.34) * armScale,
            armBaseY - p[2] * armScale,
        ];
        drawFanucArm({
            fk, q, proj: projLine,
            prog: st.rm.program,
            mode,
            working: cellState.working,
            holding: cellState.held,
            sway: pose.sway,
            toolPulse: pose.toolPulse,
            sku,
            cellState,
            detail: 'line',
        });
        {
            const { scale: fs, cx: fixtureCenter } = stationFixtureLayout(x, colSpan);
            const spec = cellDrawSpec(st.rm.program);
            const tx = fixtureCenter + (st.rm.program === 'PACK' ? -17 * fs : 0);
            const ty = armBaseY - (spec.seat + (st.rm.program === 'DOCK' ? 9 : 0)) * fs
                - 40 * fs * cellPartHalfHeight(st.rm.program);
            drawCellProcess(st.rm.program, cellState, projLine(fk.tcp), [tx, ty], fs, false);
        }
        ctx.restore();
        if (phoneLineOnly) cellStrokeScale = 0;

        const stateLabel = isAlert
            ? (st.faultCode || (mode === 'andon' ? 'ANDON' : 'FAULT'))
            : (m && m.dcsHold ? 'DCS HOLD'
            : (st.degraded && mode === 'run' ? (st.rel && st.rel.cbmTrigger ? st.rel.cbmTrigger.short : 'DERATE') : pose.step));
        ctx.fillStyle = isAlert ? PAL.fault : (isFocus ? PAL.ink : PAL.mute);
        ctx.font = '700 ' + (n > 14 ? '9px ' : '10px ') + MONO;
        ctx.textAlign = 'center';
        const partLabel = cellState.held ? (' · HELD ' + cellState.sku)
            : (cellState.seated ? (' · SEATED ' + cellState.sku) : ' · EMPTY');
        ctx.fillText(stateLabel + partLabel, x, beltY + 43, Math.max(30, colSpan - 10));

        /* Station number below the conveyor matches the plate */
        const stnId = st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2));
        ctx.font = '700 12px ' + MONO;
        const idW = 42;
        ctx.fillStyle = isFocus ? PAL.ink : PAL.paper;
        ctx.fillRect(x - idW / 2, beltY + 51, idW, 18);
        ctx.strokeStyle = isAlert ? PAL.fault : (isFocus ? PAL.ink : PAL.slate);
        ctx.lineWidth = 1;
        ctx.strokeRect(x - idW / 2 + 0.5, beltY + 51.5, idW - 1, 17);
        ctx.fillStyle = isFocus ? PAL.paper : (isAlert ? PAL.fault : PAL.ink);
        ctx.textAlign = 'center';
        ctx.fillText(stnId, x, beltY + 64);
        if (isFocus) {
            ctx.strokeStyle = isAlert ? PAL.fault : PAL.ink;
            ctx.lineWidth = 1.6;
            ctx.strokeRect(x - colSpan / 2 + 2.5, 74.5, colSpan - 5, 298);
        }
    });

    /* Crane trolley rides above the station plates. */
    ctx.fillStyle = PAL.slate;
    ctx.fillRect(craneX - 18, 63, 36, 7);
    ctx.fillStyle = PAL.fanucMid;
    ctx.fillRect(craneX - 12, 65, 24, 3);
    ctx.fillStyle = PAL.derate;
    ctx.fillRect(craneX - 2, 61, 4, 2);

    /* ---- 3b. Inter-Cell Fanuc DCS Space Check Interference Boundaries (batched) ---- */
    const activeDcs = new Set((lineState.activeDcsZones || []).map(z => z.idx));
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(82,88,96,0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n - 1; i++) {
        const famA = fanucFamilyFor(gates[i].rm.program);
        const famB = fanucFamilyFor(gates[i + 1].rm.program);
        if (famA.reachMm + famB.reachMm <= 3400 || activeDcs.has(i)) continue;
        const xMid = Math.round(96 + (i + 1) * colSpan);
        ctx.moveTo(xMid + 0.5, guardTopY + 12);
        ctx.lineTo(xMid + 0.5, armBaseY - 4);
    }
    ctx.stroke();
    ctx.textAlign = 'center';
    for (let i = 0; i < n - 1; i++) {
        const famA = fanucFamilyFor(gates[i].rm.program);
        const famB = fanucFamilyFor(gates[i + 1].rm.program);
        if (famA.reachMm + famB.reachMm <= 3400) continue;
        const xMid = Math.round(96 + (i + 1) * colSpan);
        const busy = activeDcs.has(i);
        if (busy) {
            ctx.fillStyle = 'rgba(184,122,36,0.16)';
            ctx.fillRect(xMid - 10, guardTopY + 8, 20, armBaseY - guardTopY - 12);
            ctx.strokeStyle = PAL.derate;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(xMid + 0.5, guardTopY + 12);
            ctx.lineTo(xMid + 0.5, armBaseY - 4);
            ctx.stroke();
        }
        ctx.fillStyle = busy ? PAL.derate : PAL.mute;
        ctx.font = (busy ? '700 ' : '500 ') + '8.5px ' + MONO;
        ctx.fillText(busy ? 'DCS HOLD' : ('Z' + pad(i + 1, 2)), xMid, guardTopY + 21);
    }
    ctx.setLineDash([]);

    /* ---- 4. Supermarket Queue Slots & Parts Seated on the Roller Conveyor ---- */
    gates.forEach((st, i) => {
        const m = lineState.machines.get(st.rm.n);
        if (!m) return;
        const x = stationX(i, n);
        const pose = poses[i];
        for (let k = 0; k < bufCap; k++) {
            const qx = x - 34 - k * 20;
            if (qx < 130) continue;
            ctx.strokeStyle = 'rgba(24,27,31,0.32)';
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 2]);
            ctx.strokeRect(Math.round(qx - 9) + 0.5, beltY - 12.5, 18, 25);
            ctx.setLineDash([]);
        }
        /* Hide conveyor part while a pick-and-place arm is physically carrying it */
        if (m.busy && !(pose && pose.holding)) {
            drawConveyorPart(x, beltY, 19, m.busy.sku, m.mode === 'down' || m.mode === 'andon');
        }
        m.queue.forEach((part, k) => {
            const qx = x - 34 - k * 20;
            if (qx < 130) return;
            drawConveyorPart(qx, beltY, 14, part.sku, false);
        });
        if (lineState.marks.some(mark => mark.i === i)) {
            ctx.strokeStyle = PAL.fault;
            ctx.lineWidth = 2;
            ctx.strokeRect(x - 8.5, beltY - 38.5, 16, 16);
        }
    });

    /* Parts actively riding the moving roller conveyor station-to-station */
    const inTransit = lineState.inTransit || [];
    for (let k = 0; k < inTransit.length; k++) {
        const tr = inTransit[k];
        const xFrom = stationX(tr.fromI, n) + 14;
        const xTo = stationX(tr.toI, n) - 34;
        const frac = Math.max(0, Math.min(1, tr.elapsed / Math.max(0.05, tr.dur)));
        const px = xFrom + (xTo - xFrom) * frac;
        drawConveyorPart(px, beltY, 16, tr.part.sku, false);
    }

    /* Finished parts gliding off PACK out the conveyor exit */
    const exiting = lineState.exiting || [];
    for (let k = 0; k < exiting.length; k++) {
        const ex = exiting[k];
        const xFrom = stationX(ex.fromI, n) + 14;
        const frac = Math.max(0, Math.min(1, ex.elapsed / Math.max(0.05, ex.dur)));
        const px = xFrom + (1828 - xFrom) * frac;
        drawConveyorPart(px, beltY, 16, ex.part.sku, false);
    }

    /* CONWIP card rail: cards return from PACK to DOCK */
    if (params.pull) drawConwipRail(n, mtr);

    if (phoneLineOnly) return;
    drawFigures(mtr);
    drawRobotBay(focusSt, mtr);
    drawYamazumi(gates, mtr);
    drawFlowTrace(mtr);
    drawBand(geom, duty, mtr);
}

function drawProcessTitleBlock(x, y, geom, gates, pull) {
    const w = 900, h = 46;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    ctx.lineWidth = 1;
    ctx.beginPath();
    [300, 560, 740].forEach(dx => {
        ctx.moveTo(x + dx + 0.5, y);
        ctx.lineTo(x + dx + 0.5, y + h);
    });
    ctx.stroke();

    drawHartwellMark(ctx, x + 10, y + 9, 28);
    ctx.textAlign = 'left';
    ctx.fillStyle = PAL.ink;
    ctx.font = '600 16px ' + SANS;
    ctx.letterSpacing = '3px';
    ctx.fillText('PROCESS LINE', x + 46, y + 29);
    ctx.letterSpacing = '0px';

    const first = gates[0], last = gates[gates.length - 1];
    const idOf = (st, i) => st ? (st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2))) : '—';
    const cells = [
        [300, 'LINE', geom.site.toUpperCase()],
        [560, 'STATIONS', idOf(first, 0) + '–' + idOf(last, gates.length - 1)],
        [740, 'SHEET', 'PL-01 · ELEV'],
    ];
    cells.forEach(([dx, k, v]) => {
        ctx.fillStyle = PAL.mute;
        ctx.font = '400 10px ' + MONO;
        ctx.fillText(k, x + dx + 12, y + 16);
        ctx.fillStyle = PAL.ink;
        ctx.font = '700 14px ' + MONO;
        ctx.fillText(v, x + dx + 12, y + 35);
    });
}

function drawProcessScale(x, y, armScale) {
    const mm = 1000;
    const len = mm * armScale;
    const segs = 4;
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 10px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText('ROBOT SCALE', x, y - 22);
    for (let i = 0; i < segs; i++) {
        ctx.fillStyle = i % 2 ? PAL.paper : PAL.ink;
        ctx.fillRect(x + len * i / segs, y - 6, len / segs, 6);
    }
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y - 5.5, len, 5);
    ctx.fillStyle = PAL.ink;
    ctx.font = '400 11px ' + MONO;
    ctx.textAlign = 'center';
    ctx.fillText('0', x, y - 10);
    ctx.fillText('500', x + len / 2, y - 10);
    ctx.textAlign = 'left';
    ctx.fillText('1000 mm', x + len + 8, y);
}

function drawConveyorPart(x, y, sz, sku, fault) {
    /* Carrier pallet spans the rollers and stops short of both rails */
    const cw = sz + 4;
    const left = Math.round(x - cw / 2);
    const code = sku || 'A';

    /* Contact shadow cast by the seated carrier onto the rollers */
    ctx.fillStyle = 'rgba(24,27,31,0.22)';
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 2, cw / 2 + 3, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(24,27,31,0.48)';
    ctx.fillRect(left + 2, y - 11, cw + 1, 26);

    ctx.fillStyle = PAL.paper;
    ctx.fillRect(left, y - 14, cw, 28);
    ctx.strokeStyle = fault ? PAL.fault : PAL.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(left + 0.5, y - 13.5, cw - 1, 27);
    /* Pallet contact pads at the upper and lower rollers */
    ctx.fillStyle = fault ? PAL.fault : PAL.fanucSh;
    ctx.fillRect(left + 2, y - 13, 3, 3);
    ctx.fillRect(left + cw - 5, y - 13, 3, 3);
    ctx.fillRect(left + 2, y + 10, 3, 3);
    ctx.fillRect(left + cw - 5, y + 10, 3, 3);

    const ps = Math.min(sz, 18);
    const px = Math.round(x - ps / 2);
    const py = Math.round(y - ps / 2);
    ctx.fillStyle = 'rgba(24,27,31,0.40)';
    ctx.fillRect(px + 2, py + 2, ps, ps);
    drawSkuPart(x, y, ps, code, fault);

    /* Printed SKU mark */
    const tag = Math.min(13, ps - 2);
    ctx.fillStyle = fault ? PAL.fault : PAL.paper;
    ctx.fillRect(x - tag / 2, y - tag / 2, tag, tag);
    ctx.strokeStyle = fault ? PAL.paper : PAL.ink;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x - tag / 2, y - tag / 2, tag, tag);
    ctx.fillStyle = fault ? PAL.paper : PAL.ink;
    ctx.font = '700 ' + (sz < 16 ? 10 : 11) + 'px ' + MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, x, y + 0.5);
    ctx.textBaseline = 'alphabetic';
}

function conwipCards() {
    const total = Math.max(0, params.kanban);
    const cards = new Array(total).fill(null);
    const L = lineState;
    if (!L) return cards;
    const gates = L.stations.filter(s => s.gate);
    const idOf = i => {
        const st = gates[i];
        return st ? (st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2))) : 'ST';
    };
    const held = [];
    gates.forEach((st, i) => {
        const m = L.machines.get(st.rm.n);
        if (!m) return;
        if (m.busy) held.push({ part: m.busy, at: idOf(i), transit: false });
        m.queue.forEach(part => held.push({ part, at: idOf(i), transit: false }));
    });
    (L.inTransit || []).forEach(tr => {
        held.push({ part: tr.part, at: '→' + idOf(tr.toI).replace('ST', ''), transit: true });
    });

    /* Keep each part's card number until that part leaves the line */
    const pending = [];
    held.forEach(h => {
        const k = h.part.card;
        if (Number.isInteger(k) && k >= 0 && k < total && !cards[k]) cards[k] = h;
        else pending.push(h);
    });
    let free = 0;
    pending.forEach(h => {
        while (free < total && cards[free]) free++;
        if (free < total) {
            h.part.card = free;
            cards[free] = h;
        }
    });
    return cards;
}

function drawConwipRail(n, mtr) {
    const xStart = stationX(n - 1, n);
    const xEnd = stationX(0, n);
    const left = 96, right = 1864;
    const total = Math.max(0, params.kanban);
    const stacked = total > 16;
    const top = stacked ? 377 : 382;
    const bottom = stacked ? 411 : 406;
    const midY = (top + bottom) / 2;
    const used = Math.max(0, Math.min(total, mtr.wip));
    const freeCards = Math.max(0, total - mtr.wip);

    ctx.fillStyle = PAL.floor;
    ctx.fillRect(left, top, right - left, bottom - top);

    /* Double card rail */
    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(left, top + 0.5); ctx.lineTo(right, top + 0.5);
    ctx.moveTo(left, bottom - 0.5); ctx.lineTo(right, bottom - 0.5);
    ctx.moveTo(left + 0.5, top); ctx.lineTo(left + 0.5, bottom);
    ctx.moveTo(right - 0.5, top); ctx.lineTo(right - 0.5, bottom);
    ctx.stroke();

    ctx.fillStyle = PAL.ink;
    ctx.font = '700 12px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText('CONWIP', left + 12, midY + 4);

    /* Return direction arrow */
    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(left + 112, midY);
    ctx.lineTo(left + 84, midY);
    ctx.moveTo(left + 90, midY - 5);
    ctx.lineTo(left + 84, midY);
    ctx.lineTo(left + 90, midY + 5);
    ctx.stroke();

    const cards = conwipCards();
    const cardsX = left + 132;
    /* Reserve room for the legend and the free-card count */
    const available = right - cardsX - 420;
    const pitch = Math.min(112, available / Math.max(1, total));
    const compact = stacked;
    const cardW = pitch - (compact ? 3 : 5), cardH = stacked ? 30 : 18;
    for (let k = 0; k < total; k++) {
        const cx = cardsX + k * pitch;
        const cy = top + (stacked ? 2 : 3);
        const h = cards[k];
        const filled = !!h;
        ctx.fillStyle = filled ? PAL.slate : PAL.paper;
        ctx.fillRect(cx, cy, cardW, cardH);
        ctx.strokeStyle = filled ? PAL.ink : PAL.slate;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, cy + 0.5, cardW - 1, cardH - 1);

        if (compact) {
            ctx.fillStyle = filled ? PAL.fanucHi : PAL.floorDeep;
            ctx.fillRect(cx + 1, cy + 1, cardW - 2, 13);
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';
            ctx.font = '700 10px ' + MONO;
            ctx.fillStyle = PAL.ink;
            ctx.fillText(pad(k + 1, 2), cx + cardW / 2, cy + 8);
            ctx.font = '400 11px ' + MONO;
            ctx.fillStyle = filled ? PAL.paper : PAL.mute;
            ctx.fillText(filled ? h.at : 'FREE', cx + cardW / 2, cy + 22, cardW - 3);
            ctx.textBaseline = 'alphabetic';
            continue;
        }

        const numW = 23;
        ctx.fillStyle = filled ? PAL.fanucHi : PAL.floorDeep;
        ctx.fillRect(cx + 1, cy + 1, numW, cardH - 2);
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.font = '700 11px ' + MONO;
        ctx.fillStyle = PAL.ink;
        ctx.fillText(pad(k + 1, 2), cx + 1 + numW / 2, cy + cardH / 2 + 0.5);
        ctx.font = '400 11px ' + MONO;
        ctx.fillStyle = filled ? PAL.paper : PAL.mute;
        ctx.fillText(filled ? h.at : 'FREE', cx + numW + (cardW - numW) / 2, cy + cardH / 2 + 0.5, cardW - numW - 4);
        ctx.textBaseline = 'alphabetic';
    }
    ctx.textAlign = 'left';

    /* Legend and counts */
    const legendX = cardsX + total * pitch + 24;
    ctx.fillStyle = PAL.slate;
    ctx.fillRect(legendX, midY - 5, 10, 10);
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 12px ' + MONO;
    ctx.fillText(mtr.wip + ' IN USE', legendX + 16, midY + 4);
    const ex = legendX + 116;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(ex, midY - 5, 10, 10);
    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1;
    ctx.strokeRect(ex + 0.5, midY - 4.5, 9, 9);
    ctx.fillStyle = PAL.mute;
    ctx.fillText('EMPTY', ex + 16, midY + 4);

    ctx.textAlign = 'right';
    ctx.fillStyle = freeCards === 0 ? PAL.derate : PAL.ink;
    ctx.font = '700 13px ' + MONO;
    ctx.fillText(freeCards + ' FREE', right - 12, midY + 4);
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 12px ' + MONO;
    ctx.fillText(mtr.wip + ' / ' + total + ' CARDS', right - 112, midY + 4);
}

function recordFigureTrend(m) {
    if (!lineState) return [];
    const L = lineState;
    if (!L.figureTrend) {
        L.figureTrend = [];
        /* Seed the trend from the recorded flow samples. */
        L.rateTrace.forEach(p => {
            L.figureTrend.push({
                t: p.t,
                rate: p.rate,
                takt: p.takt != null ? p.takt : m.takt,
                wip: p.wip,
                oee: p.oee != null ? p.oee : null,
            });
        });
    }
    const tr = L.figureTrend;
    const last = tr[tr.length - 1];
    if (!last || L.sim - last.t >= 2 || L.sim < last.t) {
        tr.push({ t: L.sim, rate: m.perMin, takt: m.takt, wip: m.wip, oee: m.oee });
        if (tr.length > 64) tr.splice(0, tr.length - 64);
    }
    return tr;
}

function drawTrend(x, y, w, h, values, color) {
    ctx.fillStyle = PAL.floor;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PAL.floorLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2 + 0.5);
    ctx.lineTo(x + w, y + h / 2 + 0.5);
    ctx.stroke();
    ctx.strokeStyle = PAL.slate;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, y);
    ctx.lineTo(x + 0.5, y + h - 0.5);
    ctx.lineTo(x + w, y + h - 0.5);
    ctx.stroke();

    const vals = values.filter(v => v != null && isFinite(v));
    if (!vals.length) return;
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const flat = hi - lo < 1e-6;
    const padV = flat ? Math.max(1, Math.abs(hi) * 0.1) : (hi - lo) * 0.15;
    lo -= padV; hi += padV;
    const pt = (v, i) => [
        x + 3 + (vals.length === 1 ? (w - 6) : i / (vals.length - 1) * (w - 6)),
        y + h - 3 - (v - lo) / (hi - lo) * (h - 6),
    ];
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (vals.length === 1) {
        const p = pt(vals[0], 0);
        ctx.moveTo(x + 3, p[1]);
        ctx.lineTo(p[0], p[1]);
    } else {
        vals.forEach((v, i) => {
            const p = pt(v, i);
            if (i === 0) ctx.moveTo(p[0], p[1]);
            else ctx.lineTo(p[0], p[1]);
        });
    }
    ctx.stroke();
    const end = pt(vals[vals.length - 1], vals.length - 1);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(end[0], end[1], 2.5, 0, Math.PI * 2);
    ctx.fill();
}

function figureData(m) {
    const demand = 60 / Math.max(0.1, m.takt);
    const maxWip = params.pull ? Math.max(1, params.kanban) : Math.max(1, m.n * 3);
    const tr = recordFigureTrend(m);
    const rateMax = Math.max(1, Math.ceil(Math.max(demand, m.perMin, m.capMin || 0)));
    const taktMax = Math.max(1, Math.ceil(Math.max(m.takt, m.tauBn || 0) * 1.2 / 5) * 5);
    return [
        {
            name: '01  RATE', value: fmtRate(m.perMin), unit: 'pcs/min',
            note: 'CAP ' + fmtRate(m.capMin) + ' pcs/min',
            frac: m.perMin / rateMax, max: fmtRate(rateMax),
            alert: m.down || m.andon, color: PAL.run,
            trend: tr.map(p => p.rate),
        },
        {
            name: '02  TAKT', value: m.takt.toFixed(1), unit: 's/pc',
            note: (m.missed ? ('MISS ' + m.missed + '  ·  ') : '') + 'CYCLE ' + (m.tauBn || 0).toFixed(1) + ' s',
            frac: m.takt / taktMax, max: String(taktMax),
            alert: m.overTakt || m.down || m.andon, color: PAL.slate,
            trend: tr.map(p => p.takt),
        },
        {
            name: '03  WIP', value: pad(m.wip, 2), unit: 'pcs',
            note: (params.pull ? ('LIMIT ' + params.kanban + ' pcs') : 'ON LINE') + '  ·  W0 ' + m.w0.toFixed(1),
            frac: m.wip / maxWip, max: String(maxWip),
            alert: false, color: PAL.slate,
            trend: tr.map(p => p.wip),
        },
        {
            name: '04  OEE', value: pad(Math.round(m.oee * 100), 2), unit: '%',
            note: m.block + (m.down ? ' · FAULT' : (m.andon ? ' · ANDON' : (' · VA ' + Math.round(m.vaRatio * 100) + '%'))),
            frac: m.oee, max: '100',
            alert: m.down || m.andon || m.oee < 0.5, color: PAL.slate,
            trend: tr.map(p => p.oee),
        },
    ];
}

function drawFigureInstrument(c, x, y, w, h, phone) {
    const accent = c.alert ? PAL.fault : c.color;
    const fs = phone ? 11 : 13;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = phone ? 1 : 1.3;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    const head = phone ? 23 : 30;
    ctx.fillStyle = PAL.floor;
    ctx.fillRect(x + 1, y + 1, w - 2, head - 1);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + head + 0.5);
    ctx.lineTo(x + w, y + head + 0.5);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PAL.ink;
    ctx.font = '700 ' + fs + 'px ' + SANS;
    ctx.letterSpacing = phone ? '0.5px' : '2px';
    ctx.fillText(c.name, x + (phone ? 7 : 12), y + (phone ? 16 : 20));
    ctx.letterSpacing = '0px';

    ctx.textAlign = 'right';
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + (phone ? 11 : 11) + 'px ' + MONO;
    if (!phone) ctx.fillText('TREND', x + w - 12, y + 20);

    const padX = phone ? 7 : 12;
    const valueY = y + (phone ? 55 : 77);
    ctx.textAlign = 'left';
    ctx.fillStyle = c.alert ? PAL.fault : PAL.ink;
    ctx.font = '700 ' + (phone ? 27 : 42) + 'px ' + MONO;
    ctx.fillText(c.value, x + padX, valueY);
    const vw = ctx.measureText(c.value).width;
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + (phone ? 11 : 14) + 'px ' + MONO;

    if (phone) {
        ctx.fillText(c.unit, x + padX + vw + 5, valueY);
        drawTrend(x + padX, y + 64, w - padX * 2, 25, c.trend, accent);
    } else {
        ctx.fillText(c.unit, x + padX + vw + 8, valueY);
        const tw = Math.min(150, w * 0.36);
        drawTrend(x + w - padX - tw, y + 42, tw, 40, c.trend, accent);
    }

    /* Graduated scale */
    const sx = x + padX;
    const sw = w - padX * 2;
    const sy = y + (phone ? 98 : 98);
    const frac = Math.max(0, Math.min(1, c.frac || 0));
    ctx.fillStyle = PAL.floorDeep;
    ctx.fillRect(sx, sy, sw, 5);
    ctx.fillStyle = accent;
    ctx.fillRect(sx, sy, sw * frac, 5);
    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k <= 10; k++) {
        const tx = Math.round(sx + sw * k / 10) + 0.5;
        ctx.moveTo(tx, sy + 5);
        ctx.lineTo(tx, sy + (k % 5 === 0 ? 11 : 8));
    }
    ctx.stroke();
    const nx = sx + sw * frac;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(nx, sy - 1);
    ctx.lineTo(nx - 4, sy - 6);
    ctx.lineTo(nx + 4, sy - 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + (phone ? 11 : 12) + 'px ' + MONO;
    ctx.textAlign = 'left';
    if (phone) {
        ctx.fillText(c.note, sx, y + h - 8, sw);
    } else {
        ctx.fillText(c.note, sx, y + h - 10, sw * 0.78);
        ctx.textAlign = 'right';
        ctx.fillText(c.max, sx + sw, y + h - 10);
    }
}

function drawFigures(m) {
    const data = figureData(m);
    const y = 420;
    const gap = 14;
    const w = (1768 - gap * 3) / 4;
    data.forEach((c, i) => drawFigureInstrument(c, 96 + i * (w + gap), y, w, 124, false));
}

