// Independent expectations for the installed robots and physical cell dimensions.
export const ROBOTS = {
  'R-2000iC/210F': { reach: 2655, axes: 6, base: 1.22 },
  'M-710iC/50': { reach: 2050, axes: 6, base: 0.94 },
  'M-410iC/185': { reach: 3143, axes: 4, base: 1.30 },
  'P-250iB/15': { reach: 2800, axes: 6, base: 1.02 },
  'LR Mate 200iD': { reach: 717, axes: 6, base: 0.62 },
  'CRX-10iA/L': { reach: 1418, axes: 6, base: 0.62 },
};

// [robot, part height, part depth, fixture height, fixture half-depth]
// Geometry is the original elevation geometry, converted to millimeters below.
const rows = {
  DOCK:   ['M-410iC/185',   10, 34,  70, 55],
  KITT:   ['M-710iC/50',    23, 28,  78, 55],
  ASRS:   ['M-410iC/185',   23, 28, 137, 88],
  PRESS:  ['R-2000iC/210F', 15, 33, 145, 55],
  CNC:    ['M-710iC/50',    20, 40, 132, 55],
  LASER:  ['M-710iC/50',    21, 21, 126, 55],
  WELD:   ['R-2000iC/210F', 23, 30, 132, 76],
  ROBOT:  ['M-710iC/50',    15, 33,  65, 88],
  GANTRY: ['R-2000iC/210F', 15, 33, 140, 88],
  ASSY:   ['M-710iC/50',    24, 20, 111, 55],
  PAINT:  ['P-250iB/15',    38, 32, 151, 79],
  VISION: ['LR Mate 200iD', 19, 30, 132, 55],
  METRO:  ['LR Mate 200iD', 19, 30, 138, 55],
  TEST:   ['LR Mate 200iD', 21, 21, 111, 55],
  PACK:   ['M-410iC/185',   30, 30,  68, 55],
};

export const STATIONS = Object.fromEntries(Object.entries(rows).map(([prog, row]) => {
  const [model, height, depth, fixtureHeight, fixtureDepth] = row;
  const robot = ROBOTS[model];
  const k = 0.168 * 1645 / robot.reach;
  const mm = value => Math.round(value * 1.04 / k);
  return [prog, {
    model, ...robot, k,
    part: { width: mm(prog === 'PACK' ? 46 : 48), height: mm(height), depth: mm(depth) },
    fixture: { height: mm(fixtureHeight), depth: mm(2 * fixtureDepth) },
  }];
}));
