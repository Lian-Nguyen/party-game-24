const $=s=>document.querySelector(s);
const gameId=location.pathname.split("/").filter(Boolean).pop();
let lastUpdated=null;
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function load(){
 try{
  const r=await fetch(`/api/games/${gameId}/public`,{cache:"no-store"});if(!r.ok)throw new Error("Không tìm thấy trò chơi hoặc link không hợp lệ.");
  const d=await r.json();if(d.updated_at===lastUpdated)return;lastUpdated=d.updated_at;render(d);
 }catch(e){$("#playName").textContent=e.message;}
}
function content(item){if(!item)return "";if(item.type==="image")return `<img src="${esc(item.url)}" alt="Nội dung trò chơi">`;return `<div>${esc(item.text||"").replace(/\n/g,"<br>")}</div>`;}
function render(d){
 document.body.classList.toggle("has-active-question",!!(d.activeQuestion&&d.questions.some(x=>x.number===d.activeQuestion&&x.questionVisible)));
 $("#playName").textContent=d.name;
 $("#playScores").innerHTML=d.teams.map(t=>`<div class="play-score"><div class="team-name">${esc(t.name)}</div><div class="team-score">${t.score}</div></div>`).join("");
 $("#playTiles").innerHTML=d.questions.map(q=>`<div class="tile ${q.used?"used":""}">${q.number}<span class="tile-state">${q.used?"ĐÃ DÙNG":q.questionVisible?"ĐANG MỞ":"BÍ MẬT"}</span></div>`).join("");
 const q=d.activeQuestion?d.questions.find(x=>x.number===d.activeQuestion):null;
 if(!q||!q.questionVisible){$("#reveal").classList.add("hidden");return;}
 $("#reveal").classList.remove("hidden");$("#revealNumber").textContent=`Ô SỐ ${q.number}`;$("#revealStatus").textContent=q.used?"ĐÃ SỬ DỤNG":"ĐANG DIỄN RA";
 $("#revealQuestion").innerHTML=content(q.question);
 $("#revealAnswer").classList.toggle("hidden",!q.answerVisible);
 $("#revealAnswer").innerHTML=q.answerVisible?`<strong>ĐÁP ÁN</strong>${content(q.answer)}`:"";
}
document.addEventListener("click",e=>{if(e.target.closest("#closeReveal"))$("#reveal").classList.add("hidden");});
document.addEventListener("keydown",e=>{if(e.key==="Escape")$("#reveal").classList.add("hidden");});
load();setInterval(load,2500);
