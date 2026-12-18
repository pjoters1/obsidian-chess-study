// Offline, synthesized chess sounds. No third-party recording or remote asset.
// Audio is unlocked by a deliberate user gesture; failure is nonfatal.
export class ChessSound {
  constructor(win){
    this.win=win;this.ctx=null;this.enabled=true;
    try{this.enabled=win.localStorage.getItem('chess-study-sounds-v1')!=='off'}catch{}
  }
  toggle(){
    this.enabled=!this.enabled;
    try{this.win.localStorage.setItem('chess-study-sounds-v1',this.enabled?'on':'off')}catch{}
    if(this.enabled)this.unlock();
    return this.enabled;
  }
  unlock(){
    if(!this.enabled)return;
    try{
      const C=this.win.AudioContext||this.win.webkitAudioContext;
      if(!C)return;
      if(!this.ctx||this.ctx.state==='closed')this.ctx=new C();
      if(this.ctx.state==='suspended')void this.ctx.resume().catch(()=>{});
    }catch{}
  }
  tone(freq,start,duration,volume,type='sine'){
    const c=this.ctx,o=c.createOscillator(),g=c.createGain();
    o.type=type;o.frequency.setValueAtTime(freq,start);
    g.gain.setValueAtTime(.001,start);
    g.gain.exponentialRampToValueAtTime(volume,start+.007);
    g.gain.exponentialRampToValueAtTime(.001,start+duration);
    o.connect(g);g.connect(c.destination);o.start(start);o.stop(start+duration+.012);
  }
  clack(start,volume,frequency=330){
    const c=this.ctx,duration=.07,buffer=c.createBuffer(1,Math.ceil(c.sampleRate*duration),c.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++){
      const t=i/c.sampleRate;
      data[i]=(Math.random()*2-1)*Math.exp(-t*75)*.75+Math.sin(2*Math.PI*frequency*t)*Math.exp(-t*95)*.25;
    }
    const src=c.createBufferSource(),filter=c.createBiquadFilter(),g=c.createGain();
    src.buffer=buffer;filter.type='lowpass';filter.frequency.value=3200;g.gain.value=volume;
    src.connect(filter);filter.connect(g);g.connect(c.destination);src.start(start);
  }
  play(kind){
    const c=this.ctx;
    if(!this.enabled||!c||c.state!=='running')return;
    try{
      const t=c.currentTime+.006;
      if(kind==='move')this.clack(t,.32,420);
      else if(kind==='capture'){this.clack(t,.50,230);this.clack(t+.035,.22,180)}
      else if(kind==='check'){this.clack(t,.30,360);this.tone(720,t+.045,.12,.085,'triangle');this.tone(970,t+.115,.15,.060,'triangle')}
      else if(kind==='mate'){this.clack(t,.42,220);this.tone(580,t+.05,.15,.08,'triangle');this.tone(740,t+.15,.15,.065,'triangle');this.tone(980,t+.24,.24,.065,'triangle')}
      else if(kind==='miss')this.tone(185,t,.11,.045,'triangle');
    }catch{}
  }
  move(move,game){
    this.play(game.isCheckmate()?'mate':game.isCheck()?'check':move?.captured?'capture':'move');
  }
  close(){try{void this.ctx?.close().catch(()=>{})}catch{}this.ctx=null}
}
