// Minimal test-only Obsidian API and in-memory vault.
export const Platform={isMobile:false};
export class Notice{constructor(msg){globalThis.notices.push(String(msg));const n=document.createElement('div');n.className='test-notice';n.textContent=msg;document.body.appendChild(n);setTimeout(()=>n.remove(),1200)}}
export class Modal{
 constructor(app){this.app=app;this.contentEl=document.createElement('div');this.modalEl=this.contentEl}
 open(){this.shell=document.createElement('div');this.shell.className='modal-test';this.shell.append(this.contentEl);document.body.append(this.shell);this.onOpen?.()}
 close(){this.onClose?.();this.shell?.remove()}
}
export class ItemView{
 constructor(leaf){this.leaf=leaf;this.app=leaf.app;this.contentEl=document.querySelector('#app')}
 registerEvent(){}
}
export class Plugin{
 constructor(app){this.app=app}
 registerView(type,cb){this.app.factory=cb}
 addRibbonIcon(){}
 addCommand(){}
}
export class TestVault{
 constructor(){this.files=new Map();this.listeners={};this.folders=new Set()}
 getAbstractFileByPath(p){return this.files.get(p)||(this.folders.has(p)?{path:p}:null)}
 getMarkdownFiles(){return [...this.files.values()]}
 async createFolder(p){this.folders.add(p)}
 async create(path,content){if(this.files.has(path))throw Error('exists');const f={path,extension:'md',content};this.files.set(path,f);this.emit('create',f);return f}
 async read(f){return f.content}
 async modify(f,content){f.content=content;this.emit('modify',f)}
 async process(f,cb){await this.modify(f,cb(f.content))}
 on(name,cb){(this.listeners[name]??=[]).push(cb);return cb}
 emit(name,file){for(const f of this.listeners[name]||[])f(file)}
}
