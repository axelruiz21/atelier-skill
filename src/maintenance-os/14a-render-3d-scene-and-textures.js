(async function initMaintenance3D() {
    function drawHartwellMark(g, x, y, size) {
        const s = size / 32;
        g.save();
        g.translate(x, y);
        g.scale(s, s);
        g.fillStyle = '#181b1f';
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(25.5, 0);
        g.lineTo(32, 6.5);
        g.lineTo(32, 32);
        g.lineTo(0, 32);
        g.closePath();
        g.fill();
        g.fillStyle = '#fcfbf8';
        g.beginPath();
        g.moveTo(6.2, 25.4);
        g.lineTo(6.2, 6.6);
        g.lineTo(10, 6.6);
        g.lineTo(10, 14.2);
        g.lineTo(22, 14.2);
        g.lineTo(22, 6.6);
        g.lineTo(25.8, 6.6);
        g.lineTo(25.8, 25.4);
        g.lineTo(22, 25.4);
        g.lineTo(22, 17.6);
        g.lineTo(10, 17.6);
        g.lineTo(10, 25.4);
        g.closePath();
        g.fill();
        g.fillStyle = '#cba752';
        g.fillRect(14.3, 13.15, 3.4, 3.4);
        g.restore();
    }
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
        g.fillText('HARTWELL LINE 04', 32, 309);
        g.fillStyle = '#1e232a';
        g.font = '600 17px "Space Mono", monospace';
        g.fillText('TYPE: IND-ROBOT', 32, 356);
        g.fillText('STD : ISO 9409-1', 32, 386);
        g.fillText('CTRL: R-30iB', 32, 416);
        g.fillText('S/N : HW04-2026', 32, 446);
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

