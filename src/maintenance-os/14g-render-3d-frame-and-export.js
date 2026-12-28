    /* ---- Live Mechanical Realism Helpers (J2 Gas Balancer + M-410iC Parallel Link + Dresspack Flex + 2-Tier LOD) ---- */
    function updateRobotMechanisms(rb) {
        if (!rb) return;
        const rz2 = rb.j2Pivot.rotation.z;
        const rz3 = rb.j3Pivot.rotation.z;
        /* 1. R-2000iC/210F J2 Nitrogen Gas-Spring Balancer Piston Stroke tracking J2 */
        if (rb.balancer) {
            const b = rb.balancer;
            const c2 = Math.cos(rz2), s2 = Math.sin(rz2);
            const lx = b.a1 + b.lugX * c2 - b.lugY * s2;
            const ly = b.d1 + b.lugX * s2 + b.lugY * c2;
            const dx = lx - b.bBaseX, dy = ly - b.bBaseY;
            const dist = Math.max(0.26, Math.hypot(dx, dy));
            const ang = Math.atan2(dy, dx);
            b.cylPivot.rotation.z = ang;
            b.rodPivot.rotation.z = ang;
            const rodLen = Math.max(0.14, dist - 0.24);
            b.rodMesh.scale.y = rodLen;
            b.rodMesh.position.x = dist - rodLen * 0.5;
        }
        /* 2. M-410iC/185 4-Axis Parallel-Link Palletizer Linkage + Self-Leveling Vertical Wrist */
        if (rb.parallel) {
            const p = rb.parallel;
            p.pRear.rotation.z = rz2;
            p.rocker.rotation.z = -rz2 * 0.85;
            rb.j4Pivot.rotation.y = 0;
            rb.j5Pivot.rotation.z = -(rz2 + rz3) + Math.PI;
        }
        /* 3. Dynamic Catenary Cable Dresspack Sag, Bow & Twist tracking J2, J3 & J4 */
        if (rb.dressFlex) {
            const rz4 = rb.j4Pivot ? rb.j4Pivot.rotation.y : 0;
            rb.dressFlex.scale.x = 1 + Math.min(0.42, Math.abs(rz2) * 0.30 + Math.abs(rz3) * 0.14);
            rb.dressFlex.scale.z = 1 + Math.sin(rz2 * 1.4) * 0.12;
            rb.dressFlex.rotation.z = -rz2 * 0.20;
            rb.dressFlex.rotation.y = Math.max(-0.30, Math.min(0.30, rz4 * 0.20));
            rb.dressFlex.rotation.x = Math.sin(rz2 * 1.1) * 0.08;
        }
        /* 4. Live Rubber Bellows Accordion Compression tracking Joint Flex */
        if (rb.bellowsParts && rb.bellowsParts.length) {
            for (let b = 0; b < rb.bellowsParts.length; b++) {
                const bp = rb.bellowsParts[b];
                if (!bp.mesh.visible) continue;
                const ang = bp.axis === 2 ? rz2 : (bp.axis === 3 ? rz3 : (rb.j5Pivot ? rb.j5Pivot.rotation.z : 0));
                const comp = Math.max(0.76, Math.min(1.18, 1.0 - Math.sin(ang) * 0.18));
                bp.mesh.scale.set(1 + (1 - comp) * 0.22, comp, 1 + (1 - comp) * 0.22);
            }
        }
    }

    function setHeroLod(rb, heroOn, midOn) {
        if (!rb) return;
        if (rb._heroOn !== heroOn) {
            rb._heroOn = heroOn;
            for (let k = 0; k < rb.heroParts.length; k++) rb.heroParts[k].visible = heroOn;
        }
        if (rb.midParts && rb._midOn !== midOn) {
            rb._midOn = midOn;
            for (let k = 0; k < rb.midParts.length; k++) rb.midParts[k].visible = midOn;
        }
    }

    /* ---- Frame Telemetry & Render Tick ---- */
    let fpsSmooth = 60, lastHudTick = 0, lastLabelTick = 0, lastBeltPos = -999, frameCount = 0;
    const _spinQ = new THREE.Quaternion();
    const perfStats = { avgDrawMs: 0, p95DrawMs: 0, samples: [], draws: 0, calls: 0, tris: 0 };

    function renderFrame(dt, mtr) {
        if (!active3d || !inViewport) return;
        const L = B.getLineState();
        if (!L || !L.stations.length) return;
        const gates = L.stations.filter(s => s.gate);
        if (!gates.length) return;

        const key = B.getParams().seed + ':' + gates.length;
        if (builtKey !== key) {
            builtKey = key;
            rebuildLine3D(gates);
            setPreset(rig.preset || 'overview');
            rig.theta = rig.dTheta; rig.phi = rig.dPhi; rig.radius = rig.dRadius;
            rig.target.copy(rig.dTarget);
            renderer.shadowMap.needsUpdate = true;
        }
        syncSize3D();
        frameCount++;

        const t0 = performance.now();

        /* 1. Camera damping, First-Person Aisle Walkthrough, Cinematic Handheld Dolly & Hero Turntable */
        const clampedDt = Math.min(0.05, Math.max(0.001, dt));
        if (rig.preset === 'walk') {
            rig.walkFrac = ((rig.walkFrac || 0) + clampedDt * 0.042) % 1;
            const wx = -lineHalfSpan + 1.4 + rig.walkFrac * (lineHalfSpan * 2 - 2.8);
            const bobY = 1.66 + Math.sin(rig.walkFrac * Math.PI * 36) * 0.022;
            const swayZ = 2.48 + Math.cos(rig.walkFrac * Math.PI * 18) * 0.035;
            camera.position.set(wx, bobY, swayZ);
            camera.lookAt(wx + 3.4, 1.42 + Math.sin(rig.walkFrac * Math.PI * 6) * 0.08, -0.35);
            rig.target.set(wx + 2.6, 1.35, -0.25);
            rig.radius = 4.6;
        } else if (rig.preset === 'cine') {
            rig.cineT = (rig.cineT || 0) + clampedDt;
            const ct = rig.cineT;
            const panX = Math.sin(ct * 0.22) * (lineHalfSpan * 0.48);
            /* Gentle handheld camera micro-drift */
            const driftX = Math.sin(ct * 1.13) * 0.065 + Math.cos(ct * 2.17) * 0.025;
            const driftY = Math.cos(ct * 0.91) * 0.045 + Math.sin(ct * 1.83) * 0.020;
            const driftZ = Math.sin(ct * 0.77) * 0.050;
            camera.position.set(panX + 3.6 + driftX, 2.55 + driftY, 5.15 + driftZ);
            rig.target.set(panX - 0.35 + driftX * 0.4, 1.28 + driftY * 0.3, -0.35);
            camera.lookAt(rig.target);
            rig.radius = camera.position.distanceTo(rig.target);
        } else {
            if (inspectTarget && inspectTarget.rb && inspectTarget.heroTgt) {
                /* Keep the hero frame locked to the robot as the 7th axis travels. */
                const followX = inspectTarget.rb.root.position.x;
                const nestX = inspectTarget.nestX == null ? followX + 1.46 : inspectTarget.nestX;
                const frameX = followX * 0.46 + nestX * 0.54;
                const dx = frameX - (inspectTarget.followX == null ? frameX : inspectTarget.followX);
                inspectTarget.followX = frameX;
                inspectTarget.heroTgt.x = frameX + (inspectTarget.tgtDx || 0);
                rig.dTarget.copy(inspectTarget.heroTgt);
                if (dx) {
                    rig.target.x += dx;
                }
            }
            if (rig.autoOrbit) rig.dTheta += dt * (inspectTarget ? 0.10 : 0.18);
            const damp = 1 - Math.exp(-8.5 * clampedDt);
            rig.theta += (rig.dTheta - rig.theta) * damp;
            rig.phi += (rig.dPhi - rig.phi) * damp;
            rig.radius += (rig.dRadius - rig.radius) * damp;
            rig.target.lerp(rig.dTarget, damp);
            applyCameraImmediate();
        }

        /* 2. Animate Overhead 5-Ton Bridge Crane, Live Andon Board & Conveyor Rollers */
        if (craneGroup) {
            craneGroup.position.x = Math.sin(L.sim * 0.08 + B.getParams().seed * 0.13) * (lineHalfSpan * 0.72);
        }
        if (andonBoardCtx && andonBoardTex && (L.sim - lastAndonTick > 0.95 || L.sim < lastAndonTick)) {
            lastAndonTick = L.sim;
            const g = andonBoardCtx;
            g.fillStyle = '#181c21';
            g.fillRect(0, 0, 512, 128);
            g.strokeStyle = '#48525e'; g.lineWidth = 4; g.strokeRect(4, 4, 504, 120);
            drawHartwellMark(g, 16, 12, 28);
            g.fillStyle = '#d4ad4e';
            g.font = '700 20px "Space Mono", monospace';
            g.fillText('HARTWELL LINE 04  ·  SAMPLE PLANT DATA', 52, 34);
            const jph  = Math.round((mtr.takt > 0 ? 3600 / mtr.takt : 244) * (mtr.oee || 0.74));
            const anyFlt = gates.some(s => s.down);
            g.fillStyle = anyFlt ? '#d65242' : '#43a86b';
            g.font = '700 34px "Space Mono", monospace';
            g.fillText(anyFlt ? 'ANDON HOLD' : 'LINE RUN', 22, 86);
            g.fillStyle = '#eef2f6';
            g.font = '700 28px "Space Mono", monospace';
            g.fillText('JPH ' + jph + '   TAKT ' + (mtr.takt || 14.7).toFixed(1) + 's', 22, 116);
            andonBoardTex.needsUpdate = true;
        }
        if (rollerInst && rollerMatrices.length && Math.abs(L.beltPos - lastBeltPos) > 0.0005) {
            lastBeltPos = L.beltPos;
            const beltTravel = L.beltPos * (BELT_SPEED / 34);
            const rollAng = beltTravel / 0.065;
            _q.setFromAxisAngle(_v3b.set(1, 0, 0), Math.PI / 2);
            _spinQ.setFromAxisAngle(_zAxis, rollAng);
            _q.multiply(_spinQ);
            for (let r = 0; r < rollerMatrices.length; r++) {
                _m4.compose(_v3.set(rollerMatrices[r], CONV_Y - 0.046, CONV_Z), _q, _s.set(0.092, 1.52, 0.092));
                rollerInst.setMatrixAt(r, _m4);
            }
            rollerInst.instanceMatrix.needsUpdate = true;
        }
        if (beltMesh) beltMesh.position.x = 0;
        if (beltSkin && BELT_TEX) {
            const beltTravel = L.beltPos * (BELT_SPEED / 34);
            BELT_TEX.offset.x = -beltTravel * 0.42;
        }
        if (beltCleatInst && beltCleatX.length) {
            const beltTravel = L.beltPos * (BELT_SPEED / 34);
            const shift = beltTravel % 0.52;
            for (let c = 0; c < beltCleatX.length; c++) {
                _m4.compose(_v3.set(beltCleatX[c] + shift, CONV_Y + 0.008, CONV_Z), _q.identity(), _s.set(0.055, 0.016, 0.80));
                beltCleatInst.setMatrixAt(c, _m4);
            }
            beltCleatInst.instanceMatrix.needsUpdate = true;
        }
        if (hazeInst) hazeInst.visible = !(inspectTarget || rig.preset === 'closeup' || rig.radius < 8.2);
        scene.fog.density = inspectTarget ? 0.0012 : (rig.radius < 8.2 ? 0.004 : 0.0165);

        /* 2b. Animate Autonomous Mobile Robots (AMRs) with Smooth S-Curve Accel/Braking & Chassis Pitch-Dip */
        for (let a = 0; a < amrFleet.length; a++) {
            const amr = amrFleet[a];
            const cyc = ((L.sim * amr.speed + amr.phase) % 2);
            const raw = cyc <= 1 ? cyc : (2 - cyc);
            /* Dwell 8% at each dock end + smooth quintic S-curve accel/decel */
            const u = Math.max(0, Math.min(1, (raw - 0.08) / 0.84));
            const tPos = u * u * u * (u * (u * 6 - 15) + 10);
            const accel = (u > 0.01 && u < 0.99) ? (60 * u * (1 - u) * (1 - 2 * u)) : 0;
            const heading = cyc <= 1 ? 0 : Math.PI;
            amr.group.position.set(-lineHalfSpan + 1.6 + tPos * (lineHalfSpan * 2 - 3.2), 0, amr.z);
            amr.group.rotation.y = heading;
            amr.group.rotation.z = Math.max(-0.025, Math.min(0.025, -accel * 0.004));
        }
        for (let f = 0; f < infeedParts.length; f++) {
            const ip = infeedParts[f];
            const beltTravel = L.beltPos * (BELT_SPEED / 34);
            const span = Math.max(0.2, ip.z1 - ip.z0);
            const frac = ((beltTravel / span) + f * 0.37) % 1;
            ip.mesh.position.z = ip.z0 + span * frac;
            ip.mesh.rotation.set(0, 0, 0);
        }
        if (detailLodGroup) detailLodGroup.visible = !(isMobile() && rig.radius > 24);
        if (locatorInst) locatorInst.visible = !(isMobile() && rig.radius > 16);

        /* 3. Update All 6-Axis (+ 7th-Axis RTU / Dual-Arm / ATC) Robots, Clamps, Physics Sparks, Extraction Smoke & Dynamic Arc Lights */
        const focusSt = B.activeRobotStation(gates, mtr);
        const focusRoom = focusSt ? focusSt.rm.n : -1;
        let partIdx = 0;
        let plasmaLit = false, weldLit = false, laserLit = false, paintLit = false, metroLit = false;
        const allowDynLights = !isMobile() || rig.radius < 11.8;

        for (let i = 0; i < stationEntries.length; i++) {
            const ent = stationEntries[i];
            const st = gates[i];
            if (!st) continue;
            const m = L.machines.get(st.rm.n);
            const tel = B.robotCellTelemetry(st, m);
            const rb = ent.robot;
            const sp = ent.spec;

            /* 7th-Axis Linear RTU Travel (Floor Track & Overhead Inverted Gantry) */
            let rtuShift = 0;
            if (sp.rtu && !tel.down && !tel.dcsHold) {
                rtuShift = Math.sin(L.sim * 0.78 + i * 1.4) * (sp.rtu === 'overhead' ? 0.68 : 0.72);
            }
            rb.root.position.x = ent.x + rtuShift;
            /* Contact shadow stays under the base while the 7th axis travels. */
            if (robotAoInst && typeof ent.robotAoIndex === 'number') {
                const shadowZ = sp.rtu === 'overhead' ? ent.baseZ : ROB_Z + 0.48;
                const shadowS = sp.rtu === 'overhead' ? 2.15 : 2.28;
                _q.setFromAxisAngle(_v3b.set(1, 0, 0), -Math.PI / 2);
                _m4.compose(_v3.set(rb.root.position.x, 0.018, shadowZ), _q, _s.set(shadowS, sp.rtu === 'overhead' ? shadowS : 1.78, 1));
                robotAoInst.setMatrixAt(ent.robotAoIndex, _m4);
                robotAoInst.instanceMatrix.needsUpdate = true;
            }

            /* Live Automatic Tool Changer (ATC) Mid-Cycle Swap Choreography */
            let atcSwapping = false;
            if (sp.atc && rb.toolB) {
                const cyclePh = ((L.sim * 0.09 + i * 0.11) % 1);
                const split = ent.prog === 'PRESS' ? 0.78 : 0.58;
                const useB = (tel.mode === 'setup') || (cyclePh > split);
                atcSwapping = (cyclePh > split - 0.04 && cyclePh < split + 0.03) || (cyclePh > 0.96);
                const want = useB ? 'B' : 'A';
                if (rb.activeTool !== want) {
                    rb.activeTool = want;
                    rb.toolA.group.visible = !useB;
                    rb.toolB.group.visible = useB;
                    if (ent.atcPocketA) ent.atcPocketA.visible = useB;
                    if (ent.atcPocketB) ent.atcPocketB.visible = !useB;
                    rb.tcpLocal.position.copy(useB ? rb.toolB.tcp : rb.toolA.tcp);
                }
            }

            /* Exact DH Joint Angles from our closed-form Pieper IK + S-curve engine (or ATC dock pose) */
            if (atcSwapping && !tel.down) {
                rb.j1Pivot.rotation.y = 0.92;
                rb.j2Pivot.rotation.z = -0.35;
                rb.j3Pivot.rotation.z = -0.78;
                rb.j4Pivot.rotation.y = 0;
                rb.j5Pivot.rotation.z = -0.42;
                rb.j6Pivot.rotation.y = 0;
            } else if (rb.inverted && ent.prog === 'LASER') {
                /* Seed once, then the cut aim tracks from the previous pose. */
                if (!rb._laserSeeded) {
                    rb.j1Pivot.rotation.y = 0;
                    rb.j2Pivot.rotation.z = 0.22;
                    rb.j3Pivot.rotation.z = 0.48;
                    rb.j4Pivot.rotation.y = 0;
                    rb.j5Pivot.rotation.z = -0.42;
                    rb.j6Pivot.rotation.y = 0;
                    rb._laserSeeded = true;
                }
            } else if (rb.inverted) {
                /* Overhead inverted 7th-axis gantry robot reaches cleanly down over the BIW chassis */
                rb.j1Pivot.rotation.y = Math.sin(L.sim * 1.35 + i) * 0.34;
                rb.j2Pivot.rotation.z = -0.22 + Math.sin(L.sim * 1.9 + i) * 0.14;
                rb.j3Pivot.rotation.z = 0.34 + Math.cos(L.sim * 2.2 + i) * 0.16;
                rb.j4Pivot.rotation.y = Math.sin(L.sim * 1.1) * 0.25;
                rb.j5Pivot.rotation.z = -0.14;
                rb.j6Pivot.rotation.y = tel.q[5];
            } else {
                rb.j1Pivot.rotation.y = tel.q[0];
                /* Dwell on grasp/place, then a short servo settle with wrist overshoot */
                if (!rb._qHold) rb._qHold = tel.q.slice();
                const phaseKey = (tel.phase || '') + ':' + (tel.holding ? 1 : 0) + ':' + (tel.working ? 1 : 0);
                if (rb._phaseKey !== phaseKey) {
                    rb._phaseKey = phaseKey;
                    rb._dwellUntil = L.sim + (tel.holding || tel.working ? 0.20 : 0.12);
                    rb._settleUntil = L.sim + 0.55;
                }
                const dwelling = !tel.down && !tel.dcsHold && L.sim < (rb._dwellUntil || 0);
                const qUse = dwelling ? rb._qHold : tel.q;
                if (!dwelling) {
                    for (let qi = 0; qi < 6; qi++) rb._qHold[qi] = tel.q[qi];
                }
                let wristRing = 0;
                if (!tel.down && !tel.dcsHold && L.sim < (rb._settleUntil || 0)) {
                    const age = 0.55 - ((rb._settleUntil || 0) - L.sim);
                    wristRing = Math.sin(age * 22) * Math.exp(-age * 5.2) * 0.092;
                }
                rb.j1Pivot.rotation.y = qUse[0];
                rb.j2Pivot.rotation.z = -qUse[1];
                rb.j3Pivot.rotation.z = -qUse[2];
                rb.j4Pivot.rotation.y = qUse[3];
                rb.j5Pivot.rotation.z = -qUse[4] + wristRing;
                rb.j6Pivot.rotation.y = qUse[5] - wristRing * 0.72;
            }
            /* Actuating pneumatic fixture clamps swing shut, squeeze past seat, then settle */
            if (ent.clampL && ent.clampR) {
                const carries = ent.prog === 'DOCK' || ent.prog === 'ASRS' || ent.prog === 'PRESS' || ent.prog === 'PACK'
                    || ent.prog === 'ROBOT' || ent.prog === 'GANTRY' || ent.prog === 'CNC' || ent.prog === 'KITT';
                /* Carry cells open the clamps and drop the locators before the lift; process cells stay shut while the part is seated */
                const clamped = carries
                    ? !!(m && m.busy && !tel.holding && tel.phase !== 'PICK')
                    : !!(m && m.busy);
                if (clamped && !ent._wasClamped) ent._squeezeUntil = L.sim + 0.22;
                ent._wasClamped = clamped;
                const squeezing = clamped && L.sim < (ent._squeezeUntil || 0);
                const squeezeU = squeezing ? Math.max(0, (ent._squeezeUntil - L.sim) / 0.22) : 0;
                const tgtAng = clamped ? (-0.07 * Math.sin(squeezeU * Math.PI)) : 0.72;
                ent.clampL.rotation.x += (tgtAng - ent.clampL.rotation.x) * Math.min(1, clampedDt * 11);
                ent.clampR.rotation.x += (-tgtAng - ent.clampR.rotation.x) * Math.min(1, clampedDt * 11);
                ent._locatorShut = (ent._locatorShut || 0) + ((clamped ? 1 : 0) - (ent._locatorShut || 0)) * Math.min(1, clampedDt * 10);
                if (locatorInst) {
                    const locY = 1.06 - ent._locatorShut * 0.12;
                    const locH = 0.16 + ent._locatorShut * 0.05;
                    _m4.compose(_v3.set(ent.x - 0.28, locY, CONV_Z - 0.22), _q.identity(), _s.set(0.046, locH, 0.046));
                    locatorInst.setMatrixAt(i * 2, _m4);
                    _m4.compose(_v3.set(ent.x + 0.28, locY, CONV_Z + 0.22), _q.identity(), _s.set(0.046, locH, 0.046));
                    locatorInst.setMatrixAt(i * 2 + 1, _m4);
                }
            }
            if (stackWashInst && ent._washMode !== ent.lastMatMode) {
                ent._washMode = ent.lastMatMode;
                const washHex = ent.lastMatMode === 'fault' ? 0xe03b2b : (ent.lastMatMode === 'derate' ? 0xe69f28 : (ent.lastMatMode === 'idle' ? 0x6d7680 : 0x2ea05b));
                stackWashInst.setColorAt(i * 2, _washCol.setHex(washHex));
                stackWashInst.setColorAt(i * 2 + 1, _washCol.setHex(washHex));
                stackWashInst.userData.dirty = true;
            }
            /* Strict 3-tier LOD + skip expensive mechanism solves on far mobile overview */
            const closeDist = Math.abs(ent.x - rig.target.x);
            const showHero = (inspectTarget && inspectTarget.rb === rb) || (rig.radius <= 11.5 && closeDist < 5.5);
            const showMid  = showHero || !isMobile() || (rig.radius <= 11.8 && closeDist < 8.0);
            const farMobile = isMobile() && rig.radius > 11.8 && !showHero;
            if (!farMobile) updateRobotMechanisms(rb);
            setHeroLod(rb, showHero, showMid);
            if (rb.dressFlex) rb.dressFlex.visible = !isMobile() || showMid;

            /* Arm material state */
            const modeKey = tel.down ? 'fault' : (tel.dcsHold || tel.degraded || tel.mode === 'setup' ? 'derate' : (tel.mode === 'starve' ? 'idle' : 'run'));
            if (ent.lastMatMode !== modeKey) {
                ent.lastMatMode = modeKey;
                const mat = modeKey === 'fault' ? MAT.fanucFlt : (modeKey === 'idle' ? MAT.fanucIdle : (modeKey === 'derate' ? MAT.fanucDer : MAT.fanucRun));
                for (let k = 0; k < rb.paintable.length; k++) rb.paintable[k].material = mat;
                if (ent.companion && ent.companion.paintable.length) {
                    for (let k = 0; k < ent.companion.paintable.length; k++) ent.companion.paintable[k].material = mat;
                }
                ent.lensG.material = modeKey === 'run' ? MAT.lampRun : MAT.lampOff;
                ent.lensA.material = modeKey === 'derate' ? MAT.lampDer : MAT.lampOff;
                ent.lensR.material = modeKey === 'fault' ? MAT.lampFlt : MAT.lampOff;
            }

            if (ent.cellGlow) {
                ent.cellGlow.visible = !tel.down && (!!tel.working || ent.prog === 'PAINT' || ent.prog === 'METRO' || ent.prog === 'VISION' || ent.prog === 'TEST' || (rig.radius < 8.4 && (ent.prog === 'WELD' || ent.prog === 'LASER' || ent.prog === 'PRESS')));
                if (ent.prog === 'WELD') {
                    const flash = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(L.sim * 8.4 + i * 1.7)), 2);
                    const s = 0.07 + flash * 0.05;
                    ent.cellGlow.scale.set(s * 1.15, s * 0.78, s * 1.15);
                } else if (ent.prog === 'LASER' || ent.prog === 'PRESS') {
                    const pulse = 0.82 + 0.18 * Math.abs(Math.sin(L.sim * 4.4 + i));
                    const tall = ent.prog === 'LASER' ? 0.46 : 0.28;
                    const rad = ent.prog === 'LASER' ? 0.10 : 0.08;
                    ent.cellGlow.scale.set(rad * pulse, tall * pulse, rad * pulse);
                } else if (ent.prog === 'PAINT') {
                    const pulse = 0.96 + 0.06 * Math.sin(L.sim * 1.6 + i);
                    const hitX = ent.x - 1.06 + Math.sin(L.sim * 1.1 + i) * 0.04;
                    const hitZ = 1.24;
                    const hitY = 1.055;
                    ent.cellGlow.scale.set(0.28 * pulse, 0.18 * pulse, 1);
                    ent.cellGlow.position.set(hitX, hitY, hitZ);
                    ent.cellGlow.renderOrder = 9;
                    ent.cellGlow.visible = true;
                    const paintNear = rig.radius < 11.8 || Math.abs(rig.target.x - ent.x) < 3.2;
                    if (paintNear && !tel.down && !tel.dcsHold && !atcSwapping && (tel.working || rig.radius < 8.4)) {
                        aimPaintBell(rb, hitX, hitY + 0.30, hitZ);
                    }
                    if (ent.paintCone) {
                        ent.paintCone.visible = true;
                        ent.paintCone.position.set(0, 0, 0);
                        paintNozzleWorld(rb, _v3);
                        const kids = ent.paintCone.children;
                        for (let puff = 0; puff < kids.length; puff++) {
                            const t = kids.length < 2 ? 1 : puff / (kids.length - 1);
                            const mist = kids[puff];
                            mist.position.set(
                                _v3.x + (hitX - _v3.x) * t,
                                _v3.y + (hitY - _v3.y) * t,
                                _v3.z + (hitZ - _v3.z) * t
                            );
                            const rad = 0.046 + t * 0.098;
                            mist.scale.set(rad, rad * 1.08, 1);
                            mist.material.opacity = 0.66 + t * 0.22;
                        }
                    }
                    /* Booth smoke was filling the cell; the cone itself carries the mist. */
                    if (allowDynLights && !paintLit) {
                        paintLit = true;
                        flashPaint.position.set(ent.x - 1.06, 1.38, 1.24);
                        flashPaint.distance = 1.25;
                        flashPaint.intensity = 0.48 + 0.12 * Math.abs(Math.sin(L.sim * 3.2));
                    }
                } else {
                    ent.cellGlow.position.x = ent.x + Math.sin(L.sim * 1.8 + i) * 0.42;
                    if (allowDynLights && !metroLit) {
                        metroLit = true;
                        flashMetro.position.set(ent.x, 1.35, 0.05);
                        flashMetro.intensity = 1.55;
                    }
                }
            }

            /* Focus floor ring tracks robot along 7th-axis RTU */
            const isFocus = st.rm.n === focusRoom;
            ent.focusRing.visible = isFocus;
            ent.focusRing.position.x = ent.x + rtuShift;
            if (isFocus) ent.focusRing.material = tel.down ? MAT.focusFlt : MAT.focusRing;

            /* Active EOAT Process Effects + World-Space Pinpoint Plasma/Laser/Galvo Beams & Sparks */
            const actTool = (rb.activeTool === 'B' && rb.toolB) ? rb.toolB : rb.toolA;
            const otherTool = (rb.activeTool === 'B') ? rb.toolA : rb.toolB;
            if (otherTool) {
                if (otherTool.fxMesh) otherTool.fxMesh.visible = false;
                if (otherTool.kerfMesh) otherTool.kerfMesh.visible = false;
                if (otherTool.heldMesh) otherTool.heldMesh.visible = false;
            }
            const hasWorkpiece = !!(m && m.busy) || !!tel.working;
            const fxActive = !!(hasWorkpiece && !tel.down && !tel.dcsHold && !atcSwapping);
            if (actTool.fxMesh) {
                actTool.fxMesh.visible = fxActive && !(ent.worldBeam && (actTool.kind === 'plasma' || actTool.kind === 'fiberLaser' || actTool.kind === 'galvoLaser'));
                if (actTool.kerfMesh) actTool.kerfMesh.visible = false;
                if (fxActive && actTool.kind === 'servoSpot') {
                    /* Realistic spot-weld gun squeeze, dwell & pulsed arc flicker */
                    const sqPh = (L.sim * 2.2 + i) % 1;
                    const squeezed = sqPh > 0.22 && sqPh < 0.76;
                    if (actTool.weldJaw) actTool.weldJaw.position.y = squeezed ? 0.20 : 0.15;
                    /* World core owns the flash; the gun sphere would bloom into a second blob. */
                    actTool.fxMesh.visible = false;
                    actTool.fxMesh.scale.set(0.04, 0.04, 0.04);
                } else if (fxActive && actTool.kind === 'nutrunner') {
                    actTool.fxMesh.material = tel.degraded ? MAT.lampDer : MAT.lampRun;
                } else if (fxActive && actTool.kind === 'ecobell') {
                    /* World cone carries the spray onto the panel; the bell keeps only a tight mouth puff. */
                    actTool.fxMesh.visible = true;
                    actTool.fxMesh.scale.setScalar(0.42);
                }
            }
            /* World-Space Volumetric Laser/Plasma/Galvo Beam + Physics Sparks, Rising Extraction Smoke, Cooling Kerf & Dynamic Flash! */
            if (ent.worldBeam && ent.worldKerf) {
                const beamSrc = (ent.prog === 'WELD' && ent.companion && rb.activeTool === 'A') ? ent.companion : rb;
                const nearProcess = rig.radius < 8.4;
                const beamActive = !tel.down && !tel.dcsHold && (ent.prog === 'LASER' || ent.prog === 'PRESS' || ent.prog === 'WELD')
                    && (!!tel.working || fxActive || nearProcess);
                ent.worldBeam.visible = beamActive;
                if (ent.worldHalo) ent.worldHalo.visible = beamActive && ent.prog !== 'WELD';
                ent.worldKerf.visible = beamActive;
                if (ent.worldPlume) {
                    ent.worldPlume.visible = beamActive && ent.prog === 'LASER';
                    if (ent.worldPlume.userData.ribbon) ent.worldPlume.userData.ribbon.visible = false;
                }
                if (ent.laserFume) ent.laserFume.visible = false;
                if (beamActive) {
                    const nestDx = ent.prog === 'LASER' ? -0.62 : (ent.prog === 'WELD' ? 0.38 : (ent.prog === 'PRESS' ? 1.46 : 1.06));
                    const nestZ = ent.prog === 'DOCK' ? 1.36 : 1.28;
                    const kx = ent.x + nestDx + (ent.prog === 'LASER' ? 0.22 : 0) + Math.sin(L.sim * 2.8 + i * 1.3) * 0.12;
                    const kz = nestZ + Math.cos(L.sim * 2.2 + i * 0.9) * 0.10;
                    const ky = ent.prog === 'WELD' ? 1.22 : (ent.prog === 'LASER' ? 1.16 : 1.08);
                    /* Hold the head above the cut so the beam has a visible length from the nozzle to the panel. */
                    if (ent.prog === 'LASER' && !(isMobile() && rig.radius > 11.8)) aimOverheadLaser(beamSrc, kx, ky + 0.96, kz);
                    if (ent.prog === 'LASER') laserNozzleWorld(beamSrc, _v3);
                    else beamSrc.tcpLocal.getWorldPosition(_v3);
                    _v3b.set(kx, ky, kz);
                    _v3c.subVectors(_v3b, _v3);
                    const dist = Math.max(0.1, _v3c.length());
                    const flk = 0.85 + 0.35 * Math.sin(L.sim * 54 + i * 1.7);
                    /* Cylinder geo radius is 0.5, so scale is diameter-like */
                    const worldR = ent.prog === 'LASER' ? 0.016 : (ent.prog === 'WELD' ? 0.020 : (0.026 * flk));
                    const beamScale = worldR * 2;
                    const beamLen = ent.prog === 'WELD' ? 0.068 : dist;
                    _v3c.normalize();
                    if (ent.prog === 'WELD') {
                        /* Short core sits on the panel contact, not a long bar back toward the gun. */
                        ent.worldBeam.position.set(kx, ky + 0.016, kz);
                    } else {
                        ent.worldBeam.position.copy(_v3).addScaledVector(_v3c, dist * 0.5);
                    }
                    ent.worldBeam.scale.set(beamScale, beamLen, beamScale);
                    if (ent.prog === 'WELD') ent.worldBeam.quaternion.identity();
                    else ent.worldBeam.quaternion.setFromUnitVectors(_yAxis, _v3c);
                    ent.worldBeam.renderOrder = 6;
                    if (ent.prog === 'WELD' || ent.prog === 'LASER') {
                        ent.worldBeam.material.depthTest = false;
                        ent.worldBeam.renderOrder = 9;
                    }
                    if (ent.worldHalo) {
                        ent.worldHalo.position.copy(ent.worldBeam.position);
                        ent.worldHalo.quaternion.copy(ent.worldBeam.quaternion);
                        const haloMul = ent.prog === 'LASER' ? 1.16 : (ent.prog === 'WELD' ? 1.55 : 1.18);
                        ent.worldHalo.scale.set(beamScale * haloMul, beamLen * 0.96, beamScale * haloMul);
                    }
                    ent.worldKerf.position.copy(_v3b);
                    if (ent.prog === 'WELD') ent.worldKerf.position.y += 0.004;
                    const kerfW = ent.prog === 'WELD' ? 0.028 : (ent.prog === 'LASER' ? 0.046 : 0.07);
                    const kerfH = ent.prog === 'WELD' ? 0.018 : (ent.prog === 'LASER' ? 0.034 : 0.035);
                    ent.worldKerf.scale.set(kerfW * flk, kerfH * flk, kerfW * flk);
                    ent.worldKerf.renderOrder = 10;
                    if (ent.prog === 'WELD' || ent.prog === 'LASER') ent.worldKerf.material.depthTest = false;
                    if (ent.worldPlume) {
                        /* Thin gray plume rises from the hit, beside the beam and clear of it. */
                        const plumeH = 1.08 + 0.04 * Math.sin(L.sim * 2.1);
                        ent.worldPlume.position.set(kx + 0.30, ky + plumeH * 0.46, kz + 0.04);
                        ent.worldPlume.scale.set(0.42, plumeH, 1);
                        ent.worldPlume.quaternion.copy(camera.quaternion);
                        ent.worldPlume.rotation.z += 0.06 * Math.sin(L.sim * 1.7);
                        ent.worldPlume.renderOrder = 12;
                        if (ent.cellGlow && ent.prog === 'LASER') {
                            ent.cellGlow.position.set(kx, ky + 0.01, kz);
                            ent.cellGlow.scale.set(0.045, 0.03, 0.045);
                        }
                    }

                    /* Dynamic flickering arc point lights bouncing off nearby robot, BIW steel & epoxy floor! */
                    if (allowDynLights && ent.prog === 'PRESS' && !plasmaLit) {
                        plasmaLit = true;
                        flashPlasma.position.set(kx, ky + 0.18, kz);
                        flashPlasma.distance = 1.35;
                        flashPlasma.intensity = 0.48 + 0.10 * Math.abs(Math.sin(L.sim * 47));
                    } else if (allowDynLights && ent.prog === 'WELD' && !weldLit) {
                        weldLit = true;
                        flashWeld.position.set(kx, ky + 0.10, kz);
                        flashWeld.distance = 0.92;
                        flashWeld.intensity = (tel.working || fxActive ? 0.42 : 0.18) + 0.10 * Math.abs(Math.sin(L.sim * 61));
                    } else if (allowDynLights && ent.prog === 'LASER' && !laserLit) {
                        laserLit = true;
                        flashLaser.position.set(kx, ky + 0.10, kz);
                        flashLaser.distance = 0.72;
                        flashLaser.intensity = (tel.working || fxActive ? 0.26 : 0.12) + 0.06 * Math.abs(Math.sin(L.sim * 53));
                    }

                    /* Emit physics-driven sparks / kerf / smoke — throttle hard in far mobile overview */
                    const farOverview = isMobile() && rig.radius > 18;
                    const midOverview = rig.radius > 22;
                    const sKind = ent.prog === 'PRESS' ? 1 : 0;
                    if (!farOverview) {
                        const emitN = midOverview ? 1 : (rig.radius < 8.2 ? (ent.prog === 'WELD' ? 6 : 3) : (ent.prog === 'PRESS' ? 4 : 2));
                        for (let e = 0; e < emitN; e++) {
                            const ang = Math.random() * Math.PI * 2;
                            const spd = 1.4 + Math.random() * 2.6;
                            if (ent.prog === 'WELD') {
                                spawnSpark(kx, ky + 0.02, kz, Math.cos(ang) * spd * 0.36, -0.85 - Math.random() * 1.15, Math.sin(ang) * spd * 0.36, 0.55 + Math.random() * 0.22, 2);
                                if (e === 0 || e === 2 || e === 4) spawnWeldDrop(kx, ky + 0.01, kz);
                            } else if (ent.prog === 'LASER') {
                                spawnSpark(kx, ky + 0.02, kz, Math.cos(ang) * spd * 0.55, 0.35 + Math.random() * 0.7, Math.sin(ang) * spd * 0.55, 0.16 + Math.random() * 0.12, sKind);
                            } else {
                                spawnSpark(kx, ky + 0.04, kz, Math.cos(ang) * spd, 1.7 + Math.random() * 2.6, Math.sin(ang) * spd, 0.28 + Math.random() * 0.26, sKind);
                            }
                        }
                        if (ent.prog !== 'WELD' && ent.prog !== 'LASER' && frameCount % (midOverview ? 4 : 2) === 0) spawnKerfGlow(kx, ky + 0.01, kz, sKind);
                        if (ent.prog === 'PRESS' && !midOverview && frameCount % 3 === (i % 3)) {
                            spawnSmoke(kx, ky + 0.12, kz, ent.x, 3.15, CONV_Z - 0.15);
                        }
                    }
                }
            }
            if (actTool.cupMesh) {
                const sucking = !!(tel.holding || (tel.phase === 'PICK' && (tel.toolPulse || 0) > 0.48));
                actTool.cupMesh.scale.y += ((sucking ? 0.42 : 1) - actTool.cupMesh.scale.y) * Math.min(1, clampedDt * 10);
                actTool.cupMesh.position.y = sucking ? -0.045 : 0;
            }
            if (actTool.jawL && actTool.jawR) {
                const shut = !!(tel.holding || (tel.phase === 'PICK' && (tel.toolPulse || 0) > 0.48));
                const jawX = shut ? 0.055 : 0.18;
                actTool.jawL.position.x += (-jawX - actTool.jawL.position.x) * Math.min(1, clampedDt * 12);
                actTool.jawR.position.x += (jawX - actTool.jawR.position.x) * Math.min(1, clampedDt * 12);
            }
            if (actTool.heldMesh) {
                const fastenerPick = ent.prog === 'ASSY' && actTool.kind === 'nutrunner';
                actTool.heldMesh.visible = fastenerPick
                    ? (!!tel.working && !tel.down && !atcSwapping)
                    : (!!tel.holding && !atcSwapping);
                if (actTool.heldMesh.visible && !fastenerPick) {
                    actTool.heldMesh.material = MAT.panelSteel;
                    actTool.heldMesh.geometry = panelGeoFor(ent.prog);
                    const heldHole = actTool.heldMesh.children[0];
                    if (heldHole) {
                        heldHole.geometry = holeGeoFor(ent.prog);
                        heldHole.material = MAT.panelHole;
                    }
                }
                if (inspectTarget && inspectTarget.rb === rb) actTool.heldMesh.visible = false;
                const heldBase = actTool.heldMesh.userData.base;
                if (heldBase) actTool.heldMesh.position.copy(heldBase);
                actTool.heldMesh.rotation.set(0, 0, 0);
            }
            if (tel.holding && actTool.fxMesh) {
                actTool.fxMesh.visible = false;
                if (actTool.kerfMesh) actTool.kerfMesh.visible = false;
            }

            /* Companion Coordinated Robots (ST05 Dual-Arm Galvo Welder, ST06 CRX Cobot, ST08 Overhead Vision Robot) */
            if (ent.companion) {
                const cp = ent.companion;
                const cpActive = !tel.down && !tel.dcsHold;
                const tPhase = L.sim * 1.45 + i * 1.7;
                if (cp.inverted) {
                    cp.j1Pivot.rotation.y = Math.sin(tPhase * 0.8) * 0.36;
                    cp.j2Pivot.rotation.z = -0.18 + Math.sin(tPhase) * 0.14;
                    cp.j3Pivot.rotation.z = 0.28 + Math.cos(tPhase * 1.2) * 0.14;
                    cp.j5Pivot.rotation.z = -0.16;
                } else {
                    cp.j1Pivot.rotation.y = 0.18 + Math.sin(tPhase) * 0.28;
                    cp.j2Pivot.rotation.z = -0.32 - Math.sin(tPhase * 1.3) * 0.18;
                    cp.j3Pivot.rotation.z = -0.66 + Math.cos(tPhase * 1.1) * 0.18;
                    cp.j5Pivot.rotation.z = -0.52;
                }
                const cpFx = cpActive && (hasWorkpiece || ent.prog === 'ASSY');
                if (cp.toolA.fxMesh) {
                    cp.toolA.fxMesh.visible = cpFx && cp.toolA.kind !== 'galvoLaser';
                    if (cp.toolA.kerfMesh) cp.toolA.kerfMesh.visible = false;
                }
                if (cp.toolA.heldMesh) {
                    cp.toolA.heldMesh.visible = ent.prog === 'ASSY' && cpFx && Math.sin(tPhase * 1.6) > -0.15;
                }
                const showCpHero = (inspectTarget && inspectTarget.rb === cp) || (rig.radius <= 11.5 && closeDist < 5.5);
                const showCpMid  = showCpHero || !isMobile() || (rig.radius <= 11.8 && closeDist < 8.0);
                if (!(isMobile() && rig.radius > 22 && !showCpHero)) updateRobotMechanisms(cp);
                setHeroLod(cp, showCpHero, showCpMid);
                if (cp.dressFlex) cp.dressFlex.visible = !isMobile() || showCpMid;
            }

            /* Live-Rotating 180° Rotary Index Turntable (ST02 ASRS), Digital-Twin Hologram (ST08 METRO) & EOL Plunge Gantry (ST09 TEST) */
            if (ent.turntable && !tel.down) {
                ent.turntable.rotation.y = Math.floor(L.sim * 0.25) * Math.PI + Math.min(1, ((L.sim * 0.25) % 1) * 4) * Math.PI;
            }
            if (ent.holoMesh) {
                ent.holoMesh.rotation.y = L.sim * 0.55;
                ent.holoMesh.position.y = 1.84 + Math.sin(L.sim * 2.2) * 0.06;
            }
            if (ent.eolHead) {
                const targetY = (tel.working && !tel.down) ? 1.30 : 1.92;
                ent.eolHead.position.y += (targetY - ent.eolHead.position.y) * Math.min(1, dt * 6);
            }

            /* Cell part travels into the station nest, then hides while a carry robot holds it. */
            if (cellFlowBlank) {
                const carries = ent.prog === 'DOCK' || ent.prog === 'ASRS' || ent.prog === 'PRESS' || ent.prog === 'PACK'
                    || ent.prog === 'ROBOT' || ent.prog === 'GANTRY' || ent.prog === 'CNC' || ent.prog === 'KITT';
                const nestDx = ent.prog === 'PAINT' || ent.prog === 'TEST' ? -1.06 : (ent.prog === 'LASER' ? -0.62 : (ent.prog === 'WELD' ? 0.38 : (ent.prog === 'PRESS' ? 1.46 : 1.06)));
                const nestZ = ent.prog === 'DOCK' ? 1.36 : 1.28;
                const nearCell = rig.radius < 7.4 && Math.abs(rig.target.x - ent.x) < 2.6;
                const heroHold = !!(inspectTarget && inspectTarget.entry === ent && ent.prog === 'PRESS');
                const park = heroHold || !!(m && m.busy) || !!tel.working;
                const hidden = !heroHold && (ent.prog === 'PACK' || ((carries && tel.holding) && !nearCell));
                const beltTravel = L.beltPos * (BELT_SPEED / 34);
                const span = Math.max(0.5, nestDx + 1.28);
                const uFlow = ((beltTravel / span) + i * 0.27) % 1;
                const kindNow = panelKindFor(ent.prog);
                const heroDoor = !!(inspectTarget && ent.prog === 'PRESS' && kindNow === 'door');
                const stopX = ent.x + 0.46;
                let xFlow = park ? (ent.x + nestDx) : (ent.x - 1.28 + uFlow * span);
                /* Stop lifts as the panel reaches it and stays up long enough to read.
                   The panel waits level on the belt, then coasts on at belt speed. */
                let stopRaised = park;
                if (park || hidden) {
                    ent.stopHoldUntil = 0;
                    ent.stopCoast = null;
                }
                if (!park && !hidden) {
                    const pathStart = ent.x - 1.28;
                    const pathEnd = pathStart + span;
                    const holdX = stopX - 0.40;
                    const nowMs = performance.now();
                    if (pathEnd > stopX - 0.08) {
                        const uArrive = (holdX - pathStart) / span;
                        if (ent.stopSeenU != null && uFlow + 0.12 < ent.stopSeenU) ent.stopArmed = true;
                        if (ent.stopArmed == null) ent.stopArmed = uFlow < uArrive;
                        ent.stopSeenU = uFlow;
                        if (ent.stopHoldUntil && nowMs < ent.stopHoldUntil) {
                            stopRaised = true;
                            xFlow = holdX;
                        } else {
                            if (ent.stopHoldUntil && nowMs >= ent.stopHoldUntil) {
                                ent.stopHoldUntil = 0;
                                ent.stopCoast = beltTravel;
                                ent.stopArmed = false;
                            }
                            if (ent.stopCoast != null) {
                                xFlow = holdX + (beltTravel - ent.stopCoast);
                                if (xFlow >= pathEnd - 0.02) {
                                    ent.stopCoast = null;
                                    ent.stopArmed = true;
                                    xFlow = pathStart;
                                }
                            } else if (ent.stopArmed && uFlow >= uArrive) {
                                ent.stopHoldUntil = nowMs + 900;
                                ent.stopArmed = false;
                                stopRaised = true;
                                xFlow = holdX;
                            }
                        }
                    } else if (uFlow > 0.70 && uFlow < 0.88) {
                        stopRaised = true;
                    }
                }
                const yFlow = park ? NEST_SEAT : BELT_SEAT;
                const zFlow = park ? nestZ : CONV_Z;
                if (hidden) {
                    _m4.compose(_v3.set(0, -4, 0), _q.identity(), _s.set(0.001, 0.001, 0.001));
                } else {
                    _q.identity();
                    _m4.compose(_v3.set(xFlow, yFlow, zFlow), _q, _s.set(PART_SCALE, PART_SCALE, PART_SCALE));
                }
                const kind = panelKindFor(ent.prog);
                const hideM = new THREE.Matrix4().compose(_v3c.set(0, -4, 0), _q.identity(), _s.set(0.001, 0.001, 0.001));
                const showBlank = kind === 'blank' && !hidden;
                if (showBlank) {
                    cellFlowBlank.setMatrixAt(i, _m4);
                    if (cellFlowHoles) cellFlowHoles.setMatrixAt(i, _m4);
                } else {
                    cellFlowBlank.setMatrixAt(i, hideM);
                    if (cellFlowHoles) cellFlowHoles.setMatrixAt(i, hideM);
                }
                if (cellFlowDoor) cellFlowDoor.setMatrixAt(i, kind === 'door' && !hidden ? _m4 : hideM);
                if (cellFlowHood) cellFlowHood.setMatrixAt(i, kind === 'hood' && !hidden ? _m4 : hideM);
                if (cellFlowFender) cellFlowFender.setMatrixAt(i, kind === 'fender' && !hidden ? _m4 : hideM);
                if (cellFlowHoleDoor) cellFlowHoleDoor.setMatrixAt(i, kind === 'door' && !hidden ? _m4 : hideM);
                if (cellFlowHoleHood) cellFlowHoleHood.setMatrixAt(i, kind === 'hood' && !hidden ? _m4 : hideM);
                if (cellFlowHoleFender) cellFlowHoleFender.setMatrixAt(i, kind === 'fender' && !hidden ? _m4 : hideM);
                if (cellFlowOil) {
                    const spots = oilSpotsFor(kind);
                    for (let s = 0; s < 4; s++) {
                        if (hidden) {
                            cellFlowOil.setMatrixAt(i * 4 + s, hideM);
                        } else {
                            const sp = spots[s];
                            _q.identity();
                            _m4.compose(
                                _v3.set(xFlow + sp[0] * PART_SCALE, yFlow + sp[1] * PART_SCALE, zFlow + sp[2] * PART_SCALE),
                                _q,
                                _s.set(sp[3] * PART_SCALE, 0.004 * PART_SCALE, sp[4] * PART_SCALE)
                            );
                            cellFlowOil.setMatrixAt(i * 4 + s, _m4);
                        }
                    }
                }
                if (cellFlowFilm) {
                    if (hidden) {
                        cellFlowFilm.setMatrixAt(i, hideM);
                    } else {
                        const filmX = kind === 'door' ? 0.54 : (kind === 'hood' ? 0.66 : 0.52);
                        const filmZ = kind === 'door' ? 0.68 : 0.32;
                        _q.setFromAxisAngle(_v3b.set(1, 0, 0), -Math.PI / 2);
                        _m4.compose(
                            _v3.set(xFlow - 0.03 * PART_SCALE, yFlow + 0.024 * PART_SCALE, zFlow),
                            _q,
                            _s.set(filmX * PART_SCALE, filmZ * PART_SCALE, 1)
                        );
                        cellFlowFilm.setMatrixAt(i, _m4);
                        _q.identity();
                    }
                }
                if (stopInst) {
                    const stopUp = stopRaised ? 0.86 : 0.12;
                    const stopH = 0.08 + stopUp;
                    const stopY = CONV_Y + 0.02 + stopUp * 0.5;
                    const stopZ = 1.48;
                    _m4.compose(_v3.set(ent.x + 0.46, stopY, stopZ), _q.identity(), _s.set(0.16, stopH, 0.12));
                    stopInst.setMatrixAt(i, _m4);
                    if (stopCapInst) {
                        _m4.compose(_v3.set(ent.x + 0.46, stopY + stopH * 0.5 + 0.016, stopZ), _q.identity(), _s.set(0.24, 0.036, 0.17));
                        stopCapInst.setMatrixAt(i, _m4);
                    }
                }
                if (ent.prog === 'PACK' && cellFlowPack) {
                    const packHidden = !!(tel.holding);
                    cellFlowPack.visible = !packHidden;
                    if (!packHidden) {
                        const packPark = !!(m && m.busy);
                        const beltTravel = L.beltPos * (BELT_SPEED / 34);
                        const uPack = (beltTravel / 2.26) % 1;
                        cellFlowPack.rotation.set(0, 0, 0);
                        cellFlowPack.scale.set(0.92, 0.92, 0.92);
                        cellFlowPack.position.set(
                            packPark ? ent.x + 1.06 : ent.x - 1.20 + uPack * 2.26,
                            packPark ? NEST_SEAT : BELT_SEAT,
                            packPark ? 1.28 : CONV_Z
                        );
                    }
                }
            }

            /* Seated BIW Skillet Part in station fixture while working / blocked / down */
            const closeNest = rig.radius < 7.4 && Math.abs(rig.target.x - ent.x) < 2.6;
            if (m && m.busy && !tel.holding && partIdx < MAX_PARTS && !closeNest && !cellFlowBlank && !(inspectTarget && inspectTarget.entry === ent && ent.prog === 'PRESS')) {
                const p = partPool[partIdx++];
                p.visible = true;
                p.position.set(ent.x, BELT_SEAT, CONV_Z);
                const coated = i >= Math.floor(stationEntries.length * 0.62);
                const sm = coated ? MAT.skuCoat : (m.busy.sku === 'B' ? MAT.skuB : (m.busy.sku === 'C' ? MAT.skuC : MAT.skuA));
                const scB = m.busy.sku === 'B' ? 1.12 : (m.busy.sku === 'C' ? 0.88 : 1.0);
                dressConveyorPart(p, i, ent.prog, sm, scB, i >= 3);
            }
            /* Queued supermarket parts waiting upstream of station */
            if (m && m.queue && m.queue.length) {
                for (let qi = 0; qi < m.queue.length && partIdx < MAX_PARTS; qi++) {
                    const p = partPool[partIdx++];
                    p.visible = true;
                    const holdX = ent.x - 1.05 - qi * 0.85;
                    const beltTravel = L.beltPos * (BELT_SPEED / 34);
                    const qp = m.queue[qi];
                    if (qp._rideX == null) qp._rideX = holdX - 1.35;
                    if (qp._rideBelt == null) qp._rideBelt = beltTravel;
                    const rideDx = Math.max(0, beltTravel - qp._rideBelt);
                    qp._rideBelt = beltTravel;
                    qp._rideX = Math.min(holdX, qp._rideX + rideDx);
                    p.position.set(qp._rideX, BELT_SEAT, CONV_Z);
                    const qSku = m.queue[qi].sku;
                    const coated = i > Math.floor(stationEntries.length * 0.62);
                    const sm = coated ? MAT.skuCoat : (qSku === 'B' ? MAT.skuB : (qSku === 'C' ? MAT.skuC : MAT.skuA));
                    dressConveyorPart(p, i, ent.prog, sm, 1, i >= 4);
                }
            }
        }
        if (cellFlowBlank) cellFlowBlank.instanceMatrix.needsUpdate = true;
        if (cellFlowDoor) cellFlowDoor.instanceMatrix.needsUpdate = true;
        if (cellFlowHood) cellFlowHood.instanceMatrix.needsUpdate = true;
        if (cellFlowFender) cellFlowFender.instanceMatrix.needsUpdate = true;
        if (cellFlowFilm) cellFlowFilm.instanceMatrix.needsUpdate = true;
        if (cellFlowOil) cellFlowOil.instanceMatrix.needsUpdate = true;
        if (cellFlowHoles) cellFlowHoles.instanceMatrix.needsUpdate = true;
        if (cellFlowHoleDoor) cellFlowHoleDoor.instanceMatrix.needsUpdate = true;
        if (cellFlowHoleHood) cellFlowHoleHood.instanceMatrix.needsUpdate = true;
        if (cellFlowHoleFender) cellFlowHoleFender.instanceMatrix.needsUpdate = true;
        if (stopInst) stopInst.instanceMatrix.needsUpdate = true;
        if (stopCapInst) stopCapInst.instanceMatrix.needsUpdate = true;
        if (locatorInst) locatorInst.instanceMatrix.needsUpdate = true;
        if (stackWashInst && stackWashInst.userData.dirty && stackWashInst.instanceColor) {
            stackWashInst.instanceColor.needsUpdate = true;
            stackWashInst.userData.dirty = false;
        }
        /* Discrete sheen planes read as hard floor bands; the wet floor itself carries the reflection. */
        if (wetSheenInst) wetSheenInst.visible = false;
        if (robotSheenInst) robotSheenInst.visible = false;
        const showHoles = !isMobile() || rig.radius <= 11.8;
        if (cellFlowHoles) cellFlowHoles.visible = showHoles;
        if (cellFlowHoleDoor) cellFlowHoleDoor.visible = showHoles;
        if (cellFlowHoleHood) cellFlowHoleHood.visible = showHoles;
        if (cellFlowHoleFender) cellFlowHoleFender.visible = showHoles;
        if (guardPolyInst) guardPolyInst.visible = !inspectTarget;
        if (rearPanelInst) rearPanelInst.visible = !inspectTarget;
        /* Status wash planes tint the wet epoxy into green and brown bands. Stack lamps carry the state. */
        if (stackWashInst) stackWashInst.visible = false;

        /* 4. In-Transit & Exiting Automotive BIW Skillet Parts on Conveyor */
        for (let k = 0; k < L.inTransit.length && partIdx < MAX_PARTS; k++) {
            const tr = L.inTransit[k];
            const fromE = stationEntries[tr.fromI], toE = stationEntries[tr.toI];
            if (!fromE || !toE) continue;
            const frac = Math.max(0, Math.min(1, tr.elapsed / Math.max(0.01, tr.dur)));
            const p = partPool[partIdx++];
            p.visible = true;
            p.position.set(fromE.x + (toE.x - fromE.x) * frac, BELT_SEAT, CONV_Z);
            const coated = tr.fromI >= Math.floor(stationEntries.length * 0.62);
            const sm = coated ? MAT.skuCoat : (tr.part.sku === 'B' ? MAT.skuB : (tr.part.sku === 'C' ? MAT.skuC : MAT.skuA));
            dressConveyorPart(p, tr.fromI, fromE.prog, sm, 1, tr.fromI >= 3);
        }
        for (let k = 0; k < L.exiting.length && partIdx < MAX_PARTS; k++) {
            const ex = L.exiting[k];
            const fromE = stationEntries[ex.fromI];
            if (!fromE) continue;
            const frac = Math.max(0, Math.min(1, ex.elapsed / Math.max(0.01, ex.dur)));
            const p = partPool[partIdx++];
            p.visible = true;
            p.position.set(fromE.x + 1.1 + ex.elapsed * BELT_SPEED, BELT_SEAT, CONV_Z);
            dressConveyorPart(p, 99, 'PACK', MAT.skuCoat, 1, true);
        }
        for (let k = partIdx; k < MAX_PARTS; k++) partPool[k].visible = false;

        /* 4b. Physics Sparks (gravity + floor bounce), Extraction Smoke & Cooling Kerf Trails */
        if (!plasmaLit) flashPlasma.intensity = 0;
        if (!weldLit) flashWeld.intensity = 0;
        if (!laserLit) flashLaser.intensity = 0;
        if (!paintLit) flashPaint.intensity = 0;
        if (!metroLit) flashMetro.intensity = 0;
        const floorY = 0.04;
        const leanFx = isMobile() && rig.radius > 20;
        smokeInst.visible = !leanFx;
        kerfTrailInst.visible = !leanFx;
        sparkInst.visible = !(leanFx && rig.radius > 26);
        /* On lean mobile overview, skip heavy smoke/kerf/spark simulation uploads */
        if (leanFx) {
            for (let s = 0; s < MAX_SMOKE; s++) smokePool[s].alive = false;
            for (let k = 0; k < MAX_KERFS; k++) kerfPool[k].alive = false;
            if (!sparkInst.visible) {
                for (let s = 0; s < MAX_SPARKS; s++) sparkPool[s].alive = false;
            }
        }
        if (sparkInst.visible) {
        for (let s = 0; s < MAX_SPARKS; s++) {
            const sp = sparkPool[s];
            if (!sp.alive) {
                _m4.makeScale(0, 0, 0);
                sparkInst.setMatrixAt(s, _m4);
                continue;
            }
            sp.age += clampedDt;
            if (sp.age >= sp.life) {
                sp.alive = false;
                _m4.makeScale(0, 0, 0);
                sparkInst.setMatrixAt(s, _m4);
                continue;
            }
            sp.vy -= 9.8 * clampedDt;
            sp.x += sp.vx * clampedDt;
            sp.y += sp.vy * clampedDt;
            sp.z += sp.vz * clampedDt;
            if (sp.y < floorY) {
                sp.y = floorY;
                sp.vy *= -0.28;
                sp.vx *= 0.62;
                sp.vz *= 0.62;
                if (Math.abs(sp.vy) < 0.35) sp.vy = 0;
            }
            const lifeFrac = 1 - sp.age / sp.life;
            const szS = (rig.radius < 2.2 ? 0.028 : (rig.radius < 6.2 ? 0.046 : 0.032)) + lifeFrac * 0.012;
            _v3b.set(sp.vx, sp.vy, sp.vz);
            if (_v3b.lengthSq() > 0.0004) _q.setFromUnitVectors(_zAxis, _v3b.normalize());
            else _q.identity();
            if (sp.kind === 2) _m4.compose(_v3.set(sp.x, sp.y, sp.z), _q, _s.set(szS * 0.28, szS * 0.28, szS * 1.85));
            else _m4.compose(_v3.set(sp.x, sp.y, sp.z), _q, _s.set(szS * 0.34, szS * 0.34, szS * 1.65));
            sparkInst.setMatrixAt(s, _m4);
            if (sp.kind === 1) _cTmp.setRGB(0.42 + 0.28 * lifeFrac, 0.78, 0.88);
            else _cTmp.setRGB(0.98, 0.86 + 0.10 * lifeFrac, 0.62 + 0.18 * lifeFrac);
            sparkInst.setColorAt(s, _cTmp);
        }
        sparkInst.instanceMatrix.needsUpdate = true;
        if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
        }
        weldDropInst.visible = !(leanFx && rig.radius > 22);
        for (let d = 0; d < MAX_WELD_DROPS; d++) {
            const drop = weldDrops[d];
            if (!drop.alive || !weldDropInst.visible) {
                if (drop.alive && !weldDropInst.visible) drop.alive = false;
                _m4.makeScale(0, 0, 0);
                weldDropInst.setMatrixAt(d, _m4);
                continue;
            }
            drop.age += clampedDt;
            if (drop.age >= drop.life || drop.y < 0.78) {
                drop.alive = false;
                _m4.makeScale(0, 0, 0);
                weldDropInst.setMatrixAt(d, _m4);
                continue;
            }
            drop.vy -= 6.4 * clampedDt;
            drop.x += drop.vx * clampedDt;
            drop.y += drop.vy * clampedDt;
            drop.z += drop.vz * clampedDt;
            const lifeFrac = 1 - drop.age / drop.life;
            const dropS = (rig.radius < 7.2 ? 0.026 : 0.016) * (0.78 + 0.22 * lifeFrac);
            _m4.compose(_v3.set(drop.x, drop.y, drop.z), _q.identity(), _s.set(dropS * 0.72, dropS * 1.85, dropS * 0.72));
            weldDropInst.setMatrixAt(d, _m4);
        }
        weldDropInst.instanceMatrix.needsUpdate = true;

        if (!leanFx) for (let s = 0; s < MAX_SMOKE; s++) {
            const sm = smokePool[s];
            if (!sm.alive) {
                _m4.makeScale(0, 0, 0);
                smokeInst.setMatrixAt(s, _m4);
                continue;
            }
            sm.age += clampedDt;
            if (sm.age >= sm.life) {
                sm.alive = false;
                _m4.makeScale(0, 0, 0);
                smokeInst.setMatrixAt(s, _m4);
                continue;
            }
            const pull = Math.min(1, sm.age / Math.max(0.2, sm.life * 0.65));
            sm.x += (sm.vx + (sm.hx - sm.x) * 0.55 * pull) * clampedDt;
            sm.y += (sm.vy + (sm.hy - sm.y) * 0.85 * pull) * clampedDt;
            sm.z += (sm.vz + (sm.hz - sm.z) * 0.55 * pull) * clampedDt;
            const lifeFrac = 1 - sm.age / sm.life;
            const sc = sm.sz * (0.42 + (1 - lifeFrac) * 0.85);
            _m4.compose(_v3.set(sm.x, sm.y, sm.z), camera.quaternion, _s.set(sc, sc, 1));
            smokeInst.setMatrixAt(s, _m4);
        }
        if (!leanFx) smokeInst.instanceMatrix.needsUpdate = true;

        if (!leanFx) for (let k = 0; k < MAX_KERFS; k++) {
            const kf = kerfPool[k];
            if (!kf.alive) {
                _m4.makeScale(0, 0, 0);
                kerfTrailInst.setMatrixAt(k, _m4);
                continue;
            }
            kf.age += clampedDt;
            if (kf.age >= kf.life) {
                kf.alive = false;
                _m4.makeScale(0, 0, 0);
                kerfTrailInst.setMatrixAt(k, _m4);
                continue;
            }
            const lifeFrac = 1 - kf.age / kf.life;
            const cool = Math.pow(lifeFrac, 1.6);
            const sx = kf.kind === 1 ? 0.08 + cool * 0.05 : 0.028 + cool * 0.016;
            const sy = kf.kind === 1 ? 0.018 + cool * 0.02 : 0.010 + cool * 0.008;
            _m4.compose(_v3.set(kf.x, kf.y, kf.z), _q.identity(), _s.set(sx, sy, sx));
            kerfTrailInst.setMatrixAt(k, _m4);
            if (kf.kind === 1) _cTmp.setRGB(0.45 + 0.5 * cool, 0.75 + 0.2 * cool, 0.95);
            else _cTmp.setRGB(1.0, 0.35 + 0.45 * cool, 0.08 + 0.12 * cool);
            kerfTrailInst.setColorAt(k, _cTmp);
        }
        if (!leanFx) {
            kerfTrailInst.instanceMatrix.needsUpdate = true;
            if (kerfTrailInst.instanceColor) kerfTrailInst.instanceColor.needsUpdate = true;
        }

        /* 5. Live DCS Space Check Interference Planes */
        const activeDcs = new Set((L.activeDcsZones || []).map(z => z.idx));
        for (let d = 0; d < dcsPlanes.length; d++) {
            dcsPlanes[d].mesh.material = activeDcs.has(dcsPlanes[d].idx) ? MAT.dcsHold : MAT.dcsClear;
        }

        /* 6. Render WebGL Frame — desktop HQ post (SSAO+Bloom+DoF); mobile stays single-pass with baked AO */
        const mobNow = isMobile();
        /* Far mobile overview: disable live shadow maps (baked floor AO + contact discs carry the read) */
        if (mobNow && rig.radius > 11.8) {
            sun.castShadow = false;
            renderer.shadowMap.enabled = false;
        } else {
            sun.castShadow = true;
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.autoUpdate = !mobNow;
            if (mobNow && (frameCount % 3 === 1)) renderer.shadowMap.needsUpdate = true;
        }
        const useHq = !mobNow && hqEnabled && USE_PHYS;
        const closeReflect = !!inspectTarget;
        const farPhoneOverview = mobNow && rig.radius > 11.8 && !inspectTarget;
        floorReflect.visible = !closeReflect && !farPhoneOverview;
        if (!closeReflect && !farPhoneOverview && (!mobNow || frameCount % 2 === 0)) updateFloorReflection();
        if (useHq) {
            const dofAmt = rig.preset === 'cine' ? 0.55 : 0.0;
            const focusZ = Math.max(2.2, Math.min(28, rig.radius * 0.92));
            postFx.render(scene, camera, dofAmt, focusZ);
        } else {
            renderer.render(scene, camera);
        }
        const drawMs = performance.now() - t0;
        perfStats.draws++;
        /* Ignore first 3 WebGL shader-compile warmup frames in steady-state frame timing */
        if (perfStats.draws > 3) {
            perfStats.avgDrawMs = perfStats.draws === 4 ? drawMs : (perfStats.avgDrawMs * 0.90 + drawMs * 0.10);
            perfStats.samples.push(drawMs);
            if (perfStats.samples.length > 90) perfStats.samples.shift();
            if (perfStats.samples.length >= 5) {
                const srt = perfStats.samples.slice().sort((a, b) => a - b);
                perfStats.p95DrawMs = srt[Math.min(srt.length - 1, Math.floor(srt.length * 0.95))] || drawMs;
            }
        }
        if (useHq && postFx.getSceneStats) {
            const ss = postFx.getSceneStats();
            perfStats.calls = ss.calls;
            perfStats.tris = ss.tris;
        } else {
            perfStats.calls = renderer.info.render.calls;
            perfStats.tris = renderer.info.render.triangles;
        }
        if (dt > 0) fpsSmooth = fpsSmooth * 0.9 + (1 / dt) * 0.1;

        /* 7. Station labels and status chips sit in the strip under the canvas. */
        const now = performance.now();
        if (now - lastLabelTick >= (mobNow ? 36 : 18)) {
            lastLabelTick = now;
            for (let i = 0; i < stationEntries.length; i++) {
                const ent = stationEntries[i];
                const st = gates[i];
                const m = L.machines.get(st.rm.n);
                const isFocus = st.rm.n === focusRoom;
                const isFault = m && (m.down || m.mode === 'andon');
                const isDcs = !!(m && m.dcsHold);
                const isDerate = !isFault && (isDcs || st.degraded || (m && m.mode === 'setup'));
                const isIdle = !isFault && !isDerate && (!m || m.mode === 'starve');
                const cls = 'lbl3d' + (isFocus ? ' is-focus' : '') + (isFault ? ' is-fault' : (isDerate ? ' is-derate' : (isIdle ? ' is-idle' : '')));
                if (ent.lastStateCls !== cls) { ent.lbl.className = cls; ent.lastStateCls = cls; }
                const sub = isFault ? (st.faultCode || 'FAULT') : (isDcs ? 'DCS HOLD' : (isDerate ? 'DERATE' : (isIdle ? 'IDLE' : 'RUN')));
                if (ent.lastSubTxt !== sub) { ent.lblSub.textContent = sub; ent.lastSubTxt = sub; }
            }
        }

        /* 8. Update HUD Stats (~4Hz) */
        if (now - lastHudTick >= 250) {
            lastHudTick = now;
            if (hudStat) {
                hudStat.innerHTML = '<strong>' + Math.round(fpsSmooth) + ' FPS</strong> · ' + perfStats.calls + ' calls · SAMPLE DATA';
            }
            if (hudFocus && focusSt && focusSt.rel) {
                const fEnt = stationEntries.find(e => e.roomN === focusSt.rm.n);
                const roleTag = (fEnt && fEnt.spec && fEnt.spec.tag && !mobNow) ? (' · ' + fEnt.spec.tag) : (' · ' + focusSt.rel.prof.robot.replace('FANUC ', ''));
                hudFocus.textContent = focusSt.rel.stnId + ' ' + focusSt.rm.program + roleTag;
            }
            if (oeeBadge && mtr) oeeBadge.textContent = 'OEE ' + Math.round((mtr.oee || 0) * 100) + '%';
            /* Update live J1-J6 joint telemetry on Hero Spec Card while inspecting */
            if (inspectTarget && inspectTarget.rb && rscJoints) {
                const ir = inspectTarget.rb;
                const deg = r => Math.round(r * 180 / Math.PI) + '°';
                const vals = [
                    deg(ir.j1Pivot.rotation.y),
                    deg(-ir.j2Pivot.rotation.z),
                    deg(-ir.j3Pivot.rotation.z),
                    ir.fam.axes === 4 ? 'LINK' : deg(ir.j4Pivot.rotation.y),
                    ir.fam.axes === 4 ? '0°' : deg(-ir.j5Pivot.rotation.z),
                    deg(ir.j6Pivot.rotation.y),
                ];
                const bs = rscJoints.querySelectorAll('b');
                for (let k = 0; k < 6 && k < bs.length; k++) bs[k].textContent = vals[k];
            }
        }
    }

    /* ---- High-Resolution 1960×1260 Architectural PNG Export from 3D WebGL ---- */
    function exportPng(seed, mtr) {
        const EW = 1960, EH = 1260;
        const prevW = lastW, prevH = lastH, prevAspect = camera.aspect;
        const prevDpr = renderer.getPixelRatio();
        renderer.setPixelRatio(1);
        renderer.setSize(EW, EH, false);
        camera.aspect = EW / EH;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);

        const out = document.createElement('canvas');
        out.width = EW; out.height = EH;
        const octx = out.getContext('2d');
        octx.drawImage(webglCanvas, 0, 0, EW, EH);

        /* Subtle architectural title block band along bottom */
        octx.fillStyle = 'rgba(252,251,248,0.92)';
        octx.fillRect(0, EH - 54, EW, 54);
        octx.strokeStyle = '#181b1f';
        octx.lineWidth = 1.5;
        octx.beginPath(); octx.moveTo(0, EH - 54); octx.lineTo(EW, EH - 54); octx.stroke();
        drawHartwellMark(octx, 16, EH - 42, 28);
        octx.fillStyle = '#181b1f';
        octx.font = '600 18px "Helvetica Neue", Inter, Arial, sans-serif';
        octx.fillText('HARTWELL ASSEMBLY PLANT  ·  LINE 04  ·  3D AUTOMATION LINE', 52, EH - 21);
        octx.fillStyle = '#525860';
        octx.font = '500 15px "Space Mono", monospace';
        octx.textAlign = 'right';
        octx.fillText('SEED ' + seed + '  ·  OEE ' + Math.round((mtr.oee || 0) * 100) + '%  ·  TAKT ' + (mtr.takt || 14.7).toFixed(1) + 'S  ·  SAMPLE PLANT DATA', EW - 36, EH - 21);

        /* Restore live viewport immediately */
        renderer.setPixelRatio(prevDpr);
        renderer.setSize(prevW || 960, prevH || 617, false);
        camera.aspect = prevAspect;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);

        out.toBlob(blob => {
            if (!blob) return;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = B.exportName('Line 3D', seed);
            a.click();
            URL.revokeObjectURL(a.href);
        }, 'image/png');
    }

    /* ---- Expose 3D Controller API ---- */
    window.__maint3d = {
        isActive: () => active3d,
        setMode3D,
        setPreset,
        flyToStation,
        inspectModel: inspectRobotByModel,
        exitInspect: () => exitRobotInspect(false),
        getInspectModel: () => (inspectTarget && inspectTarget.rb ? inspectTarget.rb.modelKey : null),
        renderFrame,
        exportPng,
        getStats: () => ({
            active: active3d,
            fps: Math.round(fpsSmooth),
            avgDrawMs: +perfStats.avgDrawMs.toFixed(2),
            p95DrawMs: +perfStats.p95DrawMs.toFixed(2),
            calls: perfStats.calls,
            tris: perfStats.tris,
            stations: stationEntries.length,
            preset: rig.preset,
            inspectModel: inspectTarget && inspectTarget.rb ? inspectTarget.rb.modelKey : null,
        }),
    };

    /* Activate 3D Hartwell Line 04 as the default hero view! */
    setMode3D(true);
})();
