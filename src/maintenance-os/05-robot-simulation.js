/* Payload & link inertia physics: computes effective J2/J3 reflected inertia,
   Fanuc inertia-limited acceleration scale, and cycle-time slew penalty Δt (s). */
function payloadDynamics(prog, sku, holding) {
    const fam = fanucFamilyFor(prog);
    const eoatKg = EOAT_MASS_KG[prog] || 14;
    const partKg = holding ? (SKU_MASS_KG[sku] || 14) : 0;
    const ratedPartKg = SKU_MASS_KG[sku] || 14;
    const totalKg = eoatKg + partKg;
    const loadedKg = eoatKg + ratedPartKg;
    const payloadPct = Math.min(100, Math.round((loadedKg / Math.max(10, fam.payloadMax)) * 100));
    const loadRatio = loadedKg / Math.max(20, fam.payloadMax);
    const inertiaMult = 1 + 0.42 * loadRatio + (sku === 'B' ? 0.14 : (sku === 'C' ? -0.06 : 0));
    const inertiaDeltaS = +Math.max(0, (loadedKg - eoatKg * 0.8) / Math.max(35, fam.payloadMax * 0.85) * 0.48).toFixed(2);
    return { eoatKg, partKg, totalKg, loadedKg, maxKg: fam.payloadMax, payloadPct, inertiaMult, inertiaDeltaS };
}

function quintic(t) {
    const x = Math.max(0, Math.min(1, t));
    return x * x * x * (10 + x * (-15 + 6 * x));
}

function lerp3(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function rotFromTool(pitch, yaw, roll) {
    const sp = Math.sin(pitch), cp = Math.cos(pitch);
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const z6 = [sp * cy, sp * sy, -cp];
    const x0 = [cp * cy, cp * sy, sp];
    const y0 = [
        z6[1] * x0[2] - z6[2] * x0[1],
        z6[2] * x0[0] - z6[0] * x0[2],
        z6[0] * x0[1] - z6[1] * x0[0],
    ];
    const cr = Math.cos(roll), sr = Math.sin(roll);
    return [
        [cr * x0[0] + sr * y0[0], cr * x0[1] + sr * y0[1], cr * x0[2] + sr * y0[2]],
        [-sr * x0[0] + cr * y0[0], -sr * x0[1] + cr * y0[1], -sr * x0[2] + cr * y0[2]],
        z6,
    ];
}

function fk6(q) {
    const { D1, A1, A2, D4, D6 } = ROBOT_DH;
    const [q1, q2, q3, q4, q5, q6] = q;
    const c1 = Math.cos(q1), s1 = Math.sin(q1);
    const p2 = [A1 * c1, A1 * s1, D1];
    const s2 = Math.sin(q2), c2 = Math.cos(q2);
    const p3 = [p2[0] + A2 * s2 * c1, p2[1] + A2 * s2 * s1, p2[2] + A2 * c2];
    const b = q2 + q3;
    const sb = Math.sin(b), cb = Math.cos(b);
    const x3 = [cb * c1, cb * s1, -sb];
    const y3 = [-s1, c1, 0];
    const z3 = [sb * c1, sb * s1, cb];
    const pw = [p3[0] + D4 * z3[0], p3[1] + D4 * z3[1], p3[2] + D4 * z3[2]];

    const c4 = Math.cos(q4), s4 = Math.sin(q4);
    const c5 = Math.cos(q5), s5 = Math.sin(q5);
    const c6 = Math.cos(q6), s6 = Math.sin(q6);
    const r00 = c4 * c5 * c6 - s4 * s6, r01 = -c4 * c5 * s6 - s4 * c6, r02 = c4 * s5;
    const r10 = s4 * c5 * c6 + c4 * s6, r11 = -s4 * c5 * s6 + c4 * c6, r12 = s4 * s5;
    const r20 = -s5 * c6,               r21 = s5 * s6,                 r22 = c5;
    const mul = (a, bb, c) => [
        x3[0] * a + y3[0] * bb + z3[0] * c,
        x3[1] * a + y3[1] * bb + z3[1] * c,
        x3[2] * a + y3[2] * bb + z3[2] * c,
    ];
    const x6 = mul(r00, r10, r20);
    const y6 = mul(r01, r11, r21);
    const z6 = mul(r02, r12, r22);
    const tcp = [pw[0] + D6 * z6[0], pw[1] + D6 * z6[1], pw[2] + D6 * z6[2]];
    const mu = Math.abs(Math.sin(q3) * Math.sin(q5));
    return { p0: [0, 0, 0], p1: [0, 0, D1], p2, p3, pw, tcp, x6, y6, z6, mu };
}

function ik6(pos, pitch, yaw, roll, prev, fam) {
    const { D1, A1, A2, D4, D6 } = ROBOT_DH;
    const [x6, y6, z6] = rotFromTool(pitch, yaw, roll);
    const pw = [pos[0] - D6 * z6[0], pos[1] - D6 * z6[1], pos[2] - D6 * z6[2]];
    let q1 = Math.atan2(pw[1], pw[0]);
    const r = Math.hypot(pw[0], pw[1]) - A1;
    const s = pw[2] - D1;
    const D = Math.max(-0.996, Math.min(0.996, (r * r + s * s - A2 * A2 - D4 * D4) / (2 * A2 * D4)));
    let q3 = Math.acos(D);
    const phi = Math.atan2(r, s);
    const psi = Math.atan2(D4 * Math.sin(q3), A2 + D4 * Math.cos(q3));
    let q2 = phi - psi;

    const c1 = Math.cos(q1), s1 = Math.sin(q1);
    const b = q2 + q3, sb = Math.sin(b), cb = Math.cos(b);
    const x3 = [cb * c1, cb * s1, -sb];
    const y3 = [-s1, c1, 0];
    const z3 = [sb * c1, sb * s1, cb];
    const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const M00 = dot(x3, x6), M02 = dot(x3, z6);
    const M10 = dot(y3, x6), M12 = dot(y3, z6);
    const M20 = dot(z3, x6), M21 = dot(z3, y6), M22 = dot(z3, z6);

    /* Dual-branch spherical wrist solver (+q5 Non-Flip vs -q5 Flip) with
       damped singularity avoidance near |q5| < 8° (0.14 rad) to prevent J4/J6 spin-out. */
    const q5Mag = Math.acos(Math.max(-1, Math.min(1, M22)));
    const s5 = Math.sin(q5Mag);
    let q4, q5, q6;
    const SING_ZONE = 0.14;
    if (s5 > SING_ZONE) {
        const q4A = Math.atan2(M12, M02);
        const q6A = Math.atan2(M21, -M20);
        const q4B = Math.atan2(-M12, -M02);
        const q6B = Math.atan2(-M21, M20);
        if (prev) {
            const costA = Math.abs(wrapDiff(q4A, prev[3])) + Math.abs(wrapDiff(q5Mag, prev[4])) + Math.abs(wrapDiff(q6A, prev[5]));
            const costB = Math.abs(wrapDiff(q4B, prev[3])) + Math.abs(wrapDiff(-q5Mag, prev[4])) + Math.abs(wrapDiff(q6B, prev[5]));
            if (costB < costA) { q4 = q4B; q5 = -q5Mag; q6 = q6B; }
            else { q4 = q4A; q5 = q5Mag; q6 = q6A; }
        } else {
            q4 = q4A; q5 = q5Mag; q6 = q6A;
        }
    } else {
        /* Damped Least-Squares wrist regularization inside singularity guard band */
        const damp = s5 / SING_ZONE;
        const q4Nom = Math.atan2(M12, M02);
        const q4Prev = prev ? prev[3] : 0;
        q4 = q4Prev + wrapDiff(q4Nom, q4Prev) * damp * damp;
        q5 = (prev && prev[4] < 0) ? -Math.max(0.03, q5Mag) : Math.max(0.03, q5Mag);
        const q46Sum = Math.atan2(M10, M00);
        q6 = wrapDiff(q46Sum - q4, 0);
    }

    /* Enforce real Fanuc spec-family joint soft limits */
    const joints = fam ? fam.joints : JOINT_SPEC;
    const out = [q1, q2, q3, q4, q5, q6];
    for (let i = 0; i < 6; i++) {
        const lo = joints[i].limMin * Math.PI / 180;
        const hi = joints[i].limMax * Math.PI / 180;
        if (out[i] < lo) out[i] = lo;
        else if (out[i] > hi) out[i] = hi;
    }
    return out;
}

function wrapDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
}

function processPathPose(prog, p, sku, partId) {
    const dz = SKU_DZ[sku] || 0;
    const u = Math.max(0, Math.min(1, p));
    if (prog === 'PAINT') {
        const passes = 4;
        const seg = Math.min(passes - 1, Math.floor(u * passes));
        const f = u * passes - seg;
        const dir = seg % 2 === 0 ? 1 : -1;
        const y = dir > 0 ? (-310 + 620 * f) : (310 - 620 * f);
        const z = 510 + dz + seg * 115;
        const x = 1040 + 70 * Math.sin(u * Math.PI);
        return { pos: [x, y, z], pitch: 0.78, yaw: 0, roll: dir * 0.25 };
    }
    if (prog === 'WELD') {
        const pts = [
            [920, -250, 520 + dz],
            [1150, -160, 540 + dz],
            [1150,  160, 540 + dz],
            [920,  250, 520 + dz],
        ];
        const seg = Math.min(2, Math.floor(u * 3));
        const f = u * 3 - seg;
        const pos = lerp3(pts[seg], pts[seg + 1], f);
        return { pos, pitch: 0.48, yaw: 0.28 * Math.sin(u * Math.PI * 2), roll: 0.3 * u };
    }
    if (prog === 'LASER') {
        const pts = [
            [890, -210, 490 + dz],
            [1170, -210, 490 + dz],
            [1170,  210, 490 + dz],
            [890,  210, 490 + dz],
            [890, -210, 490 + dz],
        ];
        const seg = Math.min(3, Math.floor(u * 4));
        const pos = lerp3(pts[seg], pts[seg + 1], u * 4 - seg);
        return { pos, pitch: 0.08, yaw: seg * 1.57, roll: u * 3.14 };
    }
    if (prog === 'ASSY') {
        const bolts = [
            [940, -160], [1140, -160], [1140, 160], [940, 160],
        ];
        const idx = Math.min(3, Math.floor(u * 4));
        const f = u * 4 - idx;
        const [bx, by] = bolts[idx];
        const depth = f < 0.35 ? quintic(f / 0.35) : (f < 0.72 ? 1 : 1 - quintic((f - 0.72) / 0.28));
        const z = 760 + dz - depth * 230;
        const spin = f >= 0.35 && f <= 0.72 ? (f - 0.35) * 18 : 0;
        return { pos: [bx, by, z], pitch: 0.06, yaw: 0, roll: spin };
    }
    if (prog === 'PRESS') {
        const s = u < 0.35 ? quintic(u / 0.35) : (u < 0.65 ? 1 : 1 - quintic((u - 0.65) / 0.35));
        const x = 860 + s * 440;
        const y = -220 + u * 440;
        const z = 620 + dz + (1 - s) * 160;
        return { pos: [x, y, z], pitch: 1.05 * s + 0.25, yaw: 0, roll: 0 };
    }
    if (prog === 'CNC') {
        const s = Math.sin(u * Math.PI);
        const x = 900 + s * 290;
        const y = -200 + u * 400;
        const z = 720 + dz - 120 * Math.sin(u * Math.PI * 2);
        return { pos: [x, y, z], pitch: 0.85 * s + 0.2, yaw: 0.15, roll: u * 1.57 };
    }
    if (prog === 'PACK') {
        const slot = (partId || 0) % 6;
        const px = 940 + (slot % 3) * 110;
        const py = 210 + Math.floor(slot / 3) * 160;
        const pz = 440 + Math.floor(slot / 3) * 70 + dz * 0.4;
        if (u < 0.45) {
            const s = quintic(u / 0.45);
            return { pos: lerp3([900, -340, 560], [980, -40, 900], s), pitch: 0.1, yaw: 0, roll: s * 1.57 };
        }
        const s = quintic((u - 0.45) / 0.55);
        return { pos: lerp3([980, -40, 900], [px, py, pz], s), pitch: 0.1, yaw: 0.3 * s, roll: 1.57 };
    }
    if (prog === 'METRO') {
        const ang = -0.75 + u * 1.5;
        const x = 1040 + 180 * Math.cos(ang);
        const y = 260 * Math.sin(ang);
        const z = 760 + dz + 90 * Math.cos(ang * 2);
        return { pos: [x, y, z], pitch: 0.52, yaw: -ang * 0.7, roll: ang };
    }
    if (prog === 'TEST') {
        const pts = [[960, -170], [1060, 0], [960, 170]];
        const idx = Math.min(2, Math.floor(u * 3));
        const f = u * 3 - idx;
        const touch = Math.sin(f * Math.PI);
        return { pos: [pts[idx][0], pts[idx][1], 740 + dz - touch * 190], pitch: 0.12, yaw: 0, roll: 0 };
    }
    const s = quintic(u);
    const y = -440 + 880 * s;
    const x = 940 + 180 * Math.sin(s * Math.PI);
    const z = 540 + dz + 320 * Math.sin(s * Math.PI);
    return { pos: [x, y, z], pitch: 0.18, yaw: 0.35 * Math.sin(s * Math.PI), roll: s * 1.57 };
}

const WORK_VERB = {
    WELD: 'WELD', PAINT: 'COAT', LASER: 'CUT', ASSY: 'TORQ',
    PRESS: 'PLACE', CNC: 'PLACE', PACK: 'PLACE', ROBOT: 'PLACE',
    GANTRY: 'PLACE', DOCK: 'PLACE', KITT: 'PLACE', ASRS: 'PLACE',
    METRO: 'SCAN', VISION: 'SCAN', TEST: 'TEST',
};

const CARRY_PROGS = {
    ROBOT: 1, GANTRY: 1, PACK: 1, DOCK: 1, KITT: 1, ASRS: 1, PRESS: 1, CNC: 1,
};

const HOME_POSE = { pos: [880, 0, 900], pitch: 0.22, yaw: 0, roll: 0 };

/* 7-segment jerk-limited trapezoidal S-curve motion profile:
   smooth S-curve accel (0..r), constant-velocity cruise plateau (r..1-r),
   and S-curve decel (1-r..1), matching Fanuc CNT/FINE servo planners. */
function trapezoidalSCurve(t, ramp) {
    const x = Math.max(0, Math.min(1, t));
    const r = Math.max(0.08, Math.min(0.45, ramp == null ? 0.28 : ramp));
    const vMax = 1 / (1 - r); // area under unit-duration velocity profile = 1
    let s, vNorm;
    if (x < r) {
        const u = x / r;
        // S-curve velocity ramp v(u) = vMax * (3u^2 - 2u^3), integral = vMax * r * (u^3 - 0.5 u^4)
        vNorm = 3 * u * u - 2 * u * u * u;
        s = vMax * r * (u * u * u - 0.5 * u * u * u * u);
    } else if (x <= 1 - r) {
        vNorm = 1;
        s = 0.5 * vMax * r + vMax * (x - r);
    } else {
        const u = (1 - x) / r;
        vNorm = 3 * u * u - 2 * u * u * u;
        s = 1 - vMax * r * (u * u * u - 0.5 * u * u * u * u);
    }
    return { s: Math.max(0, Math.min(1, s)), vNorm };
}

/* Critically-damped industrial servo S-curve with trapezoidal cruise & subtle FINE settle. */
function servoEase(t, os) {
    const x = Math.max(0, Math.min(1, t));
    const base = trapezoidalSCurve(x, 0.28).s;
    if (!os || x <= 0.72) return base;
    const u = (x - 0.72) / 0.28;
    return base + os * Math.sin(u * Math.PI * 1.5) * Math.pow(1 - u, 1.1) * 1.6;
}

function sampleCellPose(prog, m, uOverride) {
    const mode = m ? m.mode : 'starve';
    const sku = (m && m.busy && m.busy.sku) || (m && m.lastSku) || 'A';
    const partId = (m && m.busy && m.busy.id) || 0;
    const stN = (m && m.st && m.st.rm) ? m.st.rm.n : 0;
    const u = uOverride != null ? uOverride : (m ? m.u : 0);

    if (mode === 'starve') {
        return {
            pos: HOME_POSE.pos, pitch: HOME_POSE.pitch, yaw: 0, roll: 0,
            phase: 'IDLE', step: 'IDLE', holding: false, working: false,
            sway: 0, toolPulse: 0,
        };
    }
    if (mode === 'block') {
        return {
            pos: [900, 390, 620], pitch: 0.14, yaw: 0.42, roll: 0.15,
            phase: 'BLOCKED', step: 'HOLD', holding: !!CARRY_PROGS[prog], working: false,
            sway: 0, toolPulse: 0,
        };
    }
    if (mode === 'setup') {
        const s = Math.sin(Math.max(0, Math.min(1, u)) * Math.PI);
        const es = servoEase(s, 0.02);
        const pos = lerp3(HOME_POSE.pos, [710, -450, 840], es);
        return {
            pos, pitch: 0.22 + 0.68 * es, yaw: -0.58 * es, roll: 1.57 * es,
            phase: 'SMED', step: 'SMED', holding: false, working: false,
            sway: Math.cos(u * Math.PI * 2) * 0.5, toolPulse: 0,
        };
    }

    const workStep = WORK_VERB[prog] || 'PLACE';
    const carries = !!CARRY_PROGS[prog];
    const startP = processPathPose(prog, 0, sku, partId);
    const endP = processPathPose(prog, 1, sku, partId);
    const pickNest = [880, -390, 500];
    const pickClear = [910, -330, 820];
    const placeClear = [920, 290, 840];

    /* Subtle deterministic per-station timing stagger so neighboring arms
       never hit pick/move/work/home inflections in robotic lockstep. */
    const jit = (((stN * 37) % 7) - 3) * 0.008;
    const pickEnd = 0.22 + jit;
    const moveEnd = 0.42 + jit * 0.7;
    const workEnd = 0.80 + jit * 0.5;
    let pose;

    if (u < pickEnd) {
        /* 1. PICK: sweep from HOME to conveyor nest with damped settle, grasp, lift clear. */
        const t = u / pickEnd;
        let pos, pitch, yaw, roll, sway;
        if (t < 0.58) {
            const s = servoEase(t / 0.58, 0.026);
            pos = lerp3(HOME_POSE.pos, pickNest, s);
            pitch = HOME_POSE.pitch * (1 - s) + 0.10 * s;
            yaw = -0.34 * s;
            roll = 0;
            sway = -0.65 * Math.sin((t / 0.58) * Math.PI);
        } else {
            const lt = (t - 0.58) / 0.42;
            const s = servoEase(lt, 0.022);
            pos = lerp3(pickNest, pickClear, s);
            pitch = 0.10 + 0.08 * s;
            yaw = -0.34 + 0.14 * s;
            roll = 0.22 * s;
            sway = 0.55 * Math.sin(lt * Math.PI);
        }
        pose = {
            pos, pitch, yaw, roll,
            phase: 'PICK', step: 'PICK',
            holding: carries && t >= 0.55,
            working: false,
            sway,
            toolPulse: t,
        };
    } else if (u < moveEnd) {
        /* 2. MOVE: rapid J1 waist slew with subtle arrival overshoot & dress-pack cable whip. */
        const mt = (u - pickEnd) / (moveEnd - pickEnd);
        const s = servoEase(mt, 0.032);
        const arc = Math.sin(Math.max(0, Math.min(1, mt)) * Math.PI) * 105;
        const p = lerp3(pickClear, startP.pos, s);
        pose = {
            pos: [p[0], p[1], p[2] + arc],
            pitch: 0.18 * (1 - s) + startP.pitch * s,
            yaw: -0.20 * (1 - s) + startP.yaw * s,
            roll: 0.22 * (1 - s) + startP.roll * s,
            phase: 'MOVE', step: 'MOVE',
            holding: carries,
            working: false,
            sway: 0.95 * Math.sin(mt * Math.PI) - 0.22 * Math.sin(mt * Math.PI * 2),
            toolPulse: mt,
        };
    } else if (u <= workEnd) {
        /* 3. WELD / PLACE / CUT / COAT / TORQ: execute 3D fixture toolpath. */
        const pu = (u - moveEnd) / (workEnd - moveEnd);
        pose = processPathPose(prog, pu, sku, partId);
        pose.phase = workStep;
        pose.step = workStep;
        pose.holding = carries && pu < 0.82;
        pose.working = true;
        pose.sway = 0.34 * Math.sin(pu * Math.PI * 4);
        pose.toolPulse = pu;
    } else {
        /* 4. HOME: retract clear of fixture and settle smoothly back at HOME. */
        const t = (u - workEnd) / (1 - workEnd);
        let pos, pitch, yaw, roll, sway;
        if (t < 0.45) {
            const rt = t / 0.45;
            const s = servoEase(rt, 0.018);
            pos = lerp3(endP.pos, placeClear, s);
            pitch = endP.pitch * (1 - s) + 0.18 * s;
            yaw = endP.yaw * (1 - s) + 0.20 * s;
            roll = endP.roll * (1 - s);
            sway = -0.45 * Math.sin(rt * Math.PI);
        } else {
            const ht = (t - 0.45) / 0.55;
            const s = servoEase(ht, 0.025);
            pos = lerp3(placeClear, HOME_POSE.pos, s);
            pitch = 0.18 * (1 - s) + HOME_POSE.pitch * s;
            yaw = 0.20 * (1 - s);
            roll = 0;
            sway = -0.78 * Math.sin(ht * Math.PI);
        }
        pose = {
            pos, pitch, yaw, roll,
            phase: 'HOME', step: 'HOME',
            holding: false,
            working: false,
            sway,
            toolPulse: t,
        };
    }

    if (mode === 'down') { pose.phase = 'FAULT'; pose.step = 'FAULT'; pose.working = false; pose.sway = 0; }
    else if (mode === 'andon') { pose.phase = 'ANDON'; pose.step = 'ANDON'; pose.working = false; pose.sway = 0; }
    return pose;
}

const trailCache = new Map();
const staticIkCache = new Map();
function getProcessTrail(prog, sku, partId) {
    const slot = prog === 'PACK' ? (partId || 0) % 6 : 0;
    const key = prog + ':' + sku + ':' + slot;
    let trail = trailCache.get(key);
    if (!trail) {
        trail = [];
        for (let k = 0; k <= 24; k++) {
            trail.push(processPathPose(prog, k / 24, sku, slot).pos);
        }
        if (trailCache.size > 64) trailCache.clear();
        trailCache.set(key, trail);
    }
    return trail;
}

function robotCellTelemetry(st, m) {
    const prog = st.rm.program;
    const task = CELL_TASK[prog] || CELL_TASK.ROBOT;
    const fam = fanucFamilyFor(prog);
    const jSpec = fam.joints;
    const wc = fam.wristCoupling;
    const mode = m ? m.mode : 'starve';
    const moving = mode === 'run' || mode === 'setup';
    const tau = Math.max(1, mode === 'setup' ? (m.setupTotal || 3) : (m ? m.tau : 6));
    const u = m ? Math.max(0, Math.min(1, m.u)) : 0;

    const pNow = sampleCellPose(prog, m, u);
    const q = ik6(pNow.pos, pNow.pitch, pNow.yaw, pNow.roll, null, fam);
    const fk = fk6(q);
    const singularityGuard = Math.abs(Math.sin(q[4])) < 0.14;

    const dq = [0, 0, 0, 0, 0, 0];
    const ddq = [0, 0, 0, 0, 0, 0];
    let tcpVelVec = [0, 0, 0];
    let tcpSpeedMmS = 0;
    if (moving) {
        const du = 0.008;
        const dt = du * tau;
        const p1 = sampleCellPose(prog, m, Math.max(0, u - du));
        const p2 = sampleCellPose(prog, m, Math.max(0, u - 2 * du));
        const q1 = ik6(p1.pos, p1.pitch, p1.yaw, p1.roll, q, fam);
        const q2 = ik6(p2.pos, p2.pitch, p2.yaw, p2.roll, q1, fam);
        const fk1 = fk6(q1);
        tcpVelVec = [
            (fk.tcp[0] - fk1.tcp[0]) / dt,
            (fk.tcp[1] - fk1.tcp[1]) / dt,
            (fk.tcp[2] - fk1.tcp[2]) / dt,
        ];
        tcpSpeedMmS = Math.hypot(tcpVelVec[0], tcpVelVec[1], tcpVelVec[2]);
        for (let i = 0; i < 6; i++) {
            const wLim = ((jSpec[i].wMax || 180) * Math.PI) / 180;
            const aLim = ((jSpec[i].aMax || 360) * Math.PI) / 180;
            const v1 = Math.max(-wLim, Math.min(wLim, wrapDiff(q[i], q1[i]) / dt));
            const v0 = Math.max(-wLim, Math.min(wLim, wrapDiff(q1[i], q2[i]) / dt));
            dq[i] = v1;
            ddq[i] = Math.max(-aLim, Math.min(aLim, (v1 - v0) / dt));
        }
    }

    /* 4-axis parallel-link palletizer (M-410iC/185): mechanical parallelogram keeps flange permanently horizontal */
    if (fam.axes === 4) {
        q[3] = 0;
        q[4] = -(q[1] + q[2]);
        dq[3] = 0;
        dq[4] = -(dq[1] + dq[2]);
    }

    /* Fanuc spherical-wrist bevel coupling (J4/J5 drive shafts mechanically couple into J6 motor) */
    const dq6Motor = dq[5] + wc.k46 * dq[3] + wc.k56 * dq[4];
    const dq5Motor = dq[4] + wc.k45 * dq[3];

    const softMargins = jSpec.map((sp, i) => {
        const deg = q[i] * 180 / Math.PI;
        return Math.max(0, Math.round(Math.min(deg - sp.limMin, sp.limMax - deg)));
    });
    let peakVelPct = 0;
    for (let i = 0; i < 6; i++) {
        if (!jSpec[i].wMax) continue;
        const wAbs = i === 5 ? Math.abs(dq6Motor) : (i === 4 ? Math.abs(dq5Motor) : Math.abs(dq[i]));
        const pct = Math.min(100, (wAbs * 180 / Math.PI / jSpec[i].wMax) * 100);
        if (pct > peakVelPct) peakVelPct = pct;
    }

    const sku = skuTestOverride || (m && m.busy && m.busy.sku) || (m && m.lastSku) || 'A';
    const partId = (m && m.busy && m.busy.id) || 0;
    const pDyn = payloadDynamics(prog, sku, pNow.holding);

    const g = 9.81;
    const a2 = ROBOT_DH.A2 / 1000, d4 = ROBOT_DH.D4 / 1000, d6 = ROBOT_DH.D6 / 1000;
    const m2 = 28, m3 = 22, mp = pDyn.totalKg;
    const s2 = Math.sin(q[1]), s23 = Math.sin(q[1] + q[2]);
    const toolR = Math.hypot(fk.z6[0], fk.z6[1]);
    const g2 = g * (m2 * (a2 * 0.5) * s2 + m3 * (a2 * s2 + (d4 * 0.5) * s23) + mp * (a2 * s2 + d4 * s23 + d6 * toolR));
    const g3 = g * (m3 * (d4 * 0.5) * s23 + mp * (d4 * s23 + d6 * toolR));
    const g5 = g * mp * d6 * toolR;
    const procLoad = pNow.working && prog === 'ASSY' ? 18 : (pNow.working ? 4 : 0);

    const iScale = pNow.holding ? pDyn.inertiaMult : 0.92;
    const dynJ2 = Math.abs(jSpec[1].inertia * iScale * ddq[1]);
    const torques = [
        Math.abs(jSpec[0].inertia * iScale * ddq[0] + 2.4 * dq[0]),
        Math.abs(g2 + jSpec[1].inertia * iScale * ddq[1]),
        Math.abs(g3 + jSpec[2].inertia * iScale * ddq[2]),
        Math.abs(jSpec[3].inertia * ddq[3] + 0.8 * dq[3] + procLoad * 0.35),
        Math.abs(g5 + jSpec[4].inertia * ddq[4]),
        Math.abs(jSpec[5].inertia * ddq[5] + 0.3 * dq[5] + procLoad),
    ];
    let rmsRatio = 0;
    for (let i = 0; i < 6; i++) {
        const r = Math.min(1.2, torques[i] / Math.max(1, jSpec[i].tMax));
        rmsRatio += r * r;
    }
    const i2tPct = Math.min(99, Math.max(14, Math.round(Math.sqrt(rmsRatio / 6) * 112 + (st.degraded ? 16 : 0))));
    const trail = getProcessTrail(prog, sku, partId);

    return {
        prog, eoat: task.eoat, sku, mode, fam, jSpec,
        phase: pNow.phase, step: pNow.step,
        holding: pNow.holding, working: pNow.working,
        sway: pNow.sway || 0, toolPulse: pNow.toolPulse || 0,
        q, dq, dq5Motor, dq6Motor, torques, fk, trail,
        mu: fk.mu,
        singularityGuard,
        payload: {
            eoatKg: pDyn.eoatKg,
            partKg: pDyn.partKg,
            totalKg: pDyn.totalKg,
            loadedKg: pDyn.loadedKg,
            maxKg: pDyn.maxKg,
            payloadPct: pDyn.payloadPct,
            inertiaDeltaS: pDyn.inertiaDeltaS,
            staticJ2Nm: Math.round(Math.abs(g2)),
            dynJ2Nm: Math.round(dynJ2),
            i2tPct,
        },
        u,
        tcpVelVec,
        tcpSpeedMmS: Math.round(tcpSpeedMmS),
        peakVelPct: Math.min(100, Math.round(peakVelPct)),
        softMargins,
        overridePct: (mode === 'down' || mode === 'andon') ? 0 : (m && m.dcsHold ? 0 : (st.degraded ? 78 : 100)),
        dcsHold: !!(m && m.dcsHold),
        degraded: !!st.degraded,
        down: mode === 'down' || mode === 'andon',
    };
}

