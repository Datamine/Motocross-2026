import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/rider.js';
const {VEHICLES,DEFAULT_APPEARANCE,normalizeAppearance,loadAppearance,saveAppearance,drawRider}=globalThis.DustlineRider;

test('appearance settings validate stored colors and ride styles',()=>{
  const chosen={vehicle:'scooter',helmet:'#12AB34',top:'#aabbcc',pants:'#123456',bike:'#ee5522',wheels:'#CC55AA'};
  assert.deepEqual(normalizeAppearance(chosen),{...chosen,helmet:'#12ab34',wheels:'#cc55aa'});
  const invalid={vehicle:'<script>',helmet:'red',top:'url(x)',pants:null,bike:'#123',wheels:'blue',unexpected:true};
  assert.deepEqual(normalizeAppearance(invalid),DEFAULT_APPEARANCE);
  assert.deepEqual(normalizeAppearance(null),DEFAULT_APPEARANCE);
});

test('appearance persists and gracefully handles unavailable or damaged storage',()=>{
  const values={},storage={getItem:key=>values[key]??null,setItem:(key,value)=>values[key]=value};
  const look={vehicle:'cruiser',helmet:'#cc3399',top:'#21aa88',pants:'#6754ab',bike:'#e2bf43',wheels:'#f03a82'};
  saveAppearance(storage,look);assert.deepEqual(loadAppearance(storage),look);
  const {wheels,...legacy}=look;values['dustline-rider-v1']=JSON.stringify(legacy);
  assert.deepEqual(loadAppearance(storage),{...legacy,wheels:DEFAULT_APPEARANCE.wheels},'old saved colors survive adding wheel paint');
  values['dustline-rider-v1']='invalid JSON';assert.deepEqual(loadAppearance(storage),DEFAULT_APPEARANCE);
  const blocked={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}};
  assert.deepEqual(loadAppearance(blocked),DEFAULT_APPEARANCE);assert.doesNotThrow(()=>saveAppearance(blocked,look));
});

test('rider drawing delegates to sprites and never falls through to the old geometry',()=>{
  const previous=globalThis.DustlineSprites,calls=[];let ready=false;
  const ctx=new Proxy({}, {get(){return ()=>assert.fail('legacy drawing must never be called');}});
  globalThis.DustlineSprites={prepare:()=>ready,draw(...args){calls.push(args);return ready;}};
  try{
    for(const {id} of VEHICLES){
      const look={...DEFAULT_APPEARANCE,vehicle:id},ride={x:0,y:0,angle:0};
      assert.equal(drawRider(ctx,ride,look),false);
      ready=true;assert.equal(drawRider(ctx,ride,look),true);
      assert.equal(calls.at(-1)[2],look);ready=false;
    }
  }finally{globalThis.DustlineSprites=previous;}
});
