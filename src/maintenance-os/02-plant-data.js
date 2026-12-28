const SITES = [
    'Atelier Line 01', 'River Line', 'Atlas Works', 'Ordinal Plant',
    'Kiln Annex', 'South Dock', 'Range Two', 'Stack West',
    'Annex Four', 'Court Line', 'Vault Works', 'Lantern Bay',
];

/* id, criticality, affinity [air, power, coolant, safety]
   Criticality is line-stop weight: a robot, a welder, a laser, or the
   PLC cabinet outranks a dock or a crib when the crew is short. */
const DECK = [
    ['ROBOT',  5, [0.92, 0.96, 0.55, 0.94]],
    ['WELD',   5, [0.78, 0.90, 0.84, 0.88]],
    ['LASER',  5, [0.70, 0.92, 0.90, 0.86]],
    ['PLC',    5, [0.28, 0.94, 0.22, 0.80]],
    ['CNC',    4, [0.74, 0.88, 0.96, 0.62]],
    ['PRESS',  4, [0.80, 0.84, 0.48, 0.90]],
    ['GANTRY', 4, [0.46, 0.90, 0.30, 0.78]],
    ['ASSY',   4, [0.84, 0.72, 0.18, 0.70]],
    ['AGV',    4, [0.22, 0.86, 0.10, 0.82]],
    ['TEST',   4, [0.66, 0.78, 0.24, 0.60]],
    ['PAINT',  4, [0.94, 0.64, 0.72, 0.86]],
    ['ASRS',   3, [0.20, 0.80, 0.08, 0.66]],
    ['VISION', 3, [0.58, 0.76, 0.12, 0.40]],
    ['METRO',  3, [0.48, 0.70, 0.16, 0.34]],
    ['DOCK',   2, [0.36, 0.44, 0.10, 0.52]],
    ['PACK',   2, [0.62, 0.50, 0.08, 0.36]],
    ['KITT',   2, [0.40, 0.42, 0.06, 0.28]],
    ['CRIB',   1, [0.18, 0.24, 0.04, 0.16]],
];

const SERVICES = [
    { id: 'AIR', name: 'Air',     k: 1.55, life: 1180, every: 130 },
    { id: 'PWR', name: 'Power',   k: 1.32, life: 1480, every: 190 },
    { id: 'CLT', name: 'Coolant', k: 1.44, life: 1280, every: 150 },
    { id: 'SAF', name: 'Safety',  k: 1.72, life: 1880, every: 280 },
];

