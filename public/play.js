const $=s=>document.querySelector(s);
const gameId=location.pathname.split("/").filter(Boolean).pop();
const POLL_INTERVAL=1000;
let lastUpdated=null;
let requestInFlight=false;
let activeModalKey=null;
let dismissedModalKey=null;

function esc(s){
 return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function setConnection(online){
 const el=$("#connectionState");
 el.textContent=online?"ĐANG TRỰC TIẾP":"ĐANG KẾT NỐI LẠI";
 document.body.classList.toggle("connection-lost",!online);
}
async function load(){
 if(requestInFlight||document.hidden)return;
 requestInFlight=true;
 try{
  const r=await fetch(`/api/games/${gameId}/public`,{cache:"no-store"});
  if(!r.ok)throw new Error(r.status===404?"Không tìm thấy trò chơi.":"Không thể tải dữ liệu trò chơi.");
  const d=await r.json();
  setConnection(true);
  if(d.updated_at!==lastUpdated){lastUpdated=d.updated_at;render(d);}
 }catch(e){
  setConnection(false);
  if(!lastUpdated)$("#playName").textContent=e.message;
 }finally{requestInFlight=false;}
}
function content(item){
 if(!item)return "";
 if(item.type==="image")return `<img src="${esc(item.url)}" alt="Nội dung trò chơi">`;
 return `<div>${esc(item.text||"").replace(/\n/g,"<br>")}</div>`;
}
function updateAnimated(el,html){
 if(el.innerHTML===html)return;
 el.classList.add("content-switching");
 window.setTimeout(()=>{el.innerHTML=html;el.classList.remove("content-switching");},110);
}
function render(d){
 $("#playName").textContent=d.name;
 const scoreHTML=d.teams.map(t=>`<div class="play-score"><div class="team-name">${esc(t.name)}</div><div class="team-score">${t.score}</div></div>`).join("");
 if($("#playScores").innerHTML!==scoreHTML)$("#playScores").innerHTML=scoreHTML;

 const q=d.activeQuestion?d.questions.find(x=>x.number===d.activeQuestion):null;
 const isLive=!!(q&&q.questionVisible);
 const activeNumber=isLive?q.number:null;
 $("#boardStatus").textContent=isLive?`ĐANG CHIẾU Ô ${activeNumber} / 24`:"24 THỬ THÁCH";
 const tilesHTML=d.questions.map(item=>{
  const active=isLive&&item.number===activeNumber;
  const state=active?(item.answerVisible?"ĐANG CHIẾU ĐÁP ÁN":"ĐANG CHIẾU CÂU HỎI"):(item.used?"ĐÃ DÙNG":"BÍ MẬT");
  return `<div class="tile ${item.used?"used":""} ${active?"active":""}" ${active?'aria-current="true"':""}><span class="tile-number">${item.number}</span><span class="tile-state">${state}</span></div>`;
 }).join("");
 if($("#playTiles").innerHTML!==tilesHTML)$("#playTiles").innerHTML=tilesHTML;

 const modal=$("#reveal");
 if(!isLive){
  modal.classList.add("hidden");
  modal.removeAttribute("data-stage");
  activeModalKey=null;
  dismissedModalKey=null;
  document.body.classList.remove("has-active-question");
  return;
 }
 document.body.classList.add("has-active-question");
 const stage=q.answerVisible?"answer":"question";
 const modalKey=`${q.number}:${stage}`;
 const isNewContent=modalKey!==activeModalKey;
 activeModalKey=modalKey;
 $("#revealNumber").textContent=`Ô SỐ ${q.number}`;
 $("#revealStatus").textContent=q.answerVisible?"ĐÁP ÁN":"CÂU HỎI";
 modal.dataset.stage=stage;
 if(isNewContent){
  updateAnimated($("#revealQuestion"),content(q.question));
  updateAnimated($("#revealAnswer"),q.answerVisible?`<strong>ĐÁP ÁN</strong>${content(q.answer)}`:"");
  modal.classList.remove("hidden");
  dismissedModalKey=null;
 }else if(q.answerVisible){
  updateAnimated($("#revealAnswer"),`<strong>ĐÁP ÁN</strong>${content(q.answer)}`);
 }
 $("#revealAnswer").classList.toggle("hidden",!q.answerVisible);
 if(dismissedModalKey===modalKey)modal.classList.add("hidden");
}
function dismissModal(){
 if(activeModalKey)dismissedModalKey=activeModalKey;
 $("#reveal").classList.add("hidden");
}
document.addEventListener("click",e=>{if(e.target.closest("#closeReveal"))dismissModal();});
document.addEventListener("keydown",e=>{if(e.key==="Escape")dismissModal();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load();});
load();
setInterval(load,POLL_INTERVAL);

