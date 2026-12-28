    /* ---- Scene Containers ---- */
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(120, 48), MAT.floor);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    /* Continuous planar reflection of robots and lights on the wet epoxy. One plane, no sheen bands. */
    const floorReflectSize = isMobile() ? 320 : 720;
    const floorReflectRT = new THREE.WebGLRenderTarget(floorReflectSize, Math.round(floorReflectSize * 0.52), {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
    });
    const floorReflectCam = new THREE.PerspectiveCamera();
    const floorReflectMatrix = new THREE.Matrix4();
    const floorReflectBias = new THREE.Matrix4().set(
        0.5, 0, 0, 0.5,
        0, 0.5, 0, 0.5,
        0, 0, 0.5, 0.5,
        0, 0, 0, 1
    );
    const floorReflectCamPos = new THREE.Vector3();
    const floorReflectLook = new THREE.Vector3();
    const floorReflect = new THREE.Mesh(
        new THREE.PlaneGeometry(120, 48),
        new THREE.ShaderMaterial({
            uniforms: {
                tReflect: { value: floorReflectRT.texture },
                textureMatrix: { value: floorReflectMatrix },
                opacity: { value: isMobile() ? 0.78 : 0.94 },
                eyePos: { value: floorReflectCamPos },
                oilA: { value: new THREE.Vector3(0, 0, 0.01) },
                oilB: { value: new THREE.Vector3(0, 0, 0.01) },
            },
            vertexShader: `
                uniform mat4 textureMatrix;
                varying vec4 vReflectUv;
                varying vec3 vWorldPos;
                void main() {
                    vec4 world = modelMatrix * vec4(position, 1.0);
                    vWorldPos = world.xyz;
                    vReflectUv = textureMatrix * vec4(position, 1.0);
                    gl_Position = projectionMatrix * viewMatrix * world;
                }
            `,
            fragmentShader: `
                uniform sampler2D tReflect;
                uniform float opacity;
                uniform vec3 eyePos;
                uniform vec3 oilA;
                uniform vec3 oilB;
                varying vec4 vReflectUv;
                varying vec3 vWorldPos;
                float oilPatch(vec3 oil) {
                    float r = length(vWorldPos.xz - oil.xy);
                    return 1.0 - smoothstep(oil.z * 0.52, oil.z, r);
                }
                void main() {
                    vec3 proj = vReflectUv.xyz / max(vReflectUv.w, 0.0001);
                    vec2 uv = clamp(proj.xy, 0.002, 0.998);
                    float edge = step(0.0, proj.x) * step(proj.x, 1.0) * step(0.0, proj.y) * step(proj.y, 1.0);
                    if (edge < 0.5 && (proj.x < -0.04 || proj.x > 1.04 || proj.y < -0.04 || proj.y > 1.04)) discard;
                    float oil = max(oilPatch(oilA), oilPatch(oilB));
                    if (oil < 0.04) discard;
                    vec3 reflected = texture2D(tReflect, uv).rgb;
                    /* Keep the oil sheen brighter than the slab, and let the mirror ride on top of it. */
                    reflected = reflected / (vec3(1.0) + reflected * 0.04);
                    reflected = reflected * 2.15 + vec3(0.10, 0.094, 0.082);
                    vec3 viewDir = normalize(eyePos - vWorldPos);
                    float fresnel = 0.70 + 0.30 * pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 1.15);
                    gl_FragColor = vec4(reflected * vec3(0.99, 0.97, 0.93), opacity * fresnel * oil * 0.92);
                }
            `,
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -4,
        })
    );
    floorReflect.rotation.x = -Math.PI / 2;
    floorReflect.position.y = 0.023;
    floorReflect.renderOrder = 8;
    scene.add(floorReflect);

    const floorReflectPlane = new THREE.Plane();
    const floorReflectNormal = new THREE.Vector3(0, 1, 0);
    const floorReflectWorld = new THREE.Vector3();
    const floorReflectView = new THREE.Vector3();
    const floorReflectTarget = new THREE.Vector3();
    const floorReflectClip = new THREE.Vector4();
    const floorReflectQ = new THREE.Vector4();
    const floorReflectRot = new THREE.Matrix4();

    function updateFloorReflection() {
        floorReflect.updateMatrixWorld(true);
        floorReflectWorld.setFromMatrixPosition(floorReflect.matrixWorld);
        floorReflectCamPos.setFromMatrixPosition(camera.matrixWorld);
        floorReflectRot.extractRotation(floorReflect.matrixWorld);
        floorReflectNormal.set(0, 0, 1).applyMatrix4(floorReflectRot);
        floorReflectView.subVectors(floorReflectWorld, floorReflectCamPos);
        if (floorReflectView.dot(floorReflectNormal) > 0) return;
        floorReflectView.reflect(floorReflectNormal).negate().add(floorReflectWorld);
        floorReflectRot.extractRotation(camera.matrixWorld);
        floorReflectLook.set(0, 0, -1).applyMatrix4(floorReflectRot).add(floorReflectCamPos);
        floorReflectTarget.subVectors(floorReflectWorld, floorReflectLook).reflect(floorReflectNormal).negate().add(floorReflectWorld);
        floorReflectCam.position.copy(floorReflectView);
        floorReflectCam.up.set(0, 1, 0).applyMatrix4(floorReflectRot).reflect(floorReflectNormal);
        floorReflectCam.lookAt(floorReflectTarget);
        floorReflectCam.far = camera.far;
        floorReflectCam.updateMatrixWorld(true);
        floorReflectCam.projectionMatrix.copy(camera.projectionMatrix);
        floorReflectMatrix.copy(floorReflectBias);
        floorReflectMatrix.multiply(floorReflectCam.projectionMatrix);
        floorReflectMatrix.multiply(floorReflectCam.matrixWorldInverse);
        floorReflectMatrix.multiply(floorReflect.matrixWorld);
        floorReflectPlane.setFromNormalAndCoplanarPoint(floorReflectNormal, floorReflectWorld);
        floorReflectPlane.applyMatrix4(floorReflectCam.matrixWorldInverse);
        floorReflectClip.set(floorReflectPlane.normal.x, floorReflectPlane.normal.y, floorReflectPlane.normal.z, floorReflectPlane.constant);
        const pm = floorReflectCam.projectionMatrix;
        floorReflectQ.x = (Math.sign(floorReflectClip.x) + pm.elements[8]) / pm.elements[0];
        floorReflectQ.y = (Math.sign(floorReflectClip.y) + pm.elements[9]) / pm.elements[5];
        floorReflectQ.z = -1;
        floorReflectQ.w = (1 + pm.elements[10]) / pm.elements[14];
        floorReflectClip.multiplyScalar(2 / floorReflectClip.dot(floorReflectQ));
        pm.elements[2] = floorReflectClip.x;
        pm.elements[6] = floorReflectClip.y;
        pm.elements[10] = floorReflectClip.z + 1;
        pm.elements[14] = floorReflectClip.w;
        floorReflect.visible = false;
        const prevTarget = renderer.getRenderTarget();
        const prevShadow = renderer.shadowMap.autoUpdate;
        const prevTone = renderer.toneMapping;
        renderer.shadowMap.autoUpdate = false;
        /* Keep the mirror linear; the bay composite tone-maps it once with the floor. */
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setRenderTarget(floorReflectRT);
        renderer.clear();
        renderer.render(scene, floorReflectCam);
        renderer.setRenderTarget(prevTarget);
        renderer.shadowMap.autoUpdate = prevShadow;
        renderer.toneMapping = prevTone;
        floorReflect.visible = true;
        floorReflectCamPos.copy(camera.position);
    }

    /* Subtle distant backdrop floor apron */
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x2a2825, roughness: 0.94, metalness: 0.0 });
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(240, 200), apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.01;
    scene.add(apron);

    /* Rear insulated bay wall closes the cutaway so the pale void no longer reads as unfinished space */
    const bayWall = new THREE.Mesh(new THREE.PlaneGeometry(96, 7.1), MAT.bayWall);
    bayWall.position.set(0, 3.52, -5.62);
    bayWall.receiveShadow = true;
    scene.add(bayWall);

    /* ---- Dynamic Line State in 3D ---- */
    let builtKey = '';
    let stationEntries = [];
    let dcsPlanes = [];
    let rollerInst = null;
    let rollerMatrices = [];
    let craneGroup = null;
    let lineHalfSpan = 18;
    let pickTargets = [];

    /* Reusable pool of sculpted 3D automotive BIW / subframe skillet carriers */
    const partGroup = new THREE.Group();
    scene.add(partGroup);
    const MAX_PARTS = 32;
    const partPool = [];
    function buildSkilletPart() {
        const g = new THREE.Group();
        /* Machined dark transfer skillet pallet */
        const skid = new THREE.Mesh(GEO.box, MAT.slateDark);
        skid.scale.set(0.92, 0.06, 0.80);
        skid.position.y = 0.03;
        skid.castShadow = true;
        g.add(skid);
        /* Merged Automotive BIW / EV Skateboard Unibody Floorpan & Progressive Upper Greenhouse */
        const body = new THREE.Group();
        body.position.y = 0.07;
        const lower = new THREE.Mesh(BIW_LOWER_GEO, MAT.skuA);
        lower.castShadow = true;
        body.add(lower);
        const upper = new THREE.Mesh(BIW_UPPER_GEO, MAT.skuA);
        upper.castShadow = true;
        body.add(upper);
        const panel = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.skuA);
        panel.castShadow = true;
        panel.position.y = 0.07;
        panel.visible = false;
        /* Thin press-oil film on the stamped skin, riding with the blank */
        const panelFilm = new THREE.Mesh(GEO.plane, MAT.panelFilm);
        panelFilm.rotation.x = -Math.PI / 2;
        panelFilm.position.set(-0.04, 0.026, 0.01);
        panelFilm.scale.set(0.56, 0.34, 1);
        panelFilm.renderOrder = 4;
        panelFilm.visible = false;
        panel.add(panelFilm);
        const holes = new THREE.Mesh(HOLE_BLANK_GEO, MAT.panelHole);
        holes.position.y = 0.07;
        holes.visible = false;
        g.add(body);
        g.add(panel);
        g.add(holes);
        g.userData = { body, lower, upper, panel, holes, skid, meshes: [lower, upper] };
        g.visible = false;
        partGroup.add(g);
        return g;
    }
    for (let i = 0; i < MAX_PARTS; i++) partPool.push(buildSkilletPart());
    function dressConveyorPart(p, index, prog, mat, scale, framed) {
        const formed = formedUntilFramed(index);
        p.userData.panel.visible = formed;
        p.userData.body.visible = !formed;
        if (p.userData.holes) p.userData.holes.visible = formed;
        if (formed) {
            p.userData.panel.geometry = panelGeoFor(prog || 'DOCK');
            p.userData.panel.material = MAT.panelOil;
            const panelScale = scale * PART_SCALE;
            p.userData.panel.scale.set(panelScale, panelScale, panelScale);
            p.userData.panel.rotation.set(0, 0, 0);
            p.userData.panel.position.y = 0;
            if (p.userData.holes) {
                p.userData.holes.geometry = holeGeoFor(prog || 'DOCK');
                p.userData.holes.scale.set(panelScale, panelScale, panelScale);
                p.userData.holes.rotation.set(0, 0, 0);
                p.userData.holes.position.y = 0;
            }
            p.userData.upper.visible = false;
            p.userData.lower.visible = false;
        } else {
            p.userData.panel.rotation.set(0, 0, 0);
            p.userData.panel.position.y = 0.07;
            if (p.userData.holes) {
                p.userData.holes.rotation.set(0, 0, 0);
                p.userData.holes.position.y = 0.07;
            }
            p.userData.lower.visible = true;
            p.userData.body.scale.set(scale, scale, scale);
            p.userData.upper.visible = !!framed;
            p.userData.lower.geometry = index >= 4 ? BIW_LOWER_SPATTER_GEO : BIW_LOWER_GEO;
            p.userData.lower.material = mat;
            p.userData.upper.material = mat;
        }
    }

    /* ---- Physics-Driven Process Pools (Sparks w/ Gravity & Bounce, Extraction Smoke, Cooling Kerf Trail = 3 Draw Calls!) ---- */
    const MAX_SPARKS = 160;
    const SPARK_GEO = new THREE.BoxGeometry(1, 1, 1);
    SPARK_GEO.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(SPARK_GEO.attributes.position.count * 3).fill(1), 3));
    const sparkInst = new THREE.InstancedMesh(SPARK_GEO, MAT.spark, MAX_SPARKS);
    sparkInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    sparkInst.frustumCulled = false;
    const sparkPool = [];
    const _cTmp = new THREE.Color();
    for (let s = 0; s < MAX_SPARKS; s++) {
        sparkPool.push({ alive: false, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.5, kind: 0 });
        sparkInst.setColorAt(s, _cTmp.setHex(0xffd066));
    }
    sparkInst.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(sparkInst);
    let sparkCursor = 0;

    function spawnSpark(x, y, z, vx, vy, vz, life, kind) {
        const sp = sparkPool[sparkCursor];
        sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
        sp.alive = true; sp.x = x; sp.y = y; sp.z = z;
        sp.vx = vx; sp.vy = vy; sp.vz = vz;
        sp.age = 0; sp.life = life; sp.kind = kind; // 0=laser amber, 1=plasma cyan-white, 2=weld spatter
    }

    /* Falling weld spatter, large enough to read beside the short core */
    const MAX_WELD_DROPS = 32;
    const weldDropMat = new THREE.MeshBasicMaterial({ color: 0xfff1c2, toneMapped: false, depthWrite: false, depthTest: false });
    const weldDropInst = new THREE.InstancedMesh(GEO.sphere, weldDropMat, MAX_WELD_DROPS);
    weldDropInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    weldDropInst.frustumCulled = false;
    weldDropInst.renderOrder = 12;
    const weldDrops = [];
    for (let d = 0; d < MAX_WELD_DROPS; d++) {
        weldDrops.push({ alive: false, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.6 });
        weldDropInst.setMatrixAt(d, new THREE.Matrix4().makeScale(0, 0, 0));
    }
    scene.add(weldDropInst);
    let weldDropCursor = 0;
    function spawnWeldDrop(x, y, z) {
        const d = weldDrops[weldDropCursor];
        weldDropCursor = (weldDropCursor + 1) % MAX_WELD_DROPS;
        const ang = Math.random() * Math.PI * 2;
        const spd = 0.18 + Math.random() * 0.42;
        d.alive = true;
        d.x = x + Math.cos(ang) * 0.02;
        d.y = y;
        d.z = z + Math.sin(ang) * 0.02;
        d.vx = Math.cos(ang) * spd;
        d.vy = -0.55 - Math.random() * 0.55;
        d.vz = Math.sin(ang) * spd;
        d.age = 0;
        d.life = 0.48 + Math.random() * 0.18;
    }

    const MAX_SMOKE = 54;
    const smokeInst = new THREE.InstancedMesh(GEO.plane, MAT.smoke, MAX_SMOKE);
    smokeInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    smokeInst.frustumCulled = false;
    const smokePool = [];
    for (let s = 0; s < MAX_SMOKE; s++) {
        smokePool.push({ alive: false, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, hx: 0, hy: 3.3, hz: 0.5, age: 0, life: 1.6, sz: 0.25 });
    }
    scene.add(smokeInst);
    let smokeCursor = 0;

    function spawnSmoke(x, y, z, hx, hy, hz) {
        const sm = smokePool[smokeCursor];
        smokeCursor = (smokeCursor + 1) % MAX_SMOKE;
        sm.alive = true; sm.x = x; sm.y = y; sm.z = z;
        sm.vx = (Math.random() - 0.5) * 0.14;
        sm.vy = 0.65 + Math.random() * 0.35;
        sm.vz = (Math.random() - 0.5) * 0.14;
        sm.hx = hx; sm.hy = hy; sm.hz = hz;
        sm.age = 0; sm.life = 1.45 + Math.random() * 0.65;
        sm.sz = 0.14 + Math.random() * 0.10;
    }

    const MAX_KERFS = 48;
    const kerfTrailInst = new THREE.InstancedMesh(SPARK_GEO, MAT.kerfTrail, MAX_KERFS);
    kerfTrailInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    kerfTrailInst.frustumCulled = false;
    const kerfPool = [];
    for (let k = 0; k < MAX_KERFS; k++) {
        kerfPool.push({ alive: false, x: 0, y: -10, z: 0, age: 0, life: 1.35, kind: 0 });
        kerfTrailInst.setColorAt(k, _cTmp.setHex(0xffa442));
    }
    kerfTrailInst.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(kerfTrailInst);
    let kerfCursor = 0;

    function spawnKerfGlow(x, y, z, kind) {
        const kf = kerfPool[kerfCursor];
        kerfCursor = (kerfCursor + 1) % MAX_KERFS;
        kf.alive = true; kf.x = x; kf.y = y; kf.z = z;
        kf.age = 0; kf.life = 1.25 + Math.random() * 0.45; kf.kind = kind;
    }

    /* Autonomous Mobile Robot (AMR / AGV) logistics fleet & overhead Andon scoreboard state */
    let amrFleet = [];
    let detailLodGroup = null;
    let enclosureCapGroup = null;
    let infeedParts = [];
    let cellFlowBlank = null;
    let cellFlowDoor = null;
    let cellFlowHood = null;
    let cellFlowFender = null;
    let cellFlowFilm = null;
    let cellFlowOil = null;
    let hazeInst = null;
    let beltMesh = null;
    let beltSkin = null;
    let beltCleatInst = null;
    let beltCleatX = [];
    let stopInst = null;
    let stopCapInst = null;
    let cellFlowHoles = null;
    let cellFlowHoleDoor = null;
    let cellFlowHoleHood = null;
    let cellFlowHoleFender = null;
    let paintMistWorld = null;
    let guardPolyInst = null;
    let rearPanelInst = null;
    let cellFlowPack = null;
    let locatorInst = null;
    let robotAoInst = null;
    let stackWashInst = null;
    let wetSheenInst = null;
    let robotSheenInst = null;
    let andonBoardTex = null, andonBoardCtx = null, lastAndonTick = -9;

    /* Scratch objects (zero per-frame allocations) */
    const _m4 = new THREE.Matrix4();
    const _v3 = new THREE.Vector3();
    const _v3b = new THREE.Vector3();
    const _q = new THREE.Quaternion();
    const _eu = new THREE.Euler();
    const _s = new THREE.Vector3();
    const _zAxis = new THREE.Vector3(0, 0, 1);
    const _yAxis = new THREE.Vector3(0, 1, 0);
    const _v3c = new THREE.Vector3();
    const _washCol = new THREE.Color();
    const _ikNoz = new THREE.Vector3();
    const _ikJoint = new THREE.Vector3();
    const _ikAxis = new THREE.Vector3();
    const _ikA = new THREE.Vector3();
    const _ikB = new THREE.Vector3();
    const _ikCross = new THREE.Vector3();

    function laserNozzleWorld(rb, out) {
        out.copy(rb.toolA.tcp);
        rb.toolA.group.localToWorld(out);
        return out;
    }

    function paintNozzleWorld(rb, out) {
        const tool = (rb.activeTool === 'B' && rb.toolB) ? rb.toolB : rb.toolA;
        out.copy(tool.tcp);
        tool.group.localToWorld(out);
        return out;
    }

    /* Overhead laser: walk the nozzle to a hover just above the cut so the beam leaves the head. */
    function aimOverheadLaser(rb, tx, ty, tz) {
        const joints = [rb.j5Pivot, rb.j4Pivot, rb.j3Pivot, rb.j2Pivot, rb.j1Pivot];
        const axes = ['z', 'y', 'z', 'z', 'y'];
        for (let iter = 0; iter < 16; iter++) {
            for (let ji = 0; ji < joints.length; ji++) {
                const pivot = joints[ji];
                rb.root.updateMatrixWorld(true);
                laserNozzleWorld(rb, _ikNoz);
                pivot.getWorldPosition(_ikJoint);
                if (axes[ji] === 'y') _ikAxis.set(0, 1, 0);
                else _ikAxis.set(0, 0, 1);
                _ikAxis.transformDirection(pivot.matrixWorld).normalize();
                _ikA.subVectors(_ikNoz, _ikJoint);
                _ikB.set(tx - _ikJoint.x, ty - _ikJoint.y, tz - _ikJoint.z);
                _ikA.addScaledVector(_ikAxis, -_ikA.dot(_ikAxis));
                _ikB.addScaledVector(_ikAxis, -_ikB.dot(_ikAxis));
                if (_ikA.lengthSq() < 1e-8 || _ikB.lengthSq() < 1e-8) continue;
                _ikA.normalize();
                _ikB.normalize();
                const cross = _ikCross.crossVectors(_ikA, _ikB).dot(_ikAxis);
                const dot = Math.max(-1, Math.min(1, _ikA.dot(_ikB)));
                const ang = Math.max(-0.28, Math.min(0.28, Math.atan2(cross, dot)));
                if (axes[ji] === 'y') pivot.rotation.y += ang;
                else pivot.rotation.z += ang;
            }
        }
        rb.root.updateMatrixWorld(true);
    }

    /* Paint bell: same joint walk, aimed at a hover just above the panel. */
    function aimPaintBell(rb, tx, ty, tz) {
        const joints = [rb.j5Pivot, rb.j4Pivot, rb.j3Pivot, rb.j2Pivot, rb.j1Pivot];
        const axes = ['z', 'y', 'z', 'z', 'y'];
        for (let iter = 0; iter < 14; iter++) {
            for (let ji = 0; ji < joints.length; ji++) {
                const pivot = joints[ji];
                rb.root.updateMatrixWorld(true);
                paintNozzleWorld(rb, _ikNoz);
                pivot.getWorldPosition(_ikJoint);
                if (axes[ji] === 'y') _ikAxis.set(0, 1, 0);
                else _ikAxis.set(0, 0, 1);
                _ikAxis.transformDirection(pivot.matrixWorld).normalize();
                _ikA.subVectors(_ikNoz, _ikJoint);
                _ikB.set(tx - _ikJoint.x, ty - _ikJoint.y, tz - _ikJoint.z);
                _ikA.addScaledVector(_ikAxis, -_ikA.dot(_ikAxis));
                _ikB.addScaledVector(_ikAxis, -_ikB.dot(_ikAxis));
                if (_ikA.lengthSq() < 1e-8 || _ikB.lengthSq() < 1e-8) continue;
                _ikA.normalize();
                _ikB.normalize();
                const cross = _ikCross.crossVectors(_ikA, _ikB).dot(_ikAxis);
                const dot = Math.max(-1, Math.min(1, _ikA.dot(_ikB)));
                const ang = Math.max(-0.32, Math.min(0.32, Math.atan2(cross, dot)));
                if (axes[ji] === 'y') pivot.rotation.y += ang;
                else pivot.rotation.z += ang;
            }
        }
        rb.root.updateMatrixWorld(true);
    }

    /* ---- Build Reusable Merged 3D EOAT Assembly + Process Effect Node ---- */
    function buildEoatMesh(kind) {
        const g = new THREE.Group();
        let fxMesh = null, kerfMesh = null, heldMesh = null, weldJaw = null;
        let cupMesh = null, jawL = null, jawR = null;
        const tcp = new THREE.Vector3(0, 0.28, 0);
        const addM = (geo, mat) => {
            const m = new THREE.Mesh(geo, mat);
            m.castShadow = true;
            g.add(m);
            return m;
        };

        if (kind === 'vacuumSpider') {
            addM(EOAT_GEOS.vacuumSpider.frame, MAT.steelDark);
            cupMesh = addM(EOAT_GEOS.vacuumSpider.cups, MAT.cupRubber);
            heldMesh = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.panelSteel);
            heldMesh.scale.set(1.32, 1.32, 1.32);
            heldMesh.rotation.set(0, 0, 0);
            heldMesh.position.set(0, 0.26, 0);
            heldMesh.visible = false;
            heldMesh.userData.base = heldMesh.position.clone();
            heldMesh.add(new THREE.Mesh(STAMPED_HOLE_GEO, MAT.panelHole));
            g.add(heldMesh);
        } else if (kind === 'jawGripper') {
            addM(EOAT_GEOS.jawGripper.body, MAT.steelDark);
            jawL = new THREE.Mesh(GEO.box, MAT.steel);
            jawR = new THREE.Mesh(GEO.box, MAT.steel);
            jawL.scale.set(0.055, 0.26, 0.09);
            jawR.scale.set(0.055, 0.26, 0.09);
            jawL.position.set(-0.16, 0.24, 0);
            jawR.position.set(0.16, 0.24, 0);
            g.add(jawL, jawR);
            heldMesh = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.panelSteel);
            heldMesh.scale.set(1.28, 1.28, 1.28);
            heldMesh.rotation.set(0, 0, 0);
            heldMesh.position.set(0, 0.28, 0);
            heldMesh.visible = false;
            heldMesh.userData.base = heldMesh.position.clone();
            heldMesh.add(new THREE.Mesh(STAMPED_HOLE_GEO, MAT.panelHole));
            g.add(heldMesh);
        } else if (kind === 'plasma') {
            addM(EOAT_GEOS.plasma.body, MAT.slateDark);
            addM(EOAT_GEOS.plasma.tip, MAT.copper);
            tcp.set(0, 0.38, 0);
            fxMesh = new THREE.Mesh(GEO.cylLow, MAT.plasmaArc);
            fxMesh.scale.set(0.036, 0.34, 0.036);
            fxMesh.position.set(0, 0.52, 0);
            fxMesh.visible = false;
            g.add(fxMesh);
            kerfMesh = new THREE.Mesh(GEO.box, MAT.plasmaKerf);
            kerfMesh.scale.set(0.24, 0.025, 0.035);
            kerfMesh.position.set(0, 0.68, 0);
            kerfMesh.visible = false;
            g.add(kerfMesh);
            heldMesh = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.panelSteel);
            heldMesh.scale.set(1.26, 1.26, 1.26);
            heldMesh.rotation.set(0, 0, 0);
            heldMesh.position.set(0, 0.22, 0);
            heldMesh.visible = false;
            heldMesh.userData.base = heldMesh.position.clone();
            heldMesh.add(new THREE.Mesh(STAMPED_HOLE_GEO, MAT.panelHole));
            g.add(heldMesh);
        } else if (kind === 'hemRoller') {
            addM(EOAT_GEOS.hemRoller.body, MAT.steel);
            fxMesh = new THREE.Mesh(GEO.ring, MAT.lampDer);
            fxMesh.scale.set(0.14, 0.14, 0.14);
            fxMesh.rotation.x = Math.PI / 2;
            fxMesh.position.set(0, 0.30, 0);
            fxMesh.visible = false;
            g.add(fxMesh);
            heldMesh = new THREE.Mesh(STAMPED_BLANK_GEO, MAT.panelSteel);
            heldMesh.scale.set(1.24, 1.24, 1.24);
            heldMesh.rotation.set(0, 0, 0);
            heldMesh.position.set(0, 0.20, 0);
            heldMesh.visible = false;
            heldMesh.userData.base = heldMesh.position.clone();
            heldMesh.add(new THREE.Mesh(STAMPED_HOLE_GEO, MAT.panelHole));
            g.add(heldMesh);
        } else if (kind === 'fiberLaser') {
            addM(EOAT_GEOS.fiberLaser.body, MAT.cabinet);
            addM(EOAT_GEOS.fiberLaser.tip, MAT.copper);
            tcp.set(0, 0.40, 0);
            fxMesh = new THREE.Mesh(GEO.cylLow, MAT.laserBeam);
            fxMesh.scale.set(0.022, 0.56, 0.022);
            fxMesh.position.set(0, 0.64, 0);
            fxMesh.visible = false;
            g.add(fxMesh);
            kerfMesh = new THREE.Mesh(GEO.sphere, MAT.plasmaKerf);
            kerfMesh.scale.set(0.11, 0.05, 0.11);
            kerfMesh.position.set(0, 0.91, 0);
            kerfMesh.visible = false;
            g.add(kerfMesh);
        } else if (kind === 'servoSpot') {
            addM(EOAT_GEOS.servoSpot.frame, MAT.slate);
            addM(EOAT_GEOS.servoSpot.copper, MAT.copper);
            /* Moving servo spot-weld upper copper electrode plunger (animates squeeze + dwell!) */
            weldJaw = new THREE.Mesh(GEO.cylLow, MAT.copper);
            weldJaw.scale.set(0.042, 0.14, 0.042);
            weldJaw.position.set(0.20, 0.12, 0);
            g.add(weldJaw);
            tcp.set(0.20, 0.18, 0);
            fxMesh = new THREE.Mesh(GEO.sphere, MAT.arcGlow);
            fxMesh.scale.set(0.16, 0.16, 0.16);
            fxMesh.position.copy(tcp);
            fxMesh.visible = false;
            g.add(fxMesh);
        } else if (kind === 'galvoLaser') {
            addM(EOAT_GEOS.galvoLaser.body, MAT.slateDark);
            addM(EOAT_GEOS.galvoLaser.lens, MAT.chrome);
            tcp.set(0.08, 0.34, 0);
            fxMesh = new THREE.Mesh(GEO.cylLow, MAT.galvoBeam);
            fxMesh.scale.set(0.018, 0.72, 0.018);
            fxMesh.position.set(0.08, 0.64, 0);
            fxMesh.visible = false;
            g.add(fxMesh);
            kerfMesh = new THREE.Mesh(GEO.sphere, MAT.arcGlow);
            kerfMesh.scale.set(0.10, 0.10, 0.10);
            kerfMesh.position.set(0.08, 0.96, 0);
            kerfMesh.visible = false;
            g.add(kerfMesh);
        } else if (kind === 'nutrunner') {
            addM(EOAT_GEOS.nutrunner.body, MAT.steelDark);
            addM(EOAT_GEOS.nutrunner.sockets, MAT.alumMach);
            fxMesh = new THREE.Mesh(GEO.ring, MAT.lampRun);
            fxMesh.scale.set(0.16, 0.16, 0.16);
            fxMesh.rotation.x = Math.PI / 2;
            fxMesh.position.set(0, 0.42, 0);
            fxMesh.visible = false;
            g.add(fxMesh);
            heldMesh = new THREE.Mesh(GEO.cylLow, MAT.alumMach);
            heldMesh.scale.set(0.042, 0.085, 0.042);
            heldMesh.position.set(0, 0.50, 0);
            heldMesh.visible = false;
            g.add(heldMesh);
        } else if (kind === 'sprRiveter') {
            addM(EOAT_GEOS.sprRiveter.body, MAT.slate);
            addM(EOAT_GEOS.sprRiveter.die, MAT.steel);
            fxMesh = new THREE.Mesh(GEO.ring, MAT.lampDer);
            fxMesh.scale.set(0.13, 0.13, 0.13);
            fxMesh.rotation.x = Math.PI / 2;
            fxMesh.position.set(0.14, 0.18, 0);
            fxMesh.visible = false;
            g.add(fxMesh);
        } else if (kind === 'sealer') {
            addM(EOAT_GEOS.sealer.body, MAT.toteBin);
            addM(EOAT_GEOS.sealer.nozzle, MAT.alumMach);
            fxMesh = new THREE.Mesh(GEO.cylLow, MAT.sealerGlow);
            fxMesh.scale.set(0.025, 0.24, 0.025);
            fxMesh.position.set(0, 0.52, 0);
            fxMesh.visible = false;
            g.add(fxMesh);
        } else if (kind === 'ecobell') {
            addM(EOAT_GEOS.ecobell.body, MAT.steel);
            addM(EOAT_GEOS.ecobell.bell, MAT.alumMach);
            fxMesh = new THREE.Group();
            for (let puff = 0; puff < 7; puff++) {
                const t = puff / 6;
                const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: MIST_TEX, color: 0xc5d2da, transparent: true, opacity: 0.42 + t * 0.16, depthWrite: false, depthTest: false }));
                mist.position.set((puff % 2 ? 0.016 : -0.012) * t, 0.08 + t * 0.34, 0.006 * (puff % 3 - 1));
                mist.scale.set(0.05 + t * 0.09, 0.045 + t * 0.08, 1);
                mist.renderOrder = 8;
                fxMesh.add(mist);
            }
            fxMesh.position.set(0, 0.18, 0);
            fxMesh.visible = false;
            g.add(fxMesh);
        } else if (kind === 'visionScan') {
            addM(EOAT_GEOS.visionScan.body, MAT.slateDark);
            addM(EOAT_GEOS.visionScan.lens, MAT.screen);
            fxMesh = new THREE.Mesh(GEO.cone, MAT.scanBeam);
            fxMesh.scale.set(0.46, 0.52, 0.22);
            fxMesh.position.set(0, 0.42, 0);
            fxMesh.rotation.x = Math.PI;
            fxMesh.visible = false;
            g.add(fxMesh);
        } else if (kind === 'ultrasonic') {
            addM(EOAT_GEOS.ultrasonic.body, MAT.slate);
            addM(EOAT_GEOS.ultrasonic.tip, MAT.chrome);
            fxMesh = new THREE.Mesh(GEO.ring, MAT.scanBeam);
            fxMesh.scale.set(0.20, 0.20, 0.20);
            fxMesh.rotation.x = Math.PI / 2;
            fxMesh.position.set(0, 0.38, 0);
            fxMesh.visible = false;
            g.add(fxMesh);
        } else {
            addM(EOAT_GEOS.forkPack.body, MAT.steel);
            heldMesh = new THREE.Mesh(BIW_LOWER_SPATTER_GEO, MAT.skuCoat);
            heldMesh.scale.set(0.72, 0.72, 0.72);
            heldMesh.position.set(0, 0.32, 0);
            heldMesh.visible = false;
            heldMesh.userData.base = heldMesh.position.clone();
            g.add(heldMesh);
        }
        return { group: g, fxMesh, kerfMesh, heldMesh, weldJaw, cupMesh, jawL, jawR, tcp, kind };
    }

