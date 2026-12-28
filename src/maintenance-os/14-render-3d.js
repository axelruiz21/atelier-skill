(async function initMaintenance3D() {
    const container = document.getElementById('canvas-container');
    const stage3d = document.getElementById('stage3d');
    const webglCanvas = document.getElementById('webgl3d');
    const labelsHost = document.getElementById('labels3d');
    const switch3dBtn = document.getElementById('switch3dFrom2dBtn');
    const btnMode3d = document.getElementById('btnMode3d');
    const btnMode2d = document.getElementById('btnMode2d');
    const btnOrbit3d = document.getElementById('btnOrbit3d');
    const btnInspectRobot = document.getElementById('btnInspectRobot');
    const btnHqFx = document.getElementById('btnHqFx');
    const specCard = document.getElementById('robotSpecCard');
    const rscEyebrow = document.getElementById('rscEyebrow');
    const rscModel = document.getElementById('rscModel');
    const rscPayload = document.getElementById('rscPayload');
    const rscReach = document.getElementById('rscReach');
    const rscAxes = document.getElementById('rscAxes');
    const rscRepeat = document.getElementById('rscRepeat');
    const rscMass = document.getElementById('rscMass');
    const rscFlange = document.getElementById('rscFlange');
    const rscSig = document.getElementById('rscSig');
    const rscJoints = document.getElementById('rscJoints');
    const rscClose = document.getElementById('rscClose');
    const hudStat = document.getElementById('hud3dStat');
    const hudFocus = document.getElementById('hud3dFocus');
    const oeeBadge = document.getElementById('oeeBadge');
    if (!container || !stage3d || !webglCanvas) return;

    /* Check WebGL availability cleanly before importing Three.js; fallback to 2D silently */
    let hasWebGL = false;
    try {
        const probe = document.createElement('canvas');
        hasWebGL = !!(probe.getContext('webgl2') || probe.getContext('webgl'));
    } catch (_) { hasWebGL = false; }
    if (!hasWebGL) {
        if (switch3dBtn) switch3dBtn.style.display = 'none';
        return;
    }

    let THREE;
    try {
        THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js');
    } catch (_) {
        if (switch3dBtn) switch3dBtn.style.display = 'none';
        return;
    }

    const B = window.__maintBridge;
    if (!B) return;

    const isMobile = () => window.innerWidth <= 680;
    const CELL_PITCH = 3.6;
    const CONV_Z = 0.72;
    const CONV_Y = 0.76;
    /* Belt surface speed matches a part crossing one cell in TRANSIT_TIME. */
    const BELT_SPEED = CELL_PITCH / TRANSIT_TIME;
    const BELT_SEAT = CONV_Y + 0.017;
    const NEST_SEAT = 0.923;
    const PART_SCALE = 1.24;
    const ROB_Z = -0.96;
    const CAB_Z = -2.52;

    /* ---- Renderer & Scene ---- */
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({
            canvas: webglCanvas,
            antialias: !isMobile(),
            powerPreference: 'high-performance',
            alpha: false,
            preserveDrawingBuffer: false,
        });
    } catch (_) {
        if (switch3dBtn) switch3dBtn.style.display = 'none';
        return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.AgXToneMapping !== undefined ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.90;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    /* Quality tier auto-detection: mobile uses lean baked AO & crisp shadows; desktop enables HQ SSAO + Bloom + DoF */
    const USE_PHYS = !isMobile();
    let hqEnabled = !isMobile();
    if (btnHqFx) {
        btnHqFx.classList.toggle('is-on', hqEnabled);
        btnHqFx.setAttribute('aria-pressed', hqEnabled ? 'true' : 'false');
    }

    const scene = new THREE.Scene();
    const BG_COL = 0xe4dfd6;
    scene.background = new THREE.Color(BG_COL);
    scene.fog = new THREE.FogExp2(0xd5d0c6, 0.0165);

    const camera = new THREE.PerspectiveCamera(36, 1960 / 1260, 0.15, 150);

    /* ---- Physically Based High-Bay Factory Lighting (Cooler 5600K LED + Skylight Bounce + Soft PCF Shadows) ---- */
    const hemi = new THREE.HemisphereLight(0xeef3f8, 0x8f8a80, 0.48);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff6e8, 2.05);
    sun.position.set(14, 28, 16);
    sun.castShadow = true;
    const shSize = isMobile() ? 1024 : 2048;
    sun.shadow.mapSize.set(shSize, shSize);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 76;
    sun.shadow.camera.left = -25;
    sun.shadow.camera.right = 25;
    sun.shadow.camera.top = 13;
    sun.shadow.camera.bottom = -13;
    sun.shadow.bias = -0.00028;
    sun.shadow.normalBias = 0.014;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xd5e4f4, 1.15);
    rim.position.set(-10, 8.5, -16);
    scene.add(rim);
    const rimWarm = new THREE.DirectionalLight(0xffe2c4, 0.38);
    rimWarm.position.set(16, 6.2, 11);
    scene.add(rimWarm);

    /* Dynamic Weld & Plasma Arc Flicker PointLights casting live light onto robot arms, BIW steel & epoxy floor! */
    const flashPlasma = new THREE.PointLight(0x88f2ff, 0, 2.4, 2.1);
    const flashWeld   = new THREE.PointLight(0xffbd66, 0, 2.2, 2.1);
    const flashLaser  = new THREE.PointLight(0xffe7a0, 0, 2.3, 2.1);
    const flashPaint  = new THREE.PointLight(0xd5dde4, 0, 2.0, 2.2);
    const flashMetro  = new THREE.PointLight(0x7eb4d4, 0, 8.6, 1.7);
    scene.add(flashPlasma, flashWeld, flashLaser, flashPaint, flashMetro);

    /* High-Bay Factory PMREM Studio Environment Map (Linear 5600K LED High-Bay Strips + Skylight & Floor Bounce) */
    try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color(0xdcd9d1);
        /* Six linear 5600K LED high-bay light fixtures overhead for realistic specular streaks on clearcoat & brushed steel */
        const ledMat = new THREE.MeshBasicMaterial({ color: 0xf4f9ff, side: THREE.DoubleSide });
        for (let lx = -10; lx <= 10; lx += 4) {
            const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 14), ledMat);
            strip.position.set(lx, 7.2, 0);
            strip.rotation.x = Math.PI / 2;
            envScene.add(strip);
        }
        /* Warm clerestory skylight bounce band along front bay wall */
        const warmKey = new THREE.Mesh(
            new THREE.PlaneGeometry(16, 4.5),
            new THREE.MeshBasicMaterial({ color: 0xfff3de, side: THREE.DoubleSide })
        );
        warmKey.position.set(4, 4.2, 9); warmKey.lookAt(0, 0, 0);
        envScene.add(warmKey);
        /* Cool industrial daylight fill from north bay */
        const coolBounce = new THREE.Mesh(
            new THREE.PlaneGeometry(16, 5),
            new THREE.MeshBasicMaterial({ color: 0xbfd1e4, side: THREE.DoubleSide })
        );
        coolBounce.position.set(-6, 3.2, -8); coolBounce.lookAt(0, 0, 0);
        envScene.add(coolBounce);
        /* Sealed epoxy concrete floor bounce */
        const floorBounce = new THREE.Mesh(
            new THREE.PlaneGeometry(24, 24),
            new THREE.MeshBasicMaterial({ color: 0xb6b0a4, side: THREE.DoubleSide })
        );
        floorBounce.position.set(0, -4, 0); floorBounce.rotation.x = -Math.PI / 2;
        envScene.add(floorBounce);
        scene.environment = pmrem.fromScene(envScene, 0.028).texture;
        if ('environmentIntensity' in scene) scene.environmentIntensity = 0.48;
        pmrem.dispose();
    } catch (_) {}

    /* ---- Desktop-Only Custom WebGL2 Multi-Pass Post-Processing (Depth SSAO + Subtle Emissive Bloom + Cinematic DoF) ---- */
    const postFx = (() => {
        const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const quadGeo = new THREE.PlaneGeometry(2, 2);
        let rtScene = null, rtBloomA = null, rtBloomB = null, pw = 0, ph = 0;

        const bloomExtractMat = new THREE.ShaderMaterial({
            uniforms: { tDiffuse: { value: null }, uThresh: { value: 1.48 } },
            vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
            fragmentShader: `
                uniform sampler2D tDiffuse; uniform float uThresh; varying vec2 vUv;
                void main(){
                    vec3 c = texture2D(tDiffuse, vUv).rgb;
                    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
                    float k = smoothstep(uThresh, uThresh + 0.35, l);
                    gl_FragColor = vec4(min(c * k, vec3(2.2)), 1.0);
                }`,
            depthTest: false, depthWrite: false, toneMapped: false,
        });

        const blurMat = new THREE.ShaderMaterial({
            uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uRes: { value: new THREE.Vector2(1, 1) } },
            vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
            fragmentShader: `
                uniform sampler2D tDiffuse; uniform vec2 uDir; uniform vec2 uRes; varying vec2 vUv;
                void main(){
                    vec2 stepUv = uDir / uRes;
                    vec3 s = texture2D(tDiffuse, vUv).rgb * 0.227027;
                    s += (texture2D(tDiffuse, vUv + stepUv * 1.3846).rgb + texture2D(tDiffuse, vUv - stepUv * 1.3846).rgb) * 0.316216;
                    s += (texture2D(tDiffuse, vUv + stepUv * 3.2308).rgb + texture2D(tDiffuse, vUv - stepUv * 3.2308).rgb) * 0.070270;
                    gl_FragColor = vec4(s, 1.0);
                }`,
            depthTest: false, depthWrite: false, toneMapped: false,
        });

        const compMat = new THREE.ShaderMaterial({
            uniforms: {
                tDiffuse: { value: null },
                tDepth:   { value: null },
                tBloom:   { value: null },
                uRes:     { value: new THREE.Vector2(1, 1) },
                uNear:    { value: 0.15 },
                uFar:     { value: 150.0 },
                uAoAmt:   { value: 0.24 },
                uBloomAmt:{ value: 0.08 },
                uDofAmt:  { value: 0.0 },
                uFocusZ:  { value: 7.5 },
            },
            vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
            fragmentShader: `
                uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform sampler2D tBloom;
                uniform vec2 uRes; uniform float uNear; uniform float uFar;
                uniform float uAoAmt; uniform float uBloomAmt; uniform float uDofAmt; uniform float uFocusZ;
                varying vec2 vUv;
                float linDepth(vec2 uv){
                    float z = texture2D(tDepth, clamp(uv, 0.001, 0.999)).x;
                    float ndc = z * 2.0 - 1.0;
                    return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - ndc * (uFar - uNear)));
                }
                void main(){
                    vec2 px = 1.0 / uRes;
                    vec3 col = texture2D(tDiffuse, vUv).rgb;
                    float d0 = linDepth(vUv);

                    /* Optional Cinematic Depth of Field (CoC-weighted 8-tap disc blur) */
                    if (uDofAmt > 0.01) {
                        float coc = clamp(abs(d0 - uFocusZ) / max(3.5, uFocusZ * 0.65), 0.0, 1.0) * uDofAmt * 3.6;
                        if (coc > 0.25) {
                            vec3 acc = col * 0.20;
                            float wsum = 0.20;
                            for (int i = 0; i < 8; i++) {
                                float ang = float(i) * 0.785398 + 0.3;
                                vec2 off = vec2(cos(ang), sin(ang)) * px * coc;
                                acc += texture2D(tDiffuse, clamp(vUv + off, 0.001, 0.999)).rgb * 0.10;
                                wsum += 0.10;
                            }
                            col = acc / wsum;
                        }
                    }

                    /* Screen-Space Ambient Occlusion (8-tap depth-horizon crease darkening, distance-faded) */
                    float ao = 1.0;
                    if (uAoAmt > 0.01 && d0 < 48.0) {
                        float occ = 0.0;
                        float rad = clamp(18.0 / max(1.8, d0), 2.0, 7.5);
                        for (int i = 0; i < 8; i++) {
                            float ang = float(i) * 0.785398 + fract(sin(dot(vUv * 400.0, vec2(12.9898,78.233))) * 43758.5453) * 0.6;
                            vec2 off = vec2(cos(ang), sin(ang)) * px * rad;
                            float ds = linDepth(vUv + off);
                            float diff = d0 - ds;
                            if (diff > 0.035 && diff < 1.15) {
                                occ += smoothstep(0.035, 0.42, diff) * (1.0 - smoothstep(0.55, 1.15, diff));
                            }
                        }
                        float distFade = 1.0 - smoothstep(26.0, 48.0, d0);
                        ao = 1.0 - clamp((occ / 8.0) * uAoAmt * 1.85 * distFade, 0.0, 0.34);
                    }

                    vec3 bloom = texture2D(tBloom, vUv).rgb * uBloomAmt;
                    float vig = 1.0 - uDofAmt * 0.14 * dot(vUv - 0.5, vUv - 0.5) * 2.2;
                    gl_FragColor = vec4((col * ao + bloom) * vig, 1.0);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
            depthTest: false, depthWrite: false, toneMapped: true,
        });

        const sExt = new THREE.Scene(); sExt.add(new THREE.Mesh(quadGeo, bloomExtractMat));
        const sBlr = new THREE.Scene(); sBlr.add(new THREE.Mesh(quadGeo, blurMat));
        const sCmp = new THREE.Scene(); sCmp.add(new THREE.Mesh(quadGeo, compMat));

        function ensure(w, h) {
            if (pw === w && ph === h && rtScene) return;
            pw = w; ph = h;
            if (rtScene) rtScene.dispose();
            if (rtBloomA) rtBloomA.dispose();
            if (rtBloomB) rtBloomB.dispose();
            const isWebGL2 = renderer.capabilities.isWebGL2;
            const rtType = isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
            rtScene = new THREE.WebGLRenderTarget(w, h, {
                minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
                type: rtType,
            });
            rtScene.depthTexture = new THREE.DepthTexture(w, h);
            rtScene.depthTexture.format = THREE.DepthFormat;
            rtScene.depthTexture.type = THREE.UnsignedIntType;
            const bw = Math.max(64, Math.floor(w * 0.5)), bh = Math.max(64, Math.floor(h * 0.5));
            rtBloomA = new THREE.WebGLRenderTarget(bw, bh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: rtType });
            rtBloomB = new THREE.WebGLRenderTarget(bw, bh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: rtType });
            blurMat.uniforms.uRes.value.set(bw, bh);
            compMat.uniforms.uRes.value.set(w, h);
        }

        let lastSceneCalls = 0, lastSceneTris = 0;
        function render(sc, cam, dofAmt, focusZ) {
            const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
            ensure(Math.max(1, sz.x), Math.max(1, sz.y));
            renderer.setRenderTarget(rtScene);
            renderer.render(sc, cam);
            /* Capture scene-pass draw stats before post fullscreen quads overwrite renderer.info */
            lastSceneCalls = renderer.info.render.calls;
            lastSceneTris = renderer.info.render.triangles;

            /* Half-res Emissive Bloom Extract + Separable Gaussian Blur */
            bloomExtractMat.uniforms.tDiffuse.value = rtScene.texture;
            renderer.setRenderTarget(rtBloomA);
            renderer.render(sExt, quadCam);

            blurMat.uniforms.tDiffuse.value = rtBloomA.texture;
            blurMat.uniforms.uDir.value.set(1.4, 0);
            renderer.setRenderTarget(rtBloomB);
            renderer.render(sBlr, quadCam);

            blurMat.uniforms.tDiffuse.value = rtBloomB.texture;
            blurMat.uniforms.uDir.value.set(0, 1.4);
            renderer.setRenderTarget(rtBloomA);
            renderer.render(sBlr, quadCam);

            /* Final Screen Composite with Depth SSAO + Bloom + Optional Cinematic DoF */
            compMat.uniforms.tDiffuse.value = rtScene.texture;
            compMat.uniforms.tDepth.value = rtScene.depthTexture;
            compMat.uniforms.tBloom.value = rtBloomA.texture;
            compMat.uniforms.uNear.value = cam.near;
            compMat.uniforms.uFar.value = cam.far;
            compMat.uniforms.uDofAmt.value = dofAmt || 0;
            compMat.uniforms.uFocusZ.value = focusZ || 7.5;
            renderer.setRenderTarget(null);
            renderer.render(sCmp, quadCam);
        }
        return {
            render,
            getSceneStats: () => ({ calls: lastSceneCalls, tris: lastSceneTris }),
        };
    })();

    /* ---- Procedural Architectural & Industrial Surface Textures (Baked Once) ---- */
    function makeCastRoughnessMap() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#787878';
        g.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 900; i++) {
            const x = (i * 73) % 128, y = (i * 139) % 128;
            const v = 96 + ((i * 29) % 62);
            g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
            g.fillRect(x, y, 2, 2);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3, 3);
        return tex;
    }

    function makeBaseGrimeTex() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(64, 64, 18, 64, 64, 60);
        gr.addColorStop(0, 'rgba(38,34,29,0.28)');
        gr.addColorStop(0.58, 'rgba(48,43,36,0.16)');
        gr.addColorStop(0.84, 'rgba(56,50,42,0.06)');
        gr.addColorStop(1, 'rgba(56,50,42,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
        /* Faint scuff & anchor-bolt oil specks */
        g.fillStyle = 'rgba(28,25,22,0.18)';
        for (let a = 0; a < 8; a++) {
            const ang = (a / 8) * Math.PI * 2;
            g.beginPath();
            g.arc(64 + Math.cos(ang) * 42, 64 + Math.sin(ang) * 42, 4.5, 0, Math.PI * 2);
            g.fill();
        }
        return new THREE.CanvasTexture(c);
    }

    function makeDecalAtlasTex() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const g = c.getContext('2d');
        g.clearRect(0, 0, 512, 512);

        /* Q1 Top-Left (0..256, 0..256): ISO 7010 Pinch/Robot Warning Triangle (Vector, zero logos) */
        g.fillStyle = '#d4ad4e';
        g.fillRect(14, 14, 228, 228);
        g.strokeStyle = '#1d2126'; g.lineWidth = 10;
        g.strokeRect(19, 19, 218, 218);
        g.beginPath();
        g.moveTo(128, 42); g.lineTo(212, 186); g.lineTo(44, 186); g.closePath();
        g.fillStyle = '#e2be5f'; g.fill();
        g.lineWidth = 11; g.strokeStyle = '#1d2126'; g.stroke();
        /* Stylized robot arm hazard exclamation pictogram */
        g.fillStyle = '#1d2126';
        g.fillRect(120, 88, 16, 56);
        g.beginPath(); g.arc(128, 164, 9, 0, Math.PI * 2); g.fill();
        g.font = '700 22px "Space Mono", monospace';
        g.textAlign = 'center'; g.fillText('CAUTION · AUTO', 128, 222);

        /* Q2 Top-Right (256..512, 0..256): Axis Direction Vector Arrows (+J2 / -J2 & +J3 / -J3) */
        g.fillStyle = 'rgba(24,27,31,0.86)';
        g.fillRect(268, 28, 232, 92);
        g.strokeStyle = '#d4ad4e'; g.lineWidth = 4;
        g.strokeRect(272, 32, 224, 84);
        g.fillStyle = '#f2ede2';
        g.font = '700 30px "Space Mono", monospace';
        g.textAlign = 'center';
        g.fillText('← -J2   +J2 →', 384, 84);

        g.fillStyle = 'rgba(24,27,31,0.86)';
        g.fillRect(268, 140, 232, 92);
        g.strokeStyle = '#d4ad4e'; g.lineWidth = 4;
        g.strokeRect(272, 144, 224, 84);
        g.fillStyle = '#f2ede2';
        g.fillText('← -J3   +J3 →', 384, 196);

        /* Q3 Bottom-Left (0..256, 256..512): Anodized Aluminum Technical Spec ID Plate */
        g.fillStyle = '#cfd5dc';
        g.fillRect(16, 276, 224, 212);
        g.strokeStyle = '#2a3038'; g.lineWidth = 6;
        g.strokeRect(20, 280, 216, 204);
        g.fillStyle = '#232830';
        g.fillRect(20, 280, 216, 44);
        g.fillStyle = '#f5f2ea';
        g.font = '700 20px "Space Mono", monospace';
        g.textAlign = 'left';
        g.fillText('ATELIER LINE 01', 32, 309);
        g.fillStyle = '#1e232a';
        g.font = '600 17px "Space Mono", monospace';
        g.fillText('TYPE: IND-ROBOT', 32, 356);
        g.fillText('STD : ISO 9409-1', 32, 386);
        g.fillText('CTRL: R-30iB', 32, 416);
        g.fillText('S/N : AL01-2026', 32, 446);
        /* Corner rivets */
        [[30,290],[226,290],[30,474],[226,474]].forEach(([rx,ry]) => {
            g.fillStyle = '#7e8894'; g.beginPath(); g.arc(rx, ry, 5, 0, Math.PI * 2); g.fill();
        });

        /* Q4 Bottom-Right (256..512, 256..512): J1 Zero-Mark & High-Torque Servo Placard */
        g.fillStyle = '#ebe6dc';
        g.fillRect(270, 278, 226, 210);
        g.strokeStyle = '#232830'; g.lineWidth = 6;
        g.strokeRect(274, 282, 218, 202);
        g.fillStyle = '#232830';
        g.font = '700 24px "Space Mono", monospace';
        g.textAlign = 'center';
        g.fillText('J1 0° WITNESS', 383, 324);
        /* Witness Vernier ticks */
        for (let t = 0; t <= 10; t++) {
            const tx = 303 + t * 16;
            g.fillRect(tx, 344, t === 5 ? 5 : 2, t === 5 ? 36 : 22);
        }
        g.fillStyle = '#a33226';
        g.beginPath(); g.moveTo(385, 386); g.lineTo(374, 408); g.lineTo(396, 408); g.closePath(); g.fill();
        g.fillStyle = '#232830';
        g.font = '600 18px "Space Mono", monospace';
        g.fillText('ISO 10218-1 · IP67', 383, 456);

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        return tex;
    }
    function makeCastNormalMap() {
        const S = 128;
        const c = document.createElement('canvas');
        c.width = S; c.height = S;
        const g = c.getContext('2d');
        const img = g.createImageData(S, S);
        const h = new Float32Array(S * S);
        for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
                const n1 = Math.sin(x * 0.47 + y * 0.23) * Math.cos(y * 0.51 - x * 0.19);
                const n2 = Math.sin((x * 13 + y * 29) * 0.37) * 0.45;
                const n3 = (((x * 73 + y * 139) % 31) / 31 - 0.5) * 0.65;
                h[y * S + x] = n1 * 0.35 + n2 * 0.30 + n3 * 0.35;
            }
        }
        for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
                const dx = h[y * S + ((x + 1) & 127)] - h[y * S + ((x + 127) & 127)];
                const dy = h[((y + 1) & 127) * S + x] - h[((y + 127) & 127) * S + x];
                const idx = (y * S + x) * 4;
                img.data[idx]     = Math.max(0, Math.min(255, Math.round(128 - dx * 44)));
                img.data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 - dy * 44)));
                img.data[idx + 2] = 248;
                img.data[idx + 3] = 255;
            }
        }
        g.putImageData(img, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3, 3);
        return tex;
    }

    function makeBrushedSteelTex() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#585858';
        g.fillRect(0, 0, 128, 128);
        for (let y = 0; y < 128; y++) {
            const v = 64 + ((y * 37) % 48);
            g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
            g.fillRect(0, y, 128, 1);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(2, 4);
        return tex;
    }

    function makeGalvTex() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#b4bcc4';
        g.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 160; i++) {
            const x = (i * 47) % 128, y = (i * 83) % 128;
            const w = 6 + (i % 10), h = 5 + ((i * 3) % 9);
            const v = 162 + ((i * 19) % 44);
            g.fillStyle = 'rgb(' + v + ',' + (v + 4) + ',' + (v + 9) + ')';
            g.fillRect(x, y, w, h);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(6, 2);
        return tex;
    }

    function makeTslotTex() {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const g = c.getContext('2d');
        g.fillStyle = '#c5ccd4';
        g.fillRect(0, 0, 64, 64);
        /* Crisp dark center T-slot channel + chamfer edge highlight */
        g.fillStyle = '#38404a';
        g.fillRect(24, 0, 16, 64);
        g.fillStyle = '#e0e6ec';
        g.fillRect(21, 0, 3, 64);
        g.fillRect(40, 0, 3, 64);
        g.fillStyle = '#9aa3ae';
        g.fillRect(0, 0, 4, 64);
        g.fillRect(60, 0, 4, 64);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    function makeTeachScreenTex() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 160;
        const g = c.getContext('2d');
        g.fillStyle = '#123040';
        g.fillRect(0, 0, 256, 160);
        g.fillStyle = '#1c4d63';
        g.fillRect(0, 0, 256, 28);
        g.fillStyle = '#d7eef6';
        g.font = '700 16px "Space Mono", monospace';
        g.fillText('TEACH  SAMPLE', 12, 19);
        g.fillStyle = '#7ec8de';
        g.font = '600 13px "Space Mono", monospace';
        ['J1  +012.4', 'J2  -008.1', 'J3  +041.6', 'J4  +000.0'].forEach((line, i) => {
            g.fillText(line, 14, 54 + i * 22);
        });
        g.fillStyle = '#c8a552';
        g.fillRect(168, 46, 72, 18);
        g.fillStyle = '#1a242c';
        g.font = '700 11px "Space Mono", monospace';
        g.fillText('FINE', 186, 59);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function makeLightPoolTex() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(64, 64, 2, 64, 64, 54);
        gr.addColorStop(0, 'rgba(255,250,230,1)');
        gr.addColorStop(0.16, 'rgba(255,240,200,0.94)');
        gr.addColorStop(0.38, 'rgba(255,222,156,0.46)');
        gr.addColorStop(0.68, 'rgba(255,214,140,0.10)');
        gr.addColorStop(1, 'rgba(255,214,140,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function makeGlassStreakTex() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 32;
        const g = c.getContext('2d');
        g.clearRect(0, 0, 256, 32);
        const gr = g.createLinearGradient(0, 0, 0, 32);
        gr.addColorStop(0, 'rgba(255,253,246,0)');
        gr.addColorStop(0.22, 'rgba(255,252,244,0)');
        gr.addColorStop(0.22, 'rgba(48,58,70,0.82)');
        gr.addColorStop(0.34, 'rgba(214,230,242,0.98)');
        gr.addColorStop(0.50, 'rgba(255,255,255,1)');
        gr.addColorStop(0.66, 'rgba(214,230,242,0.98)');
        gr.addColorStop(0.78, 'rgba(48,58,70,0.74)');
        gr.addColorStop(0.78, 'rgba(255,252,244,0)');
        gr.addColorStop(1, 'rgba(255,253,246,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 256, 32);
        const fade = g.createLinearGradient(0, 0, 256, 0);
        fade.addColorStop(0, 'rgba(0,0,0,1)');
        fade.addColorStop(0.08, 'rgba(0,0,0,0)');
        fade.addColorStop(0.92, 'rgba(0,0,0,0)');
        fade.addColorStop(1, 'rgba(0,0,0,1)');
        g.globalCompositeOperation = 'destination-out';
        g.fillStyle = fade;
        g.fillRect(0, 0, 256, 32);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function makeOilFilmTex() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(64, 68, 6, 64, 64, 60);
        gr.addColorStop(0, 'rgba(46,36,24,0.20)');
        gr.addColorStop(0.42, 'rgba(62,50,34,0.12)');
        gr.addColorStop(0.74, 'rgba(82,68,48,0.05)');
        gr.addColorStop(1, 'rgba(92,82,64,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = 'rgba(255,246,214,0.96)';
        g.beginPath();
        g.ellipse(46, 46, 50, 16, -0.38, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(255,250,236,0.88)';
        g.beginPath();
        g.ellipse(78, 78, 36, 11, 0.32, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(196,158,96,0.72)';
        g.beginPath();
        g.ellipse(58, 62, 54, 22, -0.12, 0, Math.PI * 2);
        g.fill();
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function makeWispTex() {
        const c = document.createElement('canvas');
        c.width = 96; c.height = 160;
        const g = c.getContext('2d');
        g.clearRect(0, 0, 96, 160);
        /* Charcoal plume: narrow at the hit, drifting and widening as it rises. */
        for (let i = 0; i < 52; i++) {
            const t = i / 51;
            const y = 156 - t * 146;
            const x = 48 + Math.sin(t * 3.1) * (1.1 + t * 7.2);
            const rx = 7.4 + t * 11.2;
            const ry = 5.6 + t * 4.2;
            const fade = t < 0.82 ? 1 : 1 - ((t - 0.82) / 0.18) * 0.55;
            const body = g.createRadialGradient(x, y, 0.5, x, y, rx);
            body.addColorStop(0, 'rgba(42,44,46,' + (0.97 * fade).toFixed(3) + ')');
            body.addColorStop(0.58, 'rgba(58,60,62,' + (0.90 * fade).toFixed(3) + ')');
            body.addColorStop(0.84, 'rgba(74,76,78,' + (0.38 * fade).toFixed(3) + ')');
            body.addColorStop(1, 'rgba(74,76,78,0)');
            g.fillStyle = body;
            g.beginPath();
            g.ellipse(x, y, rx, ry, 0.12, 0, Math.PI * 2);
            g.fill();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function makeHazeTex() {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 128;
        const g = c.getContext('2d');
        const gr = g.createLinearGradient(0, 128, 0, 0);
        gr.addColorStop(0, 'rgba(214,210,200,0)');
        gr.addColorStop(0.45, 'rgba(214,210,200,0.16)');
        gr.addColorStop(1, 'rgba(206,210,214,0.28)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 64, 128);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function makeSmokeTex() {
        const c = document.createElement('canvas');
        c.width = 96; c.height = 96;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(48, 48, 4, 48, 48, 46);
        gr.addColorStop(0, 'rgba(92,96,104,0.42)');
        gr.addColorStop(0.45, 'rgba(110,116,124,0.16)');
        gr.addColorStop(1, 'rgba(120,126,134,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 96, 96);
        return new THREE.CanvasTexture(c);
    }
    function makeMistTex() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(64, 64, 6, 64, 78, 62);
        gr.addColorStop(0, 'rgba(255,255,255,0.96)');
        gr.addColorStop(0.42, 'rgba(236,242,246,0.72)');
        gr.addColorStop(0.78, 'rgba(220,228,234,0.28)');
        gr.addColorStop(1, 'rgba(210,218,224,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
        return new THREE.CanvasTexture(c);
    }

    function makeBayWallTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 256;
        const g = c.getContext('2d');
        g.fillStyle = '#b7b1a6';
        g.fillRect(0, 0, 512, 256);
        for (let i = 0; i < 28; i++) {
            const cx = (i * 97) % 512, cy = (i * 53) % 256, r = 28 + (i % 40);
            const gr = g.createRadialGradient(cx, cy, 2, cx, cy, r);
            gr.addColorStop(0, i % 2 === 0 ? 'rgba(255,252,246,0.07)' : 'rgba(70,66,60,0.06)');
            gr.addColorStop(1, 'rgba(183,177,166,0)');
            g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
        }
        g.strokeStyle = 'rgba(72,68,62,0.28)';
        g.lineWidth = 2;
        for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
        g.fillStyle = 'rgba(58,54,48,0.16)';
        g.fillRect(0, 214, 512, 42);
        g.fillStyle = 'rgba(90,86,78,0.22)';
        g.fillRect(0, 0, 512, 10);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.repeat.set(8, 1);
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        return tex;
    }

    function makeFloorTexture() {
        const c = document.createElement('canvas');
        c.width = 1024; c.height = 512;
        const g = c.getContext('2d');
        /* Sealed satin epoxy concrete base (restrained archival neutral) */
        g.fillStyle = '#a39c8e';
        g.fillRect(0, 0, 1024, 512);
        /* Aisle edges stay close to the slab tone so the bay keeps the restored light */
        const aisleRear = g.createLinearGradient(0, 0, 0, 78);
        aisleRear.addColorStop(0, 'rgba(92,86,76,0.16)');
        aisleRear.addColorStop(1, 'rgba(92,86,76,0)');
        g.fillStyle = aisleRear;
        g.fillRect(0, 0, 1024, 78);
        const aisleFront = g.createLinearGradient(0, 430, 0, 512);
        aisleFront.addColorStop(0, 'rgba(92,86,76,0)');
        aisleFront.addColorStop(1, 'rgba(86,80,70,0.18)');
        g.fillStyle = aisleFront;
        g.fillRect(0, 430, 1024, 82);
        /* Aisle wear: polished traffic bands, not a dark wash */
        g.fillStyle = 'rgba(168,160,146,0.28)';
        g.fillRect(0, 436, 1024, 18);
        g.fillRect(0, 472, 1024, 12);
        g.fillStyle = 'rgba(120,112,100,0.16)';
        for (let s = 0; s < 40; s++) {
            const sx = (s * 89 + 11) % 1020;
            g.fillRect(sx, 438 + (s % 7), 18 + (s % 11), 2);
        }
        /* Subtle sealed-epoxy tonal trowel clouding & aggregate */
        for (let i = 0; i < 48; i++) {
            const cx = (i * 173) % 1024, cy = (i * 97) % 512, r = 36 + (i % 55);
            const gr = g.createRadialGradient(cx, cy, 2, cx, cy, r);
            gr.addColorStop(0, i % 2 === 0 ? 'rgba(255,253,248,0.08)' : 'rgba(115,110,102,0.045)');
            gr.addColorStop(1, 'rgba(163,156,142,0)');
            g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
        }
        g.fillStyle = 'rgba(24,27,31,0.045)';
        for (let i = 0; i < 750; i++) {
            const x = ((i * 197) % 1024), y = ((i * 353) % 512);
            g.fillRect(x, y, 2, 2);
        }
        /* Baked soft bay ambient occlusion along robot cell pad & conveyor pit */
        const aoGrad = g.createLinearGradient(0, 170, 0, 360);
        aoGrad.addColorStop(0, 'rgba(28,32,38,0)');
        aoGrad.addColorStop(0.35, 'rgba(22,25,30,0.12)');
        aoGrad.addColorStop(0.75, 'rgba(22,25,30,0.18)');
        aoGrad.addColorStop(1, 'rgba(28,32,38,0)');
        g.fillStyle = aoGrad;
        g.fillRect(0, 170, 1024, 190);

        /* Recessed honed concrete conveyor pit lane */
        g.fillStyle = '#918a7c';
        g.fillRect(0, 260, 1024, 86);
        g.strokeStyle = 'rgba(52,56,62,0.52)'; g.lineWidth = 3;
        g.strokeRect(0, 260, 1024, 86);

        /* Saw-cut concrete slab expansion joints, with a chipped lip on the aisle side */
        g.strokeStyle = 'rgba(42,36,30,0.96)';
        g.lineWidth = 7;
        for (let x = 0; x <= 1024; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
        for (let y = 0; y <= 512; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
        g.strokeStyle = 'rgba(214,206,192,0.55)'; g.lineWidth = 1;
        for (let x = 2; x <= 1024; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
        for (let y = 2; y <= 512; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
        g.fillStyle = 'rgba(74,68,60,0.35)';
        for (let j = 0; j < 28; j++) {
            const jx = (j * 128 + 18 + (j % 5) * 7) % 1024;
            const jy = ((j * 37) % 4) * 128 + 40;
            g.fillRect(jx, jy, 5 + (j % 4), 2);
        }

        /* Subtle dark rubber forklift / AMR tire tracks along front logistics lane */
        g.fillStyle = 'rgba(28,26,22,0.24)';
        g.fillRect(0, 444, 1024, 14);
        g.fillRect(0, 466, 1024, 14);
        g.fillStyle = 'rgba(28,26,22,0.16)';
        g.fillRect(0, 486, 1024, 10);
        for (let tx = 14; tx < 1024; tx += 64) {
            g.fillStyle = 'rgba(28,26,24,0.18)';
            g.fillRect(tx, 443, 30, 4);
            g.fillRect(tx + 18, 465, 34, 4);
        }

        /* Muted safety ochre walkway & AMR boundary stripes with realistic wear scuff marks */
        g.fillStyle = '#c8a552';
        g.fillRect(0, 86, 1024, 8);
        g.fillRect(0, 420, 1024, 8);
        g.fillRect(0, 498, 1024, 6);
        /* Faint tire-crossing wear chips on aisle stripes */
        g.fillStyle = '#a39c8e';
        for (let w = 0; w < 65; w++) {
            const wx = (w * 157 + 19) % 1020;
            g.fillRect(wx, 420 + (w % 4), 4 + (w % 9), 3);
            g.fillRect((wx + 310) % 1020, 86 + (w % 3), 3 + (w % 7), 3);
        }

        /* Recessed Cast-Iron Slotted Floor Drain Grates along front aisle edge */
        for (let dx = 96; dx < 1024; dx += 256) {
            g.fillStyle = '#474f58';
            g.fillRect(dx - 24, 374, 48, 22);
            g.strokeStyle = '#8b949e'; g.lineWidth = 2;
            g.strokeRect(dx - 24, 374, 48, 22);
            g.fillStyle = '#20252b';
            for (let sl = -18; sl <= 18; sl += 6) g.fillRect(dx + sl - 1, 378, 3, 14);
        }

        /* Subtle painted floor logistics stencil in AMR lane */
        g.fillStyle = 'rgba(78,84,92,0.32)';
        g.font = '700 18px "Space Mono", monospace';
        g.textAlign = 'center';
        g.fillText('AMR LOGISTICS LANE  ·  KEEP CLEAR', 256, 460);
        g.fillText('AMR LOGISTICS LANE  ·  KEEP CLEAR', 768, 460);
        /* Cross-hatch at the aisle mouth so the overview reads as a marked plant floor */
        g.strokeStyle = 'rgba(168,132,52,0.55)';
        g.lineWidth = 3;
        for (let hx = 40; hx < 1024; hx += 180) {
            g.beginPath(); g.moveTo(hx, 404); g.lineTo(hx + 28, 432); g.stroke();
            g.beginPath(); g.moveTo(hx + 14, 404); g.lineTo(hx + 42, 432); g.stroke();
        }

        /* Subtle robot zone dashed boundary */
        g.strokeStyle = 'rgba(184,122,36,0.34)';
        g.lineWidth = 3;
        g.setLineDash([12, 10]);
        g.beginPath(); g.moveTo(0, 160); g.lineTo(1024, 160); g.stroke();
        g.setLineDash([]);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.repeat.set(4, 1);
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        return tex;
    }

    function makeFloorRoughnessMap() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 256;
        const g = c.getContext('2d');
        /* Dry slab: higher roughness so joints and aisle wear read; oil patches stay separate */
        g.fillStyle = '#9a9a9a';
        g.fillRect(0, 0, 512, 256);
        g.strokeStyle = 'rgba(168,168,168,0.55)';
        g.lineWidth = 1;
        for (let i = 0; i < 90; i++) {
            const x = (i * 47) % 512, y = (i * 29) % 256;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x + 10 + (i % 18), y + ((i % 5) - 2));
            g.stroke();
        }
        /* Aisle wear stays a touch smoother than the field, still dry */
        g.fillStyle = 'rgba(120,120,120,0.45)';
        g.fillRect(0, 214, 512, 28);
        /* Rougher scuffed AMR tire lane & matte expansion joints */
        g.fillStyle = '#c8c8c8';
        g.fillRect(0, 220, 512, 20);
        g.strokeStyle = '#ececec'; g.lineWidth = 2;
        for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
        for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.repeat.set(4, 1);
        return tex;
    }

    function makeBeltTexture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 64;
        const g = c.getContext('2d');
        g.fillStyle = '#121416';
        g.fillRect(0, 0, 256, 64);
        for (let x = 0; x < 256; x += 10) {
            g.fillStyle = '#2c3136';
            g.fillRect(x, 0, 4, 64);
            g.fillStyle = '#3a4046';
            g.fillRect(x + 4, 0, 1, 64);
        }
        g.fillStyle = 'rgba(150,154,158,0.28)';
        for (let y = 8; y < 64; y += 12) g.fillRect(0, y, 256, 1);
        g.fillStyle = 'rgba(186,176,160,0.22)';
        g.fillRect(0, 26, 256, 8);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(28, 1);
        tex.anisotropy = 4;
        return tex;
    }
    const BELT_TEX = makeBeltTexture();
    function makeRollerTex() {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const g = c.getContext('2d');
        g.fillStyle = '#c5ced6';
        g.fillRect(0, 0, 64, 64);
        /* A dark key and a worn land so a turning roller is readable past the side rail */
        g.fillStyle = '#1c2329';
        g.fillRect(6, 0, 10, 64);
        g.fillStyle = '#f4f7f8';
        g.fillRect(18, 0, 4, 64);
        g.fillStyle = 'rgba(36,40,44,0.62)';
        g.fillRect(0, 0, 64, 6);
        g.fillRect(0, 58, 64, 6);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4;
        return tex;
    }
    const ROLLER_TEX = makeRollerTex();

    function makePanelFilmTex() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        g.clearRect(0, 0, 128, 128);
        /* Slight press-oil film: a warm skin shift, a few islands, and one sheen streak. */
        g.fillStyle = 'rgba(196,176,142,0.22)';
        g.fillRect(0, 0, 128, 128);
        const islands = [[36, 44, 28, 13], [80, 72, 24, 11], [56, 90, 32, 12], [94, 38, 18, 9]];
        islands.forEach((p, i) => {
            const gr = g.createRadialGradient(p[0], p[1], 1, p[0], p[1], p[2]);
            gr.addColorStop(0, 'rgba(52,42,28,' + (0.58 - i * 0.04).toFixed(2) + ')');
            gr.addColorStop(0.55, 'rgba(78,64,44,0.28)');
            gr.addColorStop(1, 'rgba(70,58,40,0)');
            g.fillStyle = gr;
            g.beginPath();
            g.ellipse(p[0], p[1], p[2], p[3], -0.3 + i * 0.2, 0, Math.PI * 2);
            g.fill();
        });
        g.fillStyle = 'rgba(255,246,214,0.62)';
        g.beginPath();
        g.ellipse(60, 56, 48, 7, -0.42, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(232,220,190,0.34)';
        g.beginPath();
        g.ellipse(72, 76, 34, 5, 0.18, 0, Math.PI * 2);
        g.fill();
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function makePanelOilMap() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const g = c.getContext('2d');
        /* Skin stays cool steel; oil reads as a few warm islands and one thin sheen, not a brown wash. */
        g.fillStyle = '#e6e9ec';
        g.fillRect(0, 0, 256, 256);
        const islands = [
            [48, 44, 34, 16, -0.35],
            [168, 36, 30, 14, 0.28],
            [214, 108, 32, 15, -0.18],
            [86, 132, 36, 16, 0.42],
            [176, 186, 34, 15, 0.12],
            [42, 196, 28, 13, -0.5],
            [128, 78, 22, 11, 0.2],
            [230, 214, 24, 12, -0.25],
        ];
        islands.forEach((p) => {
            const gr = g.createRadialGradient(p[0], p[1], 2, p[0], p[1], p[2]);
            gr.addColorStop(0, 'rgba(108, 82, 50, 0.86)');
            gr.addColorStop(0.50, 'rgba(156, 128, 88, 0.48)');
            gr.addColorStop(1, 'rgba(196, 184, 160, 0)');
            g.fillStyle = gr;
            g.beginPath();
            g.ellipse(p[0], p[1], p[2], p[3], p[4], 0, Math.PI * 2);
            g.fill();
        });
        g.strokeStyle = 'rgba(255, 248, 226, 0.62)';
        g.lineWidth = 6;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(16, 108);
        g.quadraticCurveTo(118, 72, 238, 124);
        g.stroke();
        g.strokeStyle = 'rgba(226, 214, 186, 0.26)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(28, 156);
        g.quadraticCurveTo(130, 176, 230, 148);
        g.stroke();
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4;
        return tex;
    }

    function makePanelOilTex() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#9a9a9a';
        g.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 14; i++) {
            const x = (i * 41) % 128, y = (i * 29) % 128;
            const gr = g.createRadialGradient(x, y, 1, x, y, 18 + (i % 7));
            gr.addColorStop(0, 'rgba(28,28,28,0.78)');
            gr.addColorStop(0.55, 'rgba(70,68,62,0.28)');
            gr.addColorStop(1, 'rgba(154,154,154,0)');
            g.fillStyle = gr;
            g.beginPath();
            g.ellipse(x, y, 16 + (i % 5), 7 + (i % 4), i * 0.4, 0, Math.PI * 2);
            g.fill();
        }
        g.strokeStyle = 'rgba(36,34,30,0.34)';
        g.lineWidth = 2;
        for (let i = 0; i < 5; i++) {
            g.beginPath();
            g.moveTo(8, 18 + i * 22);
            g.quadraticCurveTo(64, 10 + i * 22, 120, 24 + i * 20);
            g.stroke();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    function makePolyDustTex() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        g.clearRect(0, 0, 128, 128);
        g.fillStyle = 'rgba(232,238,242,0.18)';
        g.fillRect(0, 0, 128, 128);
        g.strokeStyle = 'rgba(255,255,255,0.72)';
        g.lineWidth = 3;
        g.strokeRect(2, 2, 124, 124);
        g.strokeStyle = 'rgba(210,220,226,0.28)';
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(8, 18); g.lineTo(120, 42); g.stroke();
        g.beginPath(); g.moveTo(14, 96); g.lineTo(110, 70); g.stroke();
        for (let i = 0; i < 70; i++) {
            const x = (i * 37) % 128, y = (i * 53) % 128;
            g.fillStyle = 'rgba(90,86,78,' + (0.08 + (i % 5) * 0.03) + ')';
            g.fillRect(x, y, 1 + (i % 2), 1);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function makeMeshTexture() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        g.clearRect(0, 0, 128, 128);
        g.strokeStyle = 'rgba(58,66,76,0.52)';
        g.lineWidth = 2;
        for (let i = 0; i <= 128; i += 16) {
            g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
            g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
        }
        g.strokeStyle = 'rgba(40,46,54,0.85)';
        g.lineWidth = 6;
        g.strokeRect(3, 3, 122, 122);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    function makeAoTexture() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
        gr.addColorStop(0, 'rgba(3,3,2,1)');
        gr.addColorStop(0.24, 'rgba(5,4,3,0.96)');
        gr.addColorStop(0.50, 'rgba(8,7,6,0.70)');
        gr.addColorStop(0.76, 'rgba(14,12,10,0.28)');
        gr.addColorStop(1, 'rgba(18,16,14,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
        const tex = new THREE.CanvasTexture(c);
        return tex;
    }

    function makeHazardTexture() {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const g = c.getContext('2d');
        g.fillStyle = '#cfa94e';
        g.fillRect(0, 0, 64, 64);
        g.fillStyle = '#252b33';
        g.beginPath();
        for (let x = -64; x < 128; x += 24) {
            g.moveTo(x, 64); g.lineTo(x + 12, 64); g.lineTo(x + 44, 0); g.lineTo(x + 32, 0);
        }
        g.fill();
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1, 5);
        return tex;
    }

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

    /* ---- Build Full Station-by-Station Future Automation Line (Atelier Line 01) ---- */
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
            g.fillStyle = '#d4ad4e';
            g.font = '700 22px "Space Mono", monospace';
            g.fillText('ATELIER LINE 01  ·  SAMPLE PLANT DATA', 22, 36);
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

        /* Subtle Atelier architectural title block band along bottom */
        octx.fillStyle = 'rgba(252,251,248,0.92)';
        octx.fillRect(0, EH - 54, EW, 54);
        octx.strokeStyle = '#181b1f';
        octx.lineWidth = 1.5;
        octx.beginPath(); octx.moveTo(0, EH - 54); octx.lineTo(EW, EH - 54); octx.stroke();
        octx.fillStyle = '#181b1f';
        octx.font = '600 18px "Helvetica Neue", Inter, Arial, sans-serif';
        octx.fillText('MAINTENANCE OS  ·  ATELIER LINE 01  ·  3D AUTOMATION LINE', 36, EH - 21);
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

    /* Activate 3D Atelier Line 01 as the default hero view! */
    setMode3D(true);
})();
