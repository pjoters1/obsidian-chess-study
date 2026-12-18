import assert from 'node:assert/strict';
import {Store,encode,decode,noteKey} from '../src/store.js';
import {makeRepertoire} from '../src/core.js';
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
