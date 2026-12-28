    /* ---- Build Full Station-by-Station Future Automation Line (Hartwell Line 04) ---- */
    function stationCellSpec(prog, idx) {
        if (prog === 'DOCK')  return { toolA: 'vacuumSpider', toolB: null,         rtu: 'floor',    atc: false, dual: null,            tag: '7-AXIS RTU · VACUUM INFEED' };
        if (prog === 'ASRS')  return { toolA: 'vacuumSpider', toolB: 'jawGripper', rtu: null,       atc: true,  dual: null,            turntable: true, tag: 'ASRS · 180° TURNTABLE · ATC' };
        if (prog === 'PRESS') return { toolA: 'plasma',       toolB: 'hemRoller',  rtu: 'floor',    atc: true,  dual: null,            press: true,     tag: '7-AXIS RTU · PLASMA + ATC' };
        if (prog === 'LASER') return { toolA: 'fiberLaser',   toolB: null,         rtu: 'overhead', atc: false, dual: null,            laserBox: true,  tag: 'OVERHEAD 7-AXIS · FIBER LASER' };
        if (prog === 'WELD')  return { toolA: 'servoSpot',    toolB: 'galvoLaser', rtu: null,       atc: true,  dual: 'galvo',         framing: true,   tag: 'DUAL-ARM SPOT + GALVO · ATC' };
        if (prog === 'ASSY')  return { toolA: 'nutrunner',    toolB: 'sprRiveter', rtu: null,       atc: true,  dual: 'cobot',         sideFeed: true,  tag: 'CRX COBOT + NUTRUNNER · ATC' };
        if (prog === 'PAINT') return { toolA: 'ecobell',      toolB: 'sealer',     rtu: 'floor',    atc: true,  dual: null,            booth: true,     tag: '7-AXIS RTU · SEALER/BELL · ATC' };
        if (prog === 'METRO' || prog === 'VISION') return { toolA: 'visionScan', toolB: null, rtu: null, atc: false, dual: 'metroOverhead', holo: true, tag: 'DUAL VISION · DIGITAL TWIN' };
        if (prog === 'TEST')  return { toolA: 'ultrasonic',   toolB: null,         rtu: null,       atc: false, dual: null,            eolGantry: true, tag: 'EOL PROBE GANTRY · ULTRASONIC' };
        return { toolA: 'forkPack', toolB: null, rtu: 'floor', atc: false, dual: null, packRack: true, tag: '7-AXIS RTU · AMR DISPATCH' };
    }

    function rebuildLine3D(gates) {
        while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0]);
        labelsHost.innerHTML = '';
        stationEntries = [];
        dcsPlanes = [];
        pickTargets = [];
        amrFleet = [];
        infeedParts = [];
        cellFlowBlank = null;
        cellFlowDoor = null;
        cellFlowHood = null;
        cellFlowFender = null;
        cellFlowFilm = null;
        cellFlowOil = null;
        cellFlowHoles = null;
        cellFlowHoleDoor = null;
        cellFlowHoleHood = null;
        cellFlowHoleFender = null;
        paintMistWorld = null;
        guardPolyInst = null;
        rearPanelInst = null;
        hazeInst = null;
        beltMesh = null;
        beltSkin = null;
        beltCleatInst = null;
        beltCleatX = [];
        stopInst = null;
        stopCapInst = null;
        cellFlowPack = null;
        locatorInst = null;
        robotAoInst = null;
        stackWashInst = null;
        wetSheenInst = null;
        robotSheenInst = null;

        const n = gates.length;
        const totalLen = n * CELL_PITCH;
        lineHalfSpan = totalLen * 0.5;
        const x0 = -lineHalfSpan + CELL_PITCH * 0.5;

        /* Global static batcher collapses ALL 10 stations' heavy machinery into ~9 draw calls! */
        const sb = createStaticBatch();
        const sbCap = createStaticBatch(); // Overhead canopies & front framing headers hidden cleanly during Hero Inspection!
        enclosureCapGroup = new THREE.Group();
        worldGroup.add(enclosureCapGroup);
        detailLodGroup = new THREE.Group();
        worldGroup.add(detailLodGroup);

        /* 1. Continuous Skillet / Roller Conveyor Side Rails & Bed */
        const railLen = totalLen + 2.4;
        [-0.48, 0.48].forEach(dz => {
            sb.add('slate', { sx: railLen, sy: 0.14, sz: 0.08, py: CONV_Y - 0.02, pz: CONV_Z + dz });
            sb.add('steel', { sx: railLen, sy: 0.03, sz: 0.09, py: CONV_Y + 0.06, pz: CONV_Z + dz });
        });
        /* Conveyor support leg pairs (merged!) */
        for (let i = 0; i <= n; i++) {
            const lx = -lineHalfSpan - 0.6 + i * ((totalLen + 1.2) / n);
            [-0.44, 0.44].forEach(dz => {
                sb.add('slateDark', { sx: 0.08, sy: CONV_Y - 0.06, sz: 0.08, px: lx, py: (CONV_Y - 0.06) * 0.5, pz: CONV_Z + dz });
            });
        }
        /* Drive-head end housings */
        [-railLen * 0.5 - 0.16, railLen * 0.5 + 0.16].forEach(ex => {
            sb.add('slate', { sx: 0.32, sy: 0.24, sz: 1.06, px: ex, py: CONV_Y - 0.02, pz: CONV_Z });
        });

        /* Instanced Cylindrical Steel Conveyor Rollers (1 draw call for entire line!) */
        const rollerPitch = 0.26;
        const rollerCount = Math.floor((railLen - 0.5) / rollerPitch);
        rollerInst = new THREE.InstancedMesh(GEO.cylLow, MAT.rollerSteel, rollerCount);
        rollerMatrices = [];
        for (let r = 0; r < rollerCount; r++) {
            const rx = -railLen * 0.5 + 0.35 + r * rollerPitch;
            rollerMatrices.push(rx);
            _q.setFromAxisAngle(_v3b.set(1, 0, 0), Math.PI / 2);
            /* Tops sit under the belt; ends stand past the side rail so rotation stays visible. */
            _m4.compose(_v3.set(rx, CONV_Y - 0.046, CONV_Z), _q, _s.set(0.092, 1.52, 0.092));
            rollerInst.setMatrixAt(r, _m4);
        }
        rollerInst.instanceMatrix.needsUpdate = true;
        worldGroup.add(rollerInst);
        beltMesh = new THREE.Mesh(GEO.box, MAT.beltRubber);
        beltMesh.scale.set(railLen - 0.4, 0.028, 1.04);
        beltMesh.position.set(0, CONV_Y + 0.002, CONV_Z);
        beltMesh.receiveShadow = true;
        worldGroup.add(beltMesh);
        beltSkin = new THREE.Mesh(GEO.plane, MAT.beltRubber);
        beltSkin.rotation.x = -Math.PI / 2;
        beltSkin.scale.set(railLen - 0.42, 0.98, 1);
        beltSkin.position.set(0, CONV_Y + 0.017, CONV_Z);
        beltSkin.receiveShadow = true;
        worldGroup.add(beltSkin);
        const cleatPitch = 0.52;
        const cleatCount = Math.max(8, Math.floor((railLen - 0.6) / cleatPitch));
        beltCleatInst = new THREE.InstancedMesh(GEO.box, MAT.slateDark, cleatCount);
        beltCleatInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        beltCleatInst.frustumCulled = false;
        beltCleatX = [];
        for (let c = 0; c < cleatCount; c++) {
            const cx0 = -railLen * 0.5 + 0.4 + c * cleatPitch;
            beltCleatX.push(cx0);
            _m4.compose(_v3.set(cx0, CONV_Y + 0.008, CONV_Z), _q.identity(), _s.set(0.055, 0.016, 0.80));
            beltCleatInst.setMatrixAt(c, _m4);
        }
        beltCleatInst.instanceMatrix.needsUpdate = true;
        worldGroup.add(beltCleatInst);
        stopInst = new THREE.InstancedMesh(GEO.box, MAT.stopPost, n);
        stopInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        stopInst.frustumCulled = false;
        worldGroup.add(stopInst);
        stopCapInst = new THREE.InstancedMesh(GEO.box, MAT.stopSteel, n);
        stopCapInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        stopCapInst.frustumCulled = false;
        worldGroup.add(stopCapInst);

        /* 2. Architectural Cutaway Bay: Rear Structural Spine Columns, Cantilevered Trusses, LED High-Bay Luminaires, Galvanized Cable Tray & Spiral Exhaust Trunk */
        const bayCount = Math.ceil(n / 2) + 1;
        for (let b = 0; b < bayCount; b++) {
            const bx = -lineHalfSpan - 1.4 + b * ((totalLen + 2.8) / Math.max(1, bayCount - 1));
            sb.add('archSteel', { sx: 0.28, sy: 6.2, sz: 0.28, px: bx, py: 3.1, pz: -5.0 });
            sb.add('slate',     { sx: 0.42, sy: 0.16, sz: 0.42, px: bx, py: 0.08, pz: -5.0 });
            sb.add('archBeam',  { sx: 0.16, sy: 0.22, sz: 7.8, px: bx, py: 6.08, pz: -1.2 });
            sb.add('archSteel', { sx: 0.12, sy: 1.45, sz: 0.12, px: bx, py: 5.42, pz: -4.32, rx: 0.72 });
            /* Ceiling truss web so the rear bay reads as structure, not a blank wall */
            sb.add('archBeam',  { sx: 0.12, sy: 0.12, sz: 2.6, px: bx, py: 5.72, pz: -3.7, rx: 0.42 });
            sb.add('archBeam',  { sx: 0.11, sy: 0.11, sz: 1.8, px: bx, py: 5.55, pz: -4.55, rx: -0.55 });
            sb.add('archSteel', { sx: 0.08, sy: 0.08, sz: 2.2, px: bx, py: 5.28, pz: -3.85, rx: 0.18 });
            /* High-Bay Linear 5600K LED Luminaire Fixtures suspended cleanly under roof trusses */
            [-2.4, 1.2].forEach(lz => {
                sb.add('slateDark',  { sx: 1.55, sy: 0.09, sz: 0.28, px: bx, py: 5.92, pz: lz });
                sb.add('ledFixture', { sx: 1.42, sy: 0.035, sz: 0.20, px: bx, py: 5.86, pz: lz });
            });
            /* Bay Column Label Plaque (BAY A1..A6) */
            const colMat = getFloorStencilMat('BAY A' + (b + 1));
            const colSign = new THREE.Mesh(GEO.plane, colMat);
            colSign.scale.set(0.56, 0.22, 1);
            colSign.position.set(bx, 3.65, -4.87);
            worldGroup.add(colSign);
            /* Wall-Mounted Fire Extinguishers on alternating structural columns */
            if (b % 2 === 0) {
                sb.add('safetyRed', { t: 'cyl', sx: 0.14, sy: 0.44, sz: 0.14, px: bx, py: 1.28, pz: -4.80 });
                sb.add('alumMach',  { t: 'cylLow', sx: 0.06, sy: 0.08, sz: 0.06, px: bx, py: 1.54, pz: -4.80 });
                sb.add('cable',     { sx: 0.03, sy: 0.26, sz: 0.03, px: bx + 0.09, py: 1.38, pz: -4.80 });
            }
            /* Clean First-Aid Wall Station on central column */
            if (b === Math.floor(bayCount / 2)) {
                sb.add('firstAid',  { sx: 0.36, sy: 0.44, sz: 0.16, px: bx, py: 1.48, pz: -4.80 });
                sb.add('cobotSage', { sx: 0.16, sy: 0.05, sz: 0.02, px: bx, py: 1.52, pz: -4.71 });
                sb.add('cobotSage', { sx: 0.05, sy: 0.16, sz: 0.02, px: bx, py: 1.52, pz: -4.71 });
            }
        }
        [-4.55, 2.25].forEach(rz => {
            sb.add('archBeam', { sx: totalLen + 4, sy: 0.18, sz: 0.14, py: 5.28, pz: rz });
        });
        sb.add('archBeam', { sx: totalLen + 3.2, sy: 0.14, sz: 0.14, py: 5.86, pz: -4.55 });
        sb.add('archBeam', { sx: totalLen + 3.2, sy: 0.12, sz: 0.12, py: 5.48, pz: -4.55 });
        sb.add('archSteel', { sx: totalLen + 2.8, sy: 0.07, sz: 0.07, py: 5.66, pz: -4.55 });
        /* Floor pools under each high-bay pair, plus haze cards between the far bays */
        const poolInst = new THREE.InstancedMesh(GEO.plane, MAT.lightPool, bayCount * 2);
        let poolI = 0;
        for (let b = 0; b < bayCount; b++) {
            const bx = -lineHalfSpan - 1.4 + b * ((totalLen + 2.8) / Math.max(1, bayCount - 1));
            [-2.4, 1.2].forEach(lz => {
                const front = lz > 0;
                _q.setFromAxisAngle(_v3b.set(1, 0, 0), -Math.PI / 2);
                /* Front pools sit on the open aisle floor, clear of the guard rail, with a gap before the next bay. */
                _m4.compose(_v3.set(bx, 0.028, front ? 2.58 : lz), _q, _s.set(front ? 3.05 : 2.55, front ? 1.42 : 1.48, 1));
                poolInst.setMatrixAt(poolI++, _m4);
            });
        }
        poolInst.instanceMatrix.needsUpdate = true;
        poolInst.frustumCulled = false;
        poolInst.renderOrder = 5;
        worldGroup.add(poolInst);
        /* Cell pools sit on the floor each close-up actually shows, under the bay fixture. */
        const cellPoolInst = new THREE.InstancedMesh(GEO.plane, MAT.lightPool, n);
        for (let i = 0; i < n; i++) {
            _q.setFromAxisAngle(_v3b.set(1, 0, 0), -Math.PI / 2);
            _m4.compose(_v3.set(x0 + i * CELL_PITCH, 0.029, 2.22), _q, _s.set(2.15, 1.22, 1));
            cellPoolInst.setMatrixAt(i, _m4);
        }
        cellPoolInst.instanceMatrix.needsUpdate = true;
        cellPoolInst.frustumCulled = false;
        cellPoolInst.renderOrder = 5;
        worldGroup.add(cellPoolInst);
        hazeInst = new THREE.InstancedMesh(GEO.plane, MAT.bayHaze, Math.max(1, bayCount - 1));
        for (let h = 0; h < bayCount - 1; h++) {
            const hx = -lineHalfSpan + 1.2 + h * ((totalLen) / Math.max(1, bayCount - 1));
            _q.setFromAxisAngle(_v3b.set(0, 1, 0), Math.PI / 2);
            _m4.compose(_v3.set(hx, 2.15, -0.4), _q, _s.set(6.4, 3.6, 1));
            hazeInst.setMatrixAt(h, _m4);
        }
        hazeInst.instanceMatrix.needsUpdate = true;
        hazeInst.renderOrder = 3;
        worldGroup.add(hazeInst);
        /* Continuous Galvanized Overhead Cable Tray (with side rails) & Galvanized Spiral Exhaust Trunk */
        sb.add('galv', { sx: totalLen + 1.5, sy: 0.06, sz: 0.36, py: 2.95, pz: CAB_Z + 0.35 });
        sb.add('galv', { sx: totalLen + 1.5, sy: 0.09, sz: 0.03, py: 2.99, pz: CAB_Z + 0.18 });
        sb.add('galv', { sx: totalLen + 1.5, sy: 0.09, sz: 0.03, py: 2.99, pz: CAB_Z + 0.52 });
        sb.add('galv', { t: 'cyl', sx: 0.34, sy: totalLen + 2.0, sz: 0.34, py: 4.55, pz: -2.95, rz: Math.PI / 2 });
        /* Aisle cable tray, busway, hangers, and compressed-air drops stay high so the phone overview stays open */
        const aisleTrayZ = 2.08;
        sb.add('galv', { sx: totalLen + 1.4, sy: 0.045, sz: 0.26, py: 3.78, pz: aisleTrayZ });
        sb.add('galv', { sx: totalLen + 1.4, sy: 0.07, sz: 0.025, py: 3.82, pz: aisleTrayZ - 0.12 });
        sb.add('galv', { sx: totalLen + 1.4, sy: 0.07, sz: 0.025, py: 3.82, pz: aisleTrayZ + 0.12 });
        sb.add('cable', { sx: totalLen + 1.1, sy: 0.018, sz: 0.05, py: 3.84, pz: aisleTrayZ - 0.04 });
        sb.add('cable', { sx: totalLen + 1.1, sy: 0.018, sz: 0.04, py: 3.84, pz: aisleTrayZ + 0.05 });
        sb.add('slateDark', { sx: totalLen + 1.2, sy: 0.08, sz: 0.10, py: 4.08, pz: 1.78 });
        sb.add('copper', { sx: totalLen + 1.0, sy: 0.018, sz: 0.018, py: 4.10, pz: 1.78 });
        for (let hi = 0; hi <= n; hi += 2) {
            const hx = -lineHalfSpan + hi * CELL_PITCH;
            sb.add('galv', { sx: 0.03, sy: 1.35, sz: 0.03, px: hx, py: 4.52, pz: aisleTrayZ });
            sb.add('galv', { sx: 0.16, sy: 0.03, sz: 0.03, px: hx, py: 3.86, pz: aisleTrayZ });
            sb.add('steelDark', { t: 'cylLow', sx: 0.028, sy: 1.55, sz: 0.028, px: hx + 0.18, py: 3.05, pz: aisleTrayZ - 0.02 });
            sb.add('fanucRun', { t: 'cylLow', sx: 0.055, sy: 0.06, sz: 0.055, px: hx + 0.18, py: 2.30, pz: aisleTrayZ - 0.02 });
        }
        /* Rear wall stays at the restored bay tone. Depth comes from columns, racks, and cabinets. */

        /* Suspended Overhead Line Andon Scoreboard (live 1Hz canvas texture) */
        if (!andonBoardTex) {
            const ac = document.createElement('canvas');
            ac.width = 512; ac.height = 128;
            andonBoardCtx = ac.getContext('2d');
            andonBoardTex = new THREE.CanvasTexture(ac);
            andonBoardTex.colorSpace = THREE.SRGBColorSpace;
        }
        sb.add('slateDark', { sx: 3.12, sy: 0.84, sz: 0.14, px: 0, py: 4.58, pz: 1.85 });
        sb.add('archSteel', { sx: 0.06, sy: 0.72, sz: 0.06, px: -1.35, py: 5.34, pz: 1.85 });
        sb.add('archSteel', { sx: 0.06, sy: 0.72, sz: 0.06, px:  1.35, py: 5.34, pz: 1.85 });
        const andonFace = new THREE.Mesh(GEO.plane, new THREE.MeshBasicMaterial({ map: andonBoardTex }));
        andonFace.scale.set(2.96, 0.72, 1);
        andonFace.position.set(0, 4.58, 1.93);
        worldGroup.add(andonFace);
        const andonWash = new THREE.Mesh(GEO.plane, MAT.stackWash);
        andonWash.scale.set(3.55, 1.15, 1);
        andonWash.position.set(0, 4.52, 1.62);
        andonWash.renderOrder = 2;
        andonWash.visible = false;
        worldGroup.add(andonWash);

        /* Factory Floor Life (detail LOD — culled on far mobile overview): bollards, pallet jacks, totes */
        const lifeBatch = createStaticBatch();
        for (let b = 0; b <= n; b += 2) {
            const bx = -lineHalfSpan + b * CELL_PITCH;
            lifeBatch.add('fanucRun',  { t: 'cyl', sx: 0.13, sy: 0.88, sz: 0.13, px: bx, py: 0.46, pz: 2.02 });
            lifeBatch.add('slateDark', { t: 'cyl', sx: 0.21, sy: 0.04, sz: 0.21, px: bx, py: 0.02, pz: 2.02 });
            lifeBatch.add('slateDark', { t: 'dome', sx: 0.13, sy: 0.06, sz: 0.13, px: bx, py: 0.90, pz: 2.02 });
        }
        [-lineHalfSpan - 1.05, lineHalfSpan + 0.95].forEach((px, idx) => {
            const pjZ = 1.92;
            lifeBatch.add('fanucRun',  { sx: 0.96, sy: 0.06, sz: 0.15, px: px, py: 0.07, pz: pjZ - 0.18 });
            lifeBatch.add('fanucRun',  { sx: 0.96, sy: 0.06, sz: 0.15, px: px, py: 0.07, pz: pjZ + 0.18 });
            lifeBatch.add('slateDark', { sx: 0.24, sy: 0.28, sz: 0.44, px: px + (idx === 0 ? -0.44 : 0.44), py: 0.18, pz: pjZ });
            lifeBatch.add('slate',     { t: 'cylLow', sx: 0.04, sy: 0.92, sz: 0.04, px: px + (idx === 0 ? -0.48 : 0.48), py: 0.72, pz: pjZ, rz: idx === 0 ? 0.18 : -0.18 });
            const tx = px + (idx === 0 ? 0.05 : -0.05);
            lifeBatch.add('slateDark', { sx: 0.82, sy: 0.08, sz: 0.64, px: tx, py: 0.12, pz: pjZ });
            lifeBatch.add('toteBin', { sx: 0.36, sy: 0.24, sz: 0.28, px: tx - 0.19, py: 0.28, pz: pjZ - 0.15 });
            lifeBatch.add('toteBin', { sx: 0.36, sy: 0.24, sz: 0.28, px: tx + 0.19, py: 0.28, pz: pjZ - 0.15 });
            lifeBatch.add('toteBin', { sx: 0.36, sy: 0.24, sz: 0.28, px: tx - 0.19, py: 0.28, pz: pjZ + 0.15 });
            lifeBatch.add('toteBin', { sx: 0.36, sy: 0.24, sz: 0.28, px: tx - 0.19, py: 0.53, pz: pjZ - 0.15 });
        });
        lifeBatch.flush(detailLodGroup, false);

        /* Aisle kit in the overview crop: parts cart, tote stack, and a marked standing zone */
        const aisleBatch = createStaticBatch();
        const cartX = -3.35, cartZ = 2.48;
        aisleBatch.add('slate',     { sx: 1.22, sy: 0.045, sz: 0.68, px: cartX, py: 0.46, pz: cartZ });
        aisleBatch.add('alumMach',  { sx: 1.26, sy: 0.02, sz: 0.72, px: cartX, py: 0.49, pz: cartZ });
        aisleBatch.add('slateDark', { sx: 1.10, sy: 0.03, sz: 0.56, px: cartX, py: 0.20, pz: cartZ });
        aisleBatch.add('steel',     { sx: 0.035, sy: 0.42, sz: 0.035, px: cartX - 0.54, py: 0.24, pz: cartZ - 0.28 });
        aisleBatch.add('steel',     { sx: 0.035, sy: 0.42, sz: 0.035, px: cartX + 0.54, py: 0.24, pz: cartZ - 0.28 });
        aisleBatch.add('steel',     { sx: 0.035, sy: 0.42, sz: 0.035, px: cartX - 0.54, py: 0.24, pz: cartZ + 0.28 });
        aisleBatch.add('steel',     { sx: 0.035, sy: 0.42, sz: 0.035, px: cartX + 0.54, py: 0.24, pz: cartZ + 0.28 });
        aisleBatch.add('steel',     { sx: 0.03, sy: 0.62, sz: 0.03, px: cartX - 0.62, py: 0.72, pz: cartZ - 0.22 });
        aisleBatch.add('steel',     { sx: 0.03, sy: 0.62, sz: 0.03, px: cartX - 0.62, py: 0.72, pz: cartZ + 0.22 });
        aisleBatch.add('steel',     { sx: 0.03, sy: 0.03, sz: 0.48, px: cartX - 0.62, py: 1.02, pz: cartZ });
        aisleBatch.add('cable',     { t: 'cylLow', sx: 0.11, sy: 0.06, sz: 0.11, px: cartX - 0.46, py: 0.06, pz: cartZ - 0.28, rz: Math.PI / 2 });
        aisleBatch.add('cable',     { t: 'cylLow', sx: 0.11, sy: 0.06, sz: 0.11, px: cartX + 0.46, py: 0.06, pz: cartZ - 0.28, rz: Math.PI / 2 });
        aisleBatch.add('cable',     { t: 'cylLow', sx: 0.11, sy: 0.06, sz: 0.11, px: cartX - 0.46, py: 0.06, pz: cartZ + 0.28, rz: Math.PI / 2 });
        aisleBatch.add('cable',     { t: 'cylLow', sx: 0.11, sy: 0.06, sz: 0.11, px: cartX + 0.46, py: 0.06, pz: cartZ + 0.28, rz: Math.PI / 2 });
        aisleBatch.add('panelOil',  { sx: 0.58, sy: 0.016, sz: 0.38, px: cartX + 0.08, py: 0.52, pz: cartZ });
        aisleBatch.add('panelOil',  { sx: 0.54, sy: 0.016, sz: 0.36, px: cartX + 0.10, py: 0.545, pz: cartZ + 0.02 });
        aisleBatch.add('panelOil',  { sx: 0.50, sy: 0.016, sz: 0.34, px: cartX + 0.12, py: 0.57, pz: cartZ + 0.03 });
        const toteX = -1.55, toteZ = 2.42;
        aisleBatch.add('slateDark', { sx: 0.92, sy: 0.06, sz: 0.64, px: toteX, py: 0.03, pz: toteZ });
        [[0, 0.18], [0.42, 0.18], [0, 0.44], [0.42, 0.44], [0.20, 0.70], [0.22, 0.96]].forEach(([dx, py], ti) => {
            aisleBatch.add(ti % 2 ? 'skuC' : 'toteBin', { sx: 0.38, sy: 0.24, sz: 0.30, px: toteX - 0.20 + dx, py, pz: toteZ });
        });
        aisleBatch.flush(worldGroup, false);
        const aisleMark = new THREE.Mesh(GEO.plane, new THREE.MeshBasicMaterial({ color: 0xc4a04a, transparent: true, opacity: 0.72, depthWrite: false }));
        aisleMark.rotation.x = -Math.PI / 2;
        aisleMark.scale.set(2.4, 0.08, 1);
        aisleMark.position.set(-2.4, 0.014, 2.36);
        worldGroup.add(aisleMark);
        const aisleMarkB = aisleMark.clone();
        aisleMarkB.scale.set(0.08, 1.15, 1);
        aisleMarkB.position.set(-2.55, 0.014, 2.62);
        worldGroup.add(aisleMarkB);

        /* 5-Ton Overhead Bridge Crane */
        craneGroup = new THREE.Group();
        craneGroup.position.set(0, 5.52, -1.15);
        craneGroup.add(new THREE.Mesh(mergePrimGeos([
            { sx: 0.22, sy: 0.32, sz: 7.15, px: -0.36 },
            { sx: 0.22, sy: 0.32, sz: 7.15, px:  0.36 },
        ]), MAT.fanucRun));
        craneGroup.add(new THREE.Mesh(mergePrimGeos([
            { sx: 0.68, sy: 0.28, sz: 0.88, py: -0.15, pz: 0.1 },
        ]), MAT.slateDark));
        worldGroup.add(craneGroup);

        /* 3. Instanced Contact Shadows & Perimeter Light Curtains + Guard Posts */
        const aoInst = new THREE.InstancedMesh(GEO.plane, MAT.ao, n * 8);
        robotAoInst = aoInst;
        aoInst.frustumCulled = false;
        const lightCurtainInst = new THREE.InstancedMesh(GEO.box, MAT.hazard, (n + 1) * 2);
        let aoi = 0, lci = 0;

        for (let i = 0; i <= n; i++) {
            const px = -lineHalfSpan + i * CELL_PITCH;
            /* Anodized Aluminum Extrusion Guard Posts with T-Slots */
            [-2.15, -0.25, 1.72].forEach(pz => {
                sb.add('tslot',     { sx: 0.094, sy: 1.96, sz: 0.094, px, py: 0.98, pz });
                sb.add('slateDark', { sx: 0.14,  sy: 0.035, sz: 0.14, px, py: 0.018, pz });
                sb.add('alumMach',  { sx: 0.09, sy: 0.028, sz: 0.09, px, py: 1.97, pz });
                /* Edge wear and a rubbed highlight so the post reads as used extrusion */
                if (pz > 1) {
                    sb.add('edgeWear',  { sx: 0.028, sy: 0.70, sz: 0.012, px: px + 0.040, py: 0.78, pz: pz + 0.056 });
                    sb.add('edgeWear',  { sx: 0.074, sy: 0.026, sz: 0.012, px: px + 0.002, py: 0.34, pz: pz + 0.056 });
                    sb.add('edgeWear',  { sx: 0.066, sy: 0.022, sz: 0.012, px: px - 0.004, py: 1.18, pz: pz + 0.056 });
                    sb.add('edgeScuff', { sx: 0.012, sy: 0.92, sz: 0.008, px: px - 0.032, py: 1.02, pz: pz + 0.060 });
                    sb.add('alumMach',  { sx: 0.008, sy: 1.05, sz: 0.006, px: px + 0.030, py: 1.08, pz: pz + 0.058 });
                    /* Bolt heads on the aisle face of each front post, large enough to read through the pane. */
                    [0.46, 1.02, 1.56].forEach((by) => {
                        sb.add('boltWasher', { t: 'cylLow', sx: 0.092, sy: 0.012, sz: 0.092, px: px, py: by, pz: pz + 0.062, rx: Math.PI / 2 });
                        sb.add('anchorBolt', { t: 'hexBolt', sx: 0.078, sy: 0.046, sz: 0.078, px: px, py: by, pz: pz + 0.086, rx: Math.PI / 2 });
                    });
                }
            });
            if (i < n) {
            /* Horizontal T-slot rails tie the posts into extrusion bays */
            [0.38, 1.08, 1.86].forEach(ry => {
                sb.add('tslot', { sx: CELL_PITCH - 0.10, sy: 0.046, sz: 0.046, px: px + CELL_PITCH * 0.5, py: ry, pz: 1.72 });
                sb.add('edgeWear', { sx: 0.16, sy: 0.014, sz: 0.010, px: px + 0.42, py: ry + 0.020, pz: 1.752 });
                sb.add('tslot', { sx: CELL_PITCH - 0.10, sy: 0.046, sz: 0.046, px: px + CELL_PITCH * 0.5, py: ry, pz: -2.15 });
                sb.add('tslot', { sx: 0.046, sy: 0.046, sz: 1.88, px: px, py: ry, pz: -0.22 });
            });
                /* Worn swing-gate latch, strike, and hinge barrels on the aisle post */
                const gx = px + 0.18;
                sb.add('tslot',     { sx: 0.05, sy: 1.55, sz: 0.05, px: gx, py: 0.86, pz: 1.72 });
                sb.add('latchWorn', { sx: 0.16, sy: 0.10, sz: 0.06, px: gx + 0.10, py: 1.04, pz: 1.80 });
                sb.add('steelDark', { sx: 0.22, sy: 0.036, sz: 0.036, px: gx + 0.18, py: 1.04, pz: 1.84, rz: 0.42 });
                sb.add('latchWorn', { sx: 0.07, sy: 0.13, sz: 0.055, px: px + CELL_PITCH - 0.18, py: 1.04, pz: 1.80 });
                [0.42, 1.28].forEach(hy => {
                    sb.add('steelDark', { t: 'cylLow', sx: 0.034, sy: 0.07, sz: 0.034, px: px + 0.06, py: hy, pz: 1.72 });
                });
            }
            [CONV_Z - 0.58, CONV_Z + 0.58].forEach(lz => {
                _m4.compose(_v3.set(px, 0.88, lz), _q.identity(), _s.set(0.075, 1.76, 0.075));
                lightCurtainInst.setMatrixAt(lci++, _m4);
            });
        }
        lightCurtainInst.instanceMatrix.needsUpdate = true;
        worldGroup.add(lightCurtainInst);

        /* 4. Instanced Shared Cell Fixtures & Rear Guard Panels */
        rearPanelInst = new THREE.InstancedMesh(GEO.plane, MAT.guardMesh, n);

        gates.forEach((st, i) => {
            const cx = x0 + i * CELL_PITCH;
            const prog = st.rm.program;
            const fam = B.fanucFamilyFor(prog);
            const spec = stationCellSpec(prog, i);

            /* Contact shadows under robot, controller cabinet, and jig */
            const robotAoIndex = aoi;
            _q.setFromAxisAngle(_v3b.set(1, 0, 0), -Math.PI / 2);
            _m4.compose(_v3.set(cx, 0.018, spec.rtu === 'overhead' ? 0.12 : ROB_Z + 0.48), _q, _s.set(spec.rtu === 'overhead' ? 2.15 : 2.28, spec.rtu === 'overhead' ? 2.15 : 1.78, 1));
            aoInst.setMatrixAt(aoi++, _m4);
            _m4.compose(_v3.set(cx - 0.85, 0.006, CAB_Z), _q, _s.set(1.68, 1.42, 1));
            aoInst.setMatrixAt(aoi++, _m4);
            _m4.compose(_v3.set(cx, 0.006, CONV_Z), _q, _s.set(1.92, 1.58, 1));
            aoInst.setMatrixAt(aoi++, _m4);
            const companionAoIndex = aoi;
            _m4.compose(_v3.set(cx, 0.004, ROB_Z), _q, _s.set(0.001, 0.001, 1));
            aoInst.setMatrixAt(aoi++, _m4);
            cellContactPads(prog, cx).forEach((pad) => {
                _m4.compose(_v3.set(pad[0], 0.007, pad[1]), _q, _s.set(pad[2], pad[3], 1));
                aoInst.setMatrixAt(aoi++, _m4);
            });

            /* ---- Primary Articulated 6-Axis (+ Optional 7th-Axis) Fanuc Robot ---- */
            const robot = buildFanuc3D(fam, prog, st.rm.n, {
                toolA: spec.toolA,
                toolB: spec.toolB,
                hasRtu: spec.rtu === 'floor' || spec.rtu === 'overhead',
                inverted: spec.rtu === 'overhead',
            });
            const baseY = spec.rtu === 'overhead' ? 3.48 : (spec.rtu === 'floor' ? 0.24 : 0);
            const baseZ = spec.rtu === 'overhead' ? 0.12 : ROB_Z;
            robot.root.position.set(cx, baseY, baseZ);
            worldGroup.add(robot.root);

            /* ---- 7th-Axis RTU Floor Track or Overhead Inverted Gantry Rails (merged!) ---- */
            if (spec.rtu === 'floor') {
                sb.add('slateDark', { sx: 2.85, sy: 0.16, sz: 0.72, px: cx, py: 0.08, pz: ROB_Z });
                sb.add('steel',     { sx: 2.80, sy: 0.04, sz: 0.07, px: cx, py: 0.18, pz: ROB_Z - 0.25 });
                sb.add('steel',     { sx: 2.80, sy: 0.04, sz: 0.07, px: cx, py: 0.18, pz: ROB_Z + 0.25 });
                /* Energy drag-chain cable carrier trough along rear of RTU */
                sb.add('cable',     { sx: 2.72, sy: 0.10, sz: 0.14, px: cx, py: 0.14, pz: ROB_Z - 0.44 });
            } else if (spec.rtu === 'overhead') {
                /* Twin-beam overhead 7th-axis RTU gantry bridge */
                [-1.42, 1.42].forEach(dx => {
                    [-1.55, 1.48].forEach(dz => {
                        sb.add('slate', { sx: 0.16, sy: 3.45, sz: 0.16, px: cx + dx, py: 1.725, pz: dz });
                    });
                    sb.add('slateDark', { sx: 0.18, sy: 0.22, sz: 3.18, px: cx + dx, py: 3.42, pz: -0.04 });
                });
                [-0.36, 0.36].forEach(dz => {
                    sb.add('steel', { sx: 2.95, sy: 0.14, sz: 0.12, px: cx, py: 3.34, pz: 0.12 + dz });
                });
            }

            /* ---- Automatic Tool Changer (ATC) 2-Pocket Tool Stand + Live Parked Spare Tool ---- */
            let atcPocketA = null, atcPocketB = null;
            if (spec.atc && spec.toolB) {
                const sx = cx + 1.08, sz = -1.36;
                sb.add('slateDark', { sx: 0.62, sy: 0.06, sz: 0.36, px: sx, py: 0.03, pz: sz });
                sb.add('slate',     { sx: 0.08, sy: 0.84, sz: 0.08, px: sx - 0.20, py: 0.44, pz: sz });
                sb.add('slate',     { sx: 0.08, sy: 0.84, sz: 0.08, px: sx + 0.20, py: 0.44, pz: sz });
                sb.add('steel',     { sx: 0.64, sy: 0.06, sz: 0.26, px: sx, py: 0.86, pz: sz });
                /* Pocket A (initially empty because Tool A is mounted on wrist) & Pocket B (holds spare Tool B) */
                atcPocketA = buildEoatMesh(spec.toolA).group;
                atcPocketA.position.set(sx - 0.16, 0.89, sz);
                atcPocketA.visible = false;
                detailLodGroup.add(atcPocketA);
                atcPocketB = buildEoatMesh(spec.toolB).group;
                atcPocketB.position.set(sx + 0.16, 0.89, sz);
                atcPocketB.visible = true;
                detailLodGroup.add(atcPocketB);
            }

            /* ---- Station-Specific Future Automation Machinery & Part Feeders ---- */
            let companion = null, turntable = null, holoMesh = null, eolHead = null;

            if (prog === 'DOCK') {
                /* ST01: Rear infeed roller conveyor + 3-tier stamped-blank buffer rack + moving blank stack */
                sb.add('slate', { sx: 0.84, sy: 0.10, sz: 2.20, px: cx + 0.95, py: 0.68, pz: -2.95 });
                for (let r = 0; r < 7; r++) {
                    sb.add('steel', { t: 'cylLow', sx: 0.055, sy: 0.72, sz: 0.055, px: cx + 0.95, py: 0.72, pz: -2.10 - r * 0.28, rz: Math.PI / 2 });
                }
                /* 3-tier blank buffer rack */
                [-1.35, -0.55].forEach(dx => {
                    [-3.65, -2.95].forEach(dz => sb.add('slateDark', { sx: 0.07, sy: 1.95, sz: 0.07, px: cx + dx, py: 0.98, pz: dz }));
                });
                [0.45, 1.05, 1.65].forEach(ry => {
                    sb.add('steelDark', { sx: 0.86, sy: 0.04, sz: 0.74, px: cx - 0.95, py: ry, pz: -3.30 });
                    const rackBlank = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.panelOil);
                    rackBlank.scale.set(0.90, 0.90, 0.90);
                    rackBlank.rotation.set(0, 0, 0);
                    rackBlank.position.set(cx - 0.95, ry + 0.026, -3.30);
                    rackBlank.castShadow = true;
                    rackBlank.add(new THREE.Mesh(HOLE_BLANK_GEO, MAT.panelHole));
                    worldGroup.add(rackBlank);
                });
                /* Live advancing blank traveling down infeed conveyor */
                const blank = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.panelOil);
                blank.scale.set(0.88, 0.88, 0.88);
                blank.rotation.set(0, 0, 0);
                blank.position.set(cx + 0.95, 0.776, -3.4);
                blank.add(new THREE.Mesh(STAMPED_HOLE_GEO, MAT.panelHole));
                worldGroup.add(blank);
                infeedParts.push({ mesh: blank, x: cx + 0.95, z0: -3.85, z1: -2.15, speed: 0.42 });
            } else if (spec.turntable) {
                /* ST02 ASRS: Tall 4-tier ASRS shuttle rack tower + live-rotating 180° Dual-Station Rotary Index Turntable */
                [-1.45, -0.15, 1.15].forEach(dx => {
                    [-3.85, -3.05].forEach(dz => sb.add('archSteel', { sx: 0.09, sy: 3.45, sz: 0.09, px: cx + dx, py: 1.72, pz: dz }));
                });
                [0.55, 1.35, 2.15, 2.95].forEach(ry => {
                    sb.add('steelDark', { sx: 2.66, sy: 0.05, sz: 0.84, px: cx - 0.15, py: ry, pz: -3.45 });
                    const rackDoor = new THREE.Mesh(PANEL_DOOR_GEO, MAT.panelOil);
                    rackDoor.scale.set(0.82, 0.82, 0.82);
                    rackDoor.rotation.set(0, 0, 0);
                    rackDoor.position.set(cx - 0.80, ry + 0.026, -3.45);
                    rackDoor.castShadow = true;
                    worldGroup.add(rackDoor);
                    const rackBlankB = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.panelOil);
                    rackBlankB.scale.set(0.86, 0.86, 0.86);
                    rackBlankB.rotation.set(0, 0, 0);
                    rackBlankB.position.set(cx + 0.50, ry + 0.026, -3.45);
                    rackBlankB.castShadow = true;
                    worldGroup.add(rackBlankB);
                });
                /* Rotating 180° Dual-Station Rotary Index Turntable & Turnover Cradle */
                turntable = new THREE.Group();
                turntable.position.set(cx - 1.02, 0.44, -0.25);
                turntable.add(new THREE.Mesh(mergePrimGeos([
                    { t: 'cyl', sx: 1.18, sy: 0.10, sz: 1.18 },
                    { sx: 0.05, sy: 0.52, sz: 1.12, py: 0.30 },
                    { sx: 0.36, sy: 0.12, sz: 0.44, px: -0.34, py: 0.11 },
                    { sx: 0.36, sy: 0.12, sz: 0.44, px:  0.34, py: 0.11 },
                ]), MAT.steelDark));
                turntable.add(new THREE.Mesh(mergePrimGeos([
                    { sx: 0.30, sy: 0.018, sz: 0.34, px: -0.34, py: 0.19 },
                    { sx: 0.26, sy: 0.012, sz: 0.04, px: -0.34, py: 0.204, pz: -0.14 },
                    { sx: 0.26, sy: 0.012, sz: 0.04, px: -0.34, py: 0.204, pz:  0.14 },
                    { t: 'cylLow', sx: 0.10, sy: 0.014, sz: 0.10, px: -0.34, py: 0.206 },
                    { sx: 0.30, sy: 0.018, sz: 0.34, px:  0.34, py: 0.19 },
                    { sx: 0.26, sy: 0.012, sz: 0.04, px:  0.34, py: 0.204, pz: -0.14 },
                    { sx: 0.26, sy: 0.012, sz: 0.04, px:  0.34, py: 0.204, pz:  0.14 },
                    { t: 'cylLow', sx: 0.10, sy: 0.014, sz: 0.10, px:  0.34, py: 0.206 },
                ]), MAT.skuA));
                worldGroup.add(turntable);
                sb.add('slateDark', { t: 'cyl', sx: 0.62, sy: 0.40, sz: 0.62, px: cx - 1.02, py: 0.20, pz: -0.25 });
            } else if (spec.press) {
                /* ST03 PRESS (Plasma Trimming + Hydroform Hemming): Open-Arch Press Frame + Fume Extraction Hood & Duct */
                [-1.08, 1.08].forEach(dx => {
                    sbCap.add('archSteel', { t: 'cyl', sx: 0.11, sy: 2.68, sz: 0.11, px: cx + dx, py: 1.34, pz: CONV_Z - 0.56 });
                    sbCap.add('archSteel', { t: 'cyl', sx: 0.09, sy: 2.68, sz: 0.09, px: cx + dx, py: 1.34, pz: CONV_Z + 0.58 });
                });
                sbCap.add('archBeam',  { sx: 2.34, sy: 0.18, sz: 0.24, px: cx, py: 2.74, pz: CONV_Z - 0.56 });
                sbCap.add('archBeam',  { sx: 2.34, sy: 0.14, sz: 0.16, px: cx, py: 2.74, pz: CONV_Z + 0.58 });
                sbCap.add('fanucRun',  { sx: 1.85, sy: 0.06, sz: 0.05, px: cx, py: 2.74, pz: CONV_Z + 0.67 });
                /* Overhead Ducted Plasma Fume Extraction Hood & Spiral Stack connecting to main exhaust trunk */
                sbCap.add('steelDark', { sx: 1.65, sy: 0.20, sz: 1.12, px: cx, py: 3.16, pz: CONV_Z - 0.10 });
                sbCap.add('steel',     { t: 'cyl', sx: 0.22, sy: 1.55, sz: 0.22, px: cx, py: 3.92, pz: -0.55, rx: -0.55 });
                sbCap.add('steel',     { t: 'cyl', sx: 0.22, sy: 2.45, sz: 0.22, px: cx, py: 4.55, pz: -1.75, rx: Math.PI / 2 });
            } else if (spec.laserBox) {
                /* ST04 LASER: Architectural Cutaway Class-4 Laser-Safe Tinted Enclosure + Roof HEPA Chiller */
                /* Side OD6+ dark-tinted laser safety glazing + low front splash shield leaving clear hero view into overhead 7th-axis gantry */
                sbCap.add('laserGlass', { sx: 2.74, sy: 0.88, sz: 0.04, px: cx, py: 0.52, pz: 1.46 });
                sbCap.add('laserGlass', { sx: 0.04, sy: 2.68, sz: 2.94, px: cx - 1.40, py: 1.64, pz: -0.02 });
                sbCap.add('laserGlass', { sx: 0.04, sy: 2.68, sz: 2.94, px: cx + 1.40, py: 1.64, pz: -0.02 });
                /* Raised slim laser-safe header bar + amber Class-4 indicator strip + roof HEPA chiller */
                sbCap.add('archBeam',   { sx: 2.92, sy: 0.18, sz: 0.12, px: cx, py: 3.46, pz: 1.48 });
                sbCap.add('fanucRun',   { sx: 1.25, sy: 0.06, sz: 0.04, px: cx, py: 3.46, pz: 1.55 });
                sbCap.add('cabinet',    { sx: 1.10, sy: 0.58, sz: 0.82, px: cx - 0.55, py: 3.74, pz: -0.95 });
                sbCap.add('steel',      { t: 'cyl', sx: 0.22, sy: 1.85, sz: 0.22, px: cx - 0.55, py: 4.30, pz: -1.95, rx: Math.PI / 2 });
            } else if (spec.framing) {
                /* ST05 WELD: Dual-Arm Coordinated BIW Geo-Framing Cell + Companion Galvo Laser Robot + Weld Fume Hood */
                /* Slim high-clearance geo-framing arch (unobstructed close-up view of both robots + BIW) */
                [-1.18, 1.18].forEach(dx => {
                    sbCap.add('archSteel', { sx: 0.12, sy: 2.38, sz: 0.14, px: cx + dx, py: 1.19, pz: CONV_Z + 0.68 });
                    sbCap.add('fanucRun',  { sx: 0.22, sy: 0.09, sz: 0.22, px: cx + dx, py: 1.05, pz: CONV_Z + 0.56 });
                });
                sbCap.add('archBeam',  { sx: 2.48, sy: 0.12, sz: 0.14, px: cx, py: 2.38, pz: CONV_Z + 0.68 });
                /* Overhead Weld Fume Extraction Canopy & Exhaust Duct */
                sbCap.add('steelDark', { sx: 2.35, sy: 0.24, sz: 1.45, px: cx, py: 3.38, pz: CONV_Z - 0.25 });
                sbCap.add('steel',     { t: 'cyl', sx: 0.24, sy: 2.75, sz: 0.24, px: cx, py: 4.15, pz: -1.55, rx: 1.25 });
                /* Companion Coordinated R-2000iC/210F carrying Galvo Remote-Laser Scanner Head! */
                companion = buildFanuc3D(fam, 'LASER', st.rm.n, {
                    toolA: 'galvoLaser',
                    yaw: -Math.PI * 0.34,
                    scale: 0.90,
                    isCompanion: true,
                });
                companion.root.position.set(cx - 1.12, 0, ROB_Z + 0.18);
                worldGroup.add(companion.root);
            } else if (spec.sideFeed) {
                /* ST06 ASSY: Side belt parts feeder conveyor + vibratory bowl feeder + Collaborative CRX-10iA/L Cobot on bench! */
                sb.add('slateDark', { sx: 0.58, sy: 0.10, sz: 1.95, px: cx - 1.15, py: 0.72, pz: -2.85 });
                sb.add('cable',     { sx: 0.46, sy: 0.04, sz: 1.90, px: cx - 1.15, py: 0.78, pz: -2.85 });
                /* Vibratory fastener bowl feeder + mobile cobot pedestal bench */
                sb.add('steel',     { t: 'cyl', sx: 0.44, sy: 0.22, sz: 0.44, px: cx - 1.15, py: 0.92, pz: -1.68 });
                sb.add('cabinet',   { sx: 0.76, sy: 0.76, sz: 0.68, px: cx - 1.12, py: 0.38, pz: -0.95 });
                /* Smooth White/Sage Collaborative FANUC CRX-10iA/L 6-Axis Cobot */
                companion = buildFanuc3D(B.FANUC_FAMILIES['CRX-10iA/L'] || fam, 'ASSY', st.rm.n, {
                    toolA: 'nutrunner',
                    cobot: true,
                    yaw: -Math.PI * 0.35,
                    scale: 0.88,
                    isCompanion: true,
                });
                companion.root.position.set(cx - 1.12, 0.76, -0.95);
                worldGroup.add(companion.root);
                /* Moving component tray on side belt feeder */
                const trayP = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.panelSteel);
                trayP.scale.set(0.42, 0.42, 0.42);
                trayP.rotation.set(0, 0, 0);
                trayP.position.set(cx - 1.15, 0.84, -3.4);
                worldGroup.add(trayP);
                infeedParts.push({ mesh: trayP, x: cx - 1.15, z0: -3.70, z1: -2.05, speed: 0.55 });
            } else if (spec.booth) {
                /* ST07 PAINT: Raised architectural cutaway downdraft cleanroom canopy + dual-drum ATEX supply manifold */
                sbCap.add('cleanGlass', { sx: 2.72, sy: 1.88, sz: 0.012, px: cx, py: 1.12, pz: 1.48 });
                sbCap.add('alumMach', { sx: 2.86, sy: 0.028, sz: 0.028, px: cx, py: 2.04, pz: 1.50 });
                sbCap.add('alumMach', { sx: 2.86, sy: 0.028, sz: 0.028, px: cx, py: 0.20, pz: 1.50 });
                sbCap.add('alumMach', { sx: 0.028, sy: 1.88, sz: 0.028, px: cx - 1.40, py: 1.12, pz: 1.50 });
                sbCap.add('alumMach', { sx: 0.028, sy: 1.88, sz: 0.028, px: cx + 1.40, py: 1.12, pz: 1.50 });
                /* Thin pane reflection on the camera side of the booth glass and the guard. */
                sbCap.add('boothStreak', { t: 'plane', sx: 2.15, sy: 0.092, sz: 1, px: cx - 0.04, py: 1.46, pz: 1.79, rz: -0.16, uvFull: true });
                sbCap.add('boothStreak', { t: 'plane', sx: 1.36, sy: 0.058, sz: 1, px: cx + 0.18, py: 1.18, pz: 1.79, rz: 0.12, uvFull: true });
                sbCap.add('slateDark',  { sx: 2.94, sy: 0.26, sz: 2.55, px: cx, py: 3.44, pz: -0.15 });
                sbCap.add('steel',      { t: 'cyl', sx: 0.24, sy: 1.65, sz: 0.24, px: cx, py: 4.10, pz: -1.65, rx: 1.25 });
                /* Dual pressurized adhesive/primer supply drums behind cell */
                [-0.55, 0.05].forEach(dx => {
                    sb.add('steelDark', { t: 'cyl', sx: 0.44, sy: 0.88, sz: 0.44, px: cx + dx, py: 0.44, pz: -3.25 });
                    sb.add('fanucRun',  { t: 'cyl', sx: 0.16, sy: 0.22, sz: 0.16, px: cx + dx, py: 0.98, pz: -3.25 });
                });
            } else if (spec.holo) {
                /* ST08 METRO: Honed Granite Metrology Plinth + Overhead Companion LR Mate Vision Robot + Digital-Twin CAD Hologram */
                sb.add('granite', { sx: 1.68, sy: 0.14, sz: 1.38, px: cx, py: 0.07, pz: CONV_Z });
                /* Overhead metrology gantry bridge */
                [-1.32, 1.32].forEach(dx => sb.add('archSteel', { sx: 0.12, sy: 3.05, sz: 0.12, px: cx + dx, py: 1.52, pz: CONV_Z }));
                sb.add('archBeam', { sx: 2.76, sy: 0.16, sz: 0.22, px: cx, py: 3.05, pz: CONV_Z });
                /* Inverted Overhead Companion 3D Vision Robot */
                companion = buildFanuc3D(fam, 'METRO', st.rm.n, {
                    toolA: 'visionScan',
                    inverted: true,
                    yaw: Math.PI / 2,
                    scale: 0.94,
                    isCompanion: true,
                });
                companion.root.position.set(cx + 0.55, 3.16, CONV_Z);
                worldGroup.add(companion.root);
                /* Floating Wireframe Digital-Twin CAD Hologram hovering over inspected BIW */
                holoMesh = new THREE.Mesh(mergePrimGeos([
                    { sx: 0.78, sy: 0.04, sz: 0.56, py: 0.02 },
                    { sx: 0.82, sy: 0.095, sz: 0.07, py: 0.062, pz: -0.27 },
                    { sx: 0.82, sy: 0.095, sz: 0.07, py: 0.062, pz:  0.27 },
                    { sx: 0.46, sy: 0.04, sz: 0.045, px: -0.02, py: 0.31, pz: -0.26 },
                    { sx: 0.46, sy: 0.04, sz: 0.045, px: -0.02, py: 0.31, pz:  0.26 },
                ]), MAT.holoWire);
                holoMesh.position.set(cx, 1.85, CONV_Z);
                detailLodGroup.add(holoMesh);
            } else if (spec.eolGantry) {
                /* ST09 TEST: Automated EOL Bed-of-Nails Plunge Gantry + Side Reject Diverter Spur + Diagnostic Rack */
                [-0.82, 0.82].forEach(dx => sb.add('slate', { sx: 0.12, sy: 2.38, sz: 0.12, px: cx + dx, py: 1.19, pz: CONV_Z }));
                sb.add('slateDark', { sx: 1.78, sy: 0.18, sz: 0.36, px: cx, py: 2.38, pz: CONV_Z });
                /* Moving pneumatic test probe plate that plunges onto BIW during TEST */
                eolHead = new THREE.Mesh(mergePrimGeos([
                    { sx: 0.92, sy: 0.08, sz: 0.62 },
                    { t: 'cylLow', sx: 0.05, sy: 0.65, sz: 0.05, px: -0.35, py: 0.36 },
                    { t: 'cylLow', sx: 0.05, sy: 0.65, sz: 0.05, px:  0.35, py: 0.36 },
                    { t: 'cylLow', sx: 0.03, sy: 0.16, sz: 0.03, px: -0.28, py: -0.10, pz: -0.18 },
                    { t: 'cylLow', sx: 0.03, sy: 0.16, sz: 0.03, px:  0.28, py: -0.10, pz: -0.18 },
                    { t: 'cylLow', sx: 0.03, sy: 0.16, sz: 0.03, px: -0.28, py: -0.10, pz:  0.18 },
                    { t: 'cylLow', sx: 0.03, sy: 0.16, sz: 0.03, px:  0.28, py: -0.10, pz:  0.18 },
                ]), MAT.steelDark);
                eolHead.position.set(cx, 1.88, CONV_Z);
                worldGroup.add(eolHead);
                /* Quarantine/reject roller spur branching toward rear */
                sb.add('slate', { sx: 0.78, sy: 0.10, sz: 1.65, px: cx + 1.02, py: 0.68, pz: -2.75 });
                sb.add('fanucFlt', { sx: 0.78, sy: 0.03, sz: 0.08, px: cx + 1.02, py: 0.75, pz: -3.55 });
            } else if (spec.packRack) {
                /* ST10 PACK: Outfeed shipping accumulation lane + 3-tier finished BIW shipping dunnage rack */
                [-1.15, 0.35].forEach(dx => {
                    [-3.75, -2.85].forEach(dz => sb.add('archSteel', { sx: 0.09, sy: 2.35, sz: 0.09, px: cx + dx, py: 1.18, pz: dz }));
                });
                [0.45, 1.25, 2.05].forEach(ry => {
                    sb.add('steelDark', { sx: 1.56, sy: 0.05, sz: 0.94, px: cx - 0.40, py: ry, pz: -3.30 });
                    const packedHood = new THREE.Mesh(PANEL_HOOD_GEO, MAT.skuCoat);
                    packedHood.scale.set(0.92, 0.92, 0.92);
                    packedHood.rotation.set(0, 0, 0);
                    packedHood.position.set(cx - 0.40, ry + 0.026, -3.30);
                    packedHood.castShadow = true;
                    worldGroup.add(packedHood);
                });
            }

            if (companion && !companion.inverted) {
                /* Floor-mounted companion pedestal (ST05 weld partner, ST06 cobot bench) */
                _q.setFromAxisAngle(_v3b.set(1, 0, 0), -Math.PI / 2);
                const pedX = companion.root.position.x;
                const pedZ = companion.root.position.z;
                const pedS = companion.root.position.y > 0.2 ? 1.28 : 1.62;
                _m4.compose(_v3.set(pedX, 0.006, pedZ), _q, _s.set(pedS, pedS, 1));
                aoInst.setMatrixAt(companionAoIndex, _m4);
            }

            /* Direct per-robot hitboxes registered FIRST so tapping a robot opens Hero Inspection Mode */
            if (robot.rHit) pickTargets.push(robot.rHit);
            if (companion && companion.rHit) pickTargets.push(companion.rHit);

            /* Invisible clean raycast hitbox covering cell footprint */
            const hitBox = new THREE.Mesh(GEO.box, MAT.dcsClear);
            hitBox.scale.set(CELL_PITCH * 0.86, 2.9, 4.0);
            hitBox.position.set(cx, 1.45, -0.35);
            hitBox.visible = false;
            hitBox.userData.roomN = st.rm.n;
            worldGroup.add(hitBox);
            pickTargets.push(hitBox);

            /* Active Focus Floor Ring around robot pedestal */
            const focusRing = new THREE.Mesh(GEO.ring, MAT.focusRing);
            focusRing.rotation.x = -Math.PI / 2;
            focusRing.position.set(cx, 0.015, ROB_Z);
            focusRing.visible = false;
            worldGroup.add(focusRing);

            /* Workholding Fixture + Actuating Pneumatic Clamping Arms straddling the conveyor */
            addCellProcessHardware(sb, prog, cx);
            const quietClamp = prog === 'DOCK' || prog === 'PAINT' || prog === 'METRO' || prog === 'VISION' || prog === 'PACK';
            if (!quietClamp) {
                [-0.58, 0.58].forEach(jz => {
                    sb.add('slate', { sx: 0.14, sy: 0.82, sz: 0.10, px: cx, py: 0.41, pz: CONV_Z + jz });
                });
            } else if (prog === 'PACK') {
                [-0.46, 0.46].forEach(jz => {
                    sb.add('steelDark', { sx: 0.08, sy: 0.18, sz: 0.08, px: cx, py: 0.86, pz: CONV_Z + jz });
                });
            } else if (prog === 'DOCK') {
                [-0.36, 0.36].forEach(jz => {
                    sb.add('cabinet', { t: 'cylLow', sx: 0.08, sy: 0.05, sz: 0.08, px: cx, py: 0.84, pz: CONV_Z + jz });
                });
            }
            const clampL = new THREE.Mesh(GEO.box, MAT.steelDark);
            const clampR = new THREE.Mesh(GEO.box, MAT.steelDark);
            if (prog === 'PRESS') {
                clampL.scale.set(0.34, 0.08, 0.16);
                clampR.scale.set(0.34, 0.08, 0.16);
            } else if (prog === 'WELD') {
                clampL.scale.set(0.14, 0.10, 0.26);
                clampR.scale.set(0.14, 0.10, 0.26);
            } else if (prog === 'LASER' || prog === 'TEST') {
                clampL.scale.set(0.10, 0.05, 0.22);
                clampR.scale.set(0.10, 0.05, 0.22);
            } else if (prog === 'ASSY') {
                clampL.scale.set(0.18, 0.06, 0.12);
                clampR.scale.set(0.18, 0.06, 0.12);
            } else {
                clampL.scale.set(0.16, 0.055, 0.12);
                clampR.scale.set(0.16, 0.055, 0.12);
            }
            clampL.position.set(cx, 0.88, CONV_Z - 0.50);
            clampR.position.set(cx, 0.88, CONV_Z + 0.50);
            detailLodGroup.add(clampL, clampR);

            /* Detailed Fanuc R-30iB Plus Controller Cabinet (Doors, Vents, Fan Grille, Rotary Disconnect + Coiled Teach Pendant Cable!) */
            const cabX = cx - 0.85;
            sb.add('cabinet',   { sx: 0.76, sy: 1.48, sz: 0.56, px: cabX, py: 0.74, pz: CAB_Z });
            sb.add('slateDark', { sx: 0.78, sy: 0.12, sz: 0.58, px: cabX, py: 0.06, pz: CAB_Z });
            /* Proud double doors, center seam, handle, and rotary disconnect */
            sb.add('cabinet',   { sx: 0.33, sy: 1.28, sz: 0.028, px: cabX - 0.175, py: 0.78, pz: CAB_Z + 0.292 });
            sb.add('cabinet',   { sx: 0.33, sy: 1.28, sz: 0.028, px: cabX + 0.175, py: 0.78, pz: CAB_Z + 0.292 });
            sb.add('slateDark', { sx: 0.028, sy: 1.30, sz: 0.02, px: cabX, py: 0.78, pz: CAB_Z + 0.312 });
            sb.add('slateDark', { sx: 0.34, sy: 0.018, sz: 0.016, px: cabX - 0.175, py: 1.40, pz: CAB_Z + 0.312 });
            sb.add('slateDark', { sx: 0.34, sy: 0.018, sz: 0.016, px: cabX + 0.175, py: 1.40, pz: CAB_Z + 0.312 });
            sb.add('slateDark', { sx: 0.34, sy: 0.018, sz: 0.016, px: cabX - 0.175, py: 0.18, pz: CAB_Z + 0.312 });
            sb.add('slateDark', { sx: 0.34, sy: 0.018, sz: 0.016, px: cabX + 0.175, py: 0.18, pz: CAB_Z + 0.312 });
            sb.add('alumMach',  { sx: 0.028, sy: 0.16, sz: 0.028, px: cabX - 0.05, py: 0.92, pz: CAB_Z + 0.328 });
            sb.add('alumMach',  { sx: 0.028, sy: 0.16, sz: 0.028, px: cabX + 0.05, py: 0.92, pz: CAB_Z + 0.328 });
            sb.add('fanucFlt',  { sx: 0.09,  sy: 0.09, sz: 0.04,  px: cabX + 0.22, py: 1.15, pz: CAB_Z + 0.32 });
            sb.add('slateDark', { sx: 0.03,  sy: 0.06, sz: 0.05,  px: cabX + 0.22, py: 1.15, pz: CAB_Z + 0.345 });
            /* Deeper louver stacks and a proud side fan grille */
            [0.28, 0.33, 0.38, 0.43, 0.48, 1.22, 1.27, 1.32, 1.37].forEach(vy => {
                sb.add('cabVent', { sx: 0.24, sy: 0.018, sz: 0.022, px: cabX - 0.175, py: vy, pz: CAB_Z + 0.318 });
                sb.add('cabVent', { sx: 0.24, sy: 0.018, sz: 0.022, px: cabX + 0.175, py: vy, pz: CAB_Z + 0.318 });
            });
            sb.add('cabVent',   { t: 'cyl', sx: 0.26, sy: 0.036, sz: 0.26, px: cabX + 0.40, py: 1.18, pz: CAB_Z, rz: Math.PI / 2 });
            sb.add('steelDark', { t: 'torus', sx: 0.26, sy: 0.26, sz: 0.26, px: cabX + 0.41, py: 1.18, pz: CAB_Z, ry: Math.PI / 2 });
            sb.add('slateDark', { sx: 0.02, sy: 0.22, sz: 0.02, px: cabX + 0.41, py: 1.18, pz: CAB_Z });
            /* Overhead umbilical drop + teach pendant with a lit screen and a hanging cable */
            sb.add('cable',     { t: 'cylLow', sx: 0.06, sy: 1.52, sz: 0.06, px: cabX, py: 2.22, pz: CAB_Z + 0.28 });
            sb.add('steelDark', { t: 'cylLow', sx: 0.045, sy: 1.18, sz: 0.045, px: cabX + 0.62, py: 0.59, pz: CAB_Z + 0.20 });
            sb.add('slateDark', { sx: 0.30, sy: 0.24, sz: 0.05, px: cabX + 0.62, py: 1.22, pz: CAB_Z + 0.26, rx: -0.42 });
            sb.add('teachScreen', { sx: 0.24, sy: 0.16, sz: 0.02, px: cabX + 0.62, py: 1.24, pz: CAB_Z + 0.292, rx: -0.42 });
            sb.add('fanucRun',  { t: 'cylLow', sx: 0.04, sy: 0.028, sz: 0.04, px: cabX + 0.74, py: 1.30, pz: CAB_Z + 0.30, rx: 1.1 });
            sb.add('lampRun',   { t: 'cylLow', sx: 0.018, sy: 0.012, sz: 0.018, px: cabX + 0.50, py: 1.32, pz: CAB_Z + 0.30 });
            /* Hanging catenary: drops from the cabinet gland, sags, then rises to the pendant */
            sb.add('cable', { t: 'cylLow', sx: 0.038, sy: 0.22, sz: 0.038, px: cabX + 0.40, py: 1.02, pz: CAB_Z + 0.30, rz:  0.85 });
            sb.add('cable', { t: 'cylLow', sx: 0.038, sy: 0.20, sz: 0.038, px: cabX + 0.48, py: 0.78, pz: CAB_Z + 0.31, rz:  0.35 });
            sb.add('cable', { t: 'cylLow', sx: 0.038, sy: 0.22, sz: 0.038, px: cabX + 0.54, py: 0.62, pz: CAB_Z + 0.30, rz: -0.15 });
            sb.add('cable', { t: 'cylLow', sx: 0.038, sy: 0.20, sz: 0.038, px: cabX + 0.58, py: 0.78, pz: CAB_Z + 0.28, rz: -0.85 });
            sb.add('cable', { t: 'cylLow', sx: 0.036, sy: 0.18, sz: 0.036, px: cabX + 0.61, py: 0.98, pz: CAB_Z + 0.27, rz: -1.15 });
            sb.add('steelDark', { t: 'cylLow', sx: 0.03, sy: 0.04, sz: 0.03, px: cabX + 0.38, py: 1.12, pz: CAB_Z + 0.30 });

            /* Rear Perimeter Wire-Mesh Guarding Panel, Gate Interlock & Front T-Slot Extrusion Rail */
            _m4.compose(_v3.set(cx, 0.96, -2.15), _q.identity(), _s.set(CELL_PITCH - 0.14, 1.72, 1));
            rearPanelInst.setMatrixAt(i, _m4);
            sb.add('fanucRun', { sx: 0.06, sy: 0.26, sz: 0.06, px: cx + 0.72, py: 1.04, pz: -2.10 });
            sb.add('tslot',    { sx: CELL_PITCH - 0.12, sy: 0.05, sz: 0.05, px: cx, py: 1.05, pz: 1.72 });
            /* Lower polycarbonate kick panel catches the high-bay reflection without hiding the cell */
            sb.add('guardPoly', { sx: CELL_PITCH - 0.28, sy: 0.62, sz: 0.072, px: cx, py: 0.52, pz: 1.70 });
            sb.add('guardPoly', { sx: 0.072, sy: 0.70, sz: 1.55, px: cx - CELL_PITCH * 0.48, py: 0.56, pz: 0.72 });
            sb.add('tslot', { sx: CELL_PITCH - 0.10, sy: 0.078, sz: 0.078, px: cx, py: 0.18, pz: 1.72 });
            sb.add('tslot', { sx: 0.092, sy: 1.70, sz: 0.092, px: cx - CELL_PITCH * 0.48, py: 0.90, pz: 1.72 });
            /* Narrow highlight streaks, not a second milky pane */
            sb.add('glassStreak', { sx: CELL_PITCH - 0.56, sy: 0.028, sz: 0.005, px: cx, py: 0.78, pz: 1.692, uvFull: true });
            sb.add('alumMach', { sx: CELL_PITCH - 0.26, sy: 0.022, sz: 0.024, px: cx, py: 0.84, pz: 1.71 });
            sb.add('alumMach', { sx: CELL_PITCH - 0.26, sy: 0.018, sz: 0.02, px: cx, py: 0.22, pz: 1.71 });
            sb.add('latchWorn', { sx: CELL_PITCH - 0.28, sy: 0.040, sz: 0.016, px: cx, py: 0.200, pz: 1.754 });
            sb.add('latchWorn', { sx: 0.032, sy: 0.52, sz: 0.016, px: cx - CELL_PITCH * 0.46, py: 0.54, pz: 1.754 });
            /* Upper poly band: bright rails, dusted pane, and a faint interior reflection */
            sb.add('glassStreak', { sx: CELL_PITCH - 0.60, sy: 0.024, sz: 0.005, px: cx, py: 1.70, pz: 1.676, uvFull: true });
            sb.add('alumMach', { sx: CELL_PITCH - 0.26, sy: 0.028, sz: 0.032, px: cx, py: 1.78, pz: 1.70 });
            sb.add('alumMach', { sx: CELL_PITCH - 0.26, sy: 0.016, sz: 0.018, px: cx, py: 1.14, pz: 1.70 });
            sb.add('alumMach', { sx: 0.016, sy: 0.62, sz: 0.018, px: cx - (CELL_PITCH - 0.30) * 0.5, py: 1.46, pz: 1.70 });
            sb.add('alumMach', { sx: 0.016, sy: 0.62, sz: 0.018, px: cx + (CELL_PITCH - 0.30) * 0.5, py: 1.46, pz: 1.70 });
            sb.add('latchWorn', { sx: CELL_PITCH - 0.34, sy: 0.034, sz: 0.014, px: cx + 0.04, py: 1.142, pz: 1.730 });
            /* Bolt heads at the guard corners so the frame reads through the enclosure */
            [-1, 1].forEach((sxn) => {
                [0.28, 0.78, 1.22, 1.70].forEach((by) => {
                    sb.add('alumMach', { t: 'cylLow', sx: 0.078, sy: 0.014, sz: 0.078, px: cx + sxn * (CELL_PITCH * 0.5 - 0.16), py: by, pz: 1.778, rx: Math.PI / 2 });
                    sb.add('anchorBolt', { t: 'hexBolt', sx: 0.084, sy: 0.042, sz: 0.084, px: cx + sxn * (CELL_PITCH * 0.5 - 0.16), py: by, pz: 1.812, rx: Math.PI / 2 });
                    sb.add('slateDark', { t: 'cylLow', sx: 0.028, sy: 0.010, sz: 0.028, px: cx + sxn * (CELL_PITCH * 0.5 - 0.16), py: by, pz: 1.832, rx: Math.PI / 2 });
                });
            });
            /* Teach pendant hung on the aisle fence, with a short cable drop */
            const pendX = cx + 1.18;
            sb.add('slateDark', { sx: 0.20, sy: 0.28, sz: 0.05, px: pendX, py: 1.10, pz: 1.82, rx: -0.18 });
            sb.add('teachScreen', { sx: 0.15, sy: 0.12, sz: 0.014, px: pendX, py: 1.14, pz: 1.852, rx: -0.18 });
            sb.add('fanucRun', { t: 'cylLow', sx: 0.032, sy: 0.02, sz: 0.032, px: pendX + 0.07, py: 1.22, pz: 1.86 });
            sb.add('cable', { t: 'cylLow', sx: 0.018, sy: 0.32, sz: 0.018, px: pendX, py: 0.86, pz: 1.81 });
            sb.add('cable', { t: 'cylLow', sx: 0.016, sy: 0.24, sz: 0.016, px: pendX - 0.04, py: 0.62, pz: 1.80, rz: 0.35 });

            /* Rear depth: racks and a second cabinet row, kept at the bay brightness */
            sb.add('archSteel', { sx: 0.07, sy: 2.35, sz: 0.07, px: cx - 1.15, py: 1.18, pz: -4.15 });
            sb.add('archSteel', { sx: 0.07, sy: 2.35, sz: 0.07, px: cx + 1.15, py: 1.18, pz: -4.15 });
            sb.add('slate', { sx: 2.35, sy: 0.045, sz: 0.42, px: cx, py: 0.72, pz: -4.15 });
            sb.add('slate', { sx: 2.35, sy: 0.045, sz: 0.42, px: cx, py: 1.38, pz: -4.15 });
            sb.add('slate', { sx: 2.35, sy: 0.045, sz: 0.42, px: cx, py: 2.02, pz: -4.15 });
            sb.add('cabinet', { sx: 0.72, sy: 0.85, sz: 0.38, px: cx + 0.55, py: 0.48, pz: -4.35 });
            sb.add('toteBin', { sx: 0.28, sy: 0.18, sz: 0.22, px: cx - 0.55, py: 0.86, pz: -4.12 });
            sb.add('toteBin', { sx: 0.28, sy: 0.18, sz: 0.22, px: cx - 0.22, py: 0.86, pz: -4.12 });
            sb.add('cabinet', { sx: 0.62, sy: 1.55, sz: 0.42, px: cx + 0.95, py: 0.80, pz: -3.78 });
            sb.add('slateDark', { sx: 0.64, sy: 0.04, sz: 0.44, px: cx + 0.15, py: 1.27, pz: -3.72 });
            sb.add('cabVent', { sx: 0.28, sy: 0.08, sz: 0.02, px: cx + 0.15, py: 1.08, pz: -3.50 });
            /* Distant rack against the columns */
            sb.add('archSteel', { sx: 0.08, sy: 3.15, sz: 0.08, px: cx - 1.28, py: 1.58, pz: -4.78 });
            sb.add('archSteel', { sx: 0.08, sy: 3.15, sz: 0.08, px: cx + 1.28, py: 1.58, pz: -4.78 });
            sb.add('galv', { sx: 2.62, sy: 0.055, sz: 0.40, px: cx, py: 0.92, pz: -4.78 });
            sb.add('galv', { sx: 2.62, sy: 0.055, sz: 0.40, px: cx, py: 1.62, pz: -4.78 });
            sb.add('galv', { sx: 2.62, sy: 0.055, sz: 0.40, px: cx, py: 2.28, pz: -4.78 });
            sb.add('cabinet', { sx: 0.58, sy: 1.42, sz: 0.40, px: cx - 0.85, py: 0.74, pz: -3.62 });
            sb.add('toteBin', { sx: 0.32, sy: 0.20, sz: 0.24, px: cx - 0.7, py: 1.06, pz: -4.76 });
            sb.add('skuC', { sx: 0.30, sy: 0.18, sz: 0.22, px: cx + 0.35, py: 1.75, pz: -4.76 });

            /* Floor-painted station bay stencil */
            const stnCode = st.rel ? st.rel.stnId : ('ST' + B.pad(i + 1, 2));
            const stencil = new THREE.Mesh(GEO.plane, getFloorStencilMat(stnCode));
            stencil.scale.set(1.22, 0.46, 1);
            stencil.rotation.x = -Math.PI / 2;
            stencil.position.set(cx, 0.010, 2.24);
            worldGroup.add(stencil);

            /* 3-Lens Industrial Stack-Light Tower on cell corner post */
            const slX = cx - CELL_PITCH * 0.5 + 0.08;
            const slZ = -2.15;
            sb.add('steelDark', { t: 'cylLow', sx: 0.04, sy: 0.42, sz: 0.04, px: slX, py: 2.02, pz: slZ });
            const lensG = new THREE.Mesh(GEO.cylLow, MAT.lampRun);
            lensG.scale.set(0.11, 0.12, 0.11);
            lensG.position.set(slX, 2.26, slZ);
            const lensA = new THREE.Mesh(GEO.cylLow, MAT.lampOff);
            lensA.scale.set(0.11, 0.12, 0.11);
            lensA.position.set(slX, 2.39, slZ);
            const lensR = new THREE.Mesh(GEO.cylLow, MAT.lampOff);
            lensR.scale.set(0.11, 0.12, 0.11);
            lensR.position.set(slX, 2.52, slZ);
            worldGroup.add(lensG, lensA, lensR);

            /* Floating 3D-anchored HTML Callout Badge */
            const lbl = document.createElement('button');
            lbl.type = 'button';
            lbl.className = 'lbl3d';
            lbl.dataset.room = String(st.rm.n);
            lbl.innerHTML = '<span class="ldot"></span><span>' + stnCode + ' ' + prog + '</span><span class="lsub">RUN</span>';
            lbl.addEventListener('click', ev => {
                ev.stopPropagation();
                B.setInspectCell(st.rm.n, false);
                flyToStation(st.rm.n);
            });
            labelsHost.appendChild(lbl);

            /* World-Space Volumetric Laser/Plasma/Galvo Beam & Molten Cut Kerf Spot on BIW Chassis */
            let worldBeam = null, worldHalo = null, worldKerf = null, worldPlume = null, cellGlow = null, paintCone = null, laserFume = null;
            if (prog === 'WELD') {
                cellGlow = new THREE.Mesh(GEO.sphere, MAT.cellWeld);
                cellGlow.position.set(cx + 0.38, 1.18, 1.28);
                cellGlow.scale.set(0.07, 0.05, 0.07);
            } else if (prog === 'LASER') {
                cellGlow = new THREE.Mesh(GEO.cylLow, MAT.cellLaser);
                cellGlow.position.set(cx - 0.62, 1.16, 1.26);
                cellGlow.scale.set(0.18, 0.48, 0.18);
            } else if (prog === 'PRESS') {
                cellGlow = new THREE.Mesh(GEO.cylLow, MAT.cellCut);
                cellGlow.position.set(cx, 1.42, CONV_Z);
                cellGlow.scale.set(0.08, 0.72, 0.08);
            } else if (prog === 'PAINT') {
                cellGlow = new THREE.Mesh(GEO.plane, MAT.paintLand);
                cellGlow.rotation.x = -Math.PI / 2;
                cellGlow.position.set(cx - 1.06, 1.155, 1.22);
                cellGlow.scale.set(0.28, 0.18, 1);
                paintMistWorld = cellGlow;
                paintCone = new THREE.Group();
                for (let puff = 0; puff < 6; puff++) {
                    const t = puff / 5;
                    const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: MIST_TEX, color: 0xd5e0e6, transparent: true, opacity: 0.62 + t * 0.18, depthWrite: false, depthTest: false }));
                    const rad = 0.016 + t * 0.07;
                    mist.position.set((puff % 2 ? 1 : -1) * rad * 0.42, 1.70 - t * 0.52, 1.24 + ((puff % 3) - 1) * rad * 0.16);
                    mist.scale.set(0.055 + t * 0.08, 0.06 + t * 0.07, 1);
                    mist.renderOrder = 8;
                    paintCone.add(mist);
                }
                paintCone.position.set(0, 0, 0);
                worldGroup.add(paintCone);
            } else if (prog === 'METRO' || prog === 'VISION' || prog === 'TEST') {
                cellGlow = new THREE.Mesh(GEO.plane, MAT.cellMetro);
                cellGlow.position.set(cx, 1.55, 1.22);
                cellGlow.scale.set(1.65, 0.62, 1);
            }
            if (cellGlow) {
                cellGlow.renderOrder = 3;
                worldGroup.add(cellGlow);
            }
            if (prog === 'PRESS' || prog === 'LASER' || prog === 'WELD') {
                const bmMat = prog === 'PRESS' ? MAT.plasmaArc : (prog === 'LASER' ? MAT.laserBeam : MAT.weldCore);
                const haloMat = prog === 'PRESS' ? MAT.plasmaHalo : (prog === 'LASER' ? MAT.laserHalo : MAT.weldHalo);
                worldBeam = new THREE.Mesh(GEO.cylLow, bmMat);
                worldBeam.visible = false;
                worldGroup.add(worldBeam);
                worldHalo = new THREE.Mesh(GEO.cylLow, haloMat);
                worldHalo.visible = false;
                worldGroup.add(worldHalo);
                if (prog === 'LASER') {
                    worldPlume = new THREE.Mesh(GEO.plane, MAT.laserWisp);
                    worldPlume.visible = false;
                    worldPlume.renderOrder = 12;
                    worldPlume.frustumCulled = false;
                    worldGroup.add(worldPlume);
                    const fumeRibbon = new THREE.Mesh(GEO.plane, MAT.laserWisp);
                    fumeRibbon.visible = false;
                    fumeRibbon.renderOrder = 12;
                    fumeRibbon.frustumCulled = false;
                    worldGroup.add(fumeRibbon);
                    worldPlume.userData.ribbon = fumeRibbon;
                    laserFume = new THREE.Group();
                    for (let f = 0; f < 2; f++) {
                        const wisp = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeWispTex(), color: 0xffffff, transparent: true, opacity: 0.90, depthWrite: false, depthTest: false, toneMapped: false, fog: false }));
                        wisp.position.set(0.04 + 0.03 * f, 0.22 + f * 0.28, 0.08);
                        wisp.scale.set(0.11 + f * 0.02, 0.70 + f * 0.08, 1);
                        wisp.renderOrder = 12;
                        wisp.frustumCulled = false;
                        laserFume.add(wisp);
                    }
                    laserFume.visible = false;
                    worldGroup.add(laserFume);
                }
                worldKerf = new THREE.Mesh(GEO.sphere, prog === 'PRESS' ? MAT.plasmaArc : (prog === 'WELD' ? MAT.weldHit : (prog === 'LASER' ? MAT.laserHit : MAT.plasmaKerf)));
                worldKerf.material.depthTest = false;
                worldKerf.scale.set(0.22, 0.09, 0.22);
                worldKerf.visible = false;
                worldGroup.add(worldKerf);
            }

            stationEntries.push({
                idx: i,
                roomN: st.rm.n,
                prog,
                spec,
                x: cx,
                baseY,
                baseZ,
                robotAoIndex,
                robot,
                companion,
                turntable,
                holoMesh,
                eolHead,
                worldBeam,
                worldHalo,
                worldKerf,
                worldPlume,
                cellGlow,
                paintCone,
                laserFume,
                clampL,
                clampR,
                atcPocketA,
                atcPocketB,
                focusRing,
                lensG, lensA, lensR,
                lbl,
                lblSub: lbl.querySelector('.lsub'),
                anchor: new THREE.Vector3(cx, spec.rtu === 'overhead' ? 3.55 : 2.76, ROB_Z * 0.42),
                lastMatMode: 'run',
                lastStateCls: '',
                lastSubTxt: '',
            });
        });

        /* Moving blanks shuttle into each cell nest; hidden while a carry robot holds the part. */
        cellFlowBlank = new THREE.InstancedMesh(STAMPED_BLANK_GEO, MAT.panelOil, n);
        cellFlowDoor = new THREE.InstancedMesh(PANEL_DOOR_GEO, MAT.panelOil, n);
        cellFlowHood = new THREE.InstancedMesh(PANEL_HOOD_GEO, MAT.panelOil, n);
        cellFlowFender = new THREE.InstancedMesh(PANEL_FENDER_GEO, MAT.panelOil, n);
        cellFlowBlank.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        cellFlowBlank.frustumCulled = false;
        cellFlowBlank.castShadow = false;
        worldGroup.add(cellFlowBlank);
        cellFlowDoor.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        cellFlowHood.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        cellFlowFender.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        cellFlowDoor.frustumCulled = false;
        cellFlowHood.frustumCulled = false;
        cellFlowFender.frustumCulled = false;
        worldGroup.add(cellFlowDoor, cellFlowHood, cellFlowFender);
        /* Conveyor panels are instanced, so the oil film rides as its own instance on the skin. */
        cellFlowFilm = new THREE.InstancedMesh(GEO.plane, MAT.panelFilm, n);
        cellFlowFilm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        cellFlowFilm.frustumCulled = false;
        cellFlowFilm.renderOrder = 2;
        /* Oil now rides the stamped skin map, so this plane stays hidden and the cut holes stay open. */
        cellFlowFilm.visible = false;
        worldGroup.add(cellFlowFilm);
        cellFlowOil = new THREE.InstancedMesh(GEO.cylLow, MAT.panelSpot, n * 4);
        cellFlowOil.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        cellFlowOil.frustumCulled = false;
        cellFlowOil.castShadow = false;
        cellFlowOil.receiveShadow = true;
        worldGroup.add(cellFlowOil);
        cellFlowHoles = new THREE.InstancedMesh(HOLE_BLANK_GEO, MAT.panelHole, n);
        cellFlowHoleDoor = new THREE.InstancedMesh(HOLE_DOOR_GEO, MAT.panelHole, n);
        cellFlowHoleHood = new THREE.InstancedMesh(HOLE_HOOD_GEO, MAT.panelHole, n);
        cellFlowHoleFender = new THREE.InstancedMesh(HOLE_FENDER_GEO, MAT.panelHole, n);
        [cellFlowHoles, cellFlowHoleDoor, cellFlowHoleHood, cellFlowHoleFender].forEach((hm) => {
            hm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            hm.frustumCulled = false;
            worldGroup.add(hm);
        });
        locatorInst = new THREE.InstancedMesh(GEO.cylLow, MAT.alumMach, n * 2);
        locatorInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        locatorInst.frustumCulled = false;
        worldGroup.add(locatorInst);
        stackWashInst = new THREE.InstancedMesh(GEO.plane, MAT.stackWash, n * 2);
        stackWashInst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 6), 3);
        stackWashInst.frustumCulled = false;
        stackWashInst.renderOrder = 2;
        for (let wi = 0; wi < n; wi++) {
            const wx = x0 + wi * CELL_PITCH - CELL_PITCH * 0.5 + 0.08;
            _m4.compose(_v3.set(wx, 2.15, -2.02), _q.identity(), _s.set(0.72, 0.95, 1));
            stackWashInst.setMatrixAt(wi * 2, _m4);
            _m4.compose(_v3.set(x0 + wi * CELL_PITCH, 1.42, 1.64), _q.identity(), _s.set(CELL_PITCH - 0.55, 0.55, 1));
            stackWashInst.setMatrixAt(wi * 2 + 1, _m4);
            stackWashInst.setColorAt(wi * 2, _washCol.setHex(0x2ea05b));
            stackWashInst.setColorAt(wi * 2 + 1, _washCol.setHex(0x2ea05b));
        }
        stackWashInst.instanceMatrix.needsUpdate = true;
        if (stackWashInst.instanceColor) stackWashInst.instanceColor.needsUpdate = true;
        worldGroup.add(stackWashInst);
        wetSheenInst = new THREE.InstancedMesh(GEO.plane, MAT.wetSheen, bayCount * 2 + 4);
        let wetI = 0;
        const oilCells = stationEntries.filter((ent) => ent.prog === 'PRESS' || ent.prog === 'WELD');
        oilCells.forEach((ent) => {
            _q.setFromAxisAngle(_v3b.set(1, 0, 0), -Math.PI / 2);
            _m4.compose(_v3.set(ent.x + 0.15, 0.019, 2.15), _q, _s.set(2.5, 1.4, 1));
            wetSheenInst.setMatrixAt(wetI++, _m4);
        });
        while (wetI < bayCount * 2 + 4) {
            _m4.compose(_v3.set(0, -2, 0), _q.identity(), _s.set(0.001, 0.001, 1));
            wetSheenInst.setMatrixAt(wetI++, _m4);
        }
        wetSheenInst.instanceMatrix.needsUpdate = true;
        wetSheenInst.renderOrder = 1;
        worldGroup.add(wetSheenInst);
        robotSheenInst = new THREE.InstancedMesh(GEO.plane, MAT.robotSheen, n);
        for (let ri = 0; ri < n; ri++) {
            _q.setFromAxisAngle(_v3b.set(1, 0, 0), -Math.PI / 2);
            _m4.compose(_v3.set(x0 + ri * CELL_PITCH, -2, ROB_Z), _q, _s.set(0.001, 0.001, 1));
            robotSheenInst.setMatrixAt(ri, _m4);
        }
        robotSheenInst.instanceMatrix.needsUpdate = true;
        robotSheenInst.renderOrder = 1;
        worldGroup.add(robotSheenInst);
        cellFlowPack = new THREE.Mesh(BIW_LOWER_SPATTER_GEO, MAT.skuCoat);
        cellFlowPack.scale.set(0.92, 0.92, 0.92);
        cellFlowPack.visible = false;
        worldGroup.add(cellFlowPack);

        /* Flush all static merged machinery + instanced decals & rear guard panels */
        sb.flush(worldGroup, true);
        sbCap.flush(enclosureCapGroup, true);
        /* Upper mesh stays on the rear panels; a second poly band sits in the T-slot frame */
        guardPolyInst = new THREE.InstancedMesh(GEO.box, MAT.guardPoly, n);
        for (let pi = 0; pi < n; pi++) {
            const px = x0 + pi * CELL_PITCH;
            _m4.compose(_v3.set(px, 1.46, 1.685), _q.identity(), _s.set(CELL_PITCH - 0.30, 0.62, 0.028));
            guardPolyInst.setMatrixAt(pi, _m4);
        }
        guardPolyInst.instanceMatrix.needsUpdate = true;
        guardPolyInst.renderOrder = 2;
        worldGroup.add(guardPolyInst);
        aoInst.instanceMatrix.needsUpdate = true;
        aoInst.renderOrder = 4;
        rearPanelInst.instanceMatrix.needsUpdate = true;
        worldGroup.add(aoInst, rearPanelInst);
        const convShadow = new THREE.Mesh(GEO.plane, MAT.ao);
        convShadow.rotation.x = -Math.PI / 2;
        convShadow.scale.set(totalLen + 1.6, 1.35, 1);
        convShadow.position.set(0, 0.008, CONV_Z);
        convShadow.renderOrder = 1;
        worldGroup.add(convShadow);
        let oilPress = null, oilWeld = null;
        stationEntries.forEach((ent) => {
            if (ent.prog === 'PRESS') oilPress = ent;
            if (ent.prog === 'WELD') oilWeld = ent;
        });
        if (oilPress) floorReflect.material.uniforms.oilA.value.set(oilPress.x + 0.38, 2.34, 0.78);
        if (oilWeld) floorReflect.material.uniforms.oilB.value.set(oilWeld.x + 1.18, 2.28, 0.70);
        [oilPress, oilWeld].forEach((ent) => {
            if (!ent) return;
            const film = new THREE.Mesh(GEO.plane, MAT.oilFilm);
            film.rotation.x = -Math.PI / 2;
            film.scale.set(ent.prog === 'PRESS' ? 1.62 : 1.48, ent.prog === 'PRESS' ? 0.82 : 0.74, 1);
            /* Both sheens sit on the open aisle slab, clear of the front guard rail. */
            film.position.set(ent.x + (ent.prog === 'PRESS' ? 0.38 : 1.18), 0.021, ent.prog === 'PRESS' ? 2.34 : 2.28);
            film.renderOrder = 6;
            worldGroup.add(film);
        });
        const jointBatch = createStaticBatch();
        for (let jx = -lineHalfSpan - 1.8; jx <= lineHalfSpan + 1.8; jx += 3.6) {
            jointBatch.add('jointCut', { sx: 0.028, sy: 0.004, sz: 8.6, px: jx, py: 0.006, pz: 0.4 });
        }
        [-2.4, 1.2, 2.9].forEach((jz) => {
            jointBatch.add('jointCut', { sx: lineHalfSpan * 2 + 4.2, sy: 0.004, sz: 0.028, py: 0.006, pz: jz });
        });
        jointBatch.add('aislePaint', { sx: lineHalfSpan * 2 + 2.4, sy: 0.004, sz: 0.07, py: 0.008, pz: 2.62 });
        jointBatch.add('aislePaint', { sx: lineHalfSpan * 2 + 2.4, sy: 0.004, sz: 0.045, py: 0.008, pz: 3.55 });
        jointBatch.flush(worldGroup, false);

        /* 5. Autonomous Mobile Robots (AMRs / AGVs) Gliding Along Front Logistics Highway */
        const amrBodyGeo = mergePrimGeos([
            { sx: 1.05, sy: 0.22, sz: 0.72, py: 0.14 },
            { sx: 0.88, sy: 0.06, sz: 0.56, py: 0.28 },
        ]);
        const amrTrimGeo = mergePrimGeos([
            { sx: 1.08, sy: 0.07, sz: 0.75, py: 0.07 },
            { t: 'cylLow', sx: 0.12, sy: 0.08, sz: 0.12, px: 0.46, py: 0.27 },
        ]);
        for (let a = 0; a < 3; a++) {
            const ag = new THREE.Group();
            const bm = new THREE.Mesh(amrBodyGeo, MAT.amrBody);
            bm.castShadow = true; bm.receiveShadow = true;
            ag.add(bm);
            ag.add(new THREE.Mesh(amrTrimGeo, MAT.slateDark));
            const cargo = new THREE.Mesh(BIW_LOWER_SPATTER_GEO, a === 2 ? MAT.skuCoat : MAT.skuA);
            cargo.scale.set(0.76, 0.76, 0.76);
            cargo.position.y = 0.32;
            cargo.castShadow = true;
            ag.add(cargo);
            const lidar = new THREE.Mesh(GEO.plane, MAT.amrLidar);
            lidar.scale.set(1.25, 0.82, 1);
            lidar.rotation.x = -Math.PI / 2;
            lidar.position.set(0.85, 0.015, 0);
            ag.add(lidar);
            ag.position.set(0, 0, 3.25 + (a % 2) * 0.62);
            worldGroup.add(ag);
            amrFleet.push({ group: ag, phase: a / 3, dir: a % 2 === 0 ? 1 : -1, z: 3.18 + (a % 2) * 0.76, speed: 0.055 + a * 0.012 });
        }

        /* 6. Inter-Cell Fanuc DCS Space Check Interference Planes */
        for (let i = 0; i < n - 1; i++) {
            const famA = B.fanucFamilyFor(gates[i].rm.program);
            const famB = B.fanucFamilyFor(gates[i + 1].rm.program);
            if (famA.reachMm + famB.reachMm <= 3400) continue;
            const xMid = -lineHalfSpan + (i + 1) * CELL_PITCH;
            const plane = new THREE.Mesh(GEO.plane, MAT.dcsClear);
            plane.scale.set(2.8, 2.2, 1);
            plane.rotation.y = Math.PI / 2;
            plane.position.set(xMid, 1.15, -0.15);
            worldGroup.add(plane);
            dcsPlanes.push({ idx: i, mesh: plane });
        }
    }

