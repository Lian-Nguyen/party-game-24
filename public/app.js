const $ = s => document.querySelector(s);
const state = { game: null, gameId: null, selected: null, editorTypes: {question:"text",answer:"text"}, pendingFiles: {}, previews: {}, hopeStarTeam: null, hopeStarQuestion: null };
const toast = (msg, bad=false) => { const el=$("#toast"); el.textContent=msg; el.style.background=bad?"#4a202d":"#183c3b"; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),3000); };
async function api(url, options={}) {
  const res=await fetch(url,{credentials:"same-origin",...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});
  const data=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error||"Có lỗi xảy ra.");
  return data;
}
const post=(url,body={})=>api(url,{method:"POST",body:JSON.stringify(body)});
const put=(url,body={})=>api(url,{method:"PUT",body:JSON.stringify(body)});
function showAdmin(){ $("#loginView").classList.add("hidden"); $("#adminView").classList.remove("hidden"); }
function showLogin(){ $("#adminView").classList.add("hidden"); $("#loginView").classList.remove("hidden"); }
async function boot(){
  try { await api("/api/auth/me"); showAdmin(); await loadGames(); }
  catch { showLogin(); }
}
$("#loginForm").addEventListener("submit",async e=>{e.preventDefault();const fd=new FormData(e.target);try{await post("/api/auth/login",{username:fd.get("username"),password:fd.get("password")});showAdmin();await loadGames();}catch(err){toast(err.message,true);}});
$("#logoutBtn").onclick=async()=>{await post("/api/auth/logout");showLogin();};
async function loadGames(){
  try{const games=await api("/api/games");$("#editor").classList.add("hidden");$("#gameList").classList.remove("hidden");
  $("#gameList").innerHTML=games.map(g=>`<article class="game-card"><p class="eyebrow">SAVED GAME</p><h3>${esc(g.name)}</h3><p class="muted tiny">Cập nhật: ${new Date(g.updated_at).toLocaleString("vi-VN")}</p><div class="actions"><button class="btn primary" data-open="${g.id}">Mở quản lý</button><button class="btn" data-duplicate="${g.id}">Nhân bản</button><button class="btn" data-delete="${g.id}">Xóa</button></div></article>`).join("")||'<p class="muted">Chưa có trò chơi. Hãy tạo bộ câu hỏi đầu tiên.</p>';
  document.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>openGame(b.dataset.open));
  document.querySelectorAll("[data-duplicate]").forEach(b=>b.onclick=()=>duplicate(b.dataset.duplicate));
  document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteGame(b.dataset.delete));
  }catch(e){toast(e.message,true);}
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("#createGame").onclick=async()=>{const name=prompt("Tên bộ trò chơi:","Party Game mới");if(name===null)return;const choice=prompt("Chọn chế độ:\\n1 - Party Game 24 (bảng 24 ô)\\n2 - Đoán hình bí ẩn (15 ô/đội)","1");if(choice===null)return;const mode=choice.trim()==="2"?"picture":"classic";try{const g=await post("/api/games",{name,mode});if(mode==="picture")location.href=`/picture-admin/${g.id}`;else await openGame(g.id);}catch(e){toast(e.message,true);}};
async function openGame(id){
  try{const g=await api(`/api/games/${id}/admin`);if(g.data.gameMode==="picture"){location.href=`/picture-admin/${id}`;return;}state.game=g.data;state.gameId=id;state.selected=null;
    $("#gameList").classList.add("hidden");$("#editor").classList.remove("hidden");renderEditor();window.PartyMcMusic?.init(id);
  }catch(e){toast(e.message,true);}
}

// Tải lại trạng thái trò chơi sau mỗi thao tác MC (chấm điểm, chuyển điểm, khóa ô...).
async function refreshGame(){
  if(!state.gameId) return;
  const g=await api(`/api/games/${state.gameId}/admin`);
  if(g.data.gameMode==="picture") return;
  state.game=g.data;
  renderEditor();
}
function renderEditor(){
  const d=state.game;$("#gameName").value=d.name;$("#gameTitle").textContent=d.name;
  $("#teamsEditor").innerHTML=d.teams.map((t,i)=>`<label class="team-editor-row"><span>ĐỘI ${i+1}</span><div class="team-editor-fields"><input data-team-input="${i}" value="${esc(t.name)}" maxlength="40" aria-label="Tên đội ${i+1}">${d.teams.length>2?`<button type="button" class="btn ghost team-remove" data-remove-team="${i}" aria-label="Xóa đội ${i+1}">×</button>`:""}</div></label>`).join("");
  $("#addTeam").disabled=d.teams.length>=8;
  document.querySelectorAll("[data-remove-team]").forEach(b=>b.onclick=()=>{syncTeamNames();const i=Number(b.dataset.removeTeam);if(state.game.teams.length<=2)return;state.game.teams.splice(i,1);state.game.questions.forEach(q=>{if(q.scoreRule?.mode==="subtract"&&Number.isInteger(q.scoreRule.targetTeam)){if(q.scoreRule.targetTeam===i)q.scoreRule.targetTeam=Math.min(i,state.game.teams.length-1);else if(q.scoreRule.targetTeam>i)q.scoreRule.targetTeam--;}});state.game.scoreHistory=(state.game.scoreHistory||[]).filter(h=>h.team!==i).map(h=>({...h,team:h.team>i?h.team-1:h.team,teamName:state.game.teams[h.team>i?h.team-1:h.team]?.name||h.teamName}));renderEditor();});

  $("#tiles").innerHTML=d.questions.map(q=>`<button class="tile ${q.used?"used":""} ${state.selected===q.number?"selected":""}" data-tile="${q.number}">${q.number}<span class="tile-state">${q.used?"ĐÃ DÙNG":"CHƯA MỞ"}</span></button>`).join("");
  document.querySelectorAll("[data-tile]").forEach(b=>b.onclick=()=>editTile(Number(b.dataset.tile)));
  renderScores();
}
function syncTeamNames(){document.querySelectorAll("[data-team-input]").forEach(input=>{const team=state.game.teams[Number(input.dataset.teamInput)];if(team)team.name=input.value.trim()||team.name;});}
$("#addTeam").onclick=()=>{syncTeamNames();if(state.game.teams.length>=8)return toast("Tối đa 8 đội.",true);state.game.teams.push({name:`Đội ${state.game.teams.length+1}`,score:0});renderEditor();};


function editTile(n){
  state.selected=n;const q=state.game.questions[n-1];$("#questionEditor").classList.remove("hidden");$("#tileHeading").textContent=`Ô số ${n}`;
  for(const k of ["question","answer"]){state.editorTypes[k]=q[k].type;state.pendingFiles[k]=null;state.previews[k]=null;
    $(`#${k}Text`).value=q[k].type==="text"?q[k].text||"":"";
    $(`#${k}Text`).classList.toggle("hidden",q[k].type!=="text");
    $(`#${k}ImageArea`).classList.toggle("hidden",q[k].type!=="image");
    const img=$( `#${k}Preview` );if(q[k].type==="image"&&q[k].url){img.src=q[k].url;img.classList.remove("hidden");}else img.classList.add("hidden");
    document.querySelectorAll(`[data-kind="${k}"]`).forEach(b=>b.classList.toggle("active",b.dataset.type===q[k].type));
  }
  const hasContent = item => item?.type === "image" ? !!item.url : !!String(item?.text || "").trim();
  $("#playMode").value=q.playMode||((hasContent(q.question)||hasContent(q.answer))?"qa":"score");
  $(".qa-grid").classList.toggle("hidden",$("#playMode").value!=="qa");
  const rule=q.scoreRule||{mode:"add",points:20};
  $("#scoreRule").value=rule.mode==="subtract-highest"?"subtract-highest":rule.mode==="subtract-only"?"subtract-only":(rule.mode==="subtract"||rule.mode==="subtract-transfer"?"subtract-transfer":"add");
  $("#scorePoints").value=rule.points||20;
  $("#scoreRule").disabled=$("#playMode").value==="missed";
  $("#scorePoints").disabled=$("#playMode").value==="missed";
  $("#tiles").querySelectorAll(".tile").forEach(b=>b.classList.toggle("selected",Number(b.dataset.tile)===n));
  $("#questionEditor").scrollIntoView({behavior:"smooth",block:"start"});
}
$("#playMode").onchange=()=>{
  const mode=$("#playMode").value;
  $(".qa-grid").classList.toggle("hidden",mode!=="qa");
  $("#scoreRule").disabled=mode==="missed";$("#scorePoints").disabled=mode==="missed";
};
$("#scoreRule").onchange=()=>{};
document.querySelectorAll(".type-switch button").forEach(b=>b.onclick=()=>{
  const k=b.dataset.kind,t=b.dataset.type;state.editorTypes[k]=t;
  document.querySelectorAll(`[data-kind="${k}"]`).forEach(x=>x.classList.toggle("active",x===b));
  $(`#${k}Text`).classList.toggle("hidden",t!=="text");$(`#${k}ImageArea`).classList.toggle("hidden",t!=="image");
});
for(const k of ["question","answer"]){$(`#${k}File`).onchange=e=>{
  const file=e.target.files[0];if(!file)return;if(file.size>8*1024*1024){toast("Ảnh tối đa 8 MB.",true);e.target.value="";return;}
  state.pendingFiles[k]=file;const url=URL.createObjectURL(file);state.previews[k]=url;$(`#${k}Preview`).src=url;$(`#${k}Preview`).classList.remove("hidden");
};}
async function fileToData(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});}
async function uploadPending(k){
  const f=state.pendingFiles[k];if(!f)return null;
  const result=await post(`/api/games/${state.gameId}/image`,{dataUrl:await fileToData(f),label:`${state.selected}-${k}`});
  return result;
}
$("#saveTile").onclick=async()=>{
  const q=state.game.questions[state.selected-1];
  try{
    q.playMode=$("#playMode").value;
    if(q.playMode==="qa"){
      for(const k of ["question","answer"]){
        if(state.editorTypes[k]==="text")q[k]={type:"text",text:$(`#${k}Text`).value};
        else if(state.pendingFiles[k]){const up=await uploadPending(k);q[k]={type:"image",url:up.url,path:up.path};}
        else if(q[k].type!=="image"||!q[k].url)throw new Error(`Vui lòng chọn ảnh cho ${k==="question"?"câu hỏi":"đáp án"}.`);
        const hasContent=q[k].type==="image"?!!q[k].url:!!String(q[k].text||"").trim();
        if(!hasContent)throw new Error(`Vui lòng nhập ${k==="question"?"câu hỏi":"đáp án"}.`);
      }
    }
    const mode=$("#playMode").value==="missed"?"add":$("#scoreRule").value;
    q.scoreRule={mode, target:"selected", points:Math.max(1,Math.min(1000,Math.round(Number($("#scorePoints").value)||20)))};
    await saveGame();state.pendingFiles={};toast(`Đã lưu ô ${state.selected}.`);renderEditor();editTile(state.selected);
  }catch(e){toast(e.message,true);}
};
$("#closeQuestion").onclick=()=>$("#questionEditor").classList.add("hidden");
async function controlTile(action){
  if(!state.selected)return;
  try{await post(`/api/games/${state.gameId}/control`,{number:state.selected,action});await refreshGame();editTile(state.selected);toast("Đã cập nhật trạng thái ô.");}
  catch(e){toast(e.message,true);}
}
$("#showQuestion").onclick=()=>controlTile("show-question");
$("#showAnswer").onclick=()=>controlTile("show-answer");
$("#hideQuestion").onclick=()=>controlTile("close");
$("#markUsed").onclick=()=>controlTile("mark-used");
async function saveGame(){
  state.game.name=$("#gameName").value.trim()||"Party Game 24";
  document.querySelectorAll("[data-team-input]").forEach(i=>state.game.teams[Number(i.dataset.teamInput)].name=i.value.trim()||`Đội ${Number(i.dataset.teamInput)+1}`);
  if(state.game.teams.length<2||state.game.teams.length>8)throw new Error("Mỗi trò chơi cần từ 2 đến 8 đội.");
  await put(`/api/games/${state.gameId}`,{data:state.game});$("#saveStatus").textContent=`Đã lưu ${new Date().toLocaleTimeString("vi-VN")}`;
}
$("#saveAll").onclick=async()=>{try{await saveGame();renderEditor();toast("Đã lưu toàn bộ trò chơi.");}catch(e){toast(e.message,true);}};
$("#backList").onclick=loadGames;
$("#copyLink").onclick=async()=>{const url=`${location.origin}/play/${state.gameId}`;try{await navigator.clipboard.writeText(url);toast("Đã copy link người chơi.");}catch{prompt("Copy link này:",url);}};
async function duplicate(id){const name=prompt("Tên bản sao:");if(name===null)return;try{const g=await post(`/api/games/${id}/duplicate`,{name});toast("Đã nhân bản trò chơi.");await openGame(g.id);}catch(e){toast(e.message,true);}}
async function deleteGame(id){if(!confirm("Xóa trò chơi này? Thao tác không thể hoàn tác."))return;try{await api(`/api/games/${id}`,{method:"DELETE"});toast("Đã xóa trò chơi.");loadGames();}catch(e){toast(e.message,true);}}
$("#newRound").onclick=async()=>{if(!confirm("Bắt đầu ván mới? Điểm và trạng thái ô sẽ được đặt lại, kết quả ván trước được lưu."))return;try{await post(`/api/games/${state.gameId}/new-round`);await openGame(state.gameId);toast("Đã bắt đầu ván mới.");}catch(e){toast(e.message,true);}};
function renderScores(){
 const d=state.game;
 const active=d.activeQuestion?d.questions[d.activeQuestion-1]:null;
 const activeReady=!!(active&&active.questionVisible&&!active.scoreAwarded);
 if(activeReady){
   const rule=active.scoreRule||{mode:"add",points:20};
   const mode=rule.mode==="subtract-highest"?"subtract-highest":rule.mode==="subtract-only"?"subtract-only":(rule.mode==="subtract"||rule.mode==="subtract-transfer"?"subtract-transfer":"add");
   const points=Math.max(1,Number(rule.points)||20);
   if(state.hopeStarQuestion!==active.number){state.hopeStarQuestion=active.number;state.hopeStarTeam=null;}
   if(state.hopeStarTeam!==null && (d.teams[state.hopeStarTeam]?.hopeStarUsed || !d.teams[state.hopeStarTeam])) state.hopeStarTeam=null;
   const starControls=`<div class="active-team-awards hope-star-controls">${d.teams.map((t,i)=>`<button type="button" class="btn ${state.hopeStarTeam===i?"primary":"ghost"}" data-star-toggle="${i}" ${t.hopeStarUsed?"disabled":""}>${t.hopeStarUsed?"⭐ Đã dùng":state.hopeStarTeam===i?"⭐ Đang bật · "+esc(t.name):"☆ Ngôi sao · "+esc(t.name)}</button>`).join("")}</div><p class="muted tiny">MC chọn đội kích hoạt ngôi sao trước khi xác nhận điểm. Đúng: x2 điểm · Sai: x2 điểm bị trừ.</p>`;
   const ready=active.playMode!=="qa"||active.answerVisible;
   if(active.playMode==="missed"){
     $("#activeAward").innerHTML=`<div class="active-award-card"><strong>Ô ${active.number} · LOẠI NỘI DUNG: MẤT LƯỢT</strong><p>Không cộng điểm và không trừ điểm cho bất kỳ đội nào.</p><button class="btn danger" data-missed="${active.number}">Xác nhận mất lượt · khóa ô</button></div>`;
   }else{
     let controls="";
     if(ready&&mode==="add") controls=`${starControls}<div class="active-team-awards">${d.teams.map((t,i)=>{const value=points*(state.hopeStarTeam===i?2:1);return `<button class="btn primary" data-award="${i}" data-number="${active.number}">${state.hopeStarTeam===i?"⭐ ":""}Cộng ${value} · ${esc(t.name)}</button>`;}).join("")}</div>`;
     else if(ready&&mode==="subtract-highest") controls=`${starControls}<div class="penalty-pick"><p><strong>Đội có điểm cao nhất sẽ bị trừ ${points} điểm. Nếu bằng điểm cao nhất, tất cả các đội đó đều bị trừ.</strong></p><button class="btn danger" data-highest-penalty="${active.number}">Xác nhận trừ đội điểm cao nhất</button></div>`;
     else if(ready&&mode==="subtract-transfer") controls=`${starControls}<div class="penalty-pick"><p><strong>Chọn đội bị trừ điểm và đội nhận điểm:</strong></p><div class="active-team-awards">${d.teams.map((t,i)=>`<button class="btn danger" data-penalty="${i}" data-number="${active.number}">${state.hopeStarTeam===i?"⭐ Trừ "+(points*2):"Trừ "+points} · ${esc(t.name)}`).join("")}</div></div>`;
     else if(ready&&mode==="subtract-only") controls=`${starControls}<div class="penalty-pick"><p><strong>Chọn đội bị trừ điểm:</strong></p><div class="active-team-awards">${d.teams.map((t,i)=>`<button class="btn danger" data-deduct="${i}" data-number="${active.number}">${state.hopeStarTeam===i?"⭐ Trừ "+(points*2):"Trừ "+points} · ${esc(t.name)}`).join("")}</div></div>`;
     $("#activeAward").innerHTML=`<div class="active-award-card"><div><strong>Ô ĐANG CHỜ MC CHẤM ĐIỂM · Ô ${active.number}</strong><p>${active.playMode==="score"?"Ô chỉ tính điểm":(active.answerVisible?"Đáp án đã hiển thị":"Chờ MC hiển thị đáp án")} · ${mode==="add"?`Cộng ${points} điểm cho đội được chọn (có thể x2 bằng Ngôi sao)`:mode==="subtract-highest"?`Tự động trừ điểm đội cao nhất; nếu bằng điểm, trừ tất cả (có thể x2 bằng Ngôi sao)`:mode==="subtract-transfer"?`Đội được chọn sẽ bị trừ điểm và chuyển cho đội nhận (có thể x2 bằng Ngôi sao)`:`Đội được chọn sẽ bị trừ điểm (có thể x2 bằng Ngôi sao)`}</p></div>${ready?controls:'<span class="muted tiny">Chưa thể chấm điểm · MC cần hiển thị đáp án trước</span>'}</div>`;
   }
 }else { state.hopeStarTeam=null; state.hopeStarQuestion=null; $("#activeAward").innerHTML='<p class="muted tiny">Chưa có ô nào đang chờ MC xác nhận tính điểm.</p>'; }
 $("#scoreControls").innerHTML=d.teams.map((t,i)=>`<div class="score-team"><strong>${esc(t.name)} ${t.hopeStarUsed?"· ⭐ Đã dùng":"· ☆ Còn ngôi sao"}</strong><div class="score">${t.score}</div><div class="actions"><button class="btn" data-score="${i}" data-delta="20">+20</button><button class="btn" data-score="${i}" data-delta="-10">−10</button><button class="btn" data-score="${i}" data-delta="10">+10</button></div></div>`).join("");
 document.querySelectorAll("[data-star-toggle]").forEach(b=>b.onclick=()=>{const team=Number(b.dataset.starToggle);state.hopeStarTeam=state.hopeStarTeam===team?null:team;renderScores();});
 document.querySelectorAll("[data-award]").forEach(b=>b.onclick=async()=>{
   const number=Number(b.dataset.number),team=Number(b.dataset.award),base=Math.max(1,Number(active.scoreRule?.points)||20),useHopeStar=state.hopeStarTeam===team,points=base*(useHopeStar?2:1);
   if(!confirm(`${useHopeStar?"⭐ DÙNG NGÔI SAO HY VỌNG · ":""}Cộng ${points} điểm cho ${d.teams[team].name} tại ô ${number}?`))return;
   b.disabled=true;try{await post(`/api/games/${state.gameId}/award`,{number,team,useHopeStar});state.hopeStarTeam=null;await refreshGame();toast("Đã cộng điểm.");}catch(e){toast(e.message,true);await refreshGame();}
 });
 document.querySelectorAll("[data-highest-penalty]").forEach(b=>b.onclick=async()=>{
   const number=Number(b.dataset.highestPenalty),highest=Math.max(...d.teams.map(t=>Number(t.score)||0));
   const top=d.teams.map((t,i)=>({t,i})).filter(x=>(Number(x.t.score)||0)===highest);
   const base=Math.max(1,Number(active.scoreRule?.points)||20),starIndex=state.hopeStarTeam;
   const targets=top.map(x=>`${x.t.name}: ${base*(starIndex===x.i?2:1)} điểm`).join("\n");
   if(!confirm(`Trừ điểm các đội đang có điểm cao nhất?\n\n${targets}`))return;
   b.disabled=true;
   try{await post(`/api/games/${state.gameId}/award`,{number,team:starIndex,useHopeStar:starIndex!==null});state.hopeStarTeam=null;await refreshGame();toast("Đã trừ điểm đội có điểm cao nhất.");}
   catch(e){toast(e.message,true);await refreshGame();}
 });
 document.querySelectorAll("[data-penalty]").forEach(b=>b.onclick=()=>{
   const team=Number(b.dataset.penalty),number=Number(b.dataset.number),base=Math.max(1,Number(active.scoreRule?.points)||20),useHopeStar=state.hopeStarTeam===team,points=base*(useHopeStar?2:1);
   const wrap=b.closest(".active-award-card");
   const options=d.teams.map((t,i)=>i!==team?`<option value="${i}">${esc(t.name)}</option>`:"").join("");
   wrap.querySelector(".penalty-pick").innerHTML=`<p><strong>Đội bạn sẽ bị trừ điểm và cộng điểm vào đội bạn chỉ định:</strong></p><select id="recipientTeamSelect">${options}</select><button class="btn primary" id="confirmTransfer" type="button">Xác nhận chuyển điểm</button>`;
   wrap.querySelector("#confirmTransfer").onclick=async()=>{
     const recipientTeam=Number(wrap.querySelector("#recipientTeamSelect").value);
     if(!confirm(`${useHopeStar?"⭐ DÙNG NGÔI SAO HY VỌNG · ":""}Chuyển ${points} điểm từ ${d.teams[team].name} sang ${d.teams[recipientTeam].name}?`))return;
     wrap.querySelector("#confirmTransfer").disabled=true;
     try{await post(`/api/games/${state.gameId}/award`,{number,team,recipientTeam,useHopeStar});state.hopeStarTeam=null;await refreshGame();toast("Đã chuyển điểm giữa hai đội.");}
     catch(e){toast(e.message,true);await refreshGame();}
   };
 });
 document.querySelectorAll("[data-deduct]").forEach(b=>b.onclick=async()=>{
   const number=Number(b.dataset.number),team=Number(b.dataset.deduct),base=Math.max(1,Number(active.scoreRule?.points)||20),useHopeStar=state.hopeStarTeam===team,points=base*(useHopeStar?2:1);
   if(!confirm(`${useHopeStar?"⭐ DÙNG NGÔI SAO HY VỌNG · ":""}Trừ ${points} điểm của ${d.teams[team].name} tại ô ${number}? Không đội nào nhận số điểm này.`))return;
   b.disabled=true;try{await post(`/api/games/${state.gameId}/award`,{number,team,useHopeStar});state.hopeStarTeam=null;await refreshGame();toast("Đã trừ điểm đội được chọn.");}catch(e){toast(e.message,true);await refreshGame();}
 });
 document.querySelectorAll("[data-missed]").forEach(b=>b.onclick=async()=>{
   const number=Number(b.dataset.missed);
   if(!confirm(`Xác nhận MẤT LƯỢT tại ô ${number}? Ô sẽ bị khóa, không đội nào được cộng hoặc trừ điểm.`))return;
   b.disabled=true;try{await post(`/api/games/${state.gameId}/control`,{number,action:"mark-missed-turn"});await refreshGame();toast("Đã xác nhận mất lượt · 0 điểm.");}catch(e){toast(e.message,true);await refreshGame();}
 });
 document.querySelectorAll("[data-score]").forEach(b=>b.onclick=async()=>{
   const i=Number(b.dataset.score),delta=Number(b.dataset.delta);
   if(!confirm(`Xác nhận ${delta>0?"cộng":"trừ"} ${Math.abs(delta)} điểm ${delta>0?"cho":"của"} ${d.teams[i].name}?`))return;
   try{await post(`/api/games/${state.gameId}/score`,{team:i,delta,reason:"MC điều chỉnh điểm"});await refreshGame();toast("Đã cập nhật điểm.");}catch(e){toast(e.message,true);}
 });
 const sorted=d.teams.map((t,i)=>({...t,index:i})).sort((x,y)=>y.score-x.score);
 $("#finalRanking").innerHTML=`<div class="ranking-heading"><strong>${d.finishedAt?"🏆 KẾT QUẢ CHUNG CUỘC":"BẢNG XẾP HẠNG HIỆN TẠI"}</strong>${d.finishedAt?`<span class="muted tiny">Kết thúc: ${new Date(d.finishedAt).toLocaleString("vi-VN")}</span>`:""}</div>${sorted.map((t,i)=>`<div class="ranking-row ${i===0?"winner":""}"><span>${i===0?"🥇":i===1?"🥈":i===2?"🥉":`#${i+1}`} · ${esc(t.name)}</span><strong>${t.score} điểm</strong></div>`).join("")}`;
 $("#history").innerHTML=(d.scoreHistory||[]).slice().reverse().map(h=>`<div class="history-row"><span><b>${esc(h.actor||"MC/Admin")}</b> · ${esc(h.teamName)} · ${esc(h.reason)} <small>${h.questionNumber?`· Ô ${h.questionNumber} · `:""}${new Date(h.at).toLocaleString("vi-VN")}</small></span><b style="color:${h.delta>0?"var(--cyan)":"var(--red)"}">${h.delta>0?"+":""}${h.delta}</b></div>`).join("")||'<p class="muted tiny">Chưa có lịch sử điểm.</p>';
}
$("#undoScore").onclick=async()=>{const last=state.game.scoreHistory?.[state.game.scoreHistory.length-1];if(!last)return toast("Chưa có thao tác điểm để hoàn tác.",true);if(!confirm(`Hoàn tác thao tác gần nhất?\\n\\n${last.reason} (${last.delta>0?"+":""}${last.delta} điểm)`))return;try{await post(`/api/games/${state.gameId}/undo-score`);await refreshGame();toast("Đã hoàn tác và khôi phục ô nếu đây là điểm của một câu hỏi.");}catch(e){toast(e.message,true);}};
$("#refreshLive").onclick=async()=>{try{await refreshGame();toast("Đã cập nhật trạng thái trực tiếp.");}catch(e){toast(e.message,true);}};
$("#finishGame").onclick=async()=>{const sorted=state.game.teams.slice().sort((x,y)=>y.score-x.score);const winner=sorted[0];if(!confirm(`Kết thúc trò chơi và chốt bảng xếp hạng?\\n\\nĐội dẫn đầu hiện tại: ${winner.name} · ${winner.score} điểm.\\n\\nBạn vẫn có thể bắt đầu ván mới sau khi chốt.`))return;try{await post(`/api/games/${state.gameId}/finish`);await refreshGame();toast("Đã kết thúc trò chơi và lưu bảng xếp hạng.");}catch(e){toast(e.message,true);}};
$("#exportBtn").onclick=()=>{location.href=`/api/games/${state.gameId}/export`;};
$("#importFile").onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!confirm("Khôi phục từ file JSON và ghi đè toàn bộ dữ liệu trò chơi hiện tại?")){e.target.value="";return;}try{const backup=JSON.parse(await f.text());await post(`/api/games/${state.gameId}/import`,{backup});await openGame(state.gameId);toast("Đã khôi phục dữ liệu và ảnh.");}catch(err){toast(err.message,true);}e.target.value="";};
let livePollInFlight=false;
async function pollLiveAdminState(){
 if(livePollInFlight||!state.gameId||$("#editor").classList.contains("hidden"))return;
 livePollInFlight=true;
 try{
  const latest=await api(`/api/games/${state.gameId}/admin`),live=latest.data;
  if(!state.game)return;
  state.game.activeQuestion=live.activeQuestion;
  state.game.teams=state.game.teams.map((team,i)=>({...team,score:live.teams[i]?.score??team.score}));
  state.game.questions.forEach((q,i)=>{
   const remote=live.questions[i];if(!remote)return;
   q.used=remote.used;q.questionVisible=remote.questionVisible;q.answerVisible=remote.answerVisible;q.scoreAwarded=remote.scoreAwarded;
  });
  state.game.scoreHistory=live.scoreHistory||[];
  state.game.musicControl=live.musicControl||state.game.musicControl;
  state.game.finishedAt=live.finishedAt||null;
  state.game.finalRanking=live.finalRanking||null;
  // Không dựng lại khu vực chấm điểm khi MC đang chọn đội nhận điểm chuyển.
  // Nếu renderScores chạy trong bước này, dropdown và nút xác nhận sẽ bị xóa mỗi 2 giây.
  if(!document.querySelector("#recipientTeamSelect")) renderScores();
 }catch(e){/* Keep the admin console usable during temporary network interruptions. */}
 finally{livePollInFlight=false;}
}
setInterval(pollLiveAdminState,2000);

boot();
