(()=>{
 const KEY="party-game-audio-v1";
 let prefs={enabled:false,music:0.22,effects:0.72};
 try{prefs={...prefs,...JSON.parse(localStorage.getItem(KEY)||"{}")} }catch{}
 let ctx=null,musicBus=null,effectBus=null,musicTimer=null,step=0,duckTimer=null;
 const melody=[659.25,783.99,987.77,783.99,587.33,698.46,880,698.46,523.25,659.25,783.99,659.25,587.33,698.46,880,1046.5];
 function save(){try{localStorage.setItem(KEY,JSON.stringify(prefs))}catch{};paint();}
 function setup(){if(ctx)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();musicBus=ctx.createGain();effectBus=ctx.createGain();musicBus.gain.value=prefs.music;effectBus.gain.value=prefs.effects;musicBus.connect(ctx.destination);effectBus.connect(ctx.destination);}
 function tone(freq,start,duration,volume=.12,wave="sine",bus=effectBus){if(!ctx||!bus)return;const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=wave;osc.frequency.setValueAtTime(freq,start);gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),start+.025);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);osc.connect(gain);gain.connect(bus);osc.start(start);osc.stop(start+duration+.04);}
 function musicTick(){if(!ctx||!prefs.enabled)return;const now=ctx.currentTime,notes=[melody[step%melody.length],melody[(step+4)%melody.length]];tone(notes[0],now,.32,.10,"triangle",musicBus);if(step%2===0)tone(notes[1]/2,now,.38,.06,"sine",musicBus);if(step%4===0){const bass=[130.81,146.83,164.81,196][Math.floor(step/4)%4];tone(bass,now,.72,.07,"triangle",musicBus);}step++;}
 function startMusic(){setup();if(!ctx)return;ctx.resume?.();if(musicTimer)clearInterval(musicTimer);musicTick();musicTimer=setInterval(musicTick,360);}
 function stopMusic(){if(musicTimer)clearInterval(musicTimer);musicTimer=null;}
 const patterns={
  start:[[523,0],[659,.12],[784,.24],[1047,.42]],question:[[659,0],[784,.12],[988,.24]],answer:[[784,0],[988,.13],[1175,.28]],correct:[[784,0],[988,.12],[1175,.24],[1568,.42]],wrong:[[330,0],[277,.18],[220,.38]],lucky:[[784,0],[988,.12],[1175,.24],[1568,.38],[1760,.55]],timeout:[[440,0],[330,.22],[220,.48]],reveal:[[523,0],[659,.16],[784,.32],[1047,.52]],win:[[523,0],[659,.16],[784,.32],[1047,.5],[1319,.72],[1568,.95]],click:[[880,0]]
 };
 function play(name){if(!prefs.enabled)return;setup();if(!ctx)return;ctx.resume?.();const list=patterns[name]||patterns.click,now=ctx.currentTime;list.forEach(([f,t],i)=>tone(f,now+t,.18,name==="click"?.045:.11,i%2?"triangle":"sine",effectBus));if(musicBus){musicBus.gain.cancelScheduledValues(now);musicBus.gain.setTargetAtTime(prefs.music*.28,now,.035);if(duckTimer)clearTimeout(duckTimer);duckTimer=setTimeout(()=>{if(ctx&&musicBus&&prefs.enabled)musicBus.gain.setTargetAtTime(prefs.music,ctx.currentTime,.18)},850);}}
 function status(message){const el=document.querySelector("#audioStatus");if(el)el.textContent=message;}
 function paint(){const btn=document.querySelector("#audioToggle");if(btn)btn.textContent=prefs.enabled?"♫ Âm thanh: BẬT":"♫ Bật âm thanh";if(ctx)status("Âm thanh: "+ctx.state+" · "+ctx.sampleRate+" Hz");const m=document.querySelector("#musicVolume"),e=document.querySelector("#effectVolume");if(m)m.value=String(Math.round(prefs.music*100));if(e)e.value=String(Math.round(prefs.effects*100));document.querySelector("#audioControls")?.classList.toggle("audio-enabled",prefs.enabled);}
 async function enable(){try{
  prefs.enabled=true;
  setup();
  if(!ctx)throw new Error("Web Audio API is not supported by this browser.");
  // Resume is invoked synchronously during the user's tap for iOS Safari.
  const resumePromise=ctx.resume();
  const unlock=ctx.createBufferSource();
  unlock.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
  unlock.connect(ctx.destination);
  unlock.start(0);
  tone(880,ctx.currentTime,.16,.12,"sine",effectBus);
  await resumePromise;
  if(ctx.state!=="running")throw new Error("AudioContext is not running ("+ctx.state+")");status("Đã bật · AudioContext running · "+ctx.sampleRate+" Hz");
  if(musicBus)musicBus.gain.setTargetAtTime(prefs.music,ctx.currentTime,.08);
  startMusic();play("start");save();
 }catch(err){prefs.enabled=false;stopMusic();paint();status("LỖI: "+(err&&err.message?err.message:String(err)));console.warn("PartyAudio could not start:",err);}}
 function makeTestWav(){const rate=44100,duration=1.8,samples=Math.floor(rate*duration),buffer=new ArrayBuffer(44+samples*2),view=new DataView(buffer);const put=(o,s)=>{for(let i=0;i<s.length;i++)view.setUint8(o+i,s.charCodeAt(i));};put(0,"RIFF");view.setUint32(4,36+samples*2,true);put(8,"WAVE");put(12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);put(36,"data");view.setUint32(40,samples*2,true);for(let i=0;i<samples;i++){const t=i/rate,segment=Math.floor(t/.6),freq=[440,660,880][Math.min(2,segment)],fade=Math.min(1,t/.03,(duration-t)/.08),sample=Math.sin(2*Math.PI*freq*t)*.8*Math.max(0,fade);view.setInt16(44+i*2,Math.max(-1,Math.min(1,sample))*32767,true);}return new Blob([buffer],{type:"audio/wav"});}
 async function testMediaOutput(){try{const audioEl=new Audio();audioEl.src=URL.createObjectURL(makeTestWav());audioEl.volume=1;audioEl.muted=false;audioEl.playsInline=true;const p=audioEl.play();await p;status("Đang thử qua HTML Audio · "+(audioEl.paused?"paused":"playing"));audioEl.addEventListener("ended",()=>{URL.revokeObjectURL(audioEl.src);status("Đã phát xong thử nghiệm HTML Audio");},{once:true});}catch(err){status("LỖI HTML AUDIO: "+(err&&err.message?err.message:String(err)));console.warn("PartyAudio media test failed:",err);}}
 async function testOutput(){try{setup();if(!ctx)throw new Error("Trình duyệt không hỗ trợ Web Audio API");const p=ctx.resume();const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type="sine";osc.frequency.setValueAtTime(440,ctx.currentTime);osc.frequency.setValueAtTime(660,ctx.currentTime+.45);osc.frequency.setValueAtTime(880,ctx.currentTime+.9);gain.gain.setValueAtTime(.0001,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.45,ctx.currentTime+.08);gain.gain.setValueAtTime(.45,ctx.currentTime+1.25);gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+1.5);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+1.55);await p;status("Đã phát thử · "+ctx.state+" · "+ctx.sampleRate+" Hz");}catch(err){status("LỖI THỬ ÂM THANH: "+(err&&err.message?err.message:String(err)));console.warn("PartyAudio test failed:",err);}}
 function disable(){prefs.enabled=false;stopMusic();if(ctx&&musicBus)musicBus.gain.setTargetAtTime(0,ctx.currentTime,.08);save();}
 document.addEventListener("DOMContentLoaded",()=>{prefs.enabled=false;paint();document.querySelector("#audioToggle")?.addEventListener("click",()=>{if(prefs.enabled)disable();else void enable();});document.querySelector("#audioTest")?.addEventListener("click",()=>void testOutput());document.querySelector("#audioMediaTest")?.addEventListener("click",()=>void testMediaOutput());document.querySelector("#musicVolume")?.addEventListener("input",e=>{prefs.music=Number(e.target.value)/100;if(musicBus&&ctx)musicBus.gain.setTargetAtTime(prefs.enabled?prefs.music:0,ctx.currentTime,.05);save();});document.querySelector("#effectVolume")?.addEventListener("input",e=>{prefs.effects=Number(e.target.value)/100;if(effectBus)effectBus.gain.setTargetAtTime(prefs.effects,ctx.currentTime,.05);save();});});
 window.PartyAudio={play,enable,disable,testOutput,testMediaOutput,get enabled(){return prefs.enabled;}};
})();