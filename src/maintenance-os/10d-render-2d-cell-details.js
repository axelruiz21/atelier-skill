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

