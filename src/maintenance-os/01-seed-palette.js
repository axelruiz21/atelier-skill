/* ============================================================================
   MAINTENANCE OS — FANUC 6-AXIS RELIABILITY WORKBENCH (Single-File Architecture)
   ============================================================================
   MODULE 01 · Deterministic PRNG & Seed Kit (Math.random ONLY in Reroll)
   MODULE 02 · Plant Floor Geometry, Calendar & Architectural Palette
   MODULE 03 · Fanuc Multi-Family DH Kinematics, Wrist Coupling & Payload Dynamics
   MODULE 04 · Lean Serial Line, DCS Space Check Interlocks & OEE Engine
   MODULE 05 · Factory-Floor Bay & 6-Axis CAD Canvas Renderer
   MODULE 06 · Reliability Engineering, Weibull / Kijima & FMEA Model
   MODULE 07 · Shift 1 (06:00–14:00) Timeline & Live Replay Engine
   MODULE 08 · 5-Tab Workbench Renderers, Focus Ribbon & Interactive SVGs
   MODULE 09 · Telemetry Data Contract (v1.1) & Public Adapter API
   MODULE 10 · Interactive Console, Keyboard Shortcuts & Event Wiring
   ============================================================================ */

/* ================= MODULE 01 · DETERMINISTIC GENERATIVE KIT =================
   Reproducibility contract: composition code never calls Math.random();
   everything flows from one seed. Math.random appears exactly once,
   in the Reroll handler — choosing a new seed is navigation, not drawing. */

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const rng = {
    shuffle: (r, arr) => {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(r() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    },
};

function exportName(title, seed) {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return `${slug}_seed-${seed}.png`;
}

function mix(a, b) {
    let x = (Math.imul(a >>> 0, 0x9E3779B1) ^ (b >>> 0)) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x85EBCA6B) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xC2B2AE35) >>> 0;
    return (x ^ (x >>> 16)) >>> 0;
}

/* ================= MODULE 02 · PLANT GEOMETRY & PALETTE ================= */

const W = 1960, H = 1260;
const PLAN = { x: 64, y: 48, w: 1832, h: 968 };
const SANS = '"Helvetica Neue", Inter, Arial, sans-serif';
const MONO = '"Space Mono", "Courier New", monospace';
const INK = '#181b1f';
const MUTE = '#6b7178';

/* Restrained industrial palette (60% warm paper/floor, 30% desaturated
   Fanuc ochre & cool machined slate, 10% sage run / terracotta fault / amber). */
const PAL = {
    paper:       '#fcfbf8',
    floor:       '#f3f0e8',
    floorDeep:   '#eae6dc',
    floorLine:   '#ddd8cc',
    guardLine:   '#cfd3d7',
    guardPost:   '#464e57',
    ink:         '#181b1f',
    mute:        '#6b7178',
    /* Desaturated Fanuc ochre (warm upper-left light -> mid -> warm-umber shadow) */
    fanucHi:     '#e5ca80',
    fanucMid:    '#cba752',
    fanucSh:     '#9a7a33',
    fanucLine:   '#242018',
    /* Idle receded stone (low value contrast & chroma so active/fault read first) */
    idleHi:      '#ece9e1',
    idleMid:     '#dedad0',
    idleSh:      '#c9c5bb',
    idleSlate:   '#a8aeb5',
    idleLine:    '#8c9299',
    /* Cool machined steel & cast iron (cool shadows contrasting warm ochre) */
    steelHi:     '#c4cbd1',
    steelMid:    '#828b95',
    slate:       '#434c56',
    shadow:      '#252b33',
    castShadow:  'rgba(35, 41, 48, 0.11)',
    /* Status accents harmonized with the ochre/slate/vellum palette */
    run:         '#245938',
    runSoft:     'rgba(36, 89, 56, 0.16)',
    fault:       '#a33226',
    faultSoft:   'rgba(163, 50, 38, 0.11)',
    faultSlate:  '#69727b',
    derate:      '#b87a24',
    arcCore:     '#d97b2e',
    arcGlow:     'rgba(217, 123, 46, 0.24)',
    mist:        'rgba(142, 152, 162, 0.26)',
};

/* Hartwell Assembly Plant mark: a stamped nameplate with a cut corner,
   an H bay frame, and one ochre datum at the crossing. */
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

