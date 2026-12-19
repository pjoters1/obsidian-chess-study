export const SRS_VERSION=1;
export const DAY=86_400_000;
const HOUR=DAY/24;
export const STAGES=[
  ['Apprentice I',4*HOUR,'Apprentice'],['Apprentice II',8*HOUR,'Apprentice'],
  ['Apprentice III',DAY,'Apprentice'],['Apprentice IV',2*DAY,'Apprentice'],
  ['Guru I',7*DAY,'Guru'],['Guru II',14*DAY,'Guru'],
  ['Master',30*DAY,'Master'],['Enlightened',90*DAY,'Enlightened'],['Burned',null,'Burned']
];
export const BURNED=STAGES.length-1;
const LEGACY_INTERVALS=[1,3,7,14,30,60];
const LEGACY_STAGES=[0,2,3,4,5,6,6];
const ACTIONS=new Set(['enroll','pause','resume','reactivate']);
const compareEvents=(a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0);
const perfect=event=>event.perfect===true&&!event.hints&&
  (event.moveAttempts==null||event.moveAttempts===event.correctMoves);

// Project pre-stage events through their original scheduler. The first
// versioned scheduling action marks the cutover for this variation.
function initialSchedule(events){
  let streak=0,due=null,token=null,reviews=0,lastReview=0;
  for(const event of events){
    if(event.srsVersion!=null||![undefined,'scheduled'].includes(event.kind))continue;
    const began=event.startedAt??event.at;
    if(began>event.at||(due!==null&&began<due))continue;
    streak=event.perfect?Math.min(streak+1,LEGACY_INTERVALS.length):0;
    due=event.at+(streak?LEGACY_INTERVALS[streak-1]*DAY:600_000);
    token='legacy:'+event.id;
    lastReview=event.at;
    reviews++;
  }
  return {enrolled:reviews>0,stage:reviews?LEGACY_STAGES[streak]:null,due,token,reviews,lastReview,paused:false};
}

export function isDue(progress,now=Date.now()){
  return progress.enrolled&&!progress.paused&&progress.due!==null&&progress.due<=now;
}

export function isLesson(progress){
  return progress.enrolled&&!progress.paused&&progress.stage===null;
}

export function learningOverview(progress,now=Date.now()){
  const overview={lessons:0,due:0,day:0,week:0,unenrolled:0,paused:0,enrolled:0,mastery:{}};
  for(const item of progress){
    if(isLesson(item))overview.lessons++;
    if(isDue(item,now))overview.due++;
    if(item.enrolled)overview.enrolled++;else overview.unenrolled++;
    if(item.paused)overview.paused++;
    if(item.stage!==null){
      const category=STAGES[item.stage][2];
      overview.mastery[category]=(overview.mastery[category]||0)+1;
    }
    if(!item.paused&&item.due!==null&&item.due>now){
      if(item.due<=now+DAY)overview.day++;
      if(item.due<=now+7*DAY)overview.week++;
    }
  }
  return overview;
}

export function progressFor(events,repId,lineId){
  const history=[...new Map(events.filter(e=>e.rep===repId&&e.line===lineId).map(e=>[e.id,e])).values()].sort(compareEvents);
  const cutover=history.find(e=>e.srsVersion===SRS_VERSION&&(ACTIONS.has(e.kind)||e.kind==='lesson'||e.kind==='scheduled'));
  const state=initialSchedule(history.filter(e=>!cutover||compareEvents(e,cutover)<0));
  let attempts=0,correct=0,hints=0,last=0,moveAttempts=0,correctMoves=0,lessons=0;
  const schedule=(event,stage)=>{
    state.stage=stage;
    state.token=event.id;
    const interval=STAGES[stage][1];
    state.due=interval===null?null:event.at+interval;
  };
  for(const event of history){
    if(!ACTIONS.has(event.kind)&&!['trouble','confusable','mixed','review'].includes(event.kind)){
      attempts++;
      if(event.perfect)correct++;
      moveAttempts+=Number(event.moveAttempts??event.attempts)||0;
      correctMoves+=Number(event.correctMoves??event.correct)||0;
      hints+=Number(event.hints)||0;
      last=event.at;
      if(event.kind==='lesson')lessons++;
    }
    if(event.srsVersion!==SRS_VERSION)continue;
    if(event.kind==='enroll'&&!state.enrolled){
      state.enrolled=true;
      state.token=event.id;
    }else if(event.kind==='pause'&&state.enrolled&&!state.paused&&state.stage!==BURNED){
      state.paused=true;
      state.token=event.id;
    }else if(event.kind==='resume'&&state.paused){
      state.paused=false;
      state.token=event.id;
    }else if(event.kind==='reactivate'&&state.stage===BURNED){
      schedule(event,0);
    }else if(event.kind==='lesson'&&isLesson(state)&&event.reviewToken===state.token&&perfect(event)){
      schedule(event,0);
    }else if(event.kind==='scheduled'&&event.reviewToken===state.token&&Number.isFinite(event.startedAt)&&
        event.startedAt<=event.at&&isDue(state,event.startedAt)){
      const next=perfect(event)?state.stage+1:Math.max(0,state.stage-(state.stage>=4?2:1));
      schedule(event,next);
      state.reviews++;
      state.lastReview=event.at;
    }
  }
  return {...state,attempts,correct,hints,last,moveAttempts,correctMoves,lessons,extra:attempts-state.reviews-lessons,
    accuracy:attempts?Math.round(100*correct/attempts):null,
    moveAccuracy:moveAttempts?Math.round(100*correctMoves/moveAttempts):null};
}

export function chooseLine(lines,events,rep,lastId,now=Date.now(),dueOnly=true,random=Math.random){
  let candidates=lines.map(line=>({line,state:progressFor(events,rep,line.id)}));
  if(dueOnly)candidates=candidates.filter(({state})=>isDue(state,now));
  if(!candidates.length)return null;
  if(candidates.length>1)candidates=candidates.filter(({line})=>line.id!==lastId);
  if(dueOnly){
    candidates.sort((a,b)=>a.state.due-b.state.due);
    candidates=candidates.filter(({state})=>state.due===candidates[0].state.due);
  }
  return candidates[Math.floor(random()*candidates.length)].line;
}
