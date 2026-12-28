/* ================= MODULE 03 · FANUC 6-AXIS KINEMATICS & DYNAMICS ================= */

/* Standard 6R serial manipulator reference geometry (scaled to 1645mm cell bay)
   plus real Fanuc OEM spec-family DH & joint-limit profiles with J4-J6 wrist coupling. */
const ROBOT_DH = { D1: 445, A1: 150, A2: 700, D4: 795, D6: 135 };
const JOINT_SPEC = [
    { id: 'J1', role: 'WAIST',  wMax: 175, tMax: 240, inertia: 18,  limMin: -185, limMax: 185 },
    { id: 'J2', role: 'SHLDR',  wMax: 175, tMax: 320, inertia: 24,  limMin: -105, limMax: 145 },
    { id: 'J3', role: 'ELBOW',  wMax: 175, tMax: 190, inertia: 12,  limMin: -165, limMax: 230 },
    { id: 'J4', role: 'W-ROLL', wMax: 360, tMax: 65,  inertia: 2.2, limMin: -200, limMax: 200 },
    { id: 'J5', role: 'W-PTCH', wMax: 360, tMax: 65,  inertia: 2.0, limMin: -135, limMax: 135 },
    { id: 'J6', role: 'FLANGE', wMax: 500, tMax: 40,  inertia: 0.8, limMin: -360, limMax: 360 },
];

const FANUC_FAMILIES = {
    'R-2000iC/210F': {
        key: 'R-2000iC/210F', model: 'FANUC R-2000iC/210F', ctrl: 'R-30iB Plus', axes: 6, axesLabel: '6-Axis',
        payloadMax: 210, reachMm: 2655, repeatMm: 0.05, massKg: 1090, baseMm: 740,
        isoFlange: 'ISO 9409-1-160-6-M12', isoShort: 'ISO-160',
        signature: 'J2 nitrogen gas balancer · cast J2/J3 housings · rear counterweight · hollow wrist',
        dhMm: { D1: 670, A1: 312, A2: 1075, A3: 225, D4: 1280, D6: 215 },
        wristCoupling: { k45: 0.08, k46: -0.14, k56: 0.22 },
        joints: [
            { id: 'J1', role: 'WAIST',  wMax: 120, aMax: 240, tMax: 980,  inertia: 42,  limMin: -185, limMax: 185 },
            { id: 'J2', role: 'SHLDR',  wMax: 105, aMax: 210, tMax: 1350, inertia: 58,  limMin: -60,  limMax: 76  },
            { id: 'J3', role: 'ELBOW',  wMax: 110, aMax: 230, tMax: 740,  inertia: 28,  limMin: -132, limMax: 180 },
            { id: 'J4', role: 'W-ROLL', wMax: 140, aMax: 320, tMax: 210,  inertia: 5.8, limMin: -360, limMax: 360 },
            { id: 'J5', role: 'W-PTCH', wMax: 140, aMax: 320, tMax: 210,  inertia: 5.2, limMin: -125, limMax: 125 },
            { id: 'J6', role: 'FLANGE', wMax: 220, aMax: 480, tMax: 145,  inertia: 2.4, limMin: -360, limMax: 360 },
        ],
    },
    'M-710iC/50': {
        key: 'M-710iC/50', model: 'FANUC M-710iC/50', ctrl: 'R-30iB Plus', axes: 6, axesLabel: '6-Axis',
        payloadMax: 50, reachMm: 2050, repeatMm: 0.04, massKg: 560, baseMm: 530,
        isoFlange: 'ISO 9409-1-100-6-M8', isoShort: 'ISO-100',
        signature: 'Slim cast J2/J3 · inline rear J4/J5 drive pack · clamped dresspack · hollow wrist',
        dhMm: { D1: 565, A1: 150, A2: 870, A3: 170, D4: 1016, D6: 175 },
        wristCoupling: { k45: 0.06, k46: -0.12, k56: 0.19 },
        joints: [
            { id: 'J1', role: 'WAIST',  wMax: 175, aMax: 360, tMax: 420, inertia: 24,  limMin: -180, limMax: 180 },
            { id: 'J2', role: 'SHLDR',  wMax: 175, aMax: 350, tMax: 560, inertia: 30,  limMin: -90,  limMax: 135 },
            { id: 'J3', role: 'ELBOW',  wMax: 175, aMax: 360, tMax: 310, inertia: 15,  limMin: -160, limMax: 220 },
            { id: 'J4', role: 'W-ROLL', wMax: 250, aMax: 520, tMax: 115, inertia: 3.1, limMin: -360, limMax: 360 },
            { id: 'J5', role: 'W-PTCH', wMax: 250, aMax: 520, tMax: 115, inertia: 2.9, limMin: -125, limMax: 125 },
            { id: 'J6', role: 'FLANGE', wMax: 355, aMax: 720, tMax: 78,  inertia: 1.3, limMin: -360, limMax: 360 },
        ],
    },
    'M-410iC/185': {
        key: 'M-410iC/185', model: 'FANUC M-410iC/185', ctrl: 'R-30iB Plus', axes: 4, axesLabel: '4-Axis Parallel',
        payloadMax: 185, reachMm: 3143, repeatMm: 0.08, massKg: 1600, baseMm: 840,
        isoFlange: 'ISO 9409-1-160-6-M12', isoShort: 'ISO-160',
        signature: '4-axis parallel-link palletizer · rear J3 crank & stabilizer truss · self-leveling J4 wrist',
        dhMm: { D1: 720, A1: 240, A2: 1160, A3: 0, D4: 1350, D6: 215 },
        wristCoupling: { k45: 0.04, k46: -0.09, k56: 0.16 },
        joints: [
            { id: 'J1', role: 'WAIST',  wMax: 140, aMax: 260, tMax: 890,  inertia: 38,  limMin: -180, limMax: 180 },
            { id: 'J2', role: 'L-ARM',  wMax: 115, aMax: 220, tMax: 1180, inertia: 52,  limMin: -60,  limMax: 85  },
            { id: 'J3', role: 'U-ARM',  wMax: 125, aMax: 240, tMax: 680,  inertia: 26,  limMin: -140, limMax: 170 },
            { id: 'J4', role: 'LEVEL',  wMax: 0,   aMax: 0,   tMax: 180,  inertia: 4.5, limMin: -5,   limMax: 5   },
            { id: 'J5', role: 'PLINK',  wMax: 0,   aMax: 0,   tMax: 180,  inertia: 4.2, limMin: -180, limMax: 180 },
            { id: 'J6', role: 'J4-YAW', wMax: 300, aMax: 580, tMax: 125,  inertia: 2.0, limMin: -360, limMax: 360 },
        ],
    },
    'P-250iB/15': {
        key: 'P-250iB/15', model: 'FANUC P-250iB/15', ctrl: 'R-30iB Mate', axes: 6, axesLabel: '6-Axis Paint',
        payloadMax: 15, reachMm: 2800, repeatMm: 0.10, massKg: 530, baseMm: 580,
        isoFlange: 'ISO 9409-1-63-4-M6', isoShort: 'ISO-63',
        signature: 'ATEX Class I Div 1 purged motor shrouds · 3-roll offset hollow paint wrist · rubber bellows',
        dhMm: { D1: 580, A1: 150, A2: 1100, A3: 150, D4: 1250, D6: 180 },
        wristCoupling: { k45: 0.10, k46: -0.18, k56: 0.25 },
        joints: [
            { id: 'J1', role: 'WAIST',  wMax: 145, aMax: 300, tMax: 240, inertia: 16,  limMin: -165, limMax: 165 },
            { id: 'J2', role: 'SHLDR',  wMax: 140, aMax: 290, tMax: 310, inertia: 20,  limMin: -75,  limMax: 145 },
            { id: 'J3', role: 'ELBOW',  wMax: 150, aMax: 310, tMax: 185, inertia: 11,  limMin: -140, limMax: 220 },
            { id: 'J4', role: 'W-ROLL', wMax: 420, aMax: 840, tMax: 58,  inertia: 1.9, limMin: -360, limMax: 360 },
            { id: 'J5', role: 'W-PTCH', wMax: 420, aMax: 840, tMax: 58,  inertia: 1.8, limMin: -135, limMax: 135 },
            { id: 'J6', role: 'FLANGE', wMax: 600, aMax: 1100,tMax: 36,  inertia: 0.7, limMin: -360, limMax: 360 },
        ],
    },
    'LR Mate 200iD': {
        key: 'LR Mate 200iD', model: 'FANUC LR Mate 200iD', ctrl: 'R-30iB Mate', axes: 6, axesLabel: '6-Axis Compact',
        payloadMax: 7, reachMm: 717, repeatMm: 0.01, massKg: 25, baseMm: 190,
        isoFlange: 'ISO 9409-1-31.5-4-M5', isoShort: 'ISO-31.5',
        signature: 'Ultra-compact 25 kg tabletop arm on riser · internal air/Ethernet routing · ±0.01 mm',
        dhMm: { D1: 330, A1: 50, A2: 330, A3: 35, D4: 335, D6: 80 },
        wristCoupling: { k45: 0.05, k46: -0.11, k56: 0.18 },
        joints: [
            { id: 'J1', role: 'WAIST',  wMax: 450, aMax: 900, tMax: 95,  inertia: 5.2, limMin: -170, limMax: 170 },
            { id: 'J2', role: 'SHLDR',  wMax: 380, aMax: 760, tMax: 120, inertia: 6.4, limMin: -100, limMax: 145 },
            { id: 'J3', role: 'ELBOW',  wMax: 520, aMax: 1040,tMax: 78,  inertia: 3.6, limMin: -142, limMax: 215 },
            { id: 'J4', role: 'W-ROLL', wMax: 550, aMax: 1100,tMax: 32,  inertia: 0.9, limMin: -190, limMax: 190 },
            { id: 'J5', role: 'W-PTCH', wMax: 545, aMax: 1090,tMax: 32,  inertia: 0.8, limMin: -125, limMax: 125 },
            { id: 'J6', role: 'FLANGE', wMax: 1000,aMax: 1800,tMax: 20,  inertia: 0.35,limMin: -360, limMax: 360 },
        ],
    },
    'CRX-10iA/L': {
        key: 'CRX-10iA/L', model: 'FANUC CRX-10iA/L', ctrl: 'R-30iB Mini Plus', axes: 6, axesLabel: '6-Axis Cobot',
        payloadMax: 10, reachMm: 1418, repeatMm: 0.04, massKg: 40, baseMm: 190,
        isoFlange: 'ISO 9409-1-50-4-M6', isoShort: 'ISO-50',
        signature: 'Smooth pinch-free white/sage tubes · force-limited joints · sweeping offset wrist',
        dhMm: { D1: 250, A1: 0, A2: 710, A3: 0, D4: 540, D6: 160 },
        wristCoupling: { k45: 0.0, k46: 0.0, k56: 0.0 },
        joints: [
            { id: 'J1', role: 'WAIST',  wMax: 120, aMax: 240, tMax: 110, inertia: 4.6, limMin: -180, limMax: 180 },
            { id: 'J2', role: 'SHLDR',  wMax: 120, aMax: 240, tMax: 140, inertia: 5.8, limMin: -180, limMax: 180 },
            { id: 'J3', role: 'ELBOW',  wMax: 180, aMax: 360, tMax: 90,  inertia: 3.1, limMin: -270, limMax: 270 },
            { id: 'J4', role: 'W-ROLL', wMax: 180, aMax: 380, tMax: 42,  inertia: 1.1, limMin: -190, limMax: 190 },
            { id: 'J5', role: 'W-PTCH', wMax: 180, aMax: 380, tMax: 42,  inertia: 1.0, limMin: -180, limMax: 180 },
            { id: 'J6', role: 'FLANGE', wMax: 180, aMax: 420, tMax: 30,  inertia: 0.5, limMin: -225, limMax: 225 },
        ],
    },
};

function fanucFamilyFor(prog) {
    if (prog === 'PRESS' || prog === 'WELD' || prog === 'GANTRY') return FANUC_FAMILIES['R-2000iC/210F'];
    if (prog === 'DOCK' || prog === 'ASRS' || prog === 'PACK') return FANUC_FAMILIES['M-410iC/185'];
    if (prog === 'PAINT') return FANUC_FAMILIES['P-250iB/15'];
    if (prog === 'METRO' || prog === 'VISION' || prog === 'TEST') return FANUC_FAMILIES['LR Mate 200iD'];
    return FANUC_FAMILIES['M-710iC/50'];
}

const CELL_TASK = {
    DOCK:   { va: 0.48, payload: 16, smed: false, robot: false, eoat: 'DEPALLET' },
    KITT:   { va: 0.55, payload: 9,  smed: false, robot: false, eoat: 'KIT PICK' },
    ASRS:   { va: 0.52, payload: 18, smed: false, robot: false, eoat: 'SHUTTLE' },
    PRESS:  { va: 0.64, payload: 17, smed: true,  robot: true,  eoat: 'DIE LOADER' },
    CNC:    { va: 0.78, payload: 15, smed: true,  robot: true,  eoat: 'CHUCK GRIP' },
    LASER:  { va: 0.75, payload: 12, smed: true,  robot: true,  eoat: 'FIBER HEAD' },
    WELD:   { va: 0.72, payload: 11, smed: true,  robot: true,  eoat: 'MIG TORCH' },
    ROBOT:  { va: 0.56, payload: 18, smed: true,  robot: true,  eoat: 'VAC GRIP' },
    GANTRY: { va: 0.54, payload: 20, smed: false, robot: false, eoat: 'SERVO LIFT' },
    ASSY:   { va: 0.68, payload: 14, smed: true,  robot: true,  eoat: 'NUTRUNNER' },
    PAINT:  { va: 0.74, payload: 8,  smed: true,  robot: true,  eoat: 'HVLP GUN' },
    VISION: { va: 0.72, payload: 6,  smed: false, robot: false, eoat: 'LINE CAM' },
    METRO:  { va: 0.66, payload: 7,  smed: false, robot: true,  eoat: 'OPTIC CMM' },
    TEST:   { va: 0.70, payload: 9,  smed: true,  robot: true,  eoat: 'EOL PROBE' },
    PACK:   { va: 0.58, payload: 16, smed: true,  robot: true,  eoat: 'PALLET GRIP' },
};

const SKUS = ['A', 'B', 'C'];
const SKU_MULT = { A: 1.0, B: 1.14, C: 0.88 };
const SKU_DZ   = { A: 0,   B: 52,   C: -44 };
const SKU_MASS_KG = { A: 14, B: 28, C: 9 };
const EOAT_MASS_KG = {
    DOCK: 16, KITT: 8, ASRS: 19, PRESS: 24, CNC: 15, LASER: 11, WELD: 18,
    ROBOT: 17, GANTRY: 26, ASSY: 12, PAINT: 8, VISION: 4, METRO: 5, TEST: 7, PACK: 22,
};

