import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

// Exercise the actual UI and animation loop without a browser dependency.
// Drawing is checked for invalid numeric arguments; visual QA needs a browser.
function createGame({width=1280,height=720,imageState='loaded',decodeState='ready',idleCallbacks=false,initialStorage={},capturePaths=false,refreshRate=60}={}){
  const listeners={},elements=new Map(),touchButtons=new Map(),timers=[],saved={...initialStorage},imageObjects=[],pendingDecodes=[],imageRequests=[],imageDraws=[],colors=new Set(),strokes=[],fills=[],patterns=[],paintOrder=[],spriteDraws=[],spritePoses=[];let active,frame,now=0,observedRide,observedCamera,resizeCallback,currentPath=[];
  const drawing=new Proxy({
    createLinearGradient:()=>({addColorStop(){}}),
    createPattern(source,repetition){const pattern={source,repetition};patterns.push(pattern);return pattern;},
    drawImage(image,x,y,w,h){for(const n of [x,y,w,h])assert.ok(Number.isFinite(n));assert.ok(w>0&&h>0);imageDraws.push({src:image.src,backdrop:image.dataset?.backdrop,terrainPreview:image.dataset?.terrainPreview,x,y,w,h});if(capturePaths)paintOrder.push({op:'image',src:image.src});}
  },{get(target,key){return key in target?target[key]:(...args)=>{
    if(key==='fill'||key==='fillRect')colors.add(target.fillStyle);if(key==='stroke')colors.add(target.strokeStyle);
    if(capturePaths&&(key==='fillRect'||key==='fill'||key==='stroke'))paintOrder.push({op:key,color:key==='stroke'?target.strokeStyle:target.fillStyle});
    if(capturePaths&&key==='clip')paintOrder.push({op:'clip',points:currentPath.slice()});
    if(capturePaths){if(key==='beginPath')currentPath=[];if(key==='moveTo'||key==='lineTo')currentPath.push(args);if(key==='stroke')strokes.push({color:target.strokeStyle,width:target.lineWidth,points:currentPath.slice()});if(key==='fill')fills.push({color:target.fillStyle,points:currentPath.slice()});}
    for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a),`${String(key)} receives finite arguments`);
  };}});
  function element(id){
    if(elements.has(id))return elements.get(id);
    const classes=new Set(),handlers={};let parsedSource=null,parsed=[],revision=0;
    const el={id,tagName:id==='game'?'CANVAS':'BUTTON',style:{setProperty(){}},dataset:{},attributes:{},children:[],hidden:id==='overlay',textContent:'',innerHTML:'',
      classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c),toggle(c,value){value=value??!classes.has(c);value?classes.add(c):classes.delete(c);return value;}},
      addEventListener(type,fn){(handlers[type]??=[]).push(fn);},
      dispatch(type,event){for(const fn of handlers[type]||[])fn(event);},
      focus(){active=el;},setAttribute(name,value){el.attributes[name]=String(value);},getAttribute:name=>el.attributes[name],getBoundingClientRect:()=>({width,height}),getContext(){el.contextCalls=(el.contextCalls||0)+1;return drawing;},
      append(child){el.children.push(child);},setPointerCapture(){},
      querySelector:selector=>children(selector)[0]||null,querySelectorAll:selector=>children(selector)
    };
    function children(selector){
      if(id!=='modal')return [];
      if(parsedSource!==el.innerHTML){
        parsedSource=el.innerHTML;parsed=[];revision++;
        for(const [index,match] of [...el.innerHTML.matchAll(/<(button|input|canvas|a)\b([^>]*)>/g)].entries()){
          const node=element(`modal-child-${revision}-${index}`);node.tagName=match[1].toUpperCase();
          for(const attr of match[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)){
            node.attributes[attr[1]]=attr[2]??'';
            if(attr[1].startsWith('data-'))node.dataset[attr[1].slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=attr[2]??'';
          }
          node.value=node.attributes.value||'';
          for(const c of (node.attributes.class||'').split(/\s+/))if(c)node.classList.add(c);
          parsed.push(node);
        }
      }
      return parsed.filter(node=>selector.split(',').some(part=>{
        const attr=part.match(/^([a-z]+)?\[([\w-]+)(?:="([^"]*)")?\]$/i);
        return attr?(!attr[1]||node.tagName===attr[1].toUpperCase())&&Object.hasOwn(node.attributes,attr[2])&&(attr[3]===undefined||node.attributes[attr[2]]===attr[3]):node.tagName===part.toUpperCase();
      }));
    }
    elements.set(id,el);return el;
  }
  const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  for(const [,id] of html.matchAll(/id="([^"]+)"/g))element(id);
  for(const [,key] of html.matchAll(/<button\b[^>]*data-key="([^"]+)"/g)){
    const button=element(`touch-${key}`);button.dataset.key=key;touchButtons.set(key,button);
  }
  const sandbox={console,Math,devicePixelRatio:1,
    // UI tests check which sprite and paint are requested; pixel processing
    // and delayed decoding are exercised by rider-sprites.test.mjs.
    DustlineSprites:{prepare:()=>true,draw(ctx,ride,look){spriteDraws.push({...look});spritePoses.push({x:ride.x,y:ride.y,angle:ride.angle,wheelSpin:ride.wheelSpin});ctx.drawImage({src:`embedded-rider:${look.vehicle}`},ride.x-55,ride.y-95,110,115);return true;}},
    Image:class{
      constructor(){imageObjects.push(this);}
      set src(value){this._src=value;imageRequests.push(value);this.naturalWidth=imageState==='loaded'?1254:0;this.naturalHeight=imageState==='loaded'?1254:0;if(imageState==='loaded')this.onload?.();else if(imageState==='failed')this.onerror?.();}
      get src(){return this._src;}
      decode(){this.decodeCalls=(this.decodeCalls||0)+1;return {then:(resolve,reject)=>{if(decodeState==='pending')pendingDecodes.push({image:this,resolve,reject});else resolve();}};}
    },
    document:{body:element('body'),documentElement:element('root'),getElementById:id=>elements.get(id)||null,createElement:()=>element(`created-${elements.size}`),get activeElement(){return active;},querySelectorAll:selector=>selector==='[data-key]'?[...touchButtons.values()]:[],addEventListener(type,fn){listeners[`document:${type}`]=fn;}},
    window:{addEventListener(type,fn){listeners[type]=fn;}},
    localStorage:{getItem:key=>saved[key]??null,setItem:(key,value)=>saved[key]=value},
    ResizeObserver:class{constructor(callback){resizeCallback=callback;}observe(){resizeCallback();}},
    requestAnimationFrame:fn=>frame=fn,
    setTimeout:(fn,delay)=>timers.push({fn,at:now+delay})
  };
  if(idleCallbacks)sandbox.requestIdleCallback=fn=>timers.push({fn:()=>fn({didTimeout:false,timeRemaining:()=>8}),at:now+16});
  const context=vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(new URL('../public/engine.js',import.meta.url),'utf8'),context,{filename:'engine.js'});
  const OriginalRide=context.DustlineEngine.Ride;
  context.DustlineEngine.Ride=class extends OriginalRide{constructor(...args){super(...args);observedRide=this;}};
  const OriginalCamera=context.DustlineEngine.Camera;
  context.DustlineEngine.Camera=class extends OriginalCamera{constructor(...args){super(...args);observedCamera=this;}};
  vm.runInContext(fs.readFileSync(new URL('../public/rider.js',import.meta.url),'utf8'),context,{filename:'rider.js'});
  vm.runInContext(fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8'),context,{filename:'game.js'});
  const key=(key,type='keydown',options={})=>listeners[type]({key,preventDefault(){},repeat:false,...options});
  function advance(seconds,balance=false){for(let i=0;i<Math.ceil(seconds*refreshRate);i++){
    if(balance&&observedRide?.finished)break;
    if(balance&&observedRide){
      const {slope,angleDiff}=context.DustlineEngine;
      const correction=8*angleDiff(Math.atan(slope(observedRide.track,observedRide.x+80)),observedRide.angle)-observedRide.omega*3;
      key('ArrowLeft','keyup');key('ArrowRight','keyup');
      if(correction>.5)key('ArrowRight');if(correction<-.5)key('ArrowLeft');
    }
    now+=1000/refreshRate;imageDraws.length=0;strokes.length=0;fills.length=0;paintOrder.length=0;spriteDraws.length=0;spritePoses.length=0;colors.clear();frame(now);for(const t of timers.filter(t=>!t.done&&t.at<=now)){t.done=true;t.fn();}}}
  function action(name){element('modal').dispatch('click',{target:{closest:()=>({dataset:{action:name}})}});}
  function selectTrack(index){element('modal').dispatch('click',{target:{closest:()=>({dataset:{track:String(index)}})}});}
  function selectVehicle(vehicle){element('modal').dispatch('click',{target:{closest:()=>({dataset:{vehicle}})}});}
  function setColor(key,value){const input=element('modal').querySelectorAll('[data-color]').find(el=>el.dataset.color===key);input.value=value;element('modal').dispatch('input',{target:input});}
  function fall(){
    observedRide.x=180;observedRide.y=context.DustlineEngine.terrain(observedRide.track,180)-43;
    observedRide.angle=Math.PI;observedRide.groundGrace=0;observedRide.contacts=0;
    advance(.05);
  }
  function settleDecodes(src,reject=false){for(const pending of pendingDecodes.splice(0))if(!src||pending.image.src===src)(reject?pending.reject:pending.resolve)();else pendingDecodes.push(pending);}
  function resizeViewport(w,h){width=w;height=h;resizeCallback();}
  return {element,key,advance,action,selectTrack,fall,saved,touchButtons,resizeViewport,imageObjects,resolveDecodes:src=>settleDecodes(src),rejectDecodes:src=>settleDecodes(src,true),imageRequests,imageDraws,colors,strokes,fills,patterns,paintOrder,spriteDraws,spritePoses,selectVehicle,setColor,engine:context.DustlineEngine,get activeElement(){return active;},get ride(){return observedRide;},get camera(){return observedCamera;}};
}

test('touch throttle only accelerates while held and rotation releases input while widening the view',()=>{
  const g=createGame({width:390,height:844}),up=g.touchButtons.get('ArrowUp');
  g.ride.track={...g.ride.track,points:[[0,500],[100000,500]],gaps:[],length:100000};
  assert.equal(up.classList.contains('held'),false);g.advance(.1);assert.equal(g.ride.vx,0);
  const pointer={preventDefault(){},pointerId:1};up.dispatch('pointerdown',pointer);g.advance(.25);
  assert.ok(g.ride.vx>100);assert.equal(up.classList.contains('held'),true);
  up.dispatch('pointerup',pointer);const releasedSpeed=g.ride.vx;g.advance(.15);
  assert.ok(g.ride.vx<releasedSpeed);assert.equal(up.classList.contains('held'),false);
  up.dispatch('pointerdown',pointer);g.advance(.1);const portraitWidth=390/g.camera.baseScale;
  g.resizeViewport(844,390);assert.ok(844/g.camera.baseScale>portraitWidth*2.4);
  assert.ok([...g.touchButtons.values()].every(button=>!button.classList.contains('held')),'rotation clears every pressed highlight');
  const rotatedSpeed=g.ride.vx;g.advance(.15);assert.ok(g.ride.vx<rotatedSpeed,'rotation cannot leave throttle stuck on');
  up.dispatch('pointerdown',pointer);g.advance(.1);up.dispatch('pointercancel',pointer);
  assert.equal(up.classList.contains('held'),false);
});

test('every shipped image file is requested by the game and every requested image file exists',()=>{
  const g=createGame();
  for(let i=0;i<g.engine.TRACKS.length;i++){g.selectTrack(i);g.advance(.02);}
  const requested=[...new Set(g.imageRequests.filter(src=>src.startsWith('assets/')))].sort(),shipped=[];
  function visit(directory,prefix){
    for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
      if(entry.isDirectory())visit(new URL(`${entry.name}/`,directory),`${prefix}${entry.name}/`);
      else shipped.push(`${prefix}${entry.name}`);
    }
  }
  visit(new URL('../public/assets/',import.meta.url),'assets/');
  assert.deepEqual(shipped.sort(),requested,'the asset directory contains only production images, with no missing or unused files');
});

test('playing one track warms all graphics and repeated track switches reuse every panorama and picker preview',()=>{
  for(const idleCallbacks of [false,true]){
    const g=createGame({idleCallbacks});g.key('ArrowUp');g.advance(1);
    assert.equal(g.ride.track.id,'desert');assert.ok(g.ride.time>.9&&g.ride.x>180,'background preparation never pauses the ride');
    assert.equal(new Set(g.imageRequests).size,33,'all terrain, prop, material and effect images preload without visiting other tracks');
    assert.ok(g.imageObjects.every(image=>image.decodeCalls===1),'images are decoded before their prepared canvases are marked ready');
    const requests=g.imageRequests.length,patterns=g.patterns.length;
    for(const index of [7,2,5,0,6,3,1,4,7,0,5,6]){
      g.selectTrack(index);g.advance(1/60);
      assert.ok(g.imageDraws.some(d=>d.backdrop===g.ride.track.id),'a warmed track draws its panorama on the very first frame');
      g.imageDraws.length=0;g.element('choose-track').onclick();
      assert.equal(g.element('modal').querySelectorAll('[data-track-preview]').length,8);
      assert.equal(new Set(g.imageDraws.filter(d=>d.terrainPreview).map(d=>d.terrainPreview)).size,8,'all eight picker cards paint from cached canvases during the click');
      assert.doesNotMatch(g.element('modal').innerHTML,/<img|loading="lazy"/);
      assert.equal(g.imageRequests.length,requests,'switching tracks and opening the picker start no additional image loads');
      assert.equal(g.patterns.length,patterns,'track materials are already prepared too');g.action('close');
    }
  }
});

test('pending decodes keep play and the picker responsive, then update previews while the modal stays open',()=>{
  const g=createGame({decodeState:'pending'});g.key('ArrowUp');g.advance(1);
  assert.ok(g.ride.time>.9);assert.equal(g.imageObjects.length,33);assert.ok(!g.imageDraws.some(d=>d.backdrop));
  const requests=g.imageRequests.length;g.element('choose-track').onclick();
  assert.equal(g.element('overlay').hidden,false);assert.equal(g.element('modal').querySelectorAll('[data-track-preview]').length,8);
  assert.equal(g.imageRequests.length,requests,'opening the picker reuses the in-flight requests');
  for(const track of g.engine.TRACKS)assert.equal(g.imageObjects.find(image=>image.src===track.background).fetchPriority,'high','visible center panels take priority');
  const meadow=g.engine.TRACKS[1];g.resolveDecodes(meadow.background);g.advance(1/60);
  assert.ok(g.imageDraws.some(d=>d.terrainPreview===meadow.id),'a center panel becomes a preview without waiting for its side panels');
  for(const panel of g.engine.TRACKS[7].backgroundPanels)g.resolveDecodes(panel);
  g.selectTrack(7);g.advance(1/60);
  assert.ok(g.imageDraws.some(d=>d.backdrop==='rift'),'selecting a decoded track promotes its pending composition before the next idle task');
  g.resolveDecodes();g.advance(1);g.action('close');g.imageDraws.length=0;g.element('choose-track').onclick();
  assert.equal(new Set(g.imageDraws.filter(d=>d.terrainPreview).map(d=>d.terrainPreview)).size,8);
  g.action('close');g.selectTrack(7);g.advance(1/60);
  assert.ok(g.imageDraws.some(d=>d.backdrop==='rift'));assert.equal(g.imageRequests.length,requests);
});

test('one failed decode does not stop other tracks from warming or block the picker',()=>{
  const g=createGame({decodeState:'pending'});g.advance(1);
  g.rejectDecodes(g.engine.TRACKS[3].backgroundPanels[0]);g.resolveDecodes();g.advance(1);
  for(const index of [7,5,6,3,0]){
    g.selectTrack(index);g.advance(1/60);
    assert.equal(g.imageDraws.some(d=>d.backdrop===g.ride.track.id),index!==3,'other terrain panoramas are ready despite the failed Alpine panel');
    assert.equal(g.ride.lives,3);
  }
  g.imageDraws.length=0;g.element('choose-track').onclick();
  assert.equal(new Set(g.imageDraws.filter(d=>d.terrainPreview).map(d=>d.terrainPreview)).size,8,'a failed side panel does not remove its decoded center preview');
});

test('the game draws smooth airborne poses between physics steps and keeps that phase through pause',()=>{
  const g=createGame({refreshRate:144});g.selectTrack(0);
  g.ride.track={...g.ride.track,gravity:0,length:1e8,points:[[0,1e5],[1e8,1e5]],gaps:[],checkpoints:[180]};
  g.ride.x=1000;g.ride.y=-2000;g.ride.vx=620;g.ride.vy=0;g.ride.contacts=0;g.advance(.2);
  let previous=g.spritePoses[0].x;
  for(let i=0;i<40;i++){
    g.advance(1/144);const x=g.spritePoses[0].x;
    assert.ok(Math.abs((x-previous)-g.ride.vx/144)<.02,'every display frame advances smoothly even without a physics tick');previous=x;
  }
  const frozen=g.spritePoses[0].x;g.key('Escape');g.advance(.1);assert.equal(g.spritePoses[0].x,frozen);
  g.key('Escape');g.advance(1/144);assert.ok(Math.abs(g.spritePoses[0].x-frozen-g.ride.vx/144)<.02,'resuming does not shift the interpolation phase');
});

test('Desert Run draws its generated sandstone as one cached repeating material with a playable fallback',()=>{
  const g=createGame();g.advance(.05);
  const material=g.patterns.find(p=>p.source.width===1024&&p.source.height===1024);
  assert.ok(material);assert.equal(material.repetition,'repeat');assert.ok(g.colors.has(material));
  g.key('ArrowUp');g.advance(1);assert.ok(g.ride.x>180);
  assert.ok(g.colors.has(material));assert.equal(g.patterns.filter(p=>p.source.width===1024).length,1,'the same material is reused while other tracks warm up');
  for(const imageState of ['pending','failed']){
    const fallback=createGame({imageState});fallback.key('ArrowUp');fallback.advance(.3);
    assert.ok(fallback.ride.x>180);assert.equal(fallback.ride.lives,3);
    assert.ok(!fallback.patterns.some(p=>p.source.width===1024),'an unavailable image never becomes the sandstone pattern');
  }
});

test('Stunt Park rockets collect, fire with Space or tap, pause and reset cleanly',()=>{
  const g=createGame();g.advance(.05);assert.equal(g.element('rocket-boost').hidden,true);
  g.selectTrack(2);assert.equal(g.element('rocket-boost').hidden,false);assert.equal(g.element('rocket-boost').disabled,true);
  g.key(' ');assert.equal(g.ride.boostRemaining,0,'empty inventory cannot fire');
  g.key('ArrowUp');g.advance(.85);g.key('ArrowUp','keyup');
  assert.equal(g.ride.rocketAmmo,1);assert.equal(g.element('rocket-count').textContent,'1');assert.equal(g.element('rocket-boost').disabled,false);
  g.key(' ','keydown',{repeat:true});assert.equal(g.ride.rocketAmmo,1,'holding Space cannot spend a rocket');
  g.key(' ');assert.equal(g.ride.rocketAmmo,0);assert.ok(g.ride.boostRemaining>0);g.advance(.1);
  assert.ok(g.element('rocket-boost').classList.contains('boosting'));
  g.key('Escape');const remaining=g.ride.boostRemaining;g.ride.rocketAmmo=1;g.advance(.5);g.key(' ');
  assert.equal(g.ride.boostRemaining,remaining);assert.equal(g.ride.rocketAmmo,1,'Space inside a modal never fires');
  g.key('Escape');g.advance(.02);assert.ok(g.ride.boostRemaining<remaining);
  g.ride.boostRemaining=0;g.element('rocket-boost').onclick();assert.equal(g.ride.rocketAmmo,0);assert.ok(g.ride.boostRemaining>0);
  g.selectTrack(2);assert.equal(g.ride.rocketAmmo,0);assert.equal(g.ride.collectedRockets.size,0);assert.equal(g.ride.boostRemaining,0);
  g.selectTrack(0);assert.equal(g.element('rocket-boost').hidden,true);g.key(' ');assert.equal(g.ride.boostRemaining,0);
});

test('Rainbow Orbit road boost graphics follow the ribbon, animate and freeze with pause',()=>{
  const g=createGame({capturePaths:true});g.selectTrack(6);
  const pad=g.ride.track.boostPads[0];g.ride.checkpoint=pad.a+70;g.ride.reset();g.key('ArrowUp');g.advance(.1);
  const glow=()=>g.strokes.find(s=>s.color.startsWith('rgba(255,184,48,'));
  const first=glow();assert.ok(first);assert.ok(first.points.length>90);
  assert.ok(first.points.every(([x])=>x>=pad.a&&x<=pad.b),'glow follows only the boost section');
  assert.ok(g.strokes.some(s=>s.color==='#ffd05a'&&s.points.length>6),'golden forward chevrons are drawn within the substrate');
  assert.equal(g.ride.roadBoostActive,true);g.advance(.1);assert.notEqual(glow().color,first.color,'road illumination pulses');
  g.key('Escape');g.advance(.05);const pausedGlow=glow().color,time=g.ride.time,speed=g.ride.vx;g.advance(.5);
  assert.equal(glow().color,pausedGlow);assert.equal(g.ride.time,time);assert.equal(g.ride.vx,speed);
  g.key('Escape');g.advance(.05);assert.ok(g.ride.time>time);assert.notEqual(glow().color,pausedGlow);
  g.selectTrack(0);g.advance(.05);assert.equal(glow(),undefined,'other terrains have no glowing boost road');
});

test('Alpine downhill strips render blue glowing ice within the snow road and pause their shimmer',()=>{
  const g=createGame({capturePaths:true});g.selectTrack(3);
  for(const pad of g.ride.track.boostPads){
    g.ride.checkpoint=pad.a+20;g.ride.reset();g.key('ArrowUp');g.advance(.05);
    const glow=()=>g.strokes.find(s=>s.color.startsWith('rgba(33,132,255,')&&s.points[0]?.[0]===pad.a+12);
    const first=glow();assert.ok(first);assert.ok(first.points.length>30);
    assert.ok(first.points.every(([x,y])=>x>=pad.a&&x<=pad.b&&y>=g.engine.terrain(g.ride.track,x)&&y<=g.engine.terrain(g.ride.track,x)+g.ride.track.road.depth));
    assert.ok(g.colors.has('#9feeff'),'fine frozen cracks distinguish ice from a gold boost pad');
    assert.ok(g.strokes.some(s=>s.color==='#b8f4ff'&&s.points.length>=6),'icy blue chevrons show forward acceleration');
    assert.ok(!g.strokes.some(s=>s.color==='#ffd05a'),'ice does not use the golden rainbow palette');
    g.advance(.05);assert.notEqual(glow().color,first.color);
    g.key('Escape');g.advance(.05);const frozen=JSON.stringify(glow()),time=g.ride.time;g.advance(.3);
    assert.equal(JSON.stringify(glow()),frozen);assert.equal(g.ride.time,time);g.key('Escape');g.key('ArrowUp','keyup');
  }
});

test('the opening instruction card waits for start, survives help, and dismisses when riding begins',()=>{
  const g=createGame();g.advance(2);
  assert.equal(g.element('intro').hidden,false);assert.equal(g.ride.time,0);assert.equal(g.element('score').textContent,'05000');
  g.element('help').onclick();g.action('close');assert.equal(g.element('intro').hidden,false);
  g.element('start').onclick();assert.equal(g.element('intro').hidden,true);g.advance(.2);assert.ok(g.ride.time>0);
  g.key('ArrowUp');g.advance(.3);assert.ok(g.ride.x>180);
  g.selectTrack(1);assert.equal(g.element('intro').hidden,true,'choosing another terrain starts directly');
});

test('combined score counts down, pauses, finishes and persists one personal best',()=>{
  const g=createGame();g.advance(.1);
  assert.equal(g.element('score').textContent,'05000');
  g.key('ArrowUp');g.advance(1.1);g.key('ArrowUp','keyup');
  assert.equal(g.element('elapsed-time').textContent,'00:01');
  assert.ok(g.element('intro').classList.contains('dismissed'));
  assert.notEqual(g.element('time-bonus').textContent,'5,000');
  g.key('Escape');assert.equal(g.element('overlay').hidden,false);
  const pausedBonus=g.element('time-bonus').textContent,pausedTimer=g.element('elapsed-time').textContent,pausedHand=g.element('clock-hand').style.transform;g.advance(1);
  assert.equal(g.element('time-bonus').textContent,pausedBonus);
  assert.equal(g.element('elapsed-time').textContent,pausedTimer);assert.equal(g.element('clock-hand').style.transform,pausedHand);
  g.key('Escape');assert.equal(g.element('overlay').hidden,true);
  g.key('ArrowUp');g.advance(80,true);g.key('ArrowUp','keyup');
  g.advance(1.3);
  assert.match(g.element('modal').innerHTML,/DESERT RUN COMPLETE/);
  const records=JSON.parse(g.saved['dustline-records-v3']);assert.ok(records.desert>0);
  assert.equal(Number(g.element('score').textContent),records.desert);
  assert.doesNotMatch(g.element('modal').innerHTML,/RIDE TIME/);
  g.action('next');assert.equal(g.element('track-name').textContent,'Greenfield');
  assert.equal(g.element('overlay').hidden,true);assert.equal(g.element('score').textContent,'05000');
});

test('all eight worlds render, have a selectable course and save a combined score',()=>{
  const g=createGame({width:390,height:844});
  const names=['Desert Run','Greenfield','Stunt Park','Alpine Pass','Lava Lands','Neon Rooftops','Rainbow Orbit','Portals'];
  for(let i=0;i<8;i++){
    g.element('choose-track').onclick();
    assert.match(g.element('modal').innerHTML,/CHOOSE YOUR TERRAIN/);assert.doesNotMatch(g.element('modal').innerHTML,/<small>/);
    assert.equal((g.element('modal').innerHTML.match(/data-track=/g)||[]).length,8);
    g.selectTrack(i);assert.equal(g.element('track-name').textContent,names[i]);
    g.key('ArrowUp');g.advance(80,true);g.key('ArrowUp','keyup');
    g.advance(1.3);
    assert.match(g.element('modal').innerHTML,/COMPLETE/);
    assert.equal(g.element('overlay').hidden,false);
  }
  assert.equal(Object.keys(JSON.parse(g.saved['dustline-records-v3'])).length,8);
});

test('help and menus work, the first fall recovers without a modal, and drop-in keeps the countdown running',()=>{
  const g=createGame();g.element('help').onclick();
  assert.match(g.element('modal').innerHTML,/Accelerate\. Build speed before a gap\./);
  assert.match(g.element('modal').innerHTML,/5,000/);
  g.action('close');assert.equal(g.element('overlay').hidden,true);
  g.element('choose-track').onclick();g.selectTrack(2);
  g.key('ArrowUp');g.key('ArrowUp','keyup');g.fall();g.advance(1.6);
  assert.equal(g.element('overlay').hidden,true,'a fall with lives remaining never opens a crash dialog');
  const before=Number(g.element('time-bonus').textContent.replaceAll(',',''));
  g.key('r');g.advance(1.2);
  assert.equal(g.element('overlay').hidden,true);
  assert.ok(Number(g.element('time-bonus').textContent.replaceAll(',',''))<before);
});

test('the help menu exposes the GitHub repository link and includes it in keyboard navigation',()=>{
  const g=createGame();g.element('help').onclick();
  const modal=g.element('modal'),link=modal.querySelector('a[href]'),button=modal.querySelector('button');
  assert.match(modal.innerHTML,/GitHub repository:/);assert.ok(link);
  assert.equal(link.getAttribute('href'),'https://github.com/Datamine/Motocross-2026');
  assert.equal(link.getAttribute('target'),'_blank');assert.equal(link.getAttribute('rel'),'noopener noreferrer');
  assert.equal(g.activeElement,button);g.key('Tab');assert.equal(g.activeElement,link);
  g.key('Tab','keydown',{shiftKey:true});assert.equal(g.activeElement,button);
  g.key('Escape');assert.equal(g.element('overlay').hidden,true);
  g.key('ArrowUp');g.advance(.2);assert.ok(g.ride.time>0);
});

test('the page has no header, footer tagline, scenery labels or checkpoint announcements',()=>{
  const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/<header|<footer|OFF THE BEATEN|DESERT IS YOUR PLAYGROUND|ENDLESS|RIDE TIME|checkpoint-note|coordinates/i);
  assert.match(html,/id="time-bonus"/);
  const code=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
  assert.doesNotMatch(code,/DUST YOURSELF OFF|CHECKPOINT REACHED|function sign\(|checkpointFlag|AIR TIME/);
  assert.match(fs.readFileSync(new URL('../public/engine.js',import.meta.url),'utf8'),/AIRTIME/);
});

test('lives count down to a final-score screen and Play Again starts a fresh three-life run',()=>{
  const g=createGame({width:390,height:844});g.advance(.05);
  assert.equal(g.element('lives').textContent,'3');
  g.key('ArrowUp');g.key('ArrowUp','keyup');g.ride.stuntScore=750;
  for(const remaining of [2,1]){
    g.fall();assert.equal(g.element('lives').textContent,String(remaining));
    assert.equal(g.element('overlay').hidden,true);g.advance(1.6);
  }
  g.fall();assert.equal(g.element('lives').textContent,'0');
  assert.equal(g.element('overlay').hidden,true);assert.equal(g.element('bonk').hidden,false);g.advance(.5);
  assert.equal(g.element('overlay').hidden,false);
  assert.match(g.element('modal').innerHTML,/GAME OVER/);assert.match(g.element('modal').innerHTML,/PLAY AGAIN/);
  assert.ok(g.element('modal').innerHTML.includes(g.ride.score.toLocaleString()));
  const score=g.element('score').textContent,bonus=g.element('time-bonus').textContent;
  g.advance(2);g.key('Escape');assert.equal(g.element('overlay').hidden,false);
  assert.equal(g.element('score').textContent,score);assert.equal(g.element('time-bonus').textContent,bonus);
  g.action('new');assert.equal(g.element('overlay').hidden,true);assert.equal(g.element('lives').textContent,'3');
  assert.equal(g.element('score').textContent,'05000');assert.equal(g.ride.time,0);assert.equal(g.ride.stuntScore,0);
  assert.equal(g.ride.checkpoint,180);assert.equal(g.ride.gameOver,false);
});

test('manual retries use lives and repeated retry during a drop-in does not use more',()=>{
  const g=createGame();g.key('ArrowUp');g.key('ArrowUp','keyup');
  g.key('r');assert.equal(g.element('lives').textContent,'2');
  g.key('r');assert.equal(g.element('lives').textContent,'2');g.advance(1.1);
  g.key('r');assert.equal(g.element('lives').textContent,'1');g.advance(1.1);
  g.key('r');assert.equal(g.element('lives').textContent,'0');
  assert.match(g.element('modal').innerHTML,/GAME OVER/);
});


test('each generated panorama fills the screen during high jumps and appears in the world picker',()=>{
  for(const [width,height] of [[1280,720],[390,844],[844,390]]){
    const g=createGame({width,height});
    for(let i=0;i<8;i++){
      g.selectTrack(i);
      g.ride.x=g.ride.track.length*.55;g.ride.y=-700;g.advance(.05);
      const draws=g.imageDraws.filter(d=>d.backdrop===g.ride.track.id);
      assert.ok(draws.length>0,'active world uses its generated art');
      assert.ok(draws.some(d=>d.x<=0&&d.y<=0&&d.x+d.w>=width&&d.y+d.h>=height),'panorama covers the viewport at high altitude');
      g.key('Escape');g.element('choose-track').onclick();
      assert.equal((g.element('modal').innerHTML.match(/class="track-art"/g)||[]).length,8);
      assert.ok(g.imageDraws.some(d=>d.terrainPreview===g.ride.track.id),'the active terrain card uses its already prepared canvas preview');
    }
  }
});

test('a delayed or failed image load keeps the game and fallback scenery playable',()=>{
  for(const imageState of ['pending','failed']){
    const g=createGame({imageState});g.advance(.05);
    assert.equal(g.imageDraws.filter(d=>d.backdrop).length,0);g.key('ArrowUp');g.advance(.5);
    assert.ok(g.ride.time>0);assert.equal(g.element('overlay').hidden,true);
    assert.equal(g.element('lives').textContent,'3');
  }
});

test('customization pauses the run, previews all rides and colors, saves choices and resumes',()=>{
  const g=createGame({width:390,height:844});g.key('ArrowUp');g.advance(.3);g.key('ArrowUp','keyup');
  const time=g.ride.time,lives=g.ride.lives;g.element('customize').onclick();
  assert.equal(g.element('overlay').hidden,false);assert.doesNotMatch(g.element('modal').innerHTML,/<h2|MAKE IT YOURS/);
  assert.equal(g.element('modal').querySelectorAll('[data-vehicle]').length,4);
  assert.equal(g.element('modal').querySelectorAll('[data-color]').length,5);
  g.advance(.3);assert.equal(g.ride.time,time);assert.equal(g.ride.lives,lives);
  const choices={helmet:'#12ab34',top:'#ab3412',pants:'#3412ab',bike:'#ab1234',wheels:'#34abed'};
  for(const [key,color] of Object.entries(choices))g.setColor(key,color);
  for(const vehicle of ['bicycle','scooter','cruiser','dirtbike']){
    g.selectVehicle(vehicle);g.advance(.05);
    const saved=JSON.parse(g.saved['dustline-rider-v1']);assert.equal(saved.vehicle,vehicle);
    for(const [key,color] of Object.entries(choices)){assert.equal(saved[key],color);assert.ok(g.spriteDraws.some(p=>p.vehicle===vehicle&&p[key]===color),'preview requests the selected sprite paint');}
    const buttons=g.element('modal').querySelectorAll('[data-vehicle]');assert.equal(buttons.find(b=>b.dataset.vehicle===vehicle).getAttribute('aria-pressed'),'true');
  }
  g.action('close');assert.equal(g.element('overlay').hidden,true);g.advance(.2);assert.ok(g.ride.time>time);
  g.selectTrack(1);g.advance(.05);for(const [key,color] of Object.entries(choices))assert.ok(g.spriteDraws.some(p=>p[key]===color),'colors persist into another world');
  const reloaded=createGame({initialStorage:g.saved});reloaded.element('customize').onclick();
  for(const [key,color] of Object.entries(choices))assert.equal(reloaded.element('modal').querySelectorAll('[data-color]').find(input=>input.dataset.color===key).value,color);
  reloaded.action('reset-look');assert.deepEqual(JSON.parse(reloaded.saved['dustline-rider-v1']),{vehicle:'dirtbike',helmet:'#e8e2c6',top:'#e3b44d',pants:'#3c5148',bike:'#d9593c',wheels:'#94a2ac'});
});

test('Lava Lands draws bright animated lava and bubbles in every crevice and freezes them on pause',()=>{
  const g=createGame({capturePaths:true});g.selectTrack(4);
  for(const gap of g.ride.track.gaps){
    const [a,b]=gap,level=g.engine.lavaLevel(g.ride.track,gap);
    g.ride.checkpoint=a-150;g.ride.reset();g.advance(.05);
    const waves=g.strokes.filter(s=>s.color==='#ffcf68'&&s.points[0]?.[0]===a);
    assert.equal(waves.length,1,'each visible gap has a molten surface');
    const wave=waves[0];assert.equal(wave.width,3);
    assert.ok(wave.points.every(([x,y])=>x>=a&&x<=b&&Math.abs(y-level)<3));
    const first=JSON.stringify(wave.points);g.advance(.2);
    assert.notEqual(JSON.stringify(g.strokes.find(s=>s.color==='#ffcf68'&&s.points[0]?.[0]===a).points),first,'lava ripples with the run clock');
    assert.ok(g.colors.has('#ff8e28')||g.colors.has('#ffd469'),'bubbles swell or release glowing droplets');
  }
  g.key('Escape');g.advance(.05);
  const frozen=JSON.stringify(g.strokes.filter(s=>s.color==='#ffcf68'));
  g.advance(.3);assert.equal(JSON.stringify(g.strokes.filter(s=>s.color==='#ffcf68')),frozen);
  g.key('Escape');g.advance(.1);assert.notEqual(JSON.stringify(g.strokes.filter(s=>s.color==='#ffcf68')),frozen);
  g.selectTrack(0);g.advance(.05);assert.ok(!g.strokes.some(s=>s.color==='#ffcf68'),'lava is confined to Lava Lands');
});

test('road material and the thicker rim continue down cliff walls; rainbow ribbons have rounded caps',()=>{
  const g=createGame({capturePaths:true});
  for(const index of [0,1,2,3,4,6]){
    g.selectTrack(index);const track=g.ride.track,[a]=track.gaps[0];
    // View the bank from above without colliding with higher alpine terrain.
    g.key('Escape');g.ride.x=a-45;g.ride.y=Math.min(...track.points.map(p=>p[1]))-150;
    g.ride.contacts=0;g.ride.vx=0;g.ride.vy=0;g.key('Escape');g.advance(.05);
    if(track.id==='space'){
      const outline=g.strokes.find(s=>s.color===track.road.edge&&s.points.some(p=>Math.abs(p[0]-a)<1e-8));
      assert.ok(outline,'rainbow segment has a complete outline');
      const tip=outline.points.filter(p=>Math.abs(p[0]-a)<1e-8);
      assert.ok(tip.length>=2);assert.ok(Math.max(...tip.map(p=>p[1]))-Math.min(...tip.map(p=>p[1]))<1e-6,'upper and lower edges meet at the rounded tip');
    }else{
      const rims=g.strokes.filter(s=>s.color===track.road.edge);
      assert.ok(rims.length>0);
      assert.ok(rims.every(s=>s.width===4),'top and side use the same substantial stroke');
      assert.ok(rims.some(s=>s.points.some((p,i)=>i>0&&Math.abs(p[0]-s.points[i-1][0])<1e-8&&Math.abs(p[1]-s.points[i-1][1])>900)),`${track.id} rim continues down the cliff`);
      assert.ok(g.fills.some(f=>f.color===track.road.color&&f.points.some((p,i)=>i>0&&Math.abs(p[0]-f.points[i-1][0])<1e-8&&Math.abs(p[1]-f.points[i-1][1])>900)),'the road material also continues down the cliff');
    }
  }
});


test('ride choices use the same illustrated sprites as gameplay and refresh with the selected paint',()=>{
  const g=createGame({width:390,height:844});g.element('customize').onclick();
  assert.doesNotMatch(g.element('modal').innerHTML,/<svg/,'simplified SVG thumbnails are removed');
  const canvases=g.element('modal').querySelectorAll('[data-vehicle-preview]');
  assert.equal(canvases.length,4);
  assert.deepEqual(canvases.map(c=>c.dataset.vehiclePreview),['bicycle','dirtbike','scooter','cruiser']);
  for(const canvas of canvases){
    assert.ok(canvas.contextCalls>0,'each ride choice has been drawn');
    assert.equal(canvas.getAttribute('width'),'288');assert.equal(canvas.getAttribute('height'),'192');
  }
  const before=canvases.map(c=>c.contextCalls);
  g.setColor('bike','#189ad6');g.advance(.05);
  for(let i=0;i<canvases.length;i++)assert.ok(canvases[i].contextCalls>before[i],'changing paint redraws every choice');
  assert.ok(g.spriteDraws.some(p=>p.bike==='#189ad6'));
  g.selectVehicle('scooter');assert.equal(JSON.parse(g.saved['dustline-rider-v1']).vehicle,'scooter');
});


test('the detailed panorama pans toward the finish without zooming or repeating',()=>{
  const g=createGame();g.selectTrack(0);g.advance(.05);
  const first=g.imageDraws.find(d=>d.backdrop==='desert');assert.ok(first);
  g.ride.x=g.ride.track.length*.9;g.ride.y=-500;g.advance(.05);
  const end=g.imageDraws.filter(d=>d.backdrop==='desert');assert.equal(end.length,1);
  assert.equal(end[0].w,first.w);assert.equal(end[0].h,first.h);
  assert.ok(first.x-end[0].x>1280*.25&&first.x-end[0].x<1280*.30);
});

test('the finish card opens on the flag crossing and the bike continues coasting behind it',()=>{
  for(const [width,height] of [[1280,720],[390,844],[844,390]]){
    const g=createGame({width,height});g.selectTrack(0);
    g.ride.x=g.ride.track.length-10;g.ride.y=480;g.ride.vx=350;
    g.advance(1/60);assert.equal(g.ride.finished,false);assert.equal(g.element('overlay').hidden,true);
    g.advance(1/60);assert.equal(g.ride.finished,true);
    assert.equal(g.element('overlay').hidden,false,'results open in the crossing frame');
    const x=g.ride.x,time=g.ride.time,score=g.ride.totalScore,spin=g.ride.wheelSpin;
    g.advance(.8);assert.equal(g.element('overlay').hidden,false);
    assert.ok(g.ride.x>x+100);assert.ok(g.ride.wheelSpin>spin);
    g.advance(.5);assert.equal(g.element('overlay').hidden,false);
    assert.ok(g.element('overlay').classList.contains('finish-overlay'));
    assert.ok(g.element('modal').classList.contains('finish-card'));
    assert.match(g.element('modal').innerHTML,/DESERT RUN COMPLETE/);
    assert.equal(g.ride.time,time);assert.equal(g.ride.totalScore,score);
    const shownX=g.ride.x;g.advance(.5);assert.ok(g.ride.x>shownX,'rollout continues with the result visible');
    g.action('next');assert.equal(g.element('overlay').hidden,true);
    assert.equal(g.element('modal').classList.contains('finish-card'),false);
    assert.equal(g.element('elapsed-time').textContent,'00:00');
  }
});

test('closing the finish card to view help does not reopen a delayed result',()=>{
  const g=createGame();g.selectTrack(0);g.ride.x=g.ride.track.length-2;g.ride.y=480;g.ride.vx=350;
  g.advance(.05);g.action('close');g.element('help').onclick();g.advance(1.3);
  assert.match(g.element('modal').innerHTML,/Accelerate\. Build speed before a gap\./);
  g.action('close');g.advance(.05);assert.equal(g.element('overlay').hidden,true);
});

test('the thicker rainbow road fills its full depth with six saturated color bands',()=>{
  const g=createGame({capturePaths:true});g.selectTrack(6);g.advance(.05);
  const colors=['#ff4567','#ff982e','#ffe24c','#42e589','#34baff','#9b6dff'];
  for(const color of colors)assert.ok(g.fills.some(f=>f.color===color&&f.points.length>100),'each rainbow lane is filled along the curve');
  const bands=colors.map(color=>g.fills.find(f=>f.color===color));
  const ys=bands.flatMap(f=>f.points.filter(p=>p[0]===bands[0].points[0][0]).map(p=>p[1]));
  assert.ok(Math.max(...ys)-Math.min(...ys)>=42,'color fills the full 42-unit ribbon');
});

test('head impacts show only BONK before the drop, and retries cannot bypass the impact pause',()=>{
  const g=createGame();g.selectTrack(0);g.fall();
  assert.equal(g.element('crash-label').textContent,'BONK');
  assert.equal(g.element('bonk').hidden,false);assert.equal(g.element('stunt').classList.contains('visible'),false);
  assert.equal(g.element('overlay').hidden,true);assert.equal(g.ride.dropRemaining,0);
  const y=g.ride.y,time=g.ride.time;g.key('r');g.key('ArrowUp');g.advance(.4);
  assert.equal(g.element('bonk').hidden,false);assert.equal(g.ride.y,y);assert.equal(g.ride.lives,2);
  assert.ok(g.ride.time>time,'the countdown continues during a recoverable fall');
  g.advance(.1);assert.equal(g.element('bonk').hidden,true);assert.ok(g.ride.dropRemaining>0);
  assert.equal(g.element('overlay').hidden,true);g.key('ArrowUp','keyup');g.advance(1.1);assert.equal(g.ride.dropRemaining,0);
});

test('missed crevices show OOPS for the same half-second pause before recovery',()=>{
  const g=createGame();
  for(const index of [0,3,4]){
    g.selectTrack(index);const track=g.ride.track,gap=track.gaps.find(([a,b])=>b-a>100),[a,b]=gap;
    g.ride.x=(a+b)/2;g.ride.y=index===4?g.engine.lavaLevel(track,gap)-19:g.engine.terrain(track,g.ride.x)+341;
    g.ride.contacts=0;g.ride.groundGrace=0;g.advance(.05);
    assert.equal(g.ride.lives,2);assert.equal(g.element('crash-label').textContent,'OOPS');
    assert.equal(g.element('bonk').hidden,false);assert.equal(g.element('overlay').hidden,true);
    g.advance(.4);assert.equal(g.element('bonk').hidden,false);assert.equal(g.ride.dropRemaining,0);
    g.advance(.1);assert.equal(g.element('bonk').hidden,true);assert.ok(g.ride.dropRemaining>0);
    g.advance(1.1);g.fall();assert.equal(g.element('crash-label').textContent,'BONK','a subsequent head impact restores BONK');
  }
});

test('an Alpine crevice side-wall fall displays OOPS before the normal recovery drop',()=>{
  const g=createGame();g.selectTrack(3);const track=g.ride.track,[a]=track.gaps[0];
  g.ride.x=a+12;g.ride.y=g.engine.terrain(track,g.ride.x)+180;g.ride.angle=-.6;
  g.ride.contacts=0;g.ride.groundGrace=0;g.advance(.05);
  assert.equal(g.element('crash-label').textContent,'OOPS');assert.equal(g.element('bonk').hidden,false);assert.equal(g.ride.lives,2);
  g.advance(.4);assert.equal(g.element('crash-label').textContent,'OOPS');assert.equal(g.element('bonk').hidden,false);
  g.advance(.1);assert.equal(g.element('bonk').hidden,true);assert.ok(g.ride.dropRemaining>0);assert.equal(g.element('overlay').hidden,true);
});

test('Rainbow Orbit uses one generated shooting star per run, pauses its flight, and resets on a new run',()=>{
  const g=createGame();
  const inFlight=()=>g.imageDraws.some(d=>d.src?.endsWith('shooting-star-v1.png'));
  const reachMeteor=()=>{g.ride.x=g.ride.track.length*.4;g.ride.y=-600;g.ride.contacts=0;g.ride.vx=0;g.ride.vy=0;g.advance(.1);};
  g.selectTrack(6);g.advance(.05);assert.equal(inFlight(),false);
  reachMeteor();assert.equal(inFlight(),true);
  g.key('Escape');const time=g.ride.time;g.advance(.5);
  assert.equal(g.ride.time,time);assert.equal(inFlight(),true,'pausing preserves the shooting star in flight');
  g.key('Escape');g.advance(1.7);assert.equal(inFlight(),false);
  g.ride.x=180;g.advance(.05);reachMeteor();assert.equal(inFlight(),false,'crossing the trigger again does not repeat the event');
  g.key('r');g.advance(1.1);reachMeteor();assert.equal(inFlight(),false,'using a life does not repeat the event');
  g.selectTrack(6);reachMeteor();assert.equal(inFlight(),true,'starting a fresh run allows a new shooting star');
  g.selectTrack(0);g.advance(.05);assert.equal(inFlight(),false,'other terrains never show the space effect');
});

test('Portals portal transit keeps the run active, pauses cleanly, and retries from the exit checkpoint',()=>{
  const g=createGame();g.selectTrack(7);const gate=g.ride.track.portals[0].blue,pair=g.ride.track.portals[0];
  g.ride.x=gate.x-6;g.ride.y=gate.y+40;g.ride.vx=400;g.ride.vy=0;g.ride.contacts=0;g.ride.stuntScore=750;
  g.advance(.05);assert.equal(g.ride.portalPasses,1);assert.ok(g.ride.x>pair.orange.x);
  assert.equal(g.element('track-name').textContent,'Portals');assert.equal(g.element('overlay').hidden,true);
  assert.equal(g.ride.stuntScore,750);assert.equal(g.ride.lives,3);
  g.key('Escape');const x=g.ride.x,time=g.ride.time;g.advance(.4);
  assert.equal(g.ride.x,x);assert.equal(g.ride.time,time);g.key('Escape');g.key('r');
  assert.equal(g.ride.lives,2);assert.equal(g.ride.x,pair.checkpoint);assert.equal(g.ride.dropRemaining,1);
  assert.equal(g.ride.portalPasses,1);assert.equal(g.ride.stuntScore,750);assert.equal(g.element('overlay').hidden,true);
});

test('the vertical portal loop charges, pauses, launches with the arrow keys, and clears on recovery',()=>{
  const g=createGame();g.selectTrack(7);const track=g.ride.track,loop=track.portals.find(p=>p.loop),pit=track.sections.find(s=>s.name==='portalPit');
  g.element('help').onclick();assert.match(g.element('modal').innerHTML,/Slow into the first pit/);assert.match(g.element('modal').innerHTML,/Stay level to build speed/);g.action('close');
  g.ride.checkpoint=pit.start+190;g.ride.reset();g.ride.vx=200;g.advance(4);
  assert.equal(g.ride.activeLoop,loop.id);assert.ok(g.ride.portalPasses>=7);assert.ok(g.ride.vy>2000);assert.equal(g.ride.lives,3);
  assert.equal(g.element('overlay').hidden,true);assert.equal(g.ride.stuntScore,0);
  g.key('Escape');const frozen={x:g.ride.x,y:g.ride.y,vy:g.ride.vy,passes:g.ride.portalPasses,time:g.ride.time};g.advance(.5);
  assert.deepEqual({x:g.ride.x,y:g.ride.y,vy:g.ride.vy,passes:g.ride.portalPasses,time:g.ride.time},frozen);
  g.key('Escape');g.advance(.1);assert.ok(g.ride.time>frozen.time);
  g.key('ArrowLeft');g.advance(.4);g.key('ArrowLeft','keyup');
  assert.equal(g.ride.activeLoop,null);assert.equal(g.ride.portalMomentum,true);assert.ok(g.ride.vx>1800);assert.ok(g.ride.vy<0);
  assert.equal(g.ride.lives,3);const checkpoint=g.ride.checkpoint;g.key('r');
  assert.equal(g.ride.activeLoop,null);assert.equal(g.ride.portalMomentum,false);assert.equal(g.ride.x,checkpoint);
  assert.equal(g.ride.lives,2);assert.equal(g.ride.dropRemaining,1);assert.equal(g.element('overlay').hidden,true);
});

test('Neon Rooftops renders generated equipment and stays playable while its materials load or fail',()=>{
  for(const imageState of ['loaded','pending','failed']){
    const g=createGame({imageState});g.selectTrack(5);g.advance(.05);
    const equipment=g.imageDraws.some(d=>d.src?.startsWith('assets/city/')&&/hvac|water-tank/.test(d.src));
    assert.equal(equipment,imageState==='loaded');
    g.key('ArrowUp');g.advance(.4);assert.ok(g.ride.time>0);assert.ok(g.ride.x>180);
    assert.equal(g.ride.lives,3);assert.equal(g.element('overlay').hidden,true);
  }
});

test('sparse rooftop props render their four distinct illustrations and the opening roof spans the left edge',()=>{
  const g=createGame({capturePaths:true});g.selectTrack(5);g.advance(.05);
  assert.ok(g.strokes.some(s=>s.color==='#d0e5e2'&&s.points.some(([x])=>x<-100)),'the road continues past the left of the opening view');
  for(const prop of g.ride.track.roofProps){
    g.ride.checkpoint=prop.x;g.ride.reset();g.advance(.05);
    const props=g.imageDraws.filter(d=>/assets\/city\/(hvac|water-tank|satellite-dish|solar-array)-v1\.png$/.test(d.src||''));
    assert.ok(props.some(d=>d.src===`assets/city/${prop.id}-v1.png`),prop.id+' is drawn at its authored location');
    assert.equal(props.length,1,'an ordinary viewport is not crowded with repeated equipment');
    const propPass=g.paintOrder.findIndex(p=>p.op==='image'&&p.src===`assets/city/${prop.id}-v1.png`),foregroundPass=g.paintOrder.findIndex(p=>p.op==='fillRect'&&p.color==='#152034');
    assert.ok(propPass>=0&&propPass<foregroundPass,'all equipment is behind every building and road substrate');
  }
});

test('Neon Rooftops clips every building below the deck and draws its full riding surface last',()=>{
  const g=createGame({capturePaths:true});g.selectTrack(5);
  const track=g.ride.track,d=track.road.depth,material=g.patterns.find(p=>p.source.width===256&&p.source.height===256);
  for(const x of [180,...track.roofRamps.slice(0,6).map(r=>(r.a+r.b)/2)]){
    g.ride.checkpoint=x;g.ride.reset();g.advance(.05);
    const below=g.paintOrder.find(p=>p.op==='clip'&&p.points.some(([xx,yy])=>yy>g.engine.terrain(track,xx)+500));
    assert.ok(below,'all facade imagery is clipped below the road');
    for(const [xx,yy] of below.points)assert.ok(yy>=g.engine.surface(track,xx)+d-1e-6,'roof caps cannot extend above the underside');
    const deck=g.fills.find(p=>p.color===material&&p.points.length>100);assert.ok(deck,'a continuous foreground deck covers flats and curves');
    for(const [xx,yy] of deck.points){
      const surface=g.engine.surface(track,xx);assert.notEqual(surface,null);
      assert.ok(yy>=surface-1e-6&&yy<=surface+d+1e-6,'foreground material follows the exact collision surface and thickness');
    }
    const facade=g.paintOrder.findLastIndex(p=>p.op==='fillRect'&&p.color==='#4e5b70'),foreground=g.paintOrder.findLastIndex(p=>p.op==='stroke'&&p.color==='#d0e5e2');
    assert.ok(foreground>facade,'building rectangles are finished before the road rim is drawn');
  }
});
