import { Plugin,ItemView,Modal,Notice,Platform } from 'obsidian';
import { Chess,uci,play,key,formatMoves,boardAt,boardAxes,boardFiles,makeRepertoire,positionIndex,progressFor,chooseLine,buildPrompt,QUESTIONS,automaticGroup,normalizeGroup,lineGroup,inGroup,groupOptions,groupAncestors,troubleSpots,compareLines,comparisonPrompt,moveLabel } from './core.js';
import { Store,isChessData,noteKey } from './store.js';
import { analyzePosition } from './engine.js';
import { ChessSound } from './sound.js';
import { squareCoverage,coverageCategory,pieceRelationships,moveImpact,tacticalRelationships } from './vision.js';
import englishPgn from './english.pgn';
const VIEW='chess-study-view';
const pieces={p:'♟',n:'♞',b:'♝',r:'♜',q:'♛',k:'♚'};
const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
const visionLayers=[['my','My coverage'],['opponent','Opponent coverage'],['contested','Contested squares'],['combined','Combined coverage'],['off','Coverage off']];
const relationshipOptions=[
  ['attack','Attack arrows','→'],['defense','Defense arrows','→'],
  ['undefended','Undefended pieces','U'],['attackedUndefended','Attacked and undefended','!'],
  ['unfavorable','Potentially unfavorable exchanges','±']
];
const tacticalOptions=[
  ['absolutePin','Absolute pins','P'],['relativePin','Relative pins','R'],['fork','Forks','F'],
  ['discovered','Discovered attacks','D'],['skewer','King skewers','S']
];
const impactLegend=[
  ['wControl','White control','W'],['bControl','Black control','B'],['contestChange','Contested','C'],
  ['newAttack','New attack','A'],['newDefense','New defense','D'],['newExposure','Newly exposed','!']
];
const tacticLabel=new Map(tacticalOptions.map(([id,label])=>[id,label]));
function el(parent,tag,cls,text){
  const e=parent.ownerDocument.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;parent.appendChild(e);return e;
}
function button(parent,text,cb,cls='',disabled=false){
  const b=el(parent,'button','cs-button '+cls,text);b.type='button';b.disabled=disabled;b.addEventListener('click',cb);return b;
}
function select(parent,label,options,value,cb){
  const wrap=el(parent,'label','cs-field');el(wrap,'span','cs-label',label);
  const s=el(wrap,'select','cs-select');s.setAttribute('aria-label',label);for(const [v,t] of options){const o=el(s,'option','',t);o.value=v;}s.value=value;s.addEventListener('change',()=>cb(s.value));return s;
}
function checkbox(parent,label,checked,onChange){
  const wrap=el(parent,'label','cs-vision-checkbox');
  const input=el(wrap,'input');input.type='checkbox';input.checked=checked;
  el(wrap,'span','',label);
  input.addEventListener('change',()=>onChange(input.checked));
  return input;
}
function boardArrow(svg,axes,from,to,kind,geometric=false){
  const ns=svg.namespaceURI;
  const point=sq=>[axes.files.indexOf(sq[0])+.5,axes.ranks.indexOf(Number(sq[1]))+.5];
  const [x1,y1]=point(from),[x2,y2]=point(to);
  const length=Math.hypot(x2-x1,y2-y1),dx=(x2-x1)/length,dy=(y2-y1)/length;
  const hint=kind==='hint',start=hint?0:.28,end=hint?0:.31;
  const tipX=x2-dx*end,tipY=y2-dy*end;
  const depth=hint ? .38 : .20,width=hint ? .23 : .13;
  const baseX=tipX-dx*depth,baseY=tipY-dy*depth;
  const arrow=svg.ownerDocument.createElementNS(ns,'g');
  arrow.setAttribute('class','cs-arrow-'+kind+(geometric?' cs-geometric':''));
  arrow.dataset.from=from;arrow.dataset.to=to;
  const line=svg.ownerDocument.createElementNS(ns,'line');
  line.setAttribute('x1',x1+dx*start);line.setAttribute('y1',y1+dy*start);
  line.setAttribute('x2',baseX);line.setAttribute('y2',baseY);
  line.setAttribute('stroke-width',hint ? .19 : .09);line.setAttribute('stroke-linecap','round');
  arrow.appendChild(line);
  const head=svg.ownerDocument.createElementNS(ns,'polygon');
  head.setAttribute('points',[[tipX,tipY],[baseX-dy*width,baseY+dx*width],[baseX+dy*width,baseY-dx*width]].map(p=>p.join(',')).join(' '));
  arrow.appendChild(head);svg.appendChild(arrow);
}

function boardSvg(board,cls){
  const svg=board.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 8 8');svg.setAttribute('class',cls);svg.setAttribute('aria-hidden','true');
  board.appendChild(svg);
  return svg;
}
const sideName=color=>color==='w'?'White':'Black';
function dueLabel(p){
  if(!p.reviews)return 'New';
  if(p.due<=Date.now())return 'Due';
  if(p.streak>=4)return 'Mastered';
  return 'Review '+new Date(p.due).toLocaleDateString(undefined,{month:'short',day:'numeric'});
}
function errorText(e){return e?.message||String(e)}
class ImportModal extends Modal{
  constructor(app,onImport){super(app);this.onImport=onImport;}
  onOpen(){
    const c=this.contentEl;c.classList.add('cs-import');el(c,'h2','', 'Import PGN');
    el(c,'p','cs-muted','Choose a PGN file or paste one or more games and variations. Training colour controls which side you play.');
    const nameWrap=el(c,'label','cs-field');el(nameWrap,'span','cs-label','Repertoire name');const name=el(nameWrap,'input','cs-input');name.placeholder='e.g. Sicilian Accelerated Dragon';name.setAttribute('aria-label','Repertoire name');
    let color='w';select(c,'Play as',[['w','White'],['b','Black']],color,v=>color=v);
    const file=el(c,'input','cs-file');file.type='file';file.accept='.pgn,.txt,application/x-chess-pgn,text/plain';
    const textWrap=el(c,'label','cs-field');el(textWrap,'span','cs-label','PGN text');const area=el(textWrap,'textarea','cs-pgn');area.rows=9;area.setAttribute('aria-label','PGN text');area.placeholder='[Event "My repertoire"]\n\n1. c4 e5 ...';
    file.addEventListener('change',async()=>{const f=file.files?.[0];if(!f)return;try{if(f.size>10e6)throw new Error('PGN exceeds 10 MB. Split it into smaller files.');area.value=await f.text();if(!name.value)name.value=f.name.replace(/\.[^.]+$/,'');}catch(e){status.textContent=errorText(e)}});
    const status=el(c,'div','cs-status');status.setAttribute('role','status');
    button(c,'Use my 50 English Opening lines',()=>{name.value='English Opening';color='w';c.querySelector('select').value='w';area.value=englishPgn;status.textContent='50 lines loaded. Press Import repertoire.'},'cs-secondary');
    const actions=el(c,'div','cs-row');
    const imp=button(actions,'Import repertoire',async()=>{
      if(!name.value.trim()||!area.value.trim()){status.textContent='Enter a name and PGN first.';return;}
      if(area.value.length>10e6){status.textContent='PGN exceeds 10 MB. Split into smaller files.';return;}
      imp.disabled=true;status.textContent='Validating moves…';
      try{const rep=makeRepertoire(name.value,color,area.value);await this.onImport(rep);this.close();}
      catch(e){status.textContent=errorText(e);imp.disabled=false;}
    },'cs-primary');
    button(actions,'Cancel',()=>this.close(),'cs-secondary');
  }
  onClose(){this.contentEl.replaceChildren()}
}
class GroupModal extends Modal{
  constructor(app,rep,overrides,save){super(app);this.rep=rep;this.overrides=overrides;this.save=save;this.selected=new Set()}
  onOpen(){
    const c=this.contentEl;c.classList.add('cs-group-modal');el(c,'h2','','Organize drill groups');
    el(c,'p','cs-muted','Select one or more variations, then assign a group path. Use / for nested groups (for example: King’s English / Four Knights).');
    const wrap=el(c,'label','cs-field');el(wrap,'span','cs-label','Group path');
    const group=el(wrap,'input','cs-input');group.setAttribute('aria-label','Group path');group.placeholder="King's English / Four Knights";
    const options=groupOptions(this.rep.lines,this.overrides);
    select(c,'Existing group',[['','Choose an existing group'],...options.map(x=>[x.path,x.path])],'',v=>{if(v)group.value=v});
    const search=el(c,'input','cs-input');search.placeholder='Filter variations…';search.setAttribute('aria-label','Filter variations');
    const list=el(c,'div','cs-group-list');
    const status=el(c,'div','cs-status');status.setAttribute('role','status');
    const matches=()=>this.rep.lines.filter(l=>(l.title+' '+lineGroup(l,this.overrides)).toLowerCase().includes(search.value.toLowerCase()));
    const render=()=>{
      list.replaceChildren();
      for(const line of matches()){
        const row=el(list,'label','cs-group-row');
        const check=el(row,'input');check.type='checkbox';check.checked=this.selected.has(line.id);
        check.addEventListener('change',()=>{if(check.checked)this.selected.add(line.id);else this.selected.delete(line.id);status.textContent=this.selected.size+' selected';});
        const t=el(row,'span','cs-group-line');el(t,'strong','',line.title);el(t,'small','cs-muted',lineGroup(line,this.overrides));
      }
    };
    search.addEventListener('input',render);render();
    const actions=el(c,'div','cs-row');
    button(actions,'Select visible',()=>{for(const l of matches())this.selected.add(l.id);render();status.textContent=this.selected.size+' selected'},'cs-secondary');
    button(actions,'Clear selection',()=>{this.selected.clear();render();status.textContent='0 selected'},'cs-secondary');
    const apply=async reset=>{
      if(!this.selected.size){status.textContent='Select at least one variation.';return;}
      const value=reset?null:normalizeGroup(group.value);
      if(!reset&&!value){status.textContent='Enter a group path.';return;}
      assign.disabled=true;restore.disabled=true;
      try{await this.save(Object.fromEntries([...this.selected].map(id=>[id,value])));this.close();}
      catch(e){status.textContent=errorText(e);assign.disabled=false;restore.disabled=false;}
    };
    const assign=button(actions,'Assign group',()=>apply(false),'cs-primary');
    const restore=button(actions,'Restore automatic groups',()=>apply(true),'cs-secondary');
  }
  onClose(){this.contentEl.replaceChildren()}
}
class GroupNotesModal extends Modal{
  constructor(app,rep,paths,initial,find,save){super(app);this.rep=rep;this.paths=paths;this.selected=paths.includes(initial)?initial:paths[0];this.find=find;this.save=save;this.drafts=new Map()}
  onOpen(){
    const c=this.contentEl;c.classList.add('cs-group-modal');el(c,'h2','','Group notes');
    el(c,'p','cs-muted','Write shared ideas for an opening or subsection. Every variation below this group inherits its notes.');
    if(!this.paths.length){el(c,'p','','There are no groups in this repertoire.');return}
    const wrap=el(c,'div','cs-group-modal');
    select(c,'Group note scope',this.paths.map(p=>[p,p]),this.selected,v=>{this.selected=v;this.renderEditor(wrap)});
    c.appendChild(wrap);this.renderEditor(wrap);
  }
  renderEditor(wrap){
    wrap.replaceChildren();
    const target=this.selected,ref={rep:this.rep.id,scope:'group',target,title:this.rep.name+' — '+target+' — group notes'};
    const area=el(wrap,'textarea','cs-note-input');area.rows=9;area.setAttribute('aria-label','Edit group notes');area.placeholder='Typical plans, threats, move-order rules…';
    area.value=this.drafts.has(target)?this.drafts.get(target):this.find(ref)?.text||'';
    area.addEventListener('input',()=>this.drafts.set(target,area.value));
    const status=el(wrap,'div','cs-status');status.setAttribute('role','status');
    const actions=el(wrap,'div','cs-row');
    const save=button(actions,'Save group note',async()=>{
      const value=area.value;save.disabled=true;
      try{await this.save(ref,value);if(this.drafts.get(target)===value)this.drafts.delete(target);status.textContent='Group note saved.';new Notice('Group note saved to your vault.')}
      catch(e){status.textContent=errorText(e)}
      finally{save.disabled=false}
    },'cs-primary');
    button(actions,'Close',()=>this.close(),'cs-secondary');
  }
  onClose(){this.contentEl.replaceChildren()}
}
function previewBoard(parent,fen,color,label,lastMove){
  const game=new Chess(fen),board=el(parent,'div','cs-board cs-preview-board');
  board.setAttribute('role','img');board.setAttribute('aria-label',label+' chess position');
  const {files,ranks}=boardAxes(color);
  ranks.forEach((rank,ri)=>files.forEach((file,fi)=>{
    const p=game.get(file+rank),sq=el(board,'div','cs-square '+((boardFiles.indexOf(file)+rank)%2===0?'cs-light':'cs-dark'));
    if(lastMove&&(lastMove.uci.slice(0,2)===file+rank||lastMove.uci.slice(2,4)===file+rank))sq.classList.add('cs-last');
    if(fi===0)el(sq,'span','cs-rank',String(rank));if(ri===7)el(sq,'span','cs-file-label',file);
    if(p)el(sq,'span','cs-piece '+(p.color==='w'?'cs-white':'cs-black'),pieces[p.type]);
  }));
}
class CompareModal extends Modal{
  constructor(app,rep,first,overrides){
    super(app);this.rep=rep;this.overrides=overrides;this.a=first;
    this.b=rep.lines.filter(l=>l.id!==first.id).sort((a,b)=>compareLines(first,b).prefix-compareLines(first,a).prefix||Number(lineGroup(b,overrides)===lineGroup(first,overrides))-Number(lineGroup(a,overrides)===lineGroup(first,overrides)))[0];
    this.question='';this.jumpDiff();
  }
  jumpDiff(){const c=compareLines(this.a,this.b);const n=c.sameStart?c.prefix+1:0;this.pa=Math.min(n,this.a.moves.length);this.pb=Math.min(n,this.b.moves.length)}
  onOpen(){this.modalEl?.classList.add('cs-comparison-modal');this.render()}
  onClose(){this.contentEl.replaceChildren()}
  render(){
    const c=this.contentEl;c.classList.add('cs-comparison');c.replaceChildren();
    const comparison=compareLines(this.a,this.b);
    el(c,'h2','','Compare variations');
    const choices=el(c,'div','cs-compare-grid');
    const options=this.rep.lines.map(l=>[l.id,l.title]);
    select(choices,'Variation A',options,this.a.id,v=>{const next=this.rep.lines.find(l=>l.id===v);if(next.id===this.b.id)this.b=this.a;this.a=next;this.jumpDiff();this.render()});
    select(choices,'Variation B',options,this.b.id,v=>{const next=this.rep.lines.find(l=>l.id===v);if(next.id===this.a.id)this.a=this.b;this.b=next;this.jumpDiff();this.render()});
    const summary=el(c,'section','cs-compare-summary');
    el(summary,'strong','',comparison.sameStart?comparison.prefix+' shared half-moves before divergence':'Different starting positions');
    if(comparison.sameStart)el(summary,'div','', 'A: '+(comparison.firstA?moveLabel(comparison.firstA.before,comparison.firstA.san):'End of line')+'  ·  B: '+(comparison.firstB?moveLabel(comparison.firstB.before,comparison.firstB.san):'End of line'));
    const meeting=comparison.meetings[0];
    el(summary,'small','cs-muted',meeting?'Later shared position: A after '+meeting.a+' half-moves, B after '+meeting.b+'.':'No later shared position in these imported lines.');
    const nav=el(c,'div','cs-row');
    button(nav,'← Both',()=>{this.pa=Math.max(0,this.pa-1);this.pb=Math.max(0,this.pb-1);this.render()},'cs-secondary',this.pa===0&&this.pb===0);
    button(nav,'Both →',()=>{this.pa=Math.min(this.a.moves.length,this.pa+1);this.pb=Math.min(this.b.moves.length,this.pb+1);this.render()},'cs-secondary',this.pa===this.a.moves.length&&this.pb===this.b.moves.length);
    button(nav,'Jump to divergence',()=>{this.jumpDiff();this.render()},'cs-primary');
    button(nav,'Jump to shared position',()=>{this.pa=meeting.a;this.pb=meeting.b;this.render()},'cs-secondary',!meeting);
    const boards=el(c,'div','cs-compare-grid');
    const pane=(line,ply,which,positions,set)=>{
      const panel=el(boards,'section','cs-compare-pane');
      el(panel,'h3','',which+' · '+line.title);
      el(panel,'small','cs-muted',lineGroup(line,this.overrides));
      previewBoard(panel,positions[ply],this.rep.color,which,line.moves[ply-1]);
      const row=el(panel,'div','cs-row cs-compare-nav');button(row,'←',()=>{set(ply-1);this.render()},'cs-secondary',ply===0).setAttribute('aria-label','Previous '+which+' move');
      el(row,'span','cs-muted','After '+ply+' / '+line.moves.length+' half-moves');
      button(row,'→',()=>{set(ply+1);this.render()},'cs-secondary',ply===line.moves.length).setAttribute('aria-label','Next '+which+' move');
      const list=el(panel,'div','cs-moves cs-compare-moves');
      button(list,'Start',()=>{set(0);this.render()},'cs-move '+(ply===0?'cs-active-move':''));
      for(let i=0;i<line.moves.length;i++){
        const m=line.moves[i];
        button(list,moveLabel(m.before,m.san),()=>{set(i+1);this.render()},'cs-move '+(i+1===ply?'cs-active-move ':'')+(comparison.sameStart&&i===comparison.prefix?'cs-divergent':''));
      }
    };
    pane(this.a,this.pa,'A',comparison.positionsA,v=>this.pa=v);pane(this.b,this.pb,'B',comparison.positionsB,v=>this.pb=v);
    const label=el(c,'label','cs-field');el(label,'span','cs-label','Optional comparison question');
    const input=el(label,'textarea','cs-custom');input.rows=2;input.value=this.question;input.placeholder='Why this move order? Which moves are interchangeable?';input.addEventListener('input',()=>this.question=input.value);
    button(c,'Copy comparison for ChatGPT',()=>this.copy(),'cs-primary cs-copy cs-compare-copy');
  }
  async copy(){
    const prompt=comparisonPrompt(this.rep,this.a,this.b,this.pa,this.pb,this.question);
    try{await this.contentEl.ownerDocument.defaultView.navigator.clipboard.writeText(prompt);new Notice('Comparison copied. Paste into ChatGPT.')}
    catch{const modal=new Modal(this.app);el(modal.contentEl,'h2','','Copy this comparison');const a=el(modal.contentEl,'textarea','cs-prompt-fallback');a.value=prompt;a.rows=14;modal.open();a.focus();a.select()}
  }
}

class PromotionModal extends Modal{
  constructor(app,callback,onDismiss){super(app);this.callback=callback;this.onDismiss=onDismiss}
  onOpen(){
    el(this.contentEl,'h2','','Promote pawn');
    const r=el(this.contentEl,'div','cs-row');
    for(const p of ['q','r','b','n'])button(r,pieces[p]+' '+names[p],()=>{this.callback(p);this.close()},'cs-secondary');
  }
  onClose(){this.onDismiss();this.contentEl.replaceChildren()}
}
class StudyView extends ItemView{
  constructor(leaf,plugin){
    super(leaf);this.plugin=plugin;this.store=plugin.store;
    this.reps=[];this.events=[];this.rep=null;this.line=null;this.index=new Map();
    this.mode='drill';this.scope='all';this.groupScope='';this.groups={};this.dueOnly=true;this.setupOpen=true;this.orientation=null;this.game=null;this.cursor=0;this.history=[];
    this.selected=null;this.legal=[];this.lastMove=null;this.lastDecision=null;this.attempted=null;
    this.attempts=0;this.correct=0;this.hints=0;this.decisions=[];this.missStreak=0;this.hintUci=null;this.decisionHint=null;this.visionHint=null;this.completed=false;this.busy=false;this.timer=null;this.savePending=false;
    this.visionEnabled=false;this.visionLayer='combined';this.visionInspect=false;this.inspectedSquare=null;
    this.visionOptions=new Set();this.visionSections=new Set();this.lastPlayed=null;
    this.status='';this.statusKind='';this.lastLineId=null;this.question='why';this.custom='';
    this.contextMode='current';this.analyses=new Map();this.analysing=null;this.active=false;this.reloadTimer=null;this.notes=[];this.noteDrafts=new Map();this.notesOpen=false;this.spotSelection='';this.includeRecovered=false;this.activeSpot=null;this.lastSpotId=null;this.groupNoteSelection='';
  }
  getViewType(){return VIEW}
  getDisplayText(){return 'Chess Study'}
  getIcon(){return 'book-open'}
  async onOpen(){
    this.active=true;this.contentEl.classList.add('chess-study-view');this.sound=new ChessSound(this.contentEl.ownerDocument.defaultView);
    await this.reload(true);
    this.registerEvent(this.app.vault.on('modify',f=>{if(isChessData(f.path))this.scheduleReload()}));
    this.registerEvent(this.app.vault.on('create',f=>{if(isChessData(f.path))this.scheduleReload()}));
    this.registerEvent(this.app.vault.on('delete',f=>{if(isChessData(f.path))this.scheduleReload()}));
  }
  async onClose(){this.active=false;this.cancelTimer();this.cancelDrag?.();this.sound?.close();clearTimeout(this.reloadTimer)}
  scheduleReload(){clearTimeout(this.reloadTimer);this.reloadTimer=setTimeout(()=>{if(this.active)this.reload(false)},350)}
  async reload(initial){
    if(!initial&&this.dragActive){this.scheduleReload();return;}
    try{
      const result=await this.store.load();if(!this.active)return;if(this.dragActive){this.scheduleReload();return;}
      this.reps=result.reps;this.events=result.events;this.notes=result.notes||[];this.groups=result.groups||{};
      if(result.warnings.length)new Notice('Chess Study skipped '+result.warnings.length+' damaged data file(s).');
      const existing=this.reps.find(r=>r.id===this.rep?.id);
      if(!existing){this.cancelTimer();this.rep=this.reps[0]||null;this.line=null;this.game=null;this.scope='all';this.groupScope='';this.index=positionIndex(this.rep?.lines||[]);}
      else if(!this.line){this.rep=existing;this.index=positionIndex(existing.lines)}
      if(this.rep&&this.groupScope&&!groupOptions(this.rep.lines,this.groupOverrides()).some(g=>g.path===this.groupScope)){this.groupScope='';this.scope='all';}
      if(initial&&this.rep&&!this.line){this.status='Choose a drill or review to begin.'}
      this.render();
    }catch(e){new Notice('Chess Study: '+errorText(e));this.status='Unable to load repertoire data.';this.render();}
  }
  cancelTimer(){if(this.timer)clearTimeout(this.timer);this.timer=null;this.busy=false}
  async importRep(){
    new ImportModal(this.app,async rep=>{
      const added=await this.store.add(rep);await this.reload(false);
      this.changeRep(rep.id);new Notice(added?'Imported '+rep.lines.length+' playable variations.':'This repertoire is already imported.');
    }).open();
  }
  changeRep(id){
    if(this.savePending||this.pendingSummary){this.render();return;}
    this.cancelTimer();this.rep=this.reps.find(r=>r.id===id)||null;this.orientation=null;this.index=positionIndex(this.rep?.lines||[]);
    this.scope='all';this.groupScope='';this.spotSelection='';this.activeSpot=null;this.lastSpotId=null;this.setupOpen=true;this.notesOpen=false;this.line=null;this.game=null;this.completed=false;this.lastDecision=null;this.attempted=null;this.status='Choose a drill or review to begin.';this.statusKind='';this.render();
  }
  setMode(mode){
    if(this.savePending||this.pendingSummary)return;
    this.cancelTimer();this.mode=mode;this.activeSpot=null;this.spotSelection='';this.setupOpen=true;this.notesOpen=false;this.line=null;this.game=null;this.completed=false;this.lastDecision=null;this.attempted=null;this.selected=null;
    this.status=mode==='review'?'Choose a variation, then start review.':mode==='trouble'?'Choose a trouble spot to practice.':'Choose a drill to begin.';this.statusKind='';this.render();
  }
  groupOverrides(){return this.groups[this.rep?.id]||{}}
  groupLines(){return this.rep?.lines.filter(l=>inGroup(l,this.groupScope,this.groupOverrides()))||[]}
  scopeLines(){return this.groupLines().filter(l=>this.scope==='all'||l.id===this.scope)}
  organizeGroups(){
    if(!this.rep)return;
    const rep=this.rep;
    new GroupModal(this.app,rep,this.groupOverrides(),async updates=>{
      this.groups[rep.id]=await this.store.saveGroups(rep.id,updates);
      if(this.groupScope&&!groupOptions(rep.lines,this.groupOverrides()).some(g=>g.path===this.groupScope))this.groupScope='';
      if(this.scope!=='all'&&!this.groupLines().some(l=>l.id===this.scope))this.scope='all';
      this.render();new Notice('Drill groups saved. Progress is unchanged.');
    }).open()
  }
  isPractice(){return this.mode!=='review'}
  spots(){return troubleSpots(this.events,this.rep.id,this.scopeLines(),this.rep.color)}
  async saveStudyNote(ref,value){
    const k=noteKey(ref),note=await this.store.saveNote({...ref,text:value});
    this.notes=[...this.notes.filter(n=>noteKey(n)!==k),note];
    if(this.noteDrafts.get(k)===value)this.noteDrafts.delete(k);
    if(value.trim())this.recordHint('study notes');
    if(this.active)this.render();
    return note;
  }
  openGroupNotes(){
    if(!this.rep)return;
    if(this.isPractice()&&this.turnReady()&&this.notes.some(n=>n.rep===this.rep.id&&n.scope==='group'&&n.text.trim()))this.recordHint('group notes');
    const paths=[...new Set([...groupOptions(this.rep.lines,this.groupOverrides()).map(g=>g.path),...this.notes.filter(n=>n.rep===this.rep.id&&n.scope==='group').map(n=>n.target)])].sort();
    const initial=this.groupScope||(this.line?lineGroup(this.line,this.groupOverrides()):paths[0]);
    new GroupNotesModal(this.app,this.rep,paths,initial,ref=>this.notes.find(n=>noteKey(n)===noteKey(ref)),(ref,value)=>this.saveStudyNote(ref,value)).open();
    this.render();
  }
  openComparison(){
    if(!this.rep||this.rep.lines.length<2)return;
    this.recordHint('variation comparison');
    const first=this.line||this.scopeLines()[0]||this.rep.lines[0];
    new CompareModal(this.app,this.rep,first,this.groupOverrides()).open();
    this.render();
  }
  startTrouble(explicit){
    if(!this.rep||this.savePending||this.pendingSummary)return;
    const spots=this.spots(),available=spots.filter(p=>this.includeRecovered||!p.recovered);
    const chosen=explicit||available.find(p=>p.id===this.spotSelection)||available.find(p=>p.id!==this.lastSpotId)||available[0];
    this.mode='trouble';
    if(explicit&&!this.scopeLines().some(l=>l.id===explicit.line.id)){this.groupScope='';this.scope=explicit.line.id;}
    if(!chosen){this.setupOpen=true;this.status=spots.length?'All trouble spots in this selection are recovered. Include recovered spots to practice again.':'No recorded trouble spots here. Complete a drill with missed moves or hints first.';this.statusKind='';this.render();return;}
    this.sound?.unlock();this.cancelTimer();
    this.activeSpot=chosen;this.sessionKind='trouble';this.sessionStartedAt=Date.now();this.sessionGroup=this.groupScope;this.sessionScope=chosen.line.id;this.sessionFen=chosen.line.fen;
    this.line=chosen.line;this.cursor=chosen.ply;this.game=boardAt(this.line,this.cursor);this.lastPlayed=null;this.history=this.line.moves.slice(0,this.cursor).map(m=>({san:m.san,uci:m.uci}));
    const last=this.history.at(-1);this.lastMove=last?{from:last.uci.slice(0,2),to:last.uci.slice(2,4)}:null;
    this.lastDecision=null;this.attempted=null;this.selected=null;this.legal=[];this.attempts=0;this.correct=0;this.hints=0;this.decisions=[];this.missStreak=0;this.hintUci=null;this.decisionHint=null;this.visionHint=null;this.notesOpen=false;this.setupOpen=false;this.completed=false;this.contextMode='current';this.statusKind='';
    this.status='Trouble spot · '+sideName(this.rep.color)+' to move';this.render();
  }
  start(options={}){
    if(!this.rep||this.savePending||this.pendingSummary)return;
    if(this.mode==='trouble'){this.startTrouble(options.spot);return}
    this.activeSpot=null;this.sound?.unlock();this.cancelTimer();
    const now=Date.now();
    let line=options.line;
    if(!line){
      if(this.mode==='review'||this.scope!=='all')line=this.scopeLines()[0];
      else line=chooseLine(this.scopeLines(),this.events,this.rep.id,this.lastLineId,now,this.dueOnly);
    }
    if(!line){
      this.status='No scheduled variations due. Replay for extra training, or switch Practice to Extra training.';this.statusKind='';this.setupOpen=true;
      if(!this.completed){this.line=null;this.game=null;}
      this.render();return;
    }
    const progress=progressFor(this.events,this.rep.id,line.id);
    this.sessionKind=this.mode==='review'?'review':options.extra||!this.dueOnly||progress.due>now?'extra':'scheduled';
    this.sessionStartedAt=now;this.sessionGroup=this.groupScope;
    this.setupOpen=false;this.sessionScope=options.exact?line.id:this.scope;this.sessionFen=line.fen;this.line=line;this.game=new Chess(line.fen);this.cursor=0;this.history=[];this.lastMove=null;this.lastPlayed=null;this.lastDecision=null;this.attempted=null;
    this.selected=null;this.legal=[];this.attempts=0;this.correct=0;this.hints=0;this.decisions=[];this.missStreak=0;this.hintUci=null;this.decisionHint=null;this.visionHint=null;this.notesOpen=false;
    this.completed=false;this.statusKind='';this.status=this.mode==='drill'?(this.sessionKind==='scheduled'?'Scheduled review · starting…':'Extra training · starting…'):'Review the moves at your own pace.';this.contextMode='current';
    this.render();if(this.mode==='drill')this.advanceOpponent();
  }
  replay(){if(this.mode==='trouble'&&this.activeSpot)this.startTrouble(this.activeSpot);else if(this.line&&this.mode==='drill')this.start({line:this.line,extra:true,exact:true})}
  nextVariation(){if(this.mode==='trouble')this.spotSelection='';else this.scope='all';this.start()}
  expected(){return this.line?.moves[this.cursor]||null}
  currentCtx(){
    if(!this.line||!this.game||!this.rep)return null;
    const fen=this.game.fen(),expect=this.expected(),alts=this.index.get(key(fen))||[];
    return {rep:this.rep,line:this.line,fen,startFen:this.sessionFen||this.line.fen,history:this.history.slice(),expected:expect?.san,expectedUci:expect?.uci,attempted:this.attempted?.san,attemptedUci:this.attempted?.uci,alternatives:[...new Set(alts.map(x=>x.move.san))]};
  }
  context(){
    const c=(this.contextMode==='previous'||this.completed||this.busy)&&this.lastDecision?this.lastDecision:this.currentCtx();
    if(!c)return null;
    return {...c,analysis:this.analyses.get(this.analysisKey(c))||null};
  }
  analysisKey(ctx){return [ctx.fen,ctx.expectedUci,ctx.attemptedUci].join('|')}
  turnReady(){return !!this.game&&!this.completed&&!this.busy&&!this.savePending&&(this.mode==='review'||this.game.turn()===this.rep.color)}
  advanceOpponent(){
    if(!this.game||this.mode!=='drill')return;
    if(this.cursor>=this.line.moves.length){void this.finish();return;}
    if(this.game.turn()===this.rep.color){this.busy=false;this.status=this.statusKind==='warn'?this.status:sideName(this.rep.color)+' to move';this.render();return}
    this.busy=true;this.status=sideName(this.game.turn())+' replies…';this.render();
    this.timer=setTimeout(()=>{
      this.timer=null;if(!this.active||!this.game||this.mode!=='drill')return;
      try{this.applyReference(this.expected());this.busy=false;this.statusKind='';this.advanceOpponent();}
      catch(e){this.busy=false;this.status='Repertoire position mismatch: '+errorText(e);this.statusKind='warn';this.render()}
    },420);
  }
  applyReference(ref){
    if(!ref)throw new Error('No reference move.');
    if(key(this.game.fen())!==key(ref.before))throw new Error('Reference FEN does not match current board.');
    const actual=play(this.game,ref.uci);
    this.lastPlayed=actual;
    this.history.push({san:actual.san,uci:ref.uci});this.lastMove=actual;this.cursor++;this.selected=null;this.legal=[];this.attempted=null;this.missStreak=0;this.hintUci=null;this.decisionHint=null;this.visionHint=null;if(this.isPractice())this.notesOpen=false;this.sound?.move(actual,this.game);
  }
  chooseSquare(square){
    this.sound?.unlock();if(!this.turnReady())return;
    if(this.selected&&this.legal.some(m=>m.to===square)){this.tryFromTo(this.selected,square);return}
    if(this.selected===square){this.selected=null;this.legal=[];this.render();return}
    const piece=this.game.get(square);if(piece&&piece.color===this.game.turn()){
      this.selected=square;this.legal=this.game.moves({square,verbose:true});this.render();
    }else{this.selected=null;this.legal=[];this.render()}
  }
  tryFromTo(from,to){
    if(!this.turnReady())return;
    if(this.promotion?.game===this.game&&this.promotion.cursor===this.cursor)return;
    const options=this.game.moves({square:from,verbose:true}).filter(m=>m.to===to);
    if(!options.length){this.selected=null;this.legal=[];this.status='That move is not legal in this position.';this.statusKind='warn';this.sound?.play('miss');this.render();return}
    if(options.length>1){
      const request={game:this.game,cursor:this.cursor};
      this.promotion=request;
      new PromotionModal(this.app,p=>{
        if(this.promotion!==request||request.game!==this.game||request.cursor!==this.cursor)return;
        this.promotion=null;
        this.tryMove(options.find(m=>m.promotion===p));
      },()=>{if(this.promotion===request)this.promotion=null}).open();
      return;
    }
    this.tryMove(options[0]);
  }
  tryMove(move){
    const expected=this.expected();if(!move||!expected||!this.turnReady())return;
    const actualUci=uci(move),ctx=this.currentCtx();this.selected=null;this.legal=[];
    if(actualUci===expected.uci){
      if(this.isPractice()){this.attempts++;this.correct++;this.decisions.push({fen:ctx.fen,expected:expected.san,played:move.san,correct:true});}
      // Retain a rejected attempt for asking about the previous decision.
      this.lastDecision={...ctx,attempted:ctx.attempted,attemptedUci:ctx.attemptedUci};
      this.applyReference(expected);this.statusKind='good';this.status='Correct — '+move.san;this.contextMode='current';
      this.render();if(this.mode==='trouble')void this.finish();else if(this.mode==='drill')this.advanceOpponent();return
    }
    const alternative=(this.index.get(key(this.game.fen()))||[]).find(a=>a.move.uci===actualUci&&a.line.id!==this.line.id);
    if(this.mode==='drill'&&this.sessionKind==='extra'&&this.sessionScope==='all'&&alternative&&inGroup(alternative.line,this.sessionGroup,this.groupOverrides())){
      // Coverage also assisted the accepted continuation when extra training changes lines.
      if(this.visionHint)this.visionHint.expected=alternative.move.san;
      this.attempts++;this.correct++;this.decisions.push({fen:ctx.fen,expected:alternative.move.san,played:move.san,correct:true});
      this.lastDecision={...ctx,expected:alternative.move.san,expectedUci:actualUci};
      this.line=alternative.line;this.cursor=alternative.ply;
      this.applyReference(alternative.move);this.status='Correct — switched to '+this.line.title;this.statusKind='good';this.contextMode='current';
      this.render();this.advanceOpponent();return;
    }
    this.attempted={san:move.san,uci:actualUci};
    if(this.isPractice()){
      this.attempts++;this.missStreak++;this.decisions.push({fen:ctx.fen,expected:expected.san,played:move.san,correct:false,knownAlternative:!!alternative});
    }
    this.status=alternative?move.san+' belongs to another repertoire line. This drill targets a different continuation.':move.san+' is legal, but not the selected repertoire move. Try again or compare it.';
    if(this.isPractice()){
      this.sound?.play('miss');
      if(this.missStreak>=3){this.recordHint('three misses');this.hintUci=expected.uci;this.status='Three missed attempts — follow the arrow for '+expected.san+'.'}
    }
    this.statusKind='warn';this.contextMode='current';this.render();
  }
  reviewAt(n){
    if(!this.line||this.mode!=='review')return;
    const clamped=Math.max(0,Math.min(n,this.line.moves.length));
    if(clamped===this.cursor+1)this.lastDecision=this.currentCtx();
    const forward=clamped===this.cursor+1;this.game=boardAt(this.line,clamped);this.cursor=clamped;if(forward){this.sound?.unlock();const m=this.line.moves[clamped-1];this.sound?.move({captured:m?.san?.includes('x')},this.game);}this.history=this.line.moves.slice(0,clamped).map(m=>({san:m.san,uci:m.uci}));
    const previous=clamped?this.line.moves[clamped-1]:null;
    this.lastPlayed=previous?play(new Chess(previous.before),previous.uci):null;
    this.lastMove=this.lastPlayed;
    this.selected=null;this.legal=[];this.attempted=null;this.hintUci=null;this.missStreak=0;this.contextMode='current';this.statusKind='';this.status=clamped===this.line.moves.length?'End of variation.':'Review the next repertoire move.';this.render();
  }
  recordHint(reason){
    const expected=this.expected();
    if(!this.isPractice()||!this.turnReady()||!expected)return null;
    if(!this.decisionHint){
      this.decisionHint={fen:this.game.fen(),expected:expected.san,hint:true,reason};
      this.decisions.push(this.decisionHint);this.hints++;
    }
    return this.decisionHint;
  }
  hint(){
    if(!this.turnReady()||!this.isPractice()||!this.expected())return;
    const expect=this.expected();this.recordHint('manual');this.hintUci=expect.uci;this.selected=null;this.legal=[];
    this.status='Hint: '+expect.san+' — follow the arrow.';this.statusKind='warn';this.render();
  }
  async finish(){
    if(this.completed||this.savePending)return;
    this.completed=true;this.busy=false;this.savePending=true;if(this.mode==='trouble')this.lastSpotId=this.activeSpot.id;else this.lastLineId=this.line.id;
    const perfect=this.correct===this.attempts&&this.hints===0&&this.attempts>0;
    const summary={rep:this.rep.id,line:this.line.id,at:Date.now(),startedAt:this.sessionStartedAt,kind:this.sessionKind,attempts:1,correct:perfect?1:0,moveAttempts:this.attempts,correctMoves:this.correct,hints:this.hints,decisions:this.decisions.slice(),perfect,...(this.mode==='trouble'?{spotId:this.activeSpot.id}:{})};
    this.pendingSummary=summary;
    this.status=(this.mode==='trouble'?'Trouble spot':'Variation')+' completed · saving progress…';this.statusKind='good';this.render();
    await this.saveSummary();
  }
  async saveSummary(){
    if(!this.pendingSummary)return;
    this.savePending=true;
    try{
      const summary=this.pendingSummary;const event=await this.store.append(summary);
      this.pendingSummary=null;this.events=[...new Map([...this.events,event].map(e=>[e.id,e])).values()];
      const label=summary.kind==='scheduled'?'Scheduled review':summary.kind==='trouble'?'Trouble spot':'Extra training';
      this.status=label+' completed · '+(summary.perfect?(summary.kind==='trouble'?'Correct without hints':'Perfect variation'):(summary.moveAttempts-summary.correctMoves)+' missed moves · '+summary.hints+' hints')+(summary.kind!=='scheduled'?' · SRS unchanged':'');
      this.statusKind='good';
    }catch(e){this.status='Progress not saved: '+errorText(e);this.statusKind='warn';new Notice(this.status)}
    finally{this.savePending=false;if(this.active)this.render()}
  }
  async copyQuestion(){
    const ctx=this.context();if(!ctx){new Notice('Start a variation first.');return}
    const q=this.question==='custom'?this.custom.trim():QUESTIONS.find(x=>x[0]===this.question)?.[1];
    if(!q){new Notice('Enter your question first.');return}
    const prompt=buildPrompt(ctx,q);
    try{
      const clip=this.contentEl.ownerDocument.defaultView?.navigator?.clipboard;
      if(!clip)throw new Error('Clipboard API not available');
      await clip.writeText(prompt);new Notice('Question copied. Paste it into ChatGPT.');
    }catch{
      // A selectable modal works even when iOS WebView denies clipboard access.
      const modal=new Modal(this.app);el(modal.contentEl,'h2','','Copy this question');
      el(modal.contentEl,'p','cs-muted','Tap and hold or select all, then copy into ChatGPT.');
      const a=el(modal.contentEl,'textarea','cs-prompt-fallback');a.value=prompt;a.rows=14;modal.open();a.focus();a.select();
    }
  }
  async analyze(){
    const ctx=this.context();if(!ctx||this.analysing)return;
    const k=this.analysisKey(ctx);this.analysing=k;this.render();
    try{const result=await analyzePosition(ctx.fen,ctx.expectedUci,ctx.attemptedUci);this.analyses.set(k,result);}
    catch(e){new Notice('Stockfish unavailable: '+errorText(e));}
    finally{this.analysing=null;if(this.active)this.render()}
  }
  render(){
    if(!this.active)return;
    this.cancelDrag?.();const c=this.contentEl,scroll=c.scrollTop;
    const focused=c.ownerDocument.activeElement;
    const visionControl=c.contains(focused)?focused.dataset?.visionControl:null;
    const focusedSquare=this.visionInspect&&c.contains(focused)?focused.dataset?.square:null;
    for(const section of c.querySelectorAll('details[data-vision-section]')){
      if(section.open)this.visionSections.add(section.dataset.visionSection);
      else this.visionSections.delete(section.dataset.visionSection);
    }
    c.replaceChildren();
    const root=el(c,'div','cs-app');
    const head=el(root,'div','cs-header');
    const h=el(head,'div');el(h,'h2','cs-title','Chess Study');el(h,'div','cs-muted',this.line?this.rep.name+' · '+sideName(this.rep.color)+' · '+(this.mode==='trouble'?'Trouble spot':this.mode==='drill'?(this.sessionKind==='scheduled'?'Scheduled review':'Extra training'):'Review'):'Opening repertoire trainer');
    const headerActions=el(head,'div','cs-header-actions');
    const soundButton=button(headerActions,this.sound?.enabled?'🔊':'🔇',()=>{this.sound?.toggle();this.render()},'cs-secondary cs-sound');
    soundButton.setAttribute('aria-label',this.sound?.enabled?'Mute chess sounds':'Enable chess sounds');soundButton.title=this.sound?.enabled?'Mute chess sounds':'Enable chess sounds';
    if(this.line)button(headerActions,this.setupOpen?'Hide setup':'Setup',()=>{this.setupOpen=!this.setupOpen;this.render()},'cs-secondary');
    else button(headerActions,'＋ Import PGN',()=>this.importRep(),'cs-primary',this.savePending||!!this.pendingSummary);
    if(!this.rep){
      const empty=el(root,'section','cs-empty');
      el(empty,'div','cs-empty-icon','♞');el(empty,'h3','','Your repertoire starts here');
      el(empty,'p','cs-muted','Import a PGN file to practise the moves and variations you want to learn. Everything stays in this vault.');
      button(empty,'Import your first repertoire',()=>this.importRep(),'cs-primary');
      return;
    }
    if(!this.line||this.setupOpen){
    const control=el(root,'section','cs-controls');
    select(control,'Repertoire',this.reps.map(r=>[r.id,r.name+' · '+sideName(r.color)]),this.rep.id,v=>this.changeRep(v));
    const stats=this.groupLines().map(l=>progressFor(this.events,this.rep.id,l.id));
    const studied=stats.filter(p=>p.attempts).length,due=stats.filter(p=>p.due<=Date.now()).length,mastered=stats.filter(p=>p.streak>=4).length;
    const info=el(control,'div','cs-stats');
    for(const [v,l] of [[this.groupLines().length,'Lines'],[due,'Due'],[studied,'Studied'],[mastered,'Mastered']]){
      const box=el(info,'div','cs-stat');el(box,'strong','',String(v));el(box,'small','',l)
    }
    const modes=el(root,'div','cs-modebar');
    button(modes,'Drill',()=>this.setMode('drill'),this.mode==='drill'?'cs-primary':'cs-secondary',this.savePending||!!this.pendingSummary);
    button(modes,'Review',()=>this.setMode('review'),this.mode==='review'?'cs-primary':'cs-secondary',this.savePending||!!this.pendingSummary);
    button(modes,'Trouble spots',()=>this.setMode('trouble'),this.mode==='trouble'?'cs-primary':'cs-secondary',this.savePending||!!this.pendingSummary);
    const groups=el(root,'div','cs-filters cs-group-filter');
    const choices=groupOptions(this.rep.lines,this.groupOverrides());
    select(groups,'Drill group',[['','All groups'],...choices.map(g=>[g.path,'　'.repeat(g.depth)+g.path+' ('+g.count+')'])],this.groupScope,v=>{if(this.savePending||this.pendingSummary)return;this.groupScope=v;this.scope='all';this.spotSelection='';this.render()});
    button(groups,'Organize groups',()=>this.organizeGroups(),'cs-secondary',this.savePending||!!this.pendingSummary);
    button(groups,'Group notes',()=>this.openGroupNotes(),'cs-secondary');
    button(groups,'Compare variations',()=>this.openComparison(),'cs-secondary',this.rep.lines.length<2);
    const filters=el(root,'div','cs-filters');
    const variants=[['all',this.mode==='review'?'First variation':'All variations'],...this.groupLines().map(l=>[l.id,l.title+' · '+dueLabel(progressFor(this.events,this.rep.id,l.id))])];
    select(filters,'Variation',variants,this.scope,v=>{if(this.savePending||this.pendingSummary)return;this.scope=v;this.spotSelection='';this.render()});
    if(this.mode==='drill')select(filters,'Practice',[['due','Scheduled reviews'],['all','Extra training']],this.dueOnly?'due':'all',v=>{this.dueOnly=v==='due';this.render()});
    if(this.mode==='trouble'){
      const spots=this.spots(),available=spots.filter(p=>this.includeRecovered||!p.recovered);
      select(filters,'Trouble spot',[['','Automatic · weakest first'],...available.map(p=>[p.id,p.line.title+' · '+moveLabel(p.move.before)+' · '+p.misses+' missed / '+p.hints+' hints'+(p.recovered?' · Recovered':'')])],available.some(p=>p.id===this.spotSelection)?this.spotSelection:'',v=>{this.spotSelection=v});
      select(filters,'Spot filter',[['active','Unresolved only'],['all','Include recovered']],this.includeRecovered?'all':'active',v=>{this.includeRecovered=v==='all';this.spotSelection='';this.render()});
      el(root,'p','cs-muted cs-spot-summary',spots.filter(p=>!p.recovered).length+' unresolved · '+spots.filter(p=>p.recovered).length+' recovered. Practice starts at the missed position; no SRS changes.');
    }
    button(filters,this.mode==='trouble'?'Start trouble spot':this.line?(this.completed?'Next variation':'Start again'):(this.mode==='review'?'Start review':'Start drill'),()=>this.start(),'cs-primary',this.savePending||!!this.pendingSummary);
    if(this.line)button(filters,'＋ Import PGN',()=>this.importRep(),'cs-secondary',this.savePending||!!this.pendingSummary);
    }
    if(!this.line||!this.game){
      el(root,'div','cs-empty cs-compact',this.status||'Start a drill to practise your repertoire.');
      c.scrollTop=scroll;return
    }
    const layout=el(root,'div','cs-layout');
    const left=el(layout,'div','cs-left');
    const lineHead=el(left,'div','cs-boardhead');const label=el(lineHead,'div');
    el(label,'h3','cs-line-title',this.line.title);
    el(label,'small','cs-muted cs-line-group',lineGroup(this.line,this.groupOverrides()));
    el(label,'div','cs-muted',this.isPractice()?(this.completed?'Completed':sideName(this.game.turn())+' to move'):'Review');
    button(lineHead,'Flip',()=>{this.orientation=(this.orientation||this.rep.color)==='w'?'b':'w';this.render()},'cs-secondary');
    const percent=this.mode==='trouble'?(this.completed?100:0):Math.min(100,100*this.cursor/Math.max(1,this.line.moves.length));
    const meter=el(left,'div','cs-progress');const fill=el(meter,'div','cs-progress-fill');fill.style.width=percent+'%';
    // Record assistance when it is displayed, including after the opponent replies.
    if(this.visionEnabled&&this.visionAssistanceVisible())this.visionHint=this.recordHint('board vision')||this.visionHint;
    const vision=this.visionEnabled?this.boardVision():null;
    this.renderVisionControls(left);
    this.renderBoard(left,vision);
    if(this.visionOptions.has('impact')&&vision)this.renderMoveImpact(left,vision.impact);
    if(this.visionInspect)this.renderSquareInspector(left,vision);
    const boardFooter=el(left,'div','cs-boardfooter');
    el(boardFooter,'span','cs-muted',this.mode==='trouble'?(this.completed?'1 / 1 decision':'0 / 1 decision'):this.cursor+' / '+this.line.moves.length+' moves');
    if(this.isPractice()){
      if(this.completed){
        button(boardFooter,this.mode==='trouble'?'Replay spot':'Replay variation',()=>this.replay(),'cs-secondary',this.savePending||!!this.pendingSummary);
        button(boardFooter,this.mode==='trouble'?'Next trouble spot':this.dueOnly?'Next due variation':'Next variation',()=>this.nextVariation(),'cs-primary',this.savePending||!!this.pendingSummary);
      }
      else button(boardFooter,'Hint',()=>this.hint(),'cs-secondary',!this.turnReady()||!this.expected());
    }
    else{
      button(boardFooter,'⏮',()=>this.reviewAt(0),'cs-secondary',this.cursor===0).setAttribute('aria-label','First move');
      button(boardFooter,'←',()=>this.reviewAt(this.cursor-1),'cs-secondary',this.cursor===0).setAttribute('aria-label','Previous move');
      button(boardFooter,'→',()=>this.reviewAt(this.cursor+1),'cs-primary',this.cursor===this.line.moves.length).setAttribute('aria-label','Next move');
      button(boardFooter,'⏭',()=>this.reviewAt(this.line.moves.length),'cs-secondary',this.cursor===this.line.moves.length).setAttribute('aria-label','Last move');
    }
    const st=el(left,'div','cs-feedback '+this.statusKind,this.status||'');st.setAttribute('role','status');st.setAttribute('aria-live','polite');
    if(this.pendingSummary&&!this.savePending)button(left,'Retry saving progress',()=>this.saveSummary(),'cs-primary');
    const right=el(layout,'aside','cs-details');
    this.renderCoach(right);
    this.renderNotes(right);
    this.renderDetails(right);
    if(visionControl)c.querySelector(`[data-vision-control="${visionControl}"]`)?.focus({preventScroll:true});
    if(focusedSquare)c.querySelector(`[data-square="${focusedSquare}"]`)?.focus({preventScroll:true});
    c.scrollTop=scroll;
  }
  visionAssistanceVisible(){
    const impact=this.visionOptions.has('impact');
    return (impact?!!this.lastPlayed:this.visionLayer!=='off')||
      this.visionOptions.size>Number(impact)||(this.visionInspect&&!!this.inspectedSquare);
  }
  boardVision(){
    const fen=this.game.fen(),last=this.lastPlayed;
    if(this.visionPosition?.fen!==fen)this.visionPosition={fen,coverage:squareCoverage(this.game)};
    const position=this.visionPosition;
    if(this.visionInspect||this.visionOptions.size){
      position.pieces??=pieceRelationships(this.game,position.coverage);
    }
    const needsImpact=last&&(this.visionOptions.has('impact')||this.visionOptions.has('discovered'));
    if(needsImpact&&position.last!==last){
      const before=new Chess(last.before),coverage=squareCoverage(before);
      position.impact=moveImpact(before,last,{coverage,pieces:pieceRelationships(before,coverage)},position);
      position.last=last;
      position.tactics=null;
    }
    const impact=needsImpact?position.impact:null;
    let tactics=[];
    if(tacticalOptions.some(([id])=>this.visionOptions.has(id))){
      if(position.tacticsImpact!==impact)position.tactics=null;
      position.tactics??=tacticalRelationships(this.game,position.pieces,impact);
      position.tacticsImpact=impact;
      tactics=position.tactics.filter(({kind})=>this.visionOptions.has(kind));
    }
    return {...position,impact,tactics};
  }
  renderVisionOption(parent,id,label){
    const input=checkbox(parent,label,this.visionOptions.has(id),enabled=>{
      if(enabled)this.visionOptions.add(id);
      else this.visionOptions.delete(id);
      this.render();
    });
    input.dataset.visionControl=id;
  }
  renderVisionSection(parent,title,options){
    const details=el(parent,'details','cs-vision-section');
    details.dataset.visionSection=title;
    const summary=el(details,'summary','',title);
    summary.dataset.visionControl=title;
    details.open=this.visionSections.has(title);
    const controls=el(details,'div','cs-vision-controls');
    for(const [id,label] of options)this.renderVisionOption(controls,id,label);
  }
  renderVisionControls(parent){
    const panel=el(parent,'div','cs-vision');
    const controls=el(panel,'div','cs-vision-controls');
    const toggle=checkbox(controls,'Board Vision',this.visionEnabled,enabled=>{
      this.visionEnabled=enabled;
      if(!enabled){this.visionInspect=false;this.inspectedSquare=null;}
      this.render();
    });
    toggle.dataset.visionControl='toggle';
    if(this.isPractice())el(controls,'small','cs-muted','Visible assistance counts as a hint.');
    if(!this.visionEnabled)return;
    const options=el(panel,'div','cs-vision-controls');
    const layer=select(options,'Coverage layer',visionLayers,this.visionLayer,value=>{this.visionLayer=value;this.render()});
    layer.dataset.visionControl='layer';
    const inspect=checkbox(options,'Inspect squares',this.visionInspect,enabled=>{
      this.visionInspect=enabled;this.inspectedSquare=null;this.selected=null;this.legal=[];this.render();
    });
    inspect.dataset.visionControl='inspect';
    this.renderVisionOption(options,'impact','Last move impact');
    this.renderVisionSection(panel,'Piece relationships',relationshipOptions);
    this.renderVisionSection(panel,'Tactical patterns',tacticalOptions);
    const impact=this.visionOptions.has('impact');
    layer.disabled=impact;
    const legend=el(panel,'ul','cs-vision-legend cs-muted');
    legend.setAttribute('aria-label','Coverage legend');
    if(!impact){
      for(const [category,label] of visionLayers.slice(0,3)){
        if(this.visionLayer==='combined'||this.visionLayer===category)el(legend,'li','cs-vision-'+category,label);
      }
    }
    const active=[...relationshipOptions,...tacticalOptions].filter(([id])=>this.visionOptions.has(id));
    for(const [id,label,mark] of [...active,...(impact?impactLegend:[])]){
      const key=el(legend,'li','cs-vision-key');
      el(key,'span','cs-vision-mark cs-mark-'+id,mark).setAttribute('aria-hidden','true');
      el(key,'span','',label);
    }
    if(impact)el(panel,'small','cs-muted','+ gained, − lost. The impact layer replaces square coverage.');
    else el(panel,'small','cs-muted','Geometric coverage includes pinned pieces and adjacent king squares.');
    if(this.visionOptions.has('attack'))el(panel,'small','cs-muted','Dashed attacks show geometric reach only. Solid arrows show captures if that side could move now.');
    if(this.visionOptions.has('unfavorable')||tacticalOptions.some(([id])=>this.visionOptions.has(id))){
      el(panel,'small','cs-muted','Patterns and exchange estimates are starting points for analysis.');
    }
  }
  renderMoveImpact(parent,impact){
    const panel=el(parent,'div','cs-vision-inspector cs-move-impact');
    panel.setAttribute('role','status');
    if(!impact){el(panel,'span','cs-muted','Play or review a move to see its impact.');return;}
    const move=this.lastPlayed;
    el(panel,'strong','',sideName(move.color)+' '+move.san+' · Move impact');
    const list=squares=>squares.length?squares.slice(0,6).join(', ')+(squares.length>6?' +'+(squares.length-6)+' more':''):'none';
    for(const color of ['w','b']){
      const {gained,lost}=impact.control[color];
      el(panel,'div','cs-muted',sideName(color)+' gained '+list(gained)+' · lost '+list(lost));
    }
    const changed=edges=>edges.map(({from,to})=>from+'→'+to);
    el(panel,'div','cs-muted','Contested + '+list(impact.contested.gained)+' · − '+list(impact.contested.lost));
    el(panel,'div','cs-muted','New attacks '+list(changed(impact.attacks))+' · new defenses '+list(changed(impact.defenses))+' · newly exposed '+list(impact.exposed));
  }
  renderSquareInspector(parent,vision){
    const panel=el(parent,'div','cs-vision-inspector');
    panel.setAttribute('role','status');
    const square=this.inspectedSquare;
    if(!square){el(panel,'span','cs-muted','Select a square to see which pieces cover it.');return;}
    const influence=vision.coverage.get(square),occupant=this.game.get(square);
    el(panel,'strong','',square+' · '+(influence.contested?'Contested':'Uncontested'));
    for(const color of ['w','b']){
      const sources=influence[color];
      const role=occupant?.color===color?'defender':'attacker';
      const summary=sideName(color)+' · '+sources.length+' '+role+(sources.length===1?'':'s');
      el(panel,'div','cs-muted',sources.length?summary+' — '+sources.map(p=>names[p.type]+' '+p.square).join(', '):summary);
    }
    const relationships=vision.pieces?.get(square);
    if(!relationships)return;
    const label=sq=>names[vision.pieces.get(sq).piece.type]+' '+sq;
    const attackLabel=(edge,sq)=>{
      const active=vision.pieces.get(edge.from).piece.color===this.game.turn();
      const status=edge.enPassant?'en passant':!edge.legal?'geometric':active?'legal capture':'capture if on move';
      return label(sq)+' ('+status+')';
    };
    const list=(title,items)=>{if(items.length)el(panel,'div','cs-muted',title+' · '+items.join(', '));};
    list('Attacks',relationships.attacks.map(edge=>attackLabel(edge,edge.to)));
    list('Attacked by',relationships.attackers.map(edge=>attackLabel(edge,edge.from)));
    list('Defends',relationships.defenses.map(edge=>label(edge.to)));
    if(relationships.undefended)el(panel,'div','cs-muted','Undefended by friendly pieces');
    if(relationships.gain>0)el(panel,'div','cs-muted','Estimated exchange gain for the attacker · '+relationships.gain+' pawn units');
    for(const {kind,source,targets} of vision.tactics){
      if(source===square||targets.includes(square))list(tacticLabel.get(kind),[label(source)+' → '+targets.map(label).join(', ')]);
    }
  }
  renderVisionMarks(squareButton,square,vision){
    const piece=vision.pieces?.get(square),impact=this.visionOptions.has('impact')?vision.impact:null;
    const marks=[];
    for(const [id,label,glyph] of relationshipOptions){
      if(this.visionOptions.has(id)&&piece?.[id]===true)marks.push([id,label,glyph]);
    }
    for(const [id,label,glyph] of tacticalOptions){
      if(vision.tactics.some(tactic=>tactic.kind===id&&tactic.mark===square))marks.push([id,label,glyph]);
    }
    if(impact){
      for(const [id,label,glyph] of impactLegend.slice(0,3)){
        const delta=id==='contestChange'?impact.contested:impact.control[id[0]];
        if(delta.gained.includes(square))marks.push([id,label+' gained',glyph+'+']);
        if(delta.lost.includes(square))marks.push([id,label+' lost',glyph+'−']);
      }
      for(const [id,label,glyph] of impactLegend.slice(3)){
        const changed=id==='newAttack'?impact.attacks.some(edge=>edge.to===square)
          :id==='newDefense'?impact.defenses.some(edge=>edge.to===square):impact.exposed.includes(square);
        if(changed)marks.push([id,label,glyph]);
      }
    }
    if(!marks.length)return;
    const badges=el(squareButton,'span','cs-vision-badges');
    badges.setAttribute('aria-hidden','true');
    for(const [id,label,glyph] of marks)el(badges,'span','cs-vision-mark cs-mark-'+id,glyph).title=label;
    squareButton.setAttribute('aria-label',squareButton.getAttribute('aria-label')+' · '+marks.map(([,label])=>label).join(', '));
  }
  renderVisionArrows(board,axes,vision){
    if(!vision.pieces)return;
    const inspected=this.visionInspect?this.inspectedSquare:null;
    for(const [kind,property] of [['attack','attacks'],['defense','defenses']]){
      if(!this.visionOptions.has(kind))continue;
      let edges=[...vision.pieces.values()].flatMap(piece=>piece[property]);
      if(inspected)edges=edges.filter(({from,to})=>from===inspected||to===inspected);
      if(kind==='defense')edges.sort((a,b)=>vision.pieces.get(b.to).attackers.length-vision.pieces.get(a.to).attackers.length);
      else edges.sort((a,b)=>Number(!!b.legal)-Number(!!a.legal)||(b.gain||0)-(a.gain||0));
      if(!edges.length)continue;
      const svg=boardSvg(board,'cs-vision-arrows');
      for(const edge of edges.slice(0,8))boardArrow(svg,axes,edge.from,edge.to,kind,kind==='attack'&&!edge.legal);
    }
  }
  renderBoard(parent,vision){
    const board=el(parent,'div','cs-board');
    board.setAttribute('role','group');board.setAttribute('aria-label','Chessboard');
    const axes=boardAxes(this.orientation||this.rep.color),{files,ranks}=axes;
    // Pointer-driven piece-only dragging avoids the browser's full-square
    // HTML drag preview. Mobile retains tap-to-move.
    let drag=null,suppressClick=false;
    const doc=board.ownerDocument,win=doc.defaultView;
    const cleanup=()=>{
      if(!drag)return;
      const d=drag;drag=null;this.dragActive=false;
      d.glyph.style.opacity='';d.ghost?.remove();
      try{if(d.button.hasPointerCapture(d.id))d.button.releasePointerCapture(d.id)}catch{}
    };
    this.cancelDrag=cleanup;
    const beginDrag=(e,b,glyph,sq)=>{
      if(!e.isPrimary||e.button!==0||e.pointerType==='touch'||!this.turnReady())return;
      this.sound?.unlock();suppressClick=false;this.dragActive=true;drag={id:e.pointerId,button:b,glyph,sq,x:e.clientX,y:e.clientY,ghost:null};
      try{b.setPointerCapture(e.pointerId)}catch{}
    };
    board.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5){
        const ghost=drag.glyph.cloneNode(true);ghost.classList.add('cs-drag-ghost');
        ghost.style.fontSize=win.getComputedStyle(drag.glyph).fontSize;
        doc.body.appendChild(ghost);drag.glyph.style.opacity='0';drag.ghost=ghost;
      }
      if(drag.ghost){e.preventDefault();drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';}
    },{passive:false});
    board.addEventListener('pointerup',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const d=drag,moved=!!d.ghost;cleanup();
      if(!moved)return;
      suppressClick=true;setTimeout(()=>{suppressClick=false},0);
      const target=doc.elementFromPoint(e.clientX,e.clientY)?.closest('[data-square]');
      if(target&&board.contains(target)&&target.dataset.square!==d.sq)this.tryFromTo(d.sq,target.dataset.square);
    });
    board.addEventListener('pointercancel',cleanup);
    board.addEventListener('lostpointercapture',cleanup);
    ranks.forEach((rank,ri)=>files.forEach((file,fi)=>{
      const sq=file+rank,p=this.game.get(sq),b=el(board,'button','cs-square '+((boardFiles.indexOf(file)+rank)%2===0?'cs-light':'cs-dark'));
      b.type='button';b.dataset.square=sq;b.setAttribute('aria-label',sq+(p?' '+sideName(p.color)+' '+names[p.type]:' empty'));
      if(vision&&!this.visionOptions.has('impact')&&this.visionLayer!=='off'){
        const category=coverageCategory(vision.coverage.get(sq),this.rep.color,this.visionLayer);
        if(category)b.classList.add('cs-vision-'+category);
      }
      if(this.visionInspect){
        b.setAttribute('aria-pressed',String(this.inspectedSquare===sq));
        b.addEventListener('click',()=>{this.inspectedSquare=sq;this.render()});
      }else{
        b.addEventListener('click',()=>{if(suppressClick||!board.isConnected)return;this.chooseSquare(sq)});
      }
      if(this.selected===sq)b.classList.add('cs-selected');
      if(this.lastMove&&(this.lastMove.from===sq||this.lastMove.to===sq))b.classList.add('cs-last');
      if(p?.type==='k'&&p.color===this.game.turn()&&this.game.isCheck())b.classList.add('cs-check');
      if(fi===0)el(b,'span','cs-rank',String(rank));if(ri===7)el(b,'span','cs-file-label',file);
      if(p){
        const glyph=el(b,'span','cs-piece '+(p.color==='w'?'cs-white':'cs-black'),pieces[p.type]);glyph.setAttribute('aria-hidden','true');
        if(!this.visionInspect&&this.turnReady()&&p.color===this.game.turn()&&!Platform.isMobile){
          b.classList.add('cs-draggable');
          b.addEventListener('pointerdown',e=>beginDrag(e,b,glyph,sq),{passive:false});
        }
      }
      if(this.legal.some(m=>m.to===sq))el(b,'span',p?'cs-capture':'cs-dot');
      if(vision)this.renderVisionMarks(b,sq,vision);
    }));
    if(vision)this.renderVisionArrows(board,axes,vision);
    if(this.hintUci){
      boardArrow(boardSvg(board,'cs-hint-arrow'),axes,this.hintUci.slice(0,2),this.hintUci.slice(2,4),'hint');
    }
  }
  renderCoach(parent){
    const coach=el(parent,'section','cs-coach');
    const h=el(coach,'div','cs-coach-title');el(h,'h3','','Ask ChatGPT');
    if(this.lastDecision&&!this.completed)button(h,this.contextMode==='previous'?'Use current position':'Use previous decision',()=>{this.contextMode=this.contextMode==='previous'?'current':'previous';this.render()},'cs-secondary cs-context');
    if(this.contextMode==='previous'||this.completed)el(coach,'small','cs-muted','Question context: previous decision');
    select(coach,'Question',QUESTIONS,this.question,v=>{this.question=v;this.render()});
    if(this.question==='custom'){
      const a=el(coach,'textarea','cs-custom');a.setAttribute('aria-label','Custom question');a.placeholder='What would you like to understand?';a.value=this.custom;a.rows=2;a.addEventListener('input',()=>{this.custom=a.value});
    }
    const ctx=this.context();
    if(ctx?.attempted)el(coach,'div','cs-muted','Comparing your '+ctx.attempted+' with the repertoire move.');
    if(ctx?.analysis)el(coach,'pre','cs-analysis',ctx.analysis);
    const actions=el(coach,'div','cs-coach-actions');
    button(actions,'Copy question for ChatGPT',()=>this.copyQuestion(),'cs-primary cs-copy',!ctx);
    button(actions,this.analysing?'Analyzing…':'Analyze with Stockfish',()=>this.analyze(),'cs-secondary cs-engine',!ctx||!!this.analysing);
    button(actions,'Compare variations',()=>this.openComparison(),'cs-secondary',this.rep.lines.length<2);
    el(coach,'small','cs-muted','Copies the FEN, actual moves, repertoire line, alternatives and available engine analysis. No API or account connection.');
  }
  notesForContext(){
    const ctx=this.context();if(!ctx)return null;
    const variation={rep:this.rep.id,scope:'variation',target:ctx.line.id,title:ctx.line.title+' — variation notes'};
    const position={rep:this.rep.id,scope:'position',target:key(ctx.fen),title:this.rep.name+' — position notes'};
    const find=ref=>this.notes.find(n=>noteKey(n)===noteKey(ref));
    const currentLines=this.index.get(key(ctx.fen))||[];
    const relatedIds=[...new Set(currentLines.map(a=>a.line.id))].filter(id=>id!==ctx.line.id);
    const score=id=>{
      const other=this.rep.lines.find(l=>l.id===id);if(!other)return 0;
      let n=0;while(n<ctx.line.moves.length&&n<other.moves.length&&ctx.line.moves[n].uci===other.moves[n].uci)n++;
      return n;
    };
    const related=relatedIds.map(id=>({line:this.rep.lines.find(l=>l.id===id),note:find({rep:this.rep.id,scope:'variation',target:id}),score:score(id)}))
      .filter(x=>x.note?.text.trim()&&x.line).sort((a,b)=>b.score-a.score||a.line.title.localeCompare(b.line.title));
    const groupRefs=groupAncestors(lineGroup(ctx.line,this.groupOverrides())).map(target=>({rep:this.rep.id,scope:'group',target,title:this.rep.name+' — '+target+' — group notes'}));
    const groupNotes=groupRefs.map(ref=>({ref,note:find(ref)}));
    return {ctx,variation,position,variationNote:find(variation),positionNote:find(position),related,groupNotes};
  }
  toggleNotes(){
    const data=this.notesForContext();
    if(!data)return;
    this.notesOpen=!this.notesOpen;
    if(this.notesOpen&&(data.variationNote?.text.trim()||data.positionNote?.text.trim()||data.related.length||data.groupNotes.some(g=>g.note?.text.trim())))this.recordHint('study notes');
    this.render();
  }
  renderNotes(parent){
    const data=this.notesForContext();if(!data)return;
    const section=el(parent,'section','cs-panel cs-notes');
    const head=el(section,'div','cs-notes-head');el(head,'h3','','Study notes');
    const count=Number(!!data.variationNote?.text.trim())+Number(!!data.positionNote?.text.trim())+data.related.length+data.groupNotes.filter(g=>g.note?.text.trim()).length;
    button(head,this.notesOpen?'Hide notes':('Show notes'+(count?' ('+count+')':'')),()=>this.toggleNotes(),'cs-secondary');
    if(!this.notesOpen){
      el(section,'small','cs-muted',count?(this.isPractice()&&!this.completed?'Reveal saved explanations as a hint.':'Saved explanations for this line or position.'):'Save explanations from ChatGPT as variation, group or shared position notes.');
      return;
    }
    el(section,'small','cs-muted','Paste explanations, plans or move-order ideas. Position notes are shared across identical positions; group notes are inherited by subgroups.');
    const editor=(label,ref,saved,placeholder)=>{
      const wrap=el(section,'div','cs-note-editor');
      el(wrap,'label','cs-label',label);
      const area=el(wrap,'textarea','cs-note-input');area.setAttribute('aria-label',label);area.rows=4;area.placeholder=placeholder;
      const k=noteKey(ref);area.value=this.noteDrafts.has(k)?this.noteDrafts.get(k):(saved?.text||'');
      area.addEventListener('input',()=>this.noteDrafts.set(k,area.value));
      const save=button(wrap,'Save '+ref.scope+' note',async()=>{
        const value=area.value;save.disabled=true;
        try{
          await this.saveStudyNote(ref,value);new Notice('Study note saved to your vault.');
        }catch(e){new Notice('Could not save note: '+errorText(e));save.disabled=false;}
      },'cs-primary');
    };
    editor('Variation notes',data.variation,data.variationNote,'Why this line? Main ideas, move order, common dangers…');
    editor('Position notes',data.position,data.positionNote,'What should I notice at this exact position?');
    if(data.groupNotes.length){
      el(section,'h4','cs-related-title','Group notes');
      const selected=data.groupNotes.find(g=>g.ref.target===this.groupNoteSelection)||data.groupNotes.at(-1);
      select(section,'Group note scope',data.groupNotes.map(g=>[g.ref.target,g.ref.target]),selected.ref.target,v=>{this.groupNoteSelection=v;this.render()});
      editor('Group notes: '+selected.ref.target,selected.ref,selected.note,'Shared plans, pawn structures, typical moves…');
      for(const g of data.groupNotes.filter(g=>g.ref.target!==selected.ref.target&&g.note?.text.trim())){
        const details=el(section,'details','cs-related-note');el(details,'summary','',g.ref.target);el(details,'p','cs-note-text',g.note.text);
      }
    }
    if(data.related.length){
      el(section,'h4','cs-related-title','Notes from related variations');
      for(const item of data.related){
        const details=el(section,'details','cs-related-note');el(details,'summary','',item.line.title);
        el(details,'p','cs-note-text',item.note.text);
      }
      el(section,'small','cs-muted','These variations reach this same board position; their notes may explain different continuations.');
    }
  }
  renderDetails(panel){
    if(this.isPractice()){
      const score=el(panel,'section','cs-panel');
      el(score,'h3','','This drill');
      const a=el(score,'div','cs-sessionstats');
      for(const [v,t] of [[this.completed?1:0,'Completed'],[this.attempts-this.correct,'Missed moves'],[this.hints,'Hints']]){
        const b=el(a,'div','cs-stat');el(b,'strong','',String(v));el(b,'small','',t)
      }
      if(this.completed){const p=progressFor(this.events,this.rep.id,this.line.id);el(score,'p','cs-muted',this.sessionKind==='trouble'?'Focused practice — no variation attempt or SRS change.':this.sessionKind==='extra'?'Extra practice — no SRS change.':dueLabel(p)+' · scheduled review');}
    }
    const moves=el(panel,'section','cs-panel');
    el(moves,'h3','',this.mode==='review'?'Variation moves':'Moves played');
    const list=el(moves,'div','cs-moves');
    const show=this.mode==='review'?this.line.moves:this.history;
    if(!show.length)el(list,'span','cs-muted','No moves played yet.');
    let startNum=Number(this.line.fen.split(' ')[5])||1,side=this.line.fen.split(' ')[1];
    show.forEach((m,i)=>{
      if(side==='w'||i===0)el(list,'span','cs-movenum',startNum+(side==='b'?'…':'.'));
      if(this.mode==='review')button(list,m.san,()=>this.reviewAt(i+1),'cs-move '+(i===this.cursor-1?'cs-active-move':''));
      else el(list,'span','cs-move '+(i===show.length-1?'cs-active-move':''),m.san);
      if(side==='b')startNum++;side=side==='w'?'b':'w';
    });
    if(this.mode==='review'){
      const next=this.expected();
      if(next){el(moves,'p','cs-next','Next: '+next.san);if(next.comment)el(moves,'p','cs-comment',next.comment);}
      const prev=this.cursor?this.line.moves[this.cursor-1]:null;if(prev?.comment)el(moves,'p','cs-comment',prev.comment);
      const alternatives=[...new Set((this.index.get(key(this.game.fen()))||[]).map(a=>a.move.san))];
      if(alternatives.length>1)el(moves,'p','cs-muted','Repertoire continuations: '+alternatives.join(', '));
    }
    const p=progressFor(this.events,this.rep.id,this.line.id);
    const track=el(panel,'section','cs-panel');
    el(track,'h3','','Variation progress');
    el(track,'div','cs-progress-status',dueLabel(p));
    el(track,'p','cs-muted',p.attempts+' variation attempt'+(p.attempts===1?'':'s')+' · '+p.correct+' perfect');
    el(track,'p','cs-muted',p.reviews+' scheduled · '+p.extra+' extra'+(p.accuracy==null?'':' · '+p.accuracy+'% perfect'));
    if(p.moveAccuracy!=null)el(track,'small','cs-muted','Move accuracy: '+p.moveAccuracy+'%');
    if(p.due>Date.now())el(track,'p','cs-muted','Next review: '+new Date(p.due).toLocaleString());
    const spots=troubleSpots(this.events,this.rep.id,[this.line],this.rep.color);
    if(spots.length){
      const weak=el(panel,'section','cs-panel');el(weak,'h3','','Trouble spot history');
      for(const spot of spots.slice(0,8)){
        const row=el(weak,'div','cs-trouble');const label=el(row,'div');
        el(label,'span','',moveLabel(spot.move.before)+(this.completed||this.mode==='review'?' '+spot.move.san:''));
        el(label,'small','cs-muted cs-spot-count',spot.misses+' missed · '+spot.hints+' hints · '+(spot.recovered?'Recovered':spot.cleanStreak+'/2 clean'));
        if(this.completed||this.mode==='review')button(row,'Practice spot',()=>this.startTrouble(spot),'cs-secondary',this.savePending||!!this.pendingSummary);
      }
    }
    el(track,'small','cs-muted','A legal move outside the repertoire is not automatically a chess mistake. Use the question button to compare.');
  }
}
export default class ChessStudyPlugin extends Plugin{
  async onload(){
    this.store=new Store(this.app.vault);
    this.registerView(VIEW,leaf=>new StudyView(leaf,this));
    this.addRibbonIcon('book-open','Open Chess Study',()=>this.activate());
    this.addCommand({id:'open-chess-study',name:'Open Chess Study',callback:()=>this.activate()});
  }
  async activate(){
    let leaf=this.app.workspace.getLeavesOfType(VIEW)[0];
    if(!leaf){leaf=this.app.workspace.getLeaf(false);await leaf.setViewState({type:VIEW,active:true});}
    this.app.workspace.revealLeaf(leaf);
  }
}
