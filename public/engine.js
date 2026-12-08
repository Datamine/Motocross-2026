(() => {
const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const WORLDS=[
  {id:'desert',name:'Desert Run',gravity:650,
    road:{color:'#74432c',edge:'#f3d39b',outline:'#422c24',depth:21,material:'dirt'},
    sky:['#bdd7cb','#eddbac'],mountains:['#b6c8ae','#b6b391','#b7a17c'],soil:['#d4b57c','#aa865b','#7c654b'],accent:'#db7049',
    },
  {id:'meadow',name:'Greenfield',gravity:650,
    road:{color:'#354149',edge:'#dce2da',outline:'#1e3030',depth:28.5,material:'cobblestone'},
    sky:['#acd8d8','#f1edbc'],mountains:['#a5c4a3','#79a57c','#588a67'],soil:['#6eaa48','#39733e','#244e30'],accent:'#648b46',
    },
  {id:'park',name:'Stunt Park',gravity:650,
    road:{color:'#753821',edge:'#ffe0ac',outline:'#3e281f',depth:25.5,material:'dirt'},
    sky:['#a4cbd8','#f0ddbb'],mountains:['#bbc6bc','#9dad9e','#7c9685'],soil:['#d19d64','#a8744c','#79543e'],accent:'#d36c42',
    },
  {id:'alpine',name:'Alpine Pass',gravity:650,
    road:{color:'#e8f5fc',edge:'#fffdf1',outline:'#253e57',depth:22.5,material:'snow'},
    sky:['#adc8dc','#edf1e8'],mountains:['#c9d8dc','#9eb8c6','#7c9aab'],soil:['#e4eeeb','#a8b2ae','#6b7d80'],accent:'#557f98',
    },
  {id:'volcano',name:'Lava Lands',gravity:650,
    road:{color:'#24232c',edge:'#ffbd80',outline:'#171923',depth:24,material:'basalt'},
    sky:['#352c45','#b26757'],mountains:['#675364','#514354','#3e3547'],soil:['#b27663','#65515b','#3b3543'],accent:'#ff8954',dark:true,
    },
  {id:'city',name:'Neon Rooftops',gravity:650,
    road:{color:'#253447',edge:'#b5f8ed',outline:'#122532',depth:22.5,material:'concrete'},
    sky:['#151c39','#80577a'],mountains:['#44465f','#323650','#222b44'],soil:['#94a9b4','#4e6473','#293c50'],accent:'#71e5cf',dark:true,
    },
  {id:'space',name:'Rainbow Orbit',gravity:420,
    road:{color:'#6b58a6',edge:'#f4e6ff',outline:'#111625',depth:42,material:'rainbow'},
    sky:['#020306','#080c15'],mountains:['#595070','#43365f','#302849'],soil:['#e892b8','#6556ab','#333361'],accent:'#eeb1f3',dark:true,
    },
  {id:'rift',name:'Portals',gravity:650,
    road:{color:'#344d5b',edge:'#d6f4ef',outline:'#142831',depth:36,material:'laboratory'},
    sky:['#101c27','#29444d'],mountains:['#435962','#2a414b','#182b35'],soil:['#d6e2dc','#58717b','#293f4b'],accent:'#57ddf6',dark:true,
    }
];

// Short authored features are sequenced differently in every world. Distances
// stay physical: making a course longer adds obstacles instead of stretching ramps.
const FEATURES={
  rollers:{points:[[0,0],[100,-30],[205,8],[315,-52],[430,0],[535,-25],[640,5],[750,-45],[870,0]]},
  whoops:{points:[[0,0],[70,-24],[140,0],[210,-36],[280,0],[350,-26],[420,0],[490,-40],[560,0],[630,-28],[710,0],[820,0]]},
  kickers:{points:[[0,0],[100,0],[310,-75],[360,-75],[540,15],[650,15],[860,-86],[1030,0],[1150,0]]},
  tabletop:{points:[[0,0],[140,0],[400,-155],[585,-155],[880,0],[1040,0]]},
  doubles:{points:[[0,0],[100,0],[340,-155],[530,25],[650,25],[910,-170],[1140,0],[1270,0]]},
  stepup:{points:[[0,0],[130,0],[390,-135],[535,-135],[730,-230],[880,-230],[1220,0],[1370,0]]},
  staircase:{points:[[0,0],[120,0],[340,-100],[470,-100],[700,-195],[820,-195],[1060,-65],[1180,-65],[1400,0],[1530,0]]},
  drop:{points:[[0,0],[100,0],[340,-140],[510,-140],[690,70],[820,70],[1080,0],[1210,0]]},
  gap:{points:[[0,0],[140,0],[470,-190],[730,80],[870,80],[1190,0],[1330,0]],gaps:[[495,680]]},
  bigair:{points:[[0,0],[150,0],[650,-320],[880,-320],[1370,0],[1530,0]],gaps:[[700,860]]},
  lavaHop:{points:[[0,0],[90,0],[230,-45],[280,-45],[430,0],[560,0]],gaps:[[295,365]]},
  alpineCliff:{points:[[0,0],[100,0],[230,-50],[370,-220],[500,-465],[600,-535],[750,-535],[920,-340],[1120,-110],[1280,0],[1430,0]]},
  ridge:{points:[[0,0],[170,0],[970,-470],[1240,-470],[1930,0],[2080,0]]},
  flow:{points:[[0,0],[150,-15],[260,0],[390,-24],[500,0],[630,-32],[760,0]]},
  ascent:{points:[[0,0],[130,0],[350,-85],[485,-85],[730,-210],[930,-210],[1210,-360],[1370,-360]]},
  descent:{points:[[0,0],[100,0],[340,150],[490,150],[610,110],[830,290],[970,290],[1110,250],[1350,360],[1510,360]]},
  portalLaunch:{points:[[0,0],[160,0],[450,-130],[620,-130],[1250,0],[1430,0],[1700,-190],[1830,-190],[2160,0],[2300,0]]},
  portalPit:{points:[[0,0],[180,0],[280,0],[1260,0],[1400,0],[1550,-135],[1720,-135],[1990,0],[2140,0]],gaps:[[300,1230]]}
};
const ROUTES={
  desert:['rollers','kickers','gap','whoops','tabletop','stepup','rollers','ridge','doubles','drop','whoops','gap','tabletop','kickers','staircase','bigair','rollers','doubles','flow','kickers'],
  meadow:['flow','rollers','kickers','doubles','whoops','stepup','rollers','ridge','drop','rollers','gap','doubles','whoops','tabletop','flow','bigair','rollers','stepup','kickers','doubles'],
  park:['kickers','tabletop','doubles','kickers','gap','whoops','stepup','tabletop','drop','doubles','staircase','whoops','bigair','kickers','gap','tabletop','whoops','stepup','doubles','kickers','tabletop','whoops'],
  alpine:['rollers','ascent','stepup','whoops','gap','ascent','kickers','descent','tabletop','rollers','alpineCliff','doubles','drop','alpineCliff','gap','whoops','descent','stepup','bigair','rollers'],
  volcano:['kickers','lavaHop','drop','whoops','gap','tabletop','lavaHop','staircase','doubles','bigair','whoops','lavaHop','stepup','gap','kickers','drop','lavaHop','rollers','tabletop','gap','staircase','lavaHop','whoops','bigair','doubles'],
  city:['tabletop','kickers','gap','stepup','drop','whoops','bigair','staircase','doubles','gap','tabletop','kickers','drop','stepup','bigair','whoops','gap','staircase','kickers','tabletop'],
  space:['rollers','kickers','bigair','whoops','stepup','gap','doubles','staircase','drop','bigair','flow','tabletop','gap','rollers','ridge','kickers','whoops','bigair','doubles','stepup'],
  rift:['rollers','portalLaunch','whoops','tabletop','portalPit','kickers','stepup','portalLaunch','doubles','gap','whoops','portalPit','staircase','drop','portalLaunch','tabletop','rollers','portalPit','kickers','bigair','flow']
};
const TRACKS=WORLDS.map(world=>{
  const width={desert:1,meadow:1.06,park:1,alpine:1.05,volcano:1,city:1.02,space:1.05,rift:1}[world.id];
  const height={desert:1,meadow:.88,park:1,alpine:1.08,volcano:1.02,city:1,space:.94,rift:1}[world.id];
  let x=280,y=world.id==='meadow'?495:world.id==='space'?480:500;
  const points=[[0,y],[x,y]],gaps=[],checkpoints=[180],sections=[];
  ROUTES[world.id].forEach((name,i)=>{
    const f=FEATURES[name],start=x;
    for(const [dx,dy] of f.points.slice(1))points.push([Math.round(x+dx*width),Math.round(y+dy*height)]);
    for(const [a,b] of f.gaps||[])gaps.push([Math.round(x+a*width),Math.round(x+b*width)]);
    x=points.at(-1)[0];y=points.at(-1)[1];sections.push({name,start,end:x});
    if(i%2===1)checkpoints.push(x);
  });
  const length=x+260;points.push([length+600,y]);
  const parkStructures=[],tireBanks=[];
  if(world.id==='park')sections.forEach((section,i)=>{
    const add=(a,b,material)=>parkStructures.push({a:section.start+a,b:section.start+b,material});
    if(section.name==='kickers'){add(100,360,i%2?'steel':'timber');add(650,1030,'steel');}
    if(section.name==='tabletop'){add(140,400,'timber');add(400,585,'container');add(585,880,'steel');}
    if(section.name==='doubles'){add(100,340,'steel');add(650,910,'timber');}
    if(section.name==='stepup'){add(130,535,'steel');add(535,1220,'timber');}
    if(section.name==='staircase')add(120,1400,'steel');
    if(section.name==='drop'){add(100,510,'timber');add(690,1080,'steel');}
    if(section.name==='gap'){add(140,495,'steel');add(680,1190,'timber');}
    if(section.name==='bigair'){add(150,700,'steel');add(860,1370,'steel');}
    tireBanks.push({x:section.start+35,columns:3,rows:2});
    if(section.name==='whoops')tireBanks.push({x:section.start+220,columns:6,rows:3});
  });
  // Five run-up pickups, spaced through the park before its larger obstacles.
  const rockets=world.id==='park'?[0,4,8,13,18].map((index,id)=>({id,x:sections[index].start+60})):[];
  const boostPads=world.id==='space'?[[2,200,620],[8,140,600],[14,200,900],[17,180,680]].map(([index,a,b],id)=>({id,a:sections[index].start+a,b:sections[index].start+b})):
    world.id==='alpine'?[
      ...sections.filter(s=>s.name==='descent').map(s=>({a:Math.round(s.start+30*width),b:Math.round(s.start+340*width)})),
      ...[[0,555,680],[9,95,215],[15,470,610],[19,110,215]].map(([index,a,b])=>({a:sections[index].start+a,b:sections[index].start+b}))
    ].sort((a,b)=>a.a-b.a).map((pad,id)=>({id,...pad})):[];
  const portals=[];
  const rooftops=[],roofRamps=[],roofProps=[];
  if(world.id==='city'){
    for(let i=1;i<points.length;i++){
      const [a,ya]=points[i-1],[b,yb]=points[i],roofY=Math.max(ya,yb);let start=a;
      const pieces=[];
      for(const [left,right] of gaps){if(right<=start)continue;if(left>=b)break;if(left>start)pieces.push([start,Math.min(left,b)]);start=Math.max(start,right);}
      if(start<b)pieces.push([start,b]);
      for(const [left,right] of pieces){
        const previous=rooftops.at(-1);
        if(previous&&previous.b===left&&previous.y===roofY&&right-previous.a<=720)previous.b=right;
        else rooftops.push({a:left,b:right,y:roofY,variant:rooftops.length%2});
        if(ya!==yb)roofRamps.push({a:left,b:right,baseY:roofY});
      }
    }
    rooftops[0].a=-10000;
    rooftops.at(-1).b=Math.max(rooftops.at(-1).b,length+2200);
  }
  const backgroundId=world.id==='space'?'space-v2':world.id==='rift'?'rift-v2':world.id;
  return {...world,background:`assets/backgrounds/${backgroundId}-center-hd.png`,backgroundPanels:['left','center','right'].map(part=>`assets/backgrounds/${backgroundId}-${part}-hd.png`),length,points,gaps,checkpoints,sections,parkStructures,tireBanks,rockets,boostPads,portals,rooftops,roofRamps,roofProps};
});

// Shape-preserving cubic curves share a tangent at every join. Platforms stay
// level and jump heights stay exact, with rounded transitions into each ramp.
const terrainCurves=new WeakMap();
function curveTangents(points){
  let tangents=terrainCurves.get(points);if(tangents)return tangents;
  tangents=new Float64Array(points.length);
  for(let i=1;i<points.length-1;i++){
    const left=points[i][0]-points[i-1][0],right=points[i+1][0]-points[i][0];
    const a=(points[i][1]-points[i-1][1])/left,b=(points[i+1][1]-points[i][1])/right;
    if(a*b>0){const w1=2*right+left,w2=right+2*left;tangents[i]=(w1+w2)/(w1/a+w2/b);}
  }
  terrainCurves.set(points,tangents);return tangents;
}
function terrain(track,x){
  const p=track.points;if(x<=p[0][0])return p[0][1];if(x>=p.at(-1)[0])return p.at(-1)[1];
  let low=1,high=p.length-1;
  while(low<high){const mid=(low+high)>>1;if(x<=p[mid][0])high=mid;else low=mid+1;}
  const [x0,y0]=p[low-1],[x1,y1]=p[low],width=x1-x0,t=(x-x0)/width;
  const tangents=curveTangents(p),m0=tangents[low-1]*width,m1=tangents[low]*width,delta=y1-y0;
  return y0+t*(m0+t*(3*delta-2*m0-m1+t*(m0+m1-2*delta)));
}
const slope=(track,x)=>(terrain(track,x+2)-terrain(track,x-2))/4;
const inGap=(track,x)=>track.gaps.some(([a,b])=>x>a&&x<b);
const lavaLevel=(track,gap)=>Math.max(terrain(track,gap[0]),terrain(track,gap[1]))+(gap[1]-gap[0]<100?58:90);
const edgeRadius=track=>track.id==='space'||track.id==='rift'?track.road.depth/2:track.id==='city'?0:28;
function surface(track,x){
  if(inGap(track,x))return null;
  const radius=edgeRadius(track);let drop=0;
  if(radius)for(const [a,b] of track.gaps){
    const distance=x<=a?a-x:x>=b?x-b:radius;
    if(distance<radius){const t=radius-distance;drop=Math.max(drop,radius-Math.sqrt(Math.max(0,radius*radius-t*t)));}
  }
  return terrain(track,x)+drop;
}
function surfaceSlope(track,x){
  const center=surface(track,x);if(center===null)return slope(track,x);
  const left=surface(track,x-1),right=surface(track,x+1);
  return left===null?(right??center)-center:right===null?center-left:(right-left)/2;
}
// A handful of authored decorations rather than equipment on every building.
const city=TRACKS.find(t=>t.id==='city');
const roofCandidates=city.rooftops.flatMap((r,roof)=>{
  const a=Math.max(300,r.a),b=Math.min(city.length-160,r.b),w=b-a;
  if(w<190)return [];
  const x=[a+w*.5,a+w*.27,a+w*.73].find(x=>Math.abs(terrain(city,x)-r.y)<2);
  return x===undefined?[]:[{x,y:r.y,roof}];
});
['hvac','satellite-dish','water-tank','solar-array','hvac','water-tank','satellite-dish','solar-array'].forEach((id,i)=>{
  const target=city.length*(.025+i*.125);
  const candidate=roofCandidates.filter(p=>city.roofProps.every(q=>Math.abs(p.x-q.x)>1600)).sort((a,b)=>Math.abs(a.x-target)-Math.abs(b.x-target))[0];
  if(candidate)city.roofProps.push({...candidate,id});
});
// Portal planes use outward normals. Crossing inward rotates normal and
// tangential momentum into the destination's outward frame, in either direction.
const rift=TRACKS.find(t=>t.id==='rift');
let wallPair=0,floorPair=0;
for(const section of rift.sections){
  const x=section.start;
  if(section.name==='portalLaunch'){
    const mode=wallPair++,ceiling=mode===1,entryX=x+[570,860,720][mode],exitX=x+[1450,1350,1410][mode];
    rift.portals.push({id:`wall-${mode}`,checkpoint:x+1400,
      blue:{x:entryX,y:terrain(rift,entryX)-[105,145,125][mode],angle:Math.PI+[.12,-.18,.22][mode],radius:76},
      orange:{x:exitX,y:terrain(rift,exitX)-[220,500,200][mode],angle:[-.3,Math.PI/2,-.5][mode],radius:80,upright:ceiling}});
  }
  if(section.name==='portalPit'){
    const mode=floorPair++,entryX=x+[650,710,600][mode],exitX=x+[1340,1270,1350][mode];
    rift.portals.push({id:`floor-${mode}`,checkpoint:x+1370,
      blue:{x:entryX,y:terrain(rift,entryX)+[80,125,40][mode],angle:-Math.PI/2,radius:84},
      orange:{x:exitX,y:terrain(rift,exitX)-[150,420,150][mode],angle:[-.32,Math.PI/2,.12][mode],radius:80,upright:mode===1}});
    if(mode===0){
      // A slow approach drops into this optional energy-building loop; the
      // existing forward catch remains available to riders crossing at speed.
      const loopX=x+470,level=terrain(rift,loopX);
      rift.portals.push({id:'fall-loop',loop:true,checkpoint:x+180,
        blue:{x:loopX,y:level+260,angle:-Math.PI/2,radius:84},
        orange:{x:loopX,y:level-380,angle:Math.PI/2,radius:84}});
    }
  }
}
class Ride{
  constructor(track=TRACKS[0]){
    this.track=track;this.stuntScore=0;this.time=0;this.checkpoint=180;this.crashes=0;this.lives=3;this.gameOver=false;this.events=[];this.portalPasses=0;this.rocketAmmo=0;this.collectedRockets=new Set();this.checkpoints=track.checkpoints.slice(1);this.reset();
  }
  get timeBonus(){return Math.max(0,5000-Math.floor(this.time*50));}
  get score(){return this.stuntScore+(this.finished||this.gameOver?this.timeBonus:0);}
  get totalScore(){return this.stuntScore+this.timeBonus;}
  reset(drop=false){
    this.x=this.checkpoint;this.angle=Math.atan(slope(this.track,this.x));
    this.landingY=Math.min(terrain(this.track,this.x-37*Math.cos(this.angle))-20+37*Math.sin(this.angle),terrain(this.track,this.x+37*Math.cos(this.angle))-20-37*Math.sin(this.angle));
    this.y=this.landingY-(drop?190:0);this.vx=0;this.vy=0;this.omega=0;this.crashed=false;this.finished=false;
    this.contacts=drop?0:2;this.airtime=0;this.airRotation=0;this.airActive=false;this.shownFlips=0;
    this.wheelieTime=0;this.wheelieAwarded=false;this.groundGrace=.15;this.wheelSpin=0;this.dropRemaining=drop?1:0;this.bonkRemaining=0;this.crashCause='impact';this.portalCooldown=0;this.activeLoop=null;this.portalMomentum=false;this.boostRemaining=0;this.roadBoostActive=false;
  }
  fireRocket(){
    if(this.track.id!=='park'||this.rocketAmmo<=0||this.boostRemaining>0||this.finished||this.gameOver||this.dropRemaining>0||this.bonkRemaining>0)return false;
    this.rocketAmmo--;this.boostRemaining=1.35;this.events.push({type:'boost'});return true;
  }
  collectRockets(previousX,previousY){
    // Sweep the rider's centre so a fast boost cannot skip a pickup.
    const dx=this.x-previousX,dy=this.y-previousY,distance=dx*dx+dy*dy;
    for(const rocket of this.track.rockets||[]){
      if(this.collectedRockets.has(rocket.id))continue;
      const y=terrain(this.track,rocket.x)-63,t=clamp(((rocket.x-previousX)*dx+(y-(previousY-24))*dy)/(distance||1),0,1);
      if(Math.hypot(previousX+dx*t-rocket.x,previousY-24+dy*t-y)>52)continue;
      this.collectedRockets.add(rocket.id);this.rocketAmmo++;this.events.push({type:'rocket',x:rocket.x,y});
    }
  }
  respawn(){if(!this.gameOver&&!this.finished&&this.bonkRemaining===0)this.reset(true);}
  crash({bonk=true,cause='impact'}={}){
    if(this.gameOver||this.finished||this.dropRemaining>0||this.bonkRemaining>0)return;
    this.crashes++;this.lives--;this.crashCause=cause;
    this.gameOver=this.lives===0;this.crashed=true;this.airActive=false;this.airRotation=0;
    this.vx=0;this.vy=0;this.omega=0;this.activeLoop=null;this.portalMomentum=false;this.boostRemaining=0;this.roadBoostActive=false;
    if(bonk){this.bonkRemaining=.5;this.events.push({type:'bonk'});return;}
    if(this.gameOver){this.events.push({type:'gameover'});return;}
    this.events.push({type:'crash'});this.respawn();
  }
  step(dt,keys={}){
    if(this.bonkRemaining>0){
      if(!this.gameOver)this.time+=dt;
      this.bonkRemaining=Math.max(0,this.bonkRemaining-dt);
      if(this.bonkRemaining<1e-9){
        this.bonkRemaining=0;
        if(this.gameOver)this.events.push({type:'gameover'});
        else{this.respawn();this.events.push({type:'crash'});}
      }
      return;
    }
    if(this.gameOver)return;
    if(this.finished){this.coast(dt);return;}this.time+=dt;
    if(this.dropRemaining>0){
      this.dropRemaining=Math.max(0,this.dropRemaining-dt);const t=1-this.dropRemaining;
      this.y=this.landingY-190*(1-t*t);this.contacts=this.dropRemaining>0?0:2;return;
    }
    this.portalCooldown=Math.max(0,this.portalCooldown-dt);
    const gas=keys.ArrowUp?1:0,brake=keys.ArrowDown?1:0,lean=(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0),h=dt/8;
    let maxContacts=0;
    for(let s=0;s<8;s++){
      const onGround=this.contacts>0;
      // Tyre contact multiplies the player's throttle, never adding thrust
      // of its own. Flying over the section preserves existing momentum.
      const onBoostPad=onGround&&(this.track.boostPads||[]).some(pad=>[-37,37].some(offset=>{
        const x=this.x+Math.cos(this.angle)*offset,y=this.y+Math.sin(this.angle)*offset,ground=surface(this.track,x);
        return x>=pad.a&&x<=pad.b&&ground!==null&&Math.abs(y+20-ground)<4;
      }));
      const padThrust=onBoostPad&&gas>0;
      if(padThrust&&!this.roadBoostActive)this.events.push({type:'roadboost'});
      this.roadBoostActive=padThrust;
      const boosting=this.boostRemaining>0,boostStep=Math.min(h,this.boostRemaining);
      const speedLimit=onBoostPad?1050:boosting?1000:this.portalMomentum?Math.max(620,Math.abs(this.vx)-(onGround?180:0)*h):this.track.boostPads?.length?Math.max(620,this.vx-180*h):this.track.id==='park'?Math.max(620,this.vx-420*h):620;
      if(onGround){const tangent=Math.atan(slope(this.track,this.x)),throttle=gas*850*(onBoostPad?2.5:1);this.vx+=Math.cos(tangent)*throttle*h;this.vy+=Math.sin(tangent)*throttle*h;if(brake){this.vx*=Math.max(0,1-5*h);this.omega*=1-2*h;}this.vx*=1-.24*h;}
      else{this.vx*=1-.025*h;if(brake)this.omega*=1-2*h;}
      if(boosting){
        const heading=onGround?Math.atan(slope(this.track,this.x)):this.angle;
        this.vx+=Math.cos(heading)*1650*boostStep;this.vy+=Math.sin(heading)*1650*boostStep;
        this.boostRemaining=Math.max(0,this.boostRemaining-h);if(this.boostRemaining<1e-9)this.boostRemaining=0;
      }
      this.vx=clamp(this.vx,this.track.portals?.length?-speedLimit:-100,speedLimit);this.vy+=this.track.gravity*h;this.omega+=lean*(onGround?18:14)*h;this.omega*=1-(onGround?2.5:.6)*h;this.omega=clamp(this.omega,-9,9);
      const previousX=this.x,previousY=this.y;
      this.x+=this.vx*h;this.y+=this.vy*h;this.angle+=this.omega*h;this.x=Math.max(95,this.x);
      this.collectRockets(previousX,previousY);
      if(this.tryPortal(previousX,previousY)){maxContacts=0;continue;}
      // Check the rider before resolving wheels, so a cliff wall cannot rescue a missed jump.
      this.groundGrace-=h;
      const headX=this.x+Math.sin(this.angle)*48,headY=this.y-Math.cos(this.angle)*48,bodyX=this.x+Math.sin(this.angle)*15,bodyY=this.y-Math.cos(this.angle)*15;
      const headGround=surface(this.track,headX),bodyGround=surface(this.track,bodyX);
      const lavaGap=this.track.id==='volcano'?this.track.gaps.find(([a,b])=>this.x>a&&this.x<b):null;
      if(this.groundGrace<=0&&((headGround!==null&&headY+10>headGround)||(bodyGround!==null&&bodyY+10>bodyGround))){
        // A missed jump can touch the side of a cliff before reaching the
        // fall limit. Below its lip that is still a crevice fall, not a bonk.
        const gap=this.track.gaps.find(([a,b])=>this.x>a-50&&this.x<b+50);
        const bank=gap?(Math.abs(this.x-gap[0])<Math.abs(this.x-gap[1])?gap[0]:gap[1]):null;
        this.crash({cause:bank!==null&&this.y>terrain(this.track,bank)+20?'fall':'impact'});return;
      }
      if((lavaGap&&this.y+20>=lavaLevel(this.track,lavaGap))||this.y>terrain(this.track,this.x)+340){this.crash({cause:'fall'});return;}
      let contacts=0;
      for(const offset of [-37,37]){
        const rx=Math.cos(this.angle)*offset,ry=Math.sin(this.angle)*offset,wx=this.x+rx,wy=this.y+ry,ground=surface(this.track,wx);
        if(ground===null)continue;
        const depth=wy+20-ground;
        if(depth>-.8){
          contacts++;const m=surfaceSlope(this.track,wx),norm=Math.sqrt(1+m*m),nx=m/norm,ny=-1/norm;
          if(depth>0){this.x+=nx*depth*.55/norm;this.y+=ny*depth*.55/norm;}
          const cross=rx*ny-ry*nx,normalSpeed=(this.vx-this.omega*ry)*nx+(this.vy+this.omega*rx)*ny;
          if(normalSpeed<0){const impulse=-normalSpeed*1.02/(1+cross*cross/1600);this.vx+=impulse*nx;this.vy+=impulse*ny;this.omega+=cross*impulse/1600;}
          if(!gas&&!brake)this.vx*=1-.25*h;
        }
      }
      this.contacts=contacts;maxContacts=Math.max(maxContacts,contacts);
    }
    this.wheelSpin+=this.vx*dt/20;
    if(maxContacts===0){
      if(!this.airActive){this.airActive=true;this.airRotation=0;this.airtime=0;}
      this.airtime+=dt;this.airRotation+=this.omega*dt;const flips=Math.floor((Math.abs(this.airRotation)+.25)/TAU);
      if(flips>0&&flips!==this.shownFlips){this.shownFlips=flips;this.events.push({type:'pending',label:`${flips>1?flips+'× ':''}${this.airRotation<0?'BACKFLIP':'FRONTFLIP'}`,points:flips*(flips>1?650:500)});}
    }else if(this.airActive){
      if(this.airtime>.24){const flips=Math.floor((Math.abs(this.airRotation)+.35)/TAU),perfect=Math.abs(angleDiff(this.angle,Math.atan(slope(this.track,this.x))))<.28;
        const points=flips*(flips>1?650:500)+(this.airtime>.65?Math.round(this.airtime*5)*10:0)+(perfect&&this.airtime>.85?100:0);
        if(points){this.stuntScore+=points;this.events.push({type:'stunt',label:flips?`${flips>1?flips+'× ':''}${this.airRotation<0?'BACKFLIP':'FRONTFLIP'}${perfect?' · CLEAN!':''}`:perfect?'SMOOTH LANDING':'AIRTIME',points});}
      }
      this.airActive=false;this.airtime=0;this.airRotation=0;this.shownFlips=0;
    }
    if(maxContacts===1&&Math.abs(this.vx)>80&&!this.airActive){this.wheelieTime+=dt;if(this.wheelieTime>.8&&!this.wheelieAwarded){this.stuntScore+=150;this.wheelieAwarded=true;this.events.push({type:'stunt',label:'WHEELIE',points:150});}}
    else{this.wheelieTime=0;this.wheelieAwarded=false;}
    for(const x of this.checkpoints)if(x>this.checkpoint&&this.x>x&&maxContacts>0){this.checkpoint=x;}
    if(this.x>=this.track.length){this.finished=true;this.boostRemaining=0;this.roadBoostActive=false;this.events.push({type:'finish'});}
  }
  tryPortal(previousX,previousY){
    if(this.portalCooldown>0||this.dropRemaining>0||this.bonkRemaining>0||this.finished||this.gameOver)return false;
    for(const pair of this.track.portals||[])for(const [entry,exit] of [[pair.blue,pair.orange],[pair.orange,pair.blue]]){
      const nx=Math.cos(entry.angle),ny=Math.sin(entry.angle);
      const before=(previousX-entry.x)*nx+(previousY-entry.y)*ny,after=(this.x-entry.x)*nx+(this.y-entry.y)*ny;
      if(before<0||after>0||this.vx*nx+this.vy*ny>=0)continue;
      const fraction=before/(before-after||1),hitX=previousX+(this.x-previousX)*fraction,hitY=previousY+(this.y-previousY)*fraction;
      const offset=-(hitX-entry.x)*ny+(hitY-entry.y)*nx;
      if(Math.abs(offset)>entry.radius-12)continue;
      const delta=exit.angle-entry.angle+Math.PI,c=Math.cos(delta),s=Math.sin(delta),vx=this.vx,vy=this.vy;
      this.vx=vx*c-vy*s;this.vy=vx*s+vy*c;
      this.x=exit.x+Math.cos(exit.angle)*88;this.y=exit.y+Math.sin(exit.angle)*88;
      this.angle+=delta;if(exit.upright){this.angle=Math.atan(slope(this.track,exit.x));this.omega=0;}
      this.contacts=0;this.groundGrace=.2;this.portalCooldown=.7;this.portalPasses++;
      const repeatingLoop=this.activeLoop===pair.id;this.activeLoop=null;
      if(pair.loop){
        this.portalMomentum=true;
        if(entry===pair.blue){
          const heading=angleDiff(this.angle,0),speed=Math.hypot(this.vx,this.vy);
          if(!repeatingLoop||Math.abs(heading)<=.32){
            this.vx=0;this.vy=speed;this.activeLoop=pair.id;
            if(!repeatingLoop){this.angle=0;this.omega=0;}else this.angle=heading;
            // The outward spawn and inward crossing test prevent retriggers.
            // A timed lock would eventually break a fast repeating fall.
            this.portalCooldown=0;
          }else{
            this.vx=Math.cos(heading)*speed;this.vy=Math.sin(heading)*speed;
            this.angle=heading;this.portalCooldown=.22;
          }
        }
      }
      if(exit===pair.orange)this.checkpoint=Math.max(this.checkpoint,pair.checkpoint);
      if(!this.airActive){this.airActive=true;this.airtime=0;this.airRotation=0;this.shownFlips=0;}
      this.events.push({type:'portal',pair:pair.id,color:exit===pair.orange?'orange':'blue'});return true;
    }
    return false;
  }
  coast(dt){
    // The result is already banked. Let the actual bike settle and roll out.
    this.vx*=Math.exp(-dt*.65);this.x+=Math.max(0,this.vx)*dt;
    this.vy+=this.track.gravity*dt;this.y+=this.vy*dt;
    this.angle+=this.omega*dt;this.omega*=Math.exp(-dt*4);
    const target=Math.atan(slope(this.track,this.x));
    const floor=Math.min(...[-37,37].map(offset=>terrain(this.track,this.x+Math.cos(this.angle)*offset)-20-Math.sin(this.angle)*offset));
    if(this.y>=floor){
      this.y=floor;this.vy=0;this.contacts=2;
      this.angle+=angleDiff(target,this.angle)*(1-Math.exp(-dt*9));
    }else this.contacts=0;
    this.wheelSpin+=this.vx*dt/20;
  }
}
class RideView{
  constructor(ride){this.reset(ride);}
  capture(){const r=this.ride;this.previous={x:r.x,y:r.y,angle:r.angle,wheelSpin:r.wheelSpin};}
  reset(ride=this.ride){this.ride=ride;this.capture();return this.sample(1);}
  sample(alpha){
    const t=clamp(alpha,0,1),pose=Object.create(this.ride);
    for(const key of ['x','y','angle','wheelSpin'])pose[key]=this.previous[key]+(this.ride[key]-this.previous[key])*t;
    return pose;
  }
}
function cameraGround(ride,viewW){
  const ahead=clamp(ride.vx*.38,-viewW*.24,viewW*.24),direction=ahead<0?-1:1;
  const heights=[0,.5,1].map(t=>{
    const x=ride.x+ahead*t,gap=ride.track.gaps.find(([a,b])=>x>a&&x<b);
    if(gap){
      const bank=terrain(ride.track,direction>0?gap[1]+45:gap[0]-45);
      return ride.track.id==='volcano'?Math.max(bank,lavaLevel(ride.track,gap)):bank;
    }
    return surface(ride.track,x)??terrain(ride.track,x);
  });
  return Math.max(...heights);
}
class Camera{
  constructor(width=1280,height=720){this.x=0;this.y=0;this.baselineY=0;this.groundY=null;this.resize(width,height);}
  resize(width,height){
    this.width=Math.max(1,width);this.height=Math.max(1,height);
    // Compact landscape shows 25% more terrain. Zoom stays fixed until resize.
    const compactLandscape=this.width>this.height&&this.height<=600;
    this.baseScale=Math.min(this.height/900,this.width/1000)*1.2*(compactLandscape?.8:1);this.scale=this.baseScale;
  }
  update(ride,dt,{snap=false}={}){
    this.scale=this.baseScale;
    const viewW=this.width/this.scale,viewH=this.height/this.scale;
    // Follow the upcoming ground, giving jumps room to rise independently.
    // Terrain changes pan up gently; descent reveals the landing much faster.
    const focusY=ride.y-34*Math.cos(ride.angle);
    const halfHeight=57*Math.abs(Math.cos(ride.angle))+56*Math.abs(Math.sin(ride.angle));
    const targetX=ride.x-viewW*.30+clamp(ride.vx*.12,0,80);
    const loop=(ride.track.portals||[]).find(pair=>pair.id===ride.activeLoop);
    const ground=loop?loop.blue.y:cameraGround(ride,viewW),flightTop=ride.y-110;
    if(snap||this.groundY===null){
      this.groundY=ground;
      const restingFocus=ride.contacts>0?ride.y-34:ride.dropRemaining>0?ride.landingY-34:ground-54;
      this.x=targetX;this.y=restingFocus-viewH*.725;this.baselineY=this.y;
    }
    else{
      this.x+=(targetX-this.x)*(1-Math.exp(-dt*3.8));
      this.groundY+=(ground-this.groundY)*(1-Math.exp(-dt*(ground>this.groundY?9:2)));
      const groundTarget=this.groundY-54-viewH*.725;
      if(groundTarget>this.baselineY+viewH*.02)this.baselineY=groundTarget-viewH*.02;
      else if(groundTarget<this.baselineY-viewH*.06)this.baselineY=groundTarget+viewH*.06;
    }
    // Frame the entire vertical loop instead of following every repeated fall.
    if(loop){this.baselineY=(loop.blue.y+loop.orange.y-viewH)/2;if(snap)this.y=this.baselineY;}
    let bottomLimit=Math.max(ride.y+24,focusY+halfHeight+6)-viewH*(loop?.975:.91);
    const topLimit=flightTop-viewH*(loop?.03:.045);
    const landingLimit=ground-viewH*.96;
    if(!loop&&!ride.contacts&&ride.vy>=-25)bottomLimit=Math.max(bottomLimit,Math.min(landingLimit,topLimit));
    let targetY=this.baselineY;
    if(!loop&&!ride.contacts&&ride.dropRemaining<=0){
      targetY=Math.min(targetY,flightTop-viewH*(ride.vy< -25?.15:.07));
      // Keep the real landing bank in view whenever it fits with the rider.
      targetY=Math.max(targetY,Math.min(this.groundY-viewH*.90,topLimit));
    }
    if(!snap)this.y+=(targetY-this.y)*(1-Math.exp(-dt*(targetY>this.y?12:1.65)));
    this.y=clamp(this.y,bottomLimit,topLimit);
    this.x=clamp(this.x,ride.x-viewW*.62,ride.x-viewW*.14);
    return {x:this.x,y:this.y,scale:this.scale,viewW,viewH};
  }
}
function backdropFrame(imageWidth,imageHeight,width,height,progress,verticalOffset=0,artScale=1){
  const ratio=imageWidth/imageHeight;
  const drawHeight=Math.max(height*1.12,width*1.30/ratio)*artScale,drawWidth=drawHeight*ratio;
  const travel=Math.min(drawWidth-width,width*.30);
  return {
    x:(width-drawWidth)/2+travel*(.5-clamp(progress,0,1)),
    y:(height-drawHeight)/2+clamp(verticalOffset,-height*.035,height*.035),
    width:drawWidth,height:drawHeight
  };
}
globalThis.DustlineEngine={Ride,RideView,Camera,backdropFrame,TRACKS,TAU,clamp,terrain,slope,surface,surfaceSlope,edgeRadius,inGap,lavaLevel,angleDiff};
})();
