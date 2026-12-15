import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {writeCardArt} from './jae-card-art.mjs';
import {CARDS,rollPack,parseSave,addPack,emptySave} from '../assets/jae-packs-core.mjs';
function fixedChase(x,pick=.25){let n=0;return ()=>n++===4?x:pick;}
test('56 unique cards, two secrets, both Prime forms and all art files',()=>{
 assert.equal(CARDS.length,56);assert.equal(new Set(CARDS.map(c=>c.id)).size,56);
 assert.deepEqual(Object.fromEntries(['common','uncommon','rare','super','secret','full'].map(r=>[r,CARDS.filter(c=>c.rarity===r).length])),{common:24,uncommon:14,rare:8,super:2,secret:2,full:6});
 const out=fs.mkdtempSync(path.join(os.tmpdir(),'jae-art-'));
 try {writeCardArt(out);assert.equal(fs.readdirSync(out).length,56);assert.match(fs.readFileSync(path.join(out,'51.svg'),'utf8'),/viewBox="0 0 290 420"/);}finally{fs.rmSync(out,{recursive:true,force:true});}
 assert.equal(CARDS[46].art,'robot');assert.equal(CARDS[47].art,'truck');
});
test('20,000 equal chase intervals verify exact odds and five distinct cards per pack',()=>{
 const totals={common:0,uncommon:0,rare:0,super:0,secret:0,full:0};
 for(let i=0;i<20000;i++){
  const p=rollPack(fixedChase((i+.5)/20000));assert.equal(p.length,5);assert.equal(new Set(p).size,5);
  assert.deepEqual(p.slice(0,4).map(id=>CARDS[id-1].rarity),['common','common','common','uncommon']);totals[CARDS[p[4]-1].rarity]++;
 }
 assert.deepEqual(totals,{common:0,uncommon:3490,rare:16000,super:100,secret:10,full:400});
 for(const [x,r] of [[0,'secret'],[.0005,'super'],[.0055,'full'],[.0255,'rare'],[.8255,'uncommon'],[.999999,'uncommon']])assert.equal(CARDS[rollPack(fixedChase(x))[4]-1].rarity,r);
});
test('all 56 cards are reachable',()=>{
 const seen=new Set();for(const chase of [0,.001,.01,.1,.9])for(let i=0;i<200;i++)rollPack(fixedChase(chase,(i+.5)/200)).forEach(id=>seen.add(id));assert.equal(seen.size,56);
});
test('packs survive unrevealed reloads, duplicates accumulate and damaged saves recover',()=>{
 let s=addPack(emptySave(),[1,2,3,25,49]);s=parseSave(JSON.stringify(s));assert.equal(s.counts[49],1);assert.deepEqual(s.revealed,[]);assert.equal(s.packs,1);assert.equal(s.last.length,5);
 s=addPack(s,[1,2,3,25,50]);assert.equal(s.counts[1],2);assert.equal(s.packs,2);assert.deepEqual(parseSave('not json'),emptySave());
 const repaired=parseSave(JSON.stringify({version:1,counts:{1:-1,2:1.5,3:2,99:100},packs:-3,last:[99],revealed:50}));assert.deepEqual(repaired.counts,{3:2});assert.equal(repaired.packs,0);assert.deepEqual(repaired.last,[]);
});

test('legacy sequential reveals and arbitrary reveal slots survive reload',()=>{
 const save=addPack(emptySave(),[1,2,3,25,56]);
 assert.deepEqual(parseSave(JSON.stringify({...save,revealed:2})).revealed,[0,1]);
 assert.deepEqual(parseSave(JSON.stringify({...save,revealed:[4,0,4,9]})).revealed,[4,0]);
 assert.equal(parseSave(JSON.stringify(save)).counts[56],1);
});

import {loadBinder,commitBinder} from '../assets/jae-binder.mjs';
import {KEY} from '../assets/jae-packs-core.mjs';
function storageMock(){
 const store=new Map();
 return {
  getItem:key=>store.get(key)??null,
  setItem:(key,value)=>store.set(key,value)
 };
}
const firstDraw=()=>[1,2,3,25,49];
const secondDraw=()=>[1,2,4,28,55];
test('an unopened pack, a partial reveal, and duplicate copies survive fresh reads',()=>{
 const store=storageMock();
 const first=commitBinder(store,emptySave(),null,firstDraw).saved;
 assert.deepEqual(loadBinder(store).last,firstDraw());
 assert.equal(loadBinder(store).counts[49],1);
 assert.equal(commitBinder(store,first,null,secondDraw).refresh,true);
 commitBinder(store,first,[4,1]);
 assert.deepEqual(loadBinder(store).revealed,[4,1]);
 commitBinder(store,loadBinder(store),[0,1,2,3,4]);
 commitBinder(store,loadBinder(store),null,secondDraw);
 const binder=loadBinder(store);
 assert.equal(binder.packs,2);
 assert.equal(binder.counts[1],2);
 assert.equal(binder.counts[49],1);
 assert.equal(binder.counts[55],1);
 assert.equal(Object.values(binder.counts).reduce((a,b)=>a+b),10);
});
test('two tabs merge reveals without overwriting a newer pack or rerolling it',()=>{
 const store=storageMock();
 const first=commitBinder(store,emptySave(),null,firstDraw).saved;
 commitBinder(store,first,[2]);
 assert.equal(commitBinder(store,first,[4]).refresh,true);
 assert.deepEqual(loadBinder(store).revealed,[2,4]);
 const opened=commitBinder(store,first,[0,1,3]).saved;
 const next=commitBinder(store,opened,null,secondDraw).saved;
 assert.equal(commitBinder(store,opened,null,()=>assert.fail('stale rip')).refresh,true);
 assert.deepEqual(commitBinder(store,first,[1]),{saved:next,refresh:true});
 assert.deepEqual(loadBinder(store),next);
});
test('failed reads, blocked writes, silent drops, and damaged saves never confirm a pack',()=>{
 const store=storageMock();
 const first=commitBinder(store,emptySave(),null,firstDraw).saved;
 const stop=()=>{throw Error('storage unavailable')};
 for(const overrides of [{getItem:stop},{setItem:stop},{setItem:()=>{}}]){
  assert.throws(()=>commitBinder({...store,...overrides},first,[4]));
  assert.deepEqual(loadBinder(store),first);
 }
 for(const raw of ['broken','{"version":2}',JSON.stringify({...first,counts:{1:1}})]){
  store.setItem(KEY,raw);
  assert.throws(()=>commitBinder(store,emptySave(),null,firstDraw));
  assert.equal(store.getItem(KEY),raw);
 }
});
test('legacy sequential reveals can be finished using the existing storage key',()=>{
 const store=storageMock();
 store.setItem('psrmalam-jae-packs-v1',JSON.stringify({...addPack(emptySave(),firstDraw()),revealed:3}));
 assert.deepEqual(loadBinder(store).revealed,[0,1,2]);
 commitBinder(store,loadBinder(store),[3,4]);
 assert.equal(loadBinder(store).revealed.length,5);
});
