(() => {
const STORAGE_KEY='dustline-rider-v1';
const VEHICLES=[{id:'bicycle',name:'Bicycle'},{id:'dirtbike',name:'Dirt bike'},{id:'scooter',name:'Scooter',description:'Vespa-style scooter'},{id:'cruiser',name:'Cruiser'}];
const DEFAULT_APPEARANCE=Object.freeze({vehicle:'dirtbike',helmet:'#e8e2c6',top:'#e3b44d',pants:'#3c5148',bike:'#d9593c',wheels:'#94a2ac'});
function normalizeAppearance(value){
  const source=value&&typeof value==='object'?value:{},result={...DEFAULT_APPEARANCE};
  if(VEHICLES.some(v=>v.id===source.vehicle))result.vehicle=source.vehicle;
  for(const key of ['helmet','top','pants','bike','wheels'])if(typeof source[key]==='string'&&/^#[0-9a-f]{6}$/i.test(source[key]))result[key]=source[key].toLowerCase();
  return result;
}
function loadAppearance(storage){try{return normalizeAppearance(JSON.parse(storage.getItem(STORAGE_KEY)||'null'));}catch{return {...DEFAULT_APPEARANCE};}}
function saveAppearance(storage,value){try{storage.setItem(STORAGE_KEY,JSON.stringify(normalizeAppearance(value)));}catch{}}
// Sprite-only rendering: decoding never falls through to the retired drawing.
function prepareRider(look){return globalThis.DustlineSprites?.prepare(look)||false;}
function drawRider(ctx,ride,look,options={}){return globalThis.DustlineSprites?.draw(ctx,ride,look,options)||false;}
globalThis.DustlineRider={VEHICLES,DEFAULT_APPEARANCE,normalizeAppearance,loadAppearance,saveAppearance,prepareRider,drawRider};
})();
