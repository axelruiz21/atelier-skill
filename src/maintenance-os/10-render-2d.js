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

function cellPen(cx, cy, s, lw, state) {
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
        Y: y => cy + y * s,
        rect(x, y, w, h, fill) {
            if (fill) { ctx.fillStyle = fill; ctx.fillRect(cx + x * s, cy + y * s, w * s, h * s); }
            ctx.strokeStyle = c.line; ctx.lineWidth = lw;
            ctx.strokeRect(cx + x * s, cy + y * s, w * s, h * s);
        },
        poly(pts, fill, close = true) {
            ctx.beginPath();
            pts.forEach((p, i) => {
                if (i === 0) ctx.moveTo(cx + p[0] * s, cy + p[1] * s);
                else ctx.lineTo(cx + p[0] * s, cy + p[1] * s);
            });
            if (close) { ctx.closePath(); finish(fill); }
            else { ctx.strokeStyle = c.line; ctx.lineWidth = lw; ctx.stroke(); }
        },
        line(pts, color, width) {
            ctx.beginPath();
            pts.forEach((p, i) => {
                if (i === 0) ctx.moveTo(cx + p[0] * s, cy + p[1] * s);
                else ctx.lineTo(cx + p[0] * s, cy + p[1] * s);
            });
            ctx.strokeStyle = color || c.dark;
            ctx.lineWidth = width || Math.max(0.8, lw * 0.6);
            ctx.stroke();
        },
        circle(x, y, r, fill, ry) {
            ctx.beginPath();
            ctx.ellipse(cx + x * s, cy + y * s, Math.max(0.1, r * s), Math.max(0.1, (ry || r) * s), 0, 0, Math.PI * 2);
            finish(fill);
        },
        dot(x, y, r, fill) {
            ctx.fillStyle = fill || c.dark;
            ctx.beginPath();
            ctx.arc(cx + x * s, cy + y * s, Math.max(0.1, r * s), 0, Math.PI * 2);
            ctx.fill();
        },
    };
}

/* Formed sheet workpieces: bent flanges, return lips, and a stamped SKU. */
function drawCellPart(x, y, size, prog, state, view, lw) {
    const p = cellPen(x, y, size / 40, lw, state);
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
        ? (state.held ? 1 : -1) * (tag * 0.5 + size * 0.16) : 0);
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
function drawCellHardware(p, prog, state, plan, lw) {
    const c = p.c;
    const bolt = (x,y,r=1.7) => p.circle(x,y,r,c.pale);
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
                p.line([[x,-57],[x,-49],[d*43,-49],[d*43,-30]],c.dark,lw*.8);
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
            p.line([[-14,-35],[-5,-35],[-5,-112],[8,-122],[25,-122]],c.dark,lw);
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
            p.line([[-31,-65],[-31,-57],[-40,-52],[-40,-17]],c.dark,lw*.8);
            p.circle(-38,-48,4,c.pale);
            p.line([[-38,-48],[-36,-51]],c.line);
            break;
        }
        case 'DOCK':
        case 'PACK': {
            /* Individual deck boards and two forklift tines entering the pallet */
            p.rect(-48,-16,96,5,c.brass);
            for(let x=-36;x<48;x+=12)p.line([[x,-16],[x,-11]],c.line);
            [-46,-6,34].forEach(x=>{p.dot(x+3,-13.5,1,c.line);p.dot(x+9,-13.5,1,c.line);});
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
            p.line([[-37,-116],[-7,-116]],c.dark);
            p.line([[4,-116],[36,-116]],c.dark);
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
            p.line([[35,-80],[35,-62]],c.line,lw+1);
            p.line([[-36,-110],[-25,-110],[-20,-101],[-15,-99]],c.brass,lw+1);
            [-43,43].forEach(x=>bolt(x,-125,1.6));
            p.rect(-30,-30,22,12,c.light);
            break;
        case 'LASER':
            p.rect(-30,-120,12,8,c.mid);
            p.poly([[-29,-112],[-19,-112],[-21,-101],[-24,-96],[-27,-101]],c.ochre);
            p.line([[-24,-120],[-24,-123],[38,-123],[38,-70]],c.dark);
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
            p.line([[9,-108],[9,-116],[28,-116],[28,-111]],c.dark);
            p.rect(-24,-47,48,13,c.mid);
            p.line([[-5,-41],[5,-41]],c.pale,lw);
            [-39,39].forEach(x=>bolt(x,-7,1.6));
            break;
        case 'VISION':
            p.line([[-35,-91],[-35,-66]],c.pale);
            p.line([[34,-91],[34,-66]],c.pale);
            p.rect(-11,-101,22,4,c.light);
            p.line([[0,-132],[0,-137],[47,-137],[47,-56]],c.dark);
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
            p.line([[40,-51],[40,-35],[12,-35],[12,-43]],c.brass,lw);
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
        p.line([[40,-45],[30,-55],[8,-61]],c.dark,lw);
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
        p.line([[-46,-27],[-47,30],[-40,43]],c.dark);
        break;
    case 'DOCK':
    case 'PACK':
        /* Deck boards, stringers, and paired fork tines */
        for(let k=-43;k<=31;k+=18){
            p.dot(-43,k+6,1.2,c.line);p.dot(43,k+6,1.2,c.line);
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
function drawCellFloor(cx, floor, s, prog, state, view, left, right) {
    const c=cellColors(state);
    ctx.save();
    ctx.setLineDash([]);
    const idle=state.mode==='starve';
    const ink=state.mode==='down'||state.mode==='andon'?PAL.fault:(idle?PAL.idleLine:PAL.slate);
    const plan=view==='plan';
    const deep=prog==='ASRS'||prog==='ROBOT'||prog==='GANTRY'?94:(prog==='PAINT'?85:prog==='WELD'?81:72);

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

function drawCellElevationFixture(cx, floor, s, prog, state, lw) {
    const p = cellPen(cx, floor, s, lw, state);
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
    ctx.fillRect(cx - 46 * s, floor - 1, 98 * s, 4 * s);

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
        drawCellPart(p.X(x), p.Y(y), size * s, prog, state, 'elev', lw);
    }
    ctx.restore();
}

function drawCellPlanFixture(cx, cy, s, prog, state, lw) {
    const p = cellPen(cx, cy, s, lw, state);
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
        drawCellPart(p.X(x), p.Y(y), (prog === 'PACK' ? 36 : 43) * s, prog, state, 'plan', lw);
    }
    ctx.restore();
}

/* Process indication between the tool and the seated workpiece. */
function drawCellProcess(prog, state, tool, target, scale, plan) {
    if (!state.working || !state.present) return;
    ctx.save();
    ctx.setLineDash([]);
    const [tx, ty] = tool;
    const [x, y] = target;
    const pulse = state.pulse;
    if (prog === 'PAINT') {
        const dx=x-tx, dy=y-ty, len=Math.hypot(dx,dy)||1;
        const nx=-dy/len, ny=dx/len, spread=17*scale;
        ctx.fillStyle='rgba(154,122,51,0.20)';
        ctx.beginPath(); ctx.moveTo(tx,ty);
        ctx.lineTo(x+nx*spread,y+ny*spread);
        ctx.lineTo(x-nx*spread,y-ny*spread);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle=PAL.fanucSh;
        for(let k=0;k<9;k++){
            const f=((k*0.173+pulse*1.7)%1);
            const side=Math.sin(k*2.4)*spread*f;
            ctx.fillRect(tx+dx*f+nx*side,ty+dy*f+ny*side,1.5,1.5);
        }
    } else if (prog === 'LASER' || prog === 'WELD') {
        ctx.strokeStyle=prog==='LASER'?PAL.fault:PAL.arcCore;
        ctx.lineWidth=Math.max(1.2,2*scale);
        ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(x,y);ctx.stroke();
        ctx.fillStyle=PAL.arcGlow;
        ctx.beginPath();ctx.arc(x,y,8*scale,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle=PAL.arcCore;ctx.lineWidth=1.1;
        ctx.beginPath();
        for(let k=0;k<6;k++){
            const a=-Math.PI+k*Math.PI/5+(plan?pulse*2:0);
            const r=(8+(k%3)*3)*scale;
            ctx.moveTo(x+Math.cos(a)*3*scale,y+Math.sin(a)*3*scale);
            ctx.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);
        }
        ctx.stroke();
    } else if (prog === 'METRO' || prog === 'VISION') {
        ctx.fillStyle=PAL.runSoft;ctx.strokeStyle=PAL.run;ctx.lineWidth=1;
        ctx.setLineDash([3,3]);
        ctx.beginPath();ctx.moveTo(tx,ty);
        ctx.lineTo(x-18*scale,y);ctx.lineTo(x+18*scale,y);
        ctx.closePath();ctx.fill();ctx.stroke();
    } else if (prog === 'ASSY' || prog === 'TEST' || prog === 'CNC' || prog === 'PRESS') {
        ctx.strokeStyle=prog==='TEST'||prog==='ASSY'?PAL.run:PAL.fanucSh;
        ctx.lineWidth=Math.max(1.1,1.6*scale);
        ctx.beginPath();
        if(prog==='TEST'){
            ctx.moveTo(tx-5*scale,ty);ctx.lineTo(x-5*scale,y);
            ctx.moveTo(tx+5*scale,ty);ctx.lineTo(x+5*scale,y);
        }else if(prog==='PRESS'){
            ctx.moveTo(x,y-30*scale);ctx.lineTo(x,y-13*scale);
            ctx.moveTo(x-5*scale,y-19*scale);ctx.lineTo(x,y-13*scale);ctx.lineTo(x+5*scale,y-19*scale);
        }else{
            ctx.arc(x,y,12*scale,pulse*8,pulse*8+Math.PI*1.4);
        }
        ctx.stroke();
    }
    ctx.restore();
}

/* Model-specific castings and linkages over the common joint animation. */
function drawCellRobotDetails(opts, theme) {
    const { fk, proj, prog, detail } = opts;
    const isCell = detail === 'cell';
    const fam = fanucFamilyFor(prog);
    const key = fam.key;
    const k = isCell ? 1 : 0.5;
    const lw = isCell ? 1.8 : 1.25;
    const b0=proj(fk.p0), j2=proj(fk.p2), j3=proj(fk.p3), jw=proj(fk.pw), tc=proj(fk.tcp);
    const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    const rod=(a,b,width,fill)=>{
        ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);
        ctx.strokeStyle=theme.line;strokeCellBody(width,lw*1.4);
        ctx.strokeStyle=fill;strokeCellBody(width);
    };
    const joint=(a,r,fill)=>{
        ctx.beginPath();ctx.arc(a[0],a[1],r,0,Math.PI*2);
        ctx.fillStyle=fill||theme.slate;ctx.fill();
        ctx.strokeStyle=theme.line;ctx.lineWidth=lw;ctx.stroke();
    };
    const rect=(x,y,w,h,fill)=>{
        ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);
        ctx.strokeStyle=theme.line;ctx.lineWidth=lw;ctx.strokeRect(x,y,w,h);
    };
    ctx.save();
    ctx.setLineDash([]);
    if(key==='M-410iC/185'){
        /* Four-axis palletizer: parallel rods and a vertical self-leveling wrist */
        const ul=Math.hypot(j3[0]-j2[0],j3[1]-j2[1])||1;
        let ox=(j3[1]-j2[1])/ul*17*k, oy=-(j3[0]-j2[0])/ul*17*k;
        if(ox>0){ox=-ox;oy=-oy;}
        const a=[j2[0]+ox,j2[1]+oy];
        const b=[j3[0]+ox,j3[1]+oy];
        const d=[jw[0],jw[1]-12*k];
        const e=[j3[0],j3[1]-12*k];
        rod(j2,a,5*k,theme.mid);
        rod(a,b,6*k,theme.hi);
        rod(b,e,6*k,theme.mid);
        rod(e,d,4.5*k,theme.hi);
        rod(d,jw,6*k,theme.mid);
        rod(jw,[jw[0],tc[1]-2*k],7*k,theme.mid);
        joint(a,4*k);joint(b,4*k);joint(e,4*k);joint(d,3.5*k);
    }else if(key==='R-2000iC/210F'){
        /* Heavy rear counterweight and nitrogen balancing cylinder */
        rect(j2[0]-34*k,j2[1]-5*k,19*k,25*k,theme.slate);
        const a=[j2[0]+9*k,b0[1]-25*k];
        const b=lerp(j2,j3,.48);
        const m=lerp(a,b,.58);
        rod(a,b,4*k,theme.metalHi);
        rod(a,m,10*k,theme.slate);
        joint(a,3.5*k,theme.mid);joint(b,3.5*k,theme.mid);
    }else if(key==='M-710iC/50'){
        /* Inline rear drive pack */
        const dx=jw[0]-j3[0],dy=jw[1]-j3[1],len=Math.hypot(dx,dy)||1;
        const ux=dx/len,uy=dy/len;
        [-1,1].forEach(side=>{
            const a=[j3[0]-ux*8*k-uy*side*5*k,j3[1]-uy*8*k+ux*side*5*k];
            const b=[j3[0]-ux*29*k-uy*side*5*k,j3[1]-uy*29*k+ux*side*5*k];
            rod(a,b,6*k,theme.mid);
        });
    }else if(key==='P-250iB/15'){
        /* Sealed paint-robot bellows and purge control box */
        [[j2,j3,.12,.34],[j3,jw,.08,.30],[jw,tc,.05,.65]].forEach(([a,b,t0,t1])=>{
            const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
            const nx=-dy/len,ny=dx/len;
            rod(lerp(a,b,t0),lerp(a,b,t1),10*k,theme.slate);
            for(let i=0;i<=4;i++){
                const q=lerp(a,b,t0+(t1-t0)*i/4);
                ctx.strokeStyle=theme.metalHi;ctx.lineWidth=1.2*k+.3;
                ctx.beginPath();ctx.moveTo(q[0]-nx*5*k,q[1]-ny*5*k);
                ctx.lineTo(q[0]+nx*5*k,q[1]+ny*5*k);ctx.stroke();
            }
        });
        rect(b0[0]-34*k,b0[1]-43*k,17*k,27*k,theme.mid);
        joint([b0[0]-25.5*k,b0[1]-31*k],4*k,theme.metalHi);
    }
    ctx.restore();
}

/* Cast link housings, bolted joint covers, and a continuous dressed cable pack. */
function drawArmCastingAndCables(points, prog, theme, k, plan, sway) {
    const [b0,j2,j3,jw,tc]=points;
    const fam=fanucFamilyFor(prog);
    const style=CELL_ROBOT_DRAW[fam.key]||CELL_ROBOT_DRAW['M-710iC/50'];
    const bulk=Math.max(.62,style.bulk);
    const lw=k<1?1:1.15;
    const frame=(a,b)=>{
        const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
        const ux=dx/len,uy=dy/len;
        let nx=-uy,ny=ux;
        if(plan){ if(ny<0 || (Math.abs(ny)<.001 && nx<0)){nx=-nx;ny=-ny;} }
        else if(ny>0 || (Math.abs(ny)<.001 && nx>0)){nx=-nx;ny=-ny;}
        return {len,ux,uy,nx,ny,at:(t,o=0)=>[a[0]+dx*t+nx*o,a[1]+dy*t+ny*o]};
    };
    const poly=(pts,fill,close=true)=>{
        ctx.beginPath();
        pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));
        if(close)ctx.closePath();
        if(fill){ctx.fillStyle=fill;ctx.fill();}
        ctx.strokeStyle=theme.line;ctx.lineWidth=lw;ctx.stroke();
    };
    const circle=(q,r,fill)=>{
        ctx.beginPath();ctx.arc(q[0],q[1],Math.max(.4,r),0,Math.PI*2);
        if(fill){ctx.fillStyle=fill;ctx.fill();}
        ctx.strokeStyle=theme.line;ctx.lineWidth=lw*.85;ctx.stroke();
    };
    const upper=frame(j2,j3), fore=frame(j3,jw), wrist=frame(jw,tc);
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineJoin='round';
    ctx.lineCap='round';

    /* Tapered cast housings with recessed webs and reinforcing ribs */
    [[upper,10.5,8.0],[fore,7.6,5.6]].forEach(([f,w0,w1],idx)=>{
        if(f.len<12*k)return;
        const a=w0*k*bulk*(plan?.72:1), b=w1*k*bulk*(plan?.72:1);
        const t0=.16,t1=idx===0?.84:.88;
        const P=(t,o)=>f.at(t,o);
        poly([P(t0,a*.65),P(t0+.07,a),P(t1-.08,b),P(t1,b*.6),
              P(t1,-b*.65),P(t1-.08,-b),P(t0+.07,-a),P(t0,-a*.65)],theme.mid);
        poly([P(t0+.08,a*.48),P(t1-.1,b*.45),P(t1-.1,-b*.35),P(t0+.08,-a*.4)],theme.hi);
        ctx.beginPath();
        [.38,.62].forEach(t=>{
            if(idx===1 && t>.4 && t<.5)return;
            const w=(a+(b-a)*t);
            const q=P(t,w*.85),r=P(t,-w*.85);
            ctx.moveTo(q[0],q[1]);ctx.lineTo(r[0],r[1]);
        });
        ctx.strokeStyle=theme.sh;ctx.lineWidth=lw;ctx.stroke();
        [t0+.06,t1-.06].forEach(t=>{
            const w=a+(b-a)*t;
            [-1,1].forEach(side=>{
                const q=P(t,side*w*.68);
                ctx.fillStyle=theme.line;
                ctx.beginPath();ctx.arc(q[0],q[1],Math.max(.65,1.05*k),0,Math.PI*2);ctx.fill();
            });
        });
    });

    /* Bolted circular covers over the shoulder, elbow, and wrist */
    const covers=[[j2,12.2],[j3,10.0],[jw,6.6]];
    covers.forEach(([q,r0],idx)=>{
        const r=r0*k*Math.sqrt(bulk);
        circle(q,r,theme.slate);
        circle(q,r*.73,theme.metalMid);
        circle(q,r*.32,theme.metalHi);
        const count=idx===2?4:6;
        ctx.fillStyle=theme.bolt;
        ctx.beginPath();
        for(let i=0;i<count;i++){
            const a=i*Math.PI*2/count+.3;
            const bx=q[0]+Math.cos(a)*r*.86,by=q[1]+Math.sin(a)*r*.86;
            const br=Math.max(.55,(idx===2?.75:1.05)*k);
            ctx.moveTo(bx+br,by);ctx.arc(bx,by,br,0,Math.PI*2);
        }
        ctx.fill();
        if(k===1){
            ctx.beginPath();
            ctx.moveTo(q[0]-r*.2,q[1]);ctx.lineTo(q[0]+r*.2,q[1]);
            ctx.moveTo(q[0],q[1]-r*.2);ctx.lineTo(q[0]+0,q[1]+r*.2);
            ctx.strokeStyle=theme.line;ctx.lineWidth=.8;ctx.stroke();
        }
    });

    /* Continuous twin cable bundle, offset from the links and looped at each joint */
    const d0=(plan?10:15)*k*Math.max(.8,bulk);
    const d1=(plan?9:12)*k*Math.max(.8,bulk);
    const d2=(plan?7:9)*k;
    const base=plan?[b0[0]-12*k,b0[1]+d0]:[b0[0]-22*k*style.base,b0[1]-24*k];
    const c1=plan?[b0[0],b0[1]+d0]:[b0[0]+2*k,b0[1]-40*k];
    const c2=upper.at(.20,d0);
    const c3a=upper.at(.82,d0);
    const c3b=fore.at(.18,d1);
    const c4=fore.at(.48,d1);
    const c5=fore.at(.84,d1);
    const c6=wrist.at(.62,d2);
    const sw=(sway||0)*3*k;

    const cablePath=(offset)=>{
        const O=q=>[q[0],q[1]+offset];
        const move=q=>{const a=O(q);ctx.moveTo(a[0],a[1]);};
        const line=q=>{const a=O(q);ctx.lineTo(a[0],a[1]);};
        const curve=(a,b,c)=>{
            const A=O(a),B=O(b),C=O(c);
            ctx.bezierCurveTo(A[0],A[1],B[0],B[1],C[0],C[1]);
        };
        ctx.beginPath();
        move(base);
        line(c1);
        curve(plan?[b0[0]+8*k,b0[1]+d0+8*k]:[b0[0]-30*k,b0[1]-65*k],
              upper.at(-.12,d0+12*k+sw),c2);
        line(c3a);
        curve(upper.at(1.12,d0+5*k),fore.at(-.10,d1+13*k+sw),c3b);
        line(c4);line(c5);
        curve(fore.at(1.10,d1+4*k),wrist.at(.05,d2+9*k),c6);
    };
    const cable=theme.isIdle?PAL.idleLine:PAL.shadow;
    ctx.strokeStyle=cable;
    cablePath(0);strokeCellBody(k<.75?1.8:3.2);
    ctx.strokeStyle=theme.isIdle?PAL.idleHi:PAL.steelHi;
    ctx.lineWidth=k<.75?.65:1;
    cablePath(0);ctx.stroke();
    ctx.strokeStyle=theme.isFault?PAL.fault:(theme.isIdle?PAL.idleLine:PAL.fanucSh);
    ctx.lineWidth=k<.75?.9:1.35;
    cablePath(2.8*k);ctx.stroke();

    /* A retaining clamp at J1 through J6 (J1–J4 on the palletizer) */
    const clamps=[
        [c1,plan?0:-Math.PI/2],
        [c2,Math.atan2(upper.uy,upper.ux)],
        [c3b,Math.atan2(fore.uy,fore.ux)],
        [c5,Math.atan2(fore.uy,fore.ux)],
    ];
    if(fam.axes!==4){
        clamps.push([c4,Math.atan2(fore.uy,fore.ux)]);
        clamps.push([c6,Math.atan2(wrist.uy,wrist.ux)]);
    }
    clamps.forEach(([q,a])=>{
        const ux=Math.cos(a),uy=Math.sin(a),nx=-uy,ny=ux;
        const hw=2.3*k,hh=4.5*k;
        const cx=q[0],cy=q[1]+1.2*k;
        poly([
            [cx-ux*hw-nx*hh,cy-uy*hw-ny*hh],
            [cx+ux*hw-nx*hh,cy+uy*hw-ny*hh],
            [cx+ux*hw+nx*hh,cy+uy*hw+ny*hh],
            [cx-ux*hw+nx*hh,cy-uy*hw+ny*hh]
        ],theme.metalHi);
        ctx.fillStyle=theme.line;
        ctx.beginPath();ctx.arc(cx,cy,Math.max(.55,.9*k),0,Math.PI*2);ctx.fill();
    });
    ctx.restore();
}

function drawStationFixture(x, floorY, prog, colSpan, isAlert, isIdle, sku, holding, state) {
    const { scale, cx } = stationFixtureLayout(x, colSpan);
    const st = state || { present: !holding, seated: !holding, held: holding, sku, mode: isIdle ? 'starve' : 'run' };
    drawCellFloor(cx, floorY, scale, prog, st, 'elev');
    drawCellElevationFixture(cx, floorY, scale, prog, st, 1.25);
}

function stationFixtureLayout(x, colSpan) {
    const scale = Math.min(0.88, colSpan * 0.58 / 100);
    const cx = x + colSpan / 2 - 4 - 55 * scale;
    return { scale, cx };
}

/* Slim 3-lens industrial stack-light tower mounted on each cell guarding stanchion. */
function drawStackLight(x, topY, mode, degraded) {
    const isFault = mode === 'down' || mode === 'andon';
    const isRun = mode === 'run' || mode === 'block';
    const isWarn = degraded || mode === 'setup';
    ctx.fillStyle = PAL.guardPost;
    ctx.fillRect(x - 1, topY - 17, 2, 17);
    const lx = x - 2.5;
    /* Top lens: Fault (terracotta) */
    ctx.fillStyle = isFault ? PAL.fault : '#d8d5cd';
    ctx.fillRect(lx, topY - 26, 5, 4);
    /* Mid lens: Derate / SMED (ochre amber) */
    ctx.fillStyle = isWarn ? PAL.derate : '#d8d5cd';
    ctx.fillRect(lx, topY - 22, 5, 4);
    /* Bottom lens: Run (atelier sage) */
    ctx.fillStyle = isRun && !isFault ? PAL.run : '#d8d5cd';
    ctx.fillRect(lx, topY - 18, 5, 4);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(lx + 0.2, topY - 26, 4.6, 12);
    if (isFault) {
        ctx.fillStyle = PAL.faultSoft;
        ctx.beginPath();
        ctx.arc(x, topY - 24, 7.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

/* Painstaking Fanuc-style 6-axis articulated robot renderer:
   bolted baseplate, J1 turntable, J2 shoulder yoke + motor cap + counterbalance,
   sculpted Link 2 casting, J3 rear servo pack, dress-pack cables with secondary sway,
   Link 3 forearm + J4 roll collar, J5/J6 wrist flange, and process EOAT. */
function drawFanucArm(opts) {
    const { fk, q, proj, prog, mode, working, holding, sku, detail } = opts;
    const sway = opts.sway || 0;
    const pulse = opts.toolPulse || 0;
    const isCell = detail === 'cell';
    const theme = armTheme(mode);
    const lw = isCell ? 2.2 : 1.25;
    const robotStyle = CELL_ROBOT_DRAW[fanucFamilyFor(prog).key] || CELL_ROBOT_DRAW['M-710iC/50'];
    const bulk = robotStyle.bulk;

    const b0 = proj(fk.p0);
    const b1 = proj(fk.p1);
    const j2 = proj(fk.p2);
    const j3 = proj(fk.p3);
    const jw = proj(fk.pw);
    const tc = proj(fk.tcp);

    const fdx = jw[0] - j3[0], fdy = jw[1] - j3[1];
    const flen = Math.hypot(fdx, fdy) || 1;
    const fux = fdx / flen, fuy = fdy / flen;
    const fnx = -fuy, fny = fux;

    const udx = j3[0] - j2[0], udy = j3[1] - j2[1];
    const ulen = Math.hypot(udx, udy) || 1;
    const uux = udx / ulen, uuy = udy / ulen;
    const unx = -uuy, uny = uux;

    /* ---- 0. Grounded Cool Cast Floor Shadow (upper-left key light) ---- */
    const baseW = (isCell ? 32 : 14) * robotStyle.base;
    const baseH = isCell ? 9 : 4.5;
    ctx.fillStyle = PAL.castShadow;
    ctx.beginPath();
    ctx.ellipse(b0[0] + (isCell ? 12 : 6), b0[1] + (isCell ? 1.5 : 1), baseW * 1.18, isCell ? 5.5 : 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    /* ---- 1. Bolted Floor Baseplate & J1 Slewing Pedestal ---- */
    const drumW = (isCell ? 20 : 9) * robotStyle.base;
    const drumTop = Math.min(b1[1], j2[1] + (isCell ? 5 : 2.5));
    const drumH = Math.max(isCell ? 26 : 12, b0[1] - baseH - drumTop);
    const compact = fanucFamilyFor(prog).key === 'LR Mate 200iD';
    const ringY = drumTop + drumH * (compact ? 0.22 : 0.54);

    /* Baseplate shadow & top lit steel flange */
    ctx.fillStyle = theme.slate;
    ctx.fillRect(b0[0] - baseW, b0[1] - baseH, baseW * 2, baseH);
    ctx.fillStyle = theme.metalHi;
    ctx.fillRect(b0[0] - baseW + 1, b0[1] - baseH, baseW * 1.4, isCell ? 2.5 : 1.5);
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = lw;
    ctx.strokeRect(b0[0] - baseW + 0.5, b0[1] - baseH + 0.5, baseW * 2 - 1, baseH - 1);

    /* Anchor bolt pattern along baseplate (stroke only in hero cell view to cut 40 line-mode strokes/frame) */
    const boltOffsets = (isCell ? [-26, -15, 15, 26] : [-11, -5.5, 5.5, 11]).map(v => v * robotStyle.base);
    ctx.fillStyle = theme.metalHi;
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 0.8;
    for (let k = 0; k < boltOffsets.length; k++) {
        const bx = b0[0] + boltOffsets[k];
        const bw = isCell ? 5.4 : 2.2;
        const bh = isCell ? 4.2 : 1.8;
        ctx.fillRect(bx - bw / 2, b0[1] - baseH - bh, bw, bh);
        if (isCell) ctx.strokeRect(bx - bw / 2, b0[1] - baseH - bh, bw, bh);
    }

    /* Lower pedestal casting (cool slate below slewing ring) */
    const lowerH = Math.max(4, b0[1] - baseH - ringY);
    const lowerW = drumW * (compact ? 0.62 : 1.05);
    ctx.fillStyle = compact ? theme.metalMid : theme.slate;
    ctx.fillRect(b0[0] - lowerW, ringY, lowerW * 2, lowerH);
    ctx.fillStyle = compact ? theme.metalHi : theme.metalMid;
    ctx.fillRect(b0[0] - lowerW, ringY, lowerW * (compact ? .45 : 1.18), lowerH);
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = lw;
    ctx.strokeRect(b0[0] - lowerW, ringY, lowerW * 2, lowerH);

    /* Rear J1 cable junction box */
    const jbx = b0[0] - drumW * 1.05 - (isCell ? 10 : 5);
    const jby = ringY + (isCell ? 3 : 1.5);
    ctx.fillStyle = theme.slate;
    ctx.fillRect(jbx, jby, isCell ? 10 : 5, isCell ? 14 : 7);
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = isCell ? 1.8 : 0.9;
    ctx.strokeRect(jbx, jby, isCell ? 10 : 5, isCell ? 14 : 7);

    /* ---- 2. Lower Dress-Pack Cable Bundle (J1 Junction → Upper Arm with Secondary Sway) ---- */
    const clamp1x = j2[0] + udx * 0.34 - unx * (isCell ? 8 : 3.5);
    const clamp1y = j2[1] + udy * 0.34 - uny * (isCell ? 8 : 3.5);
    const sag1x = (jbx + clamp1x) * 0.5 - (isCell ? 20 : 9) + sway * (isCell ? 9 : 4.5);
    const sag1y = (jby + clamp1y) * 0.5 + (isCell ? 12 : 6) + Math.abs(sway) * (isCell ? 3 : 1.5);
    drawDressPack(jbx + 2, jby + 3, sag1x, sag1y, clamp1x, clamp1y, isCell ? 4.4 : 2.1, theme, isCell ? 1.8 : 0);

    /* ---- 3. Rotating J1 Turntable & J2 Shoulder Yoke Housing ---- */
    const upperH = Math.max(6, ringY - drumTop);
    ctx.fillStyle = theme.mid;
    ctx.fillRect(b0[0] - drumW, drumTop, drumW * 2, upperH);
    ctx.fillStyle = theme.hi;
    ctx.fillRect(b0[0] - drumW, drumTop, drumW * 0.65, upperH);
    ctx.fillStyle = theme.sh;
    ctx.fillRect(b0[0] + drumW * 0.48, drumTop, drumW * 0.52, upperH);
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = lw;
    ctx.strokeRect(b0[0] - drumW, drumTop, drumW * 2, upperH);

    /* Machined J1 slewing bearing collar + live sin(q1) yaw index */
    ctx.fillStyle = theme.metalMid;
    ctx.fillRect(b0[0] - drumW - (isCell ? 3 : 1.5), ringY - (isCell ? 3 : 1.5), (drumW + (isCell ? 3 : 1.5)) * 2, isCell ? 6 : 3);
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = isCell ? 1.2 : 0.9;
    ctx.strokeRect(b0[0] - drumW - (isCell ? 3 : 1.5), ringY - (isCell ? 3 : 1.5), (drumW + (isCell ? 3 : 1.5)) * 2, isCell ? 6 : 3);

    const yawX = b0[0] + Math.sin(q[0]) * (drumW - (isCell ? 3.5 : 1.8));
    ctx.fillStyle = theme.isFault ? PAL.fault : PAL.ink;
    ctx.fillRect(yawX - (isCell ? 2.5 : 1.3), ringY - (isCell ? 5.5 : 2.8), isCell ? 5 : 2.6, isCell ? 11 : 5.6);

    /* Sculpted J2 Shoulder Yoke + Rear Counterbalance Cheek */
    const cbDx = j2[0] - b0[0] >= 0 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(b0[0] - drumW * 0.9, drumTop);
    ctx.lineTo(j2[0] + cbDx * (isCell ? 22 : 10), j2[1] - (isCell ? 7 : 3));
    ctx.lineTo(j2[0] + cbDx * (isCell ? 24 : 11), j2[1] + (isCell ? 9 : 4.5));
    ctx.lineTo(j2[0] - cbDx * (isCell ? 9 : 4), j2[1] + (isCell ? 11 : 5));
    ctx.lineTo(b0[0] + drumW * 0.9, drumTop);
    ctx.closePath();
    ctx.fillStyle = theme.mid;
    ctx.fill();
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = lw;
    ctx.stroke();

    /* Counterbalance cylinder linking J2 rear cheek to lower arm root */
    const cbRootX = j2[0] + cbDx * (isCell ? 15 : 6.5);
    const cbRootY = j2[1] + (isCell ? 4 : 2);
    const cbPinX = j2[0] + udx * 0.28 + cbDx * (isCell ? 5 : 2.2);
    const cbPinY = j2[1] + udy * 0.28;
    const cbMidX = cbRootX + (cbPinX - cbRootX) * 0.55;
    const cbMidY = cbRootY + (cbPinY - cbRootY) * 0.55;
    ctx.strokeStyle = theme.slate;
    ctx.lineWidth = isCell ? 5 : 2.4;
    ctx.beginPath();
    ctx.moveTo(cbRootX, cbRootY);
    ctx.lineTo(cbMidX, cbMidY);
    ctx.stroke();
    ctx.strokeStyle = theme.metalHi;
    ctx.lineWidth = isCell ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cbMidX, cbMidY);
    ctx.lineTo(cbPinX, cbPinY);
    ctx.stroke();

    /* Cast strengthening ribs on J2 counterbalance cheek + Fanuc zero-position witness vernier (hero cell) */
    if (isCell) {
        ctx.strokeStyle = theme.sh;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(j2[0] + cbDx * 6, j2[1] - 4);
        ctx.lineTo(j2[0] + cbDx * 19, j2[1] - 4);
        ctx.moveTo(j2[0] + cbDx * 6, j2[1] + 5);
        ctx.lineTo(j2[0] + cbDx * 20, j2[1] + 5);
        ctx.stroke();
        /* Engraved J2 mastering witness hairline */
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(j2[0] - 4, j2[1] - 15);
        ctx.lineTo(j2[0] + 4, j2[1] - 15);
        ctx.stroke();
    }

    /* ---- 4. Upper Arm (Link 2) with Cast Contours, Pocket & Fasteners ---- */
    drawSculptedLink(j2[0], j2[1], j3[0], j3[1], (isCell ? 11.5 : 5.6) * bulk, (isCell ? 8.2 : 4.0) * bulk, theme, isCell, true);

    /* ---- 5. Upper Dress-Pack Cable Loop (J3 Rear Guide → J5 Wrist with Secondary Motion) ---- */
    const rearGuideX = j3[0] - fux * (isCell ? 10 : 5) - fnx * (isCell ? 9 : 4.5);
    const rearGuideY = j3[1] - fuy * (isCell ? 10 : 5) - fny * (isCell ? 9 : 4.5);
    const wristClampX = jw[0] - fux * (isCell ? 8 : 3.5) - fnx * (isCell ? 5 : 2.4);
    const wristClampY = jw[1] - fuy * (isCell ? 8 : 3.5) - fny * (isCell ? 5 : 2.4);
    /* Arc over the top of the forearm with inertial lift/sag from sway */
    const topSign = fny < 0 ? 1 : -1;
    const archH = (isCell ? 22 : 11) + sway * (isCell ? 8 : 4);
    const cpx2 = (rearGuideX + wristClampX) * 0.5 + fnx * topSign * archH + fux * sway * (isCell ? 6 : 3);
    const cpy2 = (rearGuideY + wristClampY) * 0.5 + fny * topSign * archH + fuy * sway * (isCell ? 6 : 3);
    drawDressPack(rearGuideX, rearGuideY, cpx2, cpy2, wristClampX, wristClampY, isCell ? 3.8 : 1.9, theme, isCell ? 1.8 : 0);
    if (isCell) {
        /* Brass strain-relief dress-pack cable glands */
        ctx.fillStyle = PAL.fanucSh;
        ctx.fillRect(rearGuideX - 3, rearGuideY - 2.5, 6, 5);
        ctx.fillRect(wristClampX - 2.5, wristClampY - 2, 5, 4);
        ctx.strokeStyle = theme.line;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(rearGuideX - 3, rearGuideY - 2.5, 6, 5);
        ctx.strokeRect(wristClampX - 2.5, wristClampY - 2, 5, 4);
        /* Rear-mounted MIG wire-feed drive spool on WELD arms (Fanuc ARC Mate / R-2000iC layout) */
        if (prog === 'WELD') {
            const spX = j3[0] - fux * 18 - fnx * 8;
            const spY = j3[1] - fuy * 18 - fny * 8;
            ctx.fillStyle = theme.slate;
            ctx.beginPath(); ctx.arc(spX, spY, 7.5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = theme.line; ctx.lineWidth = 1.1; ctx.stroke();
            ctx.fillStyle = PAL.fanucMid;
            ctx.beginPath(); ctx.arc(spX, spY, 3.8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = PAL.ink;
            ctx.beginPath(); ctx.arc(spX, spY, 1.4, 0, Math.PI * 2); ctx.fill();
        }
    }

    /* ---- 6. J3 Rear Servo Motor Pack + Counterbalance Fin Housing ---- */
    const aft = (isCell ? 30 : 14) * bulk;
    const mh = (isCell ? 8.8 : 4.4) * bulk;
    ctx.beginPath();
    ctx.moveTo(j3[0] + fnx * mh, j3[1] + fny * mh);
    ctx.lineTo(j3[0] - fux * aft + fnx * (mh * 0.84), j3[1] - fuy * aft + fny * (mh * 0.84));
    ctx.lineTo(j3[0] - fux * (aft + (isCell ? 4 : 2)) + fnx * (mh * 0.55), j3[1] - fuy * (aft + (isCell ? 4 : 2)) + fny * (mh * 0.55));
    ctx.lineTo(j3[0] - fux * (aft + (isCell ? 4 : 2)) - fnx * (mh * 0.55), j3[1] - fuy * (aft + (isCell ? 4 : 2)) - fny * (mh * 0.55));
    ctx.lineTo(j3[0] - fux * aft - fnx * (mh * 0.84), j3[1] - fuy * aft - fny * (mh * 0.84));
    ctx.lineTo(j3[0] - fnx * mh, j3[1] - fny * mh);
    ctx.closePath();
    ctx.fillStyle = theme.slate;
    ctx.fill();
    /* Lit top bevel along rear J3 motor pack */
    const topM = (fnx * -0.707 + fny * -0.707 >= 0) ? 1 : -1;
    ctx.fillStyle = theme.metalMid;
    ctx.beginPath();
    ctx.moveTo(j3[0] + fnx * topM * mh, j3[1] + fny * topM * mh);
    ctx.lineTo(j3[0] - fux * aft + fnx * topM * (mh * 0.84), j3[1] - fuy * aft + fny * topM * (mh * 0.84));
    ctx.lineTo(j3[0] - fux * aft + fnx * topM * (mh * 0.22), j3[1] - fuy * aft + fny * topM * (mh * 0.22));
    ctx.lineTo(j3[0] + fnx * topM * (mh * 0.22), j3[1] + fny * topM * (mh * 0.22));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = lw;
    ctx.stroke();

    /* Cooling fins on J3 servo motor housing */
    if (isCell) {
        ctx.strokeStyle = theme.metalHi;
        ctx.lineWidth = 1;
        for (let k = 1; k <= 3; k++) {
            const d = aft * (0.28 + k * 0.18);
            ctx.beginPath();
            ctx.moveTo(j3[0] - fux * d + fnx * (mh * 0.72), j3[1] - fuy * d + fny * (mh * 0.72));
            ctx.lineTo(j3[0] - fux * d - fnx * (mh * 0.72), j3[1] - fuy * d - fny * (mh * 0.72));
            ctx.stroke();
        }
    }

    /* ---- 7. Forearm (Link 3) + J4 Machined Roll Collar ---- */
    drawSculptedLink(j3[0], j3[1], jw[0], jw[1], (isCell ? 8.2 : 4.0) * bulk, (isCell ? 5.4 : 2.6) * bulk, theme, isCell, false);

    const j4x = j3[0] + fdx * 0.46, j4y = j3[1] + fdy * 0.46;
    const j4w = isCell ? 8.6 : 4.2;
    const j4t = isCell ? 4.2 : 2.1;
    ctx.beginPath();
    ctx.moveTo(j4x - fux * j4t + fnx * j4w, j4y - fuy * j4t + fny * j4w);
    ctx.lineTo(j4x + fux * j4t + fnx * j4w, j4y + fuy * j4t + fny * j4w);
    ctx.lineTo(j4x + fux * j4t - fnx * j4w, j4y + fuy * j4t - fny * j4w);
    ctx.lineTo(j4x - fux * j4t - fnx * j4w, j4y - fuy * j4t - fny * j4w);
    ctx.closePath();
    ctx.fillStyle = theme.metalMid;
    ctx.fill();
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = isCell ? 1.4 : 1;
    ctx.stroke();

    const rollShift = Math.sin(q[3]) * (j4w * 0.72);
    ctx.fillStyle = theme.isFault ? PAL.fault : PAL.ink;
    ctx.beginPath();
    ctx.arc(j4x + fnx * rollShift, j4y + fny * rollShift, isCell ? 2.6 : 1.4, 0, Math.PI * 2);
    ctx.fill();

    /* ---- 8. J5 Spherical Wrist Clevis & J6 ISO Bolt-Circle Tool Flange ---- */
    const wdx = tc[0] - jw[0], wdy = tc[1] - jw[1];
    const wlen = Math.hypot(wdx, wdy) || 1;
    const wux = wdx / wlen, wuy = wdy / wlen;
    const wnx = -wuy, wny = wux;

    /* Dark-slate J5 wrist snout */
    const flx = jw[0] + wdx * 0.66, fly = jw[1] + wdy * 0.66;
    ctx.beginPath();
    ctx.moveTo(jw[0] + wnx * (isCell ? 5.2 : 2.6), jw[1] + wny * (isCell ? 5.2 : 2.6));
    ctx.lineTo(flx + wnx * (isCell ? 4.2 : 2.1), fly + wny * (isCell ? 4.2 : 2.1));
    ctx.lineTo(flx - wnx * (isCell ? 4.2 : 2.1), fly - wny * (isCell ? 4.2 : 2.1));
    ctx.lineTo(jw[0] - wnx * (isCell ? 5.2 : 2.6), jw[1] - wny * (isCell ? 5.2 : 2.6));
    ctx.closePath();
    ctx.fillStyle = theme.slate;
    ctx.fill();
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = isCell ? 1.4 : 1;
    ctx.stroke();

    /* J6 ISO Tool Flange + Rotating Bolt-Circle Pin */
    const flW = isCell ? 7.8 : 3.9;
    const flT = isCell ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(flx - wux * flT + wnx * flW, fly - wuy * flT + wny * flW);
    ctx.lineTo(flx + wux * flT + wnx * flW, fly + wuy * flT + wny * flW);
    ctx.lineTo(flx + wux * flT - wnx * flW, fly + wuy * flT - wny * flW);
    ctx.lineTo(flx - wux * flT - wnx * flW, fly - wuy * flT - wny * flW);
    ctx.closePath();
    ctx.fillStyle = theme.metalHi;
    ctx.fill();
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = isCell ? 1.4 : 1;
    ctx.stroke();

    const spinShift = Math.sin(q[5]) * (flW * 0.72);
    ctx.fillStyle = theme.isFault ? PAL.fault : PAL.ink;
    ctx.beginPath();
    ctx.arc(flx + wnx * spinShift, fly + wny * spinShift, isCell ? 2.1 : 1.15, 0, Math.PI * 2);
    ctx.fill();

    /* ---- 9. Process-Specific End Effector (EOAT) ---- */
    if (prog === 'WELD') {
        /* Articulated MIG weld swan-neck torch + copper gas nozzle cup */
        const bendX = flx + wux * (isCell ? 7 : 3.5) + wnx * (isCell ? 4 : 2);
        const bendY = fly + wuy * (isCell ? 7 : 3.5) + wny * (isCell ? 4 : 2);
        ctx.strokeStyle = theme.slate;
        ctx.lineWidth = isCell ? 3.6 : 2;
        ctx.beginPath();
        ctx.moveTo(flx, fly);
        ctx.lineTo(bendX, bendY);
        ctx.lineTo(tc[0], tc[1]);
        ctx.stroke();
        /* Copper gas shroud tip */
        ctx.strokeStyle = theme.isIdle ? PAL.idleLine : PAL.fanucSh;
        ctx.lineWidth = isCell ? 4.4 : 2.4;
        ctx.beginPath();
        ctx.moveTo(tc[0] - wux * (isCell ? 5 : 2.5), tc[1] - wuy * (isCell ? 5 : 2.5));
        ctx.lineTo(tc[0], tc[1]);
        ctx.stroke();
        if (working && !theme.isFault) {
            const flicker = 0.8 + 0.35 * Math.sin(pulse * 47 + q[5] * 3);
            const rGlow = (isCell ? 15 : 8) * flicker;
            ctx.fillStyle = PAL.arcGlow;
            ctx.beginPath();
            ctx.arc(tc[0], tc[1], rGlow, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = PAL.arcCore;
            ctx.lineWidth = isCell ? 1.8 : 1.3;
            for (let k = 0; k < 5; k++) {
                const ang = (k / 5) * Math.PI * 2 + pulse * 14;
                const rIn = rGlow * 0.25, rOut = rGlow * (0.85 + 0.3 * (k % 2));
                ctx.beginPath();
                ctx.moveTo(tc[0] + Math.cos(ang) * rIn, tc[1] + Math.sin(ang) * rIn);
                ctx.lineTo(tc[0] + Math.cos(ang) * rOut, tc[1] + Math.sin(ang) * rOut);
                ctx.stroke();
            }
            ctx.fillStyle = PAL.paper;
            ctx.beginPath();
            ctx.arc(tc[0], tc[1], isCell ? 3.2 : 1.8, 0, Math.PI * 2);
            ctx.fill();
            /* Ballistic weld spatter streaks (deterministic, zero allocation) */
            if (isCell) {
                ctx.strokeStyle = PAL.derate;
                ctx.lineWidth = 1.1;
                for (let s = 0; s < 3; s++) {
                    const sa = -0.35 - s * 0.62 + Math.sin(pulse * 29 + s) * 0.25;
                    const d0 = 9 + ((pulse * 37 + s * 7) % 9);
                    ctx.beginPath();
                    ctx.moveTo(tc[0] + Math.cos(sa) * d0, tc[1] + Math.sin(sa) * d0);
                    ctx.lineTo(tc[0] + Math.cos(sa) * (d0 + 5), tc[1] + Math.sin(sa) * (d0 + 5) + 2);
                    ctx.stroke();
                }
            }
        }
    } else if (prog === 'LASER') {
        /* Collimating fiber-laser optics barrel + water-cooled brass collar + copper nozzle */
        const midLx = flx + wux * (isCell ? 9 : 4.5);
        const midLy = fly + wuy * (isCell ? 9 : 4.5);
        ctx.strokeStyle = theme.slate;
        ctx.lineWidth = isCell ? 5.5 : 2.8;
        ctx.beginPath();
        ctx.moveTo(flx, fly);
        ctx.lineTo(midLx, midLy);
        ctx.stroke();
        if (isCell) {
            ctx.strokeStyle = PAL.fanucMid;
            ctx.lineWidth = 7.4;
            ctx.beginPath();
            ctx.moveTo(flx + wux * 4, fly + wuy * 4);
            ctx.lineTo(flx + wux * 7.5, fly + wuy * 7.5);
            ctx.stroke();
        }
        ctx.strokeStyle = theme.isIdle ? PAL.idleLine : PAL.fanucSh;
        ctx.lineWidth = isCell ? 3 : 1.7;
        ctx.beginPath();
        ctx.moveTo(midLx, midLy);
        ctx.lineTo(tc[0], tc[1]);
        ctx.stroke();
        if (working && !theme.isFault) {
            const beamLen = isCell ? 18 : 10;
            ctx.strokeStyle = PAL.arcCore;
            ctx.lineWidth = isCell ? 2 : 1.4;
            ctx.beginPath();
            ctx.moveTo(tc[0], tc[1]);
            ctx.lineTo(tc[0] + wux * beamLen, tc[1] + wuy * beamLen);
            ctx.stroke();
            ctx.fillStyle = PAL.arcGlow;
            ctx.beginPath();
            ctx.arc(tc[0] + wux * beamLen, tc[1] + wuy * beamLen, isCell ? 6.5 : 3.5, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (prog === 'PAINT') {
        /* HVLP spray gun body + overhead cup + 3-port air cap */
        ctx.strokeStyle = theme.slate;
        ctx.lineWidth = isCell ? 3.8 : 2;
        ctx.beginPath();
        ctx.moveTo(flx, fly);
        ctx.lineTo(tc[0], tc[1]);
        ctx.stroke();
        ctx.fillStyle = theme.metalHi;
        ctx.beginPath();
        ctx.arc(flx + wux * (isCell ? 5 : 2.5) - wnx * (isCell ? 5 : 2.5), fly + wuy * (isCell ? 5 : 2.5) - wny * (isCell ? 5 : 2.5), isCell ? 3.6 : 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = theme.line;
        ctx.lineWidth = 0.9;
        ctx.stroke();
        if (isCell) {
            ctx.strokeStyle = PAL.fanucSh;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(tc[0] - wnx * 3.5, tc[1] - wny * 3.5);
            ctx.lineTo(tc[0] + wnx * 3.5, tc[1] + wny * 3.5);
            ctx.stroke();
        }
        if (working && !theme.isFault) {
            const fanL = (isCell ? 24 : 13) * (0.9 + 0.14 * Math.sin(pulse * 18));
            const fanW = isCell ? 13 : 7;
            ctx.fillStyle = PAL.mist;
            ctx.beginPath();
            ctx.moveTo(tc[0], tc[1]);
            ctx.lineTo(tc[0] + wux * fanL + wnx * fanW, tc[1] + wuy * fanL + wny * fanW);
            ctx.lineTo(tc[0] + wux * fanL - wnx * fanW, tc[1] + wuy * fanL - wny * fanW);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(67,76,86,0.38)';
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(tc[0], tc[1]);
            ctx.lineTo(tc[0] + wux * fanL + wnx * fanW, tc[1] + wuy * fanL + wny * fanW);
            ctx.moveTo(tc[0], tc[1]);
            ctx.lineTo(tc[0] + wux * fanL - wnx * fanW, tc[1] + wuy * fanL - wny * fanW);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    } else if (prog === 'ASSY') {
        /* Inline Atlas Copco DC servo nutrunner spindle + reaction bar + OK/NOK halo */
        ctx.strokeStyle = theme.slate;
        ctx.lineWidth = isCell ? 5 : 2.6;
        ctx.beginPath();
        ctx.moveTo(flx, fly);
        ctx.lineTo(tc[0], tc[1]);
        ctx.stroke();
        ctx.strokeStyle = theme.metalHi;
        ctx.lineWidth = isCell ? 2.2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(flx + wux * 3, fly + wuy * 3);
        ctx.lineTo(tc[0] - wux * 2, tc[1] - wuy * 2);
        ctx.stroke();
        if (isCell) {
            /* Torque reaction bar + live OK/NOK status ring */
            ctx.strokeStyle = theme.metalHi;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(flx + wux * 4, fly + wuy * 4);
            ctx.lineTo(flx + wux * 4 + wnx * 8, fly + wuy * 4 + wny * 8);
            ctx.stroke();
            if (working) {
                ctx.strokeStyle = theme.isFault ? PAL.fault : (theme.isDerate ? PAL.derate : PAL.run);
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.arc(tc[0], tc[1], 5.5, 0, Math.PI * 2);
                ctx.stroke();
            }
        }
        if (working && !theme.isFault) {
            ctx.strokeStyle = PAL.run;
            ctx.lineWidth = isCell ? 1.8 : 1.2;
            ctx.beginPath();
            ctx.arc(tc[0], tc[1], isCell ? 7.5 : 4.2, q[5], q[5] + Math.PI * 1.35);
            ctx.stroke();
        }
    } else if (prog === 'METRO' || prog === 'VISION' || prog === 'TEST') {
        /* Dual-barrel optical inspection sensor + hairline triangulation scan cone */
        const bw = isCell ? 6.5 : 3.4;
        ctx.strokeStyle = theme.slate;
        ctx.lineWidth = isCell ? 4.4 : 2.2;
        ctx.beginPath();
        ctx.moveTo(flx + wnx * (bw * 0.5), fly + wny * (bw * 0.5));
        ctx.lineTo(flx - wnx * (bw * 0.5), fly - wny * (bw * 0.5));
        ctx.stroke();
        ctx.lineWidth = isCell ? 2.2 : 1.3;
        ctx.beginPath();
        ctx.moveTo(flx, fly);
        ctx.lineTo(tc[0], tc[1]);
        ctx.stroke();
        if (working && !theme.isFault) {
            const sl = isCell ? 16 : 9, sw = isCell ? 7 : 4;
            ctx.fillStyle = PAL.runSoft;
            ctx.beginPath();
            ctx.moveTo(tc[0], tc[1]);
            ctx.lineTo(tc[0] + wux * sl + wnx * sw, tc[1] + wuy * sl + wny * sw);
            ctx.lineTo(tc[0] + wux * sl - wnx * sw, tc[1] + wuy * sl - wny * sw);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = PAL.run;
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    } else {
        /* Pneumatic 2-jaw parallel gripper (actuator rail + machined fingers + carried SKU) */
        const jawSpread = holding ? (isCell ? 5.6 : 3.2) : (isCell ? 10.5 : 5.6);
        const jawLen = isCell ? 13 : 6.8;
        /* Actuator guide block */
        ctx.strokeStyle = theme.slate;
        ctx.lineWidth = isCell ? 4.2 : 2.3;
        ctx.beginPath();
        ctx.moveTo(flx + wnx * (jawSpread + 1.5), fly + wny * (jawSpread + 1.5));
        ctx.lineTo(flx - wnx * (jawSpread + 1.5), fly - wny * (jawSpread + 1.5));
        ctx.stroke();
        /* Machined L-fingers */
        ctx.strokeStyle = theme.line;
        ctx.lineWidth = isCell ? 2.2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(flx + wnx * jawSpread, fly + wny * jawSpread);
        ctx.lineTo(flx + wnx * jawSpread + wux * jawLen, fly + wny * jawSpread + wuy * jawLen);
        ctx.moveTo(flx - wnx * jawSpread, fly - wny * jawSpread);
        ctx.lineTo(flx - wnx * jawSpread + wux * jawLen, fly - wny * jawSpread + wuy * jawLen);
        ctx.stroke();
        if (prog === 'DOCK' || prog === 'ASRS' || prog === 'ROBOT') {
            /* Vacuum spreader and suction cups */
            const spread = isCell ? 20 : 10;
            ctx.strokeStyle = theme.line;
            ctx.lineWidth = isCell ? 3.2 : 1.8;
            ctx.beginPath();
            ctx.moveTo(flx - wnx * spread, fly - wny * spread);
            ctx.lineTo(flx + wnx * spread, fly + wny * spread);
            [-1, 0, 1].forEach(d => {
                const ax = flx + wnx * spread * d, ay = fly + wny * spread * d;
                const bx = ax + wux * jawLen * .65, by = ay + wuy * jawLen * .65;
                ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
                ctx.moveTo(bx - wnx * 3 * (isCell ? 1 : .5), by - wny * 3 * (isCell ? 1 : .5));
                ctx.lineTo(bx + wnx * 3 * (isCell ? 1 : .5), by + wny * 3 * (isCell ? 1 : .5));
            });
            ctx.stroke();
        } else if (prog === 'PACK') {
            /* Horizontal palletizing forks */
            ctx.strokeStyle = theme.line;
            ctx.lineWidth = isCell ? 3 : 1.7;
            ctx.beginPath();
            ctx.moveTo(flx, fly); ctx.lineTo(tc[0] - 13 * (isCell ? 1 : .5), tc[1] - 5 * (isCell ? 1 : .5));
            ctx.lineTo(tc[0] - 13 * (isCell ? 1 : .5), tc[1] + 8 * (isCell ? 1 : .5));
            ctx.lineTo(tc[0] + 17 * (isCell ? 1 : .5), tc[1] + 8 * (isCell ? 1 : .5));
            ctx.stroke();
        }
        if (holding && !theme.isIdle) {
            if (opts.cellState) {
                const size = isCell ? 34 : 18;
                drawCellPart(tc[0], tc[1] + size * cellPartHalfHeight(prog) * .55,
                    size, prog, opts.cellState, 'elev', isCell ? 1.8 : 1.25);
            } else {
                drawSkuPart(tc[0], tc[1], isCell ? 22 : 10, sku || 'A', theme.isFault, isCell ? 1.8 : 0);
            }
        }
    }

    /* ---- 10. Circular Servo Motor Caps on J2, J3, J5 ---- */
    drawCellRobotDetails(opts, theme);
    drawMotorCap(j2[0], j2[1], (isCell ? 11.2 : 5.4) * Math.sqrt(bulk), theme, isCell);
    drawMotorCap(j3[0], j3[1], (isCell ? 9.2 : 4.5) * Math.sqrt(bulk), theme, isCell);
    drawMotorCap(jw[0], jw[1], (isCell ? 6.0 : 3.0) * Math.sqrt(bulk), theme, isCell);

    drawArmCastingAndCables([b0, j2, j3, jw, tc], prog, theme, isCell ? 1 : 0.5, false, sway);

    /* ---- 11. Explicit J1..J6 Architectural Callouts in 6-AXIS CELL ---- */
    if (isCell) {
        ctx.font = '700 11px ' + MONO;
        ctx.fillStyle = theme.isFault ? PAL.fault : PAL.mute;
        ctx.textAlign = 'left';
        ctx.fillText('J1', b0[0] + drumW + 8, ringY + 4);
        ctx.textAlign = 'right';
        ctx.fillText('J2', j2[0] - 18, j2[1] - 12);
        ctx.textAlign = 'center';
        const j3LabelY = opts.topLimit ? Math.max(opts.topLimit + 13, j3[1] - 14) : (j3[1] - 14);
        ctx.fillText('J3', j3[0] + 10, j3LabelY);
        if (fanucFamilyFor(prog).axes === 4) {
            ctx.textAlign = 'left';
            ctx.fillText('J4', tc[0] + 14, tc[1] - 8);
        } else {
            ctx.fillText('J4', j4x + fnx * 17, j4y + fny * 17 + 3);
            ctx.textAlign = 'left';
            ctx.fillText('J5', jw[0] + 11, jw[1] - 7);
            ctx.fillStyle = working && !theme.isFault ? PAL.arcCore : (theme.isFault ? PAL.fault : PAL.mute);
            ctx.fillText('J6', tc[0] + 12, tc[1] + 4);
        }
    }
}

let bayBgCanvas = null;
let bayBgKey = '';

function getBayBackdrop(n, colSpan, guardTopY, armBaseY, beltY) {
    const key = n + ':' + canvasScale.toFixed(3);
    if (bayBgCanvas && bayBgKey === key) return bayBgCanvas;
    const bw = Math.round(W * canvasScale);
    const bh = Math.round(340 * canvasScale);
    if (!bayBgCanvas) bayBgCanvas = document.createElement('canvas');
    bayBgCanvas.width = bw;
    bayBgCanvas.height = bh;
    bayBgKey = key;
    const bc = bayBgCanvas.getContext('2d', { alpha: false });
    bc.setTransform(canvasScale, 0, 0, canvasScale, 0, 0);
    bc.fillStyle = PAL.paper;
    bc.fillRect(0, 0, W, 340);

    /* 1. Architectural Bay Floor, Upper-Left Skylight Wash, Overhead Busway & Guarding */
    bc.fillStyle = PAL.floor;
    bc.fillRect(96, guardTopY, 1768, armBaseY - guardTopY + 14);
    /* Baked directional upper-left warm skylight to lower-right slate shadow (zero per-frame cost) */
    const bayWash = bc.createLinearGradient(96, guardTopY, 1864, armBaseY + 14);
    bayWash.addColorStop(0, 'rgba(255,253,246,0.52)');
    bayWash.addColorStop(0.55, 'rgba(243,240,232,0.0)');
    bayWash.addColorStop(1, 'rgba(67,76,86,0.08)');
    bc.fillStyle = bayWash;
    bc.fillRect(96, guardTopY, 1768, armBaseY - guardTopY + 14);

    bc.fillStyle = PAL.floorDeep;
    bc.fillRect(96, armBaseY - 8, 1768, 22);

    /* Subtle architectural safety curb diagonal ticks along bay threshold */
    bc.strokeStyle = 'rgba(154,122,51,0.28)';
    bc.lineWidth = 1;
    bc.beginPath();
    for (let hx = 102; hx < 1858; hx += 16) {
        bc.moveTo(hx, armBaseY + 14);
        bc.lineTo(hx + 6, armBaseY + 9);
    }
    bc.stroke();

    /* Overhead 480V / PROFINET gantry busway rail above safety perimeter */
    bc.fillStyle = PAL.slate;
    bc.fillRect(96, guardTopY - 8, 1768, 5);
    bc.fillStyle = PAL.steelHi;
    bc.fillRect(96, guardTopY - 8, 1768, 1.5);
    bc.fillStyle = PAL.fanucMid;
    for (let i = 0; i < n; i++) {
        const cx = Math.round(96 + (i + 0.5) * colSpan);
        bc.fillRect(cx - 8, guardTopY - 7, 16, 3);
        /* Baked pedestal cast contact shadow on concrete floor */
        bc.fillStyle = 'rgba(24,27,31,0.09)';
        bc.fillRect(cx - 24, armBaseY + 1, 54, 6);
        bc.fillStyle = PAL.fanucMid;
    }

    bc.strokeStyle = PAL.guardLine;
    bc.lineWidth = 1;
    bc.beginPath();
    for (let gx = 108; gx < 1860; gx += 18) {
        bc.moveTo(gx, guardTopY + 4);
        bc.lineTo(gx, armBaseY - 8);
    }
    for (let gy = guardTopY + 26; gy < armBaseY - 12; gy += 28) {
        bc.moveTo(96, gy);
        bc.lineTo(1864, gy);
    }
    bc.stroke();

    bc.fillStyle = PAL.steelMid;
    bc.fillRect(96, guardTopY, 1768, 4);
    bc.fillStyle = PAL.steelHi;
    bc.fillRect(96, guardTopY, 1768, 1.5);
    bc.strokeStyle = PAL.floorLine;
    bc.lineWidth = 1;
    bc.beginPath();
    bc.moveTo(96, armBaseY - 8.5);
    bc.lineTo(1864, armBaseY - 8.5);
    bc.moveTo(96, armBaseY + 1.5);
    bc.lineTo(1864, armBaseY + 1.5);
    bc.stroke();

    for (let i = 0; i <= n; i++) {
        const px = Math.round(96 + i * colSpan);
        bc.fillStyle = PAL.guardPost;
        bc.fillRect(px - 2.5, guardTopY - 2, 5, armBaseY - guardTopY - 4);
        bc.fillStyle = PAL.steelHi;
        bc.fillRect(px - 2.5, guardTopY - 2, 1.6, armBaseY - guardTopY - 4);
        bc.fillStyle = PAL.fanucMid;
        bc.fillRect(px - 4.5, armBaseY - 12, 9, 4);
        bc.strokeStyle = PAL.floorLine;
        bc.lineWidth = 1;
        bc.beginPath();
        bc.moveTo(px + 0.5, armBaseY - 8);
        bc.lineTo(px + 0.5, armBaseY + 14);
        bc.stroke();
    }

    /* Conveyor floor shadow & recess bed */
    bc.fillStyle = PAL.castShadow;
    bc.fillRect(102, beltY + 24, 1764, 7);
    bc.fillStyle = '#dfe3e7';
    bc.fillRect(96, beltY - 22, 1768, 44);
    return bayBgCanvas;
}

function drawLineBoard(geom, duty, t, mtrIn) {
    ctx.setTransform(canvasScale, 0, 0, canvasScale, 0, 0);
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(0, 0, W, H);
    ctx.setLineDash([]);
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.letterSpacing = '0px';
    ctx.textBaseline = 'alphabetic';

    if (!lineState) syncStations();
    const stations = lineState.stations;
    const gates = stations.filter(s => s.gate);
    const n = Math.max(1, gates.length);
    const mtr = mtrIn || lineMetrics();
    const focusSt = activeRobotStation(gates, mtr);
    const colSpan = 1768 / n;
    const guardTopY = 128;
    const armBaseY = 266;
    const beltY = 298;
    const bufCap = params.pull ? 1 : 2;
    const beltPos = lineState.beltPos || 0;
    const lineFault = mtr.down || mtr.andon;

    /* Blit cached static bay floor, wire-mesh guarding, stanchions & conveyor recess (1 drawImage!) */
    const bg = getBayBackdrop(n, colSpan, guardTopY, armBaseY, beltY);
    ctx.drawImage(bg, 0, 0, W, 340);

    /* ---- Section Header: process line title block and scale ---- */
    const armScaleNow = Math.min(0.098, Math.max(0.066, colSpan / 1540));
    drawProcessTitleBlock(96, 12, geom, gates, params.pull);

    const leanTag = (params.pull ? ('PULL ' + params.kanban) : 'PUSH')
        + '  ·  ' + (params.batch === 1 ? 'HEIJUNKA' : ('BATCH ' + params.batch))
        + '  ·  SMED ' + params.smed + 'S';
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 15px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillText(leanTag, 1864, 40);

    drawProcessScale(1110, 46, armScaleNow);

    /* Subtle ambient overhead 5-Ton bridge crane trolley gliding along baked gantry busway */
    const craneX = 260 + (0.5 + 0.44 * Math.sin(lineState.sim * 0.045 + params.seed * 0.13)) * 1440;
    ctx.fillStyle = PAL.slate;
    ctx.fillRect(craneX - 18, 63, 36, 7);
    ctx.fillStyle = PAL.fanucMid;
    ctx.fillRect(craneX - 12, 65, 24, 3);
    ctx.fillStyle = PAL.derate;
    ctx.fillRect(craneX - 2, 61, 4, 2);

    /* ---- 2. Detailed Cylindrical Roller Conveyor ---- */

    /* Rollers with end caps and axle pins, cached as one repeating tile */
    if (!rollerPattern) {
        const rt = document.createElement('canvas');
        rt.width = 16; rt.height = 32;
        const rctx = rt.getContext('2d');
        rctx.fillStyle = '#d5d3ca'; rctx.fillRect(0, 0, 16, 32);
        /* Axle pins extending into both rails */
        rctx.fillStyle = '#434c56';
        rctx.fillRect(5, 0, 2, 32);
        /* Roller body */
        rctx.fillStyle = '#b8bec3'; rctx.fillRect(2, 3, 9, 26);
        rctx.fillStyle = '#eef0ef'; rctx.fillRect(3, 4, 3, 24);
        rctx.fillStyle = '#7d858d'; rctx.fillRect(9, 4, 2, 24);
        rctx.strokeStyle = '#434c56'; rctx.lineWidth = 1;
        rctx.strokeRect(1.5, 2.5, 10, 27);
        /* Roller end caps */
        rctx.fillStyle = '#525b64';
        rctx.fillRect(1, 2, 11, 4);
        rctx.fillRect(1, 26, 11, 4);
        rctx.fillStyle = '#dfe3e7';
        rctx.fillRect(3, 3, 6, 1);
        rctx.fillRect(3, 27, 6, 1);
        rollerPattern = ctx.createPattern(rt, 'repeat');
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(128, beltY - 16, 1704, 32);
    ctx.clip();
    const rollerPitch = 16;
    const rOff = beltPos % rollerPitch;
    ctx.translate(122 + rOff, beltY - 16);
    ctx.fillStyle = rollerPattern;
    ctx.fillRect(-16, 0, 1732, 32);
    ctx.restore();

    /* Extruded brushed-aluminum upper & lower conveyor side rails */
    const railColor = lineFault ? PAL.fault : PAL.slate;
    const railHi = lineFault ? '#cc6c62' : PAL.steelHi;
    [beltY - 24, beltY + 16].forEach(ry => {
        ctx.fillStyle = railColor;
        ctx.fillRect(96, ry, 1768, 8);
        ctx.fillStyle = railHi;
        ctx.fillRect(96, ry, 1768, 1.5);
        ctx.strokeStyle = lineFault ? PAL.fault : PAL.ink;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(96.5, ry + 0.5, 1767, 7);

        /* Rail fasteners: hex bolts at regular intervals, with rail splice plates */
        ctx.fillStyle = PAL.paper;
        ctx.beginPath();
        for (let fx = 144; fx < 1830; fx += 48) {
            ctx.moveTo(fx + 2.2, ry + 4);
            ctx.arc(fx, ry + 4, 2.2, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.fillStyle = PAL.ink;
        ctx.beginPath();
        for (let fx = 144; fx < 1830; fx += 48) {
            ctx.moveTo(fx + 0.9, ry + 4);
            ctx.arc(fx, ry + 4, 0.9, 0, Math.PI * 2);
        }
        ctx.fill();
    });
    /* Splice plates and support brackets beneath the lower rail */
    ctx.strokeStyle = lineFault ? PAL.fault : PAL.slate;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < n; i++) {
        const sx = Math.round(96 + i * colSpan) + 0.5;
        ctx.moveTo(sx - 3, beltY + 24);
        ctx.lineTo(sx - 3, beltY + 29);
        ctx.lineTo(sx + 3, beltY + 29);
        ctx.lineTo(sx + 3, beltY + 24);
    }
    ctx.stroke();

    /* Left & right machined drive-head end housings with rotating spoked pulleys */
    const rollAng = beltPos * 0.085;
    [112, 1848].forEach(rx => {
        ctx.fillStyle = PAL.slate;
        ctx.fillRect(rx - 16, beltY - 23, 32, 46);
        ctx.fillStyle = PAL.steelMid;
        ctx.fillRect(rx - 15, beltY - 22, 10, 44);
        ctx.strokeStyle = lineFault ? PAL.fault : PAL.ink;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx - 15.5, beltY - 22.5, 31, 45);
        /* Rotating spoked drive drum */
        ctx.fillStyle = PAL.paper;
        ctx.beginPath();
        ctx.arc(rx, beltY, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = lineFault ? PAL.fault : PAL.ink;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        for (let sp = 0; sp < 2; sp++) {
            const a = rollAng + sp * (Math.PI / 2);
            ctx.moveTo(rx - Math.cos(a) * 8.5, beltY - Math.sin(a) * 8.5);
            ctx.lineTo(rx + Math.cos(a) * 8.5, beltY + Math.sin(a) * 8.5);
        }
        ctx.stroke();
        ctx.fillStyle = lineFault ? PAL.fault : PAL.slate;
        ctx.beginPath();
        ctx.arc(rx, beltY, 3, 0, Math.PI * 2);
        ctx.fill();
    });

    /* ---- 3. Stations: Stack Lights, Fixtures, Fanuc 6-Axis Arms & Status Labels ---- */
    stationHits = [];
    const armScale = Math.min(0.098, Math.max(0.066, colSpan / 1540));
    const poses = new Array(n);

    gates.forEach((st, i) => {
        const x = stationX(i, n);
        const bw = Math.max(26, Math.min(86, colSpan - 22));
        const m = lineState.machines.get(st.rm.n);
        const mode = m ? m.mode : 'starve';
        const isAlert = mode === 'down' || mode === 'andon';
        const isIdle = mode === 'starve';
        const isFocus = focusSt && focusSt.rm.n === st.rm.n;
        const postX = Math.round(96 + i * colSpan) + 12;

        stationHits.push({ x0: x - colSpan / 2, x1: x + colSpan / 2, y0: 72, y1: 382, roomN: st.rm.n });

        /* Fault bay illuminated safety light-curtain zone with fine diagonal hatch */
        if (isAlert) {
            const bx0 = x - colSpan * 0.45, by0 = guardTopY + 3, bW = colSpan * 0.90, bH = armBaseY - guardTopY + 4;
            ctx.fillStyle = PAL.faultSoft;
            ctx.fillRect(bx0, by0, bW, bH);
            ctx.save();
            ctx.beginPath();
            ctx.rect(bx0, by0, bW, bH);
            ctx.clip();
            ctx.strokeStyle = 'rgba(163,50,38,0.20)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let d = -bH; d < bW + bH; d += 12) {
                ctx.moveTo(bx0 + d, by0 + bH);
                ctx.lineTo(bx0 + d + bH, by0);
            }
            ctx.stroke();
            ctx.restore();
            ctx.strokeStyle = PAL.fault;
            ctx.lineWidth = 1.6;
            ctx.setLineDash([5, 4]);
            ctx.strokeRect(bx0 + 0.5, by0 + 0.5, bW - 1, bH - 1);
            ctx.setLineDash([]);
        }

        /* 3-lens industrial stack-light tower on station guarding post */
        drawStackLight(postX, guardTopY, mode, st.degraded);

        /* Plant plate: ruled program and model, status lamp and state, cycle bar. */
        const fam = fanucFamilyFor(st.rm.program);
        const plateW = Math.max(54, colSpan - 8);
        const plateX = x - plateW / 2;
        ctx.save();
        if (isIdle) {
            ctx.fillStyle = 'rgba(67,76,86,0.055)';
            ctx.fillRect(x - colSpan / 2 + 1, 73, colSpan - 2, beltY - 25 - 73);
            ctx.fillRect(x - colSpan / 2 + 1, beltY + 25, colSpan - 2, 374 - (beltY + 25));
            ctx.setLineDash([5, 4]);
        }
        ctx.strokeStyle = isIdle ? 'rgba(67,76,86,0.65)' : 'rgba(24,27,31,0.32)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x - colSpan / 2 + 0.5, 72.5, colSpan - 1, 302);
        ctx.restore();

        ctx.fillStyle = isIdle ? PAL.floorDeep : PAL.paper;
        ctx.fillRect(plateX, 76, plateW, 50);

        const plateState = mode === 'down' ? 'FAULT'
            : mode === 'andon' ? 'ANDON'
            : (m && m.dcsHold ? 'DCS HOLD'
            : mode === 'starve' ? 'IDLE'
            : mode === 'block' ? 'BLOCKED'
            : mode === 'setup' ? 'SETUP'
            : mode === 'run' ? 'RUN' : mode.toUpperCase());
        const lamp = isAlert ? PAL.fault
            : (m && m.dcsHold ? PAL.derate
            : (mode === 'setup' || mode === 'block' ? PAL.derate
            : (isIdle ? PAL.paper
            : (st.degraded ? PAL.derate : PAL.run))));

        ctx.fillStyle = isAlert ? PAL.faultSoft : (isIdle ? PAL.slate : PAL.floor);
        ctx.fillRect(plateX + 1, 105, plateW - 2, 20);

        ctx.save();
        if (isIdle && !isFocus) ctx.setLineDash([4, 3]);
        ctx.strokeStyle = isFocus ? PAL.ink : (isIdle ? PAL.slate : 'rgba(24,27,31,0.5)');
        ctx.lineWidth = isFocus ? 1.5 : 1;
        ctx.strokeRect(plateX + 0.5, 76.5, plateW - 1, 49);
        ctx.setLineDash([]);
        ctx.strokeStyle = isIdle ? PAL.slate : 'rgba(24,27,31,0.5)';
        ctx.beginPath();
        ctx.moveTo(plateX + 4, 90.5);
        ctx.lineTo(plateX + plateW - 4, 90.5);
        ctx.moveTo(plateX, 105.5);
        ctx.lineTo(plateX + plateW, 105.5);
        ctx.stroke();

        ctx.beginPath();
        ctx.rect(plateX + 3, 77, plateW - 6, 28);
        ctx.clip();
        ctx.fillStyle = isAlert ? PAL.fault : PAL.ink;
        ctx.font = '700 ' + (n > 16 ? '10px ' : '11px ') + MONO;
        ctx.textAlign = 'left';
        ctx.fillText((st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2))) + '  ' + st.rm.program, plateX + 4, 88, plateW - 8);
        ctx.fillStyle = isIdle ? PAL.slate : PAL.mute;
        ctx.font = '400 ' + (n > 16 ? '9px ' : '10px ') + MONO;
        ctx.fillText(fam.key, plateX + 4, 102, plateW - 8);
        ctx.restore();

        const lampX = plateX + 11, lampY = 115.5;
        ctx.fillStyle = lamp;
        ctx.beginPath();
        ctx.arc(lampX, lampY, 5.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isIdle ? PAL.paper : PAL.ink;
        ctx.lineWidth = 1;
        ctx.stroke();
        if (isIdle) {
            ctx.fillStyle = PAL.slate;
            ctx.fillRect(lampX - 2.8, lampY - 1, 5.6, 2);
        } else {
            ctx.fillStyle = 'rgba(255,255,255,0.65)';
            ctx.beginPath();
            ctx.arc(lampX - 1.7, lampY - 1.8, 1.6, 0, Math.PI * 2);
            ctx.fill();
        }

        const stateSize = plateW < 125 ? 10 : 11;
        ctx.font = '700 ' + stateSize + 'px ' + MONO;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isIdle && !isAlert && !(m && m.dcsHold) ? PAL.paper
            : (isAlert ? PAL.fault : PAL.ink);
        const stateMax = plateW - 28;
        ctx.fillText(plateState, plateX + 21, lampY + 0.5, stateMax);
        ctx.textBaseline = 'alphabetic';
        const stateW = Math.min(stateMax, ctx.measureText(plateState).width);

        let fill = 0;
        if (mode === 'down' || mode === 'andon' || mode === 'block') fill = 1;
        else if (mode === 'run' || mode === 'setup') fill = Math.max(0, Math.min(1, m.u));
        const barX = plateX + 21 + stateW + 8;
        const barW = plateX + plateW - 5 - barX;
        if (barW >= 12) {
            ctx.fillStyle = isIdle ? '#59616a' : PAL.floorDeep;
            ctx.fillRect(barX, 112.5, barW, 6);
            if (fill > 0) {
                ctx.fillStyle = isAlert ? PAL.fault : (mode === 'setup' || st.degraded ? PAL.derate : PAL.fanucMid);
                ctx.fillRect(barX, 112.5, barW * fill, 6);
            }
            ctx.strokeStyle = isIdle ? PAL.idleSlate : PAL.slate;
            ctx.lineWidth = 1;
            ctx.strokeRect(barX + 0.5, 113, barW - 1, 5);
        } else if (fill > 0) {
            ctx.fillStyle = isAlert ? PAL.fault : PAL.fanucMid;
            ctx.fillRect(plateX + 2, 123, (plateW - 4) * fill, 2);
        }

        /* Solve live 6-axis pose (memoized for static idle/faulted poses to save mobile CPU) */
        const pose = sampleCellPose(st.rm.program, m, m ? m.u : 0);
        /* Station-specific fixture and the part currently in this cell */
        const cellState = cellPartState(m, pose);
        if (phoneLineOnly) {
            installCellStrokeCompensation(ctx);
            cellStrokeScale = 1680 / W;
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - colSpan / 2 + 1, 127, colSpan - 2, armBaseY - 127 + 7);
        ctx.clip();
        drawStationFixture(x, armBaseY, st.rm.program, colSpan, isAlert, isIdle,
            cellState.sku, cellState.held, cellState);
        poses[i] = pose;
        let q, fk;
        if (isIdle || isAlert || (m && m.dcsHold)) {
            const pKey = st.rm.program + ':' + Math.round(pose.pos[0]) + ':' + Math.round(pose.pos[1]) + ':' + Math.round(pose.pos[2]) + ':' + Math.round(pose.pitch * 100);
            let cached = staticIkCache.get(pKey);
            if (!cached) {
                q = ik6(pose.pos, pose.pitch, pose.yaw, pose.roll, null, fanucFamilyFor(st.rm.program));
                fk = fk6(q);
                cached = { q, fk };
                if (staticIkCache.size > 128) staticIkCache.clear();
                staticIkCache.set(pKey, cached);
            } else {
                q = cached.q; fk = cached.fk;
            }
        } else {
            q = ik6(pose.pos, pose.pitch, pose.yaw, pose.roll, null, fanucFamilyFor(st.rm.program));
            fk = fk6(q);
        }
        const sku = cellState.sku;
        const baseX = x - Math.min(34, colSpan * 0.21);
        drawCellRobotFootprint(baseX, armBaseY,
            17 * (CELL_ROBOT_DRAW[fam.key] || CELL_ROBOT_DRAW['M-710iC/50']).base,
            cellState, false);
        const projLine = p => [
            baseX + (p[0] * 0.56 + p[1] * 0.34) * armScale,
            armBaseY - p[2] * armScale,
        ];
        drawFanucArm({
            fk, q, proj: projLine,
            prog: st.rm.program,
            mode,
            working: cellState.working,
            holding: cellState.held,
            sway: pose.sway,
            toolPulse: pose.toolPulse,
            sku,
            cellState,
            detail: 'line',
        });
        {
            const { scale: fs, cx: fixtureCenter } = stationFixtureLayout(x, colSpan);
            const spec = cellDrawSpec(st.rm.program);
            const tx = fixtureCenter + (st.rm.program === 'PACK' ? -17 * fs : 0);
            const ty = armBaseY - (spec.seat + (st.rm.program === 'DOCK' ? 9 : 0)) * fs
                - 40 * fs * cellPartHalfHeight(st.rm.program);
            drawCellProcess(st.rm.program, cellState, projLine(fk.tcp), [tx, ty], fs, false);
        }
        ctx.restore();
        if (phoneLineOnly) cellStrokeScale = 0;

        const stateLabel = isAlert
            ? (st.faultCode || (mode === 'andon' ? 'ANDON' : 'FAULT'))
            : (m && m.dcsHold ? 'DCS HOLD'
            : (st.degraded && mode === 'run' ? (st.rel && st.rel.cbmTrigger ? st.rel.cbmTrigger.short : 'DERATE') : pose.step));
        ctx.fillStyle = isAlert ? PAL.fault : (isFocus ? PAL.ink : PAL.mute);
        ctx.font = '700 ' + (n > 14 ? '9px ' : '10px ') + MONO;
        ctx.textAlign = 'center';
        const partLabel = cellState.held ? (' · HELD ' + cellState.sku)
            : (cellState.seated ? (' · SEATED ' + cellState.sku) : ' · EMPTY');
        ctx.fillText(stateLabel + partLabel, x, beltY + 43, Math.max(30, colSpan - 10));

        /* Station number below the conveyor matches the plate */
        const stnId = st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2));
        ctx.font = '700 12px ' + MONO;
        const idW = 42;
        ctx.fillStyle = isFocus ? PAL.ink : PAL.paper;
        ctx.fillRect(x - idW / 2, beltY + 51, idW, 18);
        ctx.strokeStyle = isAlert ? PAL.fault : (isFocus ? PAL.ink : PAL.slate);
        ctx.lineWidth = 1;
        ctx.strokeRect(x - idW / 2 + 0.5, beltY + 51.5, idW - 1, 17);
        ctx.fillStyle = isFocus ? PAL.paper : (isAlert ? PAL.fault : PAL.ink);
        ctx.textAlign = 'center';
        ctx.fillText(stnId, x, beltY + 64);
        if (isFocus) {
            ctx.strokeStyle = isAlert ? PAL.fault : PAL.ink;
            ctx.lineWidth = 1.6;
            ctx.strokeRect(x - colSpan / 2 + 2.5, 74.5, colSpan - 5, 298);
        }
    });

    /* Crane trolley rides above the station plates. */
    ctx.fillStyle = PAL.slate;
    ctx.fillRect(craneX - 18, 63, 36, 7);
    ctx.fillStyle = PAL.fanucMid;
    ctx.fillRect(craneX - 12, 65, 24, 3);
    ctx.fillStyle = PAL.derate;
    ctx.fillRect(craneX - 2, 61, 4, 2);

    /* ---- 3b. Inter-Cell Fanuc DCS Space Check Interference Boundaries (batched) ---- */
    const activeDcs = new Set((lineState.activeDcsZones || []).map(z => z.idx));
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(82,88,96,0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n - 1; i++) {
        const famA = fanucFamilyFor(gates[i].rm.program);
        const famB = fanucFamilyFor(gates[i + 1].rm.program);
        if (famA.reachMm + famB.reachMm <= 3400 || activeDcs.has(i)) continue;
        const xMid = Math.round(96 + (i + 1) * colSpan);
        ctx.moveTo(xMid + 0.5, guardTopY + 12);
        ctx.lineTo(xMid + 0.5, armBaseY - 4);
    }
    ctx.stroke();
    ctx.textAlign = 'center';
    for (let i = 0; i < n - 1; i++) {
        const famA = fanucFamilyFor(gates[i].rm.program);
        const famB = fanucFamilyFor(gates[i + 1].rm.program);
        if (famA.reachMm + famB.reachMm <= 3400) continue;
        const xMid = Math.round(96 + (i + 1) * colSpan);
        const busy = activeDcs.has(i);
        if (busy) {
            ctx.fillStyle = 'rgba(184,122,36,0.16)';
            ctx.fillRect(xMid - 10, guardTopY + 8, 20, armBaseY - guardTopY - 12);
            ctx.strokeStyle = PAL.derate;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(xMid + 0.5, guardTopY + 12);
            ctx.lineTo(xMid + 0.5, armBaseY - 4);
            ctx.stroke();
        }
        ctx.fillStyle = busy ? PAL.derate : PAL.mute;
        ctx.font = (busy ? '700 ' : '500 ') + '8.5px ' + MONO;
        ctx.fillText(busy ? 'DCS HOLD' : ('Z' + pad(i + 1, 2)), xMid, guardTopY + 21);
    }
    ctx.setLineDash([]);

    /* ---- 4. Supermarket Queue Slots & Parts Seated on the Roller Conveyor ---- */
    gates.forEach((st, i) => {
        const m = lineState.machines.get(st.rm.n);
        if (!m) return;
        const x = stationX(i, n);
        const pose = poses[i];
        for (let k = 0; k < bufCap; k++) {
            const qx = x - 34 - k * 20;
            if (qx < 130) continue;
            ctx.strokeStyle = 'rgba(24,27,31,0.32)';
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 2]);
            ctx.strokeRect(Math.round(qx - 9) + 0.5, beltY - 12.5, 18, 25);
            ctx.setLineDash([]);
        }
        /* Hide conveyor part while a pick-and-place arm is physically carrying it */
        if (m.busy && !(pose && pose.holding)) {
            drawConveyorPart(x, beltY, 19, m.busy.sku, m.mode === 'down' || m.mode === 'andon');
        }
        m.queue.forEach((part, k) => {
            const qx = x - 34 - k * 20;
            if (qx < 130) return;
            drawConveyorPart(qx, beltY, 14, part.sku, false);
        });
        if (lineState.marks.some(mark => mark.i === i)) {
            ctx.strokeStyle = PAL.fault;
            ctx.lineWidth = 2;
            ctx.strokeRect(x - 8.5, beltY - 38.5, 16, 16);
        }
    });

    /* Parts actively riding the moving roller conveyor station-to-station */
    const inTransit = lineState.inTransit || [];
    for (let k = 0; k < inTransit.length; k++) {
        const tr = inTransit[k];
        const xFrom = stationX(tr.fromI, n) + 14;
        const xTo = stationX(tr.toI, n) - 34;
        const frac = Math.max(0, Math.min(1, tr.elapsed / Math.max(0.05, tr.dur)));
        const px = xFrom + (xTo - xFrom) * frac;
        drawConveyorPart(px, beltY, 16, tr.part.sku, false);
    }

    /* Finished parts gliding off PACK out the conveyor exit */
    const exiting = lineState.exiting || [];
    for (let k = 0; k < exiting.length; k++) {
        const ex = exiting[k];
        const xFrom = stationX(ex.fromI, n) + 14;
        const frac = Math.max(0, Math.min(1, ex.elapsed / Math.max(0.05, ex.dur)));
        const px = xFrom + (1828 - xFrom) * frac;
        drawConveyorPart(px, beltY, 16, ex.part.sku, false);
    }

    /* CONWIP card rail: cards return from PACK to DOCK */
    if (params.pull) drawConwipRail(n, mtr);

    if (phoneLineOnly) return;
    drawFigures(mtr);
    drawRobotBay(focusSt, mtr);
    drawYamazumi(gates, mtr);
    drawFlowTrace(mtr);
    drawBand(geom, duty, mtr);
}

function drawProcessTitleBlock(x, y, geom, gates, pull) {
    const w = 900, h = 46;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    ctx.lineWidth = 1;
    ctx.beginPath();
    [300, 560, 740].forEach(dx => {
        ctx.moveTo(x + dx + 0.5, y);
        ctx.lineTo(x + dx + 0.5, y + h);
    });
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = PAL.ink;
    ctx.font = '600 18px ' + SANS;
    ctx.letterSpacing = '5px';
    ctx.fillText('PROCESS LINE', x + 14, y + 30);
    ctx.letterSpacing = '0px';

    const first = gates[0], last = gates[gates.length - 1];
    const idOf = (st, i) => st ? (st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2))) : '—';
    const cells = [
        [300, 'LINE', geom.site.toUpperCase()],
        [560, 'STATIONS', idOf(first, 0) + '–' + idOf(last, gates.length - 1)],
        [740, 'SHEET', 'PL-01 · ELEV'],
    ];
    cells.forEach(([dx, k, v]) => {
        ctx.fillStyle = PAL.mute;
        ctx.font = '400 10px ' + MONO;
        ctx.fillText(k, x + dx + 12, y + 16);
        ctx.fillStyle = PAL.ink;
        ctx.font = '700 14px ' + MONO;
        ctx.fillText(v, x + dx + 12, y + 35);
    });
}

function drawProcessScale(x, y, armScale) {
    const mm = 1000;
    const len = mm * armScale;
    const segs = 4;
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 10px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText('ROBOT SCALE', x, y - 22);
    for (let i = 0; i < segs; i++) {
        ctx.fillStyle = i % 2 ? PAL.paper : PAL.ink;
        ctx.fillRect(x + len * i / segs, y - 6, len / segs, 6);
    }
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y - 5.5, len, 5);
    ctx.fillStyle = PAL.ink;
    ctx.font = '400 11px ' + MONO;
    ctx.textAlign = 'center';
    ctx.fillText('0', x, y - 10);
    ctx.fillText('500', x + len / 2, y - 10);
    ctx.textAlign = 'left';
    ctx.fillText('1000 mm', x + len + 8, y);
}

function drawConveyorPart(x, y, sz, sku, fault) {
    /* Carrier pallet spans the rollers and stops short of both rails */
    const cw = sz + 4;
    const left = Math.round(x - cw / 2);
    const code = sku || 'A';

    /* Contact shadow cast by the seated carrier onto the rollers */
    ctx.fillStyle = 'rgba(24,27,31,0.22)';
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 2, cw / 2 + 3, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(24,27,31,0.48)';
    ctx.fillRect(left + 2, y - 11, cw + 1, 26);

    ctx.fillStyle = PAL.paper;
    ctx.fillRect(left, y - 14, cw, 28);
    ctx.strokeStyle = fault ? PAL.fault : PAL.ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(left + 0.5, y - 13.5, cw - 1, 27);
    /* Pallet contact pads at the upper and lower rollers */
    ctx.fillStyle = fault ? PAL.fault : PAL.fanucSh;
    ctx.fillRect(left + 2, y - 13, 3, 3);
    ctx.fillRect(left + cw - 5, y - 13, 3, 3);
    ctx.fillRect(left + 2, y + 10, 3, 3);
    ctx.fillRect(left + cw - 5, y + 10, 3, 3);

    const ps = Math.min(sz, 18);
    const px = Math.round(x - ps / 2);
    const py = Math.round(y - ps / 2);
    ctx.fillStyle = 'rgba(24,27,31,0.40)';
    ctx.fillRect(px + 2, py + 2, ps, ps);
    drawSkuPart(x, y, ps, code, fault);

    /* Printed SKU mark */
    const tag = Math.min(13, ps - 2);
    ctx.fillStyle = fault ? PAL.fault : PAL.paper;
    ctx.fillRect(x - tag / 2, y - tag / 2, tag, tag);
    ctx.strokeStyle = fault ? PAL.paper : PAL.ink;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x - tag / 2, y - tag / 2, tag, tag);
    ctx.fillStyle = fault ? PAL.paper : PAL.ink;
    ctx.font = '700 ' + (sz < 16 ? 10 : 11) + 'px ' + MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, x, y + 0.5);
    ctx.textBaseline = 'alphabetic';
}

function conwipCards() {
    const total = Math.max(0, params.kanban);
    const cards = new Array(total).fill(null);
    const L = lineState;
    if (!L) return cards;
    const gates = L.stations.filter(s => s.gate);
    const idOf = i => {
        const st = gates[i];
        return st ? (st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2))) : 'ST';
    };
    const held = [];
    gates.forEach((st, i) => {
        const m = L.machines.get(st.rm.n);
        if (!m) return;
        if (m.busy) held.push({ part: m.busy, at: idOf(i), transit: false });
        m.queue.forEach(part => held.push({ part, at: idOf(i), transit: false }));
    });
    (L.inTransit || []).forEach(tr => {
        held.push({ part: tr.part, at: '→' + idOf(tr.toI).replace('ST', ''), transit: true });
    });

    /* Keep each part's card number until that part leaves the line */
    const pending = [];
    held.forEach(h => {
        const k = h.part.card;
        if (Number.isInteger(k) && k >= 0 && k < total && !cards[k]) cards[k] = h;
        else pending.push(h);
    });
    let free = 0;
    pending.forEach(h => {
        while (free < total && cards[free]) free++;
        if (free < total) {
            h.part.card = free;
            cards[free] = h;
        }
    });
    return cards;
}

function drawConwipRail(n, mtr) {
    const xStart = stationX(n - 1, n);
    const xEnd = stationX(0, n);
    const left = 96, right = 1864;
    const total = Math.max(0, params.kanban);
    const stacked = total > 16;
    const top = stacked ? 377 : 382;
    const bottom = stacked ? 411 : 406;
    const midY = (top + bottom) / 2;
    const used = Math.max(0, Math.min(total, mtr.wip));
    const freeCards = Math.max(0, total - mtr.wip);

    ctx.fillStyle = PAL.floor;
    ctx.fillRect(left, top, right - left, bottom - top);

    /* Double card rail */
    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(left, top + 0.5); ctx.lineTo(right, top + 0.5);
    ctx.moveTo(left, bottom - 0.5); ctx.lineTo(right, bottom - 0.5);
    ctx.moveTo(left + 0.5, top); ctx.lineTo(left + 0.5, bottom);
    ctx.moveTo(right - 0.5, top); ctx.lineTo(right - 0.5, bottom);
    ctx.stroke();

    ctx.fillStyle = PAL.ink;
    ctx.font = '700 12px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText('CONWIP', left + 12, midY + 4);

    /* Return direction arrow */
    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(left + 112, midY);
    ctx.lineTo(left + 84, midY);
    ctx.moveTo(left + 90, midY - 5);
    ctx.lineTo(left + 84, midY);
    ctx.lineTo(left + 90, midY + 5);
    ctx.stroke();

    const cards = conwipCards();
    const cardsX = left + 132;
    /* Reserve room for the legend and the free-card count */
    const available = right - cardsX - 420;
    const pitch = Math.min(112, available / Math.max(1, total));
    const compact = stacked;
    const cardW = pitch - (compact ? 3 : 5), cardH = stacked ? 30 : 18;
    for (let k = 0; k < total; k++) {
        const cx = cardsX + k * pitch;
        const cy = top + (stacked ? 2 : 3);
        const h = cards[k];
        const filled = !!h;
        ctx.fillStyle = filled ? PAL.slate : PAL.paper;
        ctx.fillRect(cx, cy, cardW, cardH);
        ctx.strokeStyle = filled ? PAL.ink : PAL.slate;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, cy + 0.5, cardW - 1, cardH - 1);

        if (compact) {
            ctx.fillStyle = filled ? PAL.fanucHi : PAL.floorDeep;
            ctx.fillRect(cx + 1, cy + 1, cardW - 2, 13);
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';
            ctx.font = '700 10px ' + MONO;
            ctx.fillStyle = PAL.ink;
            ctx.fillText(pad(k + 1, 2), cx + cardW / 2, cy + 8);
            ctx.font = '400 11px ' + MONO;
            ctx.fillStyle = filled ? PAL.paper : PAL.mute;
            ctx.fillText(filled ? h.at : 'FREE', cx + cardW / 2, cy + 22, cardW - 3);
            ctx.textBaseline = 'alphabetic';
            continue;
        }

        const numW = 23;
        ctx.fillStyle = filled ? PAL.fanucHi : PAL.floorDeep;
        ctx.fillRect(cx + 1, cy + 1, numW, cardH - 2);
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.font = '700 11px ' + MONO;
        ctx.fillStyle = PAL.ink;
        ctx.fillText(pad(k + 1, 2), cx + 1 + numW / 2, cy + cardH / 2 + 0.5);
        ctx.font = '400 11px ' + MONO;
        ctx.fillStyle = filled ? PAL.paper : PAL.mute;
        ctx.fillText(filled ? h.at : 'FREE', cx + numW + (cardW - numW) / 2, cy + cardH / 2 + 0.5, cardW - numW - 4);
        ctx.textBaseline = 'alphabetic';
    }
    ctx.textAlign = 'left';

    /* Legend and counts */
    const legendX = cardsX + total * pitch + 24;
    ctx.fillStyle = PAL.slate;
    ctx.fillRect(legendX, midY - 5, 10, 10);
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 12px ' + MONO;
    ctx.fillText(mtr.wip + ' IN USE', legendX + 16, midY + 4);
    const ex = legendX + 116;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(ex, midY - 5, 10, 10);
    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1;
    ctx.strokeRect(ex + 0.5, midY - 4.5, 9, 9);
    ctx.fillStyle = PAL.mute;
    ctx.fillText('EMPTY', ex + 16, midY + 4);

    ctx.textAlign = 'right';
    ctx.fillStyle = freeCards === 0 ? PAL.derate : PAL.ink;
    ctx.font = '700 13px ' + MONO;
    ctx.fillText(freeCards + ' FREE', right - 12, midY + 4);
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 12px ' + MONO;
    ctx.fillText(mtr.wip + ' / ' + total + ' CARDS', right - 112, midY + 4);
}

function recordFigureTrend(m) {
    if (!lineState) return [];
    const L = lineState;
    if (!L.figureTrend) {
        L.figureTrend = [];
        /* Seed the trend from the recorded flow samples. */
        L.rateTrace.forEach(p => {
            L.figureTrend.push({
                t: p.t,
                rate: p.rate,
                takt: p.takt != null ? p.takt : m.takt,
                wip: p.wip,
                oee: p.oee != null ? p.oee : null,
            });
        });
    }
    const tr = L.figureTrend;
    const last = tr[tr.length - 1];
    if (!last || L.sim - last.t >= 2 || L.sim < last.t) {
        tr.push({ t: L.sim, rate: m.perMin, takt: m.takt, wip: m.wip, oee: m.oee });
        if (tr.length > 64) tr.splice(0, tr.length - 64);
    }
    return tr;
}

function drawTrend(x, y, w, h, values, color) {
    ctx.fillStyle = PAL.floor;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PAL.floorLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2 + 0.5);
    ctx.lineTo(x + w, y + h / 2 + 0.5);
    ctx.stroke();
    ctx.strokeStyle = PAL.slate;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, y);
    ctx.lineTo(x + 0.5, y + h - 0.5);
    ctx.lineTo(x + w, y + h - 0.5);
    ctx.stroke();

    const vals = values.filter(v => v != null && isFinite(v));
    if (!vals.length) return;
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const flat = hi - lo < 1e-6;
    const padV = flat ? Math.max(1, Math.abs(hi) * 0.1) : (hi - lo) * 0.15;
    lo -= padV; hi += padV;
    const pt = (v, i) => [
        x + 3 + (vals.length === 1 ? (w - 6) : i / (vals.length - 1) * (w - 6)),
        y + h - 3 - (v - lo) / (hi - lo) * (h - 6),
    ];
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (vals.length === 1) {
        const p = pt(vals[0], 0);
        ctx.moveTo(x + 3, p[1]);
        ctx.lineTo(p[0], p[1]);
    } else {
        vals.forEach((v, i) => {
            const p = pt(v, i);
            if (i === 0) ctx.moveTo(p[0], p[1]);
            else ctx.lineTo(p[0], p[1]);
        });
    }
    ctx.stroke();
    const end = pt(vals[vals.length - 1], vals.length - 1);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(end[0], end[1], 2.5, 0, Math.PI * 2);
    ctx.fill();
}

function figureData(m) {
    const demand = 60 / Math.max(0.1, m.takt);
    const maxWip = params.pull ? Math.max(1, params.kanban) : Math.max(1, m.n * 3);
    const tr = recordFigureTrend(m);
    const rateMax = Math.max(1, Math.ceil(Math.max(demand, m.perMin, m.capMin || 0)));
    const taktMax = Math.max(1, Math.ceil(Math.max(m.takt, m.tauBn || 0) * 1.2 / 5) * 5);
    return [
        {
            name: '01  RATE', value: fmtRate(m.perMin), unit: 'pcs/min',
            note: 'CAP ' + fmtRate(m.capMin) + ' pcs/min',
            frac: m.perMin / rateMax, max: fmtRate(rateMax),
            alert: m.down || m.andon, color: PAL.run,
            trend: tr.map(p => p.rate),
        },
        {
            name: '02  TAKT', value: m.takt.toFixed(1), unit: 's/pc',
            note: (m.missed ? ('MISS ' + m.missed + '  ·  ') : '') + 'CYCLE ' + (m.tauBn || 0).toFixed(1) + ' s',
            frac: m.takt / taktMax, max: String(taktMax),
            alert: m.overTakt || m.down || m.andon, color: PAL.slate,
            trend: tr.map(p => p.takt),
        },
        {
            name: '03  WIP', value: pad(m.wip, 2), unit: 'pcs',
            note: (params.pull ? ('LIMIT ' + params.kanban + ' pcs') : 'ON LINE') + '  ·  W0 ' + m.w0.toFixed(1),
            frac: m.wip / maxWip, max: String(maxWip),
            alert: false, color: PAL.slate,
            trend: tr.map(p => p.wip),
        },
        {
            name: '04  OEE', value: pad(Math.round(m.oee * 100), 2), unit: '%',
            note: m.block + (m.down ? ' · FAULT' : (m.andon ? ' · ANDON' : (' · VA ' + Math.round(m.vaRatio * 100) + '%'))),
            frac: m.oee, max: '100',
            alert: m.down || m.andon || m.oee < 0.5, color: PAL.slate,
            trend: tr.map(p => p.oee),
        },
    ];
}

function drawFigureInstrument(c, x, y, w, h, phone) {
    const accent = c.alert ? PAL.fault : c.color;
    const fs = phone ? 11 : 13;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = phone ? 1 : 1.3;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    const head = phone ? 23 : 30;
    ctx.fillStyle = PAL.floor;
    ctx.fillRect(x + 1, y + 1, w - 2, head - 1);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + head + 0.5);
    ctx.lineTo(x + w, y + head + 0.5);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PAL.ink;
    ctx.font = '700 ' + fs + 'px ' + SANS;
    ctx.letterSpacing = phone ? '0.5px' : '2px';
    ctx.fillText(c.name, x + (phone ? 7 : 12), y + (phone ? 16 : 20));
    ctx.letterSpacing = '0px';

    ctx.textAlign = 'right';
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + (phone ? 11 : 11) + 'px ' + MONO;
    if (!phone) ctx.fillText('TREND', x + w - 12, y + 20);

    const padX = phone ? 7 : 12;
    const valueY = y + (phone ? 55 : 77);
    ctx.textAlign = 'left';
    ctx.fillStyle = c.alert ? PAL.fault : PAL.ink;
    ctx.font = '700 ' + (phone ? 27 : 42) + 'px ' + MONO;
    ctx.fillText(c.value, x + padX, valueY);
    const vw = ctx.measureText(c.value).width;
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + (phone ? 11 : 14) + 'px ' + MONO;

    if (phone) {
        ctx.fillText(c.unit, x + padX + vw + 5, valueY);
        drawTrend(x + padX, y + 64, w - padX * 2, 25, c.trend, accent);
    } else {
        ctx.fillText(c.unit, x + padX + vw + 8, valueY);
        const tw = Math.min(150, w * 0.36);
        drawTrend(x + w - padX - tw, y + 42, tw, 40, c.trend, accent);
    }

    /* Graduated scale */
    const sx = x + padX;
    const sw = w - padX * 2;
    const sy = y + (phone ? 98 : 98);
    const frac = Math.max(0, Math.min(1, c.frac || 0));
    ctx.fillStyle = PAL.floorDeep;
    ctx.fillRect(sx, sy, sw, 5);
    ctx.fillStyle = accent;
    ctx.fillRect(sx, sy, sw * frac, 5);
    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k <= 10; k++) {
        const tx = Math.round(sx + sw * k / 10) + 0.5;
        ctx.moveTo(tx, sy + 5);
        ctx.lineTo(tx, sy + (k % 5 === 0 ? 11 : 8));
    }
    ctx.stroke();
    const nx = sx + sw * frac;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(nx, sy - 1);
    ctx.lineTo(nx - 4, sy - 6);
    ctx.lineTo(nx + 4, sy - 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + (phone ? 11 : 12) + 'px ' + MONO;
    ctx.textAlign = 'left';
    if (phone) {
        ctx.fillText(c.note, sx, y + h - 8, sw);
    } else {
        ctx.fillText(c.note, sx, y + h - 10, sw * 0.78);
        ctx.textAlign = 'right';
        ctx.fillText(c.max, sx + sw, y + h - 10);
    }
}

function drawFigures(m) {
    const data = figureData(m);
    const y = 420;
    const gap = 14;
    const w = (1768 - gap * 3) / 4;
    data.forEach((c, i) => drawFigureInstrument(c, 96 + i * (w + gap), y, w, 124, false));
}

/* ================= MODULE 05 · FACTORY-FLOOR & 6-AXIS CAD RENDERER ================= */

/* Offscreen static backdrop caches for 6-axis Elevation R-Z and Plan X-Y views
   (baked once to keep mobile 4x-CPU-throttled canvas draw under ~3 ms). */
let rzBgCanvas = null, xyBgCanvas = null, rollerPattern = null;
function ensureCellBayBg() {
    if (rzBgCanvas && xyBgCanvas) return;
    const ew = 462, eh = 292;
    rzBgCanvas = document.createElement('canvas');
    rzBgCanvas.width = ew; rzBgCanvas.height = eh;
    const r = rzBgCanvas.getContext('2d');
    const ox = 74, oy = 238, sc = 0.168;
    r.fillStyle = PAL.floor; r.fillRect(0, 0, ew, eh);
    r.fillStyle = PAL.floorDeep; r.fillRect(1, oy, ew - 2, eh - oy - 1);
    r.strokeStyle = PAL.floorLine; r.lineWidth = 1;
    r.beginPath();
    for (let gx = 44; gx < ew; gx += 44) { r.moveTo(gx, 1); r.lineTo(gx, oy); }
    for (let gy = oy - 44; gy > 4; gy -= 44) { r.moveTo(1, gy); r.lineTo(ew - 1, gy); }
    r.stroke();
    r.save();
    r.beginPath(); r.rect(1, oy - 18, ew - 2, 18); r.clip();
    r.strokeStyle = 'rgba(67,76,86,0.28)'; r.lineWidth = 1;
    r.beginPath();
    for (let d = -18; d < ew + 18; d += 7) { r.moveTo(d, oy); r.lineTo(d + 18, oy - 18); }
    r.stroke();
    r.restore();
    r.strokeStyle = PAL.steelMid; r.lineWidth = 1.4;
    r.beginPath(); r.moveTo(8, oy + 0.5); r.lineTo(ew - 8, oy + 0.5); r.stroke();
    const pw = 354, ph = 316;
    xyBgCanvas = document.createElement('canvas');
    xyBgCanvas.width = pw; xyBgCanvas.height = ph;
    const x = xyBgCanvas.getContext('2d');
    const pcx = 62, pcy = 110, psc = 0.165, planBottom = 264;
    x.fillStyle = PAL.floor; x.fillRect(0, 0, pw, ph);
    x.save();
    x.beginPath(); x.rect(1, 1, pw - 2, planBottom - 1); x.clip();
    x.strokeStyle = 'rgba(67,76,86,0.16)'; x.lineWidth = 1;
    x.beginPath();
    for (let d = -ph; d < pw + ph; d += 9) { x.moveTo(d, ph); x.lineTo(d + ph, 0); }
    x.stroke();
    x.restore();
    x.strokeStyle = 'rgba(67,76,86,0.26)'; x.lineWidth = 1;
    x.beginPath(); x.arc(pcx, pcy, 44, -Math.PI * 0.65, Math.PI * 0.65); x.stroke();
}

function drawJointRings(points, fault) {
    ctx.strokeStyle = fault ? PAL.fault : PAL.ink;
    ctx.lineWidth = 1.15;
    points.forEach((p, i) => {
        const r = i === 0 ? 7.5 : 5.2;
        ctx.beginPath();
        ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
        ctx.stroke();
    });
}

function cellAnnotation(text, x, y, align='center', color=PAL.ink, maxWidth=0) {
    ctx.save();
    ctx.font='600 10px '+MONO;
    ctx.textAlign=align;
    ctx.textBaseline='middle';
    ctx.letterSpacing='0px';
    let w=ctx.measureText(text).width;
    if(maxWidth>0)w=Math.min(w,maxWidth);
    const h=phoneFontScale>0?PHONE_TYPE/phoneFontScale+2:12;
    const left=align==='left'?x:(align==='right'?x-w:x-w/2);
    ctx.fillStyle='rgba(243,240,232,0.94)';
    ctx.fillRect(left-2,y-h/2,w+4,h);
    ctx.fillStyle=color;
    if(maxWidth>0)ctx.fillText(text,x,y,maxWidth);else ctx.fillText(text,x,y);
    ctx.restore();
}

/* Engineering dimension with extension lines, arrowheads, and a readable label. */
function cellDimension(x1,y1,x2,y2,label,opts={}) {
    ctx.save();
    ctx.setLineDash([]);
    const color=opts.color||PAL.slate;
    const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1;
    const ux=dx/len,uy=dy/len,nx=-uy,ny=ux;
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=.9;
    ctx.beginPath();
    ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
    ctx.moveTo(x1-nx*4,y1-ny*4);ctx.lineTo(x1+nx*4,y1+ny*4);
    ctx.moveTo(x2-nx*4,y2-ny*4);ctx.lineTo(x2+nx*4,y2+ny*4);
    if(opts.from){
        const [a,b,c,d]=opts.from;
        ctx.moveTo(a,b);ctx.lineTo(x1,y1);
        ctx.moveTo(c,d);ctx.lineTo(x2,y2);
    }
    ctx.stroke();
    const arrow=Math.min(5,len/4);
    ctx.beginPath();
    ctx.moveTo(x1,y1);
    ctx.lineTo(x1+ux*arrow+nx*2,y1+uy*arrow+ny*2);
    ctx.lineTo(x1+ux*arrow-nx*2,y1+uy*arrow-ny*2);
    ctx.closePath();
    ctx.moveTo(x2,y2);
    ctx.lineTo(x2-ux*arrow+nx*2,y2-uy*arrow+ny*2);
    ctx.lineTo(x2-ux*arrow-nx*2,y2-uy*arrow-ny*2);
    ctx.closePath();ctx.fill();

    const mx=(x1+x2)/2,my=(y1+y2)/2;
    if(!label){
        ctx.restore();
        return;
    }
    if(Math.abs(dy)>Math.abs(dx)){
        ctx.translate(mx+(opts.side|| -1)*(phoneFontScale>0?10/phoneFontScale:8),my);
        ctx.rotate(-Math.PI/2);
        cellAnnotation(label,0,0,'center',PAL.ink,opts.maxWidth||0);
    }else{
        cellAnnotation(label,mx+(opts.lx||0),my+(opts.ly||0),'center',PAL.ink,opts.maxWidth||0);
    }
    ctx.restore();
}

function cellPartDimensions(prog) {
    const width=prog==='PACK'?46:(prog==='PAINT'?48:48);
    const heights={DOCK:10,KITT:23,ASRS:23,PRESS:15,CNC:20,LASER:21,WELD:23,ROBOT:15,
        GANTRY:15,ASSY:24,PAINT:38,VISION:19,METRO:19,TEST:21,PACK:30};
    const depths={DOCK:34,KITT:28,ASRS:28,PRESS:33,CNC:40,LASER:21,WELD:30,ROBOT:33,
        GANTRY:33,ASSY:20,PAINT:32,VISION:30,METRO:30,TEST:21,PACK:30};
    return {width,height:heights[prog]||20,depth:depths[prog]||24};
}

/* Reach limits from the installed model. The inner limit is the folded-arm
   distance: shoulder offset, difference between the main links, and wrist. */
function cellReachLimits(fam) {
    const d=fam.dhMm;
    const forearm=Math.hypot(d.A3||0,d.D4);
    return {
        inner:Math.round(d.A1+Math.abs(d.A2-forearm)+d.D6),
        outer:fam.reachMm
    };
}

/* Each cell depicts its robot at the normalized reference arm size.
   Scale that model's actual reach to the same depicted arm. */
function cellReachScale(plan, fam) {
    const reference=ROBOT_DH.A1+ROBOT_DH.A2+ROBOT_DH.D4;
    return (plan?.165:.168)*reference/fam.reachMm;
}

function drawCellReachFill(plan,x,y,fam) {
    const lim=cellReachLimits(fam),k=cellReachScale(plan,fam);
    const cx=x+(plan?62:74);
    const cy=y+(plan?110:238-ROBOT_DH.D1*.168);
    const a0=plan?-Math.PI*.48:-Math.PI*.52;
    const a1=plan?Math.PI*.48:.18;
    ctx.save();
    ctx.beginPath();
    if(plan)ctx.rect(x+1,y+1,352,phoneFontScale>0?217:263);
    else ctx.rect(x+1,y+1,460,237);
    ctx.clip();
    ctx.fillStyle='rgba(203,167,82,0.07)';
    ctx.beginPath();
    ctx.arc(cx,cy,lim.outer*k,a0,a1);
    ctx.arc(cx,cy,lim.inner*k,a1,a0,true);
    ctx.closePath();ctx.fill();
    ctx.restore();
}

function drawCellAnnotations(view, x, y, w, h, tel, state, fixtureX, fixtureY, fixtureScale) {
    const plan=view==='plan';
    const ox=x+(plan?62:74), oy=y+(plan?110:238);
    const sc=plan?.165:.168;
    const cx=ox, cy=plan?oy:oy-ROBOT_DH.D1*sc;
    const reach=cellReachLimits(tel.fam||fanucFamilyFor(tel.prog));
    const outerMm=reach.outer,innerMm=reach.inner;
    const reachScale=cellReachScale(plan,tel.fam||fanucFamilyFor(tel.prog));
    const outer=outerMm*reachScale,inner=innerMm*reachScale;
    const phone=phoneFontScale>0;
    const gap=phone?PHONE_TYPE/phoneFontScale+5:15;
    const idle=state.mode==='starve';
    const outerColor=idle?PAL.idleLine:PAL.slate;
    const innerColor=idle?PAL.idleLine:PAL.fanucSh;

    ctx.save();
    ctx.beginPath();ctx.rect(x+1,y+1,w-2,h-2);ctx.clip();

    /* Reach envelope: dashed outer limit and dash-dot inner limit */
    const a0=plan?-Math.PI*.48:-Math.PI*.52;
    const a1=plan?Math.PI*.48:.18;
    ctx.lineWidth=1.15;
    ctx.strokeStyle=outerColor;ctx.setLineDash([7,4]);
    ctx.beginPath();ctx.arc(cx,cy,outer,a0,a1);ctx.stroke();
    ctx.strokeStyle=innerColor;ctx.setLineDash([5,3,1.5,3]);
    ctx.beginPath();ctx.arc(cx,cy,inner,plan?-Math.PI*.48:-Math.PI*.95,plan?Math.PI*.48:.35);ctx.stroke();
    ctx.setLineDash([]);

    const leader=(ax,ay,bx,by,color)=>{
        ctx.strokeStyle=color;ctx.lineWidth=.9;
        ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(ax,ay,1.8,0,Math.PI*2);ctx.fill();
    };

    const dims=cellPartDimensions(tel.prog);
    const partSize=plan?(tel.prog==='PACK'?36:43)*fixtureScale:40*fixtureScale;
    const partWidth=partSize*dims.width/40;
    const partMm=Math.round(partWidth/sc);
    const partDepthMm=Math.round(partSize*(plan?dims.depth:dims.height)/40/sc);
    let partX=fixtureX,partY=fixtureY;
    if(tel.prog==='PACK'){
        partX-= (plan?23:17)*fixtureScale;
        if(plan)partY-=21*fixtureScale;
    }
    if(state.held){
        const t=tel.fk.tcp;
        if(plan){
            partX=ox+t[0]*sc;partY=oy-t[1]*sc;
        }else{
            partX=ox+Math.hypot(t[0],t[1])*sc;
            partY=oy-t[2]*sc+34*cellPartHalfHeight(tel.prog)*.55;
        }
    }
    const heldSize=!plan&&state.held?34:(plan&&state.held?30:partSize);
    const shownWidth=heldSize*dims.width/40;

    const textWidth=text=>{
        ctx.save();ctx.font='600 10px '+MONO;
        const width=ctx.measureText(text).width;ctx.restore();return width;
    };
    const partLabel='PART '+partMm+' × '+partDepthMm+' mm';
    const pLeft=Math.max(x+5,partX-shownWidth/2);
    const pRight=Math.min(x+w-5,partX+shownWidth/2);
    const partHalf=heldSize*(plan?dims.depth:dims.height)/80;
    const labelW=textWidth(partLabel);

    /* Keep the part dimension attached to the workpiece. */
    const drawPartDimension=()=>{
        let below=true;
        const extra=!plan&&tel.prog==='DOCK'&&state.held?(phone?22:16):0;
        let py=partY+partHalf+8+extra;
        const limit=plan?y+h-28:oy-8;
        if(py+gap+4>limit){
            below=false;
            py=partY-partHalf-8;
        }
        if(plan && !state.held){
            /* Below the seated part, within the lower portion of the fixture */
            py=partY+partHalf+7;
        }
        const edge=below?partY+partHalf:partY-partHalf;
        cellDimension(pLeft,py,pRight,py,'',{
            from:[pLeft,edge,pRight,edge]
        });
        const ly=below?py+gap*.62+1:py-gap*.62-1;
        let lx=partX;
        const dimensionX=plan
            ? Math.min(x+w-24,fixtureX+70*fixtureScale)
            : Math.max(fixtureX+57*fixtureScale+14,x+322);
        const rightLimit=Math.min(x+w-6,dimensionX-5);
        lx=Math.max(x+6+labelW/2,Math.min(rightLimit-labelW/2,lx));
        cellAnnotation(partLabel,lx,ly,'center',PAL.ink);
    };

    if(!plan){
        const outerLabel='OUTER '+outerMm+' mm';
        const outerY=y+40;
        const outerDy=outerY-cy;
        const outerLeft=x+w-8-textWidth(outerLabel);
        if(Math.abs(outerDy)<outer*.85){
            const outerX=cx+Math.sqrt(Math.max(0,outer*outer-outerDy*outerDy));
            leader(outerX,outerY,outerLeft-3,outerY,outerColor);
        }else{
            const a=-Math.PI*.30;
            leader(cx+Math.cos(a)*outer,cy+Math.sin(a)*outer,outerLeft-3,outerY,outerColor);
        }
        cellAnnotation(outerLabel,x+w-8,outerY,'right',PAL.ink);

        const ia=-Math.PI*.78;
        const ix=cx+Math.cos(ia)*inner,iy=cy+Math.sin(ia)*inner;
        const innerLabelY=y+16;
        leader(ix,iy,x+20,innerLabelY+7,innerColor);
        cellAnnotation('INNER '+innerMm+' mm',x+8,innerLabelY,'left',PAL.ink);

        /* Fixture overall height, with the label outside the fixture */
        const topMm=CELL_FIXTURE_TOP[tel.prog]||65;
        const fixtureTop=oy-topMm*fixtureScale;
        const fixtureRight=fixtureX+57*fixtureScale;
        const hx=Math.max(fixtureRight+14,x+322);
        const heightMm=Math.round(topMm*fixtureScale/sc);
        const hLabel='FIX H '+heightMm+' mm';
        if(oy-fixtureTop < textWidth(hLabel)+8){
            cellDimension(hx,fixtureTop,hx,oy,'',{
                from:[fixtureRight,fixtureTop,fixtureRight,oy]
            });
            const mid=(fixtureTop+oy)/2;
            cellAnnotation(hLabel,hx+8,mid,'left',PAL.ink,x+w-hx-14);
        }else{
            cellDimension(hx,fixtureTop,hx,oy,hLabel,{
                from:[fixtureRight,fixtureTop,fixtureRight,oy],side:1
            });
        }

        drawPartDimension();

        /* Horizontal reach dimension beneath the floor */
        cellDimension(ox,oy+17,ox+outer,oy+17,'REACH '+outerMm+' mm',{
            from:[ox,oy+7,ox+outer,oy+7]
        });
    }else{
        const outerLabel='OUTER '+outerMm+' mm';
        const outerLabelY=y+14;
        const targetY=y+27;
        const dy=targetY-cy;
        const labelLeft=x+w-8-textWidth(outerLabel);
        if(Math.abs(dy)<outer*.85){
            const bx=cx+Math.sqrt(Math.max(0,outer*outer-dy*dy));
            leader(bx,targetY,bx,outerLabelY,outerColor);
            ctx.strokeStyle=outerColor;ctx.lineWidth=.9;
            ctx.beginPath();ctx.moveTo(bx,outerLabelY);
            ctx.lineTo(labelLeft,outerLabelY);ctx.stroke();
        }else{
            const a=-Math.PI*.30;
            leader(cx+Math.cos(a)*outer,cy+Math.sin(a)*outer,labelLeft-3,outerLabelY,outerColor);
        }
        cellAnnotation(outerLabel,x+w-8,outerLabelY,'right',PAL.ink);

        const ia=Math.PI*.72;
        const ix=cx+Math.cos(ia)*inner,iy=cy+Math.sin(ia)*inner;
        leader(ix,iy,x+24,y+158,innerColor);
        cellAnnotation('INNER '+innerMm+' mm',x+8,y+166,'left',PAL.ink);

        /* Reach dimension across the bottom of the plan */
        cellDimension(ox,y+h-12,ox+outer,y+h-12,'REACH '+outerMm+' mm');

        /* Fixture depth in plan; its height is dimensioned in elevation */
        const fx=Math.min(x+w-24,fixtureX+70*fixtureScale);
        const depth=(tel.prog==='ASRS'||tel.prog==='ROBOT'||tel.prog==='GANTRY')?88:
            (tel.prog==='PAINT'?79:tel.prog==='WELD'?76:55);
        cellDimension(fx,fixtureY-depth*fixtureScale,fx,fixtureY+depth*fixtureScale,
            'FIX D '+Math.round(depth*2*fixtureScale/sc)+' mm',{
                from:[fixtureX+54*fixtureScale,fixtureY-depth*fixtureScale,
                      fixtureX+54*fixtureScale,fixtureY+depth*fixtureScale],
                side:1
            });

        drawPartDimension();
    }
    ctx.restore();
}

function cellProcessState(tel, state, st) {
    const mode=state.mode;
    let status;
    if(mode==='down')status=(st&&st.faultCode?st.faultCode+' ':'')+'FAULT';
    else if(mode==='andon')status='ANDON';
    else if(mode==='starve')status='IDLE';
    else if(mode==='block')status='BLOCKED';
    else if(mode==='setup')status='SETUP';
    else if(tel.dcsHold)status='DCS HOLD';
    else status=state.working?'ACTIVE':(tel.phase||'RUN');
    return cellDrawSpec(tel.prog).process+' · '+status;
}

function drawCellTitleBlock(x,y,w,h,st,tel,viewName,wide) {
    const fam=tel.fam||fanucFamilyFor(tel.prog);
    const stn=st&&st.rel?st.rel.stnId:'ST';
    const m=st&&lineState?lineState.machines.get(st.rm.n):null;
    const state=cellPartState(m,tel);
    const spec=cellDrawSpec(tel.prog);
    const part=spec.part+' · SKU '+state.sku+' · '+(state.held?'HELD':state.seated?'SEATED':'EMPTY');
    const process=cellProcessState(tel,state,st);
    const alert=state.mode==='down'||state.mode==='andon';

    ctx.save();
    ctx.setLineDash([]);
    ctx.letterSpacing='0px';
    ctx.fillStyle=PAL.paper;ctx.fillRect(x,y,w,h);
    ctx.textBaseline='middle';ctx.textAlign='left';

    const rows=wide?[
        [['STATION',stn+' '+tel.prog],['MODEL',fam.key]],
        [['FIXTURE',spec.fixture]],
        [['PART',part]],
        [['PROCESS',process]],
        [['VIEW',viewName]]
    ]:[
        [['STATION',stn+' '+tel.prog],['MODEL',fam.key]],
        [['FIXTURE',spec.fixture],['VIEW',viewName]],
        [['PART',part]],
        [['PROCESS',process]]
    ];

    const rh=h/rows.length;
    const fs=wide?PHONE_TYPE:10;
    rows.forEach((row,i)=>{
        const ry=y+i*rh;
        const natural=row.map(([key,value])=>{
            ctx.font='400 '+fs+'px '+MONO;
            const kw=wide?65:Math.ceil(ctx.measureText(key).width)+5;
            ctx.font='700 '+fs+'px '+MONO;
            return kw+ctx.measureText(value).width+10;
        });
        const total=natural.reduce((a,b)=>a+b,0);
        let cx=x;
        row.forEach(([key,value],j)=>{
            const cw=w*natural[j]/total;
            let tx=cx+5;
            ctx.font='400 '+fs+'px '+MONO;
            ctx.fillStyle=PAL.mute;
            const labelWidth=wide?65:Math.ceil(ctx.measureText(key).width)+5;
            ctx.fillText(key,tx,ry+rh/2);
            tx+=labelWidth;
            ctx.font='700 '+fs+'px '+MONO;
            ctx.fillStyle=key==='PROCESS'&&alert?PAL.fault:PAL.ink;
            ctx.fillText(value,tx,ry+rh/2,Math.max(10,cx+cw-tx-4));
            if(j>0){
                ctx.strokeStyle=PAL.steelMid;ctx.lineWidth=.8;
                ctx.beginPath();ctx.moveTo(cx+.5,ry);ctx.lineTo(cx+.5,ry+rh);ctx.stroke();
            }
            cx+=cw;
        });
        if(i>0){
            ctx.strokeStyle=PAL.steelMid;ctx.lineWidth=.8;
            ctx.beginPath();ctx.moveTo(x,ry+.5);ctx.lineTo(x+w,ry+.5);ctx.stroke();
        }
    });
    ctx.strokeStyle=alert?PAL.fault:PAL.ink;ctx.lineWidth=1.2;
    ctx.strokeRect(x+.5,y+.5,w-1,h-1);
    ctx.restore();
}

function drawJointFaces(g, tel, x0, y0, w, h, cols) {
    cols = cols || 6;
    const phone = cols === 3;
    const rows = Math.ceil(6 / cols);
    const cw = w / cols;
    const rh = h / rows;
    const angle = v => (v < 0 ? '−' : (v > 0 ? '+' : '')) + Math.round(Math.abs(v)) + '°';
    for (let j = 0; j < 6; j++) {
        const spec = (tel.jSpec && tel.jSpec[j]) || JOINT_SPEC[j];
        const x = x0 + (j % cols) * cw;
        const yFace = y0 + Math.floor(j / cols) * rh;
        const deg = tel.q[j] * 180 / Math.PI;
        const trq = tel.torques[j];
        const margin = tel.softMargins ? tel.softMargins[j] : 90;
        const nearLim = margin <= 18;
        const hot = tel.down || nearLim || (trq / Math.max(1, spec.tMax)) > 0.85;
        const cx = x + cw / 2;
        const limMin = spec.limMin;
        const limMax = spec.limMax;
        const span = Math.max(1, limMax - limMin);
        const toMin = deg - limMin;
        const toMax = limMax - deg;
        const nearest = toMin < toMax ? limMin : limMax;
        const remaining = Math.max(0, Math.round(Math.min(toMin, toMax)));

        const lineH = phone ? 16 : 15;
        const textTop = yFace + rh - 4 * lineH - 5;
        const dialH = textTop - yFace;
        const rad = Math.max(12, Math.min(28, cw * 0.28, (dialH - 10) / 1.75));
        const cy = yFace + 6 + rad;
        const start = Math.PI * 0.78;
        const sweep = Math.PI * 1.44;
        const toAng = v => start + Math.max(0, Math.min(1, (v - limMin) / span)) * sweep;

        g.strokeStyle = PAL.floorLine;
        g.lineWidth = 1;
        g.strokeRect(x + 3.5, yFace + 0.5, cw - 7, rh - 4);
        g.beginPath();
        g.strokeStyle = hot ? PAL.fault : PAL.slate;
        g.lineWidth = 2.2;
        g.arc(cx, cy, rad, start, start + sweep);
        g.stroke();

        /* End stops of the joint range; the nearer limit is emphasized */
        [start, start + sweep].forEach(a => {
            const active = a === (toMin < toMax ? start : start + sweep);
            g.strokeStyle = active ? (nearLim ? PAL.fault : PAL.ink) : PAL.slate;
            g.lineWidth = active ? 2.4 : 1.2;
            g.beginPath();
            g.moveTo(cx + Math.cos(a) * (rad - 3), cy + Math.sin(a) * (rad - 3));
            g.lineTo(cx + Math.cos(a) * (rad + 3), cy + Math.sin(a) * (rad + 3));
            g.stroke();
        });

        const needle = toAng(deg);
        g.strokeStyle = hot ? PAL.fault : PAL.ink;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(needle) * (rad - 3), cy + Math.sin(needle) * (rad - 3));
        g.stroke();
        g.fillStyle = PAL.ink;
        g.beginPath();
        g.arc(cx, cy, 2.1, 0, Math.PI * 2);
        g.fill();

        if (nearLim) {
            const mark = toMin < toMax ? start : start + sweep;
            const mx = cx + Math.cos(mark) * (rad + 7);
            const my = cy + Math.sin(mark) * (rad + 7);
            g.fillStyle = PAL.fault;
            g.beginPath();
            g.moveTo(mx, my - 4);
            g.lineTo(mx + 3.4, my + 3);
            g.lineTo(mx - 3.4, my + 3);
            g.closePath();
            g.fill();
        }

        const sign = deg >= 0 ? '+' : '−';
        const degStr = sign + String(Math.round(Math.abs(deg))).padStart(3, '0') + '°';
        const fs = phone ? PHONE_TYPE : 11;
        const maxW = cw - 12;
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        const base = yFace + rh - 10;
        const lines = [
            [spec.id + '  ' + degStr, '700 ', hot ? PAL.fault : PAL.ink],
            [Math.round(trq) + ' Nm', '400 ', PAL.mute],
            ['LIM ' + angle(nearest), '400 ', nearLim ? PAL.fault : PAL.ink],
            [remaining + '° LEFT', '700 ', nearLim ? PAL.fault : PAL.ink],
        ];
        lines.forEach(([text, weight, color], k) => {
            g.fillStyle = color;
            g.font = weight + fs + 'px ' + MONO;
            g.fillText(text, cx, base - (3 - k) * lineH, maxW);
        });
    }
}

function drawRobotBay(st, mtr) {
    const phoneCell = phoneFontScale > 0;
    const topY = 556;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(96, topY);
    ctx.lineTo(1864, topY);
    ctx.moveTo(954, topY);
    ctx.lineTo(954, 1028);
    ctx.stroke();

    if (!st) return;
    const m = lineState.machines.get(st.rm.n);
    const tel = robotCellTelemetry(st, m);
    const theme = armTheme(tel.mode);

    ctx.fillStyle = PAL.ink;
    ctx.font = '600 16px ' + SANS;
    ctx.textAlign = 'left';
    ctx.letterSpacing = '3px';
    ctx.fillText(tel.fam.axes + '-AXIS CELL', 96, phoneCell ? 584 : 576);
    ctx.letterSpacing = '0px';
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 13.5px ' + MONO;
    const pInfo = tel.payload ? (' · SKU ' + tel.sku + ' ' + tel.payload.totalKg + '/' + tel.payload.maxKg + 'kg' + (tel.holding ? ' LOADED' : ' EOAT') + ' · Δt +' + tel.payload.inertiaDeltaS.toFixed(2) + 's') : '';
    const cellSub = st.rel
        ? (st.rel.stnId + ' ' + tel.prog + ' · ' + tel.fam.key + pInfo)
        : (tel.prog + '  ·  ' + tel.eoat + pInfo);
    ctx.fillText(cellSub, 236, phoneCell ? 584 : 576);

    ctx.textAlign = 'right';
    ctx.fillStyle = tel.down ? PAL.fault : (tel.degraded ? PAL.derate : (tel.working ? PAL.run : PAL.mute));
    ctx.font = '700 14.5px ' + MONO;
    const rightTag = tel.down
        ? ((st.faultCode || 'FAULT') + ' · STOP')
        : (tel.degraded
            ? (tel.phase + ' · ' + (st.rel && st.rel.cbmTrigger ? st.rel.cbmTrigger.short : 'DERATE'))
            : tel.phase);
    ctx.fillText(rightTag, 930, phoneCell ? 584 : 576);

    /* ---- Side Elevation (R-Z plane) ---- */
    ensureCellBayBg();
    const ex = 96, ey = phoneCell ? 600 : 586, ew = 462, eh = phoneCell ? 268 : 316;
    const elevDrawH = phoneCell ? 268 : 264;
    ctx.drawImage(rzBgCanvas, ex, ey);
    ctx.strokeStyle = tel.down ? PAL.fault : PAL.ink;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(ex + 0.5, ey + 0.5, ew, eh);

    ctx.save();
    ctx.beginPath();
    ctx.rect(ex + 1, ey + 1, ew - 2, elevDrawH - 1);
    ctx.clip();

    const ox = ex + 74, oy = ey + 238;
    const sc = 0.168;
    const projRZ = p => [ox + Math.hypot(p[0], p[1]) * sc, oy - p[2] * sc];

    const cellState = cellPartState(m, tel);
    const cellSpec = cellDrawSpec(tel.prog);
    const fixtureScale = 1.04;
    const fixtureX = ox + 1040 * sc;
    const seatX = fixtureX + (tel.prog === 'PACK' ? -17 * fixtureScale : 0);
    const seatY = oy - (cellSpec.seat + (tel.prog === 'DOCK' ? 9 : 0)) * fixtureScale
        - 40 * fixtureScale * cellPartHalfHeight(tel.prog);
    drawCellReachFill(false, ex, ey, tel.fam);
    drawCellFloor(fixtureX, oy, fixtureScale, tel.prog, cellState, 'elev', ex + 1, ex + ew - 1);
    drawCellRobotFootprint(ox, oy, 39 * (CELL_ROBOT_DRAW[tel.fam.key] || CELL_ROBOT_DRAW['M-710iC/50']).base, cellState, false);
    drawCellElevationFixture(fixtureX, oy, fixtureScale, tel.prog, cellState, 1.8);

    /* Fault safety-curtain hatch overlay inside cell elevation */
    if (tel.down) {
        ctx.fillStyle = PAL.faultSoft;
        ctx.fillRect(ex + 1, ey + 1, ew - 2, oy - ey - 1);
    }

    /* Velocity-coded process path trail projected to R-Z (solid ochre active feed vs dashed rapid) */
    ctx.strokeStyle = tel.working && !tel.down ? PAL.fanucSh : 'rgba(67,76,86,0.44)';
    ctx.lineWidth = tel.working && !tel.down ? 2.1 : 1.4;
    if (!tel.working) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    tel.trail.forEach((pt, idx) => {
        const [px, py] = projRZ(pt);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    /* Start & end fixture path waypoints */
    if (tel.trail.length > 1) {
        const pS = projRZ(tel.trail[0]);
        const pE = projRZ(tel.trail[tel.trail.length - 1]);
        ctx.fillStyle = PAL.run;
        ctx.beginPath(); ctx.arc(pS[0], pS[1], 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PAL.slate;
        ctx.beginPath(); ctx.arc(pE[0], pE[1], 2.8, 0, Math.PI * 2); ctx.fill();
    }

    /* Hero Full-Anatomy Fanuc 6-Axis Articulated CAD Elevation with J1..J6 callouts */
    drawFanucArm({
        fk: tel.fk,
        q: tel.q,
        proj: projRZ,
        prog: tel.prog,
        mode: tel.mode,
        working: tel.working,
        holding: cellState.held,
        sway: tel.sway,
        toolPulse: tel.toolPulse,
        sku: cellState.sku,
        cellState,
        detail: 'cell',
        topLimit: ey,
    });
    drawCellProcess(tel.prog, cellState, projRZ(tel.fk.tcp), [seatX, seatY], fixtureScale, false);

    const tc = projRZ(tel.fk.tcp);
    drawJointRings([
        projRZ(tel.fk.p0), projRZ(tel.fk.p2), projRZ(tel.fk.p3),
        projRZ(tel.fk.pw), tc,
    ], tel.down);
    if (cellState.held) {
        drawCellPart(tc[0], tc[1] + 34 * cellPartHalfHeight(tel.prog) * .55,
            34, tel.prog, cellState, 'elev', 1.8);
    }
    if (tel.working && !tel.down) {
        ctx.strokeStyle = PAL.arcCore;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(Math.round(tc[0] - 10) + 0.5, Math.round(tc[1] - 10) + 0.5, 20, 20);
    }
    /* Live TCP velocity vector arrow (R-Z projection) */
    if (tel.tcpSpeedMmS > 40 && !tel.down) {
        const rNow = Math.max(1, Math.hypot(tel.fk.tcp[0], tel.fk.tcp[1]));
        const vr = (tel.fk.tcp[0] * tel.tcpVelVec[0] + tel.fk.tcp[1] * tel.tcpVelVec[1]) / rNow;
        const vz = tel.tcpVelVec[2];
        const vMag = Math.max(1, Math.hypot(vr, vz));
        const len = Math.min(28, 8 + (tel.tcpSpeedMmS / 900) * 20);
        const vx = (vr / vMag) * len, vy = (-vz / vMag) * len;
        ctx.strokeStyle = tel.working ? PAL.run : PAL.slate;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tc[0], tc[1]);
        ctx.lineTo(tc[0] + vx, tc[1] + vy);
        ctx.stroke();
    }

    drawCellAnnotations('elev', ex, ey, ew, elevDrawH, tel, cellState, fixtureX, seatY, fixtureScale);
    ctx.restore();

    if (!phoneCell) {
        const tcp = tel.fk.tcp;
        drawCellTitleBlock(ex + 1, ey + elevDrawH, ew - 1, eh - elevDrawH, st, tel,
            'ELEV R-Z · TCP ' + tcp.map(v => Math.round(v)).join(','));
    }

    /* ---- Top Plan View (X-Y plane) ---- */
    const px0 = 576, py0 = phoneCell ? 600 : 586, pw = 354, ph = phoneCell ? 268 : 316;
    const planDrawH = phoneCell ? 218 : 264;
    ctx.drawImage(xyBgCanvas, px0, py0);
    ctx.strokeStyle = tel.down ? PAL.fault : PAL.ink;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(px0 + 0.5, py0 + 0.5, pw, ph);

    ctx.save();
    ctx.beginPath();
    ctx.rect(px0 + 1, py0 + 1, pw - 2, planDrawH - 1);
    ctx.clip();

    const pcx = px0 + 62, pcy = py0 + 110;
    const psc = 0.165;
    const projXY = p => [pcx + p[0] * psc, pcy - p[1] * psc];

    /* Safety light curtain perimeter */
    if (tel.down) {
        ctx.fillStyle = PAL.faultSoft;
        ctx.fillRect(px0 + 12, py0 + 8, pw - 24, planDrawH - 14);
    }
    ctx.strokeStyle = tel.down ? PAL.fault : 'rgba(67,76,86,0.28)';
    ctx.lineWidth = tel.down ? 2 : 1.1;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(px0 + 12.5, py0 + 8.5, pw - 25, planDrawH - 14);

    /* Fanuc DCS Space Check Cartesian interference plane (shared neighbor corridor) */
    const convX = pcx + 1040 * psc;
    const dcsX = convX - 44;
    ctx.strokeStyle = tel.dcsHold ? PAL.derate : 'rgba(82,88,96,0.42)';
    ctx.lineWidth = tel.dcsHold ? 2 : 1.1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(dcsX, py0 + 18);
    ctx.lineTo(dcsX, py0 + planDrawH - 6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = tel.dcsHold ? PAL.derate : PAL.mute;
    ctx.font = (tel.dcsHold ? '700 ' : '500 ') + '9.5px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillText(tel.dcsHold ? 'DCS INTERLOCK' : 'DCS CPC', dcsX - 4, py0 + 27);

    const planScale = 1.02;
    drawCellReachFill(true, px0, py0, tel.fam);
    drawCellFloor(convX, pcy, planScale, tel.prog, cellState, 'plan');
    const footprintStyle = CELL_ROBOT_DRAW[tel.fam.key] || CELL_ROBOT_DRAW['M-710iC/50'];
    drawCellRobotFootprint(pcx, pcy, 18 * footprintStyle.base + 7, cellState, true);
    drawCellPlanFixture(convX, pcy, planScale, tel.prog, cellState, 1.5);

    /* Velocity-coded process path projected to X-Y */
    ctx.strokeStyle = tel.working && !tel.down ? PAL.fanucSh : 'rgba(67,76,86,0.44)';
    ctx.lineWidth = tel.working && !tel.down ? 2.1 : 1.4;
    if (!tel.working) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    tel.trail.forEach((pt, idx) => {
        const [x, y] = projXY(pt);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    /* Top-down Fanuc arm links (ochre/slate) + J1 turret yaw index + J6 flange spin cross */
    const robotStyle = CELL_ROBOT_DRAW[tel.fam.key] || CELL_ROBOT_DRAW['M-710iC/50'];
    const planBulk = robotStyle.bulk;
    const planBase = 18 * robotStyle.base;
    const q0 = projXY(tel.fk.p0);
    const q2 = projXY(tel.fk.p2);
    const q3 = projXY(tel.fk.p3);
    const qw = projXY(tel.fk.pw);
    const qt = projXY(tel.fk.tcp);

    /* Top-down base cast shadow */
    ctx.fillStyle = PAL.castShadow;
    ctx.beginPath();
    ctx.arc(q0[0] + 4, q0[1] + 4, planBase + 3, 0, Math.PI * 2);
    ctx.fill();

    /* Bolted square floor baseplate in plan */
    ctx.fillStyle = theme.slate;
    ctx.fillRect(q0[0] - planBase, q0[1] - planBase, planBase * 2, planBase * 2);
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(q0[0] - planBase, q0[1] - planBase, planBase * 2, planBase * 2);
    ctx.fillStyle = PAL.steelHi;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 0.8;
    [[-13, -13], [13, -13], [-13, 13], [13, 13]].map(([a, b]) => [a * robotStyle.base, b * robotStyle.base]).forEach(([bx, by]) => {
        ctx.beginPath();
        ctx.arc(q0[0] + bx, q0[1] + by, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    });
    ctx.strokeStyle = theme.slate;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(q0[0] - 16, q0[1] + 8);
    ctx.quadraticCurveTo(q0[0] - 28, q0[1] + 22 + tel.sway * 6, q2[0] - 8, q2[1] + 10);
    ctx.stroke();
    ctx.strokeStyle = PAL.fanucSh;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    /* J1 circular turntable in plan */
    ctx.fillStyle = theme.mid;
    ctx.beginPath();
    ctx.arc(q0[0], q0[1], 14.5 * robotStyle.base, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    /* J1 waist orientation pointer on top-down turret */
    ctx.beginPath();
    ctx.moveTo(q0[0], q0[1]);
    ctx.lineTo(q0[0] + Math.cos(-tel.q[0]) * 14.5, q0[1] + Math.sin(-tel.q[0]) * 14.5);
    ctx.stroke();

    /* Top-down ochre Link 2 + Link 3 + slate wrist */
    ctx.lineCap = 'round';
    ctx.strokeStyle = theme.line;
    ctx.beginPath();
    ctx.moveTo(q0[0], q0[1]);
    ctx.lineTo(q2[0], q2[1]);
    ctx.lineTo(q3[0], q3[1]);
    strokeCellBody(6 * planBulk, 3);
    ctx.strokeStyle = theme.mid;
    strokeCellBody(6 * planBulk);

    ctx.strokeStyle = theme.line;
    ctx.beginPath();
    ctx.moveTo(q3[0], q3[1]);
    ctx.lineTo(qw[0], qw[1]);
    strokeCellBody(4 * planBulk, 2.5);
    ctx.strokeStyle = theme.hi;
    strokeCellBody(4 * planBulk);

    ctx.lineWidth = 2.6;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = theme.slate;
    ctx.beginPath();
    ctx.moveTo(qw[0], qw[1]);
    ctx.lineTo(qt[0], qt[1]);
    ctx.stroke();

    /* Plan details identifying the installed Fanuc model */
    ctx.save();
    const planRod = (a, b, width, color) => {
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        ctx.strokeStyle = theme.line; strokeCellBody(width, 2);
        ctx.strokeStyle = color; strokeCellBody(width);
    };
    const offset = (a, b, d) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
        return [[a[0] - dy / len * d, a[1] + dx / len * d],
                [b[0] - dy / len * d, b[1] + dx / len * d]];
    };
    if (tel.fam.key === 'M-410iC/185') {
        [-1, 1].forEach(side => {
            const a = offset(q2, q3, side * 9);
            const b = offset(q3, qw, side * 8);
            planRod(a[0], a[1], 3, theme.hi);
            planRod(b[0], b[1], 3, theme.hi);
            planRod(a[1], b[0], 3, theme.mid);
        });
    } else if (tel.fam.key === 'R-2000iC/210F') {
        const a = offset(q2, q3, 10);
        planRod(a[0], [a[0][0] + (a[1][0] - a[0][0]) * .55, a[0][1] + (a[1][1] - a[0][1]) * .55], 6, theme.slate);
        ctx.fillStyle = theme.slate;
        ctx.fillRect(q0[0] - planBase - 7, q0[1] - 10, 9, 20);
        ctx.strokeStyle = theme.line; ctx.lineWidth = 1.5;
        ctx.strokeRect(q0[0] - planBase - 7, q0[1] - 10, 9, 20);
    } else if (tel.fam.key === 'M-710iC/50') {
        const dx = qw[0] - q3[0], dy = qw[1] - q3[1], len = Math.hypot(dx, dy) || 1;
        [-1, 1].forEach(side => {
            const a = [q3[0] - dy / len * side * 4, q3[1] + dx / len * side * 4];
            planRod(a, [a[0] - dx / len * 17, a[1] - dy / len * 17], 4, theme.slate);
        });
    } else if (tel.fam.key === 'P-250iB/15') {
        [[q2, q3], [q3, qw]].forEach(([a, b]) => {
            for (let k = 1; k <= 4; k++) {
                const t = k * .07;
                const c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
                const d = [c[0] + b[0] - a[0], c[1] + b[1] - a[1]];
                const l = offset(c, d, -5)[0], r = offset(c, d, 5)[0];
                ctx.strokeStyle = theme.slate; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(r[0], r[1]); ctx.stroke();
            }
        });
        ctx.fillStyle = theme.mid;
        ctx.fillRect(q0[0] - 9, q0[1] + planBase + 2, 18, 12);
        ctx.strokeStyle = theme.line; ctx.lineWidth = 1.5;
        ctx.strokeRect(q0[0] - 9, q0[1] + planBase + 2, 18, 12);
    } else if (tel.fam.key === 'LR Mate 200iD') {
        ctx.strokeStyle = theme.slate; ctx.lineWidth = 1.5;
        ctx.strokeRect(q0[0] - planBase - 5, q0[1] - planBase - 5, planBase * 2 + 10, planBase * 2 + 10);
    }

    drawArmCastingAndCables([q0, q2, q3, qw, qt], tel.prog, theme, 0.9, true, tel.sway);

    /* Tool outline in plan */
    const toolAngle = Math.atan2(qt[1] - qw[1], qt[0] - qw[0]);
    ctx.translate(qt[0], qt[1]);
    ctx.rotate(toolAngle);
    ctx.strokeStyle = theme.line;
    ctx.fillStyle = theme.slate;
    ctx.lineWidth = 1.5;
    if (tel.prog === 'DOCK' || tel.prog === 'ASRS' || tel.prog === 'ROBOT') {
        ctx.fillRect(-4, -16, 5, 32);
        [-13, 0, 13].forEach(y => { ctx.beginPath(); ctx.arc(3, y, 3, 0, Math.PI * 2); ctx.fill(); });
    } else if (tel.prog === 'PACK') {
        ctx.beginPath(); ctx.moveTo(13, -9); ctx.lineTo(-5, -9); ctx.lineTo(-5, 9); ctx.lineTo(13, 9); ctx.stroke();
    } else if (CARRY_PROGS[tel.prog]) {
        const gap = cellState.held ? 9 : 13;
        ctx.beginPath(); ctx.moveTo(9, -gap); ctx.lineTo(-4, -gap); ctx.lineTo(-4, gap); ctx.lineTo(9, gap); ctx.stroke();
    } else if (tel.prog === 'TEST') {
        ctx.fillRect(-5, -7, 12, 3); ctx.fillRect(-5, 4, 12, 3);
    } else if (tel.prog === 'PAINT' || tel.prog === 'METRO' || tel.prog === 'VISION') {
        ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    } else {
        ctx.fillRect(-7, -3, 14, 6);
    }
    ctx.restore();

    if (cellState.held) {
        drawCellPart(qt[0], qt[1], 30, tel.prog, cellState, 'plan', 1.5);
    }
    drawCellProcess(tel.prog, cellState, qt,
        [convX + (tel.prog === 'PACK' ? -23 * planScale : 0),
         pcy + (tel.prog === 'PACK' ? -21 * planScale : 0)], planScale, true);

    /* J6 rotating flange cross on top-down TCP */
    const r6 = 7.5;
    const c6 = Math.cos(tel.q[5]) * r6, s6 = Math.sin(tel.q[5]) * r6;
    ctx.strokeStyle = tel.working && !tel.down ? PAL.arcCore : theme.line;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(qt[0] - c6, qt[1] - s6);
    ctx.lineTo(qt[0] + c6, qt[1] + s6);
    ctx.moveTo(qt[0] + s6, qt[1] - c6);
    ctx.lineTo(qt[0] - s6, qt[1] + c6);
    ctx.stroke();

    ctx.fillStyle = tel.working && !tel.down ? PAL.arcCore : (tel.down ? PAL.fault : PAL.ink);
    ctx.fillRect(Math.round(qt[0] - 3), Math.round(qt[1] - 3), 6, 6);
    drawJointRings([q0, q2, q3, qw, qt], tel.down);
    if (cellState.held) {
        drawCellPart(qt[0], qt[1], 30, tel.prog, cellState, 'plan', 1.5);
    }

    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(px0 + 1, py0 + 1, pw - 2, planDrawH - 1);
    ctx.clip();
    drawCellAnnotations('plan', px0, py0, pw, planDrawH, tel, cellState,
        convX, pcy, planScale);
    ctx.restore();

    if (!phoneCell) {
        ctx.fillStyle = PAL.paper;
        ctx.fillRect(px0 + 1, py0 + planDrawH, pw - 2, ph - planDrawH);
        drawCellTitleBlock(px0 + 1, py0 + planDrawH, pw - 1, ph - planDrawH, st, tel,
            'PLAN X-Y · μ ' + tel.mu.toFixed(2));
    }

    if (phoneFontScale > 0) return;
    /* ---- 6-Axis Joint Instrument Faces (J1..J6) ---- */
    const jy = 907;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(96, jy);
    ctx.lineTo(930, jy);
    ctx.stroke();
    drawJointFaces(ctx, tel, 96, jy + 3, 834, 128);
}

function drawCycleLabel(cx, top, bottom, total, step, phone, alert, lift) {
    const label = total.toFixed(1) + (phone && step < 36 ? '' : 's');
    const fs = phone ? PHONE_TYPE : (step < 55 ? 10 : 11);
    ctx.save();
    ctx.font = '700 ' + fs + 'px ' + MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(label).width;

    if (!phone || w <= step - 3) {
        const y = top - fs / 2 - 4 - (lift || 0);
        ctx.fillStyle = PAL.paper;
        ctx.fillRect(cx - w / 2 - 2, y - fs / 2 - 1, w + 4, fs + 2);
        ctx.fillStyle = alert ? PAL.fault : PAL.ink;
        ctx.fillText(label, cx, y + 0.5);
    } else {
        /* Narrow phone columns: print the cycle vertically inside the bar */
        const inside = bottom - top >= w + 10;
        ctx.translate(cx, inside ? bottom - 6 : top - 4);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = inside ? 'left' : 'right';
        if (!inside) {
            ctx.fillStyle = PAL.paper;
            ctx.fillRect(-w - 2, -fs / 2 - 1, w + 4, fs + 2);
        } else {
            ctx.fillStyle = alert ? PAL.fault : PAL.slate;
            ctx.fillRect(-2, -fs / 2 - 1, w + 4, fs + 2);
        }
        ctx.fillStyle = inside ? PAL.paper : (alert ? PAL.fault : PAL.ink);
        ctx.fillText(label, 0, 0);
    }
    ctx.restore();
}

function drawYamazumi(gates, mtr) {
    const x0 = 978, x1 = 1864, w = x1 - x0;
    const y = 584;
    const plotY = 604, plotH = 180;
    const n = gates.length || 1;
    const maxCol = Math.max(mtr.takt * 1.6, ...gates.map(st => expectedCycle(st).total), 1) * 1.15;

    ctx.fillStyle = PAL.ink;
    ctx.font = '600 16px ' + SANS;
    ctx.textAlign = 'left';
    ctx.letterSpacing = '3px';
    ctx.fillText('YAMAZUMI', x0, y);
    ctx.letterSpacing = '0px';

    const legend = [
        [PAL.slate, 'VA', false],
        [PAL.floor, 'NVA', true],
        [PAL.fanucHi, 'SMED', false],
    ];
    let lx = x1;
    ctx.font = '700 11px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillStyle = PAL.mute;
    ctx.fillText('VA ' + Math.round(mtr.vaRatio * 100) + '%', lx, y);
    lx -= ctx.measureText('VA ' + Math.round(mtr.vaRatio * 100) + '%').width + 16;
    for (let i = legend.length - 1; i >= 0; i--) {
        const [col, name, hatch] = legend[i];
        ctx.fillStyle = PAL.mute;
        ctx.fillText(name, lx, y);
        lx -= ctx.measureText(name).width + 6;
        ctx.fillStyle = col;
        ctx.fillRect(lx - 12, y - 10, 12, 10);
        if (hatch) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(lx - 12, y - 10, 12, 10);
            ctx.clip();
            ctx.strokeStyle = PAL.steelMid;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let d = -10; d < 16; d += 4) {
                ctx.moveTo(lx - 12 + d, y);
                ctx.lineTo(lx - 12 + d + 10, y - 10);
            }
            ctx.stroke();
            ctx.restore();
        }
        ctx.strokeStyle = PAL.slate;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx - 11.5, y - 9.5, 11, 9);
        lx -= 22;
    }

    /* Plot frame and second ticks */
    ctx.strokeStyle = PAL.floorLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 36, plotY);
    ctx.lineTo(x0 + 36, plotY + plotH);
    ctx.lineTo(x1, plotY + plotH);
    ctx.stroke();
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 10px ' + MONO;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const tickStep = maxCol > 40 ? 10 : 5;
    for (let s = 0; s <= maxCol + 0.01; s += tickStep) {
        const ty = plotY + plotH - (s / maxCol) * plotH;
        ctx.strokeStyle = PAL.slate;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0 + 28, ty);
        ctx.lineTo(x0 + 36, ty);
        ctx.stroke();
        ctx.fillStyle = PAL.mute;
        ctx.fillText(String(s), x0 + 26, ty);
    }
    ctx.textBaseline = 'alphabetic';

    /* Horizontal Takt line */
    const taktY = plotY + plotH - (mtr.takt / maxCol) * plotH;
    ctx.strokeStyle = mtr.overTakt ? PAL.fault : PAL.slate;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 36, taktY);
    ctx.lineTo(x1, taktY);
    ctx.stroke();
    ctx.fillStyle = mtr.overTakt ? PAL.fault : PAL.ink;
    ctx.font = '700 12px ' + MONO;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAKT ' + mtr.takt.toFixed(1) + 's', x0 + 42, taktY - 10);
    ctx.textBaseline = 'alphabetic';

    const leftPad = 94;
    const usable = w - leftPad;
    const step = usable / n;
    const bw = Math.max(14, Math.min(44, step - 12));

    gates.forEach((st, i) => {
        const brk = expectedCycle(st);
        const m = lineState.machines.get(st.rm.n);
        const isAlert = m && (m.mode === 'down' || m.mode === 'andon');
        const cx = x0 + leftPad + (i + 0.5) * step;
        const bx = Math.round(cx - bw / 2);

        const hVa = (brk.va / maxCol) * plotH;
        const hNva = (brk.nva / maxCol) * plotH;
        const hSmed = (brk.smed / maxCol) * plotH;
        const base = plotY + plotH;

        /* VA slice (deep machined slate, or terracotta on fault) */
        ctx.fillStyle = isAlert ? PAL.fault : PAL.slate;
        ctx.fillRect(bx, base - hVa, bw, hVa);

        /* NVA slice (warm parchment with crisp diagonal hatch) */
        const nvaTop = base - hVa - hNva;
        ctx.fillStyle = PAL.floor;
        ctx.fillRect(bx, nvaTop, bw, hNva);
        ctx.save();
        ctx.beginPath();
        ctx.rect(bx, nvaTop, bw, hNva);
        ctx.clip();
        ctx.strokeStyle = isAlert ? PAL.fault : PAL.steelMid;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let d = -hNva; d < bw + hNva; d += 7) {
            ctx.moveTo(bx + d, nvaTop + hNva);
            ctx.lineTo(bx + d + hNva, nvaTop);
        }
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = isAlert ? PAL.fault : PAL.slate;
        ctx.lineWidth = 1.3;
        ctx.strokeRect(bx + 0.5, nvaTop + 0.5, bw - 1, hNva);

        /* SMED / Wear cap (desaturated Fanuc ochre tint) */
        if (hSmed > 1.5) {
            const smedTop = nvaTop - hSmed;
            ctx.fillStyle = isAlert ? PAL.faultSoft : PAL.fanucHi;
            ctx.fillRect(bx, smedTop, bw, hSmed);
            ctx.strokeStyle = (brk.total > mtr.takt + 0.05 || isAlert) ? PAL.fault : PAL.fanucSh;
            ctx.lineWidth = 1.3;
            ctx.strokeRect(bx + 0.5, smedTop + 0.5, bw - 1, hSmed);
        }

        drawCycleLabel(cx, base - hVa - hNva - hSmed, base, brk.total, step, false,
            isAlert || brk.total > mtr.takt + 0.05);

        /* Station short label */
        ctx.fillStyle = isAlert ? PAL.fault : PAL.mute;
        ctx.font = '700 11px ' + MONO;
        ctx.textAlign = 'center';
        ctx.fillText(st.rm.program.slice(0, 6), cx, plotY + plotH + 18);
    });

    const bnSt = mtr.constraint && mtr.constraint.st;
    const bnName = bnSt && bnSt.rel ? (bnSt.rel.stnId + ' ' + bnSt.rm.program) : (mtr.block || 'CLEAR');
    const over = (mtr.tauBn || 0) - mtr.takt;
    const bnLine = over > 0.05
        ? (bnName + '   ' + over.toFixed(1) + 's OVER TAKT')
        : (bnName + '   WITHIN TAKT');
    ctx.fillStyle = over > 0.05 || mtr.overTakt ? PAL.fault : PAL.ink;
    ctx.font = '700 12px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText(bnLine, x0, plotY + plotH + 36);
}

function niceStep(range, target) {
    const raw = Math.max(1e-6, range / Math.max(1, target));
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
}

function drawFlowEventSymbol(x, y, kind, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (kind === 'STOP') {
        ctx.rect(x - 4, y - 4, 8, 8);
    } else {
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x + 5, y);
        ctx.lineTo(x, y + 5);
        ctx.lineTo(x - 5, y);
        ctx.closePath();
    }
    ctx.fill();
}

function drawFlowTrace(mtr, phoneBox) {
    const phone = !!phoneBox;
    const x0 = phone ? phoneBox.x : 978;
    const x1 = phone ? phoneBox.x + phoneBox.w : 1864;
    const y = phone ? phoneBox.y + 16 : 850;
    const fs = phone ? 11 : 12;

    ctx.fillStyle = PAL.ink;
    ctx.font = phone ? ('700 ' + PHONE_TYPE + 'px ' + SANS) : ('600 16px ' + SANS);
    ctx.textAlign = 'left';
    ctx.letterSpacing = phone ? '1px' : '3px';
    ctx.fillText('FLOW TRACE', x0, y);
    ctx.letterSpacing = '0px';

    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + (phone ? 11 : 14) + 'px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillText(phone
        ? ('CT ' + Math.round(mtr.ct) + 's · FPY ' + Math.round(mtr.Q * 100) + '%')
        : ('CT ' + Math.round(mtr.ct) + 's  ·  FPY ' + Math.round(mtr.Q * 100) + '%  ·  W0 ' + mtr.w0.toFixed(1)), x1, y);

    const trace = lineState ? lineState.rateTrace : [];
    const cap = mtr.capMin || 1;
    const rawMax = Math.max(cap * 1.3, ...trace.map(p => p.rate), 2);
    const step = niceStep(rawMax, phone ? 4 : 4);
    const maxV = Math.ceil(rawMax / step) * step;

    const left = x0 + (phone ? 34 : 52);
    const right = x1 - 4;
    const top = y + (phone ? 30 : 24);
    const bottom = phone ? phoneBox.y + phoneBox.h - 32 : 1002;
    const Y = v => bottom - (Math.max(0, v) / maxV) * (bottom - top);

    ctx.fillStyle = PAL.floor;
    ctx.fillRect(left, top, right - left, bottom - top);

    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + fs + 'px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText('pcs/min', left, top - 7);

    /* Event legend beside the rate unit */
    let evX = left + ctx.measureText('pcs/min').width + (phone ? 14 : 24);
    [['STOP', PAL.fault], ['ANDON', PAL.fanucSh]].forEach(([name, color]) => {
        drawFlowEventSymbol(evX + 4, top - 11, name, color);
        ctx.fillStyle = PAL.mute;
        ctx.font = '400 ' + fs + 'px ' + MONO;
        ctx.textAlign = 'left';
        ctx.fillText(name, evX + 13, top - 7);
        evX += 13 + ctx.measureText(name).width + (phone ? 12 : 20);
    });

    const capY = Y(cap);
    for (let v = 0; v <= maxV + step * 0.001; v += step) {
        const ty = Y(v);
        ctx.strokeStyle = PAL.floorLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(left, ty);
        ctx.lineTo(right, ty);
        ctx.stroke();
        ctx.strokeStyle = PAL.slate;
        ctx.beginPath();
        ctx.moveTo(left - 5, ty);
        ctx.lineTo(left, ty);
        ctx.stroke();
        /* Keep the capacity label on the axis clear of nearby rate labels */
        if (Math.abs(ty - capY) >= fs + 2) {
            ctx.fillStyle = PAL.mute;
            ctx.font = '400 ' + fs + 'px ' + MONO;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillText(step < 1 ? v.toFixed(1) : String(Math.round(v * 10) / 10), left - 9, ty);
            ctx.textBaseline = 'alphabetic';
        }
    }

    const now = lineState ? lineState.sim : 0;
    const timeOf = (p, i) => p.t != null ? p.t : now - (trace.length - 1 - i) * 2;
    const tEnd = trace.length ? timeOf(trace[trace.length - 1], trace.length - 1) : now;
    const tStart = trace.length > 1 ? timeOf(trace[0], 0) : tEnd - 126;
    const span = Math.max(2, tEnd - tStart);
    const X = t => left + (t - tStart) / span * (right - left);

    if (trace.length) {
        const pts = trace.map((p, i) => [X(timeOf(p, i)), Y(p.rate)]);
        const isFault = mtr.down || mtr.andon;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], bottom);
        pts.forEach(([px, py]) => ctx.lineTo(px, py));
        ctx.lineTo(pts[pts.length - 1][0], bottom);
        ctx.closePath();
        ctx.fillStyle = isFault ? PAL.faultSoft : PAL.runSoft;
        ctx.fill();

        ctx.strokeStyle = isFault ? PAL.fault : PAL.run;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        pts.forEach(([px, py], i) => {
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        });
        ctx.stroke();
    }

    /* Stops and andon events along the time axis */
    const events = (lineState && lineState.flowEvents ? lineState.flowEvents : [])
        .filter(ev => ev.end >= tStart && ev.start <= Math.max(tEnd, now));
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    const lanes = [];
    const laneCount = phone ? 3 : 2;
    events.forEach(ev => {
        const color = ev.kind === 'STOP' ? PAL.fault : PAL.fanucSh;
        const a = X(Math.max(tStart, ev.start));
        const b = X(Math.min(tEnd, ev.end));
        ctx.fillStyle = ev.kind === 'STOP' ? 'rgba(163,50,38,0.16)' : 'rgba(203,167,82,0.25)';
        ctx.fillRect(a, top, Math.max(2, b - a), bottom - top);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.setLineDash(ev.kind === 'STOP' ? [] : [3, 3]);
        ctx.beginPath();
        ctx.moveTo(a, top);
        ctx.lineTo(a, bottom);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.fillRect(a, bottom - 4, Math.max(3, b - a), 4);
    });
    ctx.restore();

    events.forEach(ev => {
        const color = ev.kind === 'STOP' ? PAL.fault : PAL.fanucSh;
        const a = X(Math.max(tStart, ev.start));
        const label = ev.id;
        ctx.font = '700 ' + fs + 'px ' + MONO;
        const lw = ctx.measureText(label).width;
        const totalW = lw + 14;
        const lx = Math.max(left + 2, Math.min(right - totalW - 2, a - 4));
        let lane = 0;
        while (lane < laneCount && lanes[lane] != null && lanes[lane] > lx - 3) lane++;
        if (lane >= laneCount) {
            drawFlowEventSymbol(Math.max(left + 5, Math.min(right - 5, a)), bottom - 11, ev.kind, color);
            return;
        }
        lanes[lane] = lx + totalW;
        const ly = top + 4 + lane * (fs + 5);
        ctx.fillStyle = PAL.paper;
        ctx.fillRect(lx, ly, totalW, fs + 3);
        drawFlowEventSymbol(lx + 5, ly + (fs + 3) / 2, ev.kind, color);
        ctx.fillStyle = color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx + 12, ly + (fs + 3) / 2 + 0.5);
        ctx.textBaseline = 'alphabetic';
    });

    /* Capacity reference and its marker on the rate axis */
    ctx.strokeStyle = PAL.fanucSh;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(left, capY);
    ctx.lineTo(right, capY);
    ctx.stroke();
    ctx.setLineDash([]);

    const capLabel = 'CAP ' + fmtRate(cap);
    ctx.font = '700 ' + fs + 'px ' + MONO;
    const capW = ctx.measureText(capLabel).width;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(right - capW - 12, capY - fs - 4, capW + 8, fs + 3);
    ctx.fillStyle = PAL.fanucSh;
    ctx.textAlign = 'right';
    ctx.fillText(capLabel, right - 8, capY - 5);

    ctx.fillStyle = PAL.fanucSh;
    ctx.beginPath();
    ctx.moveTo(left, capY);
    ctx.lineTo(left - 7, capY - 4.5);
    ctx.lineTo(left - 7, capY + 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + fs + 'px ' + MONO;
    ctx.fillText(fmtRate(cap), left - 9, capY);
    ctx.textBaseline = 'alphabetic';

    /* Time axis, in seconds before the latest sample */
    let tStep = span > 90 ? 30 : (span > 40 ? 20 : (span > 15 ? 10 : 5));
    if (phone && (right - left) * tStep / span < 58) tStep *= 2;
    ctx.font = '400 ' + fs + 'px ' + MONO;
    for (let ago = 0; ago <= span + 0.001; ago += tStep) {
        const tx = X(tEnd - ago);
        ctx.strokeStyle = PAL.slate;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx, bottom);
        ctx.lineTo(tx, bottom + 6);
        ctx.stroke();
        ctx.fillStyle = PAL.mute;
        ctx.textAlign = ago === 0 ? 'right' : (tx - left < 18 ? 'left' : 'center');
        ctx.fillText(ago === 0 ? '0 s' : ('−' + ago + ' s'), tx, bottom + 19);
    }

    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(left + 0.5, top);
    ctx.lineTo(left + 0.5, bottom + 0.5);
    ctx.lineTo(right, bottom + 0.5);
    ctx.stroke();
}

function phoneBoardActive() {
    const container = document.getElementById('canvas-container');
    return window.innerWidth <= 680 && container && !container.classList.contains('is-3d');
}

let phoneLinePlaced = false;

const PHONE_TYPE = 11;
let phoneLineOnly = false;
let phoneFontScale = 0;
const canvasFontDesc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
let phoneStackContext = null;

let cellStrokeScale = 0;
let cellBodyStroke = false;
const cellStrokeContexts = new WeakSet();

/* Preserve drawing line weights independently of the phone's display scale. */
function installCellStrokeCompensation(g) {
    if (cellStrokeContexts.has(g)) return;
    cellStrokeContexts.add(g);
    const proto = CanvasRenderingContext2D.prototype;
    const stroke = proto.stroke, strokeRect = proto.strokeRect;
    g.stroke = function(path) {
        if (!cellStrokeScale || cellBodyStroke) {
            if (path !== undefined) return stroke.call(this, path);
            return stroke.call(this);
        }
        const width = this.lineWidth;
        this.lineWidth = width / cellStrokeScale;
        if (path !== undefined) stroke.call(this, path); else stroke.call(this);
        this.lineWidth = width;
    };
    g.strokeRect = function(x, y, w, h) {
        if (!cellStrokeScale || cellBodyStroke) return strokeRect.call(this, x, y, w, h);
        const width = this.lineWidth;
        this.lineWidth = width / cellStrokeScale;
        strokeRect.call(this, x, y, w, h);
        this.lineWidth = width;
    };
}

/* Wide strokes that describe the body of a link or cable retain their geometry. */
function strokeCellBody(bodyWidth, outlineWidth) {
    const previous = cellBodyStroke;
    cellBodyStroke = true;
    if (outlineWidth != null) {
        ctx.lineWidth = bodyWidth + outlineWidth / (cellStrokeScale || 1);
    } else {
        ctx.lineWidth = bodyWidth;
    }
    ctx.stroke();
    cellBodyStroke = previous;
}

function getPhoneStackContext(stack) {
    const g = stack.getContext('2d', { alpha: false });
    if (phoneStackContext !== g) {
        Object.defineProperty(g, 'font', {
            configurable: true,
            get() { return canvasFontDesc.get.call(this); },
            set(v) {
                if (phoneFontScale > 0) {
                    v = String(v).replace(/[\d.]+px/, (PHONE_TYPE / phoneFontScale).toFixed(3) + 'px');
                }
                canvasFontDesc.set.call(this, v);
            },
        });
        installCellStrokeCompensation(g);
        phoneStackContext = g;
    }
    return g;
}

function phoneHeading(text, x, y) {
    ctx.fillStyle = PAL.ink;
    ctx.font = '700 ' + PHONE_TYPE + 'px ' + SANS;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.letterSpacing = '1px';
    ctx.fillText(text, x, y);
    ctx.letterSpacing = '0px';
}

function drawPhoneYamazumi(gates, mtr, x0, y0, w, h) {
    const x1 = x0 + w;
    const n = gates.length || 1;
    phoneHeading('YAMAZUMI', x0, y0 + 14);

    /* Legend on its own row, at the same size as the drawing annotations */
    const legend = [
        [PAL.slate, 'VA', false],
        [PAL.floor, 'NVA', true],
        [PAL.fanucHi, 'SMED', false],
    ];
    let lx = x0;
    const ly = y0 + 36;
    ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.textAlign = 'left';
    legend.forEach(([col, name, hatch]) => {
        ctx.fillStyle = col;
        ctx.fillRect(lx, ly - 9, 11, 10);
        if (hatch) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(lx, ly - 9, 11, 10);
            ctx.clip();
            ctx.strokeStyle = PAL.steelMid;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let d = -10; d < 16; d += 4) {
                ctx.moveTo(lx + d, ly + 1);
                ctx.lineTo(lx + d + 10, ly - 9);
            }
            ctx.stroke();
            ctx.restore();
        }
        ctx.strokeStyle = PAL.slate;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx + 0.5, ly - 8.5, 10, 9);
        ctx.fillStyle = PAL.mute;
        ctx.fillText(name, lx + 16, ly);
        lx += 16 + ctx.measureText(name).width + 16;
    });
    ctx.textAlign = 'right';
    ctx.fillStyle = PAL.mute;
    ctx.fillText('VA ' + Math.round(mtr.vaRatio * 100) + '%', x1, ly);

    const cycles = gates.map(st => expectedCycle(st));
    const maxRaw = Math.max(mtr.takt * 1.25, ...cycles.map(c => c.total), 1) * 1.08;
    const tickStep = niceStep(maxRaw, 4);
    const maxCol = Math.ceil(maxRaw / tickStep) * tickStep;

    const left = x0 + 32;
    const top = y0 + 62;
    const plotH = 150;
    const base = top + plotH;
    const step = (x1 - left) / n;
    const bw = Math.max(6, Math.min(30, step * 0.62));
    const Y = v => base - v / maxCol * plotH;

    ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.fillStyle = PAL.mute;
    ctx.textAlign = 'left';
    ctx.fillText('s', left, top - 8);

    for (let s = 0; s <= maxCol + 0.001; s += tickStep) {
        const ty = Y(s);
        ctx.strokeStyle = PAL.floorLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(left, ty);
        ctx.lineTo(x1, ty);
        ctx.stroke();
        ctx.strokeStyle = PAL.slate;
        ctx.beginPath();
        ctx.moveTo(left - 4, ty);
        ctx.lineTo(left, ty);
        ctx.stroke();
        ctx.fillStyle = PAL.mute;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(Math.round(s * 10) / 10), left - 8, ty);
        ctx.textBaseline = 'alphabetic';
    }

    gates.forEach((st, i) => {
        const brk = cycles[i];
        const m = lineState.machines.get(st.rm.n);
        const isAlert = m && (m.mode === 'down' || m.mode === 'andon');
        const cx = left + (i + 0.5) * step;
        const bx = cx - bw / 2;
        const hVa = brk.va / maxCol * plotH;
        const hNva = brk.nva / maxCol * plotH;
        const hSmed = brk.smed / maxCol * plotH;

        ctx.fillStyle = isAlert ? PAL.fault : PAL.slate;
        ctx.fillRect(bx, base - hVa, bw, hVa);

        const nvaTop = base - hVa - hNva;
        ctx.fillStyle = PAL.floor;
        ctx.fillRect(bx, nvaTop, bw, hNva);
        ctx.save();
        ctx.beginPath();
        ctx.rect(bx, nvaTop, bw, hNva);
        ctx.clip();
        ctx.strokeStyle = isAlert ? PAL.fault : PAL.steelMid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let d = -hNva; d < bw + hNva; d += 5) {
            ctx.moveTo(bx + d, nvaTop + hNva);
            ctx.lineTo(bx + d + hNva, nvaTop);
        }
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = isAlert ? PAL.fault : PAL.slate;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, nvaTop, bw, hNva);

        if (hSmed > 0.5) {
            ctx.fillStyle = isAlert ? PAL.faultSoft : PAL.fanucHi;
            ctx.fillRect(bx, nvaTop - hSmed, bw, hSmed);
            ctx.strokeStyle = (brk.total > mtr.takt + 0.05 || isAlert) ? PAL.fault : PAL.fanucSh;
            ctx.strokeRect(bx, nvaTop - hSmed, bw, hSmed);
        }

        /* Vertical station names: each occupies one column of the chart */
        ctx.strokeStyle = PAL.slate;
        ctx.beginPath();
        ctx.moveTo(cx, base);
        ctx.lineTo(cx, base + 4);
        ctx.stroke();
        ctx.save();
        ctx.translate(cx, base + 9);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = isAlert ? PAL.fault : PAL.ink;
        ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const id = st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2));
        ctx.fillText(id + ' ' + st.rm.program, 0, 0);
        ctx.restore();
    });

    const taktY = Y(mtr.takt);
    ctx.strokeStyle = mtr.overTakt ? PAL.fault : PAL.fanucSh;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(left, taktY);
    ctx.lineTo(x1, taktY);
    ctx.stroke();
    ctx.setLineDash([]);

    let prevLabel = null;
    gates.forEach((st, i) => {
        const m = lineState.machines.get(st.rm.n);
        const alert = (m && (m.mode === 'down' || m.mode === 'andon')) || cycles[i].total > mtr.takt + 0.05;
        const cx = left + (i + 0.5) * step;
        const barTop = Y(cycles[i].total);
        ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
        const label = cycles[i].total.toFixed(1) + (step < 36 ? '' : 's');
        const lw = ctx.measureText(label).width;
        let lift = 0;
        if (prevLabel && lw <= step - 3 && cx - prevLabel.cx < (lw + prevLabel.w) / 2 + 5
            && Math.abs(barTop - prevLabel.y) < PHONE_TYPE + 3) {
            lift = Math.max(0, barTop - (prevLabel.y - PHONE_TYPE - 4));
        }
        drawCycleLabel(cx, barTop, base, cycles[i].total, step, true, alert, lift);
        prevLabel = { cx, y: barTop - lift, w: lw };
    });

    ctx.fillStyle = mtr.overTakt ? PAL.fault : PAL.ink;
    ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.textAlign = 'right';
    ctx.fillText('TAKT ' + mtr.takt.toFixed(1) + ' s', x1, top - 8);

    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(left + 0.5, top);
    ctx.lineTo(left + 0.5, base + 0.5);
    ctx.lineTo(x1, base + 0.5);
    ctx.stroke();

    const bnSt = mtr.constraint && mtr.constraint.st;
    const bnName = bnSt && bnSt.rel ? (bnSt.rel.stnId + ' ' + bnSt.rm.program) : (mtr.block || 'CLEAR');
    const over = (mtr.tauBn || 0) - mtr.takt;
    ctx.fillStyle = over > 0.05 || mtr.overTakt ? PAL.fault : PAL.ink;
    ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText(bnName + '  ' + (over > 0.05 ? (over.toFixed(1) + ' s OVER TAKT') : 'WITHIN TAKT'), x0, y0 + h - 4, w);
}

function phoneConwipHeight(w) {
    const perRow = Math.max(1, Math.floor((w - 12) / 42));
    const rows = Math.max(1, Math.ceil(params.kanban / perRow));
    return 26 + rows * 40 + 24;
}

function drawPhoneConwip(mtr, x, y, w) {
    const total = Math.max(0, params.kanban);
    const free = Math.max(0, total - mtr.wip);
    const cards = conwipCards();
    phoneHeading('CONWIP', x, y + 14);

    ctx.textAlign = 'right';
    ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.fillStyle = free === 0 ? PAL.derate : PAL.ink;
    ctx.fillText(free + ' FREE', x + w, y + 14);

    const perRow = Math.max(1, Math.floor((w - 12) / 42));
    const rows = Math.max(1, Math.ceil(total / perRow));
    const top = y + 23;
    const railH = rows * 40 + 2;
    ctx.fillStyle = PAL.floor;
    ctx.fillRect(x, top, w, railH);
    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, top + 0.5, w - 1, railH - 1);

    const pitch = (w - 12) / perRow;
    const cardW = pitch - 4;
    for (let k = 0; k < total; k++) {
        const row = Math.floor(k / perRow);
        const col = k % perRow;
        const cx = x + 6 + col * pitch + 2;
        const cy = top + 4 + row * 40;
        const h = cards[k];
        const filled = !!h;
        ctx.fillStyle = filled ? PAL.slate : PAL.paper;
        ctx.fillRect(cx, cy, cardW, 34);
        ctx.fillStyle = filled ? PAL.fanucHi : PAL.floorDeep;
        ctx.fillRect(cx + 1, cy + 1, cardW - 2, 15);
        ctx.strokeStyle = filled ? PAL.ink : PAL.slate;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, cy + 0.5, cardW - 1, 33);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = PAL.ink;
        ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
        ctx.fillText(pad(k + 1, 2), cx + cardW / 2, cy + 9);
        ctx.fillStyle = filled ? PAL.paper : PAL.mute;
        ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
        ctx.fillText(filled ? h.at : 'FREE', cx + cardW / 2, cy + 25, cardW - 2);
        ctx.textBaseline = 'alphabetic';
    }

    const ly = top + railH + 17;
    ctx.fillStyle = PAL.slate;
    ctx.fillRect(x, ly - 9, 10, 10);
    ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillStyle = PAL.mute;
    const inUse = mtr.wip + ' IN USE';
    ctx.fillText(inUse, x + 15, ly);
    const ex = x + 15 + ctx.measureText(inUse).width + 16;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(ex, ly - 9, 10, 10);
    ctx.strokeStyle = PAL.slate;
    ctx.strokeRect(ex + 0.5, ly - 8.5, 9, 9);
    ctx.fillStyle = PAL.mute;
    ctx.fillText('EMPTY', ex + 15, ly);
    ctx.textAlign = 'right';
    ctx.fillText(mtr.wip + ' / ' + total + ' CARDS', x + w, ly);
}

let phoneIndexKey = '';

function updatePhoneStationIndex(focusSt) {
    const nav = document.getElementById('phoneStationIndex');
    if (!nav || !lineState) return;
    const gates = lineState.stations.filter(s => s.gate);
    const key = gates.map((st, i) => st.rm.n + ':' + (st.rel ? st.rel.stnId : i) + ':' + st.rm.program).join('|');
    if (key !== phoneIndexKey) {
        phoneIndexKey = key;
        nav.textContent = '';
        gates.forEach((st, i) => {
            const id = st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2));
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.room = String(st.rm.n);
            b.setAttribute('aria-label', 'Show ' + id + ' ' + st.rm.program + ' on the process line');
            const num = document.createElement('b');
            num.textContent = id;
            const name = document.createElement('span');
            name.textContent = st.rm.program;
            b.appendChild(num);
            b.appendChild(name);
            b.addEventListener('click', () => {
                const roomN = Number(b.dataset.room);
                const hit = stationHits.find(h => h.roomN === roomN);
                const scroller = document.getElementById('lineScroll');
                const line = document.getElementById('sheetLine');
                if (!hit || !scroller || !line) return;
                inspectCell = roomN;
                renderWorkbench();
                if (view) drawSheet(view.geom, view.duty, motion.t, lineMetrics());
                const current = stationHits.find(h => h.roomN === roomN) || hit;
                const mid = ((current.x0 + current.x1) / 2) / W * line.clientWidth;
                const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
                scroller.scrollLeft = Math.max(0, Math.min(max, mid - scroller.clientWidth / 2));
                phoneLinePlaced = true;
            });
            nav.appendChild(b);
        });
    }
    const buttons = nav.children;
    for (let i = 0; i < gates.length && i < buttons.length; i++) {
        const st = gates[i];
        const b = buttons[i];
        const m = lineState.machines.get(st.rm.n);
        const mode = m ? m.mode : 'starve';
        const pressed = String(!!focusSt && focusSt.rm.n === st.rm.n);
        if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed);
        b.classList.toggle('is-idle', mode === 'starve');
        b.classList.toggle('is-alert', mode === 'down' || mode === 'andon');
    }
}

function presentPhoneBoard(mtr, dutyIn) {
    const host = document.getElementById('board2dPhone');
    const container = document.getElementById('canvas-container');
    const line = document.getElementById('sheetLine');
    const stack = document.getElementById('sheetStack');
    if (!host || !container || !line || !stack) return;
    const on = phoneBoardActive();
    container.classList.toggle('is-2d-phone', on);
    host.hidden = !on;
    if (!on) {
        phoneLinePlaced = false;
        return;
    }

    const lineH = 412;
    if (line.width !== W || line.height !== lineH) {
        line.width = W;
        line.height = lineH;
    }
    const lg = line.getContext('2d', { alpha: false });
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.drawImage(canvas, 0, 0, canvas.width, Math.round(lineH * canvasScale), 0, 0, W, lineH);

    if (!phoneLinePlaced && stationHits.length) {
        const focusN = inspectCell != null ? inspectCell : (mtr && mtr.constraint && mtr.constraint.st ? mtr.constraint.st.rm.n : null);
        const hit = stationHits.find(h => h.roomN === focusN) || stationHits[0];
        const scroller = document.getElementById('lineScroll');
        if (scroller && hit) {
            const mid = ((hit.x0 + hit.x1) / 2) / W * line.clientWidth;
            scroller.scrollLeft = Math.max(0, mid - scroller.clientWidth / 2);
            phoneLinePlaced = true;
        }
    }

    const m = mtr || lineMetrics();
    const duty = dutyIn || (view && view.duty) || { orders: [] };
    const cssW = Math.max(300, host.clientWidth || 388);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const gates = lineState ? lineState.stations.filter(s => s.gate) : [];
    const focusSt = activeRobotStation(gates, m);
    updatePhoneStationIndex(focusSt);
    const tel = focusSt && lineState ? robotCellTelemetry(focusSt, lineState.machines.get(focusSt.rm.n)) : null;
    const padX = 10;
    const inner = cssW - padX * 2;

    const figGap = 8;
    const figW = (inner - figGap) / 2;
    const figH = 130;
    const elevDrawH = inner * 268 / 462;
    const planDrawH = inner * 218 / 354;
    const phoneTitleH = 85;
    const elevH = elevDrawH + 4 + phoneTitleH;
    const planH = planDrawH + 4 + phoneTitleH;
    const yamaH = 318;
    const flowH = 226;
    const jointH = 320;
    const regRows = stationRegisterRows(gates, duty);
    const regH = 30 + 28 + regRows.reduce((sum, r) => sum + 28 + (r.open ? 24 : 0), 0);

    const sections = [];
    let cursor = 8;
    const add = (name, h) => {
        sections.push({ name, y: cursor, h });
        cursor += h + 16;
    };
    add('figures', figH * 2 + figGap);
    if (params.pull) add('conwip', phoneConwipHeight(inner));
    add('elevation', elevH);
    add('plan', planH);
    add('yamazumi', yamaH);
    add('joints', jointH);
    add('flow', flowH);
    add('register', regH);
    const cssH = cursor;
    const bw = Math.round(cssW * dpr);
    const bh = Math.round(cssH * dpr);
    if (stack.width !== bw || stack.height !== bh) {
        stack.width = bw;
        stack.height = bh;
    }

    const sg = getPhoneStackContext(stack);
    const previous = ctx;
    ctx = sg;
    try {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.setLineDash([]);
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'miter';
        ctx.letterSpacing = '0px';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = PAL.paper;
        ctx.fillRect(0, 0, cssW, cssH);

        sections.forEach(sec => {
            const y = sec.y;
            if (sec.name === 'figures') {
                figureData(m).forEach((c, i) => {
                    drawFigureInstrument(c, padX + (i % 2) * (figW + figGap),
                        y + Math.floor(i / 2) * (figH + figGap), figW, figH, true);
                });
            } else if (sec.name === 'conwip') {
                drawPhoneConwip(m, padX, y, inner);
            } else if ((sec.name === 'elevation' || sec.name === 'plan') && focusSt) {
                const sx = sec.name === 'elevation' ? 96 : 576;
                const sw = sec.name === 'elevation' ? 462 : 354;
                const scale = inner / sw;
                const drawH = sec.name === 'elevation' ? elevDrawH : planDrawH;
                ctx.save();
                ctx.beginPath();
                ctx.rect(padX - 1, y - 1, inner + 2, drawH + 2);
                ctx.clip();
                ctx.setTransform(dpr * scale, 0, 0, dpr * scale,
                    dpr * (padX - sx * scale), dpr * (y - 600 * scale));
                phoneFontScale = scale;
                cellStrokeScale = scale;
                try {
                    drawRobotBay(focusSt, m);
                } finally {
                    cellStrokeScale = 0;
                    phoneFontScale = 0;
                    ctx.restore();
                }
                /* Close the drawing frame and place the title block below it. */
                ctx.save();
                ctx.strokeStyle = tel && tel.down ? PAL.fault : PAL.ink;
                ctx.lineWidth = 1.5;
                ctx.strokeRect(padX + .5, y + .5, inner - 1, drawH - 1);
                if (tel) {
                    const viewName = sec.name === 'elevation'
                        ? 'ELEV R-Z · TCP ' + tel.fk.tcp.map(v => Math.round(v)).join(',')
                        : 'PLAN X-Y · μ ' + tel.mu.toFixed(2);
                    drawCellTitleBlock(padX, y + drawH + 4, inner, phoneTitleH,
                        focusSt, tel, viewName, true);
                }
                ctx.restore();
            } else if (sec.name === 'yamazumi') {
                drawPhoneYamazumi(gates, m, padX, y, inner, sec.h);
            } else if (sec.name === 'joints') {
                if (tel) {
                    phoneHeading('J1–J6', padX, y + 14);
                    drawJointFaces(ctx, tel, padX - 3, y + 23, inner + 6, jointH - 23, 3);
                }
            } else if (sec.name === 'flow') {
                drawFlowTrace(m, { x: padX, y: y - 2, w: inner, h: flowH });
            } else if (sec.name === 'register') {
                drawStationRegister(regRows, duty, padX, y, inner, true);
            }
        });
    } finally {
        cellStrokeScale = 0;
        phoneFontScale = 0;
        ctx = previous;
    }
}

function drawSheet(geom, duty, t, mtr) {
    const phone = phoneBoardActive()
        && document.getElementById('board2dPhone')
        && document.getElementById('sheetLine')
        && document.getElementById('sheetStack');
    if (phoneBoardActive()) syncCanvasSize(true);
    phoneLineOnly = !!phone;
    try {
        drawLineBoard(geom, duty, t, mtr);
    } finally {
        phoneLineOnly = false;
    }
    presentPhoneBoard(mtr, duty);
}

function stationRegisterRows(gates, duty) {
    const openByRoom = new Map();
    const orders = duty && duty.orders ? duty.orders : [];
    orders.forEach(o => {
        if (o.state === 'OPEN' && !completedWOs.has(o.key)) {
            if (!openByRoom.has(o.room.n)) openByRoom.set(o.room.n, []);
            openByRoom.get(o.room.n).push(o);
        }
    });
    openByRoom.forEach(list => list.sort((a, b) => a.days - b.days));
    return gates.map((st, i) => {
        const m = lineState.machines.get(st.rm.n);
        const mode = m ? m.mode : 'starve';
        let state = mode.toUpperCase();
        if (mode === 'down') state = 'FAULT';
        else if (mode === 'starve') state = 'STARVED';
        else if (mode === 'block') state = 'BLOCKED';
        if (m && m.dcsHold && mode !== 'down' && mode !== 'andon') state = 'DCS HOLD';
        const alert = mode === 'down' || mode === 'andon';
        const list = openByRoom.get(st.rm.n) || [];
        const first = list[0];
        return {
            id: st.rel ? st.rel.stnId : ('ST' + pad(i + 1, 2)),
            name: st.rm.program,
            state,
            color: alert ? PAL.fault
                : (mode === 'run' ? PAL.run
                : (mode === 'setup' || mode === 'block' || (m && m.dcsHold) ? PAL.derate : PAL.mute)),
            cycle: expectedCycle(st).total,
            open: list.length,
            work: first ? ((first.wo == null ? 'PM' : ('WO' + first.wo)) + (list.length > 1 ? (' +' + (list.length - 1)) : '')) : '—',
            due: first ? ('D' + pad(params.day + Math.floor(Math.max(0, first.days)), 3)) : '—',
            dueToday: !!first && first.days < 1,
            focus: inspectCell != null && inspectCell === st.rm.n,
        };
    });
}

function drawPhoneRegisterTable(rows, x, y, w) {
    const headH = 28;
    const cols = [0, 0.39, 0.65, 0.84];
    const X = k => x + w * cols[k];
    const p = 6;
    const totalH = headH + rows.reduce((sum, r) => sum + 28 + (r.open ? 24 : 0), 0);

    ctx.fillStyle = PAL.paper;
    ctx.fillRect(x, y, w, totalH);
    ctx.fillStyle = PAL.floor;
    ctx.fillRect(x, y, w, headH);
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '0px';

    ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
    ctx.fillStyle = PAL.ink;
    ['STATION', 'STATE', 'CYCLE', 'OPEN'].forEach((hd, k) => {
        if (k >= 2) {
            ctx.textAlign = 'right';
            ctx.fillText(hd, (k === 3 ? x + w : X(k + 1)) - p, y + headH / 2);
        } else {
            ctx.textAlign = 'left';
            ctx.fillText(hd, X(k) + p, y + headH / 2);
        }
    });

    let ry = y + headH;
    rows.forEach(r => {
        const cy = ry + 14;
        const h = 28 + (r.open ? 24 : 0);
        if (r.focus) {
            ctx.fillStyle = PAL.floorDeep;
            ctx.fillRect(x + 1, ry, w - 2, h);
        }
        ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
        ctx.textAlign = 'left';
        ctx.fillStyle = PAL.ink;
        ctx.fillText(r.id + ' ' + r.name, x + p, cy, X(1) - x - p * 2);

        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(X(1) + p + 3, cy, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(r.state, X(1) + p + 12, cy, X(2) - X(1) - p * 2 - 12);

        ctx.textAlign = 'right';
        ctx.fillStyle = PAL.ink;
        ctx.fillText(r.cycle.toFixed(1) + ' s', X(3) - p, cy);
        ctx.fillStyle = r.open ? PAL.ink : PAL.mute;
        ctx.font = (r.open ? '700 ' : '400 ') + PHONE_TYPE + 'px ' + MONO;
        ctx.fillText(pad(r.open, 2), x + w - p, cy);

        ctx.strokeStyle = PAL.floorLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let k = 1; k < 4; k++) {
            ctx.moveTo(Math.round(X(k)) + 0.5, ry);
            ctx.lineTo(Math.round(X(k)) + 0.5, ry + 28);
        }
        ctx.stroke();

        if (r.open) {
            ctx.fillStyle = PAL.floor;
            ctx.fillRect(x + 1, ry + 28, w - 2, 24);
            ctx.textAlign = 'left';
            ctx.fillStyle = PAL.ink;
            ctx.font = '700 ' + PHONE_TYPE + 'px ' + MONO;
            ctx.fillText('OPEN ' + r.work, x + p, ry + 40);
            ctx.textAlign = 'right';
            ctx.fillStyle = r.dueToday ? PAL.fault : PAL.ink;
            ctx.font = '400 ' + PHONE_TYPE + 'px ' + MONO;
            ctx.fillText('DUE ' + r.due, x + w - p, ry + 40);
        }

        ry += h;
        ctx.strokeStyle = PAL.floorLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, ry + 0.5);
        ctx.lineTo(x + w, ry + 0.5);
        ctx.stroke();
    });

    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + headH + 0.5);
    ctx.lineTo(x + w, y + headH + 0.5);
    for (let k = 1; k < 4; k++) {
        ctx.moveTo(Math.round(X(k)) + 0.5, y);
        ctx.lineTo(Math.round(X(k)) + 0.5, y + headH);
    }
    ctx.stroke();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, totalH - 1);
    ctx.textBaseline = 'alphabetic';
}

function drawRegisterTable(rows, x, y, w, rowH, phone) {
    const fs = phone ? PHONE_TYPE : 13;
    const headH = phone ? 28 : 24;
    const cols = phone
        ? [0, 0.32, 0.555, 0.705, 0.865]
        : [0, 0.28, 0.48, 0.63, 0.83];
    const X = k => x + w * cols[k];
    const p = phone ? 4 : 10;
    const totalH = headH + rows.length * rowH;

    ctx.fillStyle = PAL.paper;
    ctx.fillRect(x, y, w, totalH);
    ctx.fillStyle = PAL.floor;
    ctx.fillRect(x, y, w, headH);
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '0px';

    const headers = ['STATION', 'STATE', 'CYCLE', phone ? 'WORK' : 'OPEN WORK', 'DUE'];
    ctx.font = '700 ' + (phone ? PHONE_TYPE : 12) + 'px ' + MONO;
    ctx.fillStyle = PAL.ink;
    headers.forEach((hd, k) => {
        const end = k === headers.length - 1 ? x + w : X(k + 1);
        if (k === 2) {
            ctx.textAlign = 'right';
            ctx.fillText(hd, end - p, y + headH / 2, end - X(k) - p * 2);
        } else {
            ctx.textAlign = 'left';
            ctx.fillText(hd, X(k) + p, y + headH / 2, end - X(k) - p * 2);
        }
    });

    rows.forEach((r, i) => {
        const ry = y + headH + i * rowH;
        const cy = ry + rowH / 2;
        if (r.focus) {
            ctx.fillStyle = PAL.floorDeep;
            ctx.fillRect(x + 1, ry, w - 2, rowH);
        }
        ctx.font = '400 ' + fs + 'px ' + MONO;
        ctx.textAlign = 'left';
        ctx.fillStyle = PAL.ink;
        ctx.fillText(r.id + ' ' + r.name, X(0) + p, cy, X(1) - X(0) - p * 2);

        const dot = phone ? 2.5 : 3;
        const stateOff = phone ? 9 : 12;
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(X(1) + p + dot, cy, dot, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(r.state, X(1) + p + stateOff, cy, X(2) - X(1) - p * 2 - stateOff);

        ctx.textAlign = 'right';
        ctx.fillStyle = PAL.ink;
        ctx.fillText(r.cycle.toFixed(1) + ' s', X(3) - p, cy, X(3) - X(2) - p * 2);

        ctx.textAlign = 'left';
        ctx.fillStyle = r.open ? PAL.ink : PAL.mute;
        ctx.font = (r.open ? '700 ' : '400 ') + fs + 'px ' + MONO;
        ctx.fillText(r.work, X(3) + p, cy, X(4) - X(3) - p * 2);
        ctx.fillStyle = r.dueToday ? PAL.fault : (r.open ? PAL.ink : PAL.mute);
        ctx.font = '400 ' + fs + 'px ' + MONO;
        ctx.fillText(r.due, X(4) + p, cy, x + w - X(4) - p * 2);

        ctx.strokeStyle = PAL.floorLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, ry + rowH + 0.5);
        ctx.lineTo(x + w, ry + rowH + 0.5);
        ctx.stroke();
    });

    ctx.strokeStyle = PAL.slate;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + headH + 0.5);
    ctx.lineTo(x + w, y + headH + 0.5);
    for (let k = 1; k < cols.length; k++) {
        ctx.moveTo(Math.round(X(k)) + 0.5, y);
        ctx.lineTo(Math.round(X(k)) + 0.5, y + totalH);
    }
    ctx.stroke();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, totalH - 1);
    ctx.textBaseline = 'alphabetic';
}

function drawStationRegister(rows, duty, x, y, w, phone, site) {
    const open = rows.reduce((sum, r) => sum + r.open, 0);
    if (phone) {
        phoneHeading('STATION REGISTER', x, y + 14);
    } else {
        ctx.fillStyle = PAL.ink;
        ctx.font = '600 16px ' + SANS;
        ctx.textAlign = 'left';
        ctx.letterSpacing = '3px';
        ctx.fillText('STATION REGISTER', x, y + 16);
        ctx.letterSpacing = '0px';
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = PAL.mute;
    ctx.font = '400 ' + (phone ? PHONE_TYPE : 13) + 'px ' + MONO;
    ctx.fillText(pad(open, 2) + ' OPEN' + (!phone && site ? ('   ·   ' + site.toUpperCase()) : ''), x + w, y + (phone ? 14 : 16));

    if (phone) {
        drawPhoneRegisterTable(rows, x, y + 28, w);
        return;
    }

    const groups = Math.max(2, Math.ceil(rows.length / 5));
    const perGroup = Math.ceil(rows.length / groups) || 1;
    const gap = 14;
    const gw = (w - gap * (groups - 1)) / groups;
    const rowH = Math.min(30, Math.floor((1248 - (y + 30) - 24) / Math.max(1, perGroup)));
    for (let g = 0; g < groups; g++) {
        const part = rows.slice(g * perGroup, (g + 1) * perGroup);
        if (part.length) drawRegisterTable(part, x + g * (gw + gap), y + 30, gw, rowH, false);
    }
}

function drawBand(geom, duty, mtr) {
    const y = 1044;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(96, y);
    ctx.lineTo(1864, y);
    ctx.stroke();
    const gates = lineState ? lineState.stations.filter(s => s.gate) : [];
    drawStationRegister(stationRegisterRows(gates, duty), duty, 96, y + 10, 1768, false, geom.site);
}

