    /* ---- Shared Architectural PBR Material Pool (Zero Per-Frame Material Allocation) ---- */
    const CAST_ROUGH_TEX = makeCastRoughnessMap();
    const CAST_NORM_TEX  = makeCastNormalMap();
    const BRUSH_STEEL_TEX = makeBrushedSteelTex();
    const GALV_TEX       = makeGalvTex();
    const TSLOT_TEX      = makeTslotTex();
    const SMOKE_TEX      = makeSmokeTex();
    const MIST_TEX       = makeMistTex();
    const normScaleCast  = new THREE.Vector2(0.32, 0.32);

    function makeFanucPaintMat(hex, rough, metal) {
        if (USE_PHYS) {
            return new THREE.MeshPhysicalMaterial({
                color: hex, roughness: rough, roughnessMap: CAST_ROUGH_TEX,
                normalMap: CAST_NORM_TEX, normalScale: normScaleCast,
                metalness: metal, clearcoat: 0.58, clearcoatRoughness: 0.18,
            });
        }
        return new THREE.MeshStandardMaterial({
            color: hex, roughness: rough, roughnessMap: CAST_ROUGH_TEX,
            normalMap: CAST_NORM_TEX, normalScale: normScaleCast, metalness: metal,
        });
    }

    const MAT = {
        floor:     (!isMobile() && USE_PHYS)
            ? new THREE.MeshPhysicalMaterial({ map: makeFloorTexture(), roughnessMap: makeFloorRoughnessMap(), roughness: 0.48, metalness: 0.06, clearcoat: 0.10, clearcoatRoughness: 0.46, envMapIntensity: 0.72 })
            : new THREE.MeshStandardMaterial({ map: makeFloorTexture(), roughnessMap: makeFloorRoughnessMap(), roughness: 0.52, metalness: 0.05, envMapIntensity: 0.68 }),
        bayWall:   new THREE.MeshStandardMaterial({ map: makeBayWallTexture(), roughness: 0.78, metalness: 0.04 }),
        ao:        new THREE.MeshBasicMaterial({ map: makeAoTexture(), transparent: true, opacity: 1, depthWrite: false, toneMapped: false }),
        baseGrime: new THREE.MeshBasicMaterial({ map: makeBaseGrimeTex(), transparent: true, depthWrite: false }),
        decalAtlas:new THREE.MeshBasicMaterial({ map: makeDecalAtlasTex(), transparent: true, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }),
        archSteel: new THREE.MeshStandardMaterial({ color: 0x5d6670, roughness: 0.44, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.54 }),
        archBeam:  new THREE.MeshStandardMaterial({ color: 0x48505a, roughness: 0.42, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.56 }),
        slate:     new THREE.MeshStandardMaterial({ color: 0x46505b, roughness: 0.42, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.56 }),
        slateDark: new THREE.MeshStandardMaterial({ color: 0x2f363f, roughness: 0.48, roughnessMap: CAST_ROUGH_TEX, normalMap: CAST_NORM_TEX, normalScale: normScaleCast, metalness: 0.48 }),
        fixtureMatte: new THREE.MeshStandardMaterial({ color: 0x828c98, roughness: 0.34, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.66 }),
        steel:     new THREE.MeshStandardMaterial({ color: 0xc2cbd4, roughness: 0.28, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.78 }),
        rollerSteel:new THREE.MeshStandardMaterial({ map: ROLLER_TEX, color: 0xe7eef2, roughness: 0.42, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.38 }),
        steelDark: new THREE.MeshStandardMaterial({ color: 0x828c98, roughness: 0.34, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.66 }),
        galv:      new THREE.MeshStandardMaterial({ map: GALV_TEX, roughness: 0.36, metalness: 0.72 }),
        tslot:     new THREE.MeshStandardMaterial({ map: TSLOT_TEX, roughness: 0.30, metalness: 0.78 }),
        alumMach:  new THREE.MeshStandardMaterial({ color: 0xd4dbe3, roughness: 0.22, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.86 }),
        chrome:    new THREE.MeshStandardMaterial({ color: 0xe6ebf0, roughness: 0.10, metalness: 0.96 }),
        bellows:   new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.86, roughnessMap: CAST_ROUGH_TEX, metalness: 0.05 }),
        cabinet:   new THREE.MeshStandardMaterial({ color: 0xdcd8ce, roughness: 0.52, metalness: 0.14 }),
        cabVent:   new THREE.MeshStandardMaterial({ color: 0x343b44, roughness: 0.62, metalness: 0.35 }),
        screen:    new THREE.MeshStandardMaterial({ color: 0x1e2e3a, emissive: 0x226486, emissiveIntensity: 0.92, roughness: 0.20 }),
        teachScreen: new THREE.MeshStandardMaterial({ map: makeTeachScreenTex(), emissive: 0x3d8eae, emissiveIntensity: 1.35, emissiveMap: makeTeachScreenTex(), roughness: 0.18, metalness: 0.08 }),
        ledFixture:new THREE.MeshStandardMaterial({ color: 0xf4f8ff, emissive: 0xeef5ff, emissiveIntensity: 2.15, roughness: 0.25 }),
        lightPool: new THREE.MeshBasicMaterial({ map: makeLightPoolTex(), color: 0xfff1cc, transparent: true, opacity: 0.74, depthWrite: false, toneMapped: false, fog: false, blending: THREE.AdditiveBlending }),
        edgeWear:  new THREE.MeshStandardMaterial({ color: 0x2a241f, roughness: 0.86, metalness: 0.16 }),
        edgeScuff: new THREE.MeshStandardMaterial({ color: 0xe7eef3, roughness: 0.28, metalness: 0.48 }),
        bayHaze:   new THREE.MeshBasicMaterial({ map: makeHazeTex(), transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }),
        fanucRun:  makeFanucPaintMat(0xc9a03c, 0.30, 0.24),
        fanucIdle: makeFanucPaintMat(0xc4ad72, 0.38, 0.18),
        fanucDer:  makeFanucPaintMat(0xbe8a32, 0.34, 0.22),
        fanucFlt:  makeFanucPaintMat(0xb05648, 0.36, 0.20),
        copper:    new THREE.MeshStandardMaterial({ color: 0xa8763e, roughness: 0.30, metalness: 0.78 }),
        cable:     new THREE.MeshStandardMaterial({ color: 0x262c33, roughness: 0.78, roughnessMap: CAST_ROUGH_TEX, metalness: 0.10 }),
        motorPlug: new THREE.MeshStandardMaterial({ color: 0xc27b35, roughness: 0.42, metalness: 0.18 }),
        guardMesh: new THREE.MeshBasicMaterial({ map: makeMeshTexture(), transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false }),
        guardPoly: USE_PHYS
            ? new THREE.MeshPhysicalMaterial({ map: makePolyDustTex(), color: 0xf2f6f8, roughness: 0.08, metalness: 0.02, clearcoat: 0.35, clearcoatRoughness: 0.18, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.7 })
            : new THREE.MeshStandardMaterial({ map: makePolyDustTex(), color: 0xe4ecef, roughness: 0.14, metalness: 0.08, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
        guardReflect: new THREE.MeshBasicMaterial({ color: 0xf7f4ec, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
        glassStreak: new THREE.MeshBasicMaterial({ map: makeGlassStreakTex(), color: 0xf7fbff, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, fog: false }),
        boothStreak: new THREE.MeshBasicMaterial({ map: makeGlassStreakTex(), color: 0xffffff, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false, fog: false }),
        latchWorn: new THREE.MeshStandardMaterial({ color: 0x3e3832, roughness: 0.78, metalness: 0.22 }),
        hazard:    new THREE.MeshStandardMaterial({ map: makeHazardTexture(), roughness: 0.48, metalness: 0.16 }),
        safetyRed: new THREE.MeshStandardMaterial({ color: 0x9e3429, roughness: 0.38, metalness: 0.18 }),
        firstAid:  new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.42, metalness: 0.08 }),
        toteBin: new THREE.MeshStandardMaterial({ color: 0x505a65, roughness: 0.54, metalness: 0.16 }),
        skuA:      new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.30, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.70 }),
        skuB:      new THREE.MeshStandardMaterial({ color: 0x8994a1, roughness: 0.34, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.64 }),
        skuC:      new THREE.MeshStandardMaterial({ color: 0xdad4c6, roughness: 0.42, metalness: 0.38 }),
        cupRubber: new THREE.MeshStandardMaterial({ color: 0x0e1114, roughness: 0.86, metalness: 0.04 }),
        skuCoat:   new THREE.MeshStandardMaterial({ color: 0x6e7e8e, roughness: 0.22, metalness: 0.56 }),
        panelSteel:new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.30, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.70, envMapIntensity: 1.15 }),
        panelOil:  new THREE.MeshStandardMaterial({ color: 0x8c97a1, map: makePanelOilMap(), roughness: 0.34, roughnessMap: makePanelOilTex(), metalness: 0.52, envMapIntensity: 1.05 }),
        panelSpot: new THREE.MeshStandardMaterial({ color: 0x7c684c, roughness: 0.30, metalness: 0.36, envMapIntensity: 0.68 }),
        panelCoat: new THREE.MeshStandardMaterial({ color: 0x8994a1, roughness: 0.34, roughnessMap: BRUSH_STEEL_TEX, metalness: 0.64 }),
        panelHole: new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.72, metalness: 0.18 }),
        lampOff:   new THREE.MeshStandardMaterial({ color: 0x525a63, roughness: 0.55, metalness: 0.18 }),
        grease:    new THREE.MeshStandardMaterial({ color: 0x2a241c, roughness: 0.38, metalness: 0.22 }),
        wearRing:  new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.52, metalness: 0.38 }),
        wearCrown: new THREE.MeshStandardMaterial({ color: 0x7a4a1e, roughness: 0.34, metalness: 0.62 }),
        anchorBolt:new THREE.MeshStandardMaterial({ color: 0xe6edf2, roughness: 0.38, metalness: 0.42 }),
        boltWasher:new THREE.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.62, metalness: 0.28 }),
        boltHead:  new THREE.MeshStandardMaterial({ color: 0xf4f7f8, roughness: 0.22, metalness: 0.55 }),
        stackWash: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.20, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
        wetSheen:  new THREE.MeshBasicMaterial({ color: 0xc8b89a, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }),
        oilFilm:   new THREE.MeshBasicMaterial({ map: makeOilFilmTex(), transparent: true, opacity: 1, depthWrite: false }),
        panelFilm: new THREE.MeshBasicMaterial({ map: makePanelFilmTex(), transparent: true, opacity: 0.94, depthWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        jointCut:  new THREE.MeshBasicMaterial({ color: 0x5c564c }),
        aislePaint:new THREE.MeshBasicMaterial({ color: 0xc4a04a }),
        robotSheen:new THREE.MeshBasicMaterial({ color: 0x1a1e24, transparent: true, opacity: 0.22, depthWrite: false }),
        wallShade: new THREE.MeshBasicMaterial({ color: 0x1c2128, transparent: true, opacity: 0.0, depthWrite: false }),
        lampRun:   new THREE.MeshStandardMaterial({ color: 0x2e7d4b, emissive: 0x2ea05b, emissiveIntensity: 1.65, roughness: 0.22 }),
        lampDer:   new THREE.MeshStandardMaterial({ color: 0xc98a28, emissive: 0xe69f28, emissiveIntensity: 1.75, roughness: 0.22 }),
        lampFlt:   new THREE.MeshStandardMaterial({ color: 0xb83528, emissive: 0xe03b2b, emissiveIntensity: 1.95, roughness: 0.22 }),
        arcGlow:   new THREE.MeshBasicMaterial({ color: 0xffe29c, transparent: true, opacity: 0.96 }),
        plasmaArc: new THREE.MeshBasicMaterial({ color: 0x9cf7ff, transparent: true, opacity: 0.42 }),
        plasmaKerf:new THREE.MeshBasicMaterial({ color: 0xffc066, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }),
        laserBeam: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, depthTest: false, toneMapped: false, fog: false }),
        laserHalo: new THREE.MeshBasicMaterial({ color: 0xb7dcff, transparent: true, opacity: 0.42, depthWrite: false, depthTest: false, toneMapped: false, fog: false }),
        galvoBeam: new THREE.MeshBasicMaterial({ color: 0xffd078, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false }),
        galvoHalo: new THREE.MeshBasicMaterial({ color: 0xffb24a, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false }),
        weldCore:  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, depthTest: false, toneMapped: false }),
        weldHalo:  new THREE.MeshBasicMaterial({ color: 0xffe7b0, transparent: true, opacity: 0.18, depthWrite: false }),
        weldHit:   new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, depthTest: false, toneMapped: false }),
        laserHit:  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, depthTest: false, toneMapped: false, fog: false }),
        laserWisp: new THREE.MeshBasicMaterial({ map: makeWispTex(), color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false, fog: false }),
        paintLand: new THREE.MeshBasicMaterial({ map: MIST_TEX, color: 0xc5d4dc, transparent: true, opacity: 0.78, depthWrite: false, depthTest: false, side: THREE.DoubleSide }),
        paintCone: new THREE.MeshBasicMaterial({ color: 0x7f96a6, transparent: true, opacity: 0.48, depthWrite: false, side: THREE.DoubleSide }),
        plasmaHalo:new THREE.MeshBasicMaterial({ color: 0x7aeeff, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false }),
        paintMist: new THREE.MeshBasicMaterial({ color: 0x8aa0b0, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }),
        beltRubber:new THREE.MeshStandardMaterial({ map: BELT_TEX, color: 0xffffff, roughness: 0.82, metalness: 0.06 }),
        stopSteel: new THREE.MeshStandardMaterial({ color: 0xf7fafc, roughness: 0.16, metalness: 0.42 }),
        stopPost:  new THREE.MeshStandardMaterial({ color: 0x3e4850, roughness: 0.36, metalness: 0.46 }),
        laserPlume:new THREE.MeshBasicMaterial({ color: 0xffb24a, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
        cellWeld:  new THREE.MeshBasicMaterial({ color: 0xfff6e4, transparent: true, opacity: 0.55, depthWrite: false }),
        cellLaser: new THREE.MeshBasicMaterial({ color: 0xffe8b0, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
        cellCut:   new THREE.MeshBasicMaterial({ color: 0x8eecf6, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }),
        cellPaint: new THREE.MeshBasicMaterial({ map: MIST_TEX, color: 0xcfdbe2, transparent: true, opacity: 0.80, depthWrite: false, side: THREE.DoubleSide }),
        cellMetro: new THREE.MeshBasicMaterial({ color: 0x6aafd4, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }),
        sealerGlow:new THREE.MeshBasicMaterial({ color: 0x5c8594, transparent: true, opacity: 0.72 }),
        scanBeam:  new THREE.MeshBasicMaterial({ color: 0x2e9e8b, transparent: true, opacity: 0.30, side: THREE.DoubleSide, depthWrite: false }),
        holoWire:  new THREE.MeshBasicMaterial({ color: 0x2b8f7d, wireframe: true, transparent: true, opacity: 0.52 }),
        laserGlass:USE_PHYS
            ? new THREE.MeshPhysicalMaterial({ color: 0x1e423a, roughness: 0.08, metalness: 0.10, clearcoat: 0.82, clearcoatRoughness: 0.08, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
            : new THREE.MeshStandardMaterial({ color: 0x20423b, roughness: 0.12, metalness: 0.26, transparent: true, opacity: 0.20, side: THREE.DoubleSide, depthWrite: false }),
        cleanGlass:USE_PHYS
            ? new THREE.MeshPhysicalMaterial({ color: 0xe7eef2, roughness: 0.04, metalness: 0.02, clearcoat: 0.55, clearcoatRoughness: 0.08, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.85 })
            : new THREE.MeshStandardMaterial({ color: 0xd5dee4, roughness: 0.08, metalness: 0.06, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false }),
        cobotWhite:USE_PHYS
            ? new THREE.MeshPhysicalMaterial({ color: 0xeeebe3, roughness: 0.32, metalness: 0.05, clearcoat: 0.52, clearcoatRoughness: 0.20 })
            : new THREE.MeshStandardMaterial({ color: 0xedeae2, roughness: 0.36, metalness: 0.06 }),
        cobotSage: new THREE.MeshStandardMaterial({ color: 0x3b7a5a, roughness: 0.34, metalness: 0.20 }),
        cobotLed:  new THREE.MeshStandardMaterial({ color: 0x4ca878, emissive: 0x3fa870, emissiveIntensity: 1.15, roughness: 0.22 }),
        granite:   new THREE.MeshStandardMaterial({ color: 0x292f35, roughness: 0.18, metalness: 0.16 }),
        amrBody:   new THREE.MeshStandardMaterial({ color: 0xd8d4c9, roughness: 0.42, metalness: 0.18 }),
        amrLidar:  new THREE.MeshBasicMaterial({ color: 0x3f9c84, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
        dcsClear:  new THREE.MeshBasicMaterial({ color: 0x525860, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false }),
        dcsHold:   new THREE.MeshBasicMaterial({ color: 0xc98a28, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false }),
        focusRing: new THREE.MeshBasicMaterial({ color: 0x181b1f, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
        focusFlt:  new THREE.MeshBasicMaterial({ color: 0xa33226, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
        spark:     new THREE.MeshBasicMaterial({ color: 0xffb24a, vertexColors: true, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }),
        smoke:     new THREE.MeshBasicMaterial({ map: SMOKE_TEX, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
        kerfTrail: new THREE.MeshBasicMaterial({ color: 0xff9a3c, vertexColors: true, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }),
    };
    /* HDR white survives the AgX composite as a short core instead of panel gray. */
    MAT.weldCore.color.setRGB(2.6, 2.6, 2.55);
    MAT.weldHit.color.setRGB(2.4, 2.4, 2.35);
    MAT.laserBeam.color.setRGB(2.4, 2.45, 2.5);
    MAT.laserHit.color.setRGB(3.8, 3.75, 3.65);

    /* Floor-painted station bay stencil texture generator (cached per station label) */
    const stencilTexCache = new Map();
    function getFloorStencilMat(code) {
        if (stencilTexCache.has(code)) return stencilTexCache.get(code);
        const c = document.createElement('canvas');
        c.width = 256; c.height = 96;
        const g = c.getContext('2d');
        g.clearRect(0, 0, 256, 96);
        g.strokeStyle = 'rgba(82,88,96,0.42)';
        g.lineWidth = 4;
        g.strokeRect(8, 12, 240, 72);
        g.fillStyle = 'rgba(42,48,56,0.58)';
        g.font = '700 34px "Space Mono", monospace';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(code, 128, 50);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
        stencilTexCache.set(code, mat);
        return mat;
    }

    /* ---- Shared Unit Geometries + Generalized Static Primitive Merger ---- */
    /* Ultra-lean 8-sided beveled casting prism (28 tris vs 116 for ExtrudeGeometry -> 75% fewer tris!) */
    function makeChamferUnitGeo() {
        const g = new THREE.CylinderGeometry(0.60, 0.60, 1.0, 8, 1);
        g.rotateY(Math.PI / 8);
        /* Flatten octagonal cross-section cleanly into a chamfered square casting */
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), z = p.getZ(i);
            p.setX(i, Math.max(-0.5, Math.min(0.5, x * 0.90)));
            p.setZ(i, Math.max(-0.5, Math.min(0.5, z * 0.90)));
        }
        g.computeVertexNormals();
        return g;
    }
    const GEO = {
        box:      new THREE.BoxGeometry(1, 1, 1),
        chamfer:  makeChamferUnitGeo(),
        hexBolt:  new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
        cyl:      new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
        cylLow:   new THREE.CylinderGeometry(0.5, 0.5, 1, 7),
        taper:    new THREE.CylinderGeometry(0.36, 0.5, 1, 10),
        sphere:   new THREE.SphereGeometry(0.5, 10, 8),
        dome:     new THREE.SphereGeometry(0.5, 10, 7),
        torus:    new THREE.TorusGeometry(0.42, 0.09, 6, 14),
        cone:     new THREE.ConeGeometry(0.5, 1, 10, 1, true),
        ring:     new THREE.RingGeometry(0.72, 0.84, 28),
        plane:    new THREE.PlaneGeometry(1, 1),
    };

    function mergePrimGeos(specs) {
        const pos = [], norm = [], uvs = [], idx = [];
        let vOff = 0;
        const m4 = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const eul = new THREE.Euler();
        const v3 = new THREE.Vector3();
        const sc = new THREE.Vector3();
        const nMat = new THREE.Matrix3();
        for (let s = 0; s < specs.length; s++) {
            const sp = specs[s];
            const src = sp.t === 'cyl' ? GEO.cyl
                : (sp.t === 'cylLow' ? GEO.cylLow
                : (sp.t === 'hexBolt' ? GEO.hexBolt
                : (sp.t === 'chamfer' ? GEO.chamfer
                : (sp.t === 'taper' ? GEO.taper
                : (sp.t === 'dome' ? GEO.dome
                : (sp.t === 'torus' ? GEO.torus
                : (sp.t === 'plane' ? GEO.plane : GEO.box)))))));
            const basePos = src.attributes.position;
            const baseNorm = src.attributes.normal;
            const baseUv = src.attributes.uv;
            const baseIdx = src.index;
            eul.set(sp.rx || 0, sp.ry || 0, sp.rz || 0);
            q.setFromEuler(eul);
            m4.compose(v3.set(sp.px || 0, sp.py || 0, sp.pz || 0), q, sc.set(sp.sx, sp.sy, sp.sz));
            nMat.getNormalMatrix(m4);
            const uScale = sp.uvFull ? 1 : Math.max(0.4, Math.min(4.0, Math.max(sp.sx, sp.sz)));
            const vScale = sp.uvFull ? 1 : Math.max(0.4, Math.min(4.0, sp.sy));
            for (let i = 0; i < basePos.count; i++) {
                v3.fromBufferAttribute(basePos, i).applyMatrix4(m4);
                pos.push(v3.x, v3.y, v3.z);
                v3.fromBufferAttribute(baseNorm, i).applyMatrix3(nMat).normalize();
                norm.push(v3.x, v3.y, v3.z);
                if (baseUv) uvs.push(baseUv.getX(i) * uScale, baseUv.getY(i) * vScale);
                else uvs.push(0, 0);
            }
            if (baseIdx) {
                for (let i = 0; i < baseIdx.count; i++) idx.push(baseIdx.getX(i) + vOff);
            } else {
                for (let i = 0; i < basePos.count; i++) idx.push(vOff + i);
            }
            vOff += basePos.count;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        g.setIndex(idx);
        return g;
    }

    /* Build merged vector decal quads mapped into quadrants of our shared 512x512 decal atlas */
    function mergeDecalQuads(quads) {
        const pos = [], norm = [], uvs = [], idx = [];
        let vOff = 0;
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eul = new THREE.Euler();
        const v3 = new THREE.Vector3(), sc = new THREE.Vector3(), nMat = new THREE.Matrix3();
        const uvMap = {
            warn:  [0.01, 0.51, 0.49, 0.99],
            axis2: [0.51, 0.74, 0.99, 0.96],
            axis3: [0.51, 0.52, 0.99, 0.73],
            id:    [0.01, 0.01, 0.49, 0.49],
            zero:  [0.51, 0.01, 0.99, 0.49],
        };
        const basePos = GEO.plane.attributes.position;
        const baseNorm = GEO.plane.attributes.normal;
        const baseUv = GEO.plane.attributes.uv;
        const baseIdx = GEO.plane.index;
        for (let k = 0; k < quads.length; k++) {
            const sp = quads[k];
            const [u0, v0, u1, v1] = uvMap[sp.q] || uvMap.warn;
            eul.set(sp.rx || 0, sp.ry || 0, sp.rz || 0);
            q.setFromEuler(eul);
            m4.compose(v3.set(sp.px || 0, sp.py || 0, sp.pz || 0), q, sc.set(sp.w, sp.h, 1));
            nMat.getNormalMatrix(m4);
            for (let i = 0; i < basePos.count; i++) {
                v3.fromBufferAttribute(basePos, i).applyMatrix4(m4);
                pos.push(v3.x, v3.y, v3.z);
                v3.fromBufferAttribute(baseNorm, i).applyMatrix3(nMat).normalize();
                norm.push(v3.x, v3.y, v3.z);
                uvs.push(u0 + baseUv.getX(i) * (u1 - u0), v0 + baseUv.getY(i) * (v1 - v0));
            }
            for (let i = 0; i < baseIdx.count; i++) idx.push(baseIdx.getX(i) + vOff);
            vOff += basePos.count;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        g.setIndex(idx);
        return g;
    }

    function createStaticBatch() {
        const buckets = new Map();
        return {
            add(matKey, spec) {
                if (!buckets.has(matKey)) buckets.set(matKey, []);
                buckets.get(matKey).push(spec);
            },
            flush(parent, castShadow) {
                buckets.forEach((specs, matKey) => {
                    if (!specs.length || !MAT[matKey]) return;
                    const m = new THREE.Mesh(mergePrimGeos(specs), MAT[matKey]);
                    const glassLike = matKey === 'laserGlass' || matKey === 'cleanGlass' || matKey === 'guardPoly' || matKey === 'guardReflect' || matKey === 'glassStreak' || matKey === 'boothStreak';
                    m.castShadow = !!castShadow && !glassLike;
                    m.receiveShadow = !glassLike;
                    if (matKey === 'glassStreak') m.renderOrder = 7;
                    if (matKey === 'boothStreak') m.renderOrder = 11;
                    parent.add(m);
                });
            },
        };
    }

    /* Pre-merged BIW EV Skateboard Lower & Upper Greenhouse Geometries (2 draw calls instead of 12!) */
    const BIW_LOWER_GEO = mergePrimGeos([
        { sx: 0.78, sy: 0.04,  sz: 0.56, px: 0,     py: 0.02,  pz: 0 },
        { sx: 0.82, sy: 0.095, sz: 0.07, px: 0,     py: 0.062, pz: -0.27 },
        { sx: 0.82, sy: 0.095, sz: 0.07, px: 0,     py: 0.062, pz:  0.27 },
        { sx: 0.09, sy: 0.145, sz: 0.54, px: -0.33, py: 0.085, pz: 0 },
        { sx: 0.09, sy: 0.145, sz: 0.54, px:  0.33, py: 0.085, pz: 0 },
        { sx: 0.58, sy: 0.10,  sz: 0.15, px: 0,     py: 0.075, pz: 0 },
        /* Stamped draw beads and formed bosses so the floorpan is not a plain slab */
        { sx: 0.62, sy: 0.012, sz: 0.035, px: 0, py: 0.046, pz: -0.16 },
        { sx: 0.62, sy: 0.012, sz: 0.035, px: 0, py: 0.046, pz:  0.16 },
        { t: 'cylLow', sx: 0.14, sy: 0.018, sz: 0.14, px: -0.12, py: 0.048, pz: 0.02 },
        { t: 'cylLow', sx: 0.11, sy: 0.016, sz: 0.11, px:  0.16, py: 0.046, pz: -0.04 },
    ]);
    const BIW_LOWER_SPATTER_GEO = mergePrimGeos([
        { sx: 0.78, sy: 0.04,  sz: 0.56, px: 0,     py: 0.02,  pz: 0 },
        { sx: 0.82, sy: 0.095, sz: 0.07, px: 0,     py: 0.062, pz: -0.27 },
        { sx: 0.82, sy: 0.095, sz: 0.07, px: 0,     py: 0.062, pz:  0.27 },
        { sx: 0.09, sy: 0.145, sz: 0.54, px: -0.33, py: 0.085, pz: 0 },
        { sx: 0.09, sy: 0.145, sz: 0.54, px:  0.33, py: 0.085, pz: 0 },
        { sx: 0.58, sy: 0.10,  sz: 0.15, px: 0,     py: 0.075, pz: 0 },
        { sx: 0.62, sy: 0.012, sz: 0.035, px: 0, py: 0.046, pz: -0.16 },
        { sx: 0.62, sy: 0.012, sz: 0.035, px: 0, py: 0.046, pz:  0.16 },
        { t: 'cylLow', sx: 0.14, sy: 0.018, sz: 0.14, px: -0.12, py: 0.048, pz: 0.02 },
        { t: 'cylLow', sx: 0.11, sy: 0.016, sz: 0.11, px:  0.16, py: 0.046, pz: -0.04 },
        /* Weld spatter beads along rails and joints after the framing cell */
        { t: 'dome', sx: 0.046, sy: 0.026, sz: 0.046, px: -0.22, py: 0.118, pz: -0.27 },
        { t: 'dome', sx: 0.038, sy: 0.022, sz: 0.038, px:  0.08, py: 0.118, pz: -0.27 },
        { t: 'dome', sx: 0.042, sy: 0.024, sz: 0.042, px:  0.26, py: 0.118, pz:  0.27 },
        { t: 'dome', sx: 0.034, sy: 0.020, sz: 0.034, px: -0.33, py: 0.164, pz:  0.10 },
        { t: 'dome', sx: 0.040, sy: 0.022, sz: 0.040, px:  0.33, py: 0.164, pz: -0.12 },
        { t: 'dome', sx: 0.032, sy: 0.018, sz: 0.032, px:  0.04, py: 0.134, pz:  0.06 },
        { sx: 0.034, sy: 0.010, sz: 0.018, px: -0.10, py: 0.108, pz: -0.26 },
        { sx: 0.022, sy: 0.010, sz: 0.016, px:  0.18, py: 0.108, pz:  0.26 },
    ]);
    const STAMPED_BLANK_GEO = mergePrimGeos([
        /* Skin leaves the near-right corner open so the blank reads as a cut sheet */
        { sx: 0.58, sy: 0.010, sz: 0.40, px: -0.06, py: 0.008 },
        { sx: 0.22, sy: 0.010, sz: 0.22, px: 0.26, py: 0.008, pz: -0.09 },
        { sx: 0.70, sy: 0.092, sz: 0.016, px: -0.04, py: 0.052, pz: -0.208 },
        { sx: 0.48, sy: 0.092, sz: 0.016, px: -0.12, py: 0.052, pz:  0.208 },
        { sx: 0.016, sy: 0.092, sz: 0.40, px: -0.358, py: 0.052 },
        { sx: 0.016, sy: 0.092, sz: 0.20, px:  0.338, py: 0.052, pz: -0.10 },
        { sx: 0.74, sy: 0.014, sz: 0.040, px: -0.04, py: 0.102, pz: -0.220 },
        { sx: 0.50, sy: 0.014, sz: 0.040, px: -0.12, py: 0.102, pz:  0.220 },
        { sx: 0.040, sy: 0.014, sz: 0.42, px: -0.372, py: 0.102 },
        { sx: 0.040, sy: 0.014, sz: 0.22, px:  0.352, py: 0.102, pz: -0.10 },
        /* Diagonal return along the clipped corner */
        { sx: 0.28, sy: 0.088, sz: 0.016, px: 0.22, py: 0.050, pz: 0.10, ry: 0.82 },
        { sx: 0.30, sy: 0.014, sz: 0.036, px: 0.22, py: 0.100, pz: 0.12, ry: 0.82 },
        { sx: 0.42, sy: 0.028, sz: 0.018, px: -0.08, py: 0.026, pz: -0.04 },
        { sx: 0.018, sy: 0.026, sz: 0.22, px: -0.16, py: 0.024, pz: 0.02 },
        { t: 'torus', sx: 0.20, sy: 0.20, sz: 0.10, px: -0.18, py: 0.016, pz: 0.08, rx: Math.PI / 2 },
        { t: 'torus', sx: 0.20, sy: 0.20, sz: 0.10, px:  0.12, py: 0.016, pz: -0.08, rx: Math.PI / 2 },
        { t: 'torus', sx: 0.15, sy: 0.15, sz: 0.09, px: -0.02, py: 0.016, pz: -0.12, rx: Math.PI / 2 },
    ]);
    const PANEL_DOOR_GEO = mergePrimGeos([
        { sx: 0.62, sy: 0.012, sz: 0.84, py: 0.008 },
        { sx: 0.66, sy: 0.082, sz: 0.018, py: 0.048, pz: -0.428 },
        { sx: 0.66, sy: 0.082, sz: 0.018, py: 0.048, pz:  0.428 },
        { sx: 0.018, sy: 0.082, sz: 0.80, px: -0.318, py: 0.048 },
        { sx: 0.018, sy: 0.082, sz: 0.80, px:  0.318, py: 0.048 },
        { sx: 0.68, sy: 0.014, sz: 0.034, py: 0.092, pz: -0.438 },
        { sx: 0.68, sy: 0.014, sz: 0.034, py: 0.092, pz:  0.438 },
        { sx: 0.034, sy: 0.014, sz: 0.82, px: -0.332, py: 0.092 },
        { sx: 0.034, sy: 0.014, sz: 0.82, px:  0.332, py: 0.092 },
        /* Window frame standing off a recessed skin */
        { sx: 0.46, sy: 0.070, sz: 0.016, py: 0.052, pz: -0.18 },
        { sx: 0.46, sy: 0.070, sz: 0.016, py: 0.052, pz:  0.20 },
        { sx: 0.016, sy: 0.070, sz: 0.36, px: -0.22, py: 0.052, pz: 0.01 },
        { sx: 0.016, sy: 0.070, sz: 0.36, px:  0.22, py: 0.052, pz: 0.01 },
        { sx: 0.40, sy: 0.008, sz: 0.32, py: 0.014, pz: 0.01 },
        { sx: 0.58, sy: 0.036, sz: 0.028, py: 0.030, pz: 0.40 },
        { sx: 0.10, sy: 0.028, sz: 0.06, px: 0.18, py: 0.026, pz: -0.30 },
        { sx: 0.14, sy: 0.022, sz: 0.08, px: -0.20, py: 0.024, pz: -0.34, ry: 0.35 },
        /* Hole rims catch the cell light so the door does not flatten into a pale plate */
        { t: 'torus', sx: 0.22, sy: 0.22, sz: 0.12, px: -0.20, py: 0.022, pz: -0.28, rx: Math.PI / 2 },
        { t: 'torus', sx: 0.22, sy: 0.22, sz: 0.12, px:  0.20, py: 0.022, pz: -0.28, rx: Math.PI / 2 },
        { t: 'torus', sx: 0.18, sy: 0.18, sz: 0.11, px: -0.22, py: 0.022, pz:  0.30, rx: Math.PI / 2 },
        { t: 'torus', sx: 0.18, sy: 0.18, sz: 0.11, px:  0.22, py: 0.022, pz:  0.30, rx: Math.PI / 2 },
    ]);
    const PANEL_HOOD_GEO = mergePrimGeos([
        /* Hood: wide cowl, stepped nose, hem flanges, pierced skin */
        { sx: 0.78, sy: 0.010, sz: 0.26, py: 0.008, pz: -0.12 },
        { sx: 0.60, sy: 0.010, sz: 0.16, py: 0.010, pz:  0.08 },
        { sx: 0.40, sy: 0.010, sz: 0.12, py: 0.012, pz:  0.22 },
        { sx: 0.24, sy: 0.010, sz: 0.08, py: 0.014, pz:  0.32 },
        { sx: 0.82, sy: 0.096, sz: 0.016, py: 0.054, pz: -0.258 },
        { sx: 0.28, sy: 0.078, sz: 0.016, py: 0.046, pz:  0.368 },
        { sx: 0.016, sy: 0.096, sz: 0.28, px: -0.398, py: 0.054, pz: -0.12 },
        { sx: 0.016, sy: 0.096, sz: 0.28, px:  0.398, py: 0.054, pz: -0.12 },
        { sx: 0.016, sy: 0.078, sz: 0.18, px: -0.308, py: 0.046, pz:  0.10 },
        { sx: 0.016, sy: 0.078, sz: 0.18, px:  0.308, py: 0.046, pz:  0.10 },
        { sx: 0.016, sy: 0.064, sz: 0.12, px: -0.208, py: 0.040, pz:  0.24 },
        { sx: 0.016, sy: 0.064, sz: 0.12, px:  0.208, py: 0.040, pz:  0.24 },
        { sx: 0.86, sy: 0.014, sz: 0.038, py: 0.108, pz: -0.270 },
        { sx: 0.30, sy: 0.012, sz: 0.032, py: 0.090, pz:  0.380 },
        { sx: 0.038, sy: 0.014, sz: 0.30, px: -0.414, py: 0.108, pz: -0.12 },
        { sx: 0.038, sy: 0.014, sz: 0.30, px:  0.414, py: 0.108, pz: -0.12 },
        { sx: 0.46, sy: 0.034, sz: 0.10, py: 0.030, pz: -0.16 },
        { sx: 0.28, sy: 0.046, sz: 0.08, py: 0.040, pz: -0.20 },
        { sx: 0.18, sy: 0.016, sz: 0.10, px: -0.22, py: 0.022, pz: 0.20, ry: 0.62 },
        { sx: 0.18, sy: 0.016, sz: 0.10, px:  0.22, py: 0.022, pz: 0.20, ry: -0.62 },
        { t: 'torus', sx: 0.19, sy: 0.19, sz: 0.10, px: -0.22, py: 0.016, pz: -0.06, rx: Math.PI / 2 },
        { t: 'torus', sx: 0.19, sy: 0.19, sz: 0.10, px:  0.22, py: 0.016, pz: -0.06, rx: Math.PI / 2 },
        { t: 'torus', sx: 0.14, sy: 0.14, sz: 0.09, px: -0.10, py: 0.018, pz:  0.10, rx: Math.PI / 2 },
        { t: 'torus', sx: 0.14, sy: 0.14, sz: 0.09, px:  0.10, py: 0.018, pz:  0.10, rx: Math.PI / 2 },
    ]);
    const PANEL_FENDER_GEO = mergePrimGeos([
        /* Fender: broad skin, open wheel arch, standing flanges, pierced face */
        { sx: 0.50, sy: 0.012, sz: 0.46, px: -0.16, py: 0.008, pz: -0.04 },
        { sx: 0.20, sy: 0.012, sz: 0.18, px:  0.18, py: 0.010, pz: -0.18 },
        { sx: 0.16, sy: 0.012, sz: 0.10, px:  0.16, py: 0.010, pz:  0.16 },
        { sx: 0.74, sy: 0.062, sz: 0.018, px: -0.04, py: 0.036, pz: -0.248 },
        { sx: 0.018, sy: 0.062, sz: 0.44, px: -0.418, py: 0.036, pz: -0.04 },
        { sx: 0.018, sy: 0.056, sz: 0.16, px:  0.286, py: 0.034, pz: -0.18 },
        { sx: 0.78, sy: 0.014, sz: 0.042, px: -0.04, py: 0.070, pz: -0.260 },
        { sx: 0.042, sy: 0.014, sz: 0.46, px: -0.434, py: 0.070, pz: -0.04 },
        { sx: 0.042, sy: 0.012, sz: 0.18, px:  0.300, py: 0.064, pz: -0.18 },
        /* Wheel-arch lip stands proud of the skin so the cut edge reads from the aisle */
        { sx: 0.24, sy: 0.068, sz: 0.020, px: 0.02, py: 0.038, pz:  0.02, ry: 1.05 },
        { sx: 0.26, sy: 0.068, sz: 0.020, px: 0.22, py: 0.038, pz:  0.12, ry: 0.18 },
        { sx: 0.22, sy: 0.068, sz: 0.020, px: 0.30, py: 0.038, pz: -0.04, ry: -0.78 },
        { sx: 0.18, sy: 0.060, sz: 0.018, px: 0.08, py: 0.034, pz:  0.18, ry: 0.55 },
        { sx: 0.28, sy: 0.014, sz: 0.040, px: 0.04, py: 0.076, pz:  0.04, ry: 1.05 },
        { sx: 0.30, sy: 0.014, sz: 0.040, px: 0.24, py: 0.076, pz:  0.14, ry: 0.18 },
        { sx: 0.26, sy: 0.014, sz: 0.040, px: 0.32, py: 0.076, pz: -0.02, ry: -0.78 },
        { sx: 0.34, sy: 0.036, sz: 0.020, px: -0.12, py: 0.028, pz: -0.06 },
        { sx: 0.020, sy: 0.032, sz: 0.24, px: -0.22, py: 0.026, pz:  0.02 },
        { t: 'torus', sx: 0.24, sy: 0.24, sz: 0.11, px: -0.24, py: 0.018, pz: -0.08, rx: Math.PI / 2 },
        { t: 'torus', sx: 0.24, sy: 0.24, sz: 0.11, px: -0.02, py: 0.018, pz: -0.10, rx: Math.PI / 2 },
        { t: 'torus', sx: 0.18, sy: 0.18, sz: 0.10, px: -0.22, py: 0.018, pz:  0.10, rx: Math.PI / 2 },
    ]);
    const HOLE_BLANK_GEO = mergePrimGeos([
        { t: 'cylLow', sx: 0.188, sy: 0.036, sz: 0.188, px: -0.18, py: 0.020, pz: 0.08 },
        { t: 'cylLow', sx: 0.188, sy: 0.036, sz: 0.188, px:  0.12, py: 0.020, pz: -0.08 },
        { t: 'cylLow', sx: 0.142, sy: 0.036, sz: 0.142, px: -0.02, py: 0.020, pz: -0.12 },
    ]);
    const HOLE_DOOR_GEO = mergePrimGeos([
        { t: 'cylLow', sx: 0.210, sy: 0.078, sz: 0.210, px: -0.20, py: 0.030, pz: -0.28 },
        { t: 'cylLow', sx: 0.210, sy: 0.078, sz: 0.210, px:  0.20, py: 0.030, pz: -0.28 },
        { t: 'cylLow', sx: 0.172, sy: 0.078, sz: 0.172, px: -0.22, py: 0.030, pz:  0.30 },
        { t: 'cylLow', sx: 0.172, sy: 0.078, sz: 0.172, px:  0.22, py: 0.030, pz:  0.30 },
    ]);
    const HOLE_HOOD_GEO = mergePrimGeos([
        { t: 'cylLow', sx: 0.176, sy: 0.036, sz: 0.176, px: -0.22, py: 0.020, pz: -0.06 },
        { t: 'cylLow', sx: 0.176, sy: 0.036, sz: 0.176, px:  0.22, py: 0.020, pz: -0.06 },
        { t: 'cylLow', sx: 0.132, sy: 0.036, sz: 0.132, px: -0.10, py: 0.020, pz:  0.10 },
        { t: 'cylLow', sx: 0.132, sy: 0.036, sz: 0.132, px:  0.10, py: 0.020, pz:  0.10 },
    ]);
    const HOLE_FENDER_GEO = mergePrimGeos([
        { t: 'cylLow', sx: 0.200, sy: 0.040, sz: 0.200, px: -0.24, py: 0.022, pz: -0.08 },
        { t: 'cylLow', sx: 0.200, sy: 0.040, sz: 0.200, px: -0.02, py: 0.022, pz: -0.10 },
        { t: 'cylLow', sx: 0.156, sy: 0.040, sz: 0.156, px: -0.22, py: 0.022, pz:  0.10 },
    ]);
    function holeGeoFor(prog) {
        const kind = panelKindFor(prog);
        if (kind === 'door') return HOLE_DOOR_GEO;
        if (kind === 'hood') return HOLE_HOOD_GEO;
        if (kind === 'fender') return HOLE_FENDER_GEO;
        return HOLE_BLANK_GEO;
    }
    function oilSpotsFor(kind) {
        /* Small film patches sit on the skin and stay off the pierced holes. */
        if (kind === 'door') return [
            [-0.27, 0.022, -0.38, 0.12, 0.07],
            [0.27, 0.022, 0.36, 0.11, 0.06],
            [-0.26, 0.022, 0.16, 0.08, 0.10],
            [0.04, 0.022, -0.40, 0.14, 0.05],
        ];
        if (kind === 'hood') return [
            [-0.30, 0.022, 0.16, 0.12, 0.07],
            [0.30, 0.022, 0.15, 0.11, 0.06],
            [0.00, 0.024, -0.18, 0.13, 0.06],
            [-0.32, 0.022, -0.16, 0.08, 0.08],
        ];
        if (kind === 'fender') return [
            [-0.30, 0.022, 0.14, 0.11, 0.07],
            [0.16, 0.022, 0.16, 0.10, 0.06],
            [-0.08, 0.022, -0.20, 0.12, 0.06],
            [0.22, 0.022, -0.16, 0.08, 0.07],
        ];
        return [
            [-0.24, 0.020, -0.12, 0.12, 0.07],
            [0.18, 0.020, 0.12, 0.11, 0.06],
            [-0.02, 0.020, 0.15, 0.10, 0.06],
            [0.10, 0.020, -0.16, 0.09, 0.06],
        ];
    }
    function panelKindFor(prog) {
        if (prog === 'PRESS' || prog === 'CNC' || prog === 'ASSY' || prog === 'ROBOT' || prog === 'GANTRY' || prog === 'METRO' || prog === 'VISION') return 'door';
        if (prog === 'PAINT' || prog === 'WELD' || prog === 'PACK') return 'hood';
        if (prog === 'LASER' || prog === 'TEST') return 'fender';
        return 'blank';
    }
    function formedUntilFramed(index) {
        return index >= 0;
    }
    function panelGeoFor(prog) {
        const kind = panelKindFor(prog);
        if (kind === 'door') return PANEL_DOOR_GEO;
        if (kind === 'hood') return PANEL_HOOD_GEO;
        if (kind === 'fender') return PANEL_FENDER_GEO;
        return STAMPED_BLANK_GEO;
    }
    const STAMPED_HOLE_GEO = HOLE_BLANK_GEO;
    const BIW_UPPER_GEO = mergePrimGeos([
        { sx: 0.46,  sy: 0.04,  sz: 0.045, px: -0.02, py: 0.31, pz: -0.26 },
        { sx: 0.46,  sy: 0.04,  sz: 0.045, px: -0.02, py: 0.31, pz:  0.26 },
        { sx: 0.045, sy: 0.22,  sz: 0.045, px:  0.24, py: 0.20, pz: -0.26, rz:  0.42 },
        { sx: 0.045, sy: 0.22,  sz: 0.045, px:  0.24, py: 0.20, pz:  0.26, rz:  0.42 },
        { sx: 0.045, sy: 0.21,  sz: 0.045, px: -0.02, py: 0.20, pz: -0.26 },
        { sx: 0.045, sy: 0.21,  sz: 0.045, px: -0.02, py: 0.20, pz:  0.26 },
        { sx: 0.045, sy: 0.22,  sz: 0.045, px: -0.26, py: 0.20, pz: -0.26, rz: -0.36 },
        { sx: 0.045, sy: 0.22,  sz: 0.045, px: -0.26, py: 0.20, pz:  0.26, rz: -0.36 },
        { sx: 0.06,  sy: 0.035, sz: 0.54,  px: -0.02, py: 0.32, pz:  0 },
    ]);

    /* ---- Pre-merged Advanced EOAT Geometries (1-2 draw calls each!) ---- */
    const EOAT_GEOS = {
        atcPlate: mergePrimGeos([
            { t: 'cyl', sx: 0.16, sy: 0.035, sz: 0.16, py: 0.035 },
            { t: 'cylLow', sx: 0.04, sy: 0.04, sz: 0.04, px: 0.07, py: 0.045 },
            { t: 'cylLow', sx: 0.04, sy: 0.04, sz: 0.04, px: -0.07, py: 0.045 },
        ]),
        vacuumSpider: {
            frame: mergePrimGeos([
                { t: 'cyl', sx: 0.12, sy: 0.05, sz: 0.12, py: 0.04 },
                { sx: 0.62, sy: 0.045, sz: 0.07, py: 0.10 },
                { sx: 0.07, sy: 0.045, sz: 0.52, px: -0.24, py: 0.10 },
                { sx: 0.07, sy: 0.045, sz: 0.52, px:  0.24, py: 0.10 },
                { sx: 0.07, sy: 0.045, sz: 0.52, py: 0.10 },
                { sx: 0.10, sy: 0.08, sz: 0.10, px: 0.18, py: 0.16 },
            ]),
            cups: mergePrimGeos([
                { t: 'cylLow', sx: 0.175, sy: 0.14, sz: 0.175, px: -0.24, py: 0.16, pz: -0.20 },
                { t: 'cylLow', sx: 0.175, sy: 0.14, sz: 0.175, px: -0.24, py: 0.16, pz:  0.20 },
                { t: 'cylLow', sx: 0.175, sy: 0.14, sz: 0.175, px:  0.24, py: 0.16, pz: -0.20 },
                { t: 'cylLow', sx: 0.175, sy: 0.14, sz: 0.175, px:  0.24, py: 0.16, pz:  0.20 },
                { t: 'cylLow', sx: 0.175, sy: 0.14, sz: 0.175, px:  0.00, py: 0.16, pz: -0.20 },
                { t: 'cylLow', sx: 0.175, sy: 0.14, sz: 0.175, px:  0.00, py: 0.16, pz:  0.20 },
                { t: 'cylLow', sx: 0.11, sy: 0.045, sz: 0.11, px: -0.24, py: 0.23, pz: -0.20 },
                { t: 'cylLow', sx: 0.11, sy: 0.045, sz: 0.11, px:  0.24, py: 0.23, pz:  0.20 },
            ]),
        },
        jawGripper: {
            body: mergePrimGeos([
                { sx: 0.34, sy: 0.08, sz: 0.14, py: 0.08 },
                { t: 'cyl', sx: 0.08, sy: 0.10, sz: 0.08, py: 0.14, rx: Math.PI / 2 },
                { sx: 0.04, sy: 0.08, sz: 0.06, px: -0.12, py: 0.16 },
                { sx: 0.04, sy: 0.08, sz: 0.06, px:  0.12, py: 0.16 },
            ]),
        },
        plasma: {
            body: mergePrimGeos([
                { t: 'cyl', sx: 0.11, sy: 0.22, sz: 0.11, py: 0.13 },
                { sx: 0.08, sy: 0.10, sz: 0.16, px: -0.08, py: 0.12 },
                { t: 'cylLow', sx: 0.035, sy: 0.16, sz: 0.035, px: -0.10, py: 0.08, rz: 0.7 },
                { sx: 0.05, sy: 0.05, sz: 0.12, px: 0.08, py: 0.18 },
            ]),
            tip: mergePrimGeos([
                { t: 'cyl', sx: 0.09, sy: 0.05, sz: 0.09, py: 0.25 },
                { t: 'taper', sx: 0.07, sy: 0.08, sz: 0.07, py: 0.31 },
                { t: 'cylLow', sx: 0.028, sy: 0.08, sz: 0.028, py: 0.37 },
            ]),
        },
        hemRoller: {
            body: mergePrimGeos([
                { sx: 0.16, sy: 0.12, sz: 0.10, py: 0.10 },
                { sx: 0.05, sy: 0.16, sz: 0.05, px: -0.07, py: 0.20 },
                { sx: 0.05, sy: 0.16, sz: 0.05, px:  0.07, py: 0.20 },
                { t: 'cyl', sx: 0.18, sy: 0.07, sz: 0.18, py: 0.28, rx: Math.PI / 2 },
                { t: 'cyl', sx: 0.20, sy: 0.02, sz: 0.20, py: 0.28, pz: 0.045, rx: Math.PI / 2 },
            ]),
        },
        fiberLaser: {
            body: mergePrimGeos([
                { sx: 0.16, sy: 0.20, sz: 0.14, py: 0.13 },
                { sx: 0.10, sy: 0.08, sz: 0.10, px: -0.11, py: 0.16 },
                { t: 'cyl', sx: 0.05, sy: 0.16, sz: 0.05, px: -0.14, py: 0.10, rz: 0.55 },
                { sx: 0.07, sy: 0.04, sz: 0.12, py: 0.24 },
            ]),
            tip: mergePrimGeos([
                { t: 'cyl', sx: 0.11, sy: 0.05, sz: 0.11, py: 0.27 },
                { t: 'taper', sx: 0.08, sy: 0.07, sz: 0.08, py: 0.32 },
                { t: 'cylLow', sx: 0.036, sy: 0.07, sz: 0.036, py: 0.37 },
            ]),
        },
        servoSpot: {
            frame: mergePrimGeos([
                { sx: 0.12, sy: 0.34, sz: 0.12, px: -0.08, py: 0.18 },
                { sx: 0.34, sy: 0.07, sz: 0.10, px:  0.08, py: 0.32 },
                { sx: 0.34, sy: 0.07, sz: 0.10, px:  0.08, py: 0.08 },
                { sx: 0.12, sy: 0.14, sz: 0.14, px: -0.14, py: 0.22 },
                { t: 'cyl', sx: 0.10, sy: 0.16, sz: 0.10, px: 0.20, py: 0.06 },
            ]),
            copper: mergePrimGeos([
                { t: 'cylLow', sx: 0.05, sy: 0.09, sz: 0.05, px: 0.20, py: 0.26 },
                { t: 'cylLow', sx: 0.05, sy: 0.09, sz: 0.05, px: 0.20, py: 0.14 },
                { t: 'taper', sx: 0.036, sy: 0.05, sz: 0.036, px: 0.20, py: 0.20 },
            ]),
        },
        galvoLaser: {
            body: mergePrimGeos([
                { sx: 0.20, sy: 0.14, sz: 0.16, py: 0.11 },
                { t: 'cyl', sx: 0.07, sy: 0.12, sz: 0.07, px: -0.05, py: 0.20, rx: Math.PI / 2 },
                { t: 'cyl', sx: 0.07, sy: 0.12, sz: 0.07, px:  0.06, py: 0.20 },
                { sx: 0.08, sy: 0.05, sz: 0.08, px: 0.08, py: 0.26, rz: -0.3 },
            ]),
            lens: mergePrimGeos([
                { t: 'cyl', sx: 0.12, sy: 0.035, sz: 0.12, px: 0.08, py: 0.29 },
                { t: 'cylLow', sx: 0.05, sy: 0.03, sz: 0.05, px: 0.08, py: 0.32 },
            ]),
        },
        nutrunner: {
            body: mergePrimGeos([
                { sx: 0.16, sy: 0.10, sz: 0.12, py: 0.08 },
                { t: 'cyl', sx: 0.07, sy: 0.28, sz: 0.07, px: -0.055, py: 0.20 },
                { t: 'cyl', sx: 0.07, sy: 0.28, sz: 0.07, px:  0.055, py: 0.20 },
                { sx: 0.22, sy: 0.035, sz: 0.04, px: 0.14, py: 0.12 },
                { sx: 0.04, sy: 0.10, sz: 0.04, px: 0.24, py: 0.16 },
            ]),
            sockets: mergePrimGeos([
                { t: 'cylLow', sx: 0.055, sy: 0.06, sz: 0.055, px: -0.055, py: 0.36 },
                { t: 'cylLow', sx: 0.055, sy: 0.06, sz: 0.055, px:  0.055, py: 0.36 },
                { t: 'hexBolt', sx: 0.04, sy: 0.03, sz: 0.04, px: -0.055, py: 0.40 },
                { t: 'hexBolt', sx: 0.04, sy: 0.03, sz: 0.04, px:  0.055, py: 0.40 },
            ]),
        },
        sprRiveter: {
            body: mergePrimGeos([
                { sx: 0.10, sy: 0.32, sz: 0.10, px: -0.10, py: 0.18 },
                { sx: 0.30, sy: 0.06, sz: 0.09, px:  0.04, py: 0.32 },
                { sx: 0.30, sy: 0.06, sz: 0.09, px:  0.04, py: 0.08 },
                { t: 'cyl', sx: 0.08, sy: 0.12, sz: 0.08, px: 0.14, py: 0.24 },
                { sx: 0.06, sy: 0.14, sz: 0.08, px: -0.16, py: 0.28 },
            ]),
            die: mergePrimGeos([
                { t: 'cylLow', sx: 0.05, sy: 0.05, sz: 0.05, px: 0.14, py: 0.16 },
                { t: 'cylLow', sx: 0.06, sy: 0.03, sz: 0.06, px: 0.14, py: 0.12 },
            ]),
        },
        sealer: {
            body: mergePrimGeos([
                { sx: 0.10, sy: 0.08, sz: 0.12, py: 0.07 },
                { t: 'cyl', sx: 0.07, sy: 0.26, sz: 0.07, px: -0.05, py: 0.20 },
                { t: 'cyl', sx: 0.07, sy: 0.26, sz: 0.07, px:  0.05, py: 0.20 },
                { t: 'cylLow', sx: 0.03, sy: 0.14, sz: 0.03, px: -0.10, py: 0.10, rz: 0.6 },
            ]),
            nozzle: mergePrimGeos([
                { sx: 0.08, sy: 0.05, sz: 0.06, py: 0.34 },
                { t: 'taper', sx: 0.04, sy: 0.10, sz: 0.04, py: 0.41 },
            ]),
        },
        ecobell: {
            body: mergePrimGeos([
                { t: 'cyl', sx: 0.10, sy: 0.14, sz: 0.10, py: 0.10 },
                { sx: 0.08, sy: 0.06, sz: 0.06, px: -0.08, py: 0.12 },
                { t: 'cylLow', sx: 0.03, sy: 0.12, sz: 0.03, px: -0.10, py: 0.08, rz: 0.5 },
                { t: 'cyl', sx: 0.16, sy: 0.04, sz: 0.16, py: 0.20 },
            ]),
            bell: mergePrimGeos([
                { t: 'taper', sx: 0.18, sy: 0.08, sz: 0.18, py: 0.26 },
                { t: 'cyl', sx: 0.20, sy: 0.025, sz: 0.20, py: 0.30 },
                { t: 'torus', sx: 0.16, sy: 0.16, sz: 0.16, py: 0.30 },
            ]),
        },
        visionScan: {
            body: mergePrimGeos([
                { sx: 0.42, sy: 0.07, sz: 0.10, py: 0.10 },
                { sx: 0.10, sy: 0.09, sz: 0.09, px: -0.14, py: 0.16 },
                { sx: 0.10, sy: 0.09, sz: 0.09, px:  0.14, py: 0.16 },
                { sx: 0.08, sy: 0.06, sz: 0.08, py: 0.16 },
                { sx: 0.36, sy: 0.025, sz: 0.04, py: 0.20 },
            ]),
            lens: mergePrimGeos([
                { t: 'cylLow', sx: 0.06, sy: 0.04, sz: 0.06, px: -0.14, py: 0.21 },
                { t: 'cylLow', sx: 0.06, sy: 0.04, sz: 0.06, px:  0.14, py: 0.21 },
                { t: 'cylLow', sx: 0.045, sy: 0.03, sz: 0.045, py: 0.20 },
            ]),
        },
        ultrasonic: {
            body: mergePrimGeos([
                { sx: 0.12, sy: 0.10, sz: 0.10, py: 0.08 },
                { t: 'cyl', sx: 0.045, sy: 0.22, sz: 0.045, py: 0.22 },
                { t: 'cylLow', sx: 0.03, sy: 0.10, sz: 0.03, px: 0.06, py: 0.10, rz: -0.6 },
                { sx: 0.08, sy: 0.04, sz: 0.06, py: 0.14 },
            ]),
            tip: mergePrimGeos([
                { t: 'cylLow', sx: 0.07, sy: 0.04, sz: 0.07, py: 0.34 },
                { t: 'dome', sx: 0.045, sy: 0.045, sz: 0.045, py: 0.37 },
            ]),
        },
        forkPack: {
            body: mergePrimGeos([
                { sx: 0.58, sy: 0.06, sz: 0.10, py: 0.07 },
                { sx: 0.07, sy: 0.28, sz: 0.07, px: -0.24, py: 0.20 },
                { sx: 0.07, sy: 0.28, sz: 0.07, px:  0.24, py: 0.20 },
                { sx: 0.54, sy: 0.045, sz: 0.045, py: 0.34 },
                { sx: 0.08, sy: 0.52, sz: 0.06, px: -0.16, py: 0.32 },
                { sx: 0.08, sy: 0.52, sz: 0.06, px:  0.16, py: 0.32 },
                { sx: 0.08, sy: 0.06, sz: 0.16, px: -0.16, py: 0.56 },
                { sx: 0.08, sy: 0.06, sz: 0.16, px:  0.16, py: 0.56 },
                { sx: 0.62, sy: 0.05, sz: 0.07, py: 0.46, pz: 0.10 },
                { sx: 0.62, sy: 0.05, sz: 0.07, py: 0.46, pz: -0.10 },
            ]),
        },
    };

