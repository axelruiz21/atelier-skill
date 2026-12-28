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
    r.strokeStyle = 'rgba(120,126,132,0.16)'; r.lineWidth = 1;
    r.beginPath();
    for (let gx = 44; gx < ew; gx += 44) { r.moveTo(gx, 1); r.lineTo(gx, oy); }
    for (let gy = oy - 44; gy > 4; gy -= 44) { r.moveTo(1, gy); r.lineTo(ew - 1, gy); }
    r.stroke();
    r.save();
    r.beginPath(); r.rect(1, oy - 18, ew - 2, 18); r.clip();
    r.strokeStyle = 'rgba(67,76,86,0.12)'; r.lineWidth = 1;
    r.beginPath();
    for (let d = -18; d < ew + 18; d += 7) { r.moveTo(d, oy); r.lineTo(d + 18, oy - 18); }
    r.stroke();
    r.restore();
    r.strokeStyle = 'rgba(130,139,149,0.55)'; r.lineWidth = 1;
    r.beginPath(); r.moveTo(8, oy + 0.5); r.lineTo(ew - 8, oy + 0.5); r.stroke();
    const pw = 354, ph = 316;
    xyBgCanvas = document.createElement('canvas');
    xyBgCanvas.width = pw; xyBgCanvas.height = ph;
    const x = xyBgCanvas.getContext('2d');
    const pcx = 62, pcy = 110, psc = 0.165, planBottom = 264;
    x.fillStyle = PAL.floor; x.fillRect(0, 0, pw, ph);
    x.save();
    x.beginPath(); x.rect(1, 1, pw - 2, planBottom - 1); x.clip();
    x.strokeStyle = 'rgba(67,76,86,0.07)'; x.lineWidth = 1;
    x.beginPath();
    for (let d = -ph; d < pw + ph; d += 9) { x.moveTo(d, ph); x.lineTo(d + ph, 0); }
    x.stroke();
    x.restore();
    x.strokeStyle = 'rgba(67,76,86,0.13)'; x.lineWidth = 1;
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

let cellJointLabels = [];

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

/* Inner radii of the operating space published in FANUC working-range diagrams.
   The diagrams describe irregular envelopes; these circles simplify their inner boundaries. */
const CELL_FANUC_INNER_MM = {
    // FANUC Europe MDS-03891: https://d16ohktstcjvly.cloudfront.net/asset/513891251684/document_j6jdhsnrap00h0718codv1ku5h
    'R-2000iC/210F': 581,
    // FANUC M-710iC mechanical unit manual, Fig. 3.2(a):
    // https://haascnc.com/content/dam/haascnc/service/guides/online-manuals/haas-robot-package/fanuc-manuals/Fanuc%20Robot%20M-710iC-50%20Mechanical%20Unit%20Operators%20Manual.pdf
    'M-710iC/50': 368,
    // FANUC RM-410iC(E)-06: https://www.fanuc.com/fmm/my/product/catalog/RM-410iC(E)-06.pdf
    'M-410iC/185': 725,
    // FANUC America P-250iB data sheet, R365 keyhole:
    // https://www.fanucamerica.com/uploads/files/data-sheets/p250ib-datasheet.pdf
    'P-250iB/15': 365,
    // FANUC LRMateiD(E)-07c: https://www.fanuc.co.jp/en/product/catalog/pdf/robot/LRMateiD(E)-07c.pdf
    'LR Mate 200iD': 200
};

function cellReachLimits(fam) {
    const d=fam.dhMm;
    const published=CELL_FANUC_INNER_MM[fam.key];
    const forearm=Math.hypot(d.A3||0,d.D4);
    return {
        inner:published!=null?published:Math.round(d.A1+Math.abs(d.A2-forearm)+d.D6),
        outer:fam.reachMm,
        estimated:published==null
    };
}

/* One design-pixel scale for every object in both focused views. */
function cellReachScale(plan, fam) {
    return 0.168 * 1645 / fam.reachMm;
}

/* Convert the animated reference arm to the installed model's millimetres.
   Uniform conversion preserves the animated pose and the alignment of tool,
   workpiece, and fixture while giving every link the same drawing scale. */
function cellRobotGeometry(tel) {
    const fam=tel.fam||fanucFamilyFor(tel.prog);
    const factor=fam.reachMm/1645;
    const out=Object.assign({},tel.fk);
    for(const key of ['p0','p1','p2','p3','pw','tcp']){
        out[key]=tel.fk[key].map(v=>v*factor);
    }
    return out;
}

function drawCellReachFill(plan,x,y,fam) {
    const lim=cellReachLimits(fam),k=cellReachScale(plan,fam);
    const cx=x+(plan?62:74);
    const cy=y+(plan?110:238-ROBOT_DH.D1*fam.reachMm/1645*k);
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

function drawCellScaleBar(plan,x,y,w,h,fam) {
    const k=cellReachScale(plan,fam);
    const phone=phoneFontScale>0;
    const fontH=phone?PHONE_TYPE/phoneFontScale:10;
    ctx.save();
    ctx.setLineDash([]);
    ctx.font='600 10px '+MONO;
    ctx.textBaseline='middle';ctx.letterSpacing='0px';

    const choices=[50,100,200,250,500,1000];
    let mm=choices[0];
    for(const c of choices)if(c*k<=60)mm=c;
    const len=mm*k;
    let label='SCALE '+mm+' mm';
    const available=plan?w*.5:112;
    if(ctx.measureText(label).width+8>available)label=mm+' mm';
    const tw=ctx.measureText(label).width;

    const width=Math.max(len,tw)+8;
    const height=fontH+14;
    let left,top;
    if(plan){
        // Upper-left corner of the plan.
        left=x+16;
        top=y+(phone?6:9);
    }else{
        // Right side, outside the outer reach envelope.
        left=x+w-8-width;
        top=y+68;
    }
    const bx=left+(width-len)/2;
    const by=top+fontH+8;

    ctx.fillStyle='rgba(243,240,232,0.94)';
    ctx.fillRect(left,top,width,height);
    ctx.fillStyle=PAL.ink;
    ctx.textAlign='center';
    ctx.fillText(label,left+width/2,top+fontH/2+2);
    for(let i=0;i<2;i++){
        ctx.fillStyle=i?PAL.paper:PAL.ink;
        ctx.fillRect(bx+len*i/2,by-2,len/2,4);
    }
    ctx.strokeStyle=PAL.ink;ctx.lineWidth=.8;
    ctx.strokeRect(bx,by-2,len,4);
    ctx.restore();
}

/* Bounds of the station-specific artwork, excluding the identification tags. */
const CELL_PART_ART = {
    DOCK: [[-24,-5,24,5], [-24,-17,24,17]],
    KITT: [[-24,-12,24,11], [-23,-14,23,14]],
    ASRS: [[-24,-12,24,11], [-23,-14,23,14]],
    PRESS: [[-24,-8,24,7], [-24,-17,24,16]],
    CNC: [[-24,-10,24,10], [-20,-20,20,20]],
    LASER: [[-24,-12,24,9], [-24,-12,24,9]],
    WELD: [[-24,-13,24,10], [-24,-17,24,13]],
    ROBOT: [[-24,-8,24,7], [-24,-17,24,16]],
    GANTRY: [[-24,-8,24,7], [-24,-17,24,16]],
    ASSY: [[-24,-14,24,10], [-24,-10,24,10]],
    PAINT: [[-20,-22,20,16], [-24,-16,24,16]],
    VISION: [[-24,-11,24,8], [-24,-16,24,14]],
    METRO: [[-24,-11,24,8], [-24,-16,24,14]],
    TEST: [[-24,-12,24,9], [-24,-12,24,9]],
    PACK: [[-23,-16,23,14], [-23,-16,23,14]],
};
/* Fixture artwork: [elevation height, plan top, plan bottom]. */
const CELL_FIXTURE_ART = {
    DOCK: [70,-48,48],
    KITT: [78,-43,43],
    ASRS: [137,-88,88],
    PRESS: [145,-49,49],
    CNC: [132,-65,65],
    LASER: [126,-68,77],
    WELD: [132,-76,76],
    ROBOT: [68,-86,86],
    GANTRY: [140,-83,83],
    ASSY: [116,-76,76],
    PAINT: [151,-79,79],
    VISION: [137,-68,65],
    METRO: [138,-57,57],
    TEST: [111,-43,78],
    PACK: [68,-43,43],
};
function cellPhysicalDimensions(prog) {
    return Object.prototype.hasOwnProperty.call(CELL_PHYSICAL_MM, prog)
        ? CELL_PHYSICAL_MM[prog] : CELL_PHYSICAL_MM.ROBOT;
}

function cellFixtureTransform(prog, plan) {
    const key=Object.prototype.hasOwnProperty.call(CELL_PHYSICAL_MM,prog)?prog:'ROBOT';
    const physical=cellPhysicalDimensions(prog);
    const fam=fanucFamilyFor(prog);
    const k=cellReachScale(plan,fam);
    const [height,top,bottom]=CELL_FIXTURE_ART[key];
    /* Fixture width is shared by both views; the stored dimensions set height and depth. */
    const sx=physical.part.width*k/cellPartDimensions(key).width;
    if(plan){
        const sy=physical.fixture.depth*k/(bottom-top);
        return {sx,sy,offsetY:-(top+bottom)/2*sy};
    }
    return {sx,sy:physical.fixture.height*k/height,offsetY:0};
}

function cellSeatedPartPosition(cx,cy,prog,plan) {
    const t=cellFixtureTransform(prog,plan);
    if(plan){
        return [cx+(prog==='PACK'?-23*t.sx:0),cy+t.offsetY+(prog==='PACK'?-21*t.sy:0)];
    }
    const k=cellReachScale(false,fanucFamilyFor(prog));
    const support=cellDrawSpec(prog).seat+(prog==='DOCK'?9:0);
    return [cx+(prog==='PACK'?-17*t.sx:0),
        cy-support*t.sy-cellPhysicalDimensions(prog).part.height*k/2];
}

function cellHeldPartOffset(prog) {
    const k=cellReachScale(false,fanucFamilyFor(prog));
    return cellPhysicalDimensions(prog).part.height*k*.5*.55;
}

/* Fixed physical dimensions in millimeters for each station type. */
const CELL_PHYSICAL_MM = {
    DOCK: {part:{width:568,height:118,depth:402}, fixture:{height:828,depth:1301}},
    KITT: {part:{width:370,height:177,depth:216}, fixture:{height:602,depth:849}},
    ASRS: {part:{width:568,height:272,depth:331}, fixture:{height:1620,depth:2082}},
    PRESS: {part:{width:480,height:150,depth:330}, fixture:{height:1449,depth:1099}},
    CNC: {part:{width:370,height:154,depth:309}, fixture:{height:1018,depth:849}},
    LASER: {part:{width:370,height:162,depth:162}, fixture:{height:972,depth:849}},
    WELD: {part:{width:480,height:230,depth:300}, fixture:{height:1319,depth:1519}},
    ROBOT: {part:{width:370,height:116,depth:255}, fixture:{height:501,depth:1358}},
    GANTRY: {part:{width:480,height:150,depth:330}, fixture:{height:1399,depth:1758}},
    ASSY: {part:{width:370,height:185,depth:154}, fixture:{height:856,depth:849}},
    PAINT: {part:{width:506,height:400,depth:337}, fixture:{height:1591,depth:1665}},
    VISION: {part:{width:130,height:51,depth:81}, fixture:{height:356,depth:297}},
    METRO: {part:{width:130,height:51,depth:81}, fixture:{height:372,depth:297}},
    TEST: {part:{width:130,height:57,depth:57}, fixture:{height:300,depth:297}},
    PACK: {part:{width:544,height:355,depth:355}, fixture:{height:804,depth:1301}},
};

function drawCellAnnotations(view, x, y, w, h, tel, state, fixtureX, fixtureY, fixtureScale) {
    const plan=view==='plan';
    const ox=x+(plan?62:74), oy=y+(plan?110:238);
    const fam=tel.fam||fanucFamilyFor(tel.prog);
    const sc=cellReachScale(plan,fam);
    const cx=ox, cy=plan?oy:oy-ROBOT_DH.D1*fam.reachMm/1645*sc;
    const reach=cellReachLimits(fam);
    const outerMm=reach.outer,innerMm=reach.inner;
    const reachScale=sc;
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

    const physical=cellPhysicalDimensions(tel.prog);
    const physicalScale=cellReachScale(plan,fanucFamilyFor(tel.prog));
    const fixtureTransform=cellFixtureTransform(tel.prog,plan);
    const shownWidth=physical.part.width*physicalScale;
    const partHalf=(plan?physical.part.depth:physical.part.height)*physicalScale/2;
    const seated=cellSeatedPartPosition(fixtureX,plan?fixtureY:oy,tel.prog,plan);
    let partX=seated[0],partY=seated[1];
    if(state.held){
        const tcp=cellRobotGeometry(tel).tcp;
        if(plan){
            partX=ox+tcp[0]*sc;partY=oy-tcp[1]*sc;
        }else{
            partX=ox+Math.hypot(tcp[0],tcp[1])*sc;
            partY=oy-tcp[2]*sc+cellHeldPartOffset(tel.prog);
        }
    }

    const textWidth=text=>{
        ctx.save();ctx.font='600 10px '+MONO;
        const width=ctx.measureText(text).width;ctx.restore();return width;
    };
    const partLabel='PART '+physical.part.width+' × '+(plan?physical.part.depth:physical.part.height)+' mm';
    const innerLabel='INNER '+innerMm+' mm '+(reach.estimated?'ESTIMATED':'FANUC');
    const pLeft=Math.max(x+5,partX-shownWidth/2);
    const pRight=Math.min(x+w-5,partX+shownWidth/2);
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
        let ly=below?py+gap*.62+1:py-gap*.62-1;
        let lx=partX;
        const dimensionX=plan
            ? Math.min(x+w-24,fixtureX+70*fixtureTransform.sx)
            : Math.max(fixtureX+57*fixtureTransform.sx+14,x+322);
        const rightLimit=Math.min(x+w-6,dimensionX-5);
        lx=Math.max(x+6+labelW/2,Math.min(rightLimit-labelW/2,lx));
        if(!plan){
            const lh=phone?PHONE_TYPE/phoneFontScale+2:12;
            const clear=(cx,cy)=>cy-lh/2>=y+2&&cy+lh/2<=oy-1&&
                !cellJointLabels.some(o=>cx-labelW/2-2<o.x1&&cx+labelW/2+2>o.x0&&
                    cy-lh/2<o.y1&&cy+lh/2>o.y0);
            if(!clear(lx,ly)){
                const candidates=[
                    [lx,ly+lh+3],[lx,ly-lh-3],
                    [lx,partY+partHalf+8+lh],
                    [lx,partY-partHalf-8-lh],
                    [lx-labelW*.5,ly],[lx+labelW*.5,ly],
                    [lx,oy-lh/2-2],
                    [lx,ly+2*(lh+3)],[lx,ly-2*(lh+3)]
                ];
                for(const [candidateX,candidateY] of candidates){
                    const boundedX=Math.max(x+6+labelW/2,Math.min(rightLimit-labelW/2,candidateX));
                    if(clear(boundedX,candidateY)){
                        lx=boundedX;ly=candidateY;break;
                    }
                }
            }
        }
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
        cellAnnotation(innerLabel,x+8,innerLabelY,'left',PAL.ink);

        /* Fixture overall height, with the label outside the fixture */
        const fixtureTop=oy-physical.fixture.height*physicalScale;
        const fixtureRight=fixtureX+57*fixtureTransform.sx;
        const hx=Math.max(fixtureRight+14,x+322);
        const hLabel='FIX H '+physical.fixture.height+' mm';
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
        cellAnnotation(innerLabel,x+8,y+166,'left',PAL.ink);

        /* Reach dimension across the bottom of the plan */
        cellDimension(ox,y+h-12,ox+outer,y+h-12,'REACH '+outerMm+' mm');

        /* Fixture depth in plan; its height is dimensioned in elevation */
        const fx=Math.min(x+w-24,fixtureX+70*fixtureTransform.sx);
        const halfDepth=physical.fixture.depth*physicalScale/2;
        cellDimension(fx,fixtureY-halfDepth,fx,fixtureY+halfDepth,
            'FIX D '+physical.fixture.depth+' mm',{
                from:[fixtureX+54*fixtureTransform.sx,fixtureY-halfDepth,
                      fixtureX+54*fixtureTransform.sx,fixtureY+halfDepth],
                side:1
            });

        drawPartDimension();
    }
    drawCellScaleBar(plan,x,y,w,h,fam);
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

function drawCellTitleBlock(x,y,w,h,st,tel,viewName,wide,shared) {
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
        [[shared?'VIEWS':'VIEW',viewName]]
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
    ctx.strokeStyle=alert?PAL.fault:(tel.degraded?PAL.derate:PAL.ink);ctx.lineWidth=alert||tel.degraded?1.8:1.2;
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
    const sc = cellReachScale(false, tel.fam);
    const modelFactor = tel.fam.reachMm / 1645;
    const robotFk = cellRobotGeometry(tel);
    const physical = cellPhysicalDimensions(tel.prog);
    const projRZ = p => [ox + Math.hypot(p[0], p[1]) * sc, oy - p[2] * sc];
    const projTrailRZ = p => projRZ([p[0] * modelFactor, p[1] * modelFactor, p[2] * modelFactor]);

    const cellState = cellPartState(m, tel);
    const fixtureScale = 1.04;
    const fixtureX = ox + 1040 * modelFactor * sc;
    const [seatX, seatY] = cellSeatedPartPosition(fixtureX, oy, tel.prog, false);
    drawCellReachFill(false, ex, ey, tel.fam);
    drawCellFloor(fixtureX, oy, cellFixtureTransform(tel.prog, false).sx, tel.prog, cellState, 'elev', ex + 1, ex + ew - 1);
    drawCellRobotFootprint(ox, oy, 39 * (CELL_ROBOT_DRAW[tel.fam.key] || CELL_ROBOT_DRAW['M-710iC/50']).base, cellState, false);
    drawCellElevationFixture(fixtureX, oy, fixtureScale, tel.prog, cellState, 1.8, true);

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
        const [px, py] = projTrailRZ(pt);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    /* Start & end fixture path waypoints */
    if (tel.trail.length > 1) {
        const pS = projTrailRZ(tel.trail[0]);
        const pE = projTrailRZ(tel.trail[tel.trail.length - 1]);
        ctx.fillStyle = PAL.run;
        ctx.beginPath(); ctx.arc(pS[0], pS[1], 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PAL.slate;
        ctx.beginPath(); ctx.arc(pE[0], pE[1], 2.8, 0, Math.PI * 2); ctx.fill();
    }

    /* Hero Full-Anatomy Fanuc 6-Axis Articulated CAD Elevation with J1..J6 callouts */
    drawFanucArm({
        fk: robotFk,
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
    drawCellProcess(tel.prog, cellState, projRZ(robotFk.tcp), [seatX, seatY], fixtureScale, false);

    const tc = projRZ(robotFk.tcp);
    drawJointRings([
        projRZ(robotFk.p0), projRZ(robotFk.p2), projRZ(robotFk.p3),
        projRZ(robotFk.pw), tc,
    ], tel.down);
    if (cellState.held) {
        drawCellPart(tc[0], tc[1] + cellHeldPartOffset(tel.prog),
            40 * fixtureScale, tel.prog, cellState, 'elev', 1.8, true);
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
        const tcp = robotFk.tcp;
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
    const psc = sc;
    const projXY = p => [pcx + p[0] * psc, pcy - p[1] * psc];
    const projTrailXY = p => projXY([p[0] * modelFactor, p[1] * modelFactor]);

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
    const convX = pcx + 1040 * modelFactor * psc;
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

    const planScale = fixtureScale;
    drawCellReachFill(true, px0, py0, tel.fam);
    drawCellFloor(convX, pcy, cellFixtureTransform(tel.prog, true).sx, tel.prog, cellState, 'plan', undefined, undefined, true);
    const footprintStyle = CELL_ROBOT_DRAW[tel.fam.key] || CELL_ROBOT_DRAW['M-710iC/50'];
    drawCellRobotFootprint(pcx, pcy, 18 * footprintStyle.base + 7, cellState, true);
    drawCellPlanFixture(convX, pcy, planScale, tel.prog, cellState, 1.5, true);

    /* Velocity-coded process path projected to X-Y */
    ctx.strokeStyle = tel.working && !tel.down ? PAL.fanucSh : 'rgba(67,76,86,0.44)';
    ctx.lineWidth = tel.working && !tel.down ? 2.1 : 1.4;
    if (!tel.working) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    tel.trail.forEach((pt, idx) => {
        const [x, y] = projTrailXY(pt);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    /* Top-down Fanuc arm links (ochre/slate) + J1 turret yaw index + J6 flange spin cross */
    const robotStyle = CELL_ROBOT_DRAW[tel.fam.key] || CELL_ROBOT_DRAW['M-710iC/50'];
    const planBulk = robotStyle.bulk;
    const planBase = 18 * robotStyle.base;
    const q0 = projXY(robotFk.p0);
    const q2 = projXY(robotFk.p2);
    const q3 = projXY(robotFk.p3);
    const qw = projXY(robotFk.pw);
    const qt = projXY(robotFk.tcp);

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
    const planDetailAlpha = ctx.globalAlpha;
    ctx.globalAlpha = planDetailAlpha * .48;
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
    ctx.globalAlpha = planDetailAlpha;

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
        drawCellPart(qt[0], qt[1], 40 * planScale, tel.prog, cellState, 'plan', 1.5, true);
    }
    drawCellProcess(tel.prog, cellState, qt,
        cellSeatedPartPosition(convX, pcy, tel.prog, true), cellFixtureTransform(tel.prog, true).sx, true);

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
        drawCellPart(qt[0], qt[1], 40 * planScale, tel.prog, cellState, 'plan', 1.5, true);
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

