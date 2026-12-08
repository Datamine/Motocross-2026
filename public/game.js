(() => {
const {Ride,RideView,Camera,backdropFrame,TRACKS,terrain,surface,edgeRadius,clamp,TAU,inGap,lavaLevel}=globalThis.DustlineEngine;
const {VEHICLES,DEFAULT_APPEARANCE,normalizeAppearance,loadAppearance,saveAppearance,drawRider,prepareRider}=globalThis.DustlineRider;
const $=id=>document.getElementById(id),canvas=$('game'),ctx=canvas.getContext('2d');
let W=0,H=0,scale=1,viewW=1280,viewH=720,dpr=1;
let trackIndex=0,ride=new Ride(),state='intro',keys={},cameraX=0,cameraY=-26;
const rideView=new RideView(ride);
let visualRide=rideView.sample(1);
const viewCamera=new Camera();
let particles=[],lastTime=0,accumulator=0,toastTime=0,modalReturn='riding';
let modalOpener,modalKind=null;
let vehiclePreviewDirty=true;
let appearance={...DEFAULT_APPEARANCE};try{appearance=loadAppearance(localStorage);}catch{}
for(const vehicle of VEHICLES)prepareRider({...appearance,vehicle:vehicle.id});
let records={};try{records=JSON.parse(localStorage.getItem('dustline-records-v3')||'{}');}catch{}
const rand=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const scoreText=n=>String(n).padStart(5,'0');
const backgroundImages=new Map();
const backgroundWork=[];let backgroundWorkScheduled=false,trackPreviewsDirty=true;
function queueBackgroundWork(work){backgroundWork.push(work);scheduleBackgroundWork();}
function scheduleBackgroundWork(){
  if(backgroundWorkScheduled||!backgroundWork.length)return;
  backgroundWorkScheduled=true;
  const run=()=>{
    try{backgroundWork.shift()();}
    finally{backgroundWorkScheduled=false;scheduleBackgroundWork();}
  };
  if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:250});
  else setTimeout(run,24);
}
function loadGraphic(image,src,ready,failed=()=>{},priority='low'){
  image.decoding='async';image.fetchPriority=priority;let settled=false;
  const finish=()=>{if(settled)return;settled=true;image.onload=image.onerror=null;ready(image);};
  const fail=()=>{if(settled)return;settled=true;image.onload=image.onerror=null;failed();};
  image.onload=()=>{if(typeof image.decode==='function')image.decode().then(finish,fail);else finish();};
  image.onerror=fail;image.src=src;
}
const backgroundMistStrength={desert:.38,meadow:.82,park:.90,alpine:.82,volcano:.82,city:.80,rift:.07,space:0};
const groundTextures=new Map();
const desertGround={image:null,pattern:null};
function loadDesertGround(priority){
  if(desertGround.image){if(priority==='high')desertGround.image.fetchPriority=priority;return;}
  const image=new Image();desertGround.image=image;
  loadGraphic(image,'assets/desert/sandstone-ground-v1.png',()=>{
    const tile=document.createElement('canvas');tile.width=tile.height=1024;
    tile.getContext('2d').drawImage(image,0,0,1024,1024);
    desertGround.pattern=ctx.createPattern(tile,'repeat');
    if(desertGround.pattern)groundTextures.set('desert',desertGround.pattern);
  },()=>{desertGround.pattern=null;},priority);
}
const cityAssets=new Map();
const cityPropHeights={'hvac':82,'water-tank':130,'satellite-dish':124,'solar-array':108};
function loadCityAssets(priority){
  if(cityAssets.size){if(priority==='high')for(const entry of cityAssets.values())if(entry.image)entry.image.fetchPriority=priority;return;}
  for(const id of ['facade-brick','facade-glass','roof-material','hvac','water-tank','satellite-dish','solar-array']){
    // Feet anchors account for transparent padding in the generated sprites.
    const foot={'hvac':905/1024,'water-tank':1424/1448,'satellite-dish':988/1024,'solar-array':742/1024}[id]||1;
    const entry={image:new Image(),ready:false,pattern:null,foot};cityAssets.set(id,entry);
    loadGraphic(entry.image,`assets/city/${id}-v1.png`,()=>{
      entry.ready=true;
      if(id.startsWith('facade')||id==='roof-material'){
        const tile=document.createElement('canvas');tile.width=tile.height=id==='roof-material'?256:384;
        tile.getContext('2d').drawImage(entry.image,0,0,tile.width,tile.height);entry.pattern=ctx.createPattern(tile,'repeat');
        entry.image=null;
      }
    },()=>{entry.ready=false;},priority);
  }
}
const meteor={image:null,ready:false,start:null,done:false};
function loadMeteor(priority){
  if(meteor.image){if(priority==='high')meteor.image.fetchPriority=priority;return;}
  meteor.image=new Image();
  loadGraphic(meteor.image,'assets/effects/shooting-star-v1.png',()=>{meteor.ready=true;},()=>{meteor.ready=false;},priority);
}
function composeBackdrop(track,images){
  const height=Math.min(...images.map(image=>image.naturalHeight)),overlap=Math.round(height*.10);
  const widths=images.map(image=>Math.round(image.naturalWidth*height/image.naturalHeight));
  const canvas=document.createElement('canvas');canvas.width=widths.reduce((a,b)=>a+b,0)-overlap*(images.length-1);canvas.height=height;canvas.dataset.backdrop=track.id;
  const paint=canvas.getContext('2d');let x=0;
  images.forEach((image,index)=>{
    if(index===0)paint.drawImage(image,x,0,widths[index],height);
    else{
      const panel=document.createElement('canvas');panel.width=widths[index];panel.height=height;
      const p=panel.getContext('2d');p.drawImage(image,0,0,panel.width,panel.height);
      p.globalCompositeOperation='destination-in';
      const fade=p.createLinearGradient(0,0,overlap,0);fade.addColorStop(0,'#00000000');fade.addColorStop(1,'#000000');
      p.fillStyle=fade;p.fillRect(0,0,panel.width,panel.height);
      paint.drawImage(panel,x,0,panel.width,panel.height);
    }
    x+=widths[index]-overlap;
  });
  return canvas;
}
function makeTrackPreview(image){
  const canvas=document.createElement('canvas');canvas.width=360;canvas.height=120;
  const ratio=Math.max(canvas.width/image.naturalWidth,canvas.height/image.naturalHeight);
  canvas.getContext('2d').drawImage(image,(canvas.width-image.naturalWidth*ratio)/2,(canvas.height-image.naturalHeight*ratio)/2,image.naturalWidth*ratio,image.naturalHeight*ratio);
  return canvas;
}
function finishBackdrop(track,entry){
  if(entry.ready||entry.loaded.size!==track.backgroundPanels.length)return;
  entry.canvas=composeBackdrop(track,entry.images);entry.ready=true;
  // Keep the prepared panorama and tiny preview, not three extra decoded panels.
  entry.images=[];
}
function loadBackdrop(track,priority='high'){
  if(track.id==='desert')loadDesertGround(priority);
  if(track.id==='city')loadCityAssets(priority);
  if(track.id==='space')loadMeteor(priority);
  if(backgroundImages.has(track.id)){
    const entry=backgroundImages.get(track.id);
    if(priority==='high'){
      for(const image of entry.images)image.fetchPriority=priority;
      finishBackdrop(track,entry);
    }
    return;
  }
  const entry={images:[],loaded:new Set(),canvas:null,preview:null,ready:false};backgroundImages.set(track.id,entry);
  // Create the complete list before starting loads, including synchronous cache hits.
  entry.images=track.backgroundPanels.map(()=>new Image());
  for(const [index,image] of entry.images.entries()){
    loadGraphic(image,track.backgroundPanels[index],()=>{
      if(index===1){entry.preview=makeTrackPreview(image);entry.preview.dataset.terrainPreview=track.id;trackPreviewsDirty=true;}
      entry.loaded.add(index);
      if(entry.loaded.size===entry.images.length){
        if(track===ride.track)finishBackdrop(track,entry);
        else queueBackgroundWork(()=>finishBackdrop(track,entry));
      }
    },()=>{entry.ready=false;},priority);
  }
}
function preloadAllGraphics(){
  for(const track of TRACKS)if(track!==ride.track)queueBackgroundWork(()=>loadBackdrop(track,'low'));
  for(const track of TRACKS)if(['meadow','park','alpine','volcano'].includes(track.id))queueBackgroundWork(()=>groundTexture(track));
}
function panorama(now){
  const entry=backgroundImages.get(ride.track.id);if(!entry?.ready)return false;
  const image=entry.canvas,progress=(ride.x-180)/(ride.track.length-180);
  const f=backdropFrame(image.width,image.height,W,H,progress,-cameraY*viewCamera.baseScale*.018,ride.track.id==='rift'?1.2:1);
  // The painting pans through 30% of the screen over one run, with no repeats.
  ctx.drawImage(image,f.x,f.y,f.width,f.height);atmosphere(now);return true;
}
function atmosphere(now){
  const id=ride.track.id;
  if(id==='space'){shootingStar();return;}
  if(!['meadow','alpine','volcano','city'].includes(id))return;
  ctx.save();
  const count=id==='city'?25:16;
  for(let i=0;i<count;i++){
    const wind=id==='alpine'?14:id==='volcano'?-10:6;
    const x=((rand(i+320)*W+now*wind)%(W+20)+W+20)%(W+20)-10;
    const speed=id==='city'?105:id==='volcano'?-24:id==='alpine'?18:4;
    const y=((rand(i+450)*H+now*speed)%(H+20)+H+20)%(H+20)-10;
    if(id==='city')stroke([[x,y],[x-3,y+13]],'#c6dff930',.7);
    else{
      ctx.globalAlpha=.3;
      ellipse(x,y,id==='alpine'?1.8:1.3,id==='alpine'?1.8:1.3,id==='volcano'?'#ffb775':id==='meadow'?'#fbefab':'#f0ecff');
    }
  }
  ctx.restore();
}
function backgroundMist(){
  const strength=backgroundMistStrength[ride.track.id]||0;if(!strength)return;
  // Keep the haze fixed to the viewport: terrain and camera height must not
  // change its density. Only the upper sky stays clear of the stronger mist.
  const mist=ctx.createLinearGradient(0,H*.10,0,H*.82);
  mist.addColorStop(0,'#ffffff00');mist.addColorStop(.30,'#ffffff33');
  mist.addColorStop(.65,'#ffffffb8');mist.addColorStop(1,'#ffffff');
  ctx.save();ctx.globalAlpha=strength;ctx.fillStyle=mist;ctx.fillRect(0,0,W,H);ctx.restore();
}
function updateCamera(dt=0,snap=false){
  if(snap)visualRide=rideView.reset(ride);
  const frame=viewCamera.update(visualRide,dt,{snap});
  cameraX=frame.x;cameraY=frame.y;scale=frame.scale;viewW=frame.viewW;viewH=frame.viewH;
}
function resize(){const r=canvas.getBoundingClientRect();if(W!==r.width||H!==r.height)releaseControls();W=r.width;H=r.height;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);viewCamera.resize(W,H);updateCamera(0,true);}
new ResizeObserver(resize).observe(canvas);
function stroke(points,color,width=2){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
function polygon(points,color){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=color;ctx.fill();}
function ellipse(x,y,rx,ry,color){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.fillStyle=color;ctx.fill();}
function background(now){
  const t=ride.track,id=t.id,g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,t.sky[0]);g.addColorStop(1,t.sky[1]);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  if(panorama(now))return;
  if(id==='space'){shootingStar();return;}
  if(id==='rift')return;
  if(t.dark){for(let i=0;i<65;i++){ctx.globalAlpha=.2+rand(i)*.6;ellipse(rand(i+30)*W,rand(i+71)*H*.65,scale,scale,'#f4d8ee');}ctx.globalAlpha=1;}
  const sunX=W*.76-cameraX*.012*scale,sunY=H*.24;
  ellipse(sunX,sunY,(t.dark?31:52)*scale,(t.dark?31:52)*scale,t.dark?'#f5d5da':'#fbefc1');
  if(id==='city'){citySky();return;}
  for(let i=0;i<5;i++){const x=(((i*410-cameraX*.035)%(viewW+600)+viewW+600)%(viewW+600)-180)*scale;ctx.globalAlpha=.3;ellipse(x,(105+rand(i+7)*100)*scale,65*scale,6*scale,'#fff4de');}ctx.globalAlpha=1;
  t.mountains.forEach((c,i)=>landscape(c,H*(.46+i*.12),.07+i*.1,380+i*130,80+i*45,id));
  if(id==='volcano'){
    const x=W*.62-cameraX*.03*scale,y=H*.4;
    for(let i=0;i<6;i++)ellipse(x-i*9*scale,y-(55+i*16)*scale,(21+i*6)*scale,17*scale,'#6c57622a');
    stroke([[x-50*scale,y+120*scale],[x,y],[x+65*scale,y+120*scale]],'#f18f63',3*scale);
    for(let i=0;i<18;i++){const x=(rand(i+42)*W+now*(5+rand(i)*7))%W,y=H-((now*15+i*43)%(H*.7));ellipse(x,y,1.3*scale,1.3*scale,'#ffae7999');}
  }
  if(id==='park')stadium();
}
function landscape(color,base,parallax,width,height,id){
  ctx.beginPath();ctx.moveTo(0,H);const shift=cameraX*parallax*scale,sw=width*scale;
  for(let i=Math.floor(shift/sw)-2;i<Math.ceil((W+shift)/sw)+2;i++){
    const x=i*sw-shift,h=height*(.7+rand(i+height)*.5)*scale;
    if(id==='meadow'||id==='park'){ctx.lineTo(x,base);ctx.bezierCurveTo(x+sw*.22,base-h,x+sw*.7,base-h,x+sw,base);}
    else if(id==='alpine'||id==='volcano'){ctx.lineTo(x,base);ctx.lineTo(x+sw*.42,base-h*1.8);ctx.lineTo(x+sw*.59,base-h*.9);ctx.lineTo(x+sw*.72,base-h*1.4);ctx.lineTo(x+sw,base);}
    else{ctx.lineTo(x,base);ctx.lineTo(x+sw*.17,base-h*.3);ctx.lineTo(x+sw*.3,base-h);ctx.lineTo(x+sw*.53,base-h);ctx.lineTo(x+sw*.65,base-h*.3);ctx.lineTo(x+sw,base);}
  }ctx.lineTo(W,H);ctx.closePath();ctx.fillStyle=color;ctx.fill();
  if(id==='alpine')for(let i=Math.floor(shift/sw)-2;i<Math.ceil((W+shift)/sw)+2;i++){const x=i*sw-shift,h=height*(.7+rand(i+height)*.5)*scale;polygon([[x+sw*.42,base-h*1.8],[x+sw*.32,base-h*1.38],[x+sw*.41,base-h*1.45],[x+sw*.48,base-h*1.32],[x+sw*.51,base-h*1.34]],'#edf1e9bb');}
}
function citySky(){
  for(let layer=0;layer<3;layer++){
    const width=(85+layer*25)*scale,shift=cameraX*(.06+layer*.1)*scale,base=H*(.74+layer*.1);
    for(let i=Math.floor(shift/width)-1;i<(W+shift)/width+1;i++){
      const x=i*width-shift,height=(90+rand(i+layer*19)*220)*scale;ctx.fillStyle=ride.track.mountains[layer];ctx.fillRect(x,base-height,width-5*scale,H);
      if(i%3===0)stroke([[x+width*.45,base-height],[x+width*.45,base-height-35*scale]],'#968ba4',scale);
      for(let row=0;row<6;row++)for(let col=0;col<4;col++)if(rand(i*12+row*4+col+layer)>.4){ctx.fillStyle=col%2?'#efb6a13d':'#8bd2d249';ctx.fillRect(x+(col*17+12)*scale,base-height+(row*22+18)*scale,5*scale,9*scale);}
    }
  }
}
function stadium(){
  const shift=cameraX*.15*scale;
  for(let i=Math.floor(shift/(700*scale))-1;i<(W+shift)/(700*scale)+1;i++){
    const x=i*700*scale-shift,y=H*.58;
    polygon([[x,y],[x+210*scale,y],[x+255*scale,y+95*scale],[x-20*scale,y+95*scale]],'#7d8e7d');
    for(let row=0;row<5;row++){stroke([[x,y+row*17*scale],[x+225*scale,y+row*17*scale]],'#e4d3b866',3*scale);for(let j=0;j<18;j++)ellipse(x+(j*12+3)*scale,y+(row*17-3)*scale,2.7*scale,4*scale,['#b96745','#d7bc7e','#486361'][j%3]);}
    stroke([[x+310*scale,y+100*scale],[x+310*scale,y-150*scale]],'#6d827c',4*scale);ctx.fillStyle='#e7e5cd';ctx.fillRect(x+289*scale,y-155*scale,43*scale,13*scale);
  }
}
function shootingStar(){
  if(!meteor.ready||meteor.done)return;
  if(meteor.start===null){
    if(state!=='riding'||(ride.x-180)/(ride.track.length-180)<.38)return;
    meteor.start=ride.time;
  }
  // One generated sprite per run, timed on the riding clock so pausing also
  // pauses its flight. Recovery keeps the one-shot state; a new run resets it.
  const t=(ride.time-meteor.start)/1.6;
  if(t>=1){meteor.done=true;return;}
  const width=Math.min(W*.31,400),height=width*meteor.image.naturalHeight/meteor.image.naturalWidth;
  ctx.save();ctx.globalAlpha=Math.pow(Math.sin(Math.PI*clamp(t,0,1)),.65);
  ctx.translate(W*(.12+.68*t),H*(.13+.22*t));ctx.rotate(Math.atan2(H*.22,W*.68));
  ctx.drawImage(meteor.image,-width*.82,-height*.5,width,height);ctx.restore();
}
function solidSegments(){
  let start=cameraX-40;const end=cameraX+viewW+40,result=[];
  for(const [a,b] of ride.track.gaps){if(b<=start)continue;if(a>=end)break;if(a>start)result.push([start,Math.min(a,end)]);start=Math.max(start,b);}
  if(start<end)result.push([start,end]);return result;
}
function cliffBottom(){return Math.max(cameraY+viewH+500,terrain(ride.track,ride.x)+1200);}
function gapBoundary(x,side){return ride.track.gaps.some(g=>g[side]===x);}
function roadSamples(a,b){
  const r=edgeRadius(ride.track),left=gapBoundary(a,1),right=gapBoundary(b,0),samples=[a];
  for(let x=a;x<b;){
    const near=(left&&x<a+r)||(right&&x>=b-r),limit=right&&x<b-r?b-r:b;
    x=Math.min(b,limit,x+(near?1:4));samples.push(x);
  }
  return samples;
}
function traceSurface(a,b,offset=0,cliffs=false){
  const height=x=>(surface(ride.track,x)??terrain(ride.track,x))+offset;
  const left=cliffs&&gapBoundary(a,1),right=cliffs&&gapBoundary(b,0);
  ctx.moveTo(a,left?cliffBottom():height(a));if(left)ctx.lineTo(a,height(a));
  for(const x of roadSamples(a,b))if(x>a)ctx.lineTo(x,height(x));
  if(right)ctx.lineTo(b,cliffBottom());
}
function groundPath(offset=0){
  const natural=ride.track.id!=='city';
  ctx.beginPath();for(const [a,b] of solidSegments()){
    traceSurface(a,b,offset,natural);const bottom=cliffBottom();ctx.lineTo(b,bottom);ctx.lineTo(a,bottom);ctx.closePath();
  }
}
function rainbowPath(){
  ctx.beginPath();
  for(const [a,b] of solidSegments()){
    const samples=roadSamples(a,b),top=x=>surface(ride.track,x)??terrain(ride.track,x);
    ctx.moveTo(a,top(a));for(const x of samples)if(x>a)ctx.lineTo(x,top(x));
    // Mirroring the rounded upper lip around the ribbon's center gives each
    // exposed end a smooth semicircular cap, matching wheel contact above.
    for(let i=samples.length-1;i>=0;i--){const x=samples[i];ctx.lineTo(x,2*terrain(ride.track,x)+ride.track.road.depth-top(x));}
    ctx.closePath();
  }
}
function groundTexture(t){
  if(groundTextures.has(t.id))return groundTextures.get(t.id);
  const tile=document.createElement('canvas');tile.width=512;tile.height=512;
  const p=tile.getContext('2d'),rock=t.id==='alpine'||t.id==='volcano';
  // A transparent, world-anchored material tile: fine grain, mineral chips,
  // and irregular sediment seams. Built once, rather than per animation frame.
  for(let i=0;i<2400;i++){
    const x=rand(i+811)*512,y=rand(i+3911)*512;
    p.fillStyle=i%3===0?'#fff3cf18':'#17151e24';
    const size=.7+rand(i+170)*1.9;p.fillRect(x,y,size,size*.65);
  }
  for(let i=0;i<155;i++){
    const x=rand(i+602)*512,y=rand(i+1771)*512,w=2+rand(i+43)*(rock?16:10),h=1+rand(i+47)*(rock?8:4);
    p.beginPath();p.moveTo(x-w,y);p.lineTo(x-w*.25,y-h);p.lineTo(x+w*.7,y-h*.45);p.lineTo(x+w,y+h*.5);p.lineTo(x-w*.4,y+h);p.closePath();
    p.fillStyle=i%3?'#17151e32':'#ffe5b42e';p.fill();
    p.beginPath();p.moveTo(x-w,y);p.lineTo(x-w*.25,y-h);p.lineTo(x+w*.7,y-h*.45);p.strokeStyle='#ffedcd20';p.lineWidth=.8;p.stroke();
  }
  if(t.id!=='city')for(let row=0;row<8;row++){
    const y=row*67+10;p.beginPath();p.moveTo(-20,y);
    for(let x=-20;x<540;x+=24)p.lineTo(x,y+Math.sin(x*.023+row*2)*5+Math.sin(x*.051+row)*2);
    p.strokeStyle=row%2?'#ffebbf12':'#15121c20';p.lineWidth=1+rand(row+29)*3;p.stroke();
  }
  const pattern=ctx.createPattern(tile,'repeat');groundTextures.set(t.id,pattern);return pattern;
}
function roadBand(depth,segments=solidSegments()){
  ctx.beginPath();
  for(const [a,b] of segments){
    const xs=roadSamples(a,b),y=x=>surface(ride.track,x)??terrain(ride.track,x);
    const left=gapBoundary(a,1),right=gapBoundary(b,0),bottom=cliffBottom();
    traceSurface(a,b,0,true);
    const inset=Math.min(depth,(b-a)/2),innerA=a+(left?inset:0),innerB=b-(right?inset:0);
    if(right)ctx.lineTo(innerB,bottom);
    ctx.lineTo(innerB,y(innerB)+depth);
    for(let i=xs.length-1;i>=0;i--)if(xs[i]>innerA&&xs[i]<innerB)ctx.lineTo(xs[i],y(xs[i])+depth);
    ctx.lineTo(innerA,y(innerA)+depth);if(left)ctx.lineTo(innerA,bottom);
    ctx.closePath();
  }
}
function parkGround(){
  const t=ride.track,base=610,bottom=cliffBottom(),segments=solidSegments();
  const structures=t.parkStructures.filter(r=>r.b>cameraX-40&&r.a<cameraX+viewW+40);
  const y=x=>surface(t,x)??terrain(t,x);
  // A low concrete footing replaces the solid brown hills underneath the
  // constructed jumps. True chasms still cut through the footing completely.
  for(const [a,b] of segments){
    ctx.fillStyle='#505e59';ctx.fillRect(a,base,b-a,bottom-base);
    ctx.fillStyle='#829087';ctx.fillRect(a,base,b-a,12);
    ctx.save();ctx.beginPath();ctx.rect(a,base,b-a,bottom-base);ctx.clip();
    for(let x=Math.floor(a/120)*120;x<b;x+=120){
      stroke([[x,base+14],[x-8,base+100]],'#293d3b55',2);
      stroke([[x+9,base+18],[x+76,base+18]],'#d5d1af33',1.5);
    }ctx.restore();
  }
  const earth=[];
  for(const [a,b] of segments){
    let start=a;
    for(const r of structures){if(r.b<=start)continue;if(r.a>=b)break;if(r.a>start)earth.push([start,Math.min(r.a,b)]);start=Math.max(start,r.b);}
    if(start<b)earth.push([start,b]);
  }
  const earthPath=(offset=0)=>{
    ctx.beginPath();for(const [a,b] of earth){
      ctx.moveTo(a,Math.min(base,y(a)+offset));for(const x of roadSamples(a,b))if(x>a)ctx.lineTo(x,Math.min(base,y(x)+offset));
      ctx.lineTo(b,base);ctx.lineTo(a,base);ctx.closePath();
    }
  };
  earthPath();ctx.fillStyle='#a8744c';ctx.fill();earthPath(28);ctx.fillStyle='#79543e';ctx.fill();
  ctx.save();earthPath();ctx.clip();ctx.fillStyle=groundTexture(t);ctx.fillRect(cameraX-40,cameraY,viewW+80,viewH+40);ctx.restore();
  for(const r of structures){
    const wood=r.material==='timber',frame=wood?'#72503a':'#415963',highlight=wood?'#b38a5b':'#9db5b5';
    if(r.material==='container'){
      ctx.beginPath();traceSurface(r.a,r.b,t.road.depth);ctx.lineTo(r.b,base);ctx.lineTo(r.a,base);ctx.closePath();ctx.fillStyle='#28565b';ctx.fill();
      for(let x=r.a+12;x<r.b-8;x+=19){stroke([[x,y(x)+36],[x,base-10]],'#153a43',5);stroke([[x+3,y(x)+38],[x+3,base-11]],'#558087',1.5);}
      stroke([[r.a+3,y(r.a)+29],[r.a+3,base],[r.b-3,base],[r.b-3,y(r.b)+29]],'#182f3a',5);
      for(const x of [r.a+5,r.b-18])for(let row=0;row<3;row++)polygon([[x,y(x)+37+row*12],[x+10,y(x)+31+row*12],[x+10,y(x)+37+row*12],[x,y(x)+43+row*12]],'#dfba66');
    }else{
      const count=Math.max(2,Math.ceil((r.b-r.a)/100));
      for(let i=0;i<=count;i++){
        const x=r.a+9+(r.b-r.a-18)*i/count,top=y(x)+t.road.depth+2;
        stroke([[x,top],[x,base]],'#23343b',9);stroke([[x,top],[x,base]],frame,6);
        stroke([[x-1.5,top+4],[x-1.5,base-8]],highlight,1.2);
        ctx.fillStyle='#a2a99b';ctx.fillRect(x-9,base-7,18,10);
        if(i<count){
          const next=r.a+9+(r.b-r.a-18)*(i+1)/count;
          stroke([[x,base-10],[next,y(next)+t.road.depth+8]],frame,4);
          stroke([[x,top+8],[next,base-10]],frame,4);
          ellipse(x,top+5,2,2,'#c2c9b3');
        }
      }
    }
  }
  // Tires are embedded retaining walls, safely below the wheel-contact line.
  for(const bank of t.tireBanks){
    if(bank.x>cameraX+viewW+60||bank.x+bank.columns*42<cameraX-60)continue;
    for(let row=0;row<bank.rows;row++)for(let col=0;col<bank.columns;col++){
      const x=bank.x+col*42+(row%2)*10,cy=base-20-row*39;
      if(inGap(t,x-22)||inGap(t,x+22)||cy-21<y(x)+28)continue;
      ctx.beginPath();ctx.ellipse(x,cy,15.5,15.5,0,0,TAU);ctx.strokeStyle='#1b292e';ctx.lineWidth=10;ctx.stroke();
      ctx.beginPath();ctx.ellipse(x,cy,16,16,0,0,TAU);ctx.strokeStyle='#536363';ctx.lineWidth=1.8;ctx.stroke();
      for(let i=0;i<10;i++){
        const angle=i*TAU/10,dx=Math.cos(angle),dy=Math.sin(angle);
        stroke([[x+dx*18,cy+dy*18],[x+dx*20,cy+dy*20]],'#60716c',1.7);
      }
    }
  }
  roadMaterial();
  for(const r of structures){
    const wood=r.material==='timber',deck=wood?'#a47749':'#354d59',edge=wood?'#f0d197':'#d3e6df';
    roadBand(t.road.depth,[[r.a,r.b]]);ctx.fillStyle=deck;ctx.fill();
    ctx.save();roadBand(t.road.depth,[[r.a,r.b]]);ctx.clip();
    for(let x=Math.ceil(r.a/(wood?22:36))*(wood?22:36);x<r.b;x+=wood?22:36){
      stroke([[x,y(x)+4],[x+4,y(x+4)+t.road.depth-3]],wood?'#5d4535':'#172f3b',wood?1.6:2.2);
      if(!wood)stroke([[x+3,y(x+3)+6],[x+7,y(x+7)+18]],'#819d9e',1.1);
    }ctx.restore();
    for(const [color,width] of [['#20343b',8],[edge,4]]){
      ctx.beginPath();traceSurface(r.a,r.b,0,true);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
  }
}
function roadMaterial(){
  const t=ride.track,r=t.road,y=(x,offset=0)=>(surface(t,x)??terrain(t,x))+offset;
  roadBand(r.depth);ctx.fillStyle=r.color;ctx.fill();
  ctx.save();roadBand(r.depth);ctx.clip();
  if(t.id==='desert'&&desertGround.pattern)ctx.globalAlpha=.18;
  ctx.fillStyle=groundTexture(t);ctx.fillRect(cameraX-40,cameraY,viewW+80,viewH+40);
  ctx.globalAlpha=1;
  if(r.material==='cobblestone'){
    // Two staggered rows follow the exact curved riding surface. The dark
    // mortar and cool stone contrast with the warm green meadow painting.
    const colors=['#879396','#aab2ad','#697b80','#bbc0b7','#82908b'];
    for(let row=0;row<3;row++)for(let i=Math.floor(cameraX/25)-2;i<(cameraX+viewW)/25+2;i++){
      const x=i*25+row*12.5,j=rand(i*7+row+21),top=row*9+2,w=21+j*2;
      polygon([[x+2,y(x+2,top+1)],[x+w-3,y(x+w-3,top)],[x+w,y(x+w,top+3)],[x+w-2,y(x+w-2,top+7)],[x+2,y(x+2,top+7)],[x,y(x,top+4)]],colors[Math.floor(rand(i+row*49)*colors.length)]);
      stroke([[x+3,y(x+3,top+1)],[x+w-4,y(x+w-4,top+.4)]],'#e9eee058',.9);
    }
  }else{
    for(let i=Math.floor(cameraX/13)-1;i<(cameraX+viewW)/13+1;i++){
      const x=i*13+rand(i+734)*5,offset=3+rand(i+714)*(r.depth-5);
      const color=r.material==='snow'?'#557c9770':r.material==='basalt'?'#a1848555':r.material==='concrete'?'#9badbc55':'#f7b77d70';
      stroke([[x,y(x,offset)],[x+4+rand(i+81)*6,y(x+6,offset+1)]],color,1.2);
      if(t.id==='park')stroke([[x,y(x,3)],[x+5,y(x+5,11)]],'#251c1b88',1.5);
    }
  }
  // Continue each material around the lip and down the exposed cliff face.
  for(const [a,b] of solidSegments())for(const [edge,direction,visible] of [[a,1,gapBoundary(a,1)],[b,-1,gapBoundary(b,0)]]){
    if(!visible)continue;
    const top=y(edge),x=edge+direction*r.depth*.5;
    for(let yy=Math.ceil(Math.max(top,cameraY-24)/20)*20;yy<cameraY+viewH+24;yy+=20){
      const inset=3+rand(yy+edge)*3,w=r.depth*.5-inset;
      if(r.material==='cobblestone')polygon([[x-w,yy+2],[x+w-2,yy],[x+w,yy+15],[x-w+2,yy+17]],yy%60?'#879396':'#aab2ad');
      else stroke([[x-w,yy+2],[x+w,yy+7]],r.material==='snow'?'#557c9770':r.material==='basalt'?'#a1848555':'#f7b77d70',1.3);
    }
  }
  ctx.restore();
  if(t.id==='meadow'){
    ctx.save();groundPath(r.depth);ctx.clip();
    for(let i=Math.floor(cameraX/10)-1;i<(cameraX+viewW)/10+1;i++){
      const x=i*10+rand(i+32)*6,base=y(x,r.depth+8),h=5+rand(i+83)*11;
      ctx.beginPath();ctx.moveTo(x,base);ctx.quadraticCurveTo(x-4,base-h*.5,x-3,base-h);ctx.moveTo(x+1,base);ctx.quadraticCurveTo(x+6,base-h*.6,x+7,base-h*.75);
      ctx.strokeStyle=i%3?'#8ac656':'#b5d87b';ctx.lineWidth=1.3;ctx.stroke();
    }
    ctx.restore();
  }
  // Use the same substantial rim on the top and on the full cliff face.
  for(const [color,width] of [[r.outline,8],[r.edge,4]]){
    ctx.beginPath();for(const [a,b] of solidSegments())traceSurface(a,b,0,true);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
}
function riftGround(){
  const t=ride.track,d=t.road.depth;
  // Suspended testing decks leave the portal pits open all the way down.
  for(let x=Math.floor(cameraX/900)*900;x<cameraX+viewW+100;x+=900){
    if(inGap(t,x-30)||inGap(t,x+30))continue;
    const y=terrain(t,x)+d;
    ctx.fillStyle='#203744';ctx.fillRect(x-18,y,36,viewH+300);
    stroke([[x-12,y+4],[x-12,cameraY+viewH+100]],'#77919666',2);
    for(let yy=y+70;yy<cameraY+viewH+60;yy+=85)stroke([[x-12,yy],[x+12,yy+24]],'#4c6774',3);
  }
  rainbowPath();ctx.fillStyle=t.road.color;ctx.fill();ctx.save();rainbowPath();ctx.clip();
  for(let i=Math.floor(cameraX/100)-1;i<(cameraX+viewW)/100+1;i++){
    const x=i*100,y=terrain(t,x);ctx.save();ctx.translate(x,y+d/2);ctx.rotate(Math.atan(globalThis.DustlineEngine.slope(t,x)));
    ctx.fillStyle=i%2?'#405b67':'#344a56';ctx.fillRect(3,-d/2+6,93,d-12);
    stroke([[5,-d/2+5],[5,d/2-4]],'#142a37',2);
    ctx.restore();
  }
  ctx.restore();rainbowPath();ctx.strokeStyle=t.road.outline;ctx.lineWidth=7;ctx.stroke();
  rainbowPath();ctx.strokeStyle=t.road.edge;ctx.lineWidth=2.5;ctx.stroke();
}
function cityGround(){
  const t=ride.track,d=t.road.depth,bottom=cliffBottom();
  const ramps=t.roofRamps.filter(r=>r.b>cameraX-60&&r.a<cameraX+viewW+60);
  const roofPattern=cityAssets.get('roof-material')?.pattern||'#303b52';
  // Render equipment first. Every roof slab, facade and ramp then occludes
  // its transparent padding and lower edges, keeping the riding lane clear.
  for(const prop of t.roofProps){
    const asset=cityAssets.get(prop.id);if(!asset?.ready)continue;
    const image=asset.image,height=cityPropHeights[prop.id],width=height*image.naturalWidth/image.naturalHeight;
    if(prop.x+width/2<cameraX-60||prop.x-width/2>cameraX+viewW+60)continue;
    ctx.save();ctx.globalAlpha=.9;ctx.drawImage(image,prop.x-width/2,prop.y+2-height*asset.foot,width,height);ctx.restore();
  }
  // Building textures, square roof caps and braces must end underneath the
  // actual curved deck, including where a ramp meets a flat building roof.
  ctx.save();groundPath(d);ctx.clip();
  // Rectangular buildings with flat roof slabs, rather than a hilly earth fill.
  for(const r of t.rooftops){
    if(r.b<=cameraX-60||r.a>=cameraX+viewW+60)continue;
    const w=r.b-r.a,facade=cityAssets.get(r.variant?'facade-glass':'facade-brick');
    ctx.save();ctx.translate(r.a,r.y+d);
    ctx.fillStyle=facade?.pattern||(r.variant?'#28344b':'#303347');ctx.fillRect(0,0,w,bottom-r.y-d);
    const shade=ctx.createLinearGradient(0,0,0,900);shade.addColorStop(0,'#080f1d00');shade.addColorStop(1,'#050b19c9');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,bottom-r.y-d);
    ctx.fillStyle='#152034';ctx.fillRect(0,0,6,bottom-r.y-d);ctx.fillRect(w-6,0,6,bottom-r.y-d);ctx.restore();
    ctx.fillStyle=roofPattern;ctx.fillRect(r.a,r.y+d,w,14);
    ctx.fillStyle='#4e5b70';ctx.fillRect(r.a,r.y+d+7,w,7);
  }
  // Curved launch ramps are bolted onto the flat roofs. Their upper edges
  // follow the same surface used by the wheels, including at building gaps.
  for(const r of ramps){
    const y=x=>surface(t,x)??terrain(t,x);
    const count=Math.max(1,Math.ceil((r.b-r.a)/100));
    for(let i=0;i<=count;i++){
      const x=r.a+(r.b-r.a)*i/count,top=y(x)+d,foundation=r.baseY+d;
      if(top>=foundation-5)continue;
      stroke([[x,top],[x,foundation]],'#192d3f',6);stroke([[x-1,top+3],[x-1,foundation-2]],'#697f8a',1.3);
      if(i<count){const next=r.a+(r.b-r.a)*(i+1)/count;stroke([[x,top+4],[next,foundation]],'#445f70',3);}
    }
  }
  ctx.restore();
  const deck=(segments=solidSegments())=>{
    ctx.beginPath();
    for(const [a,b] of segments){
      const xs=roadSamples(a,b);traceSurface(a,b);
      for(let i=xs.length-1;i>=0;i--)ctx.lineTo(xs[i],(surface(t,xs[i])??terrain(t,xs[i]))+d);
      ctx.closePath();
    }
  };
  // One uninterrupted foreground deck follows wheel collision on flats and
  // ramps alike. No rectangular background element can protrude through it.
  deck();ctx.fillStyle=roofPattern;ctx.fill();
  for(const r of ramps){
    const y=x=>surface(t,x)??terrain(t,x),segment=[[r.a,r.b]];
    deck(segment);ctx.fillStyle='#485c70';ctx.fill();ctx.save();deck(segment);ctx.clip();
    for(let x=Math.ceil(r.a/24)*24;x<r.b;x+=24)stroke([[x,y(x)+4],[x+5,y(x+5)+d-3]],'#24374b',1.7);
    ctx.restore();
  }
  deck();ctx.strokeStyle='#13283a';ctx.lineWidth=2;ctx.stroke();
  for(const [color,width] of [['#13283a',7],['#d0e5e2',3.5]]){
    ctx.beginPath();for(const [a,b] of solidSegments())traceSurface(a,b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
}
function drawPortals(now){
  if(!ride.track.portals?.length)return;
  const art=backgroundImages.get(ride.track.id)?.canvas;
  for(const pair of ride.track.portals)for(const [gate,isBlue] of [[pair.blue,true],[pair.orange,false]]){
    if(gate.x+gate.radius+60<cameraX||gate.x-gate.radius-60>cameraX+viewW)continue;
    const color=isBlue?'#3bcfff':'#ff9b38',core=isBlue?'#ddfbff':'#ffebce',radius=gate.radius,time=ride.time;
    ctx.save();ctx.translate(gate.x,gate.y);ctx.rotate(gate.angle);
    ellipse(0,0,18,radius+4,'#101a27');
    ctx.save();ctx.beginPath();ctx.ellipse(0,0,13,radius-1,0,0,TAU);ctx.clip();
    const g=ctx.createLinearGradient(-15,-radius,15,radius);g.addColorStop(0,isBlue?'#174c63':'#70401d');g.addColorStop(.5,'#040c16');g.addColorStop(1,isBlue?'#08263b':'#362119');
    ctx.fillStyle=g;ctx.fillRect(-18,-radius-3,36,radius*2+6);
    if(art){ctx.globalAlpha=.32;ctx.drawImage(art,-radius*.55,-radius,radius*2,radius*2);ctx.globalAlpha=1;}
    for(let i=0;i<3;i++){
      const phase=(time*.45+i/3)%1;ctx.globalAlpha=(1-phase)*.24;
      ctx.beginPath();ctx.ellipse(0,0,2+phase*11,radius*(.1+phase*.9),0,0,TAU);ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();
    }ctx.restore();
    ctx.shadowColor=color;ctx.shadowBlur=12;
    ctx.beginPath();ctx.ellipse(0,0,15,radius+1,0,0,TAU);ctx.strokeStyle=color;ctx.lineWidth=4;ctx.stroke();
    ctx.shadowBlur=0;ctx.strokeStyle=core;ctx.lineWidth=1.2;ctx.stroke();
    // Fine filaments and traveling highlights replace the bulky steel frame.
    ctx.beginPath();
    for(let i=0;i<=72;i++){
      const a=i*TAU/72,jitter=Math.sin(i*2.3+time*11)*.8;
      const x=Math.cos(a)*(16+jitter),y=Math.sin(a)*(radius+2+jitter);
      if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }ctx.strokeStyle=color;ctx.lineWidth=.9;ctx.stroke();
    for(let i=0;i<4;i++){
      const a=time*(isBlue?1.1:-1.1)+i*TAU/4;
      ctx.beginPath();ctx.ellipse(0,0,16,radius+2,0,a,a+.18);ctx.strokeStyle=core;ctx.lineWidth=2.5;ctx.stroke();
    }ctx.restore();
  }
}
function drawRoadBoosts(){
  const t=ride.track,d=t.road.depth,frozen=t.id==='alpine';
  for(const pad of t.boostPads||[]){
    if(pad.b<cameraX-40||pad.a>cameraX+viewW+40)continue;
    const pulse=.5+.5*Math.sin(ride.time*4.5-pad.id*.8),samples=roadSamples(pad.a+12,pad.b-12);
    const padPath=()=>{
      ctx.beginPath();traceSurface(pad.a+12,pad.b-12,2);
      ctx.quadraticCurveTo(pad.b,terrain(t,pad.b)+2,pad.b,terrain(t,pad.b)+d/2);
      ctx.quadraticCurveTo(pad.b,terrain(t,pad.b)+d-2,pad.b-12,terrain(t,pad.b-12)+d-2);
      for(let i=samples.length-1;i>=0;i--)ctx.lineTo(samples[i],terrain(t,samples[i])+d-2);
      ctx.quadraticCurveTo(pad.a,terrain(t,pad.a)+d-2,pad.a,terrain(t,pad.a)+d/2);
      ctx.quadraticCurveTo(pad.a,terrain(t,pad.a)+2,pad.a+12,terrain(t,pad.a+12)+2);ctx.closePath();
    };
    ctx.save();
    // Follow the physical road, keeping the ice and gold glow inside its band.
    padPath();ctx.shadowColor=frozen?'#249dff':'#ffad24';ctx.shadowBlur=10+14*pulse;
    ctx.strokeStyle=frozen?`rgba(33,132,255,${.65+.3*pulse})`:`rgba(255,184,48,${.65+.3*pulse})`;ctx.lineWidth=3+2*pulse;ctx.stroke();
    ctx.shadowBlur=0;if(frozen)roadBand(d);else rainbowPath();ctx.clip();padPath();ctx.clip();
    ctx.fillStyle=frozen?`rgba(28,124,239,${.55+.15*pulse})`:`rgba(255,172,30,${.24+.22*pulse})`;ctx.fillRect(pad.a,cameraY,pad.b-pad.a,viewH);
    if(frozen){
      ctx.beginPath();
      for(let x=pad.a+16;x<pad.b;x+=37){
        ctx.moveTo(x-8,terrain(t,x-8)+3);ctx.lineTo(x+3,terrain(t,x+3)+d*.62);ctx.lineTo(x-1,terrain(t,x-1)+d-3);
        ctx.moveTo(x+3,terrain(t,x+3)+d*.62);ctx.lineTo(x+11,terrain(t,x+11)+d*.36);
      }
      ctx.strokeStyle='#9feeff';ctx.lineWidth=.8;ctx.stroke();
    }
    const motion=(ride.time*105)%68;
    ctx.beginPath();
    for(let x=pad.a-68+motion;x<pad.b+16;x+=68){
      const inset=frozen?4:9;
      ctx.moveTo(x-10,terrain(t,x-10)+inset);ctx.lineTo(x+7,terrain(t,x+7)+d/2);ctx.lineTo(x-10,terrain(t,x-10)+d-inset);
    }
    ctx.strokeStyle=frozen?'#b8f4ff':'#ffd05a';ctx.lineWidth=frozen?2.4:4;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();
    ctx.restore();
  }
}
function ground(){
  const t=ride.track;
  if(t.id==='desert'&&desertGround.pattern){
    // One world-anchored material repeats continuously through the earth and
    // cliff faces. The shared ground path keeps every chasm fully open.
    ctx.save();groundPath();ctx.clip();ctx.fillStyle=desertGround.pattern;
    ctx.fillRect(cameraX-40,cameraY,viewW+80,viewH+40);ctx.restore();
    roadMaterial();return;
  }
  if(t.id==='park'){parkGround();return;}
  if(t.id==='rift'){riftGround();return;}
  if(t.id==='city'){cityGround();return;}
  if(t.id==='space'){
    rainbowPath();ctx.fillStyle='#6b58a6';ctx.fill();ctx.save();rainbowPath();ctx.clip();
    const colors=['#ff4567','#ff982e','#ffe24c','#42e589','#34baff','#9b6dff'],lane=t.road.depth/colors.length;
    colors.forEach((c,i)=>{
      ctx.beginPath();for(const [a,b] of solidSegments()){
        const xs=roadSamples(a,b);ctx.moveTo(a,terrain(t,a)+i*lane);
        for(const x of xs)if(x>a)ctx.lineTo(x,terrain(t,x)+i*lane);
        for(let j=xs.length-1;j>=0;j--)ctx.lineTo(xs[j],terrain(t,xs[j])+(i+1)*lane+.2);
        ctx.closePath();
      }ctx.fillStyle=c;ctx.fill();
    });
    ctx.restore();rainbowPath();ctx.strokeStyle=t.road.outline;ctx.lineWidth=3;ctx.stroke();rainbowPath();ctx.strokeStyle=t.road.edge;ctx.lineWidth=1.5;ctx.stroke();drawRoadBoosts();return;
  }
  [0,8,22,38].forEach((offset,i)=>{groundPath(offset);ctx.fillStyle=t.soil[Math.min(i,2)];ctx.fill();});
  ctx.save();groundPath(10);ctx.clip();ctx.fillStyle=groundTexture(t);ctx.fillRect(cameraX-40,cameraY,viewW+80,viewH+40);ctx.restore();
  ctx.save();groundPath(30);ctx.clip();
  for(let i=Math.floor(cameraX/45);i<(cameraX+viewW)/45+1;i++)for(let j=0;j<5;j++){
    const x=i*45+rand(i*3+j)*35,y=terrain(t,x)+50+rand(i*7+j+1)*300;if(y>viewH+cameraY+20)continue;
    if(t.id==='city'){ctx.fillStyle=j%2?'#a8d8ce30':'#d0addd20';ctx.fillRect(x,y,8,15);}
    else polygon([[x,y],[x+6,y-3],[x+12,y+1],[x+8,y+4]],j%2?t.soil[1]:t.soil[0]+'44');
  }ctx.restore();
  roadMaterial();drawRoadBoosts();
}
function lavaPools(){
  if(ride.track.id!=='volcano')return;
  const time=ride.time,bottom=cliffBottom();
  for(const gap of ride.track.gaps){
    const [a,b]=gap;if(b<cameraX||a>cameraX+viewW)continue;
    const level=lavaLevel(ride.track,gap),wave=x=>Math.sin(x*.065+time*3)*1.8+Math.sin(x*.13-time*2)*.8;
    ctx.save();ctx.beginPath();ctx.rect(a,level-22,b-a,bottom-level+22);ctx.clip();
    const glow=ctx.createLinearGradient(0,level-22,0,level+45);glow.addColorStop(0,'#ff872300');glow.addColorStop(.42,'#ff872355');glow.addColorStop(1,'#ff872300');
    ctx.fillStyle=glow;ctx.fillRect(a,level-22,b-a,67);
    const molten=ctx.createLinearGradient(0,level,0,level+180);molten.addColorStop(0,'#ffc04a');molten.addColorStop(.12,'#ff711f');molten.addColorStop(.5,'#bb3218');molten.addColorStop(1,'#4c1520');
    ctx.beginPath();ctx.moveTo(a,level+wave(a));for(let x=a+3;x<b;x+=3)ctx.lineTo(x,level+wave(x));ctx.lineTo(b,level+wave(b));ctx.lineTo(b,bottom);ctx.lineTo(a,bottom);ctx.closePath();ctx.fillStyle=molten;ctx.fill();
    ctx.beginPath();ctx.moveTo(a,level+wave(a));for(let x=a+3;x<=b;x+=3)ctx.lineTo(x,level+wave(x));
    ctx.strokeStyle='#ffcf68';ctx.lineWidth=3;ctx.shadowColor='#ff6c22';ctx.shadowBlur=12;ctx.stroke();ctx.shadowBlur=0;
    const bubbles=Math.max(2,Math.round((b-a)/42));
    for(let i=0;i<bubbles;i++){
      const x=a+8+(b-a-16)*(i+.5)/bubbles,phase=(time*(.65+rand(i+a)*.3)+rand(i+b))%1;
      if(phase<.78){
        const r=(4+rand(i+a+9)*5)*Math.sin(phase/.78*Math.PI);if(r<.2)continue;
        ctx.beginPath();ctx.ellipse(x,level+wave(x)+1,r,r*.7,0,Math.PI,TAU);ctx.fillStyle='#ff8e28';ctx.fill();ctx.strokeStyle='#ffe095';ctx.lineWidth=1.2;ctx.stroke();
      }else{
        const pop=(phase-.78)/.22;ctx.globalAlpha=1-pop;
        for(const direction of [-1,1])ellipse(x+direction*pop*8,level-3-Math.sin(pop*Math.PI)*13,1.5*(1-pop),2*(1-pop),'#ffd469');
        ctx.globalAlpha=1;
      }
    }
    ctx.restore();
  }
}
function hazards(){
  const t=ride.track;if(t.id==='space'||t.id==='city'||t.id==='rift')return;
  for(const [a,b] of t.gaps){
    if(b<cameraX||a>cameraX+viewW)continue;
    // Begin below both rounded rims. A rectangle starting at the higher bank
    // leaves its far edge floating in the scenery above a lower landing bank.
    const top=Math.max(surface(t,a)??terrain(t,a),surface(t,b)??terrain(t,b))+32,bottom=Math.max(cliffBottom(),top+1000);
    const g=ctx.createLinearGradient(0,top,0,bottom);
    g.addColorStop(0,'#00000000');
    g.addColorStop(.35,t.id==='volcano'?'#f4773922':t.id==='meadow'?'#397e9222':t.id==='alpine'?'#406e8922':'#51412f22');
    g.addColorStop(1,t.id==='volcano'?'#f06c3b88':t.id==='meadow'?'#163d5277':t.id==='alpine'?'#18374f88':'#30292188');
    ctx.fillStyle=g;ctx.fillRect(a,top,b-a,bottom-top);
  }
  lavaPools();
}
function finishStripe(){
  const t=ride.track,x=t.length;if(x<cameraX||x>cameraX+viewW)return;
  const y=terrain(t,x);ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan(globalThis.DustlineEngine.slope(t,x)));
  for(let i=0;i<6;i++)for(let j=0;j<2;j++){ctx.fillStyle=(i+j)%2?'#f2eacb':'#334b42';ctx.fillRect(i*7-21,j*5-2,7,5);}
  ctx.restore();
}
function finishFlag(now){
  const x=ride.track.length;if(x<cameraX-120||x>cameraX+viewW+120)return;
  const y=terrain(ride.track,x),top=y-178;
  stroke([[x,y+3],[x,top-7]],ride.track.dark?'#ddd9e7':'#3b5147',4);
  ellipse(x,top-8,4.5,4.5,'#e9c87f');
  const wave=u=>Math.sin(now*3.5-u*.075)*5*(u/90);
  for(let row=0;row<5;row++)for(let col=0;col<9;col++){
    const a=col*10,b=a+10,yy=top+row*10;
    polygon([[x+a,yy+wave(a)],[x+b,yy+wave(b)],[x+b,yy+10+wave(b)],[x+a,yy+10+wave(a)]],(row+col)%2?'#263631':'#fff9e9');
  }
  stroke([[x,top],[x+90,top+wave(90)],[x+90,top+50+wave(90)],[x,top+50]],'#26363188',1);
}
function rocketSprite(x,y,angle=0){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.strokeStyle='#301f25';ctx.lineWidth=2;
  polygon([[-8,3],[-15,13],[-14,21],[-5,16]],'#df4e40');ctx.stroke();
  polygon([[8,3],[15,13],[14,21],[5,16]],'#df4e40');ctx.stroke();
  ctx.beginPath();ctx.moveTo(0,-27);ctx.bezierCurveTo(-10,-18,-10,3,-7,16);ctx.lineTo(7,16);ctx.bezierCurveTo(10,3,10,-18,0,-27);ctx.closePath();ctx.fillStyle='#fff2d1';ctx.fill();ctx.strokeStyle='#301f25';ctx.lineWidth=2;ctx.stroke();
  polygon([[0,-27],[-7,-14],[7,-14]],'#e34e42');
  ellipse(0,-3,4,4,'#55d7e7');ctx.stroke();stroke([[-7,13],[7,13]],'#df4e40',4);
  ctx.restore();
}
function drawRockets(){
  for(const rocket of ride.track.rockets||[]){
    if(ride.collectedRockets.has(rocket.id)||rocket.x<cameraX-60||rocket.x>cameraX+viewW+60)continue;
    const y=terrain(ride.track,rocket.x)-63+Math.sin(ride.time*3+rocket.id)*5;
    rocketSprite(rocket.x,y,.18*Math.sin(ride.time*2+rocket.id));
  }
}
function rocketFlame(){
  if(ride.boostRemaining<=0)return;
  const flicker=.85+.15*Math.sin(ride.time*93),length=(70+Math.sin(ride.time*57)*12)*Math.min(1,ride.boostRemaining*8);
  ctx.save();ctx.translate(visualRide.x,visualRide.y);ctx.rotate(visualRide.angle);ctx.translate(-39,-15);
  // Layered exhaust is drawn behind the chassis, with a white-hot inner core.
  for(const [size,width,color] of [[1,11,'#e74a23'],[.8,7,'#ffab30'],[.5,4,'#fff1a1']]){
    ctx.beginPath();ctx.moveTo(4,-width);ctx.quadraticCurveTo(-length*.38,-width*1.5*flicker,-length*size,Math.sin(ride.time*70)*3);ctx.quadraticCurveTo(-length*.38,width*1.5*flicker,4,width);ctx.closePath();ctx.fillStyle=color;ctx.fill();
  }
  for(let i=0;i<3;i++){const phase=(ride.time*7+i/3)%1;ellipse(-length*(.6+phase*.7),Math.sin(ride.time*23+i)*8*phase,2.5*(1-phase),1.5*(1-phase),'#ffd470');}
  ctx.restore();
}
function bike(now){rocketFlame();drawRider(ctx,visualRide,appearance,{lean:(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0),now,idle:state==='intro'});}

function customizationPanel(){
  return `<span id="modal-title" hidden>Rider customization</span><canvas class="rider-preview" data-rider-preview width="600" height="200" role="img" aria-label="Preview of your customized rider and bike"></canvas><div class="vehicle-options" role="group" aria-label="Ride style">${VEHICLES.map(v=>`<button class="vehicle-option ${appearance.vehicle===v.id?'active':''}" data-vehicle="${v.id}" aria-pressed="${appearance.vehicle===v.id}" title="${v.description||v.name}"><canvas class="vehicle-thumbnail" data-vehicle-preview="${v.id}" width="288" height="192" aria-hidden="true"></canvas><span>${v.name}</span></button>`).join('')}</div><div class="rider-colors">${[['helmet','Helmet'],['top','Top'],['pants','Pants'],['bike','Bike'],['wheels','Wheels']].map(([key,label])=>`<label class="rider-color"><span>${label}</span><input type="color" data-color="${key}" value="${appearance[key]}" aria-label="${label} color"></label>`).join('')}</div><div class="modal-actions"><button class="primary" data-action="close">DONE</button><button class="secondary" data-action="reset-look">Reset look</button></div>`;
}
function updateCustomization(){
  vehiclePreviewDirty=true;
  for(const button of $('modal').querySelectorAll('[data-vehicle]')){const selected=button.dataset.vehicle===appearance.vehicle;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));}
  for(const input of $('modal').querySelectorAll('[data-color]'))input.value=appearance[input.dataset.color];
}
function saveLook(){try{saveAppearance(localStorage,appearance);}catch{}}
function drawVehicleChoices(){
  let ready=true;
  for(const canvas of $('modal').querySelectorAll('[data-vehicle-preview]')){
    const pctx=canvas.getContext('2d');if(!pctx)continue;
    const look={...appearance,vehicle:canvas.dataset.vehiclePreview};
    if(!prepareRider(look)){ready=false;continue;}
    pctx.setTransform(1,0,0,1,0,0);pctx.clearRect(0,0,288,192);
    pctx.beginPath();pctx.ellipse(144,178,106,6,0,0,TAU);pctx.fillStyle='#354d3c18';pctx.fill();
    pctx.save();pctx.translate(144,148);pctx.scale(1.35,1.35);
    drawRider(pctx,{x:0,y:0,angle:0,wheelSpin:0},look);
    pctx.restore();
  }
  vehiclePreviewDirty=!ready;
}
function drawCustomizationPreview(now){
  if(modalKind!=='customize'||$('overlay').hidden)return;
  if(vehiclePreviewDirty)drawVehicleChoices();
  const preview=$('modal').querySelector('[data-rider-preview]');if(!preview)return;
  const pctx=preview.getContext('2d');if(!pctx)return;
  if(!prepareRider(appearance))return;
  pctx.setTransform(1,0,0,1,0,0);pctx.fillStyle='#e3e7da';pctx.fillRect(0,0,600,200);
  pctx.beginPath();pctx.ellipse(300,182,94,7,0,0,TAU);pctx.fillStyle='#354d3c20';pctx.fill();
  pctx.save();pctx.translate(300,164);pctx.scale(1.65,1.65);
  drawRider(pctx,{x:0,y:0,angle:0,wheelSpin:0},appearance,{now,idle:true});pctx.restore();
}

function emitDust(dt){if(ride.bonkRemaining===0&&ride.dropRemaining===0&&ride.contacts>0&&Math.abs(ride.vx)>45&&Math.random()<dt*45)particles.push({x:ride.x-36,y:terrain(ride.track,ride.x-36)-4,vx:-ride.vx*.12-20*Math.random(),vy:-10-30*Math.random(),life:.6+Math.random()*.5,size:3+Math.random()*6});}
function drawParticles(dt){particles=particles.filter(p=>p.life>0);for(const p of particles){if(state==='riding'||state==='finished'){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;p.size+=dt*10;}ctx.globalAlpha=Math.max(0,p.life)*.33;ellipse(p.x,p.y,p.size,p.size*.8,p.color||ride.track.soil[0]);}ctx.globalAlpha=1;}
function render(now,dt){
  ctx.setTransform(dpr,0,0,dpr,0,0);background(now);backgroundMist();ctx.save();ctx.scale(scale,scale);ctx.translate(-cameraX,-cameraY);
  hazards(now);finishFlag(now);drawPortals(now);ground();drawRockets();
  drawParticles(dt);if(ride.dropRemaining>0)ctx.globalAlpha=clamp((1-ride.dropRemaining)*4,.35,1);bike(now);ctx.globalAlpha=1;finishStripe();ctx.restore();
}
function updateHUD(){
  const rocketButton=$('rocket-boost'),boosting=ride.boostRemaining>0;
  rocketButton.hidden=ride.track.id!=='park';$('rocket-count').textContent=String(ride.rocketAmmo);
  rocketButton.disabled=state!=='riding'||ride.rocketAmmo===0||boosting||ride.bonkRemaining>0||ride.dropRemaining>0;
  rocketButton.classList.toggle('boosting',boosting);
  rocketButton.setAttribute('aria-label',`${ride.rocketAmmo} ${ride.rocketAmmo===1?'rocket':'rockets'}. ${boosting?'Boosting!':ride.rocketAmmo?'Press Space or tap to boost.':'Collect rockets to boost.'}`);
  $('bonk').hidden=ride.bonkRemaining<=0;
  $('crash-label').textContent=ride.crashCause==='fall'?'OOPS':'BONK';
  $('speed').textContent=String(Math.round(Math.hypot(ride.vx,ride.vy)*.06)).padStart(2,'0');
  $('score').textContent=scoreText(ride.totalScore);$('time-bonus').textContent=ride.timeBonus.toLocaleString();
  const seconds=Math.floor(ride.time);$('elapsed-time').textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
  $('clock-hand').style.transform=`rotate(${ride.time*6}deg)`;
  if($('lives').textContent!==String(ride.lives)){
    $('lives').textContent=String(ride.lives);$('lives-counter').setAttribute('aria-label',`${ride.lives} ${ride.lives===1?'life':'lives'} remaining`);
  }
  $('progress').style.width=`${clamp((ride.x-180)/(ride.track.length-180)*100,0,100)}%`;
}
function toast(label,points,pending=false){$('stunt-title').textContent=label;$('stunt-points').textContent=pending?`LAND IT · +${points}`:`+${points}`;$('stunt').classList.add('visible');toastTime=pending?2.5:2;}
function frameRecovery(){particles=[];toastTime=0;$('stunt').classList.remove('visible');updateCamera(0,true);}
function events(){
  for(const event of ride.events.splice(0)){
    if(event.type==='rocket'){
      for(let i=0;i<10;i++){const a=i*TAU/10;particles.push({x:event.x,y:event.y,vx:Math.cos(a)*65,vy:Math.sin(a)*65,life:.65,size:3,color:'#ffe599'});}
    }
    if(event.type==='stunt')toast(event.label,event.points);
    if(event.type==='pending')toast(event.label,event.points,true);
    if(event.type==='portal'){
      particles=[];updateCamera(0,true);
      for(let i=0;i<16;i++){const a=i*TAU/16;particles.push({x:ride.x,y:ride.y,vx:Math.cos(a)*90,vy:Math.sin(a)*90,life:.5,size:2.5,color:event.color==='orange'?'#ffb966':'#6ddcff'});}
    }
    if(event.type==='bonk'){visualRide=rideView.reset(ride);particles=[];toastTime=0;$('stunt').classList.remove('visible');releaseControls();}
    if(event.type==='crash')frameRecovery();
    if(event.type==='gameover'){
      state='gameover';releaseControls();toastTime=0;$('stunt').classList.remove('visible');
      openModal('gameover');
    }
    if(event.type==='finish'){
      visualRide=rideView.reset(ride);
      state='finished';releaseControls();const old=records[ride.track.id]||0;records[ride.track.id]=Math.max(old,ride.score);
      try{localStorage.setItem('dustline-records-v3',JSON.stringify(records));}catch{}
      openModal('finish');
    }
  }
}
function applyTheme(){document.body.dataset.theme=ride.track.id;document.body.dataset.dark=String(!!ride.track.dark);document.documentElement.style.setProperty('--accent',ride.track.accent);}
function start(){if(state!=='intro')return;state='riding';$('intro').hidden=true;$('intro').classList.add('dismissed');canvas.focus({preventScroll:true});}
function retry(){
  if(ride.bonkRemaining>0)return;
  if(ride.finished||ride.gameOver){loadTrack(trackIndex,true);return;}
  if(state==='intro'){start();return;}
  if(ride.dropRemaining>0)return;
  closeModal(false);state='riding';ride.crash({bonk:false});events();updateHUD();
  if(!ride.gameOver)canvas.focus({preventScroll:true});
}
function loadTrack(index,startNow=false){
  if(!Number.isInteger(index)||!TRACKS[index])return;
  trackIndex=index;ride=new Ride(TRACKS[index]);keys={};particles=[];accumulator=0;meteor.start=null;meteor.done=false;state=startNow?'riding':'intro';
  loadBackdrop(ride.track);
  updateCamera(0,true);
  $('track-name').textContent=ride.track.name;$('track-number').textContent=String(index+1).padStart(2,'0');$('choose-track').setAttribute('aria-label',`${ride.track.name}. Choose terrain`);
  $('intro').hidden=startNow;$('intro').classList.toggle('dismissed',startNow);$('stunt').classList.remove('visible');closeModal(false);applyTheme();updateHUD();canvas.focus({preventScroll:true});
}
function trackPreview(t){
  return `<canvas class="track-art" data-track-preview="${t.id}" width="360" height="120" aria-hidden="true"></canvas>`;
}
function drawTrackPreviews(){
  if(modalKind!=='tracks'||$('overlay').hidden||!trackPreviewsDirty)return;
  for(const canvas of $('modal').querySelectorAll('[data-track-preview]')){
    const track=TRACKS.find(t=>t.id===canvas.dataset.trackPreview),paint=canvas.getContext('2d');
    const preview=backgroundImages.get(track.id)?.preview;
    if(preview)paint.drawImage(preview,0,0,360,120);
    else{
      const sky=paint.createLinearGradient(0,0,0,120);sky.addColorStop(0,track.sky[0]);sky.addColorStop(1,track.sky[1]);
      paint.fillStyle=sky;paint.fillRect(0,0,360,120);
    }
  }
  trackPreviewsDirty=false;
}
function openModal(kind){
  if(!$('overlay').hidden&&kind!=='finish'&&kind!=='gameover')return;
  if(kind==='tracks')for(const track of TRACKS){
    loadBackdrop(track,'low');
    const center=backgroundImages.get(track.id).images[1];if(center)center.fetchPriority='high';
  }
  modalOpener=document.activeElement;modalReturn=state;modalKind=kind;if(kind==='customize')vehiclePreviewDirty=true;$('modal').classList.toggle('customization',kind==='customize');if(state==='riding')state='paused';keys={};
  const bottomCard=kind==='finish'||kind==='pause';
  $('overlay').classList.toggle('finish-overlay',bottomCard);$('modal').classList.toggle('finish-card',bottomCard);
  let html='';
  if(kind==='customize')html=customizationPanel();
  if(kind==='help')html=`<span id="modal-title" hidden>How to play</span><div class="help-rows"><div><kbd>↑</kbd><span>Accelerate. Build speed before a gap.</span></div><div><kbd>↓</kbd><span>Brake; slow your rotation in the air.</span></div><div><kbd>←</kbd><kbd>→</kbd><span>Lean back / forward. Hold in the air to flip.</span></div><div><kbd>Space</kbd><span>Fire a collected rocket for a speed boost in Stunt Park.</span></div><div><kbd>R</kbd><span>Retry from your recovery point using one life.</span></div><div><kbd>Esc</kbd><span>Pause.</span></div></div>${ride.track.id==='rift'?'<p>Slow into the first pit to enter the vertical portal loop. Stay level to build speed, then lean back or forward to launch.</p>':''}<p>You have three lives. Each fall costs one. With lives left, the bike drops back in automatically. At zero, your score freezes and you can play again.</p><p>One score: landed stunts + a time bonus. The bonus starts at 5,000 and loses 50 points per second while riding, including respawns. Pausing stops the countdown.</p><p>Flip: 500. Double: 1,300. Wheelie: 150. Airtime and clean landings add more.</p><p class="repository-link">GitHub repository: <a href="https://github.com/Datamine/Motocross-2026" target="_blank" rel="noopener noreferrer">https://github.com/Datamine/Motocross-2026</a></p><div class="modal-actions"><button class="primary" data-action="close">RIDE</button></div>`;
  if(kind==='pause')html=`<h2 id="modal-title">PAUSED.</h2><div class="modal-actions"><button class="primary" data-action="close">KEEP RIDING</button><button class="secondary" data-action="tracks">Choose terrain</button><button class="secondary" data-action="customize">Customize</button><button class="secondary" data-action="new">Start over</button></div>`;
  if(kind==='gameover')html=`<h2 id="modal-title">GAME OVER</h2><div class="finish-total"><span class="finish-total-label">Total Points</span>${ride.score.toLocaleString()}</div><div class="modal-actions"><button class="primary" data-action="new">PLAY AGAIN</button></div>`;
  if(kind==='finish'){
    const next=trackIndex<TRACKS.length-1;
    html=`<h2 id="modal-title">${ride.track.name.toUpperCase()} COMPLETE.</h2><div class="finish-total">${ride.score.toLocaleString()}</div><div class="finish-breakdown"><span>Stunts <strong>${ride.stuntScore.toLocaleString()}</strong></span><span>Time bonus <strong>${ride.timeBonus.toLocaleString()}</strong></span></div><div class="modal-actions"><button class="primary" data-action="${next?'next':'tracks'}">${next?'NEXT TRACK':'CHOOSE TERRAIN'}</button><button class="secondary" data-action="new">Ride again</button></div>`;
  }
  if(kind==='tracks')html=`<h2 id="modal-title">CHOOSE YOUR TERRAIN.</h2><div class="track-grid">${TRACKS.map((t,i)=>`<button class="track-card ${i===trackIndex?'active':''}" data-track="${i}" style="--accent:${t.accent}">${trackPreview(t)}<strong>${t.name}</strong>${records[t.id]?`<span class="record">Best ${records[t.id].toLocaleString()}</span>`:''}</button>`).join('')}</div><div class="modal-actions"><button class="secondary" data-action="close">Back to the ride</button></div>`;
  $('modal').innerHTML=html;$('overlay').hidden=false;if(kind==='tracks')trackPreviewsDirty=true;
  $('modal').querySelector('button')?.focus({preventScroll:true});drawTrackPreviews();drawCustomizationPreview(0);
}
function closeModal(resume=true){if(resume&&state==='gameover')return;$('overlay').hidden=true;modalKind=null;$('modal').classList.remove('customization');$('overlay').classList.remove('finish-overlay');$('modal').classList.remove('finish-card');if(resume&&state==='paused')state=modalReturn==='intro'?'intro':'riding';if(resume)modalOpener?.focus({preventScroll:true});}
function showTracks(){if(!$('overlay').hidden)closeModal();openModal('tracks');}
$('modal').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.vehicle!==undefined){appearance=normalizeAppearance({...appearance,vehicle:t.dataset.vehicle});saveLook();updateCustomization();return;}
  if(t.dataset.track!==undefined){loadTrack(Number(t.dataset.track),true);return;}
  switch(t.dataset.action){
    case 'close':closeModal();break;
    case 'new':loadTrack(trackIndex,true);break;
    case 'next':loadTrack((trackIndex+1)%TRACKS.length,true);break;
    case 'tracks':showTracks();break;
    case 'customize':closeModal();openModal('customize');break;
    case 'reset-look':appearance={...DEFAULT_APPEARANCE};saveLook();updateCustomization();break;
  }
});
$('modal').addEventListener('input',e=>{
  const key=e.target.dataset.color;if(!['helmet','top','pants','bike','wheels'].includes(key))return;
  appearance=normalizeAppearance({...appearance,[key]:e.target.value});saveLook();vehiclePreviewDirty=true;
});
$('start').onclick=start;
function fireRocket(){if(state==='riding'&&$('overlay').hidden&&ride.fireRocket()){events();updateHUD();}}
$('rocket-boost').onclick=fireRocket;
$('pause').onclick=()=>{if(!$('overlay').hidden)closeModal();else if(state==='riding'||state==='intro')openModal('pause');};
$('customize').onclick=()=>openModal('customize');$('help').onclick=()=>openModal('help');$('choose-track').onclick=showTracks;
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='Tab'&&!$('overlay').hidden){const buttons=[...$('modal').querySelectorAll('button,a[href],input,select,[tabindex="0"]')],first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}return;}
  if(e.key.startsWith('Arrow')){if(!$('overlay').hidden)return;e.preventDefault();if(e.key==='ArrowUp'&&state==='intro')start();keys[e.key]=true;}
  if((e.code==='Space'||e.key===' ')&&$('overlay').hidden&&state==='riding'){e.preventDefault();if(!e.repeat)fireRocket();}
  if(e.key.toLowerCase()==='r'&&$('overlay').hidden){e.preventDefault();if(!e.repeat)retry();}
  if(e.key==='Escape'){e.preventDefault();if(!$('overlay').hidden)closeModal();else if(state==='riding'||state==='intro')openModal('pause');}
});
window.addEventListener('keyup',e=>{delete keys[e.key];});
function releaseControls(){keys={};for(const b of document.querySelectorAll('[data-key]'))b.classList.remove('held');}
window.addEventListener('blur',()=>{releaseControls();if(state==='riding')openModal('pause');});
document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseControls();if(state==='riding')openModal('pause');}});
for(const button of document.querySelectorAll('[data-key]')){
  button.addEventListener('pointerdown',e=>{e.preventDefault();if(!$('overlay').hidden)return;if(state==='intro')start();keys[button.dataset.key]=true;button.classList.add('held');button.setPointerCapture(e.pointerId);});
  const release=()=>{delete keys[button.dataset.key];button.classList.remove('held');};button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',release);
}
function frame(ms){
  const now=ms/1000,dt=Math.min(now-lastTime||0,1/20);lastTime=now;
  if(state==='riding'){
    accumulator+=dt;while(accumulator>=1/120&&state==='riding'){rideView.capture();ride.step(1/120,keys);events();accumulator-=1/120;}
    visualRide=rideView.sample(accumulator/(1/120));
    emitDust(dt);updateCamera(dt);
  }else{
    if(state!=='paused')accumulator=0;
    if(state==='finished'){
      rideView.capture();ride.step(dt);visualRide=rideView.sample(1);emitDust(dt);updateCamera(dt);
    }
  }
  if(toastTime>0&&(state==='riding'||state==='finished')){toastTime-=dt;if(toastTime<=0)$('stunt').classList.remove('visible');}
  render(now,dt);drawTrackPreviews();drawCustomizationPreview(now);updateHUD();requestAnimationFrame(frame);
}
loadBackdrop(ride.track);resize();applyTheme();updateHUD();$('start').focus({preventScroll:true});requestAnimationFrame(frame);
queueBackgroundWork(preloadAllGraphics);
})();
