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
let currentData=null,modalHiddenFor=null;
function closeQuestionModal(){
 const active=currentData?.activeQuestion;if(active)modalHiddenFor=active;
 $("#questionModal").classList.add("hidden");$("#questionModal").setAttribute("aria-hidden","true");
}
function openQuestionModal(){
 if(!currentData?.activeQuestion)return;modalHiddenFor=null;render(currentData);
 $("#questionModal").classList.remove("hidden");$("#questionModal").setAttribute("aria-hidden","false");$("#questionModalClose").focus();
}
function scoringControls(d,active){
 const rule=active.scoreRule||{mode:"add",target:"selected",points:20};
 const points=Math.max(1,Number(rule.points)||20),subtract=rule.mode==="subtract";
 const direction=rule.target==="previous"?-1:rule.target==="next"?1:0;
 const buttons=d.teams.map((team,index)=>{
  const targetIndex=index+direction,valid=targetIndex>=0&&targetIndex<d.teams.length;
  const targetTeam=valid?d.teams[targetIndex]:null;
  const outcome=subtract?(valid?`ĐỘI ${esc(targetTeam.name)} −${points}`:`KHÔNG CÓ ĐỘI ${direction<0?"TRƯỚC":"SAU"}`):`ĐỘI ${esc(team.name)} +${points}`;
  const label=subtract?`Đội trả lời: ${esc(team.name)} · ${outcome}`:outcome;
  return `<button class="award-btn team-color-${index%6}" data-action="award-team" data-team="${index}" data-number="${active.number}" ${!valid?"disabled":""}>🏆 ${label}</button>`;
 }).join("");
 const heading=subtract?"CHỌN ĐỘI TRẢ LỜI · ĐỘI LIỀN KỀ SẼ BỊ TRỪ ĐIỂM":"CHỌN ĐỘI ĐƯỢC CỘNG ĐIỂM";
 return active.scoreAwarded?'<div class="score-awarded">✓ ĐÃ TÍNH ĐIỂM · Ô ĐÃ ĐƯỢC KHÓA</div>':`<div class="award-actions"><span>${heading}</span>${buttons}</div>`;
}
function render(d){
 currentData=d;$("#playName").textContent=d.name;
 $("#playScores").innerHTML=d.teams.map(t=>`<div class="play-score"><div class="team-name">${esc(t.name)}</div><div class="team-score">${t.score}</div></div>`).join("");
 const active=d.activeQuestion?d.questions.find(x=>x.number===d.activeQuestion):null;
 const selected=!!(active&&active.questionVisible);
 $("#boardStatus").textContent=selected?`ĐANG CHƠI Ô ${active.number} / 24`:"CHỌN MỘT Ô ĐỂ BẮT ĐẦU";
 $("#playTiles").innerHTML=d.questions.map(item=>{
  const isSelected=!!(selected&&active.number===item.number);
  return `<article class="tile-card ${item.used?"used":""} ${isSelected?"selected":""}">
   <button class="tile-pick" data-action="${isSelected?"open-modal":"select-question"}" data-number="${item.number}" ${item.used&&!isSelected?"disabled":""} aria-label="${isSelected?"Mở lại ô":"Chọn ô số "+item.number}">
    <span class="tile-number">${item.number}</span><span class="tile-state">${isSelected?"ĐANG CHƠI":(item.used?"ĐÃ DÙNG":"CHỌN Ô NÀY")}</span>
   </button></article>`;
 }).join("");
 const modal=$("#questionModal");
 if(!selected||modalHiddenFor===active.number){modal.classList.add("hidden");modal.setAttribute("aria-hidden","true");return;}
 const qa=active.playMode!=="score";
 const rule=active.scoreRule||{mode:"add",target:"selected",points:20};
 const points=Math.max(1,Number(rule.points)||20);
 const subtract=rule.mode==="subtract";
 const direction=rule.target==="previous"?-1:rule.target==="next"?1:0;
 $("#revealNumber").textContent=`THỬ THÁCH · Ô SỐ ${active.number}`;
 $("#revealQuestion").classList.remove("hidden");
 $("#revealAnswer").classList.remove("hidden");
 if(qa&&!active.answerVisible){
  modal.dataset.stage="question";$("#revealStatus").textContent="CÂU HỎI";
  $("#revealQuestion").innerHTML=content(active.question);
  $("#revealQuestion").classList.remove("answer-stage");
  $("#revealAnswer").innerHTML='<button class="reveal-answer-btn modal-reveal-btn" type="button" data-action="reveal-answer" data-number="'+active.number+'"><span>✦</span> HIỂN THỊ ĐÁP ÁN</button>';
 }else{
  modal.dataset.stage=qa?"answer":"score";
  $("#revealStatus").textContent=qa?"ĐÁP ÁN & TÍNH ĐIỂM":"KẾT QUẢ TÍNH ĐIỂM";
  if(qa){
   $("#revealQuestion").innerHTML='<div class="inline-answer-label">ĐÁP ÁN</div>'+content(active.answer);
   $("#revealQuestion").classList.add("answer-stage");
  }else{
   const directionText=subtract?(direction<0?"đội liền trước":"đội liền sau"):"đội được chọn";
   $("#revealQuestion").innerHTML=`<div class="inline-answer-label">KẾT QUẢ CỦA Ô NÀY</div><div class="score-result-summary">${subtract?`Đội trả lời đúng sẽ khiến ${directionText} bị trừ ${points} điểm`:`Đội được chọn sẽ được cộng ${points} điểm`}</div>`;
   $("#revealQuestion").classList.add("answer-stage");
  }
  $("#revealAnswer").innerHTML=scoringControls(d,active);
 }
 modal.classList.remove("hidden");modal.setAttribute("aria-hidden","false");
}
document.addEventListener("click",e=>{
 if(e.target.closest("#questionModalClose")||e.target.id==="questionModal"){closeQuestionModal();return;}
 const b=e.target.closest("[data-action]");if(!b||b.disabled)return;
 const action=b.dataset.action;if(action==="open-modal"){openQuestionModal();return;}
 playerAction(action,Number(b.dataset.number),b.dataset.team===undefined?undefined:Number(b.dataset.team));
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#questionModal").classList.contains("hidden"))closeQuestionModal();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load(true);});
load();setInterval(load,POLL_INTERVAL);
