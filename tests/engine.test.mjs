import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/engine.js';
const {Ride,TRACKS,TAU,terrain,surface,surfaceSlope,edgeRadius,inGap,lavaLevel,angleDiff,slope}=globalThis.DustlineEngine;
const dt=1/120;
const balancedKeys=r=>{
  const keys={ArrowUp:true},target=Math.atan(slope(r.track,r.x+80));
  const correction=8*angleDiff(target,r.angle)-r.omega*3;
  if(correction>.5)keys.ArrowRight=true;if(correction<-.5)keys.ArrowLeft=true;return keys;
};
const stuntTrack={...TRACKS[0],length:2900,gaps:[],checkpoints:[180],points:[[0,500],[600,500],[900,455],[1050,530],[1410,365],[1630,520],[1900,550],[2250,345],[2510,535],[2900,535]]};

test('Stunt Park has five reachable, single-use rocket pickups that survive recovery',()=>{
  const track=TRACKS.find(t=>t.id==='park'),r=new Ride(track);
  assert.equal(track.rockets.length,5);assert.equal(r.rocketAmmo,0);assert.equal(r.fireRocket(),false);
  for(const t of TRACKS.filter(t=>t!==track))assert.equal(t.rockets.length,0);
  for(let i=0;i<120*90&&!r.finished;i++)r.step(dt,balancedKeys(r));
  assert.equal(r.finished,true);assert.equal(r.lives,3);assert.equal(r.rocketAmmo,5);assert.equal(r.collectedRockets.size,5);
  assert.equal(r.events.filter(e=>e.type==='rocket').length,5);assert.equal(r.fireRocket(),false,'cannot fire after finishing');
  r.finished=false;r.checkpoint=180;r.respawn();
  for(let i=0;i<121;i++)r.step(dt);
  for(let i=0;i<240;i++)r.step(dt,balancedKeys(r));
  assert.equal(r.rocketAmmo,5,'riding past a collected pickup cannot farm more rockets');
  const fresh=new Ride(track);assert.equal(fresh.rocketAmmo,0);assert.equal(fresh.collectedRockets.size,0);
});

test('rockets accelerate strongly, spend one charge, expire and coast back to normal speed',()=>{
  const flat={...TRACKS[2],points:[[0,500],[20000,500]],length:18000,gaps:[],rockets:[],checkpoints:[180]},boosted=new Ride(flat),normal=new Ride(flat);
  boosted.rocketAmmo=2;assert.equal(boosted.fireRocket(),true);assert.equal(boosted.rocketAmmo,1);
  assert.equal(boosted.fireRocket(),false,'an active boost cannot consume another charge');
  for(let i=0;i<120;i++){boosted.step(dt,{ArrowUp:true});normal.step(dt,{ArrowUp:true});}
  assert.ok(boosted.vx>normal.vx*1.5);assert.ok(boosted.x>normal.x+200);assert.ok(boosted.boostRemaining>0);
  for(let i=0;i<43;i++)boosted.step(dt,{ArrowUp:true});
  assert.equal(boosted.boostRemaining,0);assert.ok(boosted.vx>900,'boost expiry does not abruptly clamp velocity');
  for(let i=0;i<120;i++)boosted.step(dt,{ArrowUp:true});
  assert.ok(boosted.vx<=620);assert.equal(boosted.lives,3);assert.equal(boosted.fireRocket(),true);assert.equal(boosted.rocketAmmo,0);
  boosted.crash();assert.equal(boosted.boostRemaining,0);assert.equal(boosted.fireRocket(),false);
  const air=new Ride(flat);air.y=0;air.contacts=0;air.rocketAmmo=1;air.fireRocket();air.step(dt);assert.ok(air.vx>10,'boost also works in the air without throttle');
});

test('rockets cannot fire while recovering, after game over, or on other terrains',()=>{
  const r=new Ride(TRACKS[2]);r.rocketAmmo=3;r.crash();assert.equal(r.fireRocket(),false);
  for(let i=0;i<60;i++)r.step(dt);assert.equal(r.dropRemaining,1);assert.equal(r.fireRocket(),false);
  for(let i=0;i<121;i++)r.step(dt);assert.equal(r.fireRocket(),true);assert.equal(r.rocketAmmo,2);
  r.gameOver=true;assert.equal(r.fireRocket(),false);
  const other=new Ride(TRACKS[0]);other.rocketAmmo=1;assert.equal(other.fireRocket(),false);
});

test('four Rainbow Orbit boosts and six Alpine ice strips all activate during complete rides',()=>{
  for(const t of TRACKS.filter(t=>!['alpine','space'].includes(t.id)))assert.equal(t.boostPads.length,0);
  for(const track of [TRACKS[3],TRACKS[6]]){
    const r=new Ride(track),visited=new Set();let peak=0;
    assert.equal(track.boostPads.length,track.id==='alpine'?6:4);
    if(track.id==='alpine')assert.equal(track.boostPads.filter(p=>p.b-p.a<150).length,4,'short slopes get their own ice patches');
    for(const pad of track.boostPads){
      assert.ok(pad.b-pad.a>=100);
      for(let x=pad.a;x<=pad.b;x+=4)assert.notEqual(surface(track,x),null,'the whole glowing section has a collision surface');
      if(track.id==='alpine'){
        assert.ok(terrain(track,pad.b)>terrain(track,pad.a),'ice strips lead downhill');
      }
    }
    for(let i=0;i<120*90&&!r.finished;i++){
      r.step(dt,balancedKeys(r));peak=Math.max(peak,r.vx);
      if(r.roadBoostActive)for(const pad of track.boostPads)if(r.x>=pad.a-40&&r.x<=pad.b+40)visited.add(pad.id);
    }
    assert.equal(visited.size,track.boostPads.length);assert.ok(peak>(track.id==='alpine'?700:1000));
    assert.equal(r.finished,true);assert.equal(r.lives,3);assert.equal(r.roadBoostActive,false);
  }
});

test('Alpine Pass adds two tall, steep climbs with curved transitions and solid riding surfaces',()=>{
  const track=TRACKS[3],cliffs=track.sections.filter(s=>s.name==='alpineCliff');
  assert.equal(cliffs.length,2);
  for(const cliff of cliffs){
    const heights=[],slopes=[];
    for(let x=cliff.start;x<=cliff.end;x+=2){heights.push(terrain(track,x));slopes.push(slope(track,x));assert.notEqual(surface(track,x),null);}
    assert.ok(Math.max(...heights)-Math.min(...heights)>570,'a full mountain face rises above the valley');
    assert.ok(Math.min(...slopes)<-2.2,'the uphill face is much steeper than the previous long ridge');
    assert.ok(Math.abs(slope(track,cliff.start))<.01&&Math.abs(slope(track,cliff.end))<.01,'entry and exit ease into the surrounding road');
  }
});

test('road boost requires tyre contact and throttle, multiplies acceleration by 2.5 and carries momentum beyond the pad',()=>{
  for(const world of [TRACKS[3],TRACKS[6]]){
    const track={...world,points:[[0,500],[12000,500]],length:11000,gaps:[],checkpoints:[180],boostPads:[{id:0,a:200,b:900}]},r=new Ride(track),normal=new Ride({...track,boostPads:[]}),idle=new Ride(track);
    r.step(dt,{ArrowUp:true});normal.step(dt,{ArrowUp:true});idle.step(dt);
    assert.ok(Math.abs(r.vx/normal.vx-2.5)<1e-8,'the same throttle produces exactly 2.5 times the acceleration');
    assert.equal(idle.vx,0);assert.equal(idle.roadBoostActive,false,'sitting on a pad never supplies automatic thrust');
    for(let i=0;i<60;i++){r.step(dt,{ArrowUp:true});normal.step(dt,{ArrowUp:true});}
    assert.equal(r.roadBoostActive,true);assert.ok(r.vx>900);
    const released=new Ride(track),braked=new Ride(track);released.x=450;braked.x=450;released.vx=400;braked.vx=400;
    released.step(dt);braked.step(dt,{ArrowDown:true});
    assert.ok(released.vx<400);assert.equal(released.roadBoostActive,false,'releasing throttle stops the extra acceleration immediately');
    assert.ok(braked.vx<released.vx,'braking still works while crossing a pad');
    for(let i=0;i<120&&r.x<track.boostPads[0].b+50;i++)r.step(dt,{ArrowUp:true});
    assert.equal(r.roadBoostActive,false);const exitSpeed=r.vx;assert.ok(exitSpeed>900);
    r.y=100;r.vy=0;r.contacts=0;for(let i=0;i<30;i++)r.step(dt);
    assert.ok(r.vx>800);assert.ok(r.vx<exitSpeed,'extra speed decays rather than clamping to the ordinary limit');
    const overhead=new Ride(track);overhead.x=500;overhead.y=100;overhead.contacts=2;overhead.step(dt,{ArrowUp:true});
    assert.equal(overhead.roadBoostActive,false);assert.ok(overhead.vx<1,'even a stale contact flag cannot activate a pad from midair');
    const edge=new Ride(track);edge.x=920;edge.step(dt,{ArrowUp:true});assert.equal(edge.roadBoostActive,true,'rear-wheel contact works after the bike centre passes the end');
    edge.crash();assert.equal(edge.roadBoostActive,false);edge.step(dt);assert.equal(edge.vx,0);
    edge.respawn();assert.equal(edge.roadBoostActive,false);
  }
});

test('eight distinct worlds have traversable courses, true gaps, and safe recovery points',()=>{
  assert.equal(TRACKS.length,8);assert.equal(new Set(TRACKS.map(t=>t.id)).size,8);
  assert.equal(new Set(TRACKS.map(t=>JSON.stringify(t.points))).size,8);
  for(const track of TRACKS){
    for(const x of track.checkpoints){assert.ok(!inGap(track,x-45)&&!inGap(track,x+45),`${track.id} recovery is on solid ground`);}
    assert.ok(track.length>=23000,`${track.id} is a full-length course`);
    assert.ok(track.sections.length>=20,`${track.id} has enough riding sections`);
    assert.ok(new Set(track.sections.map(s=>s.name)).size>=9,`${track.id} mixes distinct obstacle shapes`);
    assert.ok(track.sections.filter(s=>['rollers','whoops','kickers','doubles'].includes(s.name)).length>=6,`${track.id} includes plenty of small jumps`);
    const r=new Ride(track);let crossedAirborne=false;
    for(let i=0;i<120*90&&!r.finished;i++){
      r.step(dt,balancedKeys(r));
      if(inGap(track,r.x-40)&&inGap(track,r.x+40)&&r.contacts===0)crossedAirborne=true;
      assert.ok(Number.isFinite(r.x)&&Number.isFinite(r.y));
    }
    assert.equal(r.finished,true,track.id);assert.equal(r.crashes,0,`${track.id} can be completed without unavoidable falls`);
    assert.ok(crossedAirborne,`${track.id} includes a real gap crossing`);assert.ok(r.checkpoint>180);
    assert.equal(r.score,r.stuntScore+r.timeBonus);const score=r.score,time=r.time;r.step(dt,{ArrowUp:true});
    assert.equal(r.score,score);assert.equal(r.time,time,'time bonus freezes at the finish');
  }
});

test('a missed gap has no collision floor and automatically respawns the bike',()=>{
  for(const track of TRACKS){
    const gap=track.gaps.find(([a,b])=>!(track.portals||[]).some(p=>p.blue.x>a&&p.blue.x<b))||track.gaps[0];
    const r=new Ride(track),[a,b]=gap;r.x=(a+b)/2;r.y=terrain(track,r.x)-20;r.contacts=0;
    assert.equal(surface(track,r.x),null);
    for(let i=0;i<60&&r.crashes===0;i++)r.step(dt,{});
    assert.equal(r.contacts,0,track.id);
    if(!r.crashes)assert.ok(r.y>terrain(track,(a+b)/2)+20,`${track.id} has no invisible bridge`);
    for(let i=0;i<240&&r.crashes===0;i++)r.step(dt,{});
    assert.equal(r.crashes,1);assert.equal(r.bonkRemaining,.5);
    assert.equal(r.crashCause,'fall');
    for(let i=0;i<60;i++)r.step(dt,{});
    assert.ok(r.dropRemaining>0);assert.equal(r.x,180);
  }
});

test('falling against Alpine crevice walls stays a fall while helmet landings on either rim stay impacts',()=>{
  const track=TRACKS[3];
  for(const [a,b] of track.gaps){
    for(const x of [a+12,(a+b)/2,b-12])for(const angle of [-1.2,-.6,0,.6,1.2,Math.PI]){
      const r=new Ride(track);r.x=x;r.y=terrain(track,x)+180;r.angle=angle;r.contacts=0;r.groundGrace=0;
      for(let i=0;i<300&&!r.crashes;i++)r.step(dt);
      assert.equal(r.crashes,1);assert.equal(r.lives,2);assert.equal(r.crashCause,'fall','side-wall contact below a lip is a missed jump');
      assert.equal(r.bonkRemaining,.5);
      const recoveryX=r.checkpoint;
      for(let i=0;i<60;i++)r.step(dt);
      assert.equal(r.dropRemaining,1);assert.equal(r.x,recoveryX);
    }
    for(const x of [a-20,b+20]){
      const r=new Ride(track);r.x=x;r.y=terrain(track,x)-43;r.angle=Math.PI;r.contacts=0;r.groundGrace=0;
      r.step(dt);assert.equal(r.crashes,1);assert.equal(r.crashCause,'impact','a genuine head landing on a rim keeps BONK');
    }
  }
});

test('Lava Lands adds five shallow short hops and molten pools beneath all ten gaps',()=>{
  const track=TRACKS.find(t=>t.id==='volcano'),hops=track.sections.filter(s=>s.name==='lavaHop');
  assert.equal(hops.length,5);assert.equal(track.gaps.length,10);
  assert.equal(track.gaps.filter(([a,b])=>b-a===70).length,5);
  for(const section of hops){
    const heights=track.points.filter(([x])=>x>=section.start&&x<=section.end).map(p=>p[1]);
    assert.ok(heights.length>=5);assert.ok(Math.max(...heights)-Math.min(...heights)<=47,'short hops have low ramps');
  }
  for(const gap of track.gaps){
    const [a,b]=gap,level=lavaLevel(track,gap),r=new Ride(track);
    assert.equal(level-Math.max(terrain(track,a),terrain(track,b)),b-a<100?58:90);
    assert.ok(level>surface(track,a)&&level>surface(track,b),'lava stays below both rounded rims');
    assert.equal(surface(track,(a+b)/2),null,'lava never creates a rideable bridge');
    r.x=(a+b)/2;r.y=level-19;r.vy=100;r.contacts=0;
    for(let i=0;i<10&&r.crashes===0;i++)r.step(dt);
    assert.equal(r.crashes,1,'touching a pool costs one life without a long invisible fall');
    assert.equal(r.lives,2);assert.equal(r.bonkRemaining,.5);
    assert.equal(r.crashCause,'fall');
    for(let i=0;i<60;i++)r.step(dt);
    assert.equal(r.x,180);assert.ok(r.dropRemaining>0);
  }
});

test('terrain joins have continuous slopes and rounded ramps preserve authored heights',()=>{
  for(const track of TRACKS){
    const points=track.points,epsilon=.02;
    for(let i=1;i<points.length-1;i++){
      const [x,y]=points[i];
      assert.ok(Math.abs(terrain(track,x)-y)<1e-8,`${track.id} keeps each jump height`);
      const incoming=(terrain(track,x)-terrain(track,x-epsilon))/epsilon;
      const outgoing=(terrain(track,x+epsilon)-terrain(track,x))/epsilon;
      assert.ok(Math.abs(incoming-outgoing)<.003,`${track.id} has a rounded join at ${x}`);
    }
    for(let i=1;i<points.length;i++){
      const [a,ya]=points[i-1],[b,yb]=points[i],lo=Math.min(ya,yb),hi=Math.max(ya,yb);
      for(let j=1;j<10;j++){
        const y=terrain(track,a+(b-a)*j/10);
        assert.ok(y>=lo-1e-8&&y<=hi+1e-8,`${track.id} smoothing does not overshoot a ramp or platform`);
      }
    }
  }
});

test('natural cliffs and rainbow ribbon ends round into gaps without creating collision bridges',()=>{
  for(const track of TRACKS){
    const r=edgeRadius(track);
    for(const [a,b] of track.gaps){
      assert.equal(surface(track,(a+b)/2),null);
      if(!r){assert.equal(surface(track,a),terrain(track,a));continue;}
      for(const [edge,direction] of [[a,-1],[b,1]]){
        assert.ok(Math.abs(surface(track,edge)-terrain(track,edge)-r)<1e-8,`${track.id} has a rounded lip`);
        assert.equal(surface(track,edge+direction*r),terrain(track,edge+direction*r),'rounding joins the ordinary track smoothly');
        const mid=surface(track,edge+direction*r/2)-terrain(track,edge+direction*r/2);
        assert.ok(mid>0&&mid<r/2,'the edge curves instead of becoming a diagonal cut');
        assert.ok(Number.isFinite(surfaceSlope(track,edge)));
      }
    }
  }
});

test('time bonus decreases by 50 per second, is capped at zero, and combines with stunts',()=>{
  const r=new Ride();assert.equal(r.totalScore,5000);
  r.time=10;r.stuntScore=750;assert.equal(r.timeBonus,4500);assert.equal(r.totalScore,5250);
  r.time=120;assert.equal(r.timeBonus,0);assert.equal(r.totalScore,750);
  r.finished=true;assert.equal(r.score,750);
});

test('faster rides earn a higher combined score for the same stunt performance',()=>{
  const fast=new Ride(),slow=new Ride();slow.time=10;
  for(const r of [fast,slow])for(let i=0;i<120*90&&!r.finished;i++)r.step(dt,balancedKeys(r));
  assert.equal(fast.stuntScore,slow.stuntScore);assert.equal(fast.score-slow.score,500);
});

test('a helmet-first landing holds BONK for half a second before a one-second drop-in',()=>{
  const r=new Ride();r.stuntScore=750;r.time=30;r.x=350;r.y=terrain(r.track,350)-43;r.angle=Math.PI;r.groundGrace=0;r.airActive=true;r.airRotation=TAU;r.airtime=1;r.contacts=0;
  r.step(dt,{});
  assert.equal(r.crashes,1);assert.equal(r.stuntScore,750);assert.equal(r.bonkRemaining,.5);assert.equal(r.dropRemaining,0);
  assert.equal(r.events.at(-1).type,'bonk');assert.equal(r.crashCause,'impact');const impactX=r.x,impactY=r.y;
  for(let i=0;i<59;i++){r.step(dt,{ArrowUp:true,ArrowLeft:true});r.crash();r.respawn();}
  assert.ok(r.bonkRemaining>0);assert.equal(r.x,impactX);assert.equal(r.y,impactY);assert.equal(r.lives,2);
  r.step(dt,{});assert.equal(r.bonkRemaining,0);assert.equal(r.dropRemaining,1);assert.equal(r.x,180);
  const startY=r.y;
  for(let i=0;i<60;i++)r.step(dt,{ArrowUp:true,ArrowLeft:true});
  assert.ok(r.y>startY&&r.y<r.landingY);assert.equal(r.x,180,'input waits for the bike to land');
  for(let i=0;i<61;i++)r.step(dt,{});
  assert.equal(r.dropRemaining,0);assert.ok(Math.abs(r.y-r.landingY)<1);assert.ok(r.time>31);assert.equal(r.stuntScore,750);
  for(let i=0;i<60;i++)r.step(dt,{ArrowUp:true});assert.ok(r.x>180);
});

test('manual recovery preserves banked stunts and elapsed time',()=>{
  const r=new Ride();r.checkpoint=1900;r.stuntScore=900;r.time=25;r.respawn();
  assert.equal(r.x,1900);assert.equal(r.stuntScore,900);assert.equal(r.time,25);assert.equal(r.dropRemaining,1);
});

test('three falls exhaust three lives, stop respawning and freeze the final combined score',()=>{
  const r=new Ride();r.stuntScore=750;
  assert.equal(r.lives,3);
  for(const remaining of [2,1,0]){
    r.x=180;r.y=terrain(r.track,180)-43;r.angle=Math.PI;r.groundGrace=0;r.contacts=0;
    r.airActive=true;r.airRotation=TAU;r.airtime=1;
    r.step(dt,{});
    assert.equal(r.lives,remaining);assert.equal(r.stuntScore,750,'unlanded tricks are discarded');
    assert.equal(r.bonkRemaining,.5);
    const impactTime=r.time;
    for(let i=0;i<60;i++)r.step(dt,{});
    if(remaining===0)assert.equal(r.time,impactTime,'final score freezes at the impact while BONK is shown');
    if(remaining>0){
      assert.equal(r.gameOver,false);assert.equal(r.dropRemaining,1);
      r.crash();assert.equal(r.lives,remaining,'drop-in cannot consume a second life');
      for(let i=0;i<121;i++)r.step(dt,{});
    }
  }
  assert.equal(r.crashes,3);assert.equal(r.gameOver,true);assert.equal(r.dropRemaining,0);
  assert.equal(r.events.filter(e=>e.type==='gameover').length,1);
  const time=r.time,score=r.score;assert.equal(score,r.totalScore);
  for(let i=0;i<120;i++)r.step(dt,{ArrowUp:true});r.crash();r.respawn();
  assert.equal(r.time,time);assert.equal(r.score,score);assert.equal(r.lives,0);assert.equal(r.gameOver,true);
  const fresh=new Ride(r.track);assert.equal(fresh.lives,3);assert.equal(fresh.stuntScore,0);assert.equal(fresh.time,0);
});

test('braking reduces speed on level ground',()=>{
  const coast=new Ride(),brake=new Ride();coast.vx=200;brake.vx=200;
  for(let i=0;i<40;i++){coast.step(dt,{});brake.step(dt,{ArrowDown:true});}
  assert.ok(brake.vx<coast.vx*.5);
});

test('idle bike stays settled and cannot farm stunt points',()=>{
  const r=new Ride();for(let i=0;i<1200;i++)r.step(dt,{});
  assert.ok(Math.abs(r.x-180)<2);assert.ok(Math.abs(r.y-480)<2);assert.equal(r.stuntScore,0);assert.equal(r.crashes,0);
});

test('frontflips and backflips can be landed through the arrow controls',()=>{
  for(const direction of ['ArrowLeft','ArrowRight']){
    let landed=false;
    for(const duration of [.8,.85,.9,.95,1,1.05,1.1,1.15]){
      const r=new Ride(stuntTrack);let started=false,t=0;
      for(let i=0;i<120*7&&r.crashes===0;i++){
        const keys={ArrowUp:true};if(r.x>1200&&r.airActive)started=true;
        if(started){t+=dt;if(t<duration)keys[direction]=true;else if(direction==='ArrowLeft'?r.omega<-.1:r.omega>.1)keys[direction==='ArrowLeft'?'ArrowRight':'ArrowLeft']=true;}
        r.step(dt,keys);
        if(r.events.some(e=>e.type==='stunt'&&e.label.includes(direction==='ArrowLeft'?'BACKFLIP':'FRONTFLIP'))){landed=true;assert.ok(r.stuntScore>=500);break;}
      }
      if(landed)break;
    }
    assert.ok(landed,direction);
  }
});

test('rear-wheel balance earns a wheelie award',()=>{
  const r=new Ride(stuntTrack);let earned=false;
  for(let i=0;i<120*3&&r.crashes===0;i++){
    const keys={ArrowUp:true};if(r.time>.15){const correction=8*(-.5-r.angle)-r.omega*3;if(correction<-.2)keys.ArrowLeft=true;if(correction>.2)keys.ArrowRight=true;}
    r.step(dt,keys);if(r.events.some(e=>e.label==='WHEELIE')){earned=true;break;}
  }
  assert.ok(earned);assert.equal(r.stuntScore,150);
});

test('completed rides roll to a stop and land without changing the banked result',()=>{
  for(const track of TRACKS){
    const r=new Ride(track);r.x=track.length;r.y=terrain(track,r.x)-130;r.vx=450;r.vy=-30;r.finished=true;r.stuntScore=850;r.time=52;
    const score=r.totalScore;
    for(let i=0;i<120*9;i++)r.step(dt,{ArrowUp:true,ArrowLeft:true});
    assert.ok(r.x>track.length+500&&r.x<track.length+750);
    assert.ok(r.vx<2);assert.equal(r.contacts,2);assert.ok(Math.abs(r.y-(terrain(track,r.x)-20))<.1);
    assert.equal(r.time,52);assert.equal(r.totalScore,score);assert.equal(r.lives,3);assert.equal(r.events.length,0);
  }
});

test('Portals keeps its six forward routes alongside the optional seventh loop pair',()=>{
  const track=TRACKS.find(t=>t.id==='rift'),r=new Ride(track),visited=new Set();
  assert.equal(track.portals.length,7);assert.equal(track.portals.filter(p=>!p.loop).length,6);
  for(let i=0;i<120*90&&!r.finished;i++){
    r.step(dt,balancedKeys(r));
    for(const e of r.events.splice(0))if(e.type==='portal'){
      visited.add(e.pair);assert.ok(!inGap(track,r.checkpoint-45)&&!inGap(track,r.checkpoint+45));
    }
  }
  assert.equal(r.finished,true);assert.equal(r.portalPasses,6);assert.equal(visited.size,6);assert.equal(r.lives,3);
  assert.equal(visited.has('fall-loop'),false,'riders can take the usual fast route instead of entering the loop');
});

test('portal planes work in both directions, rotate momentum, and preserve banked stunts and elapsed time',()=>{
  const track=TRACKS.find(t=>t.id==='rift');
  for(const pair of track.portals.filter(p=>!p.loop))for(const reverse of [false,true]){
    const r=new Ride(track),entry=reverse?pair.orange:pair.blue,exit=reverse?pair.blue:pair.orange;
    const nx=Math.cos(entry.angle),ny=Math.sin(entry.angle),vx=-nx*360-ny*35,vy=-ny*360+nx*35;
    const previousX=entry.x+nx*3,previousY=entry.y+ny*3;
    r.x=entry.x-nx*3;r.y=entry.y-ny*3;r.vx=vx;r.vy=vy;r.stuntScore=900;r.time=20;r.angle=.2;r.omega=.8;
    assert.equal(r.tryPortal(previousX,previousY),true,pair.id);
    const delta=exit.angle-entry.angle+Math.PI;
    assert.ok(Math.abs(r.vx-(vx*Math.cos(delta)-vy*Math.sin(delta)))<1e-8);
    assert.ok(Math.abs(r.vy-(vx*Math.sin(delta)+vy*Math.cos(delta)))<1e-8);
    assert.ok(Math.abs(Math.hypot(r.vx,r.vy)-Math.hypot(vx,vy))<1e-8);
    assert.equal(r.stuntScore,900);assert.equal(r.time,20);assert.equal(r.lives,3);assert.equal(r.contacts,0);
    assert.ok(r.portalCooldown>0);assert.equal(r.portalPasses,1);
    assert.ok(Math.abs(r.x-exit.x-Math.cos(exit.angle)*88)<1e-8);
    assert.ok(Math.abs(r.y-exit.y-Math.sin(exit.angle)*88)<1e-8);
    if(exit.upright){assert.equal(r.angle,Math.atan(slope(track,exit.x)));assert.equal(r.omega,0);}
    else assert.equal(r.omega,.8);
    if(reverse&&pair.id==='wall-0'){r.step(dt);assert.ok(r.vx<-350,'reverse exits retain their speed on the next physics step');}
  }
});

test('a slow approach reaches the vertical portal loop and every repeated fall gains speed without a cap',()=>{
  const track=TRACKS[7],pair=track.portals.find(p=>p.loop),pit=track.sections.find(s=>s.name==='portalPit'),r=new Ride(track);
  assert.equal(pair.blue.x,pair.orange.x);assert.equal(pair.blue.y-pair.orange.y,640);
  assert.equal(surface(track,pair.blue.x),null);assert.ok(pair.blue.y<terrain(track,pair.blue.x)+340);
  r.checkpoint=pit.start+190;r.reset();r.vx=200;r.stuntScore=750;
  let passes=0,lastSpeed=0;
  for(let i=0;i<120*30&&passes<150;i++){
    r.step(dt);
    if(r.portalPasses>passes){
      passes=r.portalPasses;assert.equal(r.activeLoop,pair.id);assert.equal(r.x,pair.orange.x);
      assert.equal(r.vx,0);assert.ok(r.vy>lastSpeed,'gravity adds energy between each transfer');lastSpeed=r.vy;
      assert.equal(r.portalCooldown,0,'the loop cannot outrun a time-based portal lock');
      assert.ok(!inGap(track,r.checkpoint-45)&&!inGap(track,r.checkpoint+45));
    }
    assert.equal(r.crashes,0);assert.ok(Number.isFinite(r.y)&&Number.isFinite(r.vy));
  }
  assert.equal(passes,150);assert.ok(lastSpeed>10000,'speed continues well beyond ordinary bike limits');
  assert.equal(r.lives,3);assert.equal(r.stuntScore,750,'teleporting never creates stunt points by itself');assert.ok(r.time>10);
});

test('leaning ejects the bike along its heading even after loops become faster than a steering input',()=>{
  const track=TRACKS[7],pit=track.sections.find(s=>s.name==='portalPit');
  for(const target of [6,150])for(const key of ['ArrowLeft','ArrowRight']){
    const r=new Ride(track);r.checkpoint=pit.start+190;r.reset();r.vx=200;
    for(let i=0;i<120*30&&r.portalPasses<target;i++)r.step(dt);
    assert.equal(r.portalPasses,target);const storedSpeed=r.vy;
    for(let i=0;i<120&&r.activeLoop;i++)r.step(dt,{[key]:true});
    assert.equal(r.activeLoop,null);assert.equal(r.portalMomentum,true);assert.equal(r.crashes,0);
    assert.ok(r.vx>storedSpeed*.8,'stored fall energy becomes forward flight instead of being clamped to 620');
    assert.ok(key==='ArrowLeft'?r.vy<0:r.vy>0,'the bike angle chooses a rising or descending launch');
    const launchVx=r.vx,launchX=r.x;r.step(dt);
    assert.ok(r.vx>launchVx*.99,'momentum persists on the next physics step');
    if(key==='ArrowLeft'){
      for(let i=0;i<48;i++)r.step(dt,{ArrowDown:true});
      assert.ok(r.x-launchX>storedSpeed*.30,'a charged launch flies far beyond the exit');assert.equal(r.crashes,0);
    }
    r.crash({bonk:false});assert.equal(r.portalMomentum,false);assert.equal(r.activeLoop,null);assert.equal(r.dropRemaining,1);
  }
});

test('loop transfers conserve speed while neutral catches, angled launches and reverse entries remain distinct',()=>{
  const track=TRACKS[7],pair=track.portals.find(p=>p.loop);
  for(const heading of [0,-.5,.5,Math.PI]){
    const r=new Ride(track);r.activeLoop=pair.id;r.angle=heading;r.x=pair.blue.x;r.y=pair.blue.y+3;r.vx=35;r.vy=2400;
    const speed=Math.hypot(r.vx,r.vy);assert.equal(r.tryPortal(r.x,pair.blue.y-3),true);
    assert.ok(Math.abs(Math.hypot(r.vx,r.vy)-speed)<1e-8);
    if(heading===0){assert.equal(r.activeLoop,pair.id);assert.equal(r.vx,0);assert.equal(r.vy,speed);}
    else{
      assert.equal(r.activeLoop,null);assert.ok(Math.abs(r.vx-speed*Math.cos(heading))<1e-8);assert.ok(Math.abs(r.vy-speed*Math.sin(heading))<1e-8);
      if(heading===Math.PI){r.step(dt);assert.ok(r.vx<-2300,'backward exits also preserve accumulated momentum');}
    }
  }
  const reverse=new Ride(track);reverse.x=pair.orange.x;reverse.y=pair.orange.y-3;reverse.vy=-400;
  assert.equal(reverse.tryPortal(reverse.x,pair.orange.y+3),true);assert.equal(reverse.activeLoop,null);
  assert.ok(Math.abs(reverse.vy+400)<1e-8);assert.ok(reverse.y<pair.blue.y);
});

test('portals require an inward crossing inside the opening and cannot chain during cooldown or recovery',()=>{
  const track=TRACKS.find(t=>t.id==='rift'),gate=track.portals[0].blue,r=new Ride(track);
  const attempt=(y=gate.y)=>{r.x=gate.x+2;r.y=y;r.vx=400;r.vy=0;return r.tryPortal(gate.x-2,y);};
  assert.equal(attempt(gate.y+gate.radius+20),false,'missing the aperture never teleports');
  assert.equal(attempt(),true);
  assert.equal(attempt(),false,'cooldown prevents immediate chained teleports');
  r.portalCooldown=0;r.dropRemaining=1;assert.equal(attempt(),false);
  r.dropRemaining=0;r.bonkRemaining=.5;assert.equal(attempt(),false);
  r.bonkRemaining=0;r.x=gate.x-2;r.y=gate.y;r.vx=-400;
  assert.equal(r.tryPortal(gate.x+2,gate.y),false,'travel away from a portal does not trigger it');
});

test('a floor portal catches a fall through an open pit and redirects it into an airborne launch',()=>{
  const track=TRACKS.find(t=>t.id==='rift'),pair=track.portals.find(p=>p.id==='floor-0'),r=new Ride(track);
  r.x=pair.blue.x;r.y=pair.blue.y-1;r.vx=0;r.vy=300;r.contacts=0;
  assert.equal(surface(track,r.x),null);r.step(dt,{});
  assert.equal(r.portalPasses,1);assert.equal(r.crashes,0);assert.ok(r.vx>250);assert.ok(r.vy<0,'the angled exit launches forward and upward');assert.equal(r.contacts,0);
  assert.equal(r.checkpoint,pair.checkpoint);assert.ok(r.y<terrain(track,r.x)-100);
});

test('smaller Portals entrances require airborne wall approaches and focused pit catches',()=>{
  const track=TRACKS[7];
  for(const pair of track.portals){
    assert.ok(pair.blue.radius<=84&&pair.orange.radius<=(pair.loop?84:80),'all apertures stay compact');
    if(!pair.id.startsWith('wall-'))continue;
    const r=new Ride(track),gate=pair.blue,y=terrain(track,gate.x)-20;
    r.x=gate.x+3;r.y=y;r.vx=400;r.vy=0;
    assert.equal(r.tryPortal(gate.x-3,y),false,'rolling on the surface underneath a wall portal cannot activate it');
  }
  assert.equal(track.portals.filter(p=>!p.loop&&Math.abs(p.orange.angle-Math.PI/2)<.01).length,2,'two forward routes provide ceiling drop-ins alongside the loop');
  assert.ok(track.portals.filter(p=>p.orange.angle<-.2).length>=3,'several useful exits launch into the next climb');
});

test('Neon Rooftops uses flat building tops with ramps and preserves every open building gap',()=>{
  const t=TRACKS.find(t=>t.id==='city');assert.ok(t.rooftops.length>20);assert.ok(t.roofRamps.length>20);
  for(const roof of t.rooftops){
    assert.ok(roof.b>roof.a&&Number.isFinite(roof.y));
    for(const [a,b] of t.gaps)assert.ok(roof.b<=a||roof.a>=b,'building walls never fill the gap');
    for(let i=1;i<8;i++){
      const x=roof.a+(roof.b-roof.a)*i/8;
      assert.ok(terrain(t,x)<=roof.y+1e-6,'a roof slab never sticks above the riding surface');
    }
  }
  for(const ramp of t.roofRamps)for(const [a,b] of t.gaps)assert.ok(ramp.b<=a||ramp.a>=b,'ramps never bridge a real gap');
  for(let x=0;x<=t.length;x+=37)if(!inGap(t,x))assert.ok(t.rooftops.some(r=>x>=r.a&&x<=r.b),'solid riding sections have a building below them');
});

test('Neon Rooftops extends its opening building left and uses only two of each widely spaced prop',()=>{
  const t=TRACKS[5];assert.ok(t.rooftops[0].a<=-3000,'the opening building extends past the left edge on wide screens');
  assert.equal(t.roofProps.length,8);
  for(const id of ['hvac','water-tank','satellite-dish','solar-array'])assert.equal(t.roofProps.filter(p=>p.id===id).length,2);
  for(const [i,p] of t.roofProps.entries()){
    const roof=t.rooftops[p.roof];assert.ok(p.x>roof.a&&p.x<roof.b);assert.ok(Math.abs(terrain(t,p.x)-p.y)<2);
    assert.equal(inGap(t,p.x),false);
    for(const other of t.roofProps.slice(i+1))assert.ok(Math.abs(p.x-other.x)>1600,'equipment has substantial clear riding space between appearances');
  }
});
