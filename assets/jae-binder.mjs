import {KEY, emptySave, parseSave, addPack, rollPack} from './jae-packs-core.mjs?v=2';

// Keep the original key and upgrade sequential reveals in memory on read.
export function loadBinder(storage) {
 const raw=storage.getItem(KEY);
 if(raw===null)return emptySave();
 const data=JSON.parse(raw);
 const saved=parseSave(raw);
 // Never replace an unreadable, incomplete or newer-format binder with an empty one.
 if(data?.version!==1 || !data.counts || data.packs!==saved.packs ||
    Object.keys(data.counts).length!==Object.keys(saved.counts).length ||
    Object.values(saved.counts).reduce((a,b)=>a+b,0)!==saved.packs*5 ||
    (saved.packs && (new Set(saved.last).size!==5 || saved.last.some(id=>!saved.counts[id])))){
  throw new Error('Invalid binder');
 }
 return saved;
}

// The UI may be showing an earlier pack. Only apply actions to the pack that
// was actually tapped, and always use the most recent counts and reveal slots.
export function commitBinder(storage, displayed, slots=null, draw=rollPack) {
 const latest=loadBinder(storage);
 if(latest.packs!==displayed.packs || latest.last.join()!==displayed.last.join() ||
    (slots===null && latest.last.length!==latest.revealed.length)){
  return {saved:latest,refresh:true};
 }
 let next;
 if(slots===null){
  next=addPack(latest,draw());
 } else {
  const revealed=[...new Set([...latest.revealed,...slots])];
  if(!latest.last.length || revealed.some(i=>!Number.isInteger(i)||i<0||i>=5))throw new Error('Invalid slot');
  next={...latest,revealed};
 }
 const raw=JSON.stringify(next);
 storage.setItem(KEY,raw);
 if(storage.getItem(KEY)!==raw)throw new Error('Save not confirmed');
 return {saved:next,refresh:slots!==null && latest.revealed.join()!==displayed.revealed.join()};
}
