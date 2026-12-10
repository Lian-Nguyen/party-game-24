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
 const rule=active.scoreRule||{mode:"add",target:"selected",targetTeam:0,points:20};
 const points=Math.max(1,Number(rule.points)||20),mode=rule.mode||"add";
 if(active.scoreAwarded)return '<div class="score-awarded">✓ ĐÃ XÁC NHẬN TÍNH ĐIỂM</div>';
 if(active.playMode!=="qa")return "";
 const summary=mode==="subtract-highest"?`Đội có điểm cao nhất sẽ bị trừ ${points} điểm. Nếu có nhiều đội bằng điểm cao nhất, tất cả đều bị trừ.`:mode==="subtract-transfer"?`Đội bạn bị trừ ${points} điểm và cộng điểm vào đội bạn chỉ định.`:mode==="subtract-only"?`Đội bạn đã bị trừ ${points} điểm.`:`Đội bạn được cộng ${points} điểm.`;
 return `<div class="score-result-summary">${summary}</div>`;
}
function render(d){
 if(window.PartyAudio)PartyAudio.syncMusic(d.musicControl);
 if(d.gameMode==="picture"){renderPictureGame(d);return;}
 const previous=currentData;currentData=d;$("#playName").textContent=d.name;document.title=d.name+" · Sân chơi";
 $("#playScores").innerHTML=d.teams.map(t=>`<div class="play-score"><div class="team-name">${esc(t.name)}</div><div class="team-score">${t.score}</div></div>`).join("");
 const active=d.activeQuestion?d.questions.find(x=>x.number===d.activeQuestion):null;
 const selected=!!(active&&active.questionVisible);
 const finished=!!d.finishedAt;
 if(previous&&window.PartyAudio){const oldActive=previous.activeQuestion?previous.questions?.find(x=>x.number===previous.activeQuestion):null;if(active&&(!oldActive||oldActive.number!==active.number||(!oldActive.questionVisible&&active.questionVisible)))PartyAudio.play("question");else if(active&&oldActive&&!oldActive.answerVisible&&active.answerVisible)PartyAudio.play("answer");if(!previous.finishedAt&&finished)PartyAudio.play("win");}
 const ranking=Array.isArray(d.finalRanking)&&d.finalRanking.length?d.finalRanking:d.teams.map(t=>({name:t.name,score:t.score})).sort((a,b)=>b.score-a.score).map((t,i)=>({...t,rank:i+1}));
 const winners=ranking.filter(t=>t.rank===1);
 $("#boardStatus").textContent=finished?"ĐÃ KẾT THÚC TRÒ CHƠI":selected?`ĐANG CHƠI Ô ${active.number} / 24`:"CHỌN MỘT Ô ĐỂ BẮT ĐẦU";
 let result=$("#gameResult");
 if(!result){
  result=document.createElement("section");result.id="gameResult";result.className="game-result hidden";
  $("#playScores").insertAdjacentElement("afterend",result);
 }
 if(finished){
  const winnerNames=winners.map(t=>esc(t.name)).join(" & ");
  result.innerHTML=`<div class="game-result-card"><div class="game-result-kicker">🏆 TRÒ CHƠI ĐÃ KẾT THÚC</div><h2>${winners.length>1?"CÁC ĐỘI CHIẾN THẮNG":"ĐỘI CHIẾN THẮNG"}</h2><div class="winner-names">${winnerNames}</div><p class="winner-score">${winners[0]?.score??0} ĐIỂM</p><div class="final-player-ranking">${ranking.map(t=>`<div class="final-player-row ${t.rank===1?"winner":""}"><span>${t.rank===1?"🥇":t.rank===2?"🥈":t.rank===3?"🥉":`#${t.rank}`} · ${esc(t.name)}</span><strong>${t.score} điểm</strong></div>`).join("")}</div><p class="winner-date">Kết thúc lúc ${new Date(d.finishedAt).toLocaleString("vi-VN")}</p></div>`;
  result.classList.remove("hidden");
 }else{result.classList.add("hidden");}
 $("#playTiles").innerHTML=d.questions.map(item=>{
  const isSelected=!!(selected&&active.number===item.number);
  const isUsed=!!item.used;
  const stateLabel=isUsed?"✓ ĐÃ CHƠI":isSelected?"ĐANG CHƠI":"CHƯA CHƠI";
  return `<article class="tile-card ${isUsed?"used":""} ${isSelected?"selected":""}">
   <button class="tile-pick" data-action="${isSelected?"open-modal":"select-question"}" data-number="${item.number}" ${(isUsed&&!isSelected)||finished?"disabled":""} aria-label="${isUsed?"Ô đã chơi":isSelected?"Mở lại ô":"Chọn ô số "+item.number}">
    <span class="tile-number">${item.number}</span><span class="tile-state">${stateLabel}</span>
   </button></article>`;
 }).join("");
 const modal=$("#questionModal");
 if(finished||!selected||modalHiddenFor===active.number){modal.classList.add("hidden");modal.setAttribute("aria-hidden","true");return;}
 const qa=active.playMode==="qa";
 const rule=active.scoreRule||{mode:"add",target:"selected",targetTeam:0,points:20};
 const points=Math.max(1,Number(rule.points)||20);
 const subtract=rule.mode==="subtract"||rule.mode==="subtract-transfer"||rule.mode==="subtract-only";
 $("#revealNumber").textContent=active.playMode==="missed"?`MẤT LƯỢT · Ô SỐ ${active.number}`:`THỬ THÁCH · Ô SỐ ${active.number} · ${subtract?"−":"+"}${points} ĐIỂM`;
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
   $("#revealQuestion").innerHTML=active.playMode==="missed"?'<div class="inline-answer-label">MẤT LƯỢT</div><div class="score-result-summary">Lượt này không cộng điểm và không trừ điểm.</div>':`<div class="inline-answer-label">KẾT QUẢ CỦA Ô NÀY</div><div class="score-result-summary">${rule.mode==="subtract-highest"?`Đội có điểm cao nhất sẽ bị trừ ${points} điểm. Nếu có nhiều đội bằng điểm cao nhất, tất cả đều bị trừ.`:rule.mode==="subtract-transfer"?`Đội bạn bị trừ ${points} điểm và cộng điểm vào đội bạn chỉ định.`:rule.mode==="subtract-only"?`Đội bạn đã bị trừ ${points} điểm.`:`Đội bạn được cộng ${points} điểm.`}</div>`;
   $("#revealQuestion").classList.add("answer-stage");
  }
  $("#revealAnswer").innerHTML=active.playMode==="missed"?'<div class="score-awarded">MC SẼ XÁC NHẬN MẤT LƯỢT · 0 ĐIỂM</div>':scoringControls(d,active);
 }
 modal.classList.remove("hidden");modal.setAttribute("aria-hidden","false");
}
document.addEventListener("click",e=>{
 if(e.target.closest("#questionModalClose")||e.target.id==="questionModal"){closeQuestionModal();return;}
 const b=e.target.closest("[data-action]");if(!b||b.disabled)return;
 const action=b.dataset.action;if(action==="open-modal"){openQuestionModal();return;}
 if(window.PartyAudio)PartyAudio.play(action==="reveal-answer"?"answer":"click");playerAction(action,Number(b.dataset.number),b.dataset.team===undefined?undefined:Number(b.dataset.team));
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#questionModal").classList.contains("hidden"))closeQuestionModal();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load(true);});
load();setInterval(load,POLL_INTERVAL);
