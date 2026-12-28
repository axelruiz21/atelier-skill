function cellPartState(m, pose) {
    const present = !!(m && m.busy);
    const held = present && !!(pose && pose.holding);
    const sku = skuTestOverride || (present && m.busy.sku) || (m && m.lastSku) || 'A';
    return {
        present, held, seated: present && !held, sku,
        mode: m ? m.mode : 'starve',
        working: !!(present && pose && pose.working && m.mode === 'run' && !m.dcsHold),
        phase: pose ? pose.phase : 'IDLE',
        pulse: pose ? (pose.toolPulse || 0) : 0,
        u: m ? Math.max(0, Math.min(1, m.u || 0)) : 0,
    };
}

function cellColors(state) {
    const idle = state.mode === 'starve';
    const alert = state.mode === 'down' || state.mode === 'andon';
    return {
        line: alert ? PAL.fault : (idle ? PAL.idleLine : PAL.ink),
        dark: idle ? PAL.idleSlate : PAL.slate,
        mid: idle ? PAL.idleSh : PAL.steelMid,
        light: idle ? PAL.idleHi : PAL.steelHi,
        pale: idle ? PAL.floor : PAL.paper,
        ochre: idle ? PAL.idleMid : PAL.fanucMid,
        brass: idle ? PAL.idleLine : PAL.fanucSh,
        deep: PAL.floorDeep,
        green: idle ? PAL.idleMid : '#b7c8b8',
    };
}

function cellPen(cx, cy, s, lw, state, sy = s) {
    const c = cellColors(state);
    const finish = fill => {
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        ctx.strokeStyle = c.line;
        ctx.lineWidth = lw;
        ctx.stroke();
    };
    return {
        c,
        X: x => cx + x * s,
        Y: y => cy + y * sy,
        rect(x, y, w, h, fill) {
            if (fill) { ctx.fillStyle = fill; ctx.fillRect(cx + x * s, cy + y * sy, w * s, h * sy); }
            ctx.strokeStyle = c.line; ctx.lineWidth = lw;
            ctx.strokeRect(cx + x * s, cy + y * sy, w * s, h * sy);
        },
        poly(pts, fill, close = true) {
            ctx.beginPath();
            pts.forEach((p, i) => {
                if (i === 0) ctx.moveTo(cx + p[0] * s, cy + p[1] * sy);
                else ctx.lineTo(cx + p[0] * s, cy + p[1] * sy);
            });
            if (close) { ctx.closePath(); finish(fill); }
            else { ctx.strokeStyle = c.line; ctx.lineWidth = lw; ctx.stroke(); }
        },
        line(pts, color, width) {
            ctx.beginPath();
            pts.forEach((p, i) => {
                if (i === 0) ctx.moveTo(cx + p[0] * s, cy + p[1] * sy);
                else ctx.lineTo(cx + p[0] * s, cy + p[1] * sy);
            });
            ctx.strokeStyle = color || c.dark;
            ctx.lineWidth = width || Math.max(0.8, lw * 0.6);
            ctx.stroke();
        },
        circle(x, y, r, fill, ry) {
            ctx.beginPath();
            ctx.ellipse(cx + x * s, cy + y * sy, Math.max(0.1, r * s), Math.max(0.1, (ry || r) * sy), 0, 0, Math.PI * 2);
            finish(fill);
        },
        dot(x, y, r, fill) {
            ctx.fillStyle = fill || c.dark;
            ctx.beginPath();
            if (sy === s) ctx.arc(cx + x * s, cy + y * s, Math.max(0.1, r * s), 0, Math.PI * 2);
            else ctx.ellipse(cx + x * s, cy + y * sy, Math.max(0.1, r * s), Math.max(0.1, r * sy), 0, 0, Math.PI * 2);
            ctx.fill();
        },
    };
}

/* Formed sheet workpieces: bent flanges, return lips, and a stamped SKU. */
function drawCellPart(x, y, size, prog, state, view, lw, physical = false) {
    let p = cellPen(x, y, size / 40, lw, state);
    if (physical) {
        const plan = view === 'plan';
        const key = Object.prototype.hasOwnProperty.call(CELL_PHYSICAL_MM, prog) ? prog : 'ROBOT';
        const dims = cellPhysicalDimensions(prog).part;
        const k = cellReachScale(plan, fanucFamilyFor(prog));
        const [left, top, right, bottom] = CELL_PART_ART[key][plan ? 1 : 0];
        size = dims.width * k * 40 / (right - left);
        const sx = dims.width * k / (right - left);
        const sy = (plan ? dims.depth : dims.height) * k / (bottom - top);
        p = cellPen(x - (left + right) / 2 * sx, y - (top + bottom) / 2 * sy, sx, lw, state, sy);
    }
    const c = p.c;
    const idle = state.mode === 'starve';
    const fill = state.sku === 'B' ? c.light : (state.sku === 'C' ? c.pale : (idle ? PAL.idleMid : '#d9d2bf'));
    const flange = idle ? PAL.idleSh : (state.sku === 'B' ? PAL.steelMid : '#bfb69f');
    const plan = view === 'plan';
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineJoin = 'round';

    const sideFlanges = (bottom, top, half = 20) => {
        [-1, 1].forEach(d => {
            p.poly([[d*(half-5),top],[d*half,top],[d*half,bottom-3],
                    [d*(half+4),bottom-3],[d*(half+4),bottom],[d*(half-5),bottom]], flange);
        });
    };

    if (prog === 'DOCK') {
        if (plan) {
            p.poly([[-24,-13],[-20,-17],[20,-17],[24,-13],[24,13],[20,17],[-20,17],[-24,13]], flange);
            p.rect(-18,-11,36,22,fill);
            p.line([[-18,-11],[-24,-13]],c.dark); p.line([[18,-11],[24,-13]],c.dark);
            p.line([[-18,11],[-24,13]],c.dark); p.line([[18,11],[24,13]],c.dark);
            p.circle(-14,-5,1.8,c.pale); p.circle(14,5,1.8,c.pale);
        } else {
            p.poly([[-24,-5],[-24,5],[24,5],[24,-5],[20,-5],[20,1],[-20,1],[-20,-5]], fill);
            p.line([[-20,3],[20,3]],c.dark);
            p.line([[-24,-5],[-17,-5]],c.line); p.line([[17,-5],[24,-5]],c.line);
        }
    } else if (prog === 'KITT' || prog === 'ASRS') {
        if (plan) {
            p.poly([[-23,-14],[23,-14],[23,14],[-23,14]],flange);
            p.rect(-17,-9,34,18,fill);
            p.line([[-23,-14],[-17,-9]],c.dark); p.line([[23,-14],[17,-9]],c.dark);
            p.line([[-23,14],[-17,9]],c.dark); p.line([[23,14],[17,9]],c.dark);
            if (prog === 'KITT') {
                p.line([[-8,-9],[-8,9]],c.dark); p.line([[8,-9],[8,9]],c.dark);
            }
        } else {
            p.poly([[-24,-12],[-24,-8],[-20,-8],[-16,11],[16,11],[20,-8],[24,-8],[24,-12],
                    [16,-12],[12,6],[-12,6],[-16,-12]],fill);
            p.line([[-16,8],[16,8]],c.dark);
            if (prog === 'KITT') {
                p.line([[-8,-8],[-8,6]],c.dark); p.line([[8,-8],[8,6]],c.dark);
            } else {
                p.line([[-17,-2],[17,-2]],c.mid);
            }
        }
    } else if (prog === 'PRESS' || prog === 'ROBOT' || prog === 'GANTRY') {
        if (plan) {
            p.poly([[-24,-13],[12,-17],[24,-8],[24,16],[-24,16]],flange);
            p.poly([[-18,-9],[11,-12],[18,-5],[18,10],[-18,10]],fill);
            p.poly([[-11,-5],[9,-6],[12,1],[9,5],[-11,5]],c.pale);
            [[-21,-10],[20,-7],[-21,13],[21,13]].forEach(([a,b])=>p.dot(a,b,1.2,c.line));
        } else {
            p.poly([[-24,7],[-24,3],[-19,3],[-19,-2],[-13,-8],[12,-8],[19,-2],[19,3],[24,3],
                    [24,7],[15,7],[15,0],[10,-4],[-11,-4],[-15,0],[-15,7]],fill);
            p.line([[-12,-6],[11,-6]],c.dark);
            if (prog === 'GANTRY') p.line([[-8,1],[8,1]],c.dark,lw);
            if (prog === 'ROBOT') p.line([[-17,5],[-24,5]],c.dark);
        }
    } else if (prog === 'CNC') {
        if (plan) {
            p.circle(0,0,20,flange);
            p.circle(0,0,14,fill);
            p.circle(0,0,8,c.pale);
            for(let k=0;k<4;k++){const a=Math.PI/4+k*Math.PI/2;p.dot(Math.cos(a)*17,Math.sin(a)*17,1.5,c.line);}
        } else {
            p.poly([[-24,10],[-24,5],[-17,5],[-17,-3],[-11,-3],[-11,-10],[11,-10],[11,-3],[17,-3],[17,5],[24,5],[24,10]],fill);
            p.line([[-17,5],[17,5]],c.dark);
            p.line([[-8,-7],[-8,2]],c.mid); p.line([[8,-7],[8,2]],c.mid);
        }
    } else if (prog === 'LASER' || prog === 'TEST') {
        p.poly([[-24,9],[-24,5],[-20,5],[-20,-3],[-13,-11],[10,-12],[20,-4],[20,5],[24,5],
                [24,9],[10,9],[6,1],[-6,1],[-10,9]],fill);
        p.line([[-16,5],[-16,-2],[-11,-7],[9,-8],[16,-2],[16,5]],c.dark);
        p.circle(12,-3,2.2,c.pale);
        p.circle(-14,-1,1.8,prog==='TEST'?c.brass:c.pale);
        if(plan) p.line([[-10,6],[10,6]],c.mid);
    } else if (prog === 'WELD') {
        if (plan) {
            p.poly([[-24,13],[-24,-5],[-12,-17],[13,-17],[24,-5],[24,13]],flange);
            p.poly([[-18,8],[-18,-3],[-9,-11],[10,-11],[18,-3],[18,8]],fill);
            p.poly([[-12,4],[-12,-1],[-7,-6],[8,-6],[12,-1],[12,4]],c.pale);
        } else {
            p.poly([[-24,10],[-24,6],[-20,6],[-20,-3],[-10,-13],[10,-13],[20,-3],[20,6],[24,6],
                    [24,10]],fill);
            p.poly([[-14,5],[-14,-1],[-7,-8],[7,-8],[14,-1],[14,5]],c.pale);
            p.line([[-20,6],[20,6]],c.dark);
        }
        [[-10,-11],[10,-11],[-19,-2],[19,-2]].forEach(([a,b])=>{
            p.line([[a-2,b-2],[a+2,b+2]],c.brass,lw);
            p.line([[a-2,b+1],[a+2,b-1]],c.brass,lw);
        });
    } else if (prog === 'ASSY') {
        p.poly([[-24,10],[-24,5],[-18,5],[-18,-5],[-12,-10],[12,-10],[18,-5],[18,5],[24,5],[24,10]],fill);
        p.poly([[-13,5],[-13,-3],[-9,-6],[9,-6],[13,-3],[13,5]],flange);
        p.line([[-24,7],[24,7]],c.dark);
        [-21,21].forEach(a=>p.dot(a,7.5,1.2,c.line));
        if(!plan){p.rect(-12,-14,5,4,c.ochre);p.rect(7,-14,5,4,c.ochre);}
    } else if (prog === 'PAINT') {
        const coated = state.working || state.phase === 'HOME';
        const coat = coated && !idle ? c.ochre : fill;
        if (plan) {
            p.poly([[-24,-11],[-19,-16],[16,-16],[24,-9],[24,13],[19,16],[-24,16]],flange);
            p.poly([[-18,-9],[14,-11],[18,-6],[18,10],[-18,11]],coat);
            p.line([[-10,-9],[-11,10]],c.dark); p.line([[10,-10],[11,10]],c.dark);
        } else {
            p.poly([[-13,-22],[12,-22],[16,-15],[16,12],[20,12],[20,16],[-20,16],[-20,12],[-16,12],[-16,-15]],coat);
            p.poly([[-9,-17],[8,-17],[11,-12],[11,11],[-11,11],[-11,-12]],null,false);
            p.line([[-16,-15],[-12,-12]],c.dark);p.line([[16,-15],[11,-12]],c.dark);
        }
    } else if (prog === 'METRO' || prog === 'VISION') {
        if(plan){
            p.poly([[-24,-12],[-10,-12],[-10,-16],[24,-16],[24,14],[-24,14]],flange);
            p.poly([[-18,-7],[-5,-7],[-5,-11],[18,-11],[18,8],[-18,8]],fill);
            [[-21,-9],[21,-13],[-21,11],[21,11]].forEach(([a,b])=>p.dot(a,b,1.1,c.line));
        }else{
            p.poly([[-24,8],[-24,4],[-20,4],[-20,-6],[-8,-6],[-8,-11],[18,-11],[20,-6],[20,4],[24,4],[24,8]],fill);
            p.line([[-16,4],[-16,-2],[-5,-2],[-5,-7],[16,-7],[16,4]],c.dark);
        }
        p.circle(-13,1,2,c.pale); p.circle(13,1,2,c.pale);
    } else if (prog === 'PACK') {
        p.poly([[-17,-10],[-23,-16],[-8,-16],[0,-10],[8,-16],[23,-16],[17,-10],[17,14],[-17,14]],
            idle ? PAL.idleMid : '#d8c49b');
        p.line([[-17,-10],[17,-10]],c.brass);
        p.line([[-13,-6],[-13,10]],c.brass);
        p.line([[13,-6],[13,10]],c.brass);
        if(plan) p.line([[0,-10],[0,14]],c.brass,lw);
    }

    /* Stamped identification tag */
    const phone = phoneFontScale > 0;
    const tag = phone ? PHONE_TYPE / phoneFontScale + 2 : Math.max(8, Math.min(13, size * 0.36));
    const label = state.sku;
    const tx = x + (plan ? 0 : size * 0.02);
    const ty = y + (prog === 'DOCK' && !plan
        ? (state.held ? 1 : -1) * (tag * 0.5 + (physical
            ? cellPhysicalDimensions(prog).part.height*cellReachScale(false,fanucFamilyFor(prog))*.64
            : size * 0.16)) : 0);
    ctx.fillStyle = state.mode === 'down' || state.mode === 'andon' ? PAL.fault : PAL.paper;
    ctx.fillRect(tx - tag / 2, ty - tag / 2, tag, tag);
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = Math.max(.7, lw * .5);
    ctx.strokeRect(tx - tag / 2, ty - tag / 2, tag, tag);
    ctx.fillStyle = state.mode === 'down' || state.mode === 'andon' ? PAL.paper : PAL.ink;
    ctx.font = '700 ' + Math.round(tag * 0.82) + 'px ' + MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, tx, ty + 0.5);
    ctx.restore();
}

function cellPartHalfHeight(prog) {
    if (prog === 'DOCK') return 5 / 40;
    if (prog === 'PAINT') return 16 / 40;
    if (prog === 'PACK') return 14 / 40;
    if (prog === 'WELD' || prog === 'CNC' || prog === 'ASSY') return 10 / 40;
    if (prog === 'KITT') return 10 / 40;
    if (prog === 'ASRS') return 11 / 40;
    if (prog === 'LASER' || prog === 'TEST') return 9 / 40;
    if (prog === 'METRO' || prog === 'VISION') return 8 / 40;
    return 7 / 40;
}

const CELL_FIXTURE_TOP = {
    DOCK:70, KITT:78, ASRS:137, PRESS:145, CNC:132, LASER:126, WELD:132,
    ROBOT:65, GANTRY:140, ASSY:111, PAINT:151, VISION:132, METRO:138, TEST:111, PACK:68
};

/* Station hardware is drawn before the seated workpiece so the part remains visible. */
/* Secondary drafting details recede behind equipment and status indicators. */
function drawLightCellDetail(draw, alpha=.45) {
    const previous=ctx.globalAlpha;
    ctx.globalAlpha=previous*alpha;
    try { draw(); }
    finally { ctx.globalAlpha=previous; }
}

function drawCellHardware(p, prog, state, plan, lw) {
    const c = p.c;
    const bolt = (x,y,r=1.7) => drawLightCellDetail(() => p.circle(x,y,r,c.pale));
    const cableLine = (pts,color,width) => drawLightCellDetail(() => p.line(pts,color,width),.55);
    const closed = state.seated && !(CARRY_PROGS[prog] && state.phase === 'PICK');

    if (!plan) {
        switch(prog) {
        case 'WELD': {
            /* Pneumatic toggle clamps with cylinders, pivots, and pressure pads */
            [-1,1].forEach(d=>{
                const x=d*30;
                p.rect(x-6,-62,12,5,c.mid);
                p.rect(x-5,-76,10,14,c.ochre);
                p.line([[x-5,-71],[x+5,-71]],c.line);
                cableLine([[x,-57],[x,-49],[d*43,-49],[d*43,-30]],c.dark,lw*.8);
                if(closed){
                    p.poly([[x+d*3,-79],[x-d*12,-79],[x-d*15,-73],[x-d*10,-72],[x+d*3,-73]],c.light);
                    p.rect(x-d*13-2,-73,4,5,c.dark);
                }else{
                    p.poly([[x-d*3,-75],[x+d*2,-94],[x+d*7,-92],[x+d*3,-73]],c.light);
                    p.circle(x+d*4,-94,2.5,c.dark);
                }
                bolt(x,-75,2.2);
            });
            /* Parked spare MIG torch, wire feeder, and shielding-gas cylinder */
            p.rect(-34,-43,20,25,c.mid);
            p.circle(-24,-31,6,c.pale); bolt(-24,-31,1.8);
            p.line([[-30,-23],[-18,-23]],c.pale);
            p.rect(20,-43,11,34,c.ochre);
            p.poly([[20,-43],[22,-48],[29,-48],[31,-43]],c.ochre);
            p.rect(24,-52,3,4,c.dark);
            p.line([[20,-30],[31,-30]],c.line);
            cableLine([[-14,-35],[-5,-35],[-5,-112],[8,-122],[25,-122]],c.dark,lw);
            p.poly([[23,-126],[36,-126],[36,-119],[29,-119],[29,-111],[24,-111],[25,-120]],c.ochre);
            p.poly([[23,-125],[16,-125],[12,-116],[16,-114],[19,-121],[23,-121]],c.light);
            p.line([[12,-115],[10,-111]],c.brass,lw);
            p.rect(36,-128,4,15,c.dark);
            break;
        }
        case 'PAINT': {
            /* Pleated supply and exhaust filter cartridges */
            [-41,-14].forEach(x=>{
                p.rect(x,-125,24,20,c.light);
                const pts=[];
                for(let k=0;k<=8;k++) pts.push([x+2+k*2.5,k%2?-108:-122]);
                p.line(pts,c.dark);
            });
            p.rect(33,-101,15,83,c.light);
            for(let k=0;k<3;k++){
                const y=-101+k*27.5;
                p.rect(33,y,15,27.5,c.light);
                const pts=[];
                for(let j=0;j<=8;j++)pts.push([j%2?45:36,y+2+j*3.2]);
                p.line(pts,c.dark);
            }
            /* Fixed spray gun on a booth bracket */
            p.rect(-44,-91,5,30,c.dark);
            p.line([[-39,-78],[-34,-78]],c.line,lw);
            p.poly([[-36,-85],[-22,-85],[-22,-76],[-28,-76],[-28,-65],[-34,-65],[-33,-77],[-36,-77]],c.ochre);
            p.rect(-22,-84,5,7,c.dark);
            p.rect(-34,-94,10,9,c.light);
            p.line([[-27,-75],[-23,-70],[-27,-68]],c.line);
            cableLine([[-31,-65],[-31,-57],[-40,-52],[-40,-17]],c.dark,lw*.8);
            p.circle(-38,-48,4,c.pale);
            p.line([[-38,-48],[-36,-51]],c.line);
            break;
        }
        case 'DOCK':
        case 'PACK': {
            /* Individual deck boards and two forklift tines entering the pallet */
            p.rect(-48,-16,96,5,c.brass);
            for(let x=-36;x<48;x+=12)p.line([[x,-16],[x,-11]],c.line);
            drawLightCellDetail(()=>[-46,-6,34].forEach(x=>{p.dot(x+3,-13.5,1,c.line);p.dot(x+9,-13.5,1,c.line);}));
            p.rect(49,-48,5,40,c.dark);
            p.poly([[49,-11],[49,-7],[-40,-7],[-40,-5],[54,-5],[54,-11]],c.ochre);
            p.poly([[52,-10],[-35,-10],[-39,-8],[52,-8]],c.mid);
            p.rect(48,-48,7,5,c.light);
            p.line([[51,-40],[55,-40]],c.line);
            if(prog==='PACK'){
                p.line([[12,-55],[46,-55]],c.brass);
                p.line([[12,-29],[46,-29]],c.brass);
            }else{
                [-50,45].forEach(x=>{bolt(x+2.5,-56,1.3);bolt(x+2.5,-35,1.3);});
            }
            break;
        }
        case 'KITT':
            p.line([[-43,-48],[-43,-70],[-35,-70]],c.line,lw);
            p.rect(-47,-73,14,4,c.ochre);
            [-32,32].forEach(x=>{bolt(x,-6,2);p.rect(x-3,-15,6,4,c.mid);});
            [-35,-11,13].forEach(x=>p.line([[x+7,-31],[x+14,-31]],c.line));
            break;
        case 'ASRS':
            [-46,46].forEach(x=>{for(let y=-126;y<0;y+=16)p.dot(x,y,1.2,c.pale);});
            p.rect(-40,-62,80,3,c.ochre);
            p.rect(34,-70,7,12,c.dark);
            cableLine([[-37,-116],[-7,-116]],c.dark);
            cableLine([[4,-116],[36,-116]],c.dark);
            break;
        case 'PRESS':
            [-43,43].forEach(x=>{
                p.line([[x,-126],[x,-44]],c.light,lw);
                bolt(x,-137,2.5);
                p.rect(x-7,-8,14,8,c.light);bolt(x,-4,1.6);
            });
            p.circle(0,-137,5,c.pale);p.line([[0,-137],[3,-140]],c.line);
            [-30,30].forEach(x=>p.rect(x-4,-48,8,8,c.ochre));
            break;
        case 'CNC':
            p.rect(30,-115,11,22,c.dark);
            p.rect(32,-113,7,8,c.green);
            bolt(35,-98,1.5);
            cableLine([[35,-80],[35,-62]],c.line,lw+1);
            cableLine([[-36,-110],[-25,-110],[-20,-101],[-15,-99]],c.brass,lw+1);
            [-43,43].forEach(x=>bolt(x,-125,1.6));
            p.rect(-30,-30,22,12,c.light);
            break;
        case 'LASER':
            p.rect(-30,-120,12,8,c.mid);
            p.poly([[-29,-112],[-19,-112],[-21,-101],[-24,-96],[-27,-101]],c.ochre);
            cableLine([[-24,-120],[-24,-123],[38,-123],[38,-70]],c.dark);
            p.rect(-20,-25,40,5,c.mid);
            [-42,42].forEach(x=>bolt(x,-55,1.8));
            break;
        case 'ROBOT':
            for(let k=-42;k<=42;k+=14)p.dot(k,-47,1.3,c.line);
            p.rect(20,-39,17,12,c.ochre);
            p.line([[20,-33],[36,-33]],c.line);
            p.rect(-48,-68,7,3,c.light);p.rect(41,-68,7,3,c.light);
            [-39,39].forEach(x=>bolt(x,-8,1.6));
            break;
        case 'GANTRY': {
            const gx=state.working?-20+state.pulse*40:0;
            p.circle(gx-7,-126,2.5,c.pale);p.circle(gx+7,-126,2.5,c.pale);
            p.line([[gx,-101],[gx,-94],[gx+4,-91],[gx+6,-95]],c.line,lw);
            [-44,44].forEach(x=>{
                p.rect(x-7,-5,14,5,c.light);
                for(let y=-120;y<-10;y+=22)p.dot(x,y,1.3,c.pale);
            });
            break;
        }
        case 'ASSY':
            p.rect(3,-108,12,23,c.light);
            p.line([[3,-102],[15,-102]],c.dark);
            p.rect(6,-85,6,9,c.dark);
            cableLine([[9,-108],[9,-116],[28,-116],[28,-111]],c.dark);
            p.rect(-24,-47,48,13,c.mid);
            p.line([[-5,-41],[5,-41]],c.pale,lw);
            [-39,39].forEach(x=>bolt(x,-7,1.6));
            break;
        case 'VISION':
            p.line([[-35,-91],[-35,-66]],c.pale);
            p.line([[34,-91],[34,-66]],c.pale);
            p.rect(-11,-101,22,4,c.light);
            cableLine([[0,-132],[0,-137],[47,-137],[47,-56]],c.dark);
            [-43,43].forEach(x=>{bolt(x,-127,1.7);bolt(x,-60,1.7);});
            break;
        case 'METRO': {
            const gx=state.working?-18+state.pulse*36:16;
            p.line([[-32,-131],[32,-131]],c.dark);
            for(let x=-30;x<=30;x+=6)p.line([[x,-131],[x,x%12===0?-128:-129.5]],c.line,.7);
            [-40,40].forEach(x=>{
                p.rect(x-7,-53,14,5,c.ochre);
                bolt(x,-120,1.6);
                p.rect(x*.72-7,-5,14,5,c.light);
            });
            p.line([[gx,-104],[gx,-98]],c.line);
            p.line([[gx-5,-100],[gx+5,-100]],c.line);
            p.circle(gx-5,-100,1.5,c.brass);p.circle(gx+5,-100,1.5,c.brass);
            p.rect(-12,-29,24,15,c.light);
            p.rect(-9,-26,18,8,c.dark);
            p.line([[-7,-22],[-3,-24],[1,-21],[6,-23]],c.green);
            break;
        }
        case 'TEST':
            [-22,22].forEach(x=>{
                p.line([[x,-55],[x,-70]],c.line,lw);
                p.circle(x,-72,2.5,c.ochre);
            });
            cableLine([[40,-51],[40,-35],[12,-35],[12,-43]],c.brass,lw);
            p.rect(-28,-40,40,10,c.mid);
            for(let x=-24;x<10;x+=7)p.dot(x,-35,1.5,c.pale);
            break;
        }
        return;
    }

    /* Plan-view hardware */
    switch(prog){
    case 'WELD':
        [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b])=>{
            const x=a*31,y=b*30;
            p.rect(x-5,y-6,10,12,c.ochre);
            p.poly([[x,y-3],[x-a*(closed?12:2),y-b*(closed?10:-9)],
                    [x-a*(closed?15:5),y-b*(closed?6:-12)],[x,y+3]],c.light);
            bolt(x,y,1.8);
        });
        p.rect(40,-57,17,25,c.mid);
        p.circle(48,-45,5,c.pale);
        cableLine([[40,-45],[30,-55],[8,-61]],c.dark,lw);
        p.poly([[8,-65],[-8,-65],[-8,-58],[3,-58],[3,-51],[8,-51]],c.ochre);
        p.poly([[-8,-64],[-17,-61],[-17,-58],[-8,-59]],c.light);
        break;
    case 'PAINT':
        [-1,1].forEach(side=>{
            [-34,0].forEach(x=>{
                const y=side<0?-74:52;
                p.rect(x,y,30,22,c.light);
                const pts=[];
                for(let j=0;j<=10;j++)pts.push([x+2+j*2.6,j%2?y+19:y+3]);
                p.line(pts,c.dark);
            });
        });
        p.rect(38,-48,13,96,c.light);
        for(let k=0;k<3;k++){
            const y=-48+k*32;
            p.rect(38,y,13,32,c.light);
            const pts=[];
            for(let j=0;j<=8;j++)pts.push([j%2?48:41,y+2+j*3.5]);
            p.line(pts,c.dark);
        }
        p.poly([[-49,-43],[-35,-43],[-35,-35],[-42,-35],[-42,-27],[-48,-27]],c.ochre);
        p.rect(-35,-42,5,6,c.dark);
        cableLine([[-46,-27],[-47,30],[-40,43]],c.dark);
        break;
    case 'DOCK':
    case 'PACK':
        /* Deck boards, stringers, and paired fork tines */
        for(let k=-43;k<=31;k+=18){
            drawLightCellDetail(()=>{p.dot(-43,k+6,1.2,c.line);p.dot(43,k+6,1.2,c.line);});
            p.line([[-30,k+6],[-12,k+6]],c.brass,.7);
        }
        p.rect(57,-34,6,68,c.dark);
        [-23,17].forEach(y=>{
            p.poly([[57,y],[-36,y],[-42,y+3],[-36,y+6],[57,y+6]],c.light);
            p.line([[-32,y+3],[54,y+3]],c.mid,.7);
        });
        break;
    case 'METRO':
        p.line([[-46,-54],[-46,54]],c.pale);
        p.line([[45,-54],[45,54]],c.pale);
        for(let y=-48;y<=48;y+=12){
            p.line([[-49,y],[-43,y]],c.mid,.7);
            p.line([[43,y],[49,y]],c.mid,.7);
        }
        p.rect(-8,-49,18,18,c.light);
        p.circle(1,-40,4,c.dark);
        [[-36,-48],[36,48]].forEach(([x,y])=>bolt(x,y,2));
        break;
    case 'ASRS':
    case 'GANTRY':
        [-47,47].forEach(x=>[-70,0,70].forEach(y=>bolt(x,y,1.8)));
        break;
    case 'PRESS':
        [[-43,-43],[43,-43],[-43,43],[43,43]].forEach(([x,y])=>p.rect(x-4,y-4,8,8,c.ochre));
        p.line([[-32,0],[-25,0]],c.line);p.line([[25,0],[32,0]],c.line);
        break;
    case 'CNC':
        p.rect(43,-30,12,25,c.dark);p.rect(45,-27,8,10,c.green);
        bolt(49,-11,2);
        break;
    case 'LASER':
        p.rect(-10,-68,20,13,c.dark);p.circle(0,-61,4,c.ochre);
        [-51,51].forEach(x=>[-50,50].forEach(y=>bolt(x,y,1.6)));
        break;
    case 'VISION':
        p.rect(-10,-68,20,16,c.dark);p.circle(0,-60,5,c.light);
        [-46,46].forEach(x=>[-44,44].forEach(y=>bolt(x,y,1.7)));
        break;
    default:
        [[-40,-38],[40,-38],[-40,38],[40,38]].forEach(([x,y])=>bolt(x,y,1.8));
    }
}

/* Hatched mounting footprint beneath each fixture and robot pedestal. */
function drawCellFloor(cx, floor, s, prog, state, view, left, right, physical = false) {
    const c=cellColors(state);
    ctx.save();
    ctx.globalAlpha *= .5;
    ctx.setLineDash([]);
    const idle=state.mode==='starve';
    const ink=state.mode==='down'||state.mode==='andon'?PAL.fault:(idle?PAL.idleLine:PAL.slate);
    const plan=view==='plan';
    const legacyDeep=prog==='ASRS'||prog==='ROBOT'||prog==='GANTRY'?94:(prog==='PAINT'?85:prog==='WELD'?81:72);
    let deep=legacyDeep;
    if(physical&&plan){
        const fixtureHalf=cellPhysicalDimensions(prog).fixture.depth*cellReachScale(true,fanucFamilyFor(prog))/2;
        const nominal=prog==='ASRS'||prog==='ROBOT'||prog==='GANTRY'?88:(prog==='PAINT'?79:prog==='WELD'?76:55);
        deep=fixtureHalf/s+(legacyDeep-nominal);
    }

    const footprint=(x,half,depth)=>{
        let pts;
        if(plan){
            pts=[[x-half,floor-depth],[x+half,floor-depth],[x+half,floor+depth],[x-half,floor+depth]];
        }else{
            pts=[[x-half+5*s,floor-7*s],[x+half+5*s,floor-7*s],
                 [x+half-3*s,floor+5*s],[x-half-3*s,floor+5*s]];
        }
        ctx.beginPath();
        pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));
        ctx.closePath();
        ctx.fillStyle=idle?PAL.floor:PAL.floorDeep;ctx.fill();
        ctx.save();ctx.clip();
        const minY=Math.min(...pts.map(q=>q[1])),maxY=Math.max(...pts.map(q=>q[1]));
        const hh=maxY-minY;
        ctx.beginPath();
        const step=Math.max(4,7*s);
        for(let d=x-half-hh-8;d<x+half+10;d+=step){
            ctx.moveTo(d,maxY);ctx.lineTo(d+hh,minY);
        }
        ctx.strokeStyle=idle?'rgba(120,126,132,0.25)':'rgba(67,76,86,0.38)';
        ctx.lineWidth=.8;ctx.stroke();
        ctx.restore();
        ctx.beginPath();
        pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));
        ctx.closePath();
        ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.stroke();

        const r=Math.max(1.2,2.1*s);
        const bolts=[];
        if(plan){
            [-1,0,1].forEach(a=>[-1,1].forEach(b=>bolts.push([x+a*(half-5*s),floor+b*(depth-5*s)])));
        }else{
            [-1,-.5,.5,1].forEach(a=>{
                bolts.push([x+a*(half-5*s)+3*s,floor-4.5*s]);
                bolts.push([x+a*(half-5*s)-1*s,floor+2.5*s]);
            });
        }
        ctx.beginPath();
        bolts.forEach(([a,b])=>{ctx.moveTo(a+r,b);ctx.arc(a,b,r,0,Math.PI*2);});
        ctx.fillStyle=PAL.paper;ctx.fill();
        ctx.strokeStyle=ink;ctx.lineWidth=.8;ctx.stroke();
    };

    if(!plan && left!=null){
        ctx.save();
        ctx.beginPath();ctx.rect(left,floor-10,right-left,22);ctx.clip();
        ctx.beginPath();
        for(let d=left-12;d<right;d+=8){ctx.moveTo(d,floor+10);ctx.lineTo(d+10,floor);}
        ctx.strokeStyle='rgba(67,76,86,0.30)';ctx.lineWidth=.8;ctx.stroke();
        ctx.restore();
    }
    footprint(cx,58*s,deep*s);
    ctx.restore();
}

function drawCellRobotFootprint(x, y, radius, state, plan) {
    ctx.save();
    ctx.globalAlpha *= .5;
    const ink=state.mode==='down'||state.mode==='andon'?PAL.fault:(state.mode==='starve'?PAL.idleLine:PAL.slate);
    const w=radius*2, h=plan?radius*2:Math.max(8,radius*.38);
    const top=plan?y-radius:y-h*.55;
    ctx.fillStyle=PAL.floorDeep;
    ctx.fillRect(x-radius,top,w,h);
    ctx.save();
    ctx.beginPath();ctx.rect(x-radius,top,w,h);ctx.clip();
    ctx.beginPath();
    for(let d=-radius-h;d<radius;d+=6){ctx.moveTo(x+d,top+h);ctx.lineTo(x+d+h,top);}
    ctx.strokeStyle='rgba(67,76,86,0.38)';ctx.lineWidth=.8;ctx.stroke();
    ctx.restore();
    ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.strokeRect(x-radius,top,w,h);
    ctx.fillStyle=PAL.paper;
    [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b])=>{
        ctx.beginPath();ctx.arc(x+a*(radius-3),top+h/2+b*(h/2-2.5),1.8,0,Math.PI*2);
        ctx.fill();ctx.stroke();
    });
    ctx.restore();
}

function drawCellElevationFixture(cx, floor, s, prog, state, lw, physical = false) {
    const t = physical ? cellFixtureTransform(prog, false) : null;
    const p = t ? cellPen(cx, floor + t.offsetY, t.sx, lw, state, t.sy) : cellPen(cx, floor, s, lw, state);
    const c = p.c;
    const spec = cellDrawSpec(prog);
    const seat = -spec.seat;
    const active = state.working;
    const pulse = state.pulse;
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'butt';

    ctx.fillStyle = PAL.castShadow;
    const shadowScale = t ? t.sx : s;
    ctx.fillRect(cx - 46 * shadowScale, floor - 1, 98 * shadowScale, 4 * shadowScale);

    const legs = (top, half = 40) => {
        p.rect(-half, top, 7, -top, c.dark);
        p.rect(half - 7, top, 7, -top, c.dark);
        p.rect(-half - 3, -4, 13, 4, c.mid);
        p.rect(half - 10, -4, 13, 4, c.mid);
    };
    const pallet = () => {
        p.rect(-48,-16,96,5,c.brass);
        [-46,-6,34].forEach(x => p.rect(x,-11,12,7,c.ochre));
        p.rect(-48,-4,96,4,c.brass);
    };
    const clamps = (half, y) => {
        const closed = state.seated && !(CARRY_PROGS[prog] && state.phase === 'PICK');
        [-1, 1].forEach(d => {
            const x = d * half;
            p.rect(x - 4, y - 8, 8, 8, c.dark);
            if (closed) p.poly([[x,y-7],[x,y-17],[x-d*13,y-17],[x-d*13,y-12]], null, false);
            else p.poly([[x,y-7],[x+d*4,y-22],[x-d*5,y-27]], null, false);
            p.circle(x,y-7,2.4,c.ochre);
        });
    };

    switch (prog) {
        case 'DOCK':
            pallet();
            /* Remaining blanks in the depalletizing stack */
            for (let k = 0; k < 3; k++) p.rect(-34 + k, -19 - k * 3, 68 - k * 2, 3, k % 2 ? c.pale : c.light);
            p.rect(-50,-65,5,65,c.dark);
            p.rect(45,-65,5,65,c.dark);
            p.rect(-50,-70,10,5,c.ochre);
            p.rect(40,-70,10,5,c.ochre);
            break;
        case 'KITT':
            p.rect(-43,-48,86,8,c.light);
            p.rect(-39,-40,5,29,c.dark);
            p.rect(34,-40,5,29,c.dark);
            p.rect(-39,-23,78,5,c.mid);
            [-35,-11,13].forEach(x => p.poly([[x,-36],[x+20,-36],[x+17,-23],[x+3,-23]], c.ochre));
            p.circle(-32,-6,6,c.dark); p.circle(32,-6,6,c.dark);
            p.poly([[43,-40],[49,-40],[49,-78],[42,-78]], null, false);
            break;
        case 'ASRS':
            p.rect(-49,-137,6,137,c.dark);
            p.rect(43,-137,6,137,c.dark);
            [-5,-58,-98,-134].forEach(y => p.rect(-49,y,98,5,c.mid));
            p.line([[-43,-53],[43,-10]], c.mid, lw);
            p.line([[43,-53],[-43,-10]], c.mid, lw);
            p.rect(-37,-121,30,23,c.light);
            p.rect(4,-121,32,23,c.ochre);
            p.rect(-37,-25,27,20,c.ochre);
            p.rect(3,-25,32,20,c.light);
            {
                const sh = active ? Math.sin(pulse * Math.PI * 2) * 8 : 0;
                p.rect(-40 + sh,-62,80,4,c.brass);
            }
            break;
        case 'PRESS': {
            p.rect(-48,-40,96,40,c.mid);
            p.rect(-40,-32,80,22,c.deep);
            p.rect(-49,-137,12,97,c.dark);
            p.rect(37,-137,12,97,c.dark);
            p.rect(-50,-145,100,17,c.ochre);
            p.rect(-10,-128,20,15,c.light);
            const ram = active ? Math.sin(pulse * Math.PI) * 25 : 0;
            p.rect(-5,-114,10,12 + ram,c.light);
            p.rect(-33,-102 + ram,66,10,c.dark);
            p.poly([[-25,-92+ram],[25,-92+ram],[20,-85+ram],[-20,-85+ram]], c.mid);
            p.rect(-38,-48,76,8,c.light);
            break;
        }
        case 'CNC': {
            p.rect(-49,-132,98,132,c.light);
            p.rect(-41,-119,82,73,c.pale);
            p.rect(-41,-40,82,31,c.mid);
            p.line([[0,-38],[0,-11]], c.dark);
            p.rect(34,-128,12,13,c.dark);
            p.rect(-12,-119,24,20,c.dark);
            const sp = active ? 5 + Math.sin(pulse * Math.PI) * 12 : 0;
            p.rect(-7,-99,14,10+sp,c.mid);
            p.line([[0,-89+sp],[0,-80+sp]], c.line, lw);
            p.rect(-34,-52,68,6,c.dark);
            p.rect(-30,-64,9,12,c.ochre);
            p.rect(21,-64,9,12,c.ochre);
            p.rect(-45,-8,12,8,c.dark); p.rect(33,-8,12,8,c.dark);
            break;
        }
        case 'LASER':
            p.poly([[-48,-62],[48,-62],[48,-48],[15,-25],[-15,-25],[-48,-48]], c.light);
            p.rect(-9,-25,18,17,c.mid);
            p.rect(40,-31,10,31,c.dark);
            p.line([[-9,-16],[40,-16]], c.dark, lw + 2);
            legs(-47,46);
            for (let k = -42; k <= 36; k += 13) p.poly([[k,-62],[k+6,-68],[k+12,-62]], c.mid);
            p.rect(-50,-126,100,6,c.dark);
            p.rect(43,-120,7,58,c.dark);
            p.rect(-50,-120,5,58,c.mid);
            p.rect(-38,-116,22,8,c.ochre);
            break;
        case 'WELD':
            /* Rear welding screen and headstock/tailstock positioner */
            p.rect(-48,-132,96,70,c.deep);
            for (let k = -36; k < 48; k += 12) p.line([[k,-130],[k,-64]], c.light);
            for (let k = -118; k < -62; k += 14) p.line([[-47,k],[47,k]], c.light);
            p.rect(-49,-83,12,83,c.dark);
            p.rect(37,-83,12,83,c.dark);
            p.circle(-43,-70,8,c.ochre);
            p.circle(43,-70,8,c.ochre);
            p.rect(-37,-62,74,8,c.light);
            p.line([[-35,-54],[-35,-70],[-37,-70]], c.line, lw);
            p.line([[35,-54],[35,-70],[37,-70]], c.line, lw);
            clamps(30,-62);
            break;
        case 'ROBOT':
            legs(-43,43);
            p.rect(-49,-52,98,10,c.dark);
            for (let k = -42; k <= 42; k += 14) p.circle(k,-47,4,c.pale);
            p.line([[-36,-12],[36,-36]], c.mid, lw);
            p.rect(-48,-65,7,13,c.ochre);
            p.rect(41,-65,7,13,c.ochre);
            break;
        case 'GANTRY':
            p.rect(-50,-140,100,10,c.ochre);
            p.rect(-49,-130,9,130,c.dark);
            p.rect(40,-130,9,130,c.dark);
            p.line([[-40,-108],[-25,-130]], c.line, lw);
            p.line([[40,-108],[25,-130]], c.line, lw);
            {
                const gx = active ? -20 + pulse * 40 : 0;
                p.rect(gx-12,-130,24,10,c.mid);
                p.line([[gx-5,-120],[gx-5,-106]], c.dark);
                p.line([[gx+5,-120],[gx+5,-106]], c.dark);
                p.rect(gx-10,-106,20,5,c.dark);
            }
            p.rect(-36,-38,72,9,c.light);
            p.rect(-30,-29,10,29,c.mid);
            p.rect(20,-29,10,29,c.mid);
            break;
        case 'ASSY':
            legs(-52,43);
            p.rect(-48,-60,96,8,c.light);
            p.rect(-30,-52,60,24,c.deep);
            p.rect(25,-103,6,43,c.dark);
            p.poly([[12,-111],[46,-111],[39,-99],[20,-99]], c.ochre);
            p.line([[17,-99],[8,-82]], c.dark, lw + 1);
            p.rect(-25,-65,7,5,c.mid); p.rect(18,-65,7,5,c.mid);
            clamps(36,-60);
            break;
        case 'PAINT':
            p.rect(-50,-130,100,130,c.pale);
            p.poly([[-50,-130],[-22,-145],[22,-145],[50,-130]], c.light);
            p.rect(-12,-151,24,6,c.mid);
            p.rect(34,-123,12,111,c.light);
            for (let k = -118; k < -14; k += 10) p.line([[35,k],[45,k+5]], c.dark);
            p.rect(-50,-130,6,130,c.dark);
            p.rect(-44,-12,78,12,c.dark);
            for (let k = -40; k < 34; k += 9) p.line([[k,-11],[k,-2]], c.light);
            p.rect(-8,-34,16,22,c.mid);
            p.rect(-34,-40,68,6,c.ochre);
            break;
        case 'VISION':
            legs(-48,43);
            p.rect(-48,-56,96,8,c.light);
            p.rect(-47,-132,8,76,c.dark);
            p.rect(39,-132,8,76,c.dark);
            p.rect(-47,-132,94,9,c.dark);
            p.rect(-13,-123,26,17,c.ochre);
            p.rect(-7,-106,14,6,c.dark);
            p.rect(-35,-60,70,4,c.pale);
            p.rect(-37,-91,5,25,c.ochre);
            p.rect(32,-91,5,25,c.ochre);
            break;
        case 'METRO':
            p.rect(-35,-32,12,32,c.dark); p.rect(23,-32,12,32,c.dark);
            p.rect(-50,-48,100,16,c.mid);
            [[-38,-41],[-24,-37],[-8,-42],[9,-38],[25,-42],[39,-37]].forEach(([a,b]) => p.dot(a,b,1.2,c.dark));
            p.rect(-45,-128,10,80,c.light);
            p.rect(35,-128,10,80,c.light);
            p.rect(-48,-136,96,10,c.light);
            {
                const gx = active ? -18 + pulse * 36 : 16;
                p.rect(gx-7,-138,14,16,c.ochre);
                p.rect(gx-3,-122,6,18,c.dark);
                p.circle(gx,-101,3,c.brass);
            }
            break;
        case 'TEST':
            legs(-43,43);
            p.rect(-48,-51,96,8,c.dark);
            p.rect(-43,-55,86,4,c.light);
            for (let k = -30; k <= 30; k += 10) p.line([[k,-55],[k,-58]], c.brass, lw);
            p.rect(30,-111,20,60,c.light);
            p.rect(33,-106,14,17,c.dark);
            p.line([[34,-98],[37,-98],[39,-103],[42,-93],[46,-98]], c.pale);
            p.circle(36,-77,2.5,active ? PAL.run : c.mid);
            p.circle(44,-77,2.5,c.ochre);
            p.line([[35,-43],[35,-20],[48,-20]], c.dark, lw);
            clamps(34,-55);
            break;
        case 'PACK':
            pallet();
            /* Cartons already stacked at the rear of the pallet */
            p.rect(12,-42,34,26,c.deep);
            p.rect(12,-68,34,26,c.light);
            p.line([[29,-68],[29,-61]], c.brass);
            p.line([[29,-42],[29,-35]], c.brass);
            p.rect(-50,-30,5,30,c.dark);
            break;
    }

    drawCellHardware(p, prog, state, false, lw);

    if (state.seated) {
        const size = 40;
        let y = seat - cellPartHalfHeight(prog) * size;
        let x = 0;
        if (prog === 'DOCK') y -= 9;
        if (prog === 'PACK') x = -17;
        if (prog === 'PAINT') y = seat - 16;
        if (physical) {
            const pos = cellSeatedPartPosition(cx, floor, prog, false);
            drawCellPart(pos[0], pos[1], size * s, prog, state, 'elev', lw, true);
        } else {
            drawCellPart(p.X(x), p.Y(y), size * s, prog, state, 'elev', lw);
        }
    }
    ctx.restore();
}

function drawCellPlanFixture(cx, cy, s, prog, state, lw, physical = false) {
    const t = physical ? cellFixtureTransform(prog, true) : null;
    const p = t ? cellPen(cx, cy + t.offsetY, t.sx, lw, state, t.sy) : cellPen(cx, cy, s, lw, state);
    const c = p.c;
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineJoin = 'miter';

    const clamps = (w, h) => {
        [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([a,b]) => {
            const x = a * w, y = b * h;
            p.rect(x-5,y-5,10,10,c.dark);
            const closed = state.seated;
            p.line([[x,y],[x-a*(closed ? 13 : 3), y-b*(closed ? 10 : -5)]], c.brass, lw + 1);
        });
    };
    const pallet = () => {
        p.rect(-49,-43,98,86,c.deep);
        for (let k = -43; k <= 31; k += 18) p.rect(-49,k,98,12,c.ochre);
    };

    switch (prog) {
        case 'DOCK':
            pallet();
            [[-52,-48],[45,-48],[-52,41],[45,41]].forEach(([x,y]) => p.rect(x,y,7,7,c.dark));
            p.rect(53,-30,10,60,c.dark);
            break;
        case 'KITT':
            p.rect(-48,-43,96,86,c.light);
            for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
                p.rect(-43+col*29,-38+row*26,26,23,(row+col)%2 ? c.pale : c.deep);
                if (row !== 1 || col !== 1) p.dot(-30+col*29,-26+row*26,3.5,c.brass);
            }
            p.line([[48,-30],[57,-30],[57,30],[48,30]], c.line, lw);
            break;
        case 'ASRS':
            p.rect(-48,-88,96,176,c.deep);
            p.rect(-48,-88,6,176,c.dark); p.rect(42,-88,6,176,c.dark);
            [-84,-30,30].forEach(y => {
                p.line([[-42,y],[42,y]], c.line, lw);
            });
            p.rect(-35,-77,30,40,c.light); p.rect(5,-77,30,40,c.ochre);
            p.rect(-35,38,30,40,c.ochre); p.rect(5,38,30,40,c.light);
            p.rect(-40,-25,80,50,c.light);
            p.line([[-55,-88],[-55,88]], c.dark, lw);
            break;
        case 'PRESS':
            p.rect(-50,-49,100,98,c.mid);
            p.rect(-49,-48,13,96,c.dark); p.rect(36,-48,13,96,c.dark);
            p.rect(-32,-37,64,74,c.light);
            p.rect(-24,-27,48,54,c.deep);
            p.circle(0,-43,4,c.ochre); p.circle(0,43,4,c.ochre);
            [[-42,-38],[42,-38],[-42,38],[42,38]].forEach(([x,y]) => p.dot(x,y,2.5,c.pale));
            break;
        case 'CNC':
            p.rect(-52,-65,104,130,c.light);
            p.rect(-44,-56,88,112,c.pale);
            p.circle(0,0,25,c.mid);
            for (let k=0;k<3;k++) {
                const a=k*Math.PI*2/3;
                p.circle(Math.cos(a)*21,Math.sin(a)*21,5,c.ochre);
            }
            p.rect(29,-51,11,102,c.dark);
            for (let k=-43;k<50;k+=15) p.circle(34.5,k,3,c.pale);
            p.line([[-52,-20],[-52,20]], c.brass, lw+2);
            break;
        case 'LASER':
            p.rect(-50,-57,100,114,c.dark);
            p.rect(-44,-51,88,102,c.deep);
            for (let k=-43;k<=43;k+=12) p.line([[-43,k],[43,k]], c.mid, lw);
            p.rect(-55,-65,7,130,c.light); p.rect(48,-65,7,130,c.light);
            p.rect(-55,-65,110,7,c.ochre);
            p.circle(0,68,9,c.mid);
            break;
        case 'WELD':
            p.rect(-38,-39,76,78,c.light);
            p.rect(-53,-20,15,40,c.dark); p.rect(38,-20,15,40,c.dark);
            p.circle(-45,0,5,c.ochre); p.circle(45,0,5,c.ochre);
            clamps(30,29);
            p.poly([[-48,-76],[48,-76],[57,-62]], null, false);
            p.poly([[-48,76],[48,76],[57,62]], null, false);
            break;
        case 'ROBOT':
            p.rect(-43,-86,86,172,c.deep);
            for (let k=-78;k<=78;k+=13) p.rect(-38,k,76,7,c.light);
            p.rect(-48,-86,6,172,c.dark); p.rect(42,-86,6,172,c.dark);
            p.rect(-38,-34,12,8,c.ochre); p.rect(26,26,12,8,c.ochre);
            break;
        case 'GANTRY':
            p.rect(-36,-39,72,78,c.light);
            p.rect(-53,-83,12,166,c.dark); p.rect(41,-83,12,166,c.dark);
            p.rect(-53,-60,106,12,c.ochre);
            p.rect(-10,-63,20,18,c.mid);
            clamps(28,29);
            break;
        case 'ASSY':
            p.rect(-45,-43,90,86,c.light);
            p.rect(-29,-28,58,56,c.deep);
            clamps(36,33);
            p.rect(-35,51,70,25,c.ochre);
            for(let k=0;k<5;k++) p.circle(-25+k*12.5,63,3.2,c.pale);
            p.circle(0,-61,15,c.mid); p.circle(0,-61,6,c.pale);
            break;
        case 'PAINT':
            p.rect(-53,-79,106,158,c.pale);
            p.rect(39,-73,10,146,c.light);
            for(let k=-68;k<72;k+=12) p.line([[40,k],[48,k+6]],c.dark);
            p.circle(0,0,36,c.deep);
            ctx.save(); ctx.setLineDash([4,3]);
            p.circle(0,0,43,null);
            ctx.restore();
            for(let k=-30;k<=30;k+=15) {
                p.line([[k,-72],[k,-53]],c.mid);
                p.line([[k,53],[k,72]],c.mid);
            }
            break;
        case 'VISION':
            p.rect(-43,-43,86,86,c.pale);
            p.rect(-52,-51,12,102,c.dark); p.rect(40,-51,12,102,c.dark);
            ctx.save(); ctx.setLineDash([5,3]);
            p.rect(-46,-10,92,20,null);
            ctx.restore();
            p.rect(-30,-65,60,10,c.ochre);
            p.rect(-30,55,60,10,c.ochre);
            break;
        case 'METRO':
            p.rect(-51,-57,102,114,c.mid);
            p.rect(-44,-50,88,100,c.light);
            p.rect(-51,-57,11,114,c.dark); p.rect(40,-57,11,114,c.dark);
            p.rect(-51,-45,102,10,c.ochre);
            p.circle(27,35,7,c.pale); p.dot(27,35,2,c.dark);
            [[-32,-25],[32, -25],[-32,35]].forEach(([x,y])=>p.circle(x,y,3,c.pale));
            break;
        case 'TEST':
            p.rect(-45,-43,90,86,c.light);
            p.rect(-35,-32,70,64,c.deep);
            for(let a=-27;a<=27;a+=13.5) for(let b=-24;b<=24;b+=12) p.dot(a,b,1.8,c.brass);
            clamps(38,35);
            p.rect(-32,53,64,25,c.dark);
            p.rect(-26,58,30,15,c.green);
            p.circle(13,65,4,c.ochre); p.circle(24,65,4,c.pale);
            break;
        case 'PACK':
            pallet();
            p.rect(3,-39,40,36,c.deep);
            p.rect(3,3,40,36,c.deep);
            p.rect(-43,3,40,36,c.light);
            p.line([[23,-39],[23,-3]],c.brass);
            p.line([[23,3],[23,39]],c.brass);
            p.line([[-23,3],[-23,39]],c.brass);
            break;
    }

    drawCellHardware(p, prog, state, true, lw);

    if (state.seated) {
        const x = prog === 'PACK' ? -23 : 0;
        const y = prog === 'PACK' ? -21 : 0;
        if (physical) {
            const pos = cellSeatedPartPosition(cx, cy, prog, true);
            drawCellPart(pos[0], pos[1], 40 * s, prog, state, 'plan', lw, true);
        } else {
            drawCellPart(p.X(x), p.Y(y), (prog === 'PACK' ? 36 : 43) * s, prog, state, 'plan', lw);
        }
    }
    ctx.restore();
}

