import assert from 'node:assert/strict';
import {Store,encode,decode,noteKey} from '../src/store.js';
import {DAY,makeRepertoire,progressFor} from '../src/core.js';
class Vault{
  constructor(){this.files=new Map();this.folders=new Set()}
  getAbstractFileByPath(p){return this.files.get(p)||this.folders.has(p)&&{path:p}}
  getMarkdownFiles(){return [...this.files.values()]}
  async createFolder(p){this.folders.add(p)}
  async create(path,content){if(this.files.has(path))throw Error('exists');const f={path,content};this.files.set(path,f);return f}
  async read(f){return f.content}
  async process(f,fn){f.content=fn(f.content)}
}
const vault=new Vault(),a=new Store(vault),b=new Store(vault);a.device='computer';b.device='phone';
const rep=makeRepertoire('English','w','1. c4 e5 2. Nc3 *');
assert(await a.add(rep));assert(!(await b.add(rep)));
await a.append({rep:rep.id,line:rep.lines[0].id,at:Date.now(),attempts:2,correct:2,hints:0,perfect:true});
await b.append({rep:rep.id,line:rep.lines[0].id,at:Date.now(),attempts:3,correct:2,hints:0,perfect:false});
await a.append({rep:rep.id,line:rep.lines[0].id,at:Date.now(),attempts:2,correct:2,hints:0,perfect:true});
const data=await a.load();
assert.equal(data.reps.length,1);assert.equal(data.events.length,3);assert.equal(vault.files.size,3);
assert.deepEqual(decode(encode('Test',{a:'```\nhello'})),{a:'```\nhello'});
console.log('Vault storage tests passed: duplicate import, two-device merge, atomic append, Markdown round trip.');

const vNote={rep:rep.id,scope:'variation',target:rep.lines[0].id,title:'Line notes',text:'Learn to control d5.'};
await a.saveNote(vNote);await b.saveNote({...vNote,text:'Updated explanation'});
const position={rep:rep.id,scope:'position',target:'start FEN key',title:'Shared position',text:'Same position, independent of move order.'};
await b.saveNote(position);
const notes=(await a.load()).notes;
assert.equal(notes.length,2);assert.equal(notes.find(n=>noteKey(n)===noteKey(vNote)).text,'Updated explanation');
assert.equal(notes.find(n=>noteKey(n)===noteKey(position)).text,position.text);
console.log('Note tests passed: edit, shared position and two-device read.');

assert.deepEqual(await a.saveGroups(rep.id,{[rep.lines[0].id]:'Custom / English'}),{[rep.lines[0].id]:'Custom / English'});
assert.equal((await b.load()).groups[rep.id][rep.lines[0].id],'Custom / English');
assert.deepEqual(await b.saveGroups(rep.id,{[rep.lines[0].id]:null}),{});
assert.deepEqual((await a.load()).groups[rep.id],{});
console.log('Group persistence and reset tests passed.');

const groupNote={rep:rep.id,scope:'group',target:'Custom / English',title:'Group note',text:'Plans for this family'};
await a.saveNote(groupNote);
assert.equal((await b.load()).notes.find(n=>noteKey(n)===noteKey(groupNote)).text,groupNote.text);
assert.equal((await b.load()).warnings.length,0);
console.log('Group notes persist and load on the second device.');

const existingVault=new Vault(),line=rep.lines[0].id;
const reviewAt=Date.UTC(2026,11,1);
const legacy={id:'legacy-review',rep:rep.id,line,at:reviewAt,attempts:2,correct:2,hints:0,perfect:true};
const inherited={schema:1,rep:rep.id,scope:'group',target:'English',text:'Existing group note',updatedAt:reviewAt};
await existingVault.create('Chess Trainer/Repertoires/Existing.md',encode('Existing',rep));
await existingVault.create('Chess Trainer/Progress/Device-legacy-2026-12.md',encode('Progress',{schema:1,events:[legacy]}));
await existingVault.create('Chess Trainer/Notes/Existing.md',encode('Existing note',inherited));
await existingVault.create('Chess Trainer/Groups/Existing.md',encode('Existing groups',{schema:1,rep:rep.id,groups:{[line]:'English / Repertoire'}}));
const existingStore=new Store(existingVault);
await existingStore.append({rep:rep.id,line,at:reviewAt+DAY+1,kind:'extra',attempts:1,correct:0,moveAttempts:1,correctMoves:1,hints:1,perfect:false,
  decisions:[{fen:rep.lines[0].fen,expected:'c4',hint:true,reason:'board vision'}]});
const upgraded=await existingStore.load();
assert.equal(upgraded.reps[0].id,rep.id);
assert.deepEqual(upgraded.reps[0].lines,rep.lines);
assert.equal(upgraded.groups[rep.id][line],'English / Repertoire');
assert.equal(noteKey(upgraded.notes[0]),noteKey(inherited));
assert.equal(upgraded.notes[0].text,inherited.text);
assert.deepEqual(upgraded.events.find(e=>e.id===legacy.id),legacy);
const {due,stage,reviews,extra}=progressFor(upgraded.events,rep.id,line);
assert.deepEqual({due,stage,reviews,extra},{due:reviewAt+DAY,stage:2,reviews:1,extra:1});
assert.deepEqual(upgraded.warnings,[]);
console.log('Existing vault fixtures load alongside a Board Vision event without changing their schedule.');

const retryVault=new Vault(),retryStore=new Store(retryVault);
const create=retryVault.create.bind(retryVault);
let interrupted=true;
retryVault.create=async (...params)=>{
  const file=await create(...params);
  if(interrupted){interrupted=false;throw Error('Write completed before acknowledgement was lost');}
  return file;
};
const retryEvent={id:'stable-completion',rep:rep.id,line,at:reviewAt,kind:'extra',moveAttempts:2,correctMoves:1,hints:0};
await assert.rejects(retryStore.append(retryEvent),/acknowledgement/);
await retryStore.append(retryEvent);
assert.deepEqual((await retryStore.load()).events,[retryEvent]);
assert.equal(decode((await retryVault.read(retryVault.getMarkdownFiles()[0]))).events.length,1);
console.log('Progress save retries preserve one completion after a lost acknowledgement.');

const bulk=await existingStore.appendMany([
  {rep:rep.id,line:'second',at:reviewAt,kind:'enroll',srsVersion:1},
  {rep:rep.id,line:'third',at:reviewAt,kind:'enroll',srsVersion:1}
]);
const concurrentStore=new Store(existingVault);
concurrentStore.device='second-device';
const starting=progressFor(upgraded.events,rep.id,line);
const scheduledStart=starting.due+DAY;
const concurrentReviews=await Promise.all([existingStore,concurrentStore].map((writer,index)=>writer.append({
  rep:rep.id,line,kind:'scheduled',at:scheduledStart+index,startedAt:scheduledStart,srsVersion:1,
  reviewToken:starting.token,perfect:index===0,moveAttempts:2,correctMoves:index===0?2:1,hints:0
})));
const mergedRecords=(await concurrentStore.load()).events;
assert(bulk.every(entry=>mergedRecords.some(event=>entry.id===event.id)));
assert(concurrentReviews.every(entry=>mergedRecords.some(event=>entry.id===event.id)));
assert.equal(progressFor(mergedRecords,rep.id,line).reviews,starting.reviews+1);
assert.equal(progressFor(mergedRecords,rep.id,line).stage,3);
console.log('Bulk enrollment and separate device logs merge into one scheduled outcome.');
