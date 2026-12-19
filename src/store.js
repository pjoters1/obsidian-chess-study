import {hash} from './core.js';
const ROOT='Chess Trainer';
const REP_DIR=ROOT+'/Repertoires';
const EVENT_DIR=ROOT+'/Progress';
const NOTE_DIR=ROOT+'/Notes';
const GROUP_DIR=ROOT+'/Groups';
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export const progressEvent=event=>({...event,id:event.id||uid()});
export function encode(title,data){
  return '# '+String(title).replace(/[\r\n]/g,' ')+'\n\n```json\n'+JSON.stringify(data,null,2)+'\n```\n';
}
export function decode(text){
  const m=text.match(/^\s*#[^\n]*\n\s*```json\s*\n([\s\S]*?)\n```\s*$/);
  if(!m)throw new Error('Not a Chess Study data file.');
  return JSON.parse(m[1]);
}
function filename(name){
  return String(name).replace(/[\\/:*?"<>|#\[\]\r\n]/g,'-').trim().slice(0,72)||'Repertoire';
}
export class Store{
  constructor(vault){
    this.vault=vault;
    this.progressWrites=Promise.resolve();
    try{
      const k='chess-study-device-v1';this.device=localStorage.getItem(k);
      if(!this.device){this.device=uid();localStorage.setItem(k,this.device)}
    }catch{this.device=uid()}
    this.device=this.device.replace(/[^a-zA-Z0-9-]/g,'').slice(0,90)||uid();
  }
  async ensure(path){
    let soFar='';
    for(const part of path.split('/')){
      soFar=soFar?soFar+'/'+part:part;
      if(!this.vault.getAbstractFileByPath(soFar)){
        try{await this.vault.createFolder(soFar)}catch(e){if(!this.vault.getAbstractFileByPath(soFar))throw e;}
      }
    }
  }
  async load(){
    const reps=[],events=[],notes=[],groups={},warnings=[];
    for(const f of this.vault.getMarkdownFiles()){
      if(!isChessData(f.path))continue;
      try{
        const v=decode(await this.vault.read(f));
        if(f.path.startsWith(REP_DIR+'/')){
          if(v.schema!==1||!v.id||!Array.isArray(v.lines)||!['w','b'].includes(v.color))throw new Error('Invalid repertoire data');
          reps.push({...v,filePath:f.path});
        }else if(f.path.startsWith(GROUP_DIR+'/')){
          if(v.schema!==1||typeof v.rep!=='string'||!v.groups||typeof v.groups!=='object'||Array.isArray(v.groups))throw new Error('Invalid group settings');
          groups[v.rep]=Object.fromEntries(Object.entries(v.groups).filter(([k,v])=>/^[a-z0-9]+$/i.test(k)&&typeof v==='string'&&v.trim()));
        }else if(f.path.startsWith(NOTE_DIR+'/')){
          if(v.schema!==1||!v.rep||!['variation','position','group'].includes(v.scope)||typeof v.target!=='string'||typeof v.text!=='string')throw new Error('Invalid study note');
          notes.push({...v,filePath:f.path});
        }else{
          if(!Array.isArray(v.events))throw new Error('Invalid progress log');
          events.push(...v.events.filter(e=>e&&e.id&&e.rep&&e.line&&Number.isFinite(e.at)));
        }
      }catch(e){warnings.push(f.path+': '+e.message)}
    }
    return {reps:[...new Map(reps.map(r=>[r.id,r])).values()].sort((a,b)=>a.name.localeCompare(b.name)),events:[...new Map(events.map(e=>[e.id,e])).values()],notes:[...new Map(notes.sort((a,b)=>(a.updatedAt||0)-(b.updatedAt||0)).map(n=>[noteKey(n),n])).values()],groups,warnings};
  }
  async add(rep){
    await this.ensure(REP_DIR);
    const loaded=await this.load();
    if(loaded.reps.some(r=>r.id===rep.id))return false;
    await this.vault.create(REP_DIR+'/'+filename(rep.name)+'-'+rep.color+'-'+rep.id+'.md',encode(rep.name,rep));
    return true;
  }
  async saveGroups(rep,updates){
    if(!/^[a-z0-9]+$/i.test(rep))throw new Error('Invalid repertoire ID.');
    await this.ensure(GROUP_DIR);
    const path=GROUP_DIR+'/Groups-'+rep+'.md',file=this.vault.getAbstractFileByPath(path);
    let merged={};
    const apply=old=>{
      const previous=old?decode(old):{schema:1,rep,groups:{}};
      if(previous.rep!==rep||!previous.groups||typeof previous.groups!=='object')throw new Error('Invalid group file; refusing to overwrite.');
      merged={...previous.groups};
      for(const [id,value] of Object.entries(updates)){
        if(!/^[a-z0-9]+$/i.test(id))throw new Error('Invalid variation ID.');
        if(value==null)delete merged[id];
        else if(typeof value==='string'&&value.trim()&&value.length<=160)merged[id]=value;
        else throw new Error('Invalid group path.');
      }
      return encode('Chess Study — group assignments',{schema:1,rep,groups:merged});
    };
    if(file){
      if(typeof this.vault.process==='function')await this.vault.process(file,apply);
      else await this.vault.modify(file,apply(await this.vault.read(file)));
    }else await this.vault.create(path,apply(null));
    return merged;
  }
  async saveNote(note){
    if(!/^[a-z0-9]+$/i.test(note.rep)||!['variation','position','group'].includes(note.scope)||!note.target||typeof note.text!=='string')throw new Error('Invalid note target.');
    if(note.text.length>200000)throw new Error('Study note is too long; split it into smaller notes.');
    await this.ensure(NOTE_DIR);
    const path=NOTE_DIR+'/Note-'+note.rep+'-'+note.scope+'-'+hash(note.target)+'.md';
    const entry={schema:1,rep:note.rep,scope:note.scope,target:note.target,title:note.title,text:note.text,updatedAt:Date.now()};
    const file=this.vault.getAbstractFileByPath(path);
    if(file){
      const update=old=>{
        if(noteKey(decode(old))!==noteKey(note))throw new Error('Refusing to overwrite a different study note.');
        return encode(note.title||'Chess Study note',entry);
      };
      if(typeof this.vault.process==='function')await this.vault.process(file,update);
      else await this.vault.modify(file,update(await this.vault.read(file)));
    }else await this.vault.create(path,encode(note.title||'Chess Study note',entry));
    return {...entry,filePath:path};
  }
  async append(event){
    const [result]=await this.appendMany([event]);
    return result;
  }
  appendMany(events){
    const records=events.map(progressEvent);
    const write=this.progressWrites.then(async()=>{
      await this.ensure(EVENT_DIR);
      const months=new Map();
      for(const record of records){
        const month=new Date(record.at).toISOString().slice(0,7);
        if(!months.has(month))months.set(month,[]);
        months.get(month).push(record);
      }
      for(const [month,batch] of months)await this.writeProgressMonth(month,batch);
      return records;
    });
    this.progressWrites=write.catch(()=>{});
    return write;
  }
  async writeProgressMonth(month,batch){
    const path=EVENT_DIR+'/Device-'+this.device+'-'+month+'.md';
    const file=this.vault.getAbstractFileByPath(path);
    if(file){
      const update=text=>{
        const old=decode(text);
        if(!Array.isArray(old.events))throw new Error('Progress file is invalid; refusing to overwrite.');
        const known=new Set(old.events.map(event=>event.id));
        const fresh=batch.filter(event=>{
          if(known.has(event.id))return false;
          known.add(event.id);return true;
        });
        return fresh.length?encode('Chess Study progress — '+this.device,{schema:1,device:this.device,events:[...old.events,...fresh]}):text;
      };
      if(typeof this.vault.process==='function')await this.vault.process(file,update);
      else await this.vault.modify(file,update(await this.vault.read(file)));
    }else await this.vault.create(path,encode('Chess Study progress — '+this.device,{schema:1,device:this.device,events:[...new Map(batch.map(event=>[event.id,event])).values()]}));
  }
}
export function noteKey(note){return [note.rep,note.scope,note.target].join('|')}
export function isChessData(path){return path.startsWith(REP_DIR+'/')||path.startsWith(EVENT_DIR+'/')||path.startsWith(NOTE_DIR+'/')||path.startsWith(GROUP_DIR+'/')}
