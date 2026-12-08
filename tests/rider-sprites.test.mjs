import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import '../public/rider-sprites.js';
import '../public/rider.js';
const {palettePixel,bodyLayout,growPoint}=globalThis.DustlineSprites;
const look={helmet:'#e8e2c6',top:'#e3b44d',pants:'#3c5148',bike:'#d9593c'};

test('generated sprite palette edits all four paints and preserves neutral hardware',()=>{
  for(const [key,rgb] of [['helmet',[0,255,255]],['top',[255,0,255]],['pants',[0,255,0]],['bike',[255,128,0]]]){
    const result=palettePixel(...rgb,255,look),expected=[1,3,5].map(i=>parseInt(look[key].slice(i,i+2),16));
    assert.deepEqual(result,[...expected,255],key);
  }
  assert.deepEqual(palettePixel(120,120,120,255,look),[120,120,120,255]);
  assert.deepEqual(palettePixel(80,20,100,120,look),[0,0,0,0],'diffuse colored spill never appears around the cutout');
});

function renderer({failed=false,pending=false,kind='dirtbike'}={}){
  const operations=[],styles=[],paintWrites=[],images=[],pendingImages=[],geometry={bicycle:{rear:[362,810],front:[1168,810],radius:210},dirtbike:{rear:[299,828],front:[1234,828],radius:196},scooter:{rear:[415,886],front:[1183,886],radius:132},cruiser:{rear:[230,798],front:[1328,798],radius:216}}[kind],data=new Uint8ClampedArray(768*512*4);
  data.set([0,255,255,255,255,0,255,255,0,255,0,255,255,128,0,255]);
  const context=vm.createContext({
    DustlineRiderArt:{[kind]:{...geometry,src:'data:image/png;base64,fixture'}},
    Image:class{set src(value){images.push(value);this.naturalWidth=1536;this.naturalHeight=1024;if(pending)pendingImages.push(this);else failed?this.onerror?.():this.onload?.();}},
    document:{createElement(){return {width:0,height:0,getContext(){return {
      drawImage(){},getImageData(){return {data};},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},putImageData(pixels){paintWrites.push(pixels.data);}
    };}};}},
  });
  vm.runInContext(fs.readFileSync(new URL('../public/rider-sprites.js',import.meta.url),'utf8'),context);
  vm.runInContext(fs.readFileSync(new URL('../public/rider.js',import.meta.url),'utf8'),context);
  const ctx=new Proxy({}, {get:(o,key)=>o[key]??((...args)=>{for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a));operations.push([key,args]);}),set(o,key,value){o[key]=value;if(key==='fillStyle'||key==='strokeStyle')styles.push([key,value]);return true;}});
  return {draw:context.DustlineSprites.draw,prepare:context.DustlineRider.prepareRider,publicDraw:context.DustlineRider.drawRider,load:()=>pendingImages.splice(0).forEach(image=>image.onload()),ctx,operations,styles,paintWrites,images,geometry};
}

test('wheel paint colors all four rides and updates without repainting the sprite or moving the wheels',()=>{
  for(const vehicle of ['bicycle','dirtbike','scooter','cruiser']){
    const g=renderer({kind:vehicle}),r={x:0,y:0,angle:0,wheelSpin:1},appearance={...look,vehicle,wheels:'#ff3c82'};
    g.draw(g.ctx,r,appearance);
    assert.ok(g.styles.filter(([key,value])=>key==='strokeStyle'&&value===appearance.wheels).length>=(vehicle==='scooter'?2:4),'both rims and spokes use wheel paint');
    if(vehicle==='scooter')assert.equal(g.styles.filter(([key,value])=>key==='fillStyle'&&value===appearance.wheels).length,4,'both scooter discs use shaded wheel paint');
    const count=g.paintWrites.length;g.styles.length=0;g.operations.length=0;
    g.draw(g.ctx,r,{...appearance,wheels:'#42d9f5'});
    assert.ok(g.styles.some(([,value])=>value==='#42d9f5'));assert.ok(!g.styles.some(([,value])=>value===appearance.wheels));
    assert.equal(g.paintWrites.length,count,'wheel changes reuse the illustrated body and legs');
    assert.ok(g.styles.some(([,value])=>value==='#bbc4c9'),'fixed hubs retain their metal finish');
    const rimRadius=g.geometry.radius*74/(g.geometry.front[0]-g.geometry.rear[0])*.76;
    const rims=g.operations.filter(([op,args])=>op==='ellipse'&&Math.abs(args[2]-rimRadius)<1e-8);
    assert.deepEqual(rims.map(([,args])=>args[0]),[-37,37],'both painted rims remain aligned to the physical axles');
  }
});

test('illustrated sprites register with both physical wheels, animate spokes and cache paint work',()=>{
  const g=renderer(),r={x:100,y:200,angle:.3,wheelSpin:1.7},appearance={...look,vehicle:'dirtbike'};
  assert.equal(g.draw(g.ctx,r,appearance),true);assert.equal(g.paintWrites.length,2);
  assert.deepEqual([...g.paintWrites[0].slice(0,4)],palettePixel(0,255,255,255,look));
  const draw=g.operations.find(([op])=>op==='drawImage')[1],pixelUnit=draw[3]/draw[0].width,unit=pixelUnit*.5,layout=bodyLayout(g.geometry,768,512,.5,'dirtbike');
  assert.ok(Math.abs(draw[1]+g.geometry.rear[0]*unit+layout.padX*pixelUnit+37)<1e-8);
  assert.ok(Math.abs(draw[1]+g.geometry.front[0]*unit+layout.padX*pixelUnit-37)<1e-8);
  assert.ok(Math.abs(draw[2]+(g.geometry.rear[1]+g.geometry.radius)*unit+layout.padY*pixelUnit-20)<1e-8,'tyres meet the physical ground line');
  assert.ok(g.operations.filter(([op,args])=>op==='rotate'&&args[0]===1.7).length===2);
  assert.equal(g.operations.filter(([op])=>op==='save').length,g.operations.filter(([op])=>op==='restore').length);
  g.draw(g.ctx,r,appearance);assert.equal(g.paintWrites.length,2,'riding frames reuse the recolored canvases');
  g.draw(g.ctx,r,{...appearance,top:'#125bef'});assert.equal(g.paintWrites.length,4);assert.equal(g.images.length,1);
});

test('decoding a newly selected sprite never draws the retired character and preloading warms its paint cache',()=>{
  const g=renderer({pending:true}),r={x:0,y:0,angle:0},appearance={...look,vehicle:'dirtbike'};
  assert.equal(g.prepare(appearance),false);assert.equal(g.publicDraw(g.ctx,r,appearance),false);
  assert.equal(g.operations.length,0,'a pending sprite does not fall through to any vector drawing');assert.equal(g.paintWrites.length,0);
  g.load();assert.equal(g.paintWrites.length,2,'decoding completes the preloaded painted sprite');
  assert.equal(g.prepare(appearance),true);assert.equal(g.publicDraw(g.ctx,r,appearance),true);
  assert.ok(g.operations.some(([op])=>op==='drawImage'));assert.equal(g.paintWrites.length,2,'first display uses the warm cache');
  assert.equal(g.images.length,1);
});

test('larger upper bodies keep the full wheel silhouettes and axle locations unchanged',()=>{
  for(const [kind,m] of Object.entries({
    bicycle:{rear:[362,810],front:[1168,810],radius:210},dirtbike:{rear:[299,828],front:[1234,828],radius:196},
    scooter:{rear:[415,886],front:[1183,886],radius:132},cruiser:{rear:[230,798],front:[1328,798],radius:216}
  })){
    const layout=bodyLayout(m,768,512,.5,kind);
    for(const center of [m.rear,m.front])for(let i=0;i<32;i++){
      const a=i*Math.PI/16,x=(center[0]+Math.cos(a)*m.radius)*.5,y=(center[1]+Math.sin(a)*m.radius)*.5;
      const grown=growPoint(x,y,layout);
      assert.ok(Math.abs(grown[0]-layout.padX-x)<1e-8);assert.ok(Math.abs(grown[1]-layout.padY-y)<1e-8,'every tyre pixel remains pinned');
    }
    const helmet=growPoint(layout.pivot,12,layout),floor=(m.rear[1]+m.radius)*.5;
    assert.ok((floor-helmet[1]+layout.padY)/(floor-12)>1.15,kind+' is visibly taller while wheels stay fixed');
  }
});

test('bicycle legs pedal through distinct poses, freeze when stopped and reuse their cached artwork',()=>{
  const g=renderer({kind:'bicycle'}),r={x:0,y:0,angle:0,wheelSpin:0},appearance={...look,vehicle:'bicycle'};
  g.draw(g.ctx,r,appearance);assert.equal(g.paintWrites.length,4,'two illustrated leg layers are prepared alongside the body');
  const first=g.operations.slice(),firstFeet=first.filter(([op])=>op==='moveTo').slice(-2);
  g.operations.length=0;r.wheelSpin=Math.PI/2/.55;g.draw(g.ctx,r,appearance);
  const second=g.operations.slice(),secondFeet=second.filter(([op])=>op==='moveTo').slice(-2);
  assert.notDeepEqual(firstFeet,secondFeet,'pedals and feet advance with crank rotation');
  const firstHip=first.filter(([op])=>op==='translate').at(-2),secondHip=second.filter(([op])=>op==='translate').at(-2);
  assert.deepEqual(firstHip,secondHip,'the hip remains attached to the saddle while knees and feet move');
  g.operations.length=0;g.draw(g.ctx,r,appearance);
  assert.deepEqual(g.operations,second,'a stopped crank holds the pose instead of playing a clock-based animation');
  assert.equal(g.paintWrites.length,4,'animation does no additional pixel processing');
});

test('illustrated renderer falls back cleanly when an asset cannot load',()=>{
  const g=renderer({failed:true});assert.equal(g.draw(g.ctx,{x:0,y:0,angle:0},{...look,vehicle:'dirtbike'}),false);
  assert.equal(g.paintWrites.length,0);assert.equal(g.operations.length,0);
});

test('all four original rider PNGs are preserved losslessly in the embedded sources without duplicate files',()=>{
  const spec=JSON.parse(fs.readFileSync(new URL('../art/rider-sprites-prompts-v2.json',import.meta.url),'utf8'));
  assert.equal(spec.generator,'OpenAI built-in image_gen');assert.equal(spec.prompts.length,4);
  const embedded=fs.readFileSync(new URL('../public/rider-art.js',import.meta.url),'utf8'),context=vm.createContext({});
  vm.runInContext(embedded,context);
  for(const {id,output,sourceSha256} of spec.prompts){
    const entry=context.DustlineRiderArt[id];assert.ok(entry.front[0]>entry.rear[0]);
    assert.equal(entry.asset,output.replace(/^public\//,''),'metadata retains the original generated filename');
    const bytes=Buffer.from(entry.src.split(',')[1],'base64');
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(bytes[25],6);
    assert.ok(bytes.readUInt32BE(16)>=1500);assert.ok(bytes.readUInt32BE(20)>=1000);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sourceSha256,'embedded art matches the original source bytes exactly');
    assert.equal(fs.existsSync(new URL(`../${output}`,import.meta.url)),false,'runtime never needs a second PNG copy');
  }
});
