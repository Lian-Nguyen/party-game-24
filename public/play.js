const $=s=>document.querySelector(s);
const gameId=location.pathname.split("/").filter(Boolean).pop();
const POLL_INTERVAL=1000;
let lastUpdated=null,requestInFlight=false,actionInFlight=false;
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function setConnection(online){$("#connectionState").textContent=online?"ĐANG TRỰC TIẾP":"ĐANG KẾT NỐI LẠI";document.body.classList.toggle("connection-lost",!online);}
async function playerAction(action,number,team){
 if(actionInFlight)return;actionInFlight=true;document.body.classList.add("player-action-pending");
 try{const r=await fetch(`/api/games/${gameId}/player-action`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,number,team})});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||"Không thể thực hiện thao tác.");lastUpdated=null;await load(true);}
 catch(e){window.alert(e.message);}finally{actionInFlight=false;document.body.classList.remove("player-action-pending");}
}
async function load(force=false){
 if(requestInFlight||(!force&&document.hidden))return;requestInFlight=true;
 try{const r=await fetch(`/api/games/${gameId}/public`,{cache:"no-store"});if(!r.ok)throw new Error(r.status===404?"Không tìm thấy trò chơi.":"Không thể tải dữ liệu trò chơi.");const d=await r.json();setConnection(true);if(d.updated_at!==lastUpdated){lastUpdated=d.updated_at;render(d);}}
 catch(e){setConnection(false);if(!lastUpdated)$("#playName").textContent=e.message;}finally{requestInFlight=false;}
}
function content(item){if(!item)return "";if(item.type==="image")return `<img class="inline-media" src="${esc(item.url)}" alt="Nội dung trò chơi">`;return `<div class="inline-text">${esc(item.text||"").replace(/\n/g,"<br>")}</div>`;}
function render(d){
 $("#playName").textContent=d.name;
 $("#playScores").innerHTML=d.teams.map(t=>`<div class="play-score"><div class="team-name">${esc(t.name)}</div><div class="team-score">${t.score}</div></div>`).join("");
 const active=d.activeQuestion?d.questions.find(x=>x.number===d.activeQuestion):null;
 $("#boardStatus").textContent=active&&active.questionVisible?`ĐANG CHƠI Ô ${active.number} / 24`:"CHỌN MỘT Ô ĐỂ BẮT ĐẦU";
 $("#playTiles").innerHTML=d.questions.map(item=>{
  const selected=!!(active&&active.number===item.number&&item.questionVisible);
  const challenge=selected?`<div class="inline-challenge"><div class="inline-question-label">CÂU HỎI</div><div class="inline-question">${content(item.question)}</div>
   ${item.answerVisible?`<div class="inline-answer"><div class="inline-answer-label">ĐÁP ÁN</div>${content(item.answer)}${item.scoreAwarded?'<div class="score-awarded">✓ ĐÃ TÍNH ĐIỂM +20</div>':`<div class="award-actions"><span>ĐỘI NÀO TRẢ LỜI ĐÚNG?</span><button class="award-btn team-one" data-action="award-team" data-team="0" data-number="${item.number}">🏆 Đội 1 +20</button><button class="award-btn team-two" data-action="award-team" data-team="1" data-number="${item.number}">🏆 Đội 2 +20</button></div>`}</div>`:`<button class="reveal-answer-btn" data-action="reveal-answer" data-number="${item.number}">HIỆN ĐÁP ÁN <span>→</span></button>`}</div>`:"";
  return `<article class="tile-card ${item.used?"used":""} ${selected?"selected":""}"><button class="tile-pick" data-action="select-question" data-number="${item.number}" ${item.used&&!selected?"disabled":""}><span class="tile-number">${item.number}</span><span class="tile-state">${selected?(item.answerVisible?"ĐANG XEM ĐÁP ÁN":"ĐANG XEM CÂU HỎI"):(item.used?"ĐÃ DÙNG":"CHỌN Ô NÀY")}</span></button>${challenge}</article>`;
 }).join("");
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(!b||b.disabled)return;playerAction(b.dataset.action,Number(b.dataset.number),b.dataset.team===undefined?undefined:Number(b.dataset.team));});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load(true);});
load();setInterval(load,POLL_INTERVAL);