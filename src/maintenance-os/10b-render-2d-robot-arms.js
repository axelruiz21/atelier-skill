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
                drawLightCellDetail(()=>{ctx.beginPath();ctx.arc(q[0],q[1],Math.max(.65,1.05*k),0,Math.PI*2);ctx.fill();});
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
        const coverBoltAlpha=ctx.globalAlpha;
        ctx.globalAlpha=coverBoltAlpha*.45;
        ctx.beginPath();
        for(let i=0;i<count;i++){
            const a=i*Math.PI*2/count+.3;
            const bx=q[0]+Math.cos(a)*r*.86,by=q[1]+Math.sin(a)*r*.86;
            const br=Math.max(.55,(idx===2?.75:1.05)*k);
            ctx.moveTo(bx+br,by);ctx.arc(bx,by,br,0,Math.PI*2);
        }
        ctx.fill();
        ctx.globalAlpha=coverBoltAlpha;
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
    const cableAlpha=ctx.globalAlpha;
    ctx.globalAlpha=cableAlpha*.48;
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
    ctx.globalAlpha=cableAlpha;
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
    const boltAlpha = ctx.globalAlpha;
    ctx.globalAlpha = boltAlpha * 0.45;
    for (let k = 0; k < boltOffsets.length; k++) {
        const bx = b0[0] + boltOffsets[k];
        const bw = isCell ? 5.4 : 2.2;
        const bh = isCell ? 4.2 : 1.8;
        ctx.fillRect(bx - bw / 2, b0[1] - baseH - bh, bw, bh);
        if (isCell) ctx.strokeRect(bx - bw / 2, b0[1] - baseH - bh, bw, bh);
    }
    ctx.globalAlpha = boltAlpha;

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
        const glandAlpha = ctx.globalAlpha;
        ctx.globalAlpha = glandAlpha * 0.5;
        ctx.fillStyle = PAL.fanucSh;
        ctx.fillRect(rearGuideX - 3, rearGuideY - 2.5, 6, 5);
        ctx.fillRect(wristClampX - 2.5, wristClampY - 2, 5, 4);
        ctx.strokeStyle = theme.line;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(rearGuideX - 3, rearGuideY - 2.5, 6, 5);
        ctx.strokeRect(wristClampX - 2.5, wristClampY - 2, 5, 4);
        ctx.globalAlpha = glandAlpha;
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
                const size = isCell ? 40 * 1.04 : 18;
                const offset = isCell ? cellHeldPartOffset(prog) : size * cellPartHalfHeight(prog) * .55;
                drawCellPart(tc[0], tc[1] + offset,
                    size, prog, opts.cellState, 'elev', isCell ? 1.8 : 1.25, isCell);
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
        cellJointLabels = [];
        const jointLabel = (text, x, y) => {
            const width = ctx.measureText(text).width;
            const height = phoneFontScale > 0 ? PHONE_TYPE / phoneFontScale : 11;
            const bounds = (px, py) => {
                const left = ctx.textAlign === 'right' ? px - width : ctx.textAlign === 'center' ? px - width / 2 : px;
                return { x0: left - 1, x1: left + width + 1, y0: py - height, y1: py + height * .2 };
            };
            const overlaps = b => cellJointLabels.some(o =>
                b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
            let px = x, py = y;
            if (overlaps(bounds(px, py))) {
                const candidates = [
                    [0, -height - 3], [0, height + 3],
                    [-width - 5, 0], [width + 5, 0],
                    [-width - 5, -height - 3], [width + 5, -height - 3],
                    [-width - 5, height + 3], [width + 5, height + 3]
                ];
                for (const [dx, dy] of candidates) {
                    const b = bounds(x + dx, y + dy);
                    if ((!opts.topLimit || b.y0 >= opts.topLimit + 2) && !overlaps(b)) {
                        px = x + dx; py = y + dy; break;
                    }
                }
            }
            ctx.fillText(text, px, py);
            cellJointLabels.push(bounds(px, py));
        };
        ctx.textAlign = 'left';
        jointLabel('J1', b0[0] + drumW + 8, ringY + 4);
        ctx.textAlign = 'right';
        jointLabel('J2', j2[0] - 18, j2[1] - 12);
        ctx.textAlign = 'center';
        const j3LabelY = opts.topLimit ? Math.max(opts.topLimit + 13, j3[1] - 14) : (j3[1] - 14);
        jointLabel('J3', j3[0] + 10, j3LabelY);
        if (fanucFamilyFor(prog).axes === 4) {
            ctx.textAlign = 'left';
            jointLabel('J4', tc[0] + 14, tc[1] - 8);
        } else {
            jointLabel('J4', j4x + fnx * 17, j4y + fny * 17 + 3);
            ctx.textAlign = 'left';
            jointLabel('J5', jw[0] + 11, jw[1] - 7);
            ctx.fillStyle = working && !theme.isFault ? PAL.arcCore : (theme.isFault ? PAL.fault : PAL.mute);
            jointLabel('J6', tc[0] + 12, tc[1] + 4);
        }
    }
}

