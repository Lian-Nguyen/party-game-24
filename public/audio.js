(()=>{
 const KEY="party-game-audio-v1";
 let prefs={enabled:false,music:0.22,effects:0.72};
 try{prefs={...prefs,...JSON.parse(localStorage.getItem(KEY)||"{}")} }catch{}
 let ctx=null,musicBus=null,effectBus=null,musicTimer=null,step=0,duckTimer=null,fallbackMusic=null;
 let remoteMusic={trackId:"starlight",url:"https://iljhrfxugyujkynddqug.supabase.co/storage/v1/object/public/party-game-audio/studiokolomna-starlight-uplifting-edm-dance-273876.mp3",playing:false,revision:0};
 const melody=[659.25,783.99,987.77,783.99,587.33,698.46,880,698.46,523.25,659.25,783.99,659.25,587.33,698.46,880,1046.5];
 function save(){try{localStorage.setItem(KEY,JSON.stringify(prefs))}catch{};paint();}
 function setup(){if(ctx)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();musicBus=ctx.createGain();effectBus=ctx.createGain();musicBus.gain.value=prefs.music;effectBus.gain.value=prefs.effects;musicBus.connect(ctx.destination);effectBus.connect(ctx.destination);}
 function tone(freq,start,duration,volume=.12,wave="sine",bus=effectBus){if(!ctx||!bus)return;const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=wave;osc.frequency.setValueAtTime(freq,start);gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),start+.025);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);osc.connect(gain);gain.connect(bus);osc.start(start);osc.stop(start+duration+.04);}
 function musicTick(){if(!ctx||!prefs.enabled)return;const now=ctx.currentTime,notes=[melody[step%melody.length],melody[(step+4)%melody.length]];tone(notes[0],now,.32,.10,"triangle",musicBus);if(step%2===0)tone(notes[1]/2,now,.38,.06,"sine",musicBus);if(step%4===0){const bass=[130.81,146.83,164.81,196][Math.floor(step/4)%4];tone(bass,now,.72,.07,"triangle",musicBus);}step++;}
 function startMusic(){setup();if(!ctx)return;ctx.resume?.();if(musicTimer)clearInterval(musicTimer);musicTick();musicTimer=setInterval(musicTick,360);}
 function stopMusic(){if(musicTimer)clearInterval(musicTimer);musicTimer=null;}
 function applyMusicVolume(){const value=Math.max(0,Math.min(1,Number(prefs.music)||0));if(musicBus&&ctx)musicBus.gain.setTargetAtTime(value,ctx.currentTime,.05);if(fallbackMusic)fallbackMusic.volume=prefs.enabled?value:0;}
 function applyEffectsVolume(){const value=Math.max(0,Math.min(1,Number(prefs.effects)||0));if(effectBus&&ctx)effectBus.gain.setTargetAtTime(value,ctx.currentTime,.05);}
 const patterns={
  start:[[523,0],[659,.12],[784,.24],[1047,.42]],question:[[659,0],[784,.12],[988,.24]],answer:[[784,0],[988,.13],[1175,.28]],correct:[[784,0],[988,.12],[1175,.24],[1568,.42]],wrong:[[330,0],[277,.18],[220,.38]],lucky:[[784,0],[988,.12],[1175,.24],[1568,.38],[1760,.55]],timeout:[[440,0],[330,.22],[220,.48]],reveal:[[523,0],[659,.16],[784,.32],[1047,.52]],win:[[523,0],[659,.16],[784,.32],[1047,.5],[1319,.72],[1568,.95]],click:[[880,0]]
 };
 function play(name){if(!prefs.enabled)return;setup();if(!ctx)return;ctx.resume?.();const list=patterns[name]||patterns.click,now=ctx.currentTime;list.forEach(([f,t],i)=>tone(f,now+t,.18,name==="click"?.045:.11,i%2?"triangle":"sine",effectBus));if(musicBus)musicBus.gain.setTargetAtTime(0,now,.025);if(fallbackMusic){fallbackMusic.volume=prefs.music*.28;if(duckTimer)clearTimeout(duckTimer);duckTimer=setTimeout(()=>{if(musicBus&&ctx)musicBus.gain.setTargetAtTime(prefs.music,ctx.currentTime,.08);if(fallbackMusic&&prefs.enabled)fallbackMusic.volume=Math.max(0,Math.min(1,prefs.music));},850);}else if(duckTimer)clearTimeout(duckTimer);}
 function makeFallbackMusic(){
  const rate=22050,duration=5.76,count=Math.floor(rate*duration),bytes=new ArrayBuffer(44+count*2),view=new DataView(bytes);
  const put=(p,t)=>{for(let i=0;i<t.length;i++)view.setUint8(p+i,t.charCodeAt(i));};
  put(0,"RIFF");view.setUint32(4,36+count*2,true);put(8,"WAVE");put(12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);put(36,"data");view.setUint32(40,count*2,true);
  const notes=[659.25,783.99,987.77,783.99,587.33,698.46,880,698.46,523.25,659.25,783.99,659.25,587.33,698.46,880,1046.5];
  for(let i=0;i<count;i++){const t=i/rate,slot=Math.floor(t/.36),local=(t%0.36)/.36,f=notes[slot%notes.length],env=Math.min(1,local*12)*Math.min(1,(1-local)*8),sample=Math.sin(2*Math.PI*f*t)*.18*env+Math.sin(2*Math.PI*(f/2)*t)*.07*env;view.setInt16(44+i*2,Math.max(-1,Math.min(1,sample))*32767,true);}
  let binary="";const raw=new Uint8Array(bytes);for(let i=0;i<raw.length;i++)binary+=String.fromCharCode(raw[i]);
  return "data:audio/wav;base64,"+btoa(binary);
 }
 function startFallbackMusic(){
  const source=remoteMusic.url;
  if(!source)return;
  // Reuse one media element for the whole session. Replacing it on every
  // track change can make Safari/iOS treat the next play() as a fresh
  // autoplay attempt and require another user gesture.
  if(!fallbackMusic){
   fallbackMusic=new Audio();
   fallbackMusic.loop=true;
   fallbackMusic.preload="auto";
  }
  const nextUrl=new URL(source,location.href).href;
  if(fallbackMusic.src!==nextUrl){
   fallbackMusic.pause();
   fallbackMusic.src=source;
   fallbackMusic.load();
  }
  fallbackMusic.volume=Math.max(0,Math.min(1,prefs.music));
  const result=fallbackMusic.play();
  if(result&&result.catch)result.catch(err=>status("Không thể chuyển bài tự động trên trình duyệt này: "+err.message));
 }
 function syncMusic(control){
  if(!control||typeof control!=="object")return;
  const changed=Number(control.revision)!==Number(remoteMusic.revision)||control.url!==remoteMusic.url;
  remoteMusic={trackId:String(control.trackId||""),url:String(control.url||""),playing:!!control.playing,revision:Number(control.revision)||0};
  if(!prefs.enabled)return;
  if(!remoteMusic.playing){if(fallbackMusic)fallbackMusic.pause();return;}
  if(changed||fallbackMusic?.paused||!fallbackMusic)startFallbackMusic();
 }
 function status(message){const el=document.querySelector("#audioStatus");if(el)el.textContent=message;}
 function paint(){const btn=document.querySelector("#audioToggle");if(btn)btn.textContent=prefs.enabled?"♫ Âm thanh: BẬT":"♫ Bật âm thanh";if(ctx)status("Âm thanh: "+ctx.state+" · "+ctx.sampleRate+" Hz");const m=document.querySelector("#musicVolume"),e=document.querySelector("#effectVolume");if(m)m.value=String(Math.round(prefs.music*100));if(e)e.value=String(Math.round(prefs.effects*100));document.querySelector("#audioControls")?.classList.toggle("audio-enabled",prefs.enabled);}
 async function enable(){try{
  setup();
  if(!ctx)throw new Error("Trình duyệt không hỗ trợ Web Audio API.");
  // Gọi resume ngay trong thao tác chạm để đáp ứng chính sách autoplay của iOS.
  const resumePromise=ctx.resume();
  // HTMLAudio.play() phải được gọi trực tiếp trong lượt chạm của người dùng trên iPhone.
  prefs.enabled=true;
  if(remoteMusic.playing)startFallbackMusic();
  const unlock=ctx.createBufferSource();
  unlock.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
  unlock.connect(ctx.destination);
  unlock.start(0);
  await resumePromise;
  if(ctx.state!=="running")throw new Error("AudioContext chưa chạy ("+ctx.state+"). Hãy chạm bật âm thanh lần nữa.");
  prefs.enabled=true;
  if(musicBus)musicBus.gain.setValueAtTime(0,ctx.currentTime);
  // Phát âm báo sau khi AudioContext đã chạy, tránh lịch âm thanh bị bỏ qua trên iOS.
  tone(880,ctx.currentTime+.03,.22,.18,"sine",effectBus);
  tone(1175,ctx.currentTime+.28,.28,.16,"sine",effectBus);
  status("Đã bật âm thanh · Nhạc nền HTML Audio · "+ctx.sampleRate+" Hz");
  save();
 }catch(err){prefs.enabled=false;stopMusic();if(fallbackMusic){fallbackMusic.pause();fallbackMusic.currentTime=0;}paint();status("LỖI: "+(err&&err.message?err.message:String(err)));console.warn("PartyAudio could not start:",err);}}
 function disable(){prefs.enabled=false;stopMusic();if(fallbackMusic){fallbackMusic.pause();fallbackMusic.currentTime=0;}if(ctx&&musicBus)musicBus.gain.setTargetAtTime(0,ctx.currentTime,.08);save();}
 document.addEventListener("DOMContentLoaded",()=>{prefs.enabled=false;paint();document.querySelector("#audioToggle")?.addEventListener("click",()=>{if(prefs.enabled)disable();else void enable();});document.querySelector("#musicVolume")?.addEventListener("input",e=>{prefs.music=Math.max(0,Math.min(1,Number(e.target.value)/100));applyMusicVolume();save();});document.querySelector("#effectVolume")?.addEventListener("input",e=>{prefs.effects=Math.max(0,Math.min(1,Number(e.target.value)/100));applyEffectsVolume();save();});});
 window.PartyAudio={play,enable,disable,syncMusic,get enabled(){return prefs.enabled;}};
})();