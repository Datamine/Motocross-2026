(() => {
const sources=new Map(),painted=new Map();
const TAU=Math.PI*2;
const bodyGrowth={bicycle:1.35,dirtbike:1.4,scooter:1.25,cruiser:1.55};
const bicycleLegs={
  hip:[495,469],knee:[744,566],ankle:[650,775],crank:[640,858],
  upper:[[437,424],[511,411],[586,438],[662,465],[750,503],[792,551],[796,582],[775,621],[731,629],[694,604],[637,578],[550,570],[481,548],[443,507]],
  lower:[[715,548],[788,568],[775,631],[734,679],[700,711],[700,752],[750,777],[781,790],[784,815],[752,827],[665,821],[597,793],[592,767],[607,715],[628,658],[657,608]]
};
function inside(x,y,polygon){
  let result=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [ax,ay]=polygon[i],[bx,by]=polygon[j];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)result=!result;
  }
  return result;
}
function bodyLayout(meta,width,height,ratio,kind){
  const growth=bodyGrowth[kind]||1.35,cut=(meta.rear[1]-meta.radius*1.05)*ratio,padX=Math.ceil(width*.2),padY=Math.ceil(cut*(growth-1));
  return {growth,cut,padX,padY,width:width+padX*2,height:height+padY,pivot:(meta.rear[0]+meta.front[0])/2*ratio,radius:meta.radius*ratio};
}
function rowScale(y,layout){
  const t=Math.max(0,Math.min(1,(layout.cut-y)/(layout.radius*1.4)));
  return 1+(layout.growth-1)*t*t*(3-2*t);
}
function growPoint(x,y,layout){
  return [layout.padX+layout.pivot+(x-layout.pivot)*rowScale(y,layout),layout.padY+layout.cut+(y-layout.cut)*(y<layout.cut?layout.growth:1)];
}
function rgbToHsl(r,g,b){
  r/=255;g/=255;b/=255;const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;
  if(!d)return [0,0,l];
  const s=d/(1-Math.abs(2*l-1));let h=max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4;
  return [h*60,s,l];
}
function hslToRgb(h,s,l){
  const a=s*Math.min(l,1-l),f=n=>{const k=(n+h/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1))));};
  return [f(0),f(8),f(4)];
}
function palettePixel(r,g,b,a,look){
  // Generated surfaces use four separate paint hues. Low-alpha decorative
  // spill is discarded; neutral metal, tyres, goggles and gloves stay intact.
  if(a<230)return [0,0,0,0];
  const [h,s,l]=rgbToHsl(r,g,b);
  const part=s>.24&&l>.06?(h>=165&&h<235?'helmet':h>=275&&h<345?'top':h>=65&&h<165?'pants':h<65||h>=345?'bike':null):null;
  if(!part)return [r,g,b,255];
  const color=look[part],[th,ts,tl]=typeof color==='string'?rgbToHsl(...[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))):color;
  const light=l+(tl-.5)*(1-Math.abs(2*l-1));
  return [...hslToRgb(th,ts,light),255];
}
function sourceFor(kind){
  if(sources.has(kind))return sources.get(kind);
  const meta=globalThis.DustlineRiderArt?.[kind];
  if(!meta||typeof Image==='undefined'||typeof document==='undefined')return null;
  const entry={meta,ready:false,failed:false};sources.set(kind,entry);
  const image=new Image();entry.image=image;image.decoding='async';
  image.onload=()=>{
    try{
      const canvas=document.createElement('canvas');canvas.width=768;canvas.height=Math.round(768*image.naturalHeight/image.naturalWidth);
      const p=canvas.getContext('2d',{willReadFrequently:true});p.drawImage(image,0,0,canvas.width,canvas.height);
      const pixels=p.getImageData(0,0,canvas.width,canvas.height);
      if(!pixels?.data)throw new Error('Pixel data unavailable');
      entry.width=canvas.width;entry.height=canvas.height;entry.pixels=pixels.data;
      entry.ratio=canvas.width/image.naturalWidth;entry.ready=true;
      if(entry.pendingLook){paintedFor(entry,entry.pendingLook);delete entry.pendingLook;}
    }catch{entry.failed=true;}
  };
  image.onerror=()=>{entry.failed=true;};image.src=meta.src;return entry;
}
function paintedFor(entry,look){
  const key=[look.vehicle,look.helmet,look.top,look.pants,look.bike].join(':');
  if(painted.has(key)){const cached=painted.get(key);painted.delete(key);painted.set(key,cached);return cached;}
  const canvas=document.createElement('canvas');canvas.width=entry.width;canvas.height=entry.height;
  const p=canvas.getContext('2d'),pixels=p.createImageData(canvas.width,canvas.height),data=pixels.data;
  const palette=Object.fromEntries(['helmet','top','pants','bike'].map(part=>[part,rgbToHsl(...[1,3,5].map(i=>parseInt(look[part].slice(i,i+2),16)))]));
  for(let i=0;i<data.length;i+=4){
    const rgba=palettePixel(...entry.pixels.subarray(i,i+4),palette);
    data[i]=rgba[0];data[i+1]=rgba[1];data[i+2]=rgba[2];data[i+3]=rgba[3];
  }
  let legs=null;
  if(look.vehicle==='bicycle'){
    legs={};
    for(const part of ['upper','lower']){
      const layer=document.createElement('canvas');layer.width=canvas.width;layer.height=canvas.height;
      const lp=layer.getContext('2d'),lpixels=lp.createImageData(layer.width,layer.height);
      for(let yy=200;yy<Math.min(layer.height,430);yy++)for(let xx=210;xx<Math.min(layer.width,410);xx++){
        if(!inside(xx/entry.ratio,yy/entry.ratio,bicycleLegs[part]))continue;
        const i=(yy*layer.width+xx)*4;lpixels.data.set(data.subarray(i,i+4),i);
      }
      lp.putImageData(lpixels,0,0);legs[part]=layer;
    }
    for(let yy=200;yy<Math.min(canvas.height,430);yy++)for(let xx=210;xx<Math.min(canvas.width,410);xx++){
      if(inside(xx/entry.ratio,yy/entry.ratio,bicycleLegs.upper)||inside(xx/entry.ratio,yy/entry.ratio,bicycleLegs.lower))data[(yy*canvas.width+xx)*4+3]=0;
    }
  }
  p.putImageData(pixels,0,0);
  // Separate the open wheel centres from the illustration. Real spokes can
  // then turn without rotating painted frame tubes, brake calipers or forks.
  const layout=bodyLayout(entry.meta,canvas.width,canvas.height,entry.ratio,look.vehicle);
  const body=document.createElement('canvas');body.width=layout.width;body.height=layout.height;
  const bp=body.getContext('2d'),bodyPixels=bp.createImageData(body.width,body.height);
  // Enlarge the upper artwork smoothly, while every pixel at wheel height
  // remains in place. The head and shoulders grow equally in both axes.
  for(let yy=0;yy<body.height;yy++){
    const dy=yy-layout.padY,sy=layout.cut+(dy-layout.cut)/(dy<layout.cut?layout.growth:1);
    if(sy<0||sy>=canvas.height)continue;
    const stretch=rowScale(sy,layout),iy=Math.floor(sy);
    for(let xx=0;xx<body.width;xx++){
      const sx=layout.pivot+(xx-layout.padX-layout.pivot)/stretch;
      if(sx<0||sx>=canvas.width)continue;
      const from=(iy*canvas.width+Math.floor(sx))*4,to=(yy*body.width+xx)*4;
      bodyPixels.data.set(data.subarray(from,from+4),to);
    }
  }
  for(const [cx,cy] of [entry.meta.rear,entry.meta.front]){
    const x=cx*entry.ratio+layout.padX,y=cy*entry.ratio+layout.padY,r=entry.meta.radius*entry.ratio*.73;
    for(let yy=Math.max(0,Math.floor(y-r));yy<Math.min(body.height,y+r);yy++)for(let xx=Math.max(0,Math.floor(x-r));xx<Math.min(body.width,x+r);xx++){
      if((xx-x)**2+(yy-y)**2<r*r)bodyPixels.data[(yy*body.width+xx)*4+3]=0;
    }
  }
  bp.putImageData(bodyPixels,0,0);const result={image:canvas,body,layout,legs};painted.set(key,result);
  while(painted.size>12)painted.delete(painted.keys().next().value);
  return result;
}
function drawLeg(ctx,layer,a,b,start,end,unit,ratio){
  const dx=end[0]-start[0],dy=end[1]-start[1],sourceLength=Math.hypot(dx,dy)*ratio;
  ctx.save();ctx.translate(...a);ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));
  ctx.scale(Math.hypot(b[0]-a[0],b[1]-a[1])/sourceLength,unit/ratio*1.12);ctx.rotate(-Math.atan2(dy,dx));
  ctx.drawImage(layer,-start[0]*ratio,-start[1]*ratio,layer.width,layer.height);ctx.restore();
}
function bicyclePose(art,entry,unit,cy,phase){
  const point=source=>{const [x,y]=growPoint(source[0]*entry.ratio,source[1]*entry.ratio,art.layout);return [-37+(x-art.layout.padX-entry.meta.rear[0]*entry.ratio)/entry.ratio*unit,cy+(y-art.layout.padY-entry.meta.rear[1]*entry.ratio)/entry.ratio*unit];};
  const hip=point(bicycleLegs.hip),crank=point(bicycleLegs.crank),leg=offset=>{
    const angle=phase+offset,foot=[crank[0]+9*Math.cos(angle),crank[1]+9*Math.sin(angle)],dx=foot[0]-hip[0],dy=foot[1]-hip[1],distance=Math.hypot(dx,dy),length=30;
    const bend=Math.sqrt(Math.max(0,length*length-distance*distance/4));
    return {hip,foot,knee:[(hip[0]+foot[0])/2+dy/distance*bend,(hip[1]+foot[1])/2-dx/distance*bend]};
  };
  return {near:leg(0),far:leg(Math.PI),crank};
}
function prepare(look){
  const entry=sourceFor(look.vehicle);if(!entry||entry.failed)return false;
  if(!entry.ready){entry.pendingLook={...look};return false;}
  paintedFor(entry,look);return true;
}
function draw(ctx,ride,look){
  const entry=sourceFor(look.vehicle);if(!entry?.ready||entry.failed)return false;
  const art=paintedFor(entry,look),image=art.image,m=entry.meta,unit=74/(m.front[0]-m.rear[0]);
  const radius=m.radius*unit,cy=20-radius,x=-37-m.rear[0]*unit,y=cy-m.rear[1]*unit;
  const width=image.width/entry.ratio*unit,height=image.height/entry.ratio*unit;
  const wheelPaint=look.wheels||'#94a2ac';
  const pose=art.legs?bicyclePose(art,entry,unit,cy,(ride.wheelSpin||0)*.55):null;
  const leg=(p,far=false)=>{
    ctx.save();if(far)ctx.filter='brightness(.72)';
    drawLeg(ctx,art.legs.upper,p.hip,p.knee,bicycleLegs.hip,bicycleLegs.knee,unit,entry.ratio);
    drawLeg(ctx,art.legs.lower,p.knee,p.foot,bicycleLegs.knee,bicycleLegs.ankle,unit,entry.ratio);ctx.restore();
  };
  ctx.save();ctx.translate(ride.x,ride.y);ctx.rotate(ride.angle);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  for(const wx of [-37,37]){
    ctx.save();ctx.translate(wx,cy);ctx.rotate(ride.wheelSpin||0);
    const r=radius*.74,spokes=look.vehicle==='cruiser'?5:16;
    if(look.vehicle==='scooter'){
      ctx.beginPath();ctx.ellipse(0,0,r,r,0,0,TAU);ctx.fillStyle=wheelPaint;ctx.fill();
      ctx.beginPath();ctx.ellipse(0,0,r*.80,r*.80,0,0,TAU);ctx.fillStyle=wheelPaint;ctx.fill();ctx.fillStyle='#00000033';ctx.fill();
      ctx.strokeStyle='#d1d7d8';ctx.lineWidth=.7;ctx.stroke();
      for(let i=0;i<5;i++){const a=i*TAU/5;ctx.beginPath();ctx.ellipse(Math.cos(a)*r*.59,Math.sin(a)*r*.59,.7,.7,0,0,TAU);ctx.fillStyle='#26343c';ctx.fill();}
    }else{
      ctx.beginPath();
      for(let i=0;i<spokes;i++){
        const a=i*TAU/spokes;ctx.moveTo(Math.cos(a+.6)*2,Math.sin(a+.6)*2);ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);
      }
      ctx.strokeStyle=wheelPaint;ctx.lineWidth=look.vehicle==='cruiser'?1.6:.5;ctx.stroke();
    }
    ctx.beginPath();ctx.ellipse(0,0,r*.34,r*.34,0,0,TAU);ctx.strokeStyle='#849095';ctx.lineWidth=1.2;ctx.stroke();
    ctx.beginPath();ctx.ellipse(0,0,1.8,1.8,0,0,TAU);ctx.fillStyle='#bbc4c9';ctx.fill();ctx.restore();
  }
  if(pose){
    leg(pose.far,true);
    // Complete the frame hidden by the original static leg artwork.
    const frame=[[-37,cy],[-24,-26],[22,-27],[37,cy]],crank=pose.crank;
    ctx.beginPath();ctx.moveTo(...frame[0]);ctx.lineTo(...frame[1]);ctx.lineTo(...crank);ctx.lineTo(...frame[0]);ctx.moveTo(...frame[1]);ctx.lineTo(...frame[2]);ctx.lineTo(...crank);
    ctx.strokeStyle=look.bike;ctx.lineWidth=2.8;ctx.lineJoin='round';ctx.stroke();
    ctx.beginPath();ctx.ellipse(...crank,5.5,5.5,0,0,TAU);ctx.fillStyle='#69767c';ctx.fill();
  }
  const pixelUnit=unit/entry.ratio;
  ctx.drawImage(art.body,x-art.layout.padX*pixelUnit,y-art.layout.padY*pixelUnit,art.body.width*pixelUnit,art.body.height*pixelUnit);
  // Paint the rims over the illustration, then restore the fork and frame
  // hardware below. Tyres retain their dark tread and their existing shape.
  for(const wx of [-37,37]){
    ctx.beginPath();ctx.ellipse(wx,cy,radius*.76,radius*.76,0,0,TAU);
    ctx.strokeStyle=wheelPaint;ctx.lineWidth=Math.max(.8,radius*.085);ctx.stroke();
  }
  // Restore fixed hardware over the spokes, so frame and fork geometry never
  // spins with the tyre. Every mask is local to its own illustrated wheel.
  for(const [index,wx] of [-37,37].entries()){
    ctx.save();ctx.beginPath();
    if(index===1){
      ctx.moveTo(wx-radius*.9,cy-radius*1.03);ctx.lineTo(wx+radius*.15,cy-radius*.9);ctx.lineTo(wx+radius*.2,cy+radius*.23);ctx.lineTo(wx-radius*.34,cy+radius*.23);
    }else{
      ctx.moveTo(wx-radius*.18,cy-radius*.3);ctx.lineTo(wx+radius*1.1,cy-radius*.96);ctx.lineTo(wx+radius*1.3,cy+radius*.65);ctx.lineTo(wx-radius*.18,cy+radius*.65);
    }
    ctx.closePath();ctx.clip();ctx.drawImage(image,x,y,width,height);ctx.restore();
  }
  if(pose){
    ctx.beginPath();ctx.moveTo(...pose.far.foot);ctx.lineTo(...pose.crank);ctx.lineTo(...pose.near.foot);ctx.strokeStyle='#c5cdd0';ctx.lineWidth=1.6;ctx.stroke();
    leg(pose.near);
    for(const p of [pose.far,pose.near]){ctx.beginPath();ctx.moveTo(p.foot[0]-3,p.foot[1]+1);ctx.lineTo(p.foot[0]+4,p.foot[1]+1);ctx.strokeStyle='#26343b';ctx.lineWidth=1.8;ctx.stroke();}
  }
  ctx.restore();return true;
}
globalThis.DustlineSprites={draw,prepare,palettePixel,bodyLayout,growPoint};
})();
