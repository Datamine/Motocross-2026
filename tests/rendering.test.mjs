import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/engine.js';
const {Ride,RideView,Camera,TRACKS}=globalThis.DustlineEngine,step=1/120;

test('render poses interpolate position, flips and wheel rotation without changing simulation state',()=>{
  const r=new Ride(),view=new RideView(r),start={x:r.x,y:r.y,angle:r.angle,wheelSpin:r.wheelSpin};
  view.capture();r.x+=10;r.y-=6;r.angle+=.08;r.wheelSpin+=.4;r.stuntScore=500;
  const pose=view.sample(.5);
  assert.equal(pose.x,start.x+5);assert.equal(pose.y,start.y-3);assert.equal(pose.angle,start.angle+.04);assert.equal(pose.wheelSpin,start.wheelSpin+.2);
  assert.equal(r.x,start.x+10);assert.equal(r.y,start.y-6);assert.equal(pose.track,r.track);assert.equal(pose.totalScore,r.totalScore);
});

test('an airborne rider and camera remain steady across high and uneven display refresh rates',()=>{
  for(const timings of [[1/30],[1/59.94],[1/60],[1/90],[1/120],[1/144],[1/165],[1/240],[1/144,1/72,1/165,1/144,1/90]]){
    const r=new Ride({...TRACKS[0],gravity:0,length:1e8,points:[[0,1e5],[1e8,1e5]],gaps:[],checkpoints:[180]});
    r.x=1000;r.y=0;r.vx=620;r.contacts=0;
    const view=new RideView(r),camera=new Camera(1280,720);camera.update(r,0,{snap:true});
    let accumulator=0,time=0,previousX=null,worstStep=0;
    for(let i=0;time<12;i++){
      const dt=timings[i%timings.length];time+=dt;accumulator+=dt;
      while(accumulator>=step){view.capture();r.step(step);accumulator-=step;}
      const pose=view.sample(accumulator/step),frame=camera.update(pose,dt),x=(pose.x-frame.x)*frame.scale;
      if(time>10&&previousX!==null)worstStep=Math.max(worstStep,Math.abs(x-previousX));
      previousX=x;
    }
    assert.ok(worstStep<.1,`airborne movement stays subpixel rather than wobbling by 2–3 pixels: ${worstStep}`);
  }
});

test('portal transfers, respawns and finish crossings snap the view without interpolating across discontinuities',()=>{
  const r=new Ride(),view=new RideView(r);view.capture();r.x=9000;r.y=-500;r.angle=4;r.wheelSpin=80;
  view.reset();
  for(const alpha of [0,.3,1]){
    const pose=view.sample(alpha);assert.equal(pose.x,9000);assert.equal(pose.y,-500);assert.equal(pose.angle,4);
  }
  const fresh=new Ride(TRACKS[1]);view.reset(fresh);assert.equal(view.sample(.5).x,fresh.x);assert.equal(view.sample(.5).track,fresh.track);
});
