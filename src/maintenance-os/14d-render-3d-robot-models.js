    /* ---- Build Authentic Published-Proportion Fanuc Robot Models with 2-Tier LOD ---- */
    /* Shared helper: 8-bolt octagonal base anchor ring + machined ISO 9409 flange builder */
    function addBoltRingSpecs(arr, r, y, count, sz) {
        for (let b = 0; b < count; b++) {
            const ang = (b / count) * Math.PI * 2 + Math.PI / count;
            /* Washer + authentic 6-sided hex bolt head */
            arr.push(
                { t: 'cylLow', sx: sz * 1.28, sy: sz * 0.22, sz: sz * 1.28, px: Math.cos(ang) * r, py: y - sz * 0.24, pz: Math.sin(ang) * r },
                { t: 'hexBolt', sx: sz, sy: sz * 0.68, sz: sz, px: Math.cos(ang) * r, py: y, pz: Math.sin(ang) * r, ry: ang }
            );
        }
    }

    /* Base rings split the dark washer from the steel head so the plate reads as fastened. */
    function addBaseBoltRing(washers, heads, r, y, count, sz) {
        for (let b = 0; b < count; b++) {
            const ang = (b / count) * Math.PI * 2 + Math.PI / count;
            washers.push({ t: 'cylLow', sx: sz * 1.46, sy: sz * 0.20, sz: sz * 1.46, px: Math.cos(ang) * r, py: y - sz * 0.22, pz: Math.sin(ang) * r });
            heads.push({ t: 'hexBolt', sx: sz, sy: sz * 0.72, sz: sz, px: Math.cos(ang) * r, py: y + sz * 0.04, pz: Math.sin(ang) * r, ry: ang });
        }
    }

    /* Bolt circle on a vertical casting face (axis along Z) so joint bosses read as fastened, not smooth tubes. */
    function addFaceBoltRingSpecs(arr, r, px, py, pz, count, sz) {
        for (let b = 0; b < count; b++) {
            const ang = (b / count) * Math.PI * 2 + Math.PI / count;
            arr.push({
                t: 'cylLow',
                sx: sz, sy: sz * 0.48, sz: sz,
                px: px + Math.cos(ang) * r,
                py: py + Math.sin(ang) * r,
                pz,
                rx: Math.PI / 2,
            });
        }
    }

    function buildIsoFlangeSpecs(radius, thickness) {
        const specs = [
            { t: 'cyl', sx: radius * 2, sy: thickness, sz: radius * 2, py: thickness * 0.5 },
            { t: 'cyl', sx: radius * 1.15, sy: thickness * 1.35, sz: radius * 1.15, py: thickness * 0.65 },
        ];
        addBoltRingSpecs(specs, radius * 0.74, thickness + 0.005, 6, radius * 0.16);
        /* ISO 9409 alignment dowel pin */
        specs.push({ t: 'cylLow', sx: radius * 0.14, sy: 0.018, sz: radius * 0.14, px: radius * 0.74, py: thickness + 0.009 });
        return specs;
    }

    function buildFanuc3D(fam, prog, roomN, opts) {
        opts = opts || {};
        const modelKey = opts.cobot ? 'CRX-10iA/L' : (fam.key || 'M-710iC/50');
        const specFam = B.FANUC_FAMILIES[modelKey] || fam;
        const isR2000 = modelKey === 'R-2000iC/210F';
        const isM410  = modelKey === 'M-410iC/185';
        const isM710  = modelKey === 'M-710iC/50';
        const isP250  = modelKey === 'P-250iB/15';
        const isLRM   = modelKey === 'LR Mate 200iD';
        const isCRX   = modelKey === 'CRX-10iA/L';

        const root = new THREE.Group();
        root.rotation.y = opts.yaw != null ? opts.yaw : -Math.PI / 2;
        if (opts.inverted) root.rotation.x = Math.PI;

        /* Published OEM DH dimensions mapped cleanly to consistent world scale (0.88 m per 1000 mm) */
        const S = (opts.scale != null ? opts.scale : 1) * 0.88;
        const dh = specFam.dhMm;
        const riserH = (isLRM && !opts.inverted) ? 0.64 : 0; // Compact LR Mate sits on machined precision pedestal riser
        const d1 = (dh.D1 / 1000) * S;
        const a1 = (dh.A1 / 1000) * S;
        const a2 = (dh.A2 / 1000) * S;
        const a3 = (dh.A3 / 1000) * S;
        const d4 = (dh.D4 / 1000) * S;
        const d6 = (dh.D6 / 1000) * S;
        const baseW = Math.max(0.24, ((specFam.baseMm || 560) / 1000) * S);
        const bulk = isM410 ? 1.16 : (isR2000 ? 1.06 : (isM710 ? 0.86 : (isP250 ? 0.76 : (isCRX ? 0.62 : 0.46))));

        const paintMat = isCRX ? MAT.cobotWhite : MAT.fanucRun;
        const darkMat  = isCRX ? MAT.cobotSage : MAT.slateDark;
        const paintable = [];
        const heroParts = [];
        const midParts = [];
        const bellowsParts = [];

        const tagPick = (obj) => {
            obj.userData.roomN = roomN;
            obj.userData.robotKey = modelKey;
            obj.userData.isCompanion = !!opts.isCompanion;
            return obj;
        };
        const addMerged = (parent, specs, mat, isPaint, isHero) => {
            if (!specs || !specs.length) return null;
            const m = new THREE.Mesh(mergePrimGeos(specs), mat);
            m.castShadow = !isHero;
            m.receiveShadow = true;
            tagPick(m);
            if (isHero) { m.visible = false; heroParts.push(m); }
            parent.add(m);
            if (isPaint && !isCRX) paintable.push(m);
            return m;
        };
        const addDecals = (parent, quads) => {
            if (!quads || !quads.length) return null;
            const m = new THREE.Mesh(mergeDecalQuads(quads), MAT.decalAtlas);
            m.visible = false;
            tagPick(m);
            heroParts.push(m);
            parent.add(m);
            return m;
        };
        const addMid = (parent, specs, mat) => {
            const m = addMerged(parent, specs, mat, false, false);
            if (!m) return null;
            m.visible = false;
            midParts.push(m);
            return m;
        };

        /* ---- 1. Baseplate, Anchor Bolts, Optional Riser / RTU Bogie, Base Grime Ring ---- */
        const baseDark = [];
        const baseAlumHero = [];
        const baseBoltHero = [];
        const baseBoltMid = [];
        const baseWashHero = [];
        const baseWashMid = [];
        if (riserH > 0) {
            /* Precision bolted pedestal riser for compact LR Mate 200iD so its 717 mm arm works at line height */
            baseDark.push(
                { t: 'chamfer', sx: 0.46, sy: 0.05, sz: 0.46, py: 0.025 },
                { t: 'cyl', sx: 0.24, sy: riserH - 0.08, sz: 0.24, py: 0.05 + (riserH - 0.08) * 0.5 },
                { t: 'chamfer', sx: 0.30, sy: 0.04, sz: 0.30, py: riserH - 0.02 }
            );
            addBaseBoltRing(baseWashHero, baseBoltHero, 0.20, 0.086, 6, 0.062);
            addBaseBoltRing(baseWashMid, baseBoltMid, 0.20, 0.084, 6, 0.058);
        }
        if (isCRX) {
            /* Clean machined circular cobot bench base */
            baseDark.push({ t: 'cyl', sx: baseW * 1.15, sy: 0.055, sz: baseW * 1.15, py: riserH + 0.028 });
            addBaseBoltRing(baseWashHero, baseBoltHero, baseW * 0.48, riserH + 0.086, 6, 0.056);
            addBaseBoltRing(baseWashMid, baseBoltMid, baseW * 0.48, riserH + 0.084, 6, 0.052);
        } else {
            /* Chamfered heavy cast baseplate + cylindrical J1 base pedestal + rear Harting connector box */
            baseDark.push(
                { t: 'chamfer', sx: baseW, sy: 0.075, sz: baseW, py: riserH + 0.038 },
                { t: 'taper', sx: baseW * 0.72, sy: d1 * 0.46, sz: baseW * 0.72, py: riserH + 0.07 + d1 * 0.23 },
                /* Crown flange sticks past the J1 collar so the close-up can count the base bolts. */
                { t: 'cyl', sx: baseW * 1.08, sy: 0.022, sz: baseW * 1.08, py: riserH + 0.07 + d1 * 0.46 + 0.004 },
                { t: 'chamfer', sx: 0.16 * bulk, sy: 0.20 * bulk, sz: 0.26 * bulk, px: -baseW * 0.44, py: riserH + 0.18 * bulk }
            );
            addBaseBoltRing(baseWashHero, baseBoltHero, baseW * 0.42, riserH + 0.136, 8, Math.max(0.052, 0.064 * bulk));
            /* Bolt heads sit proud of the plate so the close-up still reads them through the fence. */
            addBaseBoltRing(baseWashMid, baseBoltMid, baseW * 0.42, riserH + 0.132, 8, Math.max(0.050, 0.062 * bulk));
            /* The aisle rail covers the lower plate, so a second ring sits on the visible pedestal crown. */
            addBaseBoltRing(baseWashMid, baseBoltMid, baseW * 0.30, riserH + 0.07 + d1 * 0.46 + 0.034, 6, Math.max(0.046, 0.056 * bulk));
            addBaseBoltRing(baseWashHero, baseBoltHero, baseW * 0.30, riserH + 0.07 + d1 * 0.46 + 0.038, 6, Math.max(0.046, 0.056 * bulk));
            baseDark.push(
                { t: 'cyl', sx: baseW * 0.70, sy: 0.022, sz: baseW * 0.70, py: riserH + 0.07 + d1 * 0.18 },
                { sx: 0.018 * bulk, sy: 0.036 * bulk, sz: 0.014 * bulk, px: baseW * 0.34, py: riserH + 0.07 + d1 * 0.22, pz: baseW * 0.18 },
                { sx: 0.016 * bulk, sy: 0.028 * bulk, sz: 0.014 * bulk, px: -baseW * 0.30, py: riserH + 0.07 + d1 * 0.30, pz: -baseW * 0.16 }
            );
            /* Rear cable gland + pneumatic air manifold on hero LOD */
            baseAlumHero.push(
                { t: 'cylLow', sx: 0.045 * bulk, sy: 0.08 * bulk, sz: 0.045 * bulk, px: -baseW * 0.52, py: riserH + 0.15 * bulk, pz: -0.06 * bulk, rz: Math.PI / 2 },
                { t: 'cylLow', sx: 0.045 * bulk, sy: 0.08 * bulk, sz: 0.045 * bulk, px: -baseW * 0.52, py: riserH + 0.15 * bulk, pz:  0.06 * bulk, rz: Math.PI / 2 }
            );
        }
        if (opts.hasRtu) {
            baseDark.push(
                { t: 'chamfer', sx: Math.max(0.84, baseW * 1.24), sy: 0.10, sz: Math.max(0.84, baseW * 1.24), py: -0.05 },
                { sx: 0.17, sy: 0.12, sz: Math.max(0.90, baseW * 1.32), px: -Math.max(0.32, baseW * 0.46), py: -0.09 },
                { sx: 0.17, sy: 0.12, sz: Math.max(0.90, baseW * 1.32), px:  Math.max(0.32, baseW * 0.46), py: -0.09 }
            );
        }
        if (isP250) {
            /* ATEX Explosion-Proof Purge Control Box mounted on P-250iB base side */
            baseDark.push(
                { t: 'chamfer', sx: 0.24, sy: 0.30, sz: 0.16, px: -0.08, py: 0.24, pz: -baseW * 0.50 }
            );
            baseAlumHero.push(
                { t: 'cyl', sx: 0.06, sy: 0.04, sz: 0.06, px: -0.08, py: 0.30, pz: -baseW * 0.59, rx: Math.PI / 2 },
                { t: 'cylLow', sx: 0.022, sy: 0.34, sz: 0.022, px: 0.02, py: 0.38, pz: -baseW * 0.46 }
            );
        }
        addMerged(root, baseDark, isCRX ? MAT.alumMach : MAT.slateDark, false, false);
        addMerged(root, baseAlumHero, MAT.alumMach, false, true);
        addMerged(root, baseWashHero, MAT.boltWasher, false, true);
        addMerged(root, baseBoltHero, MAT.boltHead, false, true);
        /* Mid bolt ring stays off the far phone overview and returns on close-ups. */
        addMid(root, baseWashMid, MAT.boltWasher);
        addMid(root, baseBoltMid, MAT.boltHead);
        /* Pedestal bolts sit proud of the casting, above the aisle rail that hides the baseplate. */
        if (!isCRX && !opts.inverted && riserH === 0) {
            const faceWash = [];
            const faceHeads = [];
            const head = (isP250 ? 0.108 : 0.072) * Math.max(0.92, bulk);
            const washer = head * 1.48;
            /* Camera-facing pedestal bolts, clear of the taper and the dress-pack. */
            const faceX = baseW * 0.46;
            const faceY = riserH + 0.07 + d1 * (isP250 ? 0.36 : 0.28);
            [-0.13, 0, 0.13].forEach((dz) => {
                faceWash.push({ t: 'cylLow', sx: washer, sy: 0.018, sz: washer, px: faceX, py: faceY, pz: dz, rz: Math.PI / 2 });
                faceHeads.push({ t: 'hexBolt', sx: head, sy: head * 0.64, sz: head, px: faceX + head * 0.46, py: faceY, pz: dz, rz: Math.PI / 2 });
            });
            /* Crown ring sits on the flange, outside the J1 collar, so each hex head stays separate. */
            const crownY = riserH + 0.07 + d1 * 0.46 + (isP250 ? 0.034 : 0.020);
            const crownR = baseW * (isP250 ? 0.46 : 0.43);
            for (let b = 0; b < 8; b++) {
                const ang = (b / 8) * Math.PI * 2 + Math.PI / 8;
                const bx = Math.cos(ang) * crownR;
                const bz = Math.sin(ang) * crownR;
                faceWash.push({ t: 'cylLow', sx: washer, sy: 0.016, sz: washer, px: bx, py: crownY, pz: bz });
                faceHeads.push({ t: 'hexBolt', sx: head, sy: head * 0.62, sz: head, px: bx, py: crownY + 0.024, pz: bz, ry: ang });
            }
            addMid(root, faceWash, MAT.boltWasher);
            addMid(root, faceHeads, MAT.boltHead);
        }
        /* J1 wear is the bronze band the close-up can see: outside the base bolts, and again
           on the slew collar. The darker crown tone was disappearing into the shadowed casting. */
        addMid(root, [
            { t: 'torus', sx: baseW * 1.12, sy: baseW * 1.12, sz: 0.78, py: riserH + 0.108, rx: Math.PI / 2 },
            { t: 'torus', sx: baseW * 1.22, sy: baseW * 1.22, sz: 0.92, py: riserH + 0.07 + d1 * 0.46 + 0.02, rx: Math.PI / 2 },
        ], MAT.wearRing);

        /* Subtle wear & grime floor ring under floor-mounted bases (hero LOD) */
        if (!opts.inverted && !isCRX) {
            const grime = new THREE.Mesh(GEO.plane, MAT.baseGrime);
            grime.rotation.x = -Math.PI / 2;
            grime.position.y = 0.011;
            const gSz = Math.max(0.75, baseW * 1.48);
            grime.scale.set(gSz, gSz, 1);
            grime.visible = false;
            tagPick(grime);
            heroParts.push(grime);
            root.add(grime);
        }
        /* Technical ID Plate & J1 Zero-Mark Decal on Base Pedestal (Hero LOD) */
        addDecals(root, [
            { q: 'id',   px: 0, py: riserH + Math.max(0.16, d1 * 0.26), pz: baseW * 0.37, w: 0.15 * Math.max(0.75, bulk), h: 0.13 * Math.max(0.75, bulk) },
            { q: 'zero', px: baseW * 0.37, py: riserH + Math.max(0.16, d1 * 0.26), pz: 0, ry: Math.PI / 2, w: 0.14 * Math.max(0.75, bulk), h: 0.12 * Math.max(0.75, bulk) },
        ]);
        /* Worn ISO plate: chipped corners and a grease wipe across the hero nameplate */
        addMerged(root, [
            { sx: 0.028 * Math.max(0.75, bulk), sy: 0.010, sz: 0.006, px: -0.052 * Math.max(0.75, bulk), py: riserH + Math.max(0.16, d1 * 0.26) + 0.048, pz: baseW * 0.37 + 0.006 },
            { sx: 0.022 * Math.max(0.75, bulk), sy: 0.008, sz: 0.006, px: 0.048 * Math.max(0.75, bulk), py: riserH + Math.max(0.16, d1 * 0.26) - 0.046, pz: baseW * 0.37 + 0.006 },
            { sx: 0.070 * Math.max(0.75, bulk), sy: 0.008, sz: 0.004, px: 0.006, py: riserH + Math.max(0.16, d1 * 0.26) - 0.012, pz: baseW * 0.37 + 0.007 },
        ], MAT.latchWorn, false, true);

        /* ---- 2. J1 Turntable Pivot (Published D1 + A1 Forward Clevis Offset) ---- */
        const j1Pivot = new THREE.Group();
        j1Pivot.position.y = riserH;
        root.add(j1Pivot);

        const j1Paint = [], j1Dark = [], j1AlumHero = [], j1LedHero = [], j1BoltMid = [];
        if (isCRX) {
            /* Smooth rounded CRX J1 column & curved inline dome + crisp concentric sage LED ring */
            j1Paint.push(
                { t: 'cyl', sx: 0.165, sy: d1 * 0.85, sz: 0.165, py: d1 * 0.45 },
                { t: 'dome', sx: 0.170, sy: 0.170, sz: 0.170, py: d1 * 0.94 }
            );
            j1Dark.push({ t: 'cyl', sx: 0.174, sy: 0.032, sz: 0.174, py: 0.072 });
            j1LedHero.push({ t: 'cyl', sx: 0.180, sy: 0.016, sz: 0.180, py: 0.098 });
        } else {
            /* Machined J1 slew-ring bearing collar */
            j1Dark.push({ t: 'cyl', sx: baseW * 0.74, sy: 0.055, sz: baseW * 0.74, py: d1 * 0.48 });
            addMid(j1Pivot, [
                { t: 'torus', sx: baseW * 1.02, sy: baseW * 1.02, sz: 0.80, py: d1 * 0.48, rx: Math.PI / 2 },
            ], MAT.wearRing);
            /* Dark joint gap so the ochre silhouette separates at line distance */
            j1Dark.push({ t: 'cyl', sx: baseW * 0.70, sy: 0.028, sz: baseW * 0.70, py: d1 * 0.46 });
            /* Sculpted chamfered J1 cast turret & forward A1 shoulder clevis cheeks */
            j1Paint.push(
                { t: 'cyl', sx: baseW * 0.62, sy: d1 * 0.38, sz: baseW * 0.62, py: d1 * 0.68 },
                { t: 'chamfer', sx: Math.max(0.20, a1 + 0.20 * bulk), sy: 0.26 * bulk, sz: 0.30 * bulk, px: a1 * 0.38, py: d1 - 0.08 * bulk },
                /* Dual chamfered clevis ears flanking J2 axis */
                { t: 'chamfer', sx: 0.20 * bulk, sy: 0.24 * bulk, sz: 0.08 * bulk, px: a1, py: d1, pz: -0.14 * bulk },
                { t: 'chamfer', sx: 0.20 * bulk, sy: 0.24 * bulk, sz: 0.08 * bulk, px: a1, py: d1, pz:  0.14 * bulk }
            );
            /* Cast panel break, slew-ring bolts, and chipped ochre edges */
            j1Dark.push(
                { t: 'cyl', sx: baseW * 0.64, sy: 0.022, sz: baseW * 0.64, py: d1 * 0.58 },
                { t: 'chamfer', sx: Math.max(0.16, a1 + 0.14 * bulk), sy: 0.028, sz: 0.26 * bulk, px: a1 * 0.38, py: d1 - 0.08 * bulk },
                { sx: 0.014 * bulk, sy: 0.032 * bulk, sz: 0.012 * bulk, px: baseW * 0.30, py: d1 * 0.72, pz: 0.04 * bulk },
                { sx: 0.012 * bulk, sy: 0.026 * bulk, sz: 0.012 * bulk, px: -baseW * 0.22, py: d1 * 0.80, pz: -0.06 * bulk }
            );
            /* Fanuc αi-series J1 vertical servo motor body + square encoder cap + orange power/pulsecoder connectors */
            j1Dark.push(
                { t: 'chamfer', sx: 0.16 * bulk, sy: 0.24 * bulk, sz: 0.16 * bulk, px: -0.18 * bulk, py: d1 * 0.74 },
                { sx: 0.15 * bulk, sy: 0.065 * bulk, sz: 0.15 * bulk, px: -0.18 * bulk, py: d1 * 0.74 + 0.15 * bulk }
            );
            /* Mid/hero J1 slew-ring hex bolts + motor mounting flange + Harting connectors */
            addBoltRingSpecs(j1BoltMid, baseW * 0.33, d1 * 0.51, 8, Math.max(0.014, 0.022 * bulk));
            j1AlumHero.push(
                { t: 'chamfer', sx: 0.19 * bulk, sy: 0.032, sz: 0.19 * bulk, px: -0.18 * bulk, py: d1 * 0.74 - 0.10 * bulk }
            );
            addMerged(j1Pivot, [
                { sx: 0.048 * bulk, sy: 0.055 * bulk, sz: 0.042 * bulk, px: -0.27 * bulk, py: d1 * 0.78, pz: -0.04 * bulk },
                { sx: 0.042 * bulk, sy: 0.048 * bulk, sz: 0.036 * bulk, px: -0.27 * bulk, py: d1 * 0.78, pz:  0.04 * bulk },
            ], MAT.motorPlug, false, true);
            if (isM410) {
                /* M-410iC Signature Rear J3 Base Drive Motor + Cast Rear Counter-Bracket */
                j1Paint.push({ t: 'chamfer', sx: 0.30, sy: 0.34, sz: 0.36, px: -0.22, py: d1 + 0.04 });
                j1Dark.push({ t: 'cyl', sx: 0.24, sy: 0.44, sz: 0.24, px: -0.26, py: d1 + 0.06, rx: Math.PI / 2 });
            }
            if (isP250) {
                /* P-250iB Sealed Cylindrical Explosion-Proof J1/J2 Shroud Dome */
                j1Paint.push({ t: 'dome', sx: 0.34, sy: 0.30, sz: 0.34, px: -0.08, py: d1 + 0.04 });
            }
        }
        addMerged(j1Pivot, j1Paint, paintMat, true, false);
        addMerged(j1Pivot, j1Dark, darkMat, false, false);
        addMerged(j1Pivot, j1AlumHero, MAT.alumMach, false, true);
        addMid(j1Pivot, j1BoltMid, MAT.alumMach);
        if (j1LedHero.length) addMerged(j1Pivot, j1LedHero, MAT.cobotLed, false, true);

        /* ---- 3. R-2000iC/210F Articulating J2 Nitrogen Gas-Spring Balancer Cylinder! ---- */
        let balancer = null;
        if (isR2000) {
            const bBaseX = a1 - 0.38, bBaseY = d1 - 0.05, bZ = 0.245;
            const cylPivot = new THREE.Group();
            cylPivot.position.set(bBaseX, bBaseY, bZ);
            j1Pivot.add(cylPivot);
            /* Heavy ochre nitrogen cylinder barrel + gunmetal wiper seal + rear clevis mount */
            addMerged(cylPivot, [
                { t: 'cyl', sx: 0.155, sy: 0.44, sz: 0.155, px: 0.21, rz: -Math.PI / 2 },
                { t: 'chamfer', sx: 0.09, sy: 0.15, sz: 0.15, px: 0.0 },
            ], paintMat, true, false);
            addMerged(cylPivot, [
                { t: 'cyl', sx: 0.168, sy: 0.055, sz: 0.168, px: 0.43, rz: -Math.PI / 2 },
                { t: 'cylLow', sx: 0.06, sy: 0.18, sz: 0.06, px: 0, rx: Math.PI / 2 },
            ], MAT.slateDark, false, false);
            /* Sliding chrome piston rod pointing back from J2 lug into the cylinder barrel */
            const rodPivot = new THREE.Group();
            rodPivot.position.set(bBaseX, bBaseY, bZ);
            j1Pivot.add(rodPivot);
            const rodMesh = new THREE.Mesh(GEO.cyl, MAT.chrome);
            rodMesh.scale.set(0.056, 0.36, 0.056);
            rodMesh.rotation.z = -Math.PI / 2;
            rodMesh.position.x = 0.44;
            rodMesh.castShadow = true;
            tagPick(rodMesh);
            rodPivot.add(rodMesh);
            midParts.push(cylPivot, rodPivot);
            balancer = { cylPivot, rodPivot, rodMesh, bBaseX, bBaseY, bZ, lugX: 0.05, lugY: 0.40, a1, d1 };
        }

        /* ---- 4. J2 Shoulder Pivot (Published A2 Lower Arm Casting + Motor Body + Dresspack) ---- */
        const j2Pivot = new THREE.Group();
        j2Pivot.position.set(a1, d1, 0);
        j1Pivot.add(j2Pivot);

        const j2Paint = [], j2Dark = [], j2AlumHero = [], j2BellowsHero = [], j2LedHero = [], j2BoltMid = [];
        if (isCRX) {
            /* Smooth cylindrical cobot J2 tube with rounded shoulder & elbow domes + clean concentric sage LED collars */
            j2Paint.push(
                { t: 'dome', sx: 0.160, sy: 0.160, sz: 0.165, pz: 0.045 },
                { t: 'cyl', sx: 0.122, sy: a2, sz: 0.122, py: a2 * 0.5, pz: 0.088 },
                { t: 'dome', sx: 0.146, sy: 0.146, sz: 0.155, py: a2, pz: 0.088 }
            );
            j2Dark.push(
                { t: 'cyl', sx: 0.156, sy: 0.032, sz: 0.156, pz: 0.025, rx: Math.PI / 2 },
                { t: 'cyl', sx: 0.140, sy: 0.030, sz: 0.140, py: a2, pz: 0.055, rx: Math.PI / 2 }
            );
            j2LedHero.push(
                { t: 'cyl', sx: 0.132, sy: 0.016, sz: 0.132, py: 0.085, pz: 0.088 },
                { t: 'cyl', sx: 0.132, sy: 0.016, sz: 0.132, py: a2 - 0.085, pz: 0.088 }
            );
        } else if (isM410) {
            /* M-410iC/185 Twin-Flange Box-Girder Lower Arm + Heavy Shoulder Reducer */
            j2Paint.push(
                { t: 'chamfer', sx: 0.22, sy: a2 * 0.96, sz: 0.19, py: a2 * 0.48 },
                { t: 'chamfer', sx: 0.14, sy: a2 * 0.88, sz: 0.06, py: a2 * 0.48, pz: -0.12 },
                { t: 'chamfer', sx: 0.14, sy: a2 * 0.88, sz: 0.06, py: a2 * 0.48, pz:  0.12 }
            );
            j2Dark.push(
                { sx: 0.224, sy: 0.012, sz: 0.194, py: a2 * 0.30 },
                { sx: 0.224, sy: 0.012, sz: 0.194, py: a2 * 0.68 },
                { sx: 0.012, sy: a2 * 0.70, sz: 0.196, px: 0.112, py: a2 * 0.48 },
                { sx: 0.016, sy: 0.040, sz: 0.014, px: 0.10, py: a2 * 0.18, pz: 0.10 },
                { sx: 0.014, sy: 0.034, sz: 0.014, px: -0.10, py: a2 * 0.78, pz: -0.09 }
            );
            addFaceBoltRingSpecs(j2BoltMid, 0.10, 0, 0, 0.24, 6, 0.016);
            j2Dark.push(
                { t: 'cyl', sx: 0.29, sy: 0.46, sz: 0.29, rx: Math.PI / 2 },
                /* J2 side-mounted high-torque servo motor + cooling cover */
                { t: 'cyl', sx: 0.19, sy: 0.30, sz: 0.19, pz: -0.34, rx: Math.PI / 2 },
                { t: 'dome', sx: 0.19, sy: 0.09, sz: 0.19, pz: -0.49, rx: Math.PI / 2 }
            );
            j2AlumHero.push(
                { t: 'cyl', sx: 0.25, sy: 0.04, sz: 0.25, pz: 0.24, rx: Math.PI / 2 },
                { t: 'chamfer', sx: 0.26, sy: 0.06, sz: 0.24, py: a2 * 0.55 }
            );
        } else {
            /* R-2000iC / M-710iC / P-250iB / LR Mate Cast Sculpted Lower Arm */
            const armW = isP250 ? 0.14 : (isLRM ? 0.095 : 0.19 * bulk);
            const armD = isP250 ? 0.13 : (isLRM ? 0.088 : 0.17 * bulk);
            j2Paint.push(
                { t: 'chamfer', sx: armW, sy: a2 * 0.96, sz: armD, py: a2 * 0.48 },
                /* Sculpted cast shoulder boss & elbow boss flares */
                { t: 'cyl', sx: armW * 1.38, sy: armD * 1.45, sz: armW * 1.38, rx: Math.PI / 2 },
                { t: 'cyl', sx: armW * 1.18, sy: armD * 1.30, sz: armW * 1.18, py: a2, rx: Math.PI / 2 }
            );
            /* Panel breaks, side bolt circles, and edge wear on the ochre lower-arm casting */
            j2Dark.push(
                { sx: armW * 1.04, sy: 0.022, sz: armD * 1.08, py: a2 * 0.28 },
                { sx: armW * 1.04, sy: 0.022, sz: armD * 1.08, py: a2 * 0.70 },
                { sx: 0.018, sy: a2 * 0.68, sz: armD * 1.08, px: armW * 0.50, py: a2 * 0.48 },
                { sx: 0.014 * bulk, sy: 0.036 * bulk, sz: 0.012 * bulk, px: armW * 0.50, py: a2 * 0.16, pz: armD * 0.50 },
                { sx: 0.012 * bulk, sy: 0.030 * bulk, sz: 0.012 * bulk, px: -armW * 0.50, py: a2 * 0.82, pz: -armD * 0.48 }
            );
            addFaceBoltRingSpecs(j2BoltMid, armW * 0.48, 0, 0, armD * 0.78, 6, Math.max(0.010, 0.014 * bulk));
            addFaceBoltRingSpecs(j2BoltMid, armW * 0.42, 0, a2, armD * 0.70, 6, Math.max(0.009, 0.013 * bulk));
            /* Recessed cast webbing rib + Fanuc αi-series J2 servo motor housing + square encoder cap + RV gearbox flange */
            j2Dark.push(
                { sx: armW * 0.54, sy: a2 * 0.66, sz: armD * 1.08, py: a2 * 0.48 },
                { t: 'chamfer', sx: armW * 0.96, sy: 0.24 * bulk, sz: armW * 0.96, pz: -(armD * 0.78 + 0.11 * bulk), rx: Math.PI / 2 },
                { sx: armW * 0.88, sy: 0.07 * bulk, sz: armW * 0.88, pz: -(armD * 0.78 + 0.25 * bulk), rx: Math.PI / 2 }
            );
            /* Hero machined RV reducer flange + J2 motor Harting connectors + saddle clamps */
            j2AlumHero.push(
                { t: 'cyl', sx: armW * 1.24, sy: 0.036, sz: armW * 1.24, pz: armD * 0.75, rx: Math.PI / 2 },
                { t: 'cyl', sx: armW * 1.16, sy: 0.032, sz: armW * 1.16, pz: -(armD * 0.76), rx: Math.PI / 2 },
                { t: 'chamfer', sx: armW * 1.24, sy: 0.055 * bulk, sz: armD * 1.32, py: a2 * 0.38 },
                { t: 'chamfer', sx: armW * 1.24, sy: 0.055 * bulk, sz: armD * 1.32, py: a2 * 0.72 }
            );
            addMerged(j2Pivot, [
                { sx: 0.044 * bulk, sy: 0.055 * bulk, sz: 0.044 * bulk, py: armW * 0.56, pz: -(armD * 0.78 + 0.16 * bulk) },
                { sx: 0.036 * bulk, sy: 0.045 * bulk, sz: 0.036 * bulk, px: -armW * 0.36, py: armW * 0.42, pz: -(armD * 0.78 + 0.18 * bulk) },
            ], MAT.motorPlug, false, true);
            if (isR2000) {
                /* J2 Balancer Upper Lug Bracket on +Z side */
                j2Dark.push({ t: 'chamfer', sx: 0.14, sy: 0.14, sz: 0.14, px: 0.05, py: 0.38, pz: 0.17 });
                j2AlumHero.push({ t: 'cylLow', sx: 0.055, sy: 0.16, sz: 0.055, px: 0.05, py: 0.38, pz: 0.235, rx: Math.PI / 2 });
            }
            if (isP250) {
                /* P-250iB Explosion-Proof Sealed Ribbed Rubber Bellows Collar at J2 Shoulder */
                [-0.08, 0.08].forEach(bz => {
                    j2BellowsHero.push({ t: 'torus', sx: 0.22, sy: 0.22, sz: 0.22, pz: bz });
                });
            }
        }
        if (!isCRX) {
            /* armW/armD are local to the cast-arm branch; size the gap from the family */
            const gapW = isM410 ? 0.30 : (isP250 ? 0.16 : (isLRM ? 0.11 : 0.22 * bulk));
            const gapD = isM410 ? 0.26 : (isP250 ? 0.15 : (isLRM ? 0.10 : 0.19 * bulk));
            j2Dark.push(
                { t: 'cyl', sx: gapW, sy: 0.034, sz: gapW, pz: gapD * 0.70, rx: Math.PI / 2 },
                { t: 'cyl', sx: gapW * 0.95, sy: 0.030, sz: gapW * 0.95, py: a2, pz: 0, rx: Math.PI / 2 }
            );
        }
        addMerged(j2Pivot, j2Paint, paintMat, true, false);
        addMerged(j2Pivot, j2Dark, darkMat, false, false);
        if (!isCRX) {
            /* J2 turns about Z, so the wear ring lies in XY and sits on the outer shoulder face. */
            const wearR = isLRM ? 0.22 : (isP250 ? 0.26 : 0.40 * bulk);
            const faceZ = isLRM ? 0.08 : (isP250 ? 0.11 : 0.145 * bulk);
            addMid(j2Pivot, [
                { t: 'torus', sx: wearR, sy: wearR, sz: 0.72, pz: faceZ },
                { t: 'torus', sx: wearR * 0.92, sy: wearR * 0.92, sz: 0.58, py: a2, pz: faceZ * 0.72 },
            ], MAT.wearRing);
        }
        addMerged(j2Pivot, j2AlumHero, MAT.alumMach, false, true);
        addMid(j2Pivot, j2BoltMid, MAT.alumMach);
        if (!isCRX && !isM410) {
            const greaseW = isP250 ? 0.16 : (isLRM ? 0.11 : 0.22 * bulk);
            addMerged(j2Pivot, [
                { t: 'cyl', sx: greaseW, sy: 0.016, sz: greaseW, pz: greaseW * 0.62, rx: Math.PI / 2 },
                { t: 'cyl', sx: greaseW * 0.86, sy: 0.014, sz: greaseW * 0.86, py: a2, rx: Math.PI / 2 },
                { sx: greaseW * 0.42, sy: 0.012, sz: 0.018, py: a2 * 0.18, pz: greaseW * 0.55 },
            ], MAT.grease, false, true);
        }
        const j2BelM = addMerged(j2Pivot, j2BellowsHero, MAT.bellows, false, true);
        if (j2BelM) bellowsParts.push({ mesh: j2BelM, axis: 2 });
        if (j2LedHero.length) addMerged(j2Pivot, j2LedHero, MAT.cobotLed, false, true);

        /* Vector Safety Warning + Axis-Direction Decals (+J2 / -J2) on Lower Arm (Hero LOD) */
        if (!isCRX) {
            const dw = isLRM ? 0.075 : 0.13 * bulk;
            const dOff = (isP250 ? 0.070 : (isLRM ? 0.050 : 0.095 * bulk)) + 0.004;
            addDecals(j2Pivot, [
                { q: 'warn',  px: 0, py: a2 * 0.56, pz:  dOff, w: dw, h: dw },
                { q: 'warn',  px: 0, py: a2 * 0.56, pz: -dOff, ry: Math.PI, w: dw, h: dw },
                { q: 'axis2', px: 0, py: a2 * 0.22, pz:  dOff, w: dw * 1.25, h: dw * 0.52 },
            ]);
        }

        /* Live Multi-Segment Catenary Corrugated Cable Dresspack along J2 Arm with Real Sag, Bow & Twist! */
        let dressFlex = null;
        if (!isCRX) {
            dressFlex = new THREE.Group();
            const dR = isLRM ? 0.052 : (isP250 ? 0.062 : 0.118 * bulk);
            const dX = isLRM ? -0.072 : -0.142 * bulk;
            const dZ = isLRM ? 0.046 : 0.104 * bulk;
            const catSpecs = [];
            const clampSpecs = [];
            const segs = 8;
            for (let s = 0; s < segs; s++) {
                const t0 = s / segs, t1 = (s + 1) / segs, tm = (t0 + t1) * 0.5;
                /* Deeper catenary sag at mid-span, with twist so the bundle is not a stiff rod */
                const sag0 = Math.sin(t0 * Math.PI) * 0.145 * bulk;
                const sag1 = Math.sin(t1 * Math.PI) * 0.145 * bulk;
                const y0 = t0 * a2 * 0.96 + 0.02, y1 = t1 * a2 * 0.96 + 0.02;
                const x0 = dX - sag0, x1 = dX - sag1;
                const dy = y1 - y0, dx = x1 - x0;
                const len = Math.hypot(dx, dy) + 0.014;
                const rz = -Math.atan2(dx, dy);
                const twistZ = dZ + Math.sin(tm * Math.PI * 2.0) * 0.034 * bulk;
                const rx = Math.sin(tm * Math.PI) * 0.18;
                catSpecs.push({ t: 'cylLow', sx: dR, sy: len, sz: dR * 0.92, px: (x0 + x1) * 0.5, py: (y0 + y1) * 0.5, pz: twistZ, rz, rx });
                if (s === 1 || s === 4 || s === 6) {
                    clampSpecs.push({ t: 'chamfer', sx: dR * 2.05, sy: 0.038 * bulk, sz: dR * 2.05, px: x0, py: y0, pz: twistZ });
                    /* Soft contact shadow under each saddle clamp */
                    catSpecs.push({ t: 'cylLow', sx: dR * 2.3, sy: 0.010, sz: dR * 2.3, px: x0 - 0.006, py: y0 - 0.022 * bulk, pz: twistZ });
                }
            }
            addMerged(dressFlex, catSpecs, MAT.bellows, false, false);
            addMerged(dressFlex, clampSpecs, MAT.alumMach, false, false);
            j2Pivot.add(dressFlex);
        }

        /* ---- 5. M-410iC/185 True 4-Axis Parallel-Link Mechanism (Merged Dual Stabilizer Truss + Bellcrank Rocker!) ---- */
        let parallel = null;
        if (isM410) {
            const pRear = new THREE.Group();
            pRear.position.set(-0.24, d1 + 0.06, 0);
            j1Pivot.add(pRear);
            addMerged(pRear, [
                { t: 'cylLow', sx: 0.062, sy: a2, sz: 0.062, py: a2 * 0.5, pz: -0.18 },
                { t: 'cylLow', sx: 0.062, sy: a2, sz: 0.062, py: a2 * 0.5, pz:  0.18 },
                { t: 'cylLow', sx: 0.048, sy: 0.38, sz: 0.048, py: a2 * 0.52, rx: Math.PI / 2 },
            ], MAT.steelDark, false, false);
            /* Triangular cast elbow bellcrank rocker mounted at J2 top */
            const rocker = new THREE.Group();
            rocker.position.set(0, a2, 0);
            j2Pivot.add(rocker);
            addMerged(rocker, [
                { t: 'chamfer', sx: 0.36, sy: 0.16, sz: 0.42, px: -0.14, py: 0.05 },
            ], MAT.slateDark, false, false);
            addMerged(rocker, [
                { t: 'cylLow', sx: 0.07, sy: 0.48, sz: 0.07, px: -0.26, py: 0.06, rx: Math.PI / 2 },
            ], MAT.alumMach, false, true);
            midParts.push(pRear, rocker);
            parallel = { pRear, rocker, a1, d1, a2 };
        }

        /* ---- 6. J3 Elbow Pivot (Published A3 Offset + Cast Housing + Rear Counterweight + Servo Pack) ---- */
        const j3Pivot = new THREE.Group();
        j3Pivot.position.set(0, a2, isCRX ? 0.085 : 0);
        j2Pivot.add(j3Pivot);

        const j3Paint = [], j3Dark = [], j3AlumHero = [], j3BellowsHero = [], j3LedHero = [], j3BoltMid = [], j3DressMid = [];
        if (isCRX) {
            /* Smooth curved CRX forearm tube + rounded J4 inline wrist barrel + crisp cylindrical sage LED ring */
            j3Paint.push(
                { t: 'cyl', sx: 0.105, sy: d4 * 0.72, sz: 0.105, py: d4 * 0.36, pz: -0.055 },
                { t: 'dome', sx: 0.122, sy: 0.122, sz: 0.122, py: 0, pz: -0.055 }
            );
            j3Dark.push({ t: 'cyl', sx: 0.114, sy: 0.028, sz: 0.114, py: d4 * 0.66, pz: -0.055 });
            j3LedHero.push({ t: 'cyl', sx: 0.118, sy: 0.015, sz: 0.118, py: d4 * 0.695, pz: -0.055 });
        } else if (isM410) {
            /* M-410iC Horizontal Parallel-Link Upper Boom + Parallel Upper Tie-Rod */
            j3Paint.push(
                { t: 'chamfer', sx: 0.20, sy: 0.28, sz: 0.28, py: 0.04 },
                { t: 'chamfer', sx: 0.15, sy: d4 * 0.96, sz: 0.14, py: d4 * 0.48 }
            );
            j3Dark.push(
                { sx: 0.154, sy: 0.012, sz: 0.144, py: d4 * 0.28 },
                { sx: 0.154, sy: 0.012, sz: 0.144, py: d4 * 0.70 },
                { sx: 0.014, sy: 0.034, sz: 0.012, px: 0.07, py: d4 * 0.16, pz: 0.07 }
            );
            /* Upper parallel leveling tie-rod running parallel above the boom to keep J4 wrist vertical! */
            j3Dark.push(
                { t: 'cyl', sx: 0.25, sy: 0.40, sz: 0.25, rx: Math.PI / 2 },
                { t: 'cylLow', sx: 0.052, sy: d4 * 0.94, sz: 0.052, px: -0.17, py: d4 * 0.48 },
                { t: 'chamfer', sx: 0.20, sy: 0.08, sz: 0.18, px: -0.08, py: d4 * 0.04 },
                { t: 'chamfer', sx: 0.20, sy: 0.08, sz: 0.18, px: -0.08, py: d4 * 0.94 }
            );
            j3AlumHero.push(
                { t: 'cylLow', sx: 0.06, sy: 0.22, sz: 0.06, px: -0.17, py: 0.04, rx: Math.PI / 2 },
                { t: 'cylLow', sx: 0.06, sy: 0.22, sz: 0.06, px: -0.17, py: d4 * 0.94, rx: Math.PI / 2 }
            );
        } else {
            const j3OffX = -a3; // Fanuc OEM A3 radial forearm step above J3 axis!
            const fRad = isP250 ? 0.115 : (isLRM ? 0.075 : 0.16 * bulk);
            j3Paint.push(
                /* Cast chamfered J3 elbow shoulder housing bridging J3 pivot to A3 forearm axis */
                { t: 'chamfer', sx: Math.max(0.14 * bulk, a3 + 0.16 * bulk), sy: 0.24 * bulk, sz: 0.22 * bulk, px: j3OffX * 0.5, py: 0.02 },
                /* Tapered cast forearm tube extending from J3 toward J4 roll collar */
                { t: 'taper', sx: fRad * 1.15, sy: d4 * 0.54, sz: fRad * 1.15, px: j3OffX, py: d4 * 0.27 }
            );
            j3Dark.push(
                { t: 'chamfer', sx: Math.max(0.12 * bulk, a3 + 0.12 * bulk), sy: 0.014, sz: 0.20 * bulk, px: j3OffX * 0.5, py: 0.02 },
                { t: 'cyl', sx: fRad * 1.20, sy: 0.022, sz: fRad * 1.20, px: j3OffX, py: d4 * 0.18 },
                { t: 'cyl', sx: fRad * 1.14, sy: 0.022, sz: fRad * 1.14, px: j3OffX, py: d4 * 0.40 },
                { sx: 0.012 * bulk, sy: 0.028 * bulk, sz: 0.012 * bulk, px: j3OffX + fRad * 0.52, py: d4 * 0.32, pz: fRad * 0.42 }
            );
            addFaceBoltRingSpecs(j3BoltMid, fRad * 0.62, j3OffX * 0.2, 0.02, 0.12 * bulk, 6, Math.max(0.009, 0.013 * bulk));
            j3Dark.push(
                { t: 'cyl', sx: 0.20 * bulk, sy: 0.34 * bulk, sz: 0.20 * bulk, rx: Math.PI / 2 },
                /* Fanuc αi-series Side J3 servo motor housing + square rear encoder cap */
                { t: 'chamfer', sx: 0.145 * bulk, sy: 0.19 * bulk, sz: 0.145 * bulk, pz: 0.21 * bulk, rx: Math.PI / 2 },
                { sx: 0.13 * bulk, sy: 0.055 * bulk, sz: 0.13 * bulk, pz: 0.32 * bulk, rx: Math.PI / 2 }
            );
            addMerged(j3Pivot, [
                { sx: 0.036 * bulk, sy: 0.044 * bulk, sz: 0.036 * bulk, py: 0.08 * bulk, pz: 0.24 * bulk },
            ], MAT.motorPlug, false, true);
            if (isR2000) {
                /* R-2000iC SIGNATURE: Heavy Cast J3 Rear Counterweight + Triple Rear-Mounted J3/J4/J5 Servo Motor Pack! */
                j3Paint.push(
                    { t: 'chamfer', sx: 0.26, sy: 0.24, sz: 0.28, px: j3OffX - 0.02, py: -0.22 },
                    { t: 'chamfer', sx: 0.22, sy: 0.14, sz: 0.30, px: j3OffX - 0.05, py: -0.36 }
                );
                j3Dark.push(
                    { t: 'cyl', sx: 0.115, sy: 0.24, sz: 0.115, px: j3OffX + 0.04, py: -0.34, pz: -0.09 },
                    { t: 'cyl', sx: 0.115, sy: 0.24, sz: 0.115, px: j3OffX + 0.04, py: -0.34, pz:  0.09 },
                    { t: 'cyl', sx: 0.125, sy: 0.26, sz: 0.125, px: j3OffX - 0.09, py: -0.35 }
                );
                /* Sagging, twisted forearm dresspack with saddle clamps and clamp shadows */
                {
                    const fSegs = 5;
                    for (let s = 0; s < fSegs; s++) {
                        const t0 = s / fSegs, t1 = (s + 1) / fSegs, tm = (t0 + t1) * 0.5;
                        const sag0 = Math.sin(t0 * Math.PI) * 0.048;
                        const sag1 = Math.sin(t1 * Math.PI) * 0.048;
                        const y0 = d4 * (0.08 + t0 * 0.44), y1 = d4 * (0.08 + t1 * 0.44);
                        const x0 = j3OffX - 0.095 - sag0, x1 = j3OffX - 0.095 - sag1;
                        const len = Math.hypot(x1 - x0, y1 - y0) + 0.012;
                        const twistZ = 0.045 + Math.sin(tm * Math.PI * 2) * 0.022;
                        j3DressMid.push({
                            t: 'cylLow', sx: 0.112, sy: len, sz: 0.104,
                            px: (x0 + x1) * 0.5, py: (y0 + y1) * 0.5, pz: twistZ,
                            rz: -Math.atan2(x1 - x0, y1 - y0),
                        });
                        if (s === 1 || s === 3) {
                            j3DressMid.push(
                                { t: 'chamfer', sx: 0.12, sy: 0.042, sz: 0.15, px: x0, py: y0, pz: twistZ },
                                { t: 'cylLow', sx: 0.13, sy: 0.010, sz: 0.13, px: x0 - 0.006, py: y0 - 0.024, pz: twistZ }
                            );
                        }
                    }
                }
                j3AlumHero.push(
                    { t: 'chamfer', sx: 0.11, sy: 0.045, sz: 0.15, px: j3OffX - 0.055, py: d4 * 0.15, pz: 0.03 },
                    { t: 'chamfer', sx: 0.11, sy: 0.045, sz: 0.15, px: j3OffX - 0.055, py: d4 * 0.40, pz: 0.03 }
                );
                if (prog === 'WELD') {
                    /* Rear-mounted weld wire-feed spool pack */
                    j3Dark.push({ t: 'cyl', sx: 0.24, sy: 0.11, sz: 0.24, px: j3OffX - 0.14, py: -0.20, rx: Math.PI / 2 });
                    j3Paint.push({ t: 'cyl', sx: 0.13, sy: 0.13, sz: 0.13, px: j3OffX - 0.14, py: -0.20, rx: Math.PI / 2 });
                }
            } else if (isM710) {
                /* M-710iC SIGNATURE: Twin Inline Rear J4/J5 Servo Pack + Tightly Clamped Forearm Corrugated Dresspack */
                j3Dark.push(
                    { t: 'cyl', sx: 0.10, sy: 0.22, sz: 0.10, px: j3OffX, py: -0.22, pz: -0.065 },
                    { t: 'cyl', sx: 0.10, sy: 0.22, sz: 0.10, px: j3OffX, py: -0.22, pz:  0.065 }
                );
                {
                    const fSegs = 5;
                    for (let s = 0; s < fSegs; s++) {
                        const t0 = s / fSegs, t1 = (s + 1) / fSegs, tm = (t0 + t1) * 0.5;
                        const sag0 = Math.sin(t0 * Math.PI) * 0.036;
                        const sag1 = Math.sin(t1 * Math.PI) * 0.036;
                        const y0 = d4 * (0.08 + t0 * 0.42), y1 = d4 * (0.08 + t1 * 0.42);
                        const x0 = j3OffX - 0.065 - sag0, x1 = j3OffX - 0.065 - sag1;
                        const len = Math.hypot(x1 - x0, y1 - y0) + 0.010;
                        const twistZ = 0.035 + Math.sin(tm * Math.PI * 2) * 0.018;
                        j3DressMid.push({
                            t: 'cylLow', sx: 0.086, sy: len, sz: 0.078,
                            px: (x0 + x1) * 0.5, py: (y0 + y1) * 0.5, pz: twistZ,
                            rz: -Math.atan2(x1 - x0, y1 - y0),
                        });
                        if (s === 1 || s === 3) {
                            j3DressMid.push(
                                { t: 'chamfer', sx: 0.09, sy: 0.034, sz: 0.11, px: x0, py: y0, pz: twistZ },
                                { t: 'cylLow', sx: 0.10, sy: 0.008, sz: 0.10, px: x0 - 0.005, py: y0 - 0.018, pz: twistZ }
                            );
                        }
                    }
                }
                j3AlumHero.push(
                    { t: 'chamfer', sx: 0.085, sy: 0.035, sz: 0.11, px: j3OffX - 0.035, py: d4 * 0.16, pz: 0.02 },
                    { t: 'chamfer', sx: 0.085, sy: 0.035, sz: 0.11, px: j3OffX - 0.035, py: d4 * 0.36, pz: 0.02 }
                );
            } else if (isP250) {
                /* P-250iB SIGNATURE: Sealed Explosion-Proof Cylindrical Elbow Shroud + Rubber Bellows (Internal Hose Routing!) */
                j3Paint.push({ t: 'dome', sx: 0.26, sy: 0.28, sz: 0.24, px: j3OffX, py: -0.14 });
                j3BellowsHero.push(
                    { t: 'torus', sx: 0.20, sy: 0.20, sz: 0.20, px: j3OffX, py: d4 * 0.50, rx: Math.PI / 2 },
                    { t: 'torus', sx: 0.19, sy: 0.19, sz: 0.19, px: j3OffX, py: d4 * 0.53, rx: Math.PI / 2 }
                );
            } else if (isLRM) {
                /* LR Mate 200iD: Sleek Rounded Compact Die-Cast Elbow Cap + Side Port Plate */
                j3Paint.push({ t: 'dome', sx: 0.115, sy: 0.13, sz: 0.115, px: j3OffX, py: -0.06 });
                j3AlumHero.push({ t: 'chamfer', sx: 0.06, sy: 0.08, sz: 0.03, px: j3OffX, py: d4 * 0.22, pz: 0.048 });
            }
            /* Vector +J3/-J3 Axis Direction Decal on J3 Housing (Hero LOD) */
            addDecals(j3Pivot, [
                { q: 'axis3', px: j3OffX * 0.5, py: 0.02, pz: 0.115 * bulk + 0.004, w: 0.14 * Math.max(0.6, bulk), h: 0.06 * Math.max(0.6, bulk) },
            ]);
        }
        addMerged(j3Pivot, j3Paint, paintMat, true, false);
        addMerged(j3Pivot, j3Dark, darkMat, false, false);
        if (!isCRX) {
            /* J3 turns about Z. The ring wraps the elbow and stands off the casting face. */
            const wearR = isLRM ? 0.20 : (isP250 ? 0.24 : 0.36 * bulk);
            const faceZ = isLRM ? 0.07 : (isP250 ? 0.10 : 0.19 * bulk);
            addMid(j3Pivot, [
                { t: 'torus', sx: wearR, sy: wearR, sz: 0.68, pz: faceZ },
            ], MAT.wearRing);
        }
        addMerged(j3Pivot, j3AlumHero, MAT.alumMach, false, true);
        addMid(j3Pivot, j3BoltMid, MAT.alumMach);
        addMid(j3Pivot, j3DressMid, MAT.bellows);
        const j3BelM = addMerged(j3Pivot, j3BellowsHero, MAT.bellows, false, true);
        if (j3BelM) bellowsParts.push({ mesh: j3BelM, axis: 3 });
        if (j3LedHero.length) addMerged(j3Pivot, j3LedHero, MAT.cobotLed, false, true);

        /* ---- 7. J4 Forearm Roll Pivot ---- */
        const j4Pivot = new THREE.Group();
        j4Pivot.position.set(isM410 || isCRX ? 0 : -a3, isM410 ? d4 * 0.96 : (isCRX ? d4 * 0.72 : d4 * 0.54), isCRX ? -0.055 : 0);
        j3Pivot.add(j4Pivot);

        const j4Paint = [], j4Dark = [], j4BellowsHero = [];
        if (isCRX) {
            /* CRX Sweeping S-Curve Offset J4/J5 Wrist Tube */
            j4Paint.push(
                { t: 'dome', sx: 0.105, sy: 0.105, sz: 0.105 },
                { t: 'cyl', sx: 0.088, sy: d4 * 0.28, sz: 0.088, py: d4 * 0.14 }
            );
        } else if (isM410) {
            /* M-410iC Self-Leveling Wrist Knuckle Housing */
            j4Paint.push({ t: 'chamfer', sx: 0.18, sy: 0.16, sz: 0.18 });
        } else if (isP250) {
            /* P-250iB Slender Aluminum Paint Forearm + Hollow Wrist Lead-In */
            j4Paint.push({ t: 'taper', sx: 0.115, sy: d4 * 0.46, sz: 0.115, py: d4 * 0.23 });
            j4BellowsHero.push({ t: 'torus', sx: 0.14, sy: 0.14, sz: 0.14, py: d4 * 0.44, rx: Math.PI / 2 });
        } else {
            /* Hollow-Bore J4 Forearm Tube with Machined Collar */
            const wRad = isLRM ? 0.062 : 0.132 * bulk;
            j4Paint.push({ t: 'taper', sx: wRad, sy: d4 * 0.46, sz: wRad, py: d4 * 0.23 });
            j4Dark.push({ t: 'cyl', sx: wRad * 1.16, sy: 0.036, sz: wRad * 1.16, py: 0.02 });
            j4Dark.push({ t: 'cyl', sx: wRad * 1.22, sy: 0.018, sz: wRad * 1.22, py: 0.045 });
            j4BellowsHero.push(
                { t: 'torus', sx: wRad * 1.25, sy: wRad * 1.25, sz: wRad * 1.1, py: d4 * 0.44, rx: Math.PI / 2 },
                { t: 'torus', sx: wRad * 1.18, sy: wRad * 1.18, sz: wRad * 1.1, py: d4 * 0.46, rx: Math.PI / 2 }
            );
        }
        addMerged(j4Pivot, j4Paint, paintMat, true, false);
        addMerged(j4Pivot, j4Dark, darkMat, false, false);
        if (!isCRX) {
            /* J4 rolls about Y, so this ring stays horizontal and clears the forearm collar. */
            const wearR = isLRM ? 0.18 : (isP250 ? 0.20 : 0.30 * bulk);
            addMid(j4Pivot, [
                { t: 'torus', sx: wearR, sy: wearR, sz: 0.62, py: 0.03, rx: Math.PI / 2 },
            ], MAT.wearRing);
        }
        const j4BelM = addMerged(j4Pivot, j4BellowsHero, MAT.bellows, false, true);
        if (j4BelM) bellowsParts.push({ mesh: j4BelM, axis: 5 });

        /* ---- 8. J5 Spherical / Hollow / Offset Paint / Parallel-Leveling Wrist Pivot ---- */
        const j5Pivot = new THREE.Group();
        j5Pivot.position.set(0, isM410 ? 0 : (isCRX ? d4 * 0.28 : d4 * 0.46), 0);
        j4Pivot.add(j5Pivot);

        const j5Paint = [], j5Dark = [], j5AlumHero = [], j5LedHero = [];
        if (isCRX) {
            /* Signature CRX Rounded Offset Cobot Wrist + Crisp Cylindrical Green LED Ring */
            j5Paint.push(
                { t: 'dome', sx: 0.100, sy: 0.100, sz: 0.100, pz: 0.035 },
                { t: 'cyl', sx: 0.084, sy: d6 * 0.85, sz: 0.084, py: d6 * 0.42, pz: 0.035 }
            );
            j5Dark.push({ t: 'cyl', sx: 0.092, sy: 0.022, sz: 0.092, py: d6 * 0.74, pz: 0.035 });
            j5LedHero.push({ t: 'cyl', sx: 0.096, sy: 0.014, sz: 0.096, py: d6 * 0.80, pz: 0.035 });
        } else if (isP250) {
            /* P-250iB Signature Bent 3-Roll Hollow Paint Wrist (offset curved hollow barrel!) */
            j5Dark.push(
                { t: 'cyl', sx: 0.105, sy: d6 * 0.55, sz: 0.105, px: 0.028, py: d6 * 0.28, rz: -0.26 },
                { t: 'cyl', sx: 0.090, sy: d6 * 0.52, sz: 0.090, px: 0.032, py: d6 * 0.72, rz:  0.22 }
            );
            j5AlumHero.push(
                { t: 'cyl', sx: 0.112, sy: 0.028, sz: 0.112, px: 0.042, py: d6 * 0.50, rz: -0.05 }
            );
        } else if (isM410) {
            /* M-410iC Vertical Self-Leveling Hollow J4 Shaft */
            j5Dark.push({ t: 'cyl', sx: 0.15, sy: d6 * 0.92, sz: 0.15, py: d6 * 0.46 });
            j5AlumHero.push({ t: 'cyl', sx: 0.18, sy: 0.035, sz: 0.18, py: d6 * 0.20 });
        } else {
            /* Compact Hollow Wrist Yoke (R-2000iC / M-710iC / LR Mate) with Machined Side Caps */
            const wSz = isLRM ? 0.068 : 0.135 * bulk;
            j5Dark.push(
                { t: 'chamfer', sx: wSz, sy: d6 * 0.84, sz: wSz * 1.12, py: d6 * 0.42 },
                { t: 'cyl', sx: wSz * 1.05, sy: wSz * 1.38, sz: wSz * 1.05, rx: Math.PI / 2 }
            );
            j5AlumHero.push(
                { t: 'cyl', sx: wSz * 0.72, sy: wSz * 1.44, sz: wSz * 0.72, rx: Math.PI / 2 }
            );
        }
        if (!isCRX) j5Dark.push({ t: 'cyl', sx: isLRM ? 0.078 : 0.12 * bulk, sy: 0.02, sz: isLRM ? 0.078 : 0.12 * bulk, py: 0.01 });
        addMerged(j5Pivot, j5Paint, paintMat, true, false);
        addMerged(j5Pivot, j5Dark, darkMat, false, false);
        if (!isCRX) {
            /* J5 pitches about Z. The ring lies in XY on the wrist face. */
            const wearR = isLRM ? 0.16 : (isP250 ? 0.18 : 0.28 * bulk);
            const faceZ = isLRM ? 0.06 : (isP250 ? 0.08 : 0.11 * bulk);
            addMid(j5Pivot, [
                { t: 'torus', sx: wearR, sy: wearR, sz: 0.58, pz: faceZ },
            ], MAT.wearRing);
        }
        addMerged(j5Pivot, j5AlumHero, MAT.alumMach, false, true);
        if (j5LedHero.length) addMerged(j5Pivot, j5LedHero, MAT.cobotLed, false, true);

        /* ---- 9. J6 Machined Aluminum ISO 9409 Adapter Flange + ATC Master Plate + EOAT ---- */
        const j6Pivot = new THREE.Group();
        j6Pivot.position.set(0, d6, isCRX ? 0.035 : 0);
        j5Pivot.add(j6Pivot);

        /* Detailed Machined Aluminum ISO 9409 Flange (6-bolt ring + dowel pin in hero LOD; 1 merged ATC/flange base!) */
        const flangeR = isR2000 || isM410 ? 0.088 : (isM710 ? 0.064 : (isP250 ? 0.050 : (isCRX ? 0.044 : 0.036)));
        addMerged(j6Pivot, buildIsoFlangeSpecs(flangeR, 0.036), MAT.alumMach, false, true);
        addMid(j6Pivot, [
            { t: 'torus', sx: flangeR * 2.85, sy: flangeR * 2.85, sz: 0.55, py: 0.012, rx: Math.PI / 2 },
        ], MAT.wearRing);

        const atcMaster = new THREE.Mesh(EOAT_GEOS.atcPlate, MAT.alumMach);
        atcMaster.position.y = 0.024;
        atcMaster.scale.setScalar(isLRM || isCRX ? 0.72 : 1.0);
        atcMaster.castShadow = true;
        tagPick(atcMaster);
        j6Pivot.add(atcMaster);
        midParts.push(atcMaster);

        /* Primary EOAT + Optional Secondary ATC-Swappable EOAT */
        const toolA = buildEoatMesh(opts.toolA || 'jawGripper');
        toolA.group.position.y = 0.034;
        toolA.group.scale.setScalar(isLRM || isCRX ? 1.32 : 1.55);
        if (toolA.heldMesh && toolA.kind !== 'nutrunner' && toolA.kind !== 'forkPack') {
            toolA.heldMesh.geometry = panelGeoFor(prog);
            toolA.heldMesh.scale.set(1.18, 1.18, 1.18);
            toolA.heldMesh.rotation.set(0, 0, 0);
            if (toolA.heldMesh.children[0]) toolA.heldMesh.children[0].geometry = holeGeoFor(prog);
        }
        j6Pivot.add(toolA.group);
        let toolB = null;
        if (opts.toolB) {
            toolB = buildEoatMesh(opts.toolB);
            toolB.group.position.y = 0.034;
            toolB.group.scale.setScalar(isLRM || isCRX ? 1.32 : 1.55);
            if (toolB.heldMesh && toolB.kind !== 'nutrunner' && toolB.kind !== 'forkPack') {
                toolB.heldMesh.geometry = panelGeoFor(prog);
                toolB.heldMesh.scale.set(1.18, 1.18, 1.18);
                toolB.heldMesh.rotation.set(0, 0, 0);
                if (toolB.heldMesh.children[0]) toolB.heldMesh.children[0].geometry = holeGeoFor(prog);
            }
            toolB.group.visible = false;
            j6Pivot.add(toolB.group);
        }

        const tcpLocal = new THREE.Object3D();
        tcpLocal.position.copy(toolA.tcp);
        j6Pivot.add(tcpLocal);

        /* Direct Raycast Hitbox around this specific robot for Tap-to-Inspect Hero Mode */
        const rHit = new THREE.Mesh(GEO.box, MAT.dcsClear);
        const hHeight = riserH + d1 + a2 + d4 * 0.65;
        const hWidth = Math.max(0.75, baseW * 1.8);
        rHit.scale.set(hWidth, Math.max(1.2, hHeight), hWidth);
        rHit.position.set(a1 * 0.5, Math.max(0.6, hHeight * 0.48), 0);
        rHit.visible = false;
        tagPick(rHit);
        root.add(rHit);

        /* Per-model unobstructed hero turntable framing (showcases signature mechanisms clearly!) */
        const heroTheta = isCRX ? -0.56 : (isR2000 ? -0.46 : (isM410 ? 0.56 : (isP250 ? 0.22 : (isLRM ? -0.52 : 0.48))));
        const heroPhi   = opts.inverted ? 1.24 : (isP250 ? 1.12 : (isM410 ? 1.12 : (isLRM ? 1.16 : 1.10)));
        const heroRadius = (isLRM ? 2.45 : (isCRX ? 2.85 : (isM710 ? 3.85 : (isP250 ? 4.90 : (isM410 ? 5.05 : 4.95)))));

        return {
            root, j1Pivot, j2Pivot, j3Pivot, j4Pivot, j5Pivot, j6Pivot,
            paintable, heroParts, midParts, bellowsParts, balancer, parallel, dressFlex, rHit,
            toolA, toolB, activeTool: 'A', tcpLocal, inverted: !!opts.inverted,
            modelKey, fam: specFam, roomN, isCompanion: !!opts.isCompanion,
            heroCenterY: opts.inverted ? -(d1 + a2 * 0.55) : (isCRX ? 0.68 : (riserH + d1 + a2 * 0.44)),
            heroTheta, heroPhi, heroRadius,
        };
    }

    /* Aisle-visible station hardware. Static pieces merge into the line batch. */
    function addCellProcessHardware(sb, prog, cx) {
        const nest = (x, z, w, d) => {
            sb.add('slate', { sx: 0.10, sy: 0.82, sz: 0.10, px: x - w * 0.42, py: 0.41, pz: z - d * 0.38 });
            sb.add('slate', { sx: 0.10, sy: 0.82, sz: 0.10, px: x + w * 0.42, py: 0.41, pz: z - d * 0.38 });
            sb.add('slate', { sx: 0.10, sy: 0.82, sz: 0.10, px: x - w * 0.42, py: 0.41, pz: z + d * 0.38 });
            sb.add('slate', { sx: 0.10, sy: 0.82, sz: 0.10, px: x + w * 0.42, py: 0.41, pz: z + d * 0.38 });
            sb.add('slateDark', { sx: w, sy: 0.07, sz: d, px: x, py: 0.86, pz: z });
            sb.add('slateDark', { sx: w - 0.08, sy: 0.022, sz: d - 0.08, px: x, py: 0.91, pz: z });
        };
        const pin = (x, z, h) => {
            sb.add('alumMach', { t: 'cylLow', sx: 0.034, sy: h, sz: 0.034, px: x, py: 0.92 + h * 0.5, pz: z });
        };
        const stand = (x, z, h) => {
            sb.add('slateDark', { sx: 0.16, sy: 0.06, sz: 0.16, px: x, py: 0.03, pz: z });
            sb.add('slate', { sx: 0.12, sy: h, sz: 0.12, px: x, py: h * 0.5, pz: z });
            sb.add('fixtureMatte', { sx: 0.36, sy: 0.05, sz: 0.28, px: x, py: h + 0.03, pz: z });
        };
        if (prog === 'DOCK') {
            nest(cx + 1.12, 1.34, 1.02, 0.68);
            pin(cx + 0.74, 1.10, 0.22); pin(cx + 1.50, 1.10, 0.22);
            pin(cx + 0.74, 1.56, 0.22); pin(cx + 1.50, 1.56, 0.22);
            sb.add('toteBin', { sx: 0.92, sy: 0.10, sz: 0.58, px: cx + 1.12, py: 0.78, pz: 0.92 });
            [0, 1, 2].forEach((k) => {
                const stacked = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.panelOil);
                stacked.scale.set(0.96, 0.96, 0.96);
                stacked.rotation.set(0, 0, 0);
                stacked.position.set(cx + 1.12, 0.832 + k * 0.055, 0.92);
                stacked.castShadow = true;
                stacked.add(new THREE.Mesh(HOLE_BLANK_GEO, MAT.panelHole));
                worldGroup.add(stacked);
            });
            [-1.28, -1.08].forEach((dx) => {
                sb.add('archSteel', { sx: 0.06, sy: 1.35, sz: 0.06, px: cx + dx, py: 0.68, pz: 1.22 });
            });
            sb.add('fixtureMatte', { sx: 0.42, sy: 0.04, sz: 0.52, px: cx - 1.18, py: 1.30, pz: 1.22 });
            const dockBlank = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.panelOil);
            dockBlank.scale.set(0.82, 0.82, 0.82);
            dockBlank.position.set(cx - 1.18, 1.322, 1.22);
            dockBlank.rotation.set(0, 0, 0);
            dockBlank.castShadow = true;
            const dockHoles = new THREE.Mesh(HOLE_BLANK_GEO, MAT.panelHole);
            dockHoles.scale.copy(dockBlank.scale);
            dockHoles.position.copy(dockBlank.position);
            dockHoles.rotation.copy(dockBlank.rotation);
            worldGroup.add(dockBlank);
            worldGroup.add(dockHoles);
            stand(cx + 1.28, -0.22, 0.92);
            [-0.10, 0.10].forEach((dz) => {
                sb.add('cabinet', { t: 'cylLow', sx: 0.09, sy: 0.06, sz: 0.09, px: cx + 1.28, py: 1.02, pz: -0.22 + dz });
            });
        } else if (prog === 'ASRS') {
            nest(cx + 1.05, 1.30, 0.70, 0.56);
            nest(cx + 1.52, 1.30, 0.48, 0.56);
            sb.add('tslot', { sx: 1.15, sy: 0.05, sz: 0.05, px: cx + 1.26, py: 1.02, pz: 1.58 });
            sb.add('toteBin', { sx: 0.58, sy: 0.22, sz: 0.44, px: cx + 1.05, py: 1.06, pz: 1.30 });
            const asrsDoor = new THREE.Mesh(PANEL_DOOR_GEO, MAT.panelSteel);
            asrsDoor.scale.set(0.78, 0.78, 0.78);
            asrsDoor.rotation.set(0, 0, 0);
            asrsDoor.position.set(cx + 1.05, NEST_SEAT, 1.30);
            asrsDoor.castShadow = true;
            worldGroup.add(asrsDoor);
            pin(cx + 0.78, 1.08, 0.18); pin(cx + 1.32, 1.52, 0.18);
            stand(cx - 1.32, 0.62, 0.86);
            sb.add('toteBin', { sx: 0.34, sy: 0.28, sz: 0.28, px: cx - 1.32, py: 1.08, pz: 0.62 });
        } else if (prog === 'PRESS') {
            nest(cx + 1.46, 1.26, 0.92, 0.62);
            [-0.55, 0.55].forEach((dx) => {
                sb.add('archSteel', { sx: 0.10, sy: 0.78, sz: 0.10, px: cx + dx, py: 1.16, pz: CONV_Z + 0.66 });
                sb.add('fanucRun', { sx: 0.22, sy: 0.07, sz: 0.14, px: cx + dx, py: 1.48, pz: CONV_Z + 0.54 });
            });
            sb.add('slateDark', { sx: 0.36, sy: 0.14, sz: 0.28, px: cx + 1.34, py: 0.84, pz: 1.62 });
            sb.add('steelDark', { sx: 0.28, sy: 0.03, sz: 0.20, px: cx + 1.34, py: 0.93, pz: 1.62 });
            sb.add('steel', { sx: 0.46, sy: 0.12, sz: 0.30, px: cx - 1.16, py: 0.98, pz: 1.20 });
            pin(cx + 0.76, 1.02, 0.20); pin(cx + 1.46, 1.46, 0.20);
            stand(cx - 1.24, -0.18, 1.02);
            sb.add('copper', { t: 'cylLow', sx: 0.08, sy: 0.16, sz: 0.08, px: cx - 1.24, py: 1.16, pz: -0.18 });
        } else if (prog === 'LASER') {
            nest(cx - 0.62, 1.26, 0.96, 0.62);
            sb.add('copper', { sx: 0.82, sy: 0.04, sz: 0.46, px: cx - 0.62, py: 0.78, pz: 1.26 });
            pin(cx - 0.96, 1.04, 0.22); pin(cx - 0.28, 1.04, 0.22);
            pin(cx - 0.96, 1.48, 0.22); pin(cx - 0.28, 1.48, 0.22);
            sb.add('slateDark', { sx: 1.05, sy: 0.08, sz: 0.36, px: cx, py: 0.68, pz: CONV_Z + 0.66 });
            stand(cx + 1.22, 1.16, 0.96);
            [-0.09, 0, 0.09].forEach((dx) => {
                sb.add('copper', { t: 'cylLow', sx: 0.045, sy: 0.16, sz: 0.045, px: cx + 1.22 + dx, py: 1.10, pz: 1.16 });
            });
        } else if (prog === 'WELD') {
            nest(cx + 0.38, 1.28, 1.12, 0.70);
            [[-0.92, 0.16], [0.42, 0.16], [-0.48, 1.28], [1.22, 1.28]].forEach(([dx, z]) => {
                sb.add('archSteel', { sx: 0.10, sy: 1.15, sz: 0.10, px: cx + dx, py: 1.28, pz: z });
                sb.add('alumMach', { t: 'cylLow', sx: 0.04, sy: 0.22, sz: 0.04, px: cx + dx, py: 1.92, pz: z });
                sb.add('copper', { sx: 0.16, sy: 0.05, sz: 0.10, px: cx + dx, py: 1.72, pz: z });
            });
            sb.add('copper', { sx: 1.15, sy: 0.045, sz: 0.10, px: cx, py: 0.84, pz: CONV_Z - 0.46 });
            stand(cx + 1.26, -0.12, 1.08);
            sb.add('steel', { t: 'cyl', sx: 0.22, sy: 0.12, sz: 0.22, px: cx + 1.26, py: 1.20, pz: -0.12 });
            sb.add('copper', { t: 'cylLow', sx: 0.06, sy: 0.10, sz: 0.06, px: cx + 1.26, py: 1.30, pz: -0.12 });
        } else if (prog === 'ASSY') {
            nest(cx + 1.06, 1.24, 0.88, 0.58);
            sb.add('steel', { t: 'cylLow', sx: 0.11, sy: 0.08, sz: 0.11, px: cx + 0.82, py: 0.98, pz: 1.24 });
            sb.add('steel', { t: 'cylLow', sx: 0.11, sy: 0.08, sz: 0.11, px: cx + 1.28, py: 0.98, pz: 1.24 });
            sb.add('toteBin', { sx: 0.56, sy: 0.10, sz: 0.36, px: cx + 1.08, py: 0.94, pz: 1.54 });
            [0, 1, 2, 3, 4, 5].forEach((k) => {
                sb.add('alumMach', { t: 'cylLow', sx: 0.034, sy: 0.05, sz: 0.034, px: cx + 0.90 + (k % 3) * 0.12, py: 1.02, pz: 1.46 + Math.floor(k / 3) * 0.12 });
            });
            stand(cx + 1.28, -0.28, 1.02);
            [-0.08, 0.08].forEach((dx) => {
                sb.add('steelDark', { t: 'cylLow', sx: 0.05, sy: 0.18, sz: 0.05, px: cx + 1.28 + dx, py: 1.16, pz: -0.28 });
            });
        } else if (prog === 'PAINT') {
            sb.add('slate', { sx: 1.35, sy: 0.08, sz: 0.18, px: cx - 0.10, py: 0.68, pz: CONV_Z - 0.66 });
            sb.add('slate', { sx: 1.35, sy: 0.08, sz: 0.18, px: cx - 0.10, py: 0.68, pz: CONV_Z + 0.66 });
            [-0.55, 0.55].forEach((dx) => {
                sb.add('tslot', { sx: 0.06, sy: 0.95, sz: 0.06, px: cx + dx, py: 1.18, pz: CONV_Z + 0.74 });
                sb.add('slate', { sx: 0.22, sy: 0.05, sz: 0.14, px: cx + dx, py: 1.62, pz: CONV_Z - 0.58 });
            });
            stand(cx - 1.20, 1.20, 0.98);
            sb.add('alumMach', { t: 'cylLow', sx: 0.16, sy: 0.10, sz: 0.16, px: cx - 1.20, py: 1.12, pz: 1.20 });
            sb.add('toteBin', { sx: 0.28, sy: 0.40, sz: 0.20, px: cx + 1.22, py: 1.08, pz: 1.16 });
            sb.add('toteBin', { sx: 0.28, sy: 0.40, sz: 0.20, px: cx + 1.22, py: 1.08, pz: 1.44 });
            nest(cx - 1.08, 1.26, 1.02, 0.62);
        } else if (prog === 'METRO' || prog === 'VISION') {
            [[-0.70, 0.18], [0.70, 0.18], [-0.70, 1.22], [0.70, 1.22]].forEach(([dx, z]) => {
                sb.add('granite', { sx: 0.12, sy: 0.28, sz: 0.12, px: cx + dx, py: 0.96, pz: z });
                pin(cx + dx, z, 0.16);
                sb.add('alumMach', { t: 'dome', sx: 0.08, sy: 0.08, sz: 0.08, px: cx + dx, py: 1.16, pz: z });
            });
            stand(cx + 1.22, 1.20, 0.92);
            sb.add('alumMach', { t: 'dome', sx: 0.13, sy: 0.13, sz: 0.13, px: cx + 1.22, py: 1.08, pz: 1.20 });
            sb.add('granite', { sx: 0.48, sy: 0.06, sz: 0.36, px: cx - 1.16, py: 0.92, pz: 1.22 });
        } else if (prog === 'TEST') {
            nest(cx - 1.04, 1.24, 0.86, 0.56);
            [-0.28, 0, 0.28].forEach((dx) => {
                [-0.14, 0.14].forEach((dz) => {
                    sb.add('steel', { t: 'cylLow', sx: 0.024, sy: 0.16, sz: 0.024, px: cx - 1.04 + dx, py: 1.02, pz: 1.24 + dz });
                });
            });
            sb.add('toteBin', { sx: 0.54, sy: 0.16, sz: 0.40, px: cx + 1.18, py: 0.94, pz: 1.28 });
            sb.add('fanucFlt', { sx: 0.48, sy: 0.03, sz: 0.05, px: cx + 1.18, py: 1.04, pz: 1.28 });
            stand(cx + 1.22, -0.20, 0.98);
            sb.add('slateDark', { sx: 0.22, sy: 0.14, sz: 0.10, px: cx + 1.22, py: 1.12, pz: -0.20 });
        } else {
            nest(cx + 1.08, 1.28, 1.08, 0.74);
            [-0.36, 0.36].forEach((dx) => {
                sb.add('steelDark', { sx: 0.08, sy: 0.07, sz: 0.78, px: cx + 1.08 + dx, py: 0.98, pz: 1.28 });
            });
            sb.add('toteBin', { sx: 0.66, sy: 0.12, sz: 0.46, px: cx - 1.16, py: 0.90, pz: 1.22 });
            [-1.28, -1.02].forEach((dx) => {
                sb.add('archSteel', { sx: 0.06, sy: 1.05, sz: 0.06, px: cx + dx, py: 0.52, pz: 1.22 });
            });
            stand(cx + 1.28, -0.22, 1.05);
            sb.add('steel', { sx: 0.06, sy: 0.32, sz: 0.06, px: cx + 1.28, py: 1.24, pz: -0.22 });
            sb.add('hazard', { sx: 0.22, sy: 0.05, sz: 0.12, px: cx + 1.28, py: 1.40, pz: -0.22 });
        }
        /* Localized process wear stays on the fixture, not a wash across the whole cell */
        if (prog === 'WELD') {
            [[-0.22, 0.18], [0.18, -0.12], [0.06, 0.28], [-0.34, -0.22], [0.30, 0.08], [-0.08, -0.30]].forEach(([dx, dz], wi) => {
                sb.add(wi % 2 ? 'copper' : 'slateDark', { sx: 0.07, sy: 0.016, sz: 0.055, px: cx + dx, py: CONV_Y + 0.058, pz: CONV_Z + dz });
            });
        } else if (prog === 'LASER') {
            sb.add('slateDark', { sx: 0.42, sy: 0.010, sz: 0.08, px: cx - 0.62, py: 0.808, pz: 1.22 });
            sb.add('slateDark', { sx: 0.16, sy: 0.010, sz: 0.18, px: cx - 0.44, py: 0.808, pz: 1.14 });
        } else if (prog === 'PAINT') {
            sb.add('slateDark', { sx: 0.28, sy: 0.010, sz: 0.16, px: cx - 0.22, py: 0.016, pz: CONV_Z + 0.82 });
            sb.add('slateDark', { sx: 0.16, sy: 0.10, sz: 0.012, px: cx - 0.55, py: 1.12, pz: CONV_Z + 0.80 });
        } else if (prog === 'PRESS') {
            sb.add('slateDark', { sx: 0.22, sy: 0.010, sz: 0.12, px: cx + 0.28, py: CONV_Y + 0.074, pz: CONV_Z - 0.10 });
        }
    }

    function cellContactPads(prog, cx) {
        if (prog === 'DOCK') return [[cx + 1.12, 1.34, 1.18, 0.82], [cx + 1.12, 0.92, 0.98, 0.64], [cx + 1.28, -0.22, 0.50, 0.42], [cx - 1.18, 1.22, 0.52, 0.70]];
        if (prog === 'ASRS') return [[cx + 1.05, 1.30, 0.82, 0.64], [cx + 1.52, 1.30, 0.56, 0.62], [cx - 1.32, 0.62, 0.48, 0.42], [cx + 1.05, 1.30, 0.62, 0.48]];
        if (prog === 'PRESS') return [[cx + 1.46, 1.26, 1.04, 0.74], [cx + 1.52, 1.52, 0.66, 0.52], [cx - 1.24, -0.18, 0.50, 0.42], [cx - 1.16, 1.20, 0.56, 0.42]];
        if (prog === 'LASER') return [[cx - 1.08, 1.26, 1.08, 0.74], [cx + 1.22, 1.16, 0.50, 0.42], [cx, CONV_Z + 0.66, 1.10, 0.42], [cx - 1.08, 1.26, 0.70, 0.48]];
        if (prog === 'WELD') return [[cx, CONV_Z, 1.35, 0.95], [cx + 1.26, -0.12, 0.50, 0.42], [cx - 0.78, 1.28, 0.28, 0.28], [cx + 0.78, 0.16, 0.28, 0.28]];
        if (prog === 'ASSY') return [[cx + 1.06, 1.24, 1.00, 0.68], [cx + 1.08, 1.54, 0.62, 0.42], [cx + 1.28, -0.28, 0.50, 0.42], [cx + 1.06, 1.24, 0.70, 0.46]];
        if (prog === 'PAINT') return [[cx - 1.08, 1.26, 0.82, 0.56], [cx - 1.20, 1.20, 0.50, 0.42], [cx + 1.22, 1.30, 0.42, 0.52], [cx - 0.10, CONV_Z, 1.40, 0.85]];
        if (prog === 'METRO' || prog === 'VISION') return [[cx, 0.70, 1.55, 1.20], [cx + 1.22, 1.20, 0.50, 0.42], [cx - 1.16, 1.22, 0.56, 0.42], [cx, 1.22, 0.90, 0.36]];
        if (prog === 'TEST') return [[cx - 1.04, 1.24, 0.96, 0.66], [cx + 1.18, 1.28, 0.60, 0.46], [cx + 1.22, -0.20, 0.50, 0.42], [cx - 1.04, 1.24, 0.64, 0.42]];
        return [[cx + 1.08, 1.28, 1.20, 0.86], [cx - 1.16, 1.22, 0.74, 0.52], [cx + 1.28, -0.22, 0.50, 0.42], [cx + 1.08, 1.28, 0.78, 0.52]];
    }

