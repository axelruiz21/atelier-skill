    /* ---- Damped Touch & Mouse Orbital Camera Rig with Smooth Fly-To ---- */
    const rig = {
        theta: 0.24, phi: 1.06, radius: 26,
        target: new THREE.Vector3(0, 1.25, -0.35),
        dTheta: 0.24, dPhi: 1.06, dRadius: 26,
        dTarget: new THREE.Vector3(0, 1.25, -0.35),
        autoOrbit: false,
        preset: 'overview',
        walkFrac: 0.14,
        walkT: 0,
        cineT: 0,
    };

    function applyCameraImmediate() {
        const sinP = Math.sin(rig.phi);
        camera.position.set(
            rig.target.x + rig.radius * sinP * Math.sin(rig.theta),
            rig.target.y + rig.radius * Math.cos(rig.phi),
            rig.target.z + rig.radius * sinP * Math.cos(rig.theta)
        );
        camera.lookAt(rig.target);
    }

    function setPreset(name) {
        if (name !== 'inspect' && inspectTarget) exitRobotInspect(true);
        if (!inspectTarget) {
            MAT.guardPoly.opacity = isMobile() ? 0.14 : 0.16;
            MAT.cleanGlass.opacity = isMobile() ? 0.06 : 0.07;
            MAT.laserGlass.opacity = isMobile() ? 0.20 : 0.24;
            MAT.guardReflect.opacity = 0.16;
            MAT.glassStreak.opacity = 0.94;
        }
        rig.preset = name;
        rig.walkT = 0;
        rig.cineT = 0;
        if (labelsHost) labelsHost.style.display = '';
        document.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('is-on', b.dataset.cam === name));
        const span = Math.max(24, lineHalfSpan * 2);
        if (name === 'overview') {
            /* Close aisle overview: near cells fill the frame, floor no longer dominates */
            rig.dTarget.set(isMobile() ? -4.2 : -4.6, isMobile() ? 1.28 : 1.02, 0.42);
            rig.dTheta = 0.16; rig.dPhi = isMobile() ? 1.08 : 1.08;
            rig.dRadius = isMobile() ? 12.2 : 10.8;
        } else if (name === 'iso') {
            rig.dTarget.set(0, 1.10, -0.30);
            rig.dTheta = 0.56; rig.dPhi = 0.94; rig.dRadius = Math.min(48, span * (isMobile() ? 0.96 : 0.72));
        } else if (name === 'top') {
            rig.dTarget.set(0, 0.35, -0.45);
            rig.dTheta = 0.005; rig.dPhi = 0.18; rig.dRadius = Math.min(52, span * (isMobile() ? 1.16 : 0.82));
        } else if (name === 'closeup') {
            const st = currentFocusEntry();
            if (st) flyToStation(st.roomN);
            else {
                rig.dTarget.set(0, 1.12, 0.18);
                rig.dTheta = 0.46; rig.dPhi = 1.02; rig.dRadius = isMobile() ? 5.8 : 4.70;
            }
        } else if (name === 'walk') {
            rig.autoOrbit = false;
            if (btnOrbit3d) { btnOrbit3d.classList.remove('is-on'); btnOrbit3d.setAttribute('aria-pressed', 'false'); }
            rig.walkFrac = 0.14;
        } else if (name === 'cine') {
            rig.autoOrbit = false;
            if (btnOrbit3d) { btnOrbit3d.classList.remove('is-on'); btnOrbit3d.setAttribute('aria-pressed', 'false'); }
            rig.cineT = 0;
        }
    }

    /* ---- Hero Robot Inspection Mode (Tight Turntable Orbit + OEM Spec Card + 6-Model Jump) ---- */
    let inspectTarget = null; // { entry, rb, stnCode }

    function populateSpecCard(entry, rb) {
        if (!specCard || !rb) return;
        const fam = rb.fam;
        const stnCode = 'ST' + B.pad((entry ? entry.idx : 0) + 1, 2);
        const prog = entry ? entry.prog : 'CELL';
        if (rscEyebrow) rscEyebrow.textContent = stnCode + ' ' + prog + (rb.isCompanion ? ' · COMPANION' : '') + ' · HERO TURNTABLE · SAMPLE DATA';
        if (rscModel) rscModel.textContent = fam.model + ' (' + fam.ctrl + ')';
        if (rscPayload) rscPayload.textContent = fam.payloadMax + ' kg';
        if (rscReach) rscReach.textContent = fam.reachMm.toLocaleString() + ' mm';
        if (rscAxes) rscAxes.textContent = fam.axesLabel || (fam.axes + '-Axis');
        if (rscRepeat) rscRepeat.textContent = '±' + fam.repeatMm.toFixed(2) + ' mm';
        if (rscMass) rscMass.textContent = (fam.massKg || 500).toLocaleString() + ' kg';
        if (rscFlange) rscFlange.textContent = fam.isoShort || 'ISO 9409';
        if (rscSig) rscSig.innerHTML = '<b>Hardware:</b> ' + (fam.signature || '6-axis articulated industrial arm') + ' · <b>Flange:</b> ' + (fam.isoFlange || 'ISO 9409-1');
        document.querySelectorAll('[data-inspect-model]').forEach(p => {
            p.classList.toggle('is-on', p.dataset.inspectModel === rb.modelKey);
        });
    }

    function enterRobotInspect(entry, rb) {
        if (!entry || !rb) return;
        inspectTarget = { entry, rb };
        B.setInspectCell(entry.roomN, false);
        rig.preset = 'inspect';
        document.querySelectorAll('[data-cam]').forEach(b => b.classList.remove('is-on'));
        if (btnInspectRobot) { btnInspectRobot.classList.add('is-on'); btnInspectRobot.setAttribute('aria-pressed', 'true'); }
        if (specCard) specCard.classList.add('is-open');
        populateSpecCard(entry, rb);
        /* Immediately populate live J1-J6 joint readout on first frame of Hero Inspect */
        if (rscJoints) {
            const deg = r => Math.round(r * 180 / Math.PI) + '°';
            const vals = [
                deg(rb.j1Pivot.rotation.y), deg(-rb.j2Pivot.rotation.z), deg(-rb.j3Pivot.rotation.z),
                rb.fam.axes === 4 ? 'LINK' : deg(rb.j4Pivot.rotation.y),
                rb.fam.axes === 4 ? '0°' : deg(-rb.j5Pivot.rotation.z),
                deg(rb.j6Pivot.rotation.y),
            ];
            const bs = rscJoints.querySelectorAll('b');
            for (let k = 0; k < 6 && k < bs.length; k++) bs[k].textContent = vals[k];
        }
        /* Frame tightly on this robot's exact world position using per-model unobstructed hero angle */
        const wp = rb.root.position;
        const cy = wp.y + (rb.heroCenterY || 1.15);
        const jumpDist = rig.target.distanceTo(_v3.set(wp.x, Math.max(0.45, cy), wp.z));
            /* Stand inside the guard and frame the whole robot with the fixture panel. */
        const heroNestDx = entry.prog === 'LASER' || entry.prog === 'PAINT' || entry.prog === 'TEST' ? -1.08 : 1.08;
        /* Closer rear three-quarter: whole robot and the formed fixture, clear of the aisle glass. */
        const nestX = entry.x + (entry.prog === 'PRESS' ? 1.46 : 1.08);
        const frameX = wp.x * 0.46 + nestX * 0.54;
        /* Aisle three-quarter: glass is hidden in inspect, so the whole robot and the formed door stay in frame and the lit aisle stays behind the camera. */
        const heroCam = _v3.set(frameX + 1.42, rb.inverted ? 3.42 : 3.32, 6.05);
        const heroTgt = _v3b.set(frameX - 0.68, rb.inverted ? 1.32 : 1.26, 0.08);
        inspectTarget.heroTgt = heroTgt.clone();
        inspectTarget.heroCam = heroCam.clone();
        inspectTarget.followX = frameX;
        inspectTarget.nestX = nestX;
        inspectTarget.tgtDx = -0.68;
        rig.dTarget.copy(heroTgt);
        _v3c.subVectors(heroCam, heroTgt);
        rig.dRadius = _v3c.length() * (isMobile() ? 1.08 : 1);
        rig.dPhi = Math.acos(Math.max(-1, Math.min(1, _v3c.y / Math.max(0.001, _v3c.length()))));
        rig.dTheta = Math.atan2(_v3c.x, _v3c.z);
        /* Snap the hero frame so the robot and fixture fill the view immediately */
        rig.target.copy(rig.dTarget);
        rig.theta = rig.dTheta;
        rig.phi = rig.dPhi;
        rig.radius = rig.dRadius;
        applyCameraImmediate();
        rig.autoOrbit = false;
        if (enclosureCapGroup) enclosureCapGroup.visible = false;
        if (rearPanelInst) rearPanelInst.visible = false;
        if (guardPolyInst) guardPolyInst.visible = false;
        MAT.guardPoly.opacity = 0.0;
        MAT.guardReflect.opacity = 0.0;
        MAT.glassStreak.opacity = 0.0;
        MAT.laserGlass.opacity = 0.0;
        MAT.cleanGlass.opacity = 0.0;
        if (btnOrbit3d) { btnOrbit3d.classList.add('is-on'); btnOrbit3d.setAttribute('aria-pressed', 'true'); }
    }

    function exitRobotInspect(keepCam) {
        inspectTarget = null;
        if (enclosureCapGroup) enclosureCapGroup.visible = true;
        if (rearPanelInst) rearPanelInst.visible = true;
        if (guardPolyInst) guardPolyInst.visible = true;
        MAT.guardPoly.opacity = isMobile() ? 0.14 : 0.16;
        MAT.guardReflect.opacity = 0.16;
        MAT.glassStreak.opacity = 0.94;
        MAT.laserGlass.opacity = isMobile() ? 0.20 : 0.24;
        MAT.cleanGlass.opacity = isMobile() ? 0.06 : 0.07;
        if (labelsHost) labelsHost.style.display = '';
        if (btnInspectRobot) { btnInspectRobot.classList.remove('is-on'); btnInspectRobot.setAttribute('aria-pressed', 'false'); }
        if (specCard) specCard.classList.remove('is-open');
        rig.autoOrbit = false;
        if (btnOrbit3d) { btnOrbit3d.classList.remove('is-on'); btnOrbit3d.setAttribute('aria-pressed', 'false'); }
        if (!keepCam) setPreset('overview');
    }

    function inspectRobotByModel(modelKey) {
        /* Prefer hero showcase station for each of the 6 Fanuc robot models */
        const prefProg = {
            'R-2000iC/210F': 'PRESS',
            'M-710iC/50':    'ASSY',
            'M-410iC/185':   'ASRS',
            'P-250iB/15':    'PAINT',
            'LR Mate 200iD': 'METRO',
            'CRX-10iA/L':    'ASSY',
        };
        const wantProg = prefProg[modelKey];
        let matchEntry = null, matchRb = null;
        for (let i = 0; i < stationEntries.length; i++) {
            const e = stationEntries[i];
            if (e.robot && e.robot.modelKey === modelKey) {
                if (!matchRb || e.prog === wantProg) { matchEntry = e; matchRb = e.robot; if (e.prog === wantProg) break; }
            }
            if (e.companion && e.companion.modelKey === modelKey) {
                if (!matchRb || e.prog === wantProg) { matchEntry = e; matchRb = e.companion; if (e.prog === wantProg) break; }
            }
        }
        if (matchEntry && matchRb) enterRobotInspect(matchEntry, matchRb);
    }

    function currentFocusEntry() {
        const ic = B.getInspectCell();
        if (ic != null) {
            const found = stationEntries.find(e => e.roomN === ic);
            if (found) return found;
        }
        const L = B.getLineState();
        if (L) {
            const st = B.activeRobotStation(L.stations.filter(s => s.gate), B.lineMetrics());
            if (st) return stationEntries.find(e => e.roomN === st.rm.n) || stationEntries[0];
        }
        return stationEntries[0] || null;
    }

    function flyToStation(roomN) {
        const entry = stationEntries.find(e => e.roomN === roomN);
        if (!entry) return;
        if (inspectTarget) exitRobotInspect(true);
        else {
            MAT.guardPoly.opacity = isMobile() ? 0.14 : 0.16;
            MAT.cleanGlass.opacity = isMobile() ? 0.06 : 0.07;
            MAT.laserGlass.opacity = isMobile() ? 0.20 : 0.24;
        }
        rig.autoOrbit = false;
        if (btnOrbit3d) { btnOrbit3d.classList.remove('is-on'); btnOrbit3d.setAttribute('aria-pressed', 'false'); }
        rig.preset = 'closeup';
        document.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('is-on', b.dataset.cam === 'closeup'));
        B.setInspectCell(entry.roomN, false);
        /* Guarding keeps its tint and frame thickness, and the cell stays readable in the bay light. */
        MAT.guardPoly.opacity = isMobile() ? 0.09 : 0.11;
        MAT.cleanGlass.opacity = isMobile() ? 0.04 : 0.05;
        MAT.laserGlass.opacity = isMobile() ? 0.18 : 0.20;
        MAT.guardReflect.opacity = 0.18;
        MAT.glassStreak.opacity = 0.96;
        if (MAT.boothStreak) MAT.boothStreak.opacity = 1;
        if (MAT.guardPoly.envMapIntensity !== undefined) MAT.guardPoly.envMapIntensity = 1.2;
        if (MAT.cleanGlass.envMapIntensity !== undefined) MAT.cleanGlass.envMapIntensity = 1.0;
        if (MAT.laserGlass.envMapIntensity !== undefined) MAT.laserGlass.envMapIntensity = 1.0;
        const nestDx = entry.prog === 'PAINT' || entry.prog === 'TEST' ? -1.08 : (entry.prog === 'LASER' ? -0.62 : (entry.prog === 'WELD' ? 0.38 : (entry.prog === 'PRESS' ? 1.46 : 1.08)));
        /* Close enough that flanges, holes, and the shaped edge read, with the whole robot still in frame. */
        const closeTgt = _v3b.set(entry.x + nestDx * 0.58, 1.28, 0.62);
        const closeCam = _v3.set(closeTgt.x + 0.98, 3.18, 4.78);
        if (entry.prog === 'LASER') {
            closeTgt.set(entry.x - 0.22, 1.42, 0.52);
            closeCam.set(closeTgt.x + 0.96, 3.38, 5.12);
        }
        if (entry.prog === 'PAINT') {
            closeTgt.set(entry.x - 0.62, 1.22, 0.62);
            closeCam.set(closeTgt.x + 0.58, 3.02, 4.62);
        }
        if (entry.prog === 'DOCK') {
            closeTgt.set(entry.x - 0.08, 0.82, 0.36);
            closeCam.set(closeTgt.x + 0.38, 4.48, 4.28);
        }
        if (entry.prog === 'PRESS') {
            closeTgt.set(entry.x + 0.42, 0.84, 0.40);
            closeCam.set(closeTgt.x - 0.48, 4.42, 4.32);
        }
        if (entry.prog === 'WELD') {
            closeTgt.set(entry.x + 0.08, 0.78, 0.42);
            closeCam.set(closeTgt.x - 0.42, 4.55, 4.35);
        }
        rig.dTarget.copy(closeTgt);
        _v3c.subVectors(closeCam, closeTgt);
        rig.dRadius = _v3c.length() * (isMobile() ? 1.12 : 1);
        rig.dPhi = Math.acos(Math.max(-1, Math.min(1, _v3c.y / Math.max(0.001, _v3c.length()))));
        rig.dTheta = Math.atan2(_v3c.x, _v3c.z);
        rig.target.copy(rig.dTarget);
        rig.theta = rig.dTheta;
        rig.phi = rig.dPhi;
        rig.radius = rig.dRadius;
        applyCameraImmediate();
    }

    /* ---- Pointer & Multi-Touch Gestures + Raycast Picking ---- */
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const activePointers = new Map();
    let dragMode = null, downX = 0, downY = 0, movedDist = 0, lastPinchDist = 0, lastMidX = 0, lastMidY = 0;

    function panByScreen(dx, dy) {
        const panSpeed = rig.dRadius * 0.0014;
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
        const fwd = new THREE.Vector3(right.z, 0, -right.x).normalize();
        rig.dTarget.addScaledVector(right, -dx * panSpeed);
        rig.dTarget.addScaledVector(fwd, -dy * panSpeed);
        rig.dTarget.x = Math.max(-lineHalfSpan - 3, Math.min(lineHalfSpan + 3, rig.dTarget.x));
        rig.dTarget.z = Math.max(-6, Math.min(6, rig.dTarget.z));
    }

    webglCanvas.addEventListener('contextmenu', e => e.preventDefault());
    webglCanvas.addEventListener('pointerdown', e => {
        webglCanvas.setPointerCapture(e.pointerId);
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        rig.autoOrbit = false;
        if (btnOrbit3d) { btnOrbit3d.classList.remove('is-on'); btnOrbit3d.setAttribute('aria-pressed', 'false'); }
        if (activePointers.size === 1) {
            downX = e.clientX; downY = e.clientY; movedDist = 0;
            dragMode = (e.button === 2 || e.button === 1 || e.shiftKey) ? 'pan' : 'orbit';
        } else if (activePointers.size === 2) {
            const pts = Array.from(activePointers.values());
            lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            lastMidX = (pts[0].x + pts[1].x) * 0.5;
            lastMidY = (pts[0].y + pts[1].y) * 0.5;
            dragMode = 'pinch';
        }
    });

    webglCanvas.addEventListener('pointermove', e => {
        const prev = activePointers.get(e.pointerId);
        if (!prev) return;
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        prev.x = e.clientX; prev.y = e.clientY;
        movedDist += Math.hypot(dx, dy);

        if (activePointers.size === 1) {
            if (dragMode === 'orbit') {
                rig.dTheta -= dx * 0.0065;
                rig.dPhi = Math.max(0.18, Math.min(1.48, rig.dPhi - dy * 0.0055));
            } else if (dragMode === 'pan') {
                panByScreen(dx, dy);
            }
        } else if (activePointers.size === 2) {
            const pts = Array.from(activePointers.values());
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            const midX = (pts[0].x + pts[1].x) * 0.5;
            const midY = (pts[0].y + pts[1].y) * 0.5;
            if (lastPinchDist > 0) {
                rig.dRadius = Math.max(3.2, Math.min(62, rig.dRadius * (lastPinchDist / Math.max(8, dist))));
            }
            panByScreen(midX - lastMidX, midY - lastMidY);
            lastPinchDist = dist; lastMidX = midX; lastMidY = midY;
        }
    });

    function onPointerEnd(e) {
        const wasTap = activePointers.size === 1 && movedDist < 7 && dragMode === 'orbit';
        activePointers.delete(e.pointerId);
        if (activePointers.size === 0) dragMode = null;
        if (wasTap && pickTargets.length) {
            const rect = webglCanvas.getBoundingClientRect();
            pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointerNdc, camera);
            /* Make hitboxes temporarily visible to raycaster */
            for (let k = 0; k < pickTargets.length; k++) pickTargets[k].visible = true;
            const hits = raycaster.intersectObjects(pickTargets, false);
            for (let k = 0; k < pickTargets.length; k++) pickTargets[k].visible = false;
            if (hits.length && hits[0].object.userData.roomN != null) {
                const ud = hits[0].object.userData;
                const ent = stationEntries.find(x => x.roomN === ud.roomN);
                if (ent && ud.robotKey) {
                    const rb = ud.isCompanion && ent.companion ? ent.companion : ent.robot;
                    enterRobotInspect(ent, rb);
                } else {
                    B.setInspectCell(ud.roomN, false);
                    flyToStation(ud.roomN);
                }
            }
        }
    }
    webglCanvas.addEventListener('pointerup', onPointerEnd);
    webglCanvas.addEventListener('pointercancel', onPointerEnd);
    webglCanvas.addEventListener('wheel', e => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.10 : 0.91;
        rig.dRadius = Math.max(1.6, Math.min(62, rig.dRadius * factor));
    }, { passive: false });

    /* ---- Resize & Visibility Handling ---- */
    let active3d = true;
    let inViewport = true;
    let lastW = 0, lastH = 0;

    function syncSize3D() {
        const w = Math.max(300, Math.round(stage3d.clientWidth || container.clientWidth || 960));
        const h = Math.max(240, Math.round(stage3d.clientHeight || (w * 1260 / 1960)));
        if (w === lastW && h === lastH) return;
        lastW = w; lastH = h;
        const maxDpr = isMobile() ? 1.5 : 2;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(entries => {
            inViewport = entries[0] ? entries[0].isIntersecting : true;
        }, { threshold: 0.02 }).observe(stage3d);
    }
    window.addEventListener('resize', () => { if (active3d) syncSize3D(); });

    /* ---- HUD & Mode Switching ---- */
    function setMode3D(on) {
        active3d = !!on;
        container.classList.toggle('is-3d', active3d);
        if (btnMode3d) btnMode3d.classList.toggle('is-on', active3d);
        if (btnMode2d) btnMode2d.classList.toggle('is-on', !active3d);
        if (active3d) {
            container.classList.remove('is-2d-phone');
            const phoneBoard = document.getElementById('board2dPhone');
            if (phoneBoard) phoneBoard.hidden = true;
            syncSize3D();
        } else {
            B.redraw2d();
        }
    }
    if (btnMode3d) btnMode3d.addEventListener('click', () => setMode3D(true));
    if (btnMode2d) btnMode2d.addEventListener('click', () => setMode3D(false));
    if (switch3dBtn) switch3dBtn.addEventListener('click', () => setMode3D(true));
    document.querySelectorAll('[data-cam]').forEach(btn => {
        btn.addEventListener('click', () => setPreset(btn.dataset.cam));
    });
    if (btnOrbit3d) {
        btnOrbit3d.addEventListener('click', () => {
            rig.autoOrbit = !rig.autoOrbit;
            btnOrbit3d.classList.toggle('is-on', rig.autoOrbit);
            btnOrbit3d.setAttribute('aria-pressed', rig.autoOrbit ? 'true' : 'false');
        });
    }
    if (btnHqFx) {
        btnHqFx.addEventListener('click', () => {
            hqEnabled = !hqEnabled;
            btnHqFx.classList.toggle('is-on', hqEnabled);
            btnHqFx.setAttribute('aria-pressed', hqEnabled ? 'true' : 'false');
        });
    }
    if (btnInspectRobot) {
        btnInspectRobot.addEventListener('click', () => {
            if (inspectTarget) {
                exitRobotInspect(false);
            } else {
                const ent = currentFocusEntry();
                if (ent && ent.robot) enterRobotInspect(ent, ent.robot);
            }
        });
    }
    if (rscClose) rscClose.addEventListener('click', () => exitRobotInspect(false));
    document.querySelectorAll('[data-inspect-model]').forEach(btn => {
        btn.addEventListener('click', ev => {
            ev.stopPropagation();
            inspectRobotByModel(btn.dataset.inspectModel);
        });
    });

