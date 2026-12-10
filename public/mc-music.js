(()=>{
 const $=s=>document.querySelector(s);
 let gameId=null,state=null,busy=false,pollTimer=null;
 async function api(url,options={}){const r=await fetch(url,{credentials:"same-origin",...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Không thể điều khiển nhạc.");return d;}
 function paint(){if(!state||!$("#mcMusicPanel"))return;const select=$("#mcMusicTrack");if(select)select.value=state.trackId||"starlight";const track=select?.selectedOptions?.[0]?.textContent||"Bài nhạc";const status=$("#mcMusicStatus");if(status)status.textContent=(state.playing?"ĐANG PHÁT":"ĐANG TẠM DỪNG")+" · "+track;const play=$("#mcMusicPlay");if(play)play.textContent=state.playing?"Ⅱ Tạm dừng":"▶ Phát nhạc";}
 async function refresh(){if(!gameId||busy)return;try{const d=await api("/api/games/"+gameId+"/admin");state=d.data.musicControl||state||{trackId:"starlight",playing:false,revision:0};paint();}catch(e){const status=$("#mcMusicStatus");if(status)status.textContent=e.message;}}
 async function command(action,trackId){if(!gameId||busy)return;busy=true;try{const d=await api("/api/games/"+gameId+"/music-control",{method:"POST",body:JSON.stringify({action,trackId})});state=d.musicControl;paint();}catch(e){alert(e.message);}finally{busy=false;}}
 function init(id){gameId=id;if(!$("#mcMusicPanel"))return;refresh();if(!pollTimer)pollTimer=setInterval(refresh,1800);}
 document.addEventListener("change",e=>{if(e.target?.id==="mcMusicTrack")command("select",e.target.value);});
 document.addEventListener("click",e=>{if(e.target?.closest("#mcMusicPlay"))command(state?.playing?"pause":"play");if(e.target?.closest("#mcMusicNext"))command("next");});
 window.PartyMcMusic={init};
})();
