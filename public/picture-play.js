const pictureEsc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let pictureTimer=null,pictureActionBusy=false,pictureTimeoutRefreshSent=false;
const pictureQuestionImageCache=new Set();
function pictureClock(n){return Math.floor(n/60).toString().padStart(2,"0")+":"+String(n%60).padStart(2,"0");}
function pictureMedia(item){if(!item)return "";if(item.type==="image"&&item.url)return '<img class="picture-question-image" src="'+pictureEsc(item.url)+'" alt="Câu hỏi">';return '<div class="picture-question-text">'+pictureEsc(item.text||"")+'</div>';}
async function pictureSend(action,extra={}){const r=await fetch("/api/games/"+location.pathname.split("/").pop()+"/picture-action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...extra})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Không thể cập nhật lượt chơi.");lastUpdated=null;return d;}
let previousPictureData=null;
function renderPictureGame(d){
 const previous=previousPictureData;previousPictureData=d;
 $("#playName").textContent=d.name||"";
 document.title=(d.name||"Trò chơi")+" · Sân chơi";
 window.currentPictureData=d;
 // Preload question media only. Secret-picture slices stay private until a correct answer.
 const activeQuestionTiles=d.pictureTeams?.[d.pictureTurn?.activeTurn?.teamIndex]?.tiles||[];
 activeQuestionTiles.forEach(tile=>{const q=tile.question;if(q?.type==="image"&&q.url&&!pictureQuestionImageCache.has(q.url)){pictureQuestionImageCache.add(q.url);const img=new Image();img.src=q.url;}});
 document.querySelectorAll(".picture-question-overlay").forEach(overlay=>overlay.remove());
 const teams=d.teams||[],turn=d.pictureTurn||{},active=turn.activeTurn,activeIndex=active?active.teamIndex:-1,count=Number.isInteger(Number(d.pictureTileCount))&&Number(d.pictureTileCount)>=1&&Number(d.pictureTileCount)<=100?Number(d.pictureTileCount):15,columns=Math.min(5,count),rows=Math.ceil(count/columns);
 const remaining=active?Math.max(0,Math.ceil((Date.parse(active.startedAt)+active.durationSeconds*1000-Date.now())/1000)):0,pending=d.picturePending,teamCount=Math.max(teams.length,(d.pictureTeams||[]).length),allTeamsFinished=!!turn.completed||Number(turn.nextTeamIndex)>=teamCount,visibleTeamIndex=active?activeIndex:(allTeamsFinished?-1:Math.max(0,Math.min(Number(turn.nextTeamIndex)||0,teamCount-1)));
 if(previous&&window.PartyAudio){const oldTurn=previous.pictureTurn?.activeTurn,oldPending=previous.picturePending;const oldTiles=previous.pictureTeams?.flatMap(t=>t.tiles||[])||[],newTiles=d.pictureTeams?.flatMap(t=>t.tiles||[])||[];if(active&&(!oldTurn||oldTurn.teamIndex!==active.teamIndex))PartyAudio.play("start");if(pending&&(!oldPending||oldPending.tileIndex!==pending.tileIndex||oldPending.teamIndex!==pending.teamIndex))PartyAudio.play("question");if(newTiles.some((t,i)=>t?.revealed&&!oldTiles[i]?.revealed))PartyAudio.play("reveal");if(!previous.finishedAt&&d.finishedAt)PartyAudio.play("win");}
 // The timeout is persisted by the server on public-state refresh. Remove the
 // separately mounted body overlay as soon as the server no longer reports a pending question.
 if(!pending)document.querySelectorAll(".picture-question-overlay").forEach(overlay=>overlay.remove());
 document.body.classList.add("picture-play-mode");
 document.querySelector(".play-title .eyebrow").textContent="MYSTERY PICTURE CHALLENGE";
 document.querySelector(".play-subtitle").textContent=allTeamsFinished?"Tổng hợp ảnh của tất cả các đội đã hoàn thành.":"Chọn ô, trả lời câu hỏi trước khi hết giờ để mở mảnh ảnh.";
 document.querySelector(".play-board-wrap .board-heading h2").textContent="BẢNG ẢNH CÁC ĐỘI";
 const scoresHidden=!!d.pictureScoresHidden;$("#playScores").innerHTML=scoresHidden?'<div class="picture-score-wait">ĐIỂM SỐ SẼ ĐƯỢC MC CÔNG BỐ</div>':teams.map((t,i)=>'<div class="play-score '+(i===activeIndex?'picture-team-active':'')+'" data-team-index="'+i+'"><div class="team-name">'+pictureEsc(t.name)+'</div><div class="team-score">'+(t.score??"")+'</div></div>').join("");
 const result=$("#gameResult");if((d.finishedAt||(turn.completed&&turn.scoresRevealed))&&!scoresHidden){const ranking=d.finalRanking||teams.slice().sort((a,b)=>b.score-a.score).map((t,i)=>({name:t.name,score:t.score,rank:i+1})),wins=ranking.filter(x=>x.rank===1);result.innerHTML='<div class="game-result-card"><div class="game-result-kicker">🏆 TRÒ CHƠI ĐÃ KẾT THÚC</div><h2>ĐỘI CHIẾN THẮNG</h2><div class="winner-names">'+wins.map(x=>pictureEsc(x.name)).join(" & ")+'</div><p class="winner-score">'+(wins[0]?.score||0)+' ĐIỂM</p><div class="final-player-ranking">'+ranking.map(x=>'<div class="final-player-row '+(x.rank===1?'winner':'')+'"><span>#'+x.rank+' · '+pictureEsc(x.name)+'</span><strong>'+x.score+' điểm</strong></div>').join("")+'</div></div>';result.classList.remove("hidden");}else result.classList.add("hidden");
 $("#boardStatus").textContent=d.finishedAt?"ĐÃ KẾT THÚC":active?"ĐANG ĐẾN LƯỢT "+pictureEsc(teams[activeIndex].name):turn.completed?"ĐÃ HOÀN THÀNH CÁC LƯỢT":"CHỜ MC BẮT ĐẦU";
 const playerBoardWrap=document.querySelector(".play-board-wrap");if(playerBoardWrap)playerBoardWrap.style.display=allTeamsFinished?"none":"";
 $("#playTiles").innerHTML=allTeamsFinished?"":teams.map((team,ti)=>{if(ti!==visibleTeamIndex)return "";const setup=(d.pictureTeams||[])[ti]||{},tiles=setup.tiles||[],isActive=ti===activeIndex,teamPending=isActive&&pending;
  const ratio=Number(setup.imageAspectRatio)>0?Number(setup.imageAspectRatio):16/9;
  const grid='<div class="picture-grid" style="--picture-ratio:'+ratio+';aspect-ratio:'+ratio+'">'+Array.from({length:rows},(_,row)=>{const start=row*columns,rowCount=Math.min(columns,count-start);return '<div class="picture-grid-row">'+Array.from({length:rowCount},(_,col)=>{const n=start+col,tile=tiles[n]||{},isPending=teamPending&&pending.tileIndex===n,canPick=isActive&&!tile.used&&turn.pendingTile===null&&remaining>0&&!d.finishedAt,img=tile.revealed&&tile.image?.url?'<img class="picture-tile-image" src="'+pictureEsc(tile.image.url)+'" alt="Mảnh ảnh đã mở">':"";return '<button class="picture-tile '+(tile.revealed?'revealed':tile.used?'failed':'')+(isPending?' pending':'')+'" data-picture-tile="'+n+'" '+(canPick?'':'disabled')+' aria-label="Ô '+(n+1)+'">'+img+(tile.revealed?'':tile.used?'ĐÃ SAI':isPending?'ĐANG CHỌN':String(n+1))+'</button>';}).join("")+'</div>';}).join("")+'</div>';
  const question="";
  return '<section class="picture-team-board '+(isActive?'is-active':'')+'"><div class="picture-board-head"><div><h3>'+pictureEsc(team.name)+'</h3><span class="muted tiny">'+tiles.filter(t=>t.revealed).length+'/'+count+' MẢNH ĐÃ MỞ</span></div>'+(isActive?'<div class="picture-active-status"><span class="picture-live-badge">ĐANG CHƠI</span><span class="picture-team-clock" id="picturePlayerClock">'+pictureClock(remaining)+'</span></div>':'')+'</div>'+grid+question+'</section>';
 }).join("")+(pending?'<div class="picture-question-overlay"><div class="picture-question-modal"><div class="picture-question-heading">CÂU HỎI · Ô '+(pending.tileIndex+1)+'</div>'+pictureMedia(pending.question)+'<div class="picture-self-judge"><button class="btn picture-correct-btn" data-picture-result="true">✓ ĐÚNG</button><button class="btn picture-wrong-btn" data-picture-result="false">✕ SAI</button></div><button class="btn ghost picture-skip-btn" data-picture-skip type="button">BỎ QUA · KHÔNG KHÓA Ô</button></div></div>':'');
 let info=$("#pictureTurnInfo");if(!info){info=document.createElement("section");info.id="pictureTurnInfo";info.className="picture-turn-info";$(".play-board-wrap").insertAdjacentElement("beforebegin",info);}
 if(allTeamsFinished&&!turn.scoresRevealed)info.innerHTML='<strong>ẢNH CỦA TẤT CẢ CÁC ĐỘI</strong><small>Chờ MC công bố đội chiến thắng.</small>';
 else if(d.finishedAt)info.innerHTML='<strong>TRÒ CHƠI ĐÃ KẾT THÚC</strong>';
 else if(active)info.innerHTML='<strong>'+pictureEsc(teams[activeIndex].name)+'</strong><small>'+(pending?'Đang trả lời ô '+(pending.tileIndex+1):'Chọn một ô trên bảng ảnh để nhận câu hỏi.')+'</small>';
 else info.innerHTML='<strong>'+(allTeamsFinished?'ĐÃ HẾT LƯỢT':'CHỜ MC BẮT ĐẦU LƯỢT')+'</strong><small>Chỉ đội đang có lượt mới được chọn ô.</small>';
 if(pictureTimer)clearInterval(pictureTimer);pictureTimeoutRefreshSent=false;if(active)pictureTimer=setInterval(()=>{const left=Math.max(0,Math.ceil((Date.parse(active.startedAt)+active.durationSeconds*1000-Date.now())/1000)),el=$("#picturePlayerClock");if(el)el.textContent=pictureClock(left);if(left===0){if(window.PartyAudio&&!pictureTimeoutRefreshSent)PartyAudio.play("timeout");document.querySelectorAll(".picture-tile[data-picture-tile],[data-picture-result]").forEach(button=>button.disabled=true);document.querySelectorAll(".picture-question-overlay").forEach(overlay=>overlay.remove());if(!pictureTimeoutRefreshSent){pictureTimeoutRefreshSent=true;load(true).catch(()=>{});}}},250);
}
function showPictureQuestion(pending,teamName){
 const old=document.querySelector(".picture-question-overlay");if(old)old.remove();
 const overlay=document.createElement("div");overlay.className="picture-question-overlay";
 overlay.innerHTML='<div class="picture-question-modal"><div class="picture-question-heading">CÂU HỎI · Ô '+(pending.tileIndex+1)+'</div>'+pictureMedia(pending.question)+'<div class="picture-self-judge"><button class="btn picture-correct-btn" data-picture-result="true">✓ ĐÚNG</button><button class="btn picture-wrong-btn" data-picture-result="false">✕ SAI</button></div><button class="btn ghost picture-skip-btn" data-picture-skip type="button">BỎ QUA · KHÔNG KHÓA Ô</button></div>';
 document.body.appendChild(overlay);
}
document.addEventListener("click",async e=>{
 const skip=e.target.closest("[data-picture-skip]");if(skip&&!pictureActionBusy){pictureActionBusy=true;skip.disabled=true;try{const result=await pictureSend("skip-tile");document.querySelectorAll(".picture-question-overlay").forEach(x=>x.remove());const tile=document.querySelector('[data-picture-tile="'+result.tileIndex+'"]');if(tile){tile.disabled=false;tile.classList.remove("pending");tile.textContent=String(result.tileIndex+1);}await load(true).catch(()=>{});}catch(err){alert(err.message);await load(true).catch(()=>{});}finally{pictureActionBusy=false;}return;}
 const answer=e.target.closest("[data-picture-result]");if(answer&&!pictureActionBusy){
  pictureActionBusy=true;document.querySelectorAll("[data-picture-result]").forEach(x=>x.disabled=true);
  const correct=answer.dataset.pictureResult==="true";if(window.PartyAudio)PartyAudio.play(correct?"correct":"wrong");
  try{
   const result=await pictureSend("resolve-tile",{correct});
   document.querySelectorAll(".picture-question-overlay").forEach(x=>x.remove());
   const tile=document.querySelector('[data-picture-tile="'+result.tileIndex+'"]');
   if(tile){tile.disabled=true;tile.classList.toggle("revealed",correct);tile.classList.toggle("failed",!correct);tile.classList.remove("pending");tile.textContent=correct?"":"ĐÃ SAI";
    if(correct&&result.tileImage?.url){const img=document.createElement("img");img.className="picture-tile-image";img.alt="Mảnh ảnh đã mở";img.src=result.tileImage.url;tile.appendChild(img);}
   }
   const board=tile?.closest(".picture-team-board"),countLabel=board?.querySelector(".picture-board-head .muted");
   if(countLabel&&correct){const parts=countLabel.textContent.match(/(\d+)\/(\d+)/);if(parts)countLabel.textContent=(Number(parts[1])+1)+"/"+parts[2]+" MẢNH ĐÃ MỞ";}
   const score=document.querySelector('#playScores .play-score[data-team-index="'+result.teamIndex+'"] .team-score');if(score)score.textContent=String(result.score);
   if(result.turnCompleted)await load(true).catch(()=>{});
  }catch(err){alert(err.message);await load(true).catch(()=>{});}
  finally{pictureActionBusy=false;}
  return;
 }
 const tile=e.target.closest("[data-picture-tile]");if(!tile||tile.disabled||pictureActionBusy)return;pictureActionBusy=true;tile.disabled=true;
 if(window.PartyAudio)PartyAudio.play("click");const tileIndex=Number(tile.dataset.pictureTile),teamBoard=tile.closest(".picture-team-board"),teamName=teamBoard?.querySelector("h3")?.textContent||"ĐỘI ĐANG CHƠI";
 const teamIndex=Number(document.querySelector("#playScores .picture-team-active")?.dataset.teamIndex??-1);
 const pendingQuestion=window.currentPictureData?.pictureTeams?.[teamIndex]?.tiles?.[tileIndex]?.question;
 if(pendingQuestion)showPictureQuestion({tileIndex,question:pendingQuestion},{teamName});
 else {const loading=document.createElement("div");loading.className="picture-question-overlay";loading.innerHTML='<div class="picture-question-modal"><div class="picture-question-heading">ĐANG MỞ CÂU HỎI...</div><div class="picture-question-text">Vui lòng chờ trong giây lát</div></div>';document.body.appendChild(loading);}
 try{
  const result=await pictureSend("select-tile",{tileIndex});
  if(!pendingQuestion){document.querySelectorAll(".picture-question-overlay").forEach(x=>x.remove());showPictureQuestion(result.picturePending,{teamName});}
 }catch(err){document.querySelectorAll(".picture-question-overlay").forEach(x=>x.remove());alert(err.message);await load(true).catch(()=>{});}
 finally{pictureActionBusy=false;}
});
