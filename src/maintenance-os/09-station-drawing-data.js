/* Station-specific fixtures, workpieces, and process descriptions shared by
   the process line, the focused elevation, and the focused plan. */
const CELL_DRAW = {
    DOCK:   { fixture: 'DEPALLETIZING PALLET', part: 'STAMPED BLANK', process: 'VACUUM DEPALLETIZING', seat: 22 },
    KITT:   { fixture: 'DIVIDED KIT CART',     part: 'KIT TRAY',      process: 'KIT PICKING',          seat: 48 },
    ASRS:   { fixture: 'STORAGE RACK',         part: 'STORAGE TOTE',  process: 'RACK SHUTTLE',         seat: 62 },
    PRESS:  { fixture: 'H-FRAME PRESS',        part: 'PRESSED PANEL', process: 'DIE FORMING',          seat: 48 },
    CNC:    { fixture: 'CNC MACHINING CENTER', part: 'MACHINED HOUSING', process: 'CNC MACHINING',     seat: 52 },
    LASER:  { fixture: 'SLAT CUTTING BED',     part: 'CUT FENDER',    process: 'FIBER LASER CUTTING',  seat: 62 },
    WELD:   { fixture: 'WELD POSITIONER',      part: 'WELDED FRAME',  process: 'MIG WELDING',          seat: 62 },
    ROBOT:  { fixture: 'TRANSFER ROLLER NEST', part: 'DOOR PANEL',    process: 'VACUUM TRANSFER',      seat: 52 },
    GANTRY: { fixture: 'OVERHEAD GANTRY',      part: 'LIFT PANEL',    process: 'SERVO LIFTING',        seat: 38 },
    ASSY:   { fixture: 'ASSEMBLY NEST',        part: 'BOLTED HOUSING',process: 'NUTRUNNER ASSEMBLY',   seat: 60 },
    PAINT:  { fixture: 'SPRAY BOOTH',          part: 'COATED HOOD',   process: 'SPRAY COATING',        seat: 40 },
    VISION: { fixture: 'BACKLIT CAMERA ARCH',  part: 'INSPECTED PANEL',process: 'CAMERA INSPECTION',   seat: 56 },
    METRO:  { fixture: 'GRANITE CMM BRIDGE',   part: 'MEASURED PANEL',process: 'OPTICAL MEASUREMENT',  seat: 48 },
    TEST:   { fixture: 'PROBE TEST BED',       part: 'TESTED FENDER', process: 'END-OF-LINE TEST',     seat: 58 },
    PACK:   { fixture: 'PALLETIZING PALLET',   part: 'PACKING CARTON',process: 'FORK PALLETIZING',     seat: 16 },
};

const CELL_ROBOT_DRAW = {
    'R-2000iC/210F': { bulk: 1.30, base: 1.22 },
    'M-710iC/50':    { bulk: 0.86, base: 0.94 },
    'M-410iC/185':   { bulk: 1.16, base: 1.30 },
    'P-250iB/15':    { bulk: 0.72, base: 1.02 },
    'LR Mate 200iD': { bulk: 0.50, base: 0.62 },
    'CRX-10iA/L':    { bulk: 0.58, base: 0.62 },
};

function cellDrawSpec(prog) {
    return CELL_DRAW[prog] || CELL_DRAW.ROBOT;
}

