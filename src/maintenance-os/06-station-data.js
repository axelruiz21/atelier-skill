/* ================= MODULE 04 · LEAN SERIAL LINE & DCS INTERLOCKS ================= */

const LINE_ORDER = [
    'DOCK', 'KITT', 'ASRS', 'PRESS', 'CNC', 'LASER', 'WELD', 'ROBOT', 'GANTRY',
    'ASSY', 'PAINT', 'VISION', 'METRO', 'TEST', 'PACK',
];
const SUPPORT = ['CRIB', 'AGV', 'PLC', 'MECH'];
/* Nominal process time, seconds — balanced to an ~14.7 s line takt at
   62% demand so healthy stations sit below takt and degraded/bottleneck
   cells visibly break takt and govern throughput. */
const PROCESS = {
    DOCK: 5.2, KITT: 7.0, ASRS: 8.2, PRESS: 9.1, CNC: 9.6,
    LASER: 9.3, WELD: 10.1, ROBOT: 8.8, GANTRY: 8.6, ASSY: 9.7,
    PAINT: 9.8, VISION: 5.6, METRO: 6.6, TEST: 8.6, PACK: 6.0,
};
const SUPPORT_OEM = {
    PLC: 'SIEMENS S7-1517F', AGV: 'SEW MOVIGEAR', MECH: 'FANUC / SEW', CRIB: 'VED SPARES',
};
/* Wall time to process time: 11× keeps each PICK→MOVE→WORK→HOME cycle
   crisp and readable on mobile while tracking all 6 articulated joints. */
const TIME_SCALE = 11;
/* Conveyor transfer travel time between adjacent stations (process seconds). */
const TRANSIT_TIME = 1.45;
/* Rolling horizon for rate, Little's law, FPY, and OEE (process seconds). */
const WINDOW = 120;

let lineState = null;
let plantSig = '';
let stationHits = [];

/* ---- Senior Reliability & Plant OEM Data Catalog (Deterministic Sample Data) ---- */
const OEM_PROFILE = {
    DOCK:   { robot: 'FANUC M-410iC/185',  ctrl: 'R-30iB Plus', aux: 'Siemens RF340R · SEW MGFA',       oem: 'RFID/SEW',  beta: 1.35, eta: 2400, codes: ['RF340R-E04', 'SEW-F08', 'SRVO-050'] },
    KITT:   { robot: 'FANUC M-20iD/25',    ctrl: 'R-30iB Plus', aux: 'Siemens RF380R · Atlas PF6000',   oem: 'RFID/AC',   beta: 1.48, eta: 2150, codes: ['RF340R-E04', 'PF6K-E204', 'MOTN-017'] },
    ASRS:   { robot: 'FANUC M-410iC/185',  ctrl: 'R-30iB Plus', aux: 'SEW MDX61B · S7-1517F PN',        oem: 'SEW/PLC',   beta: 1.85, eta: 2200, codes: ['SEW-F08', 'S7-F012', 'SRVO-023'] },
    PRESS:  { robot: 'FANUC R-2000iC/210F',ctrl: 'R-30iB Plus', aux: 'Siemens S7-1517F · ET 200SP',     oem: 'FANUC/PLC', beta: 2.35, eta: 1850, codes: ['SRVO-050', 'SRVO-053', 'S7-F012'] },
    CNC:    { robot: 'FANUC M-20iD/25',    ctrl: 'R-30iB Plus', aux: 'Siemens S7-1517F · SEW MDX61B',   oem: 'FANUC/SEW', beta: 2.10, eta: 1950, codes: ['SRVO-053', 'SEW-F08', 'SRVO-062'] },
    LASER:  { robot: 'FANUC M-710iC/50',   ctrl: 'R-30iB Plus', aux: 'Siemens ET 200SP · PROFIsafe',    oem: 'FANUC/PLC', beta: 1.92, eta: 2050, codes: ['MOTN-017', 'S7-F012', 'SRVO-023'] },
    WELD:   { robot: 'FANUC R-2000iC/210F',ctrl: 'R-30iB Plus', aux: 'Siemens S7-1517F · Dress-Pack',   oem: 'FANUC',     beta: 2.65, eta: 1620, codes: ['SRVO-050', 'SRVO-053', 'SRVO-062'] },
    ROBOT:  { robot: 'FANUC M-20iD/25',    ctrl: 'R-30iB Plus', aux: 'SEW MOVIGEAR · S7-1517F PN',      oem: 'FANUC/SEW', beta: 1.78, eta: 2100, codes: ['SRVO-050', 'MOTN-017', 'SEW-F08'] },
    GANTRY: { robot: 'FANUC R-2000iC/210F',ctrl: 'R-30iB Plus', aux: 'SEW MDX61B · S7-1517F PN',        oem: 'SEW/FANUC', beta: 2.20, eta: 1900, codes: ['SEW-F08', 'SRVO-023', 'MOTN-049'] },
    ASSY:   { robot: 'FANUC M-710iC/50',   ctrl: 'R-30iB Plus', aux: 'Atlas Copco PF6000 · RF340R',     oem: 'ATLAS/RFID',beta: 2.05, eta: 1740, codes: ['PF6K-E204', 'RF340R-E04', 'SRVO-050'] },
    PAINT:  { robot: 'FANUC P-250iB/15',   ctrl: 'R-30iB Plus', aux: 'Siemens ET 200SP Ex · SEW',       oem: 'FANUC/PLC', beta: 2.40, eta: 1780, codes: ['SRVO-053', 'MOTN-017', 'S7-F012'] },
    VISION: { robot: 'FANUC LR Mate 200iD',ctrl: 'R-30iB Mate', aux: 'Siemens RF380R · S7-1517F',       oem: 'RFID/PLC',  beta: 0.78, eta: 2900, codes: ['RF340R-E04', 'S7-F012', 'MOTN-017'] },
    METRO:  { robot: 'FANUC LR Mate 200iD',ctrl: 'R-30iB Mate', aux: 'Siemens S7-1517F · RF340R',       oem: 'PLC/RFID',  beta: 0.85, eta: 2800, codes: ['S7-F012', 'RF340R-E04', 'MOTN-049'] },
    TEST:   { robot: 'FANUC LR Mate 200iD',ctrl: 'R-30iB Mate', aux: 'Atlas Copco PF6000 · RF380R',     oem: 'ATLAS/PLC', beta: 1.12, eta: 2350, codes: ['PF6K-E204', 'S7-F012', 'RF340R-E04'] },
    PACK:   { robot: 'FANUC M-410iC/185',  ctrl: 'R-30iB Plus', aux: 'SEW MOVIGEAR · RF340R',           oem: 'SEW/RFID',  beta: 1.55, eta: 2450, codes: ['SEW-F08', 'RF340R-E04', 'SRVO-023'] },
};

const ALARM_PLAYBOOK = [
    { code: 'SRVO-050', oem: 'FANUC R-30iB', meaning: 'Collision Detect (disturbance torque spike)',
      response: 'Inspect EOAT & fixture clearance, pull J1–J6 disturbance log, verify TCP offset & dress-pack snags before reset.' },
    { code: 'SRVO-062', oem: 'FANUC R-30iB', meaning: 'BZAL — Pulsecoder backup battery voltage zero',
      response: 'Replace 4× D-cell battery pack with power ON, reset BZAL ($MCR.$SPC_RESET), run Quick Master & verify witness marks.' },
    { code: 'SRVO-053', oem: 'FANUC R-30iB', meaning: 'Excessive disturbance torque / reducer binding',
      response: 'Sample RV-C grease for Fe wear debris, verify 90 VDC brake release & servo amp temperature, schedule reducer inspection.' },
    { code: 'SRVO-023', oem: 'FANUC R-30iB', meaning: 'Stop error excess (position tracking lag)',
      response: 'Check motor/pulsecoder cable shield continuity, inspect backlash under load, verify servo gain tuning.' },
    { code: 'MOTN-017', oem: 'FANUC R-30iB', meaning: 'Limit error / J5 wrist singularity approach',
      response: 'Audit TP path near J5=0°, confirm UFRAME/UTOOL calibration and $PARAM_GROUP soft axis limits.' },
    { code: 'MOTN-049', oem: 'FANUC R-30iB', meaning: 'Attempt to move without calibrated mastering',
      response: 'Perform zero-position mastering after servo/reducer work and validate repeatability on master gauge pin.' },
    { code: 'S7-F012',  oem: 'SIEMENS S7-1517F', meaning: 'PROFINET IRT / PROFIsafe watchdog timeout',
      response: 'Check ET 200SP F-DI/F-DQ channel diagnostics, light-curtain mute relays, and Scalance switch port CRC counters.' },
    { code: 'SEW-F08',  oem: 'SEW MDX61B', meaning: 'Speed monitoring / conveyor brake trip',
      response: 'Clear roller conveyor jam, test motor thermistor (TF) & BG1.5 brake rectifier, log inverter I²t thermal margin.' },
    { code: 'RF340R-E04', oem: 'SIEMENS RFID', meaning: 'RF340R / RF380R carrier tag read timeout',
      response: 'Check MDS D424 pallet transponder gap (≤ 25 mm), inspect RF186C cyclic status and weld-EMI grounding.' },
    { code: 'PF6K-E204', oem: 'ATLAS COPCO', meaning: 'Power Focus 6000 torque/angle NOK (Cpk drift)',
      response: 'Inspect Tensor STR61 reaction bar & bit wear, review rundown trace, execute 25-cycle torque audit before release.' },
];
const ALARM_BY_CODE = Object.fromEntries(ALARM_PLAYBOOK.map(a => [a.code, a]));

const AXIS_SPEC = [
    { ax: 'J1', red: 'RV-320C', baseT: 42, baseI: 6.4, baseC: 44 },
    { ax: 'J2', red: 'RV-320C', baseT: 58, baseI: 9.2, baseC: 52 },
    { ax: 'J3', red: 'RV-160C', baseT: 48, baseI: 7.4, baseC: 48 },
    { ax: 'J4', red: 'RV-40E',  baseT: 31, baseI: 3.6, baseC: 41 },
    { ax: 'J5', red: 'CSF-20',  baseT: 36, baseI: 3.9, baseC: 43 },
    { ax: 'J6', red: 'CSF-14',  baseT: 24, baseI: 2.8, baseC: 39 },
];

const SPARES_CATALOG = [
    { part: 'A06B-6240-H209', oem: 'FANUC',   desc: '3-Axis Servo Amp Module',  ved: 'VITAL',     min: 2, lead: '6 wk' },
    { part: 'RV-160C-121',    oem: 'FANUC',   desc: 'J2/J3 Cycloidal Reducer',  ved: 'VITAL',     min: 2, lead: '8 wk' },
    { part: 'A98L-0031-0028', oem: 'FANUC',   desc: 'Pulsecoder D-Cell Pack',   ved: 'ESSENTIAL', min: 12, lead: '1 wk' },
    { part: '6ES7 517-3FP00', oem: 'SIEMENS', desc: 'S7-1517F-3 PN/DP CPU',     ved: 'VITAL',     min: 1, lead: '5 wk' },
    { part: '6GT2801-2BA10',  oem: 'SIEMENS', desc: 'SIMATIC RF340R Reader',    ved: 'ESSENTIAL', min: 3, lead: '2 wk' },
    { part: 'MDX61B0055-5A3', oem: 'SEW',     desc: 'MOVIDRIVE B 5.5 kW',       ved: 'VITAL',     min: 2, lead: '4 wk' },
    { part: '8436-6130-15',   oem: 'ATLAS',   desc: 'Tensor STR61 Nutrunner',   ved: 'ESSENTIAL', min: 2, lead: '3 wk' },
    { part: 'DP-R2K-210F',    oem: 'FANUC',   desc: 'Corrugated Dress-Pack',    ved: 'ESSENTIAL', min: 3, lead: '2 wk' },
];

