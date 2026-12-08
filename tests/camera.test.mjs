import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/engine.js';
const {Camera,Ride,TRACKS,terrain,surface,slope,angleDiff,backdropFrame}=globalThis.DustlineEngine;
function assertRiderVisible(frame,ride,height){
  const center=ride.y-34*Math.cos(ride.angle),halfHeight=57*Math.abs(Math.cos(ride.angle))+56*Math.abs(Math.sin(ride.angle));
  assert.ok((ride.y-110-frame.y)*frame.scale>=height*.045-1e-6,'the full rotating rider stays visible at the top');
  assert.ok((center+halfHeight+6-frame.y)*frame.scale<=height*.91+1e-6,'the rider stays visible at the bottom');
}
const riderPosition=(frame,ride,height)=>(ride.y-34*Math.cos(ride.angle)-frame.y)*frame.scale/height;

test('riding and opening views put the character 25–30% above the bottom with less ground filling the screen',()=>{
  for(const [width,height] of [[1280,720],[390,844],[844,390]]){
    const r=new Ride(),camera=new Camera(width,height);
    const expected=Math.min(height/900,width/1000)*1.2*(width>height&&height<=600?.8:1);
    assert.equal(camera.baseScale,expected,'compact landscape uses its own wider fixed view');
    for(const intro of [false,true]){
      const f=camera.update(r,0,{snap:true,intro});assertRiderVisible(f,r,height);
      const position=riderPosition(f,r,height);assert.ok(position>=.70-1e-6&&position<=.75+1e-6);
      const ground=(terrain(r.track,r.x)-f.y)*f.scale/height;
      assert.ok(ground>.72&&ground<.83,'only the lower part of the screen is filled with earth');assert.equal(f.scale,camera.baseScale);
    }
  }
});

test('rotating a phone reveals more horizontal terrain and keeps the new zoom fixed during jumps',()=>{
  for(const [short,long] of [[360,800],[390,844],[430,932]]){
    const r=new Ride(),camera=new Camera(short,long),portrait=camera.update(r,0,{snap:true});
    camera.resize(long,short);const landscape=camera.update(r,0,{snap:true});
    const oldLandscapeWidth=long/(Math.min(short/900,long/1000)*1.2);
    assert.ok(Math.abs(landscape.viewW/oldLandscapeWidth-1.25)<1e-8,'landscape gains 25% over the previous framing');
    assert.ok(landscape.viewW>portrait.viewW*2.4,'rotation gives a substantially wider look ahead');
    for(const altitude of [75,300,800,300,0]){
      r.y=480-altitude;r.contacts=altitude?0:2;
      const f=camera.update(r,1/60);assert.equal(f.scale,landscape.scale);assertRiderVisible(f,r,short);
    }
    camera.resize(short,long);r.y=480;r.contacts=2;
    assert.deepEqual(camera.update(r,0,{snap:true}),portrait,'portrait framing returns when the phone is turned back');
  }
});

test('starting from the opening view keeps exactly the gameplay framing without a camera drift',()=>{
  for(const [width,height] of [[1280,720],[390,844],[844,390]])for(const track of TRACKS){
    const r=new Ride(track),camera=new Camera(width,height),opening=camera.update(r,0,{snap:true,intro:true});
    assert.ok(Math.abs((r.x-opening.x)/opening.viewW-.30)<1e-8,'the opening already uses the riding horizontal position');
    for(let i=0;i<120;i++){
      const playing=camera.update(r,1/60,{intro:false});
      assert.equal(playing.x,opening.x);assert.equal(playing.y,opening.y);assert.equal(playing.scale,opening.scale);
    }
    const direct=new Camera(width,height).update(r,0,{snap:true});
    assert.deepEqual(opening,direct,'opening and direct gameplay start in the same view');
  }
});

test('high jumps and landings never change zoom on desktop, portrait or landscape',()=>{
  for(const [width,height] of [[1280,720],[390,844],[844,390]]){
    const r=new Ride(TRACKS[6]),camera=new Camera(width,height),initial=camera.update(r,0,{snap:true});
    const [a,b]=r.track.gaps[0];r.x=(a+b)/2;r.vx=620;r.contacts=0;
    for(const altitude of [100,400,800,1100,800,400,100,20]){
      r.y=terrain(r.track,r.x)-altitude;
      const f=camera.update(r,1/60);assertRiderVisible(f,r,height);
      assert.equal(f.scale,initial.scale,'jump height does not zoom the scene');
      assert.equal(f.viewW,initial.viewW);assert.equal(f.viewH,initial.viewH);
    }
  }
});

test('the rider moves upward during ordinary jumps while the vertical map stays completely still',()=>{
  const r=new Ride(),camera=new Camera(1280,720),before=camera.update(r,0,{snap:true});
  r.contacts=0;r.y-=75;r.vy=-100;
  let f;for(let i=0;i<20;i++)f=camera.update(r,1/60);
  assert.equal(f.y,before.y,'an ordinary jump never moves the map vertically');assert.equal(f.scale,before.scale);
  assert.ok(riderPosition(f,r,720)<riderPosition(before,new Ride(),720)-.07,'the character visibly rises on screen');
});

test('rising from the lower quarter through mid-screen leaves the road and camera still',()=>{
  for(const [width,height] of [[1280,720],[390,844],[844,390]]){
    const r=new Ride(),camera=new Camera(width,height),start=camera.update(r,0,{snap:true});
    r.contacts=0;r.vy=-250;
    for(const screenPosition of [.65,.60,.50,.40]){
      r.y=start.y+34+start.viewH*screenPosition;
      for(let i=0;i<30;i++){
        const f=camera.update(r,1/60);assert.equal(f.y,start.y);assertRiderVisible(f,r,height);
        assert.ok((terrain(r.track,r.x)-f.y)/f.viewH<.85,'road stays in view throughout the jump');
      }
    }
  }
});

test('a large ballistic jump keeps the landing visible and returns much faster on descent',()=>{
  const track={...TRACKS[0],points:[[0,500],[20000,500]],gaps:[],length:18000};
  const r=new Ride(track),camera=new Camera(1280,720),start=camera.update(r,0,{snap:true});
  r.contacts=0;r.vy=-750;let peakShift=0;
  for(let i=0;i<139;i++){
    r.y+=r.vy/60;r.vy+=650/60;if(r.y>=480){r.y=480;r.vy=0;r.contacts=2;}
    const f=camera.update(r,1/60);assertRiderVisible(f,r,720);assert.equal(f.scale,start.scale);
    assert.ok((500-f.y)/f.viewH<.90,'the road never vanishes during ascent, apex or descent');
    peakShift=Math.max(peakShift,start.y-f.y);
    if(i===110)assert.ok(Math.abs(f.y-start.y)<1,'camera is already back before the rider lands');
  }
  assert.ok(peakShift>10&&peakShift<45,'only the highest part of a large jump gently lifts the view');
  const upward=new Camera(1280,720),downward=new Camera(1280,720);
  upward.update(r,0,{snap:true});downward.update(r,0,{snap:true});r.contacts=0;
  r.y=80;r.vy=-200;upward.y=start.y;upward.update(r,1/60);
  r.y=140;r.vy=400;downward.y=start.y-100;downward.update(r,1/60);
  assert.ok(downward.y-(start.y-100)>4*(start.y-upward.y),'descent recovery is substantially faster than upward panning');
});

test('recovery drops and high portal exits show the landing before the rider comes down',()=>{
  const track={...TRACKS[7],points:[[0,500],[20000,500]],gaps:[],length:18000};
  for(const altitude of [190,412,500]){
    const r=new Ride(track),camera=new Camera(1280,720);r.y=480-altitude;r.contacts=0;r.vy=200;
    if(altitude===190){r.dropRemaining=1;r.landingY=480;}
    let f=camera.update(r,0,{snap:true});
    assert.ok((500-f.y)/f.viewH<.97,'a drop starts with its landing visible');assertRiderVisible(f,r,720);
    for(let i=0;i<45;i++){
      r.y=Math.min(480,r.y+6);f=camera.update(r,1/60);
      assert.ok((500-f.y)/f.viewH<.97);assertRiderVisible(f,r,720);
    }
  }
});

test('midair flips do not bob the vertical camera',()=>{
  const r=new Ride(),camera=new Camera(1280,720);r.y-=300;r.contacts=0;r.vy=-80;
  const first=camera.update(r,0,{snap:true});
  for(let i=0;i<240;i++){r.angle=i*Math.PI/60;const f=camera.update(r,1/120);assert.equal(f.y,first.y);}
});

test('the repeating portal fall frames both gates steadily at the same zoom',()=>{
  const track=TRACKS[7],loop=track.portals.find(p=>p.loop),pit=track.sections.find(s=>s.name==='portalPit');
  for(const [width,height] of [[1280,720],[390,844],[844,390]]){
    const r=new Ride(track),camera=new Camera(width,height);r.checkpoint=pit.start+190;r.reset();r.vx=200;
    for(let i=0;i<120*3&&!r.activeLoop;i++)r.step(1/120);
    assert.equal(r.activeLoop,loop.id);const first=camera.update(r,0,{snap:true});let passes=r.portalPasses;
    for(let i=0;i<120*6;i++){
      r.step(1/120);const snap=r.portalPasses!==passes;passes=r.portalPasses;
      const f=camera.update(r,1/120,{snap});
      assert.equal(f.y,first.y,'the view never chases a repeating drop');assert.equal(f.scale,first.scale);
      assert.ok(loop.orange.y-18>=f.y&&loop.blue.y+18<=f.y+f.viewH,'both entire portal rims remain visible');
      assert.ok(r.y-110>=f.y&&r.y+30<=f.y+f.viewH,'the rider fits at both ends of the fall');
    }
    assert.ok(r.portalPasses>20);assert.equal(r.lives,3);
  }
});

test('resize and recovery reframe the rider at the viewport’s fixed scale',()=>{
  const r=new Ride(TRACKS[3]),camera=new Camera(1280,720);camera.update(r,0,{snap:true});
  r.y-=800;camera.update(r,1/60);camera.resize(390,844);
  const f=camera.update(r,0,{snap:true});assertRiderVisible(f,r,844);assert.equal(f.scale,camera.baseScale);
  r.checkpoint=r.track.checkpoints[4];r.respawn();
  assertRiderVisible(camera.update(r,0,{snap:true}),r,844);
});

test('all eight tracks keep the rider visible at one unchanged zoom',()=>{
  for(const track of TRACKS){
    const r=new Ride(track),camera=new Camera(1280,720),initial=camera.update(r,0,{snap:true});let airborneFrames=0;
    for(let i=0;i<120*90&&!r.finished&&!r.gameOver;i++){
      const keys={ArrowUp:true},correction=8*angleDiff(Math.atan(slope(track,r.x+80)),r.angle)-r.omega*3;
      if(correction>.5)keys.ArrowRight=true;if(correction<-.5)keys.ArrowLeft=true;r.step(1/120,keys);
      if(i%2===0){
        const f=camera.update(r,1/60);assertRiderVisible(f,r,720);assert.equal(f.scale,initial.scale);
        const ground=surface(track,r.x);
        if(!r.contacts&&r.vy>=-25&&ground!==null&&ground-(r.y-110)<=f.viewH*.915)
          assert.ok((ground-f.y)/f.viewH<=1,'landing terrain stays visible whenever it fits with the rider');
        if(r.airtime>.3)airborneFrames++;
      }
    }
    assert.equal(r.finished,true,track.id);assert.equal(r.lives,3);assert.ok(airborneFrames>0);
  }
});

test('panoramas pan through 30% of a screen and retain coverage without changing size',()=>{
  for(const [width,height] of [[1280,720],[390,844],[844,390]]){
    const start=backdropFrame(3512,1254,width,height,0),end=backdropFrame(3512,1254,width,height,1);
    assert.ok(Math.abs(start.x-end.x-width*.30)<1e-6);
    for(const p of [0,.25,.5,.75,1])for(const offset of [-1000,0,1000]){
      const f=backdropFrame(3512,1254,width,height,p,offset);
      assert.ok(f.x<=0&&f.y<=0&&f.x+f.width>=width&&f.y+f.height>=height);
      assert.equal(f.width,start.width);assert.equal(f.height,start.height);
    }
  }
});

test('the enlarged Portals background remains covered and pans without changing rider zoom',()=>{
  for(const [w,h] of [[1280,720],[390,844],[844,390]]){
    const normal=backdropFrame(3512,1254,w,h,0),large=backdropFrame(3512,1254,w,h,0,0,1.2),end=backdropFrame(3512,1254,w,h,1,0,1.2);
    assert.ok(Math.abs(large.width/normal.width-1.2)<1e-8);assert.ok(Math.abs(large.height/normal.height-1.2)<1e-8);
    assert.ok(Math.abs(large.x-end.x-w*.30)<1e-8);
    for(const p of [0,.5,1]){const f=backdropFrame(3512,1254,w,h,p,0,1.2);assert.ok(f.x<=0&&f.y<=0&&f.x+f.width>=w&&f.y+f.height>=h);}
  }
});

test('the finish and roll-out preserve vertical framing when the rider stays inside the safe area',()=>{
  for(const [width,height] of [[1280,720],[390,844],[844,390]])for(const track of TRACKS){
    const r=new Ride(track),camera=new Camera(width,height);r.x=track.length-200;r.y=terrain(track,r.x)-20;r.vx=620;
    const first=camera.update(r,0,{snap:true});let f;
    for(let i=0;i<136;i++){r.x+=250/136;r.y=terrain(track,r.x)-20;f=camera.update(r,1/120);assert.equal(f.y,first.y);}
    r.finished=true;
    for(let i=0;i<70;i++){r.step(1/60);f=camera.update(r,1/60);}
    assert.equal(f.scale,first.scale);
    assert.equal(f.y,first.y,'showing results does not pan the map vertically');
    assertRiderVisible(f,r,height);
  }
});
