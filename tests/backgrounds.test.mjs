import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import '../public/engine.js';
const {TRACKS}=globalThis.DustlineEngine;

test('eight terrains each ship three distinct native-detail background panels',()=>{
  const hashes=new Set();
  for(const track of TRACKS){
    assert.equal(track.backgroundPanels.length,3);assert.equal(track.background,track.backgroundPanels[1]);
    const dimensions=[];
    for(const asset of track.backgroundPanels){
      assert.match(asset,/^assets\/backgrounds\/[a-z]+(?:-v\d+)?-(left|center|right)-hd\.png$/);
      const bytes=fs.readFileSync(new URL(`../public/${asset}`,import.meta.url));
      assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
      assert.ok(width>=1200&&height>=1200,`${asset} contains higher native detail`);
      dimensions.push([width,height]);hashes.add(createHash('sha256').update(bytes).digest('hex'));
    }
    const h=Math.min(...dimensions.map(d=>d[1])),w=dimensions.reduce((sum,d)=>sum+Math.round(d[0]*h/d[1]),0)-2*Math.round(h*.10);
    assert.ok(w>=3400&&h>=1200,'assembled panorama is higher resolution');
    assert.ok(w*h>2172*724*2.5,'at least 2.5 times the original native pixels');
  }
  assert.equal(hashes.size,TRACKS.length*3);
});

test('both the original and HD generation prompts are saved with the project',()=>{
  const original=JSON.parse(fs.readFileSync(new URL('../art/background-prompts.json',import.meta.url),'utf8'));
  assert.equal(original.generator,'OpenAI built-in image_gen');assert.equal(original.prompts.length,7);
  const hd=JSON.parse(fs.readFileSync(new URL('../art/background-prompts-hd.json',import.meta.url),'utf8'));
  assert.equal(hd.generator,'OpenAI built-in image_gen');assert.equal(hd.prompts.length,21);
  for(const t of TRACKS.filter(t=>t.id!=='rift'))assert.deepEqual(hd.prompts.filter(p=>p.id===t.id).map(p=>p.part),['left','center','right']);
  const rift=JSON.parse(fs.readFileSync(new URL('../art/riftworks-prompts.json',import.meta.url),'utf8'));
  assert.equal(rift.generator,'OpenAI built-in image_gen');assert.deepEqual(rift.prompts.map(p=>p.id),['left','center','right']);
  const space=JSON.parse(fs.readFileSync(new URL('../art/rainbow-orbit-prompts-v2.json',import.meta.url),'utf8'));
  assert.equal(space.generator,'OpenAI built-in image_gen');assert.deepEqual(space.prompts.map(p=>p.id),['left','center','right','meteor']);
  for(const p of space.prompts)assert.ok(fs.existsSync(new URL(`../${p.output}`,import.meta.url)));
  const meteor=fs.readFileSync(new URL('../public/assets/effects/shooting-star-v1.png',import.meta.url));
  assert.equal(meteor[25],6,'shooting-star PNG has a real alpha channel');
});

test('Desert Run ships a high-resolution generated sandstone material and its generation prompt',()=>{
  const spec=JSON.parse(fs.readFileSync(new URL('../art/desert-ground-prompts-v1.json',import.meta.url),'utf8'));
  assert.equal(spec.generator,'OpenAI built-in image_gen');assert.equal(spec.prompts.length,1);
  const bytes=fs.readFileSync(new URL(`../${spec.prompts[0].output}`,import.meta.url));
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.ok(bytes.readUInt32BE(16)>=1200&&bytes.readUInt32BE(20)>=1200);
});

test('Neon Rooftops ships generated facade and roof materials plus transparent equipment sprites',()=>{
  const spec=JSON.parse(fs.readFileSync(new URL('../art/neon-rooftops-prompts-v1.json',import.meta.url),'utf8'));
  assert.equal(spec.generator,'OpenAI built-in image_gen');assert.equal(spec.prompts.length,5);
  const hashes=new Set();
  for(const p of spec.prompts){
    const bytes=fs.readFileSync(new URL(`../${p.output}`,import.meta.url));
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.ok(bytes.readUInt32BE(16)>=1000&&bytes.readUInt32BE(20)>=1000);
    if(p.transparent)assert.equal(bytes[25],6,'equipment uses PNG alpha');
    hashes.add(createHash('sha256').update(bytes).digest('hex'));
  }
  assert.equal(hashes.size,5);
});

test('Neon Rooftops includes two additional generated transparent prop designs and their prompts',()=>{
  const spec=JSON.parse(fs.readFileSync(new URL('../art/neon-rooftops-props-prompts-v2.json',import.meta.url),'utf8'));
  assert.equal(spec.generator,'OpenAI built-in image_gen');assert.equal(spec.prompts.length,2);
  for(const p of spec.prompts){
    const bytes=fs.readFileSync(new URL(`../${p.output}`,import.meta.url));
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(bytes[25],6);
    assert.ok(bytes.readUInt32BE(16)>=1500&&bytes.readUInt32BE(20)>=1000);
  }
});

test('Portals uses the regenerated detailed laboratory panorama and saves its generation prompts',()=>{
  const track=TRACKS.find(t=>t.id==='rift'),spec=JSON.parse(fs.readFileSync(new URL('../art/portals-background-prompts-v2.json',import.meta.url),'utf8'));
  assert.equal(spec.generator,'OpenAI built-in image_gen');assert.equal(spec.prompts.length,3);
  for(const [i,p] of spec.prompts.entries()){
    assert.equal(p.output,`public/${track.backgroundPanels[i]}`);assert.match(p.prompt,/NO empty gray gradient/);
    const bytes=fs.readFileSync(new URL(`../${p.output}`,import.meta.url));
    assert.ok(bytes.readUInt32BE(16)>=1200&&bytes.readUInt32BE(20)>=1200);
  }
});
