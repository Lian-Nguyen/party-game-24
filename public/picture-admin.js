const $=s=>document.querySelector(s),id=location.pathname.split("/").pop();
let game=null,polling=false,timer=null,savingSetup=false;
async function api(url,options={}){const r=await fetch(url,{credentials:"same-origin",...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Có lỗi xảy ra.");return d;}
const post=(url,body={})=>api(url,{method:"POST",body:JSON.stringify(body)});
function toast(s){const el=$("#status");el.textContent=s;el.dataset.state=s.startsWith("✓")?"success":s.startsWith("Không lưu được")?"error":s.startsWith("Đang")?"loading":"info";el.classList.toggle("is-visible",!!s);}
function fmt(s){return Math.floor(s/60).toString().padStart(2,"0")+":"+(s%60).toString().padStart(2,"0");}
let lastUpdated=null;
async function load(){const row=await api("/api/games/"+id+"/admin");game=row.data;lastUpdated=row.updated_at;if(game.gameMode!=="picture")throw Error("Đây không phải trò chơi Đoán hình.");const count=Number(game.pictureTileCount)||15;game.pictureTeams=Array.from({length:game.teams.length},(_,i)=>{const p=game.pictureTeams?.[i]||{};return {...p,imageTiles:Array.isArray(p.imageTiles)?p.imageTiles:Array(count).fill(null),tiles:Array.from({length:count},(_,n)=>p.tiles?.[n]||({question:{type:"text",text:""},points:10,used:false,revealed:false}))};});render();}
async function fileData(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});}
async function uploadImageTiles(file,teamIndex,count){
 if(file.size>8*1024*1024)throw Error("Ảnh tối đa 8 MB.");
 const columns=Math.min(5,count),rows=Math.ceil(count/columns),bitmap=await createImageBitmap(file),aspectRatio=bitmap.width/bitmap.height;
 const sw=bitmap.width,sh=bitmap.height,th=sh/rows,tiles=[];
 for(let n=0;n<count;n++){
  const row=Math.floor(n/columns),col=n%columns,rowCount=Math.min(columns,count-row*columns),left=Math.round(sw*col/rowCount),right=Math.round(sw*(col+1)/rowCount),top=Math.round(sh*row/rows),bottom=Math.round(sh*(row+1)/rows),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,right-left);canvas.height=Math.max(1,bottom-top);
  canvas.getContext("2d").drawImage(bitmap,left,top,right-left,bottom-top,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.92));if(!blob)throw Error("Không thể xử lý ảnh.");
  const uploaded=await post("/api/games/"+id+"/image",{dataUrl:await fileData(blob),label:"mystery-team-"+(teamIndex+1)+"-tile-"+(n+1)});tiles.push(uploaded);
 }
 bitmap.close();return {tiles,aspectRatio};
}
document.addEventListener("change",e=>{const select=e.target.closest("[data-media-type]");if(!select)return;const {team,tile}=select.dataset,kind=select.dataset.mediaType,image=select.value==="image";const text=$('[data-media-text="'+kind+'"][data-team="'+team+'"][data-tile="'+tile+'"]');const file=$('[data-media-file="'+kind+'"][data-team="'+team+'"][data-tile="'+tile+'"]');if(text)text.hidden=image;if(file)file.hidden=!image;});
document.addEventListener("change",e=>{const input=e.target.closest("[data-media-file]");if(!input||!input.files[0])return;if(input.files[0].size>8*1024*1024){input.value="";toast("Ảnh tối đa 8 MB.");}});
function mediaField(i,n,kind,item){
 const image=item?.type==="image",value=image?(item.url||""):(typeof item==="string"?item:(item?.text||""));
 return '<div class="picture-media-field"><label>'+ (kind==="question"?"Câu hỏi":"Đáp án")+
 '<select data-media-type="'+kind+'" data-team="'+i+'" data-tile="'+n+'"><option value="text" '+(!image?"selected":"")+'>Chữ</option><option value="image" '+(image?"selected":"")+'>Ảnh</option></select></label>'+
 '<textarea data-media-text="'+kind+'" data-team="'+i+'" data-tile="'+n+'" rows="2" '+(image?"hidden":"")+' placeholder="Nhập '+(kind==="question"?"câu hỏi":"đáp án")+'">'+(!image?esc(value):"")+'</textarea>'+
 '<input data-media-file="'+kind+'" data-team="'+i+'" data-tile="'+n+'" type="file" accept="image/png,image/jpeg,image/webp" '+(image?"":"hidden")+'>'+
 (image?'<img class="picture-media-preview" src="'+esc(value)+'" alt="Ảnh '+kind+'"><input type="hidden" data-media-url="'+kind+'" data-team="'+i+'" data-tile="'+n+'" value="'+esc(value)+'">':"")+
 '</div>';
}
function mediaDisplay(item){
 if(!item)return '<span class="muted">Chưa thiết lập</span>';
 if(typeof item==="string")return '<p class="picture-mc-question">'+esc(item)+'</p>';
 return item.type==="image"&&item.url?'<img class="picture-media-preview" src="'+esc(item.url)+'" alt="Nội dung">':'<p class="picture-mc-question">'+esc(item.text||"Chưa thiết lập")+'</p>';
}
function render(){
 $("#gameName").textContent=game.name;
 $("#gameNameInput").value=game.name||"Đoán hình bí ẩn";
 const tileCount=game.pictureTileCount||15;$("#tileCount").value=String(tileCount);$("#secretPicturePoints").value=String(game.secretPicturePoints||50);
 $("#teamSetup").innerHTML=game.teams.map((t,i)=>{const p=game.pictureTeams[i]||{};return '<article class="picture-team-config"><div class="picture-team-head"><h3>ĐỘI '+(i+1)+'</h3><span class="muted tiny">'+tileCount+' ô ảnh</span></div><label>Tên đội<input data-name="'+i+'" value="'+esc(t.name)+'" maxlength="40"></label><label>Thời gian (giây)<input data-duration="'+i+'" type="number" min="15" max="3600" value="'+(p.durationSeconds||60)+'"></label><label>Ảnh bí mật<input data-image="'+i+'" type="file" accept="image/png,image/jpeg,image/webp"></label><div class="picture-question-config"><h4>Câu hỏi cho '+tileCount+' ô</h4><div class="picture-question-list">'+Array.from({length:tileCount},(_,n)=>{const tile=p.tiles?.[n]||{};return '<article class="picture-question-card"><b>Ô '+(n+1)+'</b><label>Điểm khi trả lời đúng<input data-points="' +i+ '" data-tile="' +n+ '" type="number" min="1" max="1000" step="1" value="' +(Number(tile.points)||10)+ '" ></label>'+mediaField(i,n,"question",tile.question)+'</article>';}).join('')+'</div></div>'+'</article>';}).join("");
 $("#addTeam").disabled=game.teams.length>=8;
 const turn=game.pictureTurn||{nextTeamIndex:0,activeTurn:null,pendingTile:null,completed:false},active=turn.activeTurn,team=active?game.teams[active.teamIndex]:null;
 const currentTeamTiles=game.pictureTeams?.[turn.nextTeamIndex]?.tiles||[];
 const canAdvanceTeam=!active&&(!!turn.teamFinished||(currentTeamTiles.length>0&&currentTeamTiles.every(tile=>tile.used)));
 $("#turnTitle").textContent=active?"ĐANG CHƠI · "+team.name:turn.completed?"TẤT CẢ ĐỘI ĐÃ HOÀN THÀNH":"CHỜ LƯỢT · "+(game.teams[turn.nextTeamIndex]?.name||"Đã hết đội");
 if(active){const left=Math.max(0,Math.ceil((Date.parse(active.startedAt)+active.durationSeconds*1000-Date.now())/1000));$("#turnDescription").innerHTML='Đồng hồ còn <strong id="countdown">'+fmt(left)+'</strong> · '+left+" giây";}else $("#turnDescription").textContent="Thời gian chỉ chạy khi MC bắt đầu lượt của đội.";
 $("#turnActions").innerHTML=turn.completed?(turn.scoresRevealed?'<strong class="muted tiny">Đã công bố đội chiến thắng cho người chơi</strong>':'<button id="revealScores" class="btn primary">🏆 Hiển thị đội chiến thắng</button>'):'<div class="picture-turn-buttons">'+(active?'<button id="endTurn" class="btn danger">Kết thúc lượt</button>':'<button id="startTurn" class="btn primary">▶ Bắt đầu lượt '+esc(game.teams[turn.nextTeamIndex]?.name||"")+'</button>')+'<button id="nextTeam" class="btn '+(active?'danger':'secondary')+'">Chuyển sang đội tiếp theo →</button></div>';
 const pendingSetup=active&&turn.pendingTile!==null&&turn.pendingTile!==undefined?game.pictureTeams?.[active.teamIndex]?.tiles?.[turn.pendingTile]:null;
 $("#pendingControl").innerHTML=pendingSetup?'<div class="picture-pending"><h3>'+esc(team.name)+' đang trả lời ô số '+(turn.pendingTile+1)+'</h3><h4>CÂU HỎI</h4>'+mediaDisplay(pendingSetup.question)+'<p>Người chơi sẽ tự chọn ĐÚNG hoặc SAI trên màn hình của họ.</p></div>':'<p class="muted tiny">Chưa có ô nào chờ người chơi trả lời.</p>';
 $("#scores").innerHTML=game.teams.map((t,i)=>'<div class="picture-score-row"><strong>'+esc(t.name)+'</strong><b>'+t.score+' điểm</b><button type="button" class="btn small-btn '+(game.pictureTeams[i]?.secretBonusAwarded?"ghost":"secondary")+'" data-secret-bonus="'+i+'" '+(game.pictureTeams[i]?.secretBonusAwarded?"disabled":"")+'>'+(game.pictureTeams[i]?.secretBonusAwarded?"Đã cộng điểm bí mật":"＋ Cộng điểm bí mật · "+(game.secretPicturePoints||50)+" điểm") +'</button></div>').join("");
 const rank=game.teams.slice().sort((a,b)=>b.score-a.score);$("#ranking").innerHTML=rank.map((t,i)=>'<div class="ranking-row"><span>#'+(i+1)+' · '+esc(t.name)+'</span><b>'+t.score+' điểm</b></div>').join("");
 $("#startTurn")?.addEventListener("click",()=>control("start"));
 $("#nextTeam")?.addEventListener("click",()=>{const last=Number(turn.nextTeamIndex)>=game.teams.length-1;if(confirm(last?"Kết thúc lượt các đội và hiển thị ảnh tổng kết?":"Dừng lượt hiện tại và chuyển sang đội tiếp theo?"))control("next-team");});
 $("#endTurn")?.addEventListener("click",()=>{if(confirm("Kết thúc lượt đội này?"))control("end");});
 $("#revealScores")?.addEventListener("click",()=>{if(confirm("Hiển thị đội chiến thắng cho tất cả người chơi?"))control("reveal-scores");});
 document.querySelectorAll("[data-secret-bonus]").forEach(button=>button.addEventListener("click",()=>{const teamIndex=Number(button.dataset.secretBonus),teamName=game.teams[teamIndex]?.name;if(confirm("Cộng "+(game.secretPicturePoints||50)+" điểm thưởng ảnh bí mật cho "+teamName+"? Mỗi đội chỉ được cộng một lần."))control("award-secret-bonus",{teamIndex});}));

 if(timer)clearInterval(timer);if(active)timer=setInterval(()=>{const left=Math.max(0,Math.ceil((Date.parse(active.startedAt)+active.durationSeconds*1000-Date.now())/1000));const el=$("#countdown");if(el)el.textContent=fmt(left);},250);
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function control(action,extra={}){try{await post("/api/games/"+id+"/picture-control",{action,...extra});await load();toast("Đã cập nhật lượt chơi.");}catch(e){toast(e.message);}}
$("#saveSetup").onclick=async()=>{
 if(savingSetup)return;
 const button=$("#saveSetup");savingSetup=true;button.disabled=true;toast("Đang lưu câu hỏi và thiết lập...");
 try{
  game.name=$("#gameNameInput").value.trim()||"Đoán hình bí ẩn";
  const secretPoints=Number($("#secretPicturePoints").value);if(!Number.isInteger(secretPoints)||secretPoints<1||secretPoints>10000)throw Error("Điểm thưởng ảnh bí mật phải từ 1 đến 10000.");game.secretPicturePoints=secretPoints;
  for(let i=0;i<game.teams.length;i++){
   game.teams[i].name=$('[data-name="'+i+'"]').value.trim()||("Đội "+(i+1));
   game.pictureTeams[i].durationSeconds=Math.max(15,Math.min(3600,Number($('[data-duration="'+i+'"]').value)||60));
   game.pictureTeams[i].tiles=Array.from({length:game.pictureTileCount||15},(_,n)=>{
    const old=game.pictureTeams[i].tiles[n]||{};
    const type=$('[data-media-type="question"][data-team="'+i+'"][data-tile="'+n+'"]').value;
    const question=type==="image"
     ? {type:"image",url:$('[data-media-url="question"][data-team="'+i+'"][data-tile="'+n+'"]')?.value||old.question?.url||""}
     : {type:"text",text:$('[data-media-text="question"][data-team="'+i+'"][data-tile="'+n+'"]').value.trim()};
    const points=Number($('[data-points="'+i+'"][data-tile="'+n+'"]').value);if(!Number.isInteger(points)||points<1||points>1000)throw Error("Điểm ô "+(n+1)+" của Đội "+(i+1)+" phải từ 1 đến 1000.");return {...old,question,answer:null,points,answerVisible:false};
   });
  }
  for(let i=0;i<game.teams.length;i++)for(let n=0;n<(game.pictureTileCount||15);n++)for(const kind of ["question"]){
   const type=$('[data-media-type="'+kind+'"][data-team="'+i+'"][data-tile="'+n+'"]').value;
   if(type==="image"){
    const input=$('[data-media-file="'+kind+'"][data-team="'+i+'"][data-tile="'+n+'"]');
    if(input.files[0]){
     toast("Đang tải ảnh câu hỏi/đáp án · Đội "+(i+1)+", ô "+(n+1)+"...");
     const uploaded=await post("/api/games/"+id+"/image",{dataUrl:await fileData(input.files[0]),label:"team-"+(i+1)+"-tile-"+(n+1)+"-"+kind});
     game.pictureTeams[i].tiles[n][kind]={type:"image",url:uploaded.url,path:uploaded.path};
    }else if(!game.pictureTeams[i].tiles[n][kind]?.url){
     throw Error("Vui lòng chọn ảnh "+kind+" cho Đội "+(i+1)+", ô "+(n+1)+".");
    }
   }
  }
  for(let i=0;i<game.teams.length;i++){
   const file=$('[data-image="'+i+'"]').files[0];
   if(file){
    toast("Đang xử lý ảnh bí mật cho "+game.teams[i].name+"...");
    const uploadedImage=await uploadImageTiles(file,i,game.pictureTileCount||15);game.pictureTeams[i].imageTiles=uploadedImage.tiles;game.pictureTeams[i].imageAspectRatio=uploadedImage.aspectRatio;
   }
  }
  toast("Đang lưu dữ liệu lên máy chủ...");
  await api("/api/games/"+id,{method:"PUT",body:JSON.stringify({data:game})});
  await load();toast("✓ Đã lưu thiết lập và câu hỏi. Ảnh bí mật có thể tải riêng trước khi đội bắt đầu lượt.");
 }catch(e){toast("Không lưu được: "+e.message);alert("Không lưu được thiết lập.\n"+e.message);}
 finally{savingSetup=false;button.disabled=false;}
};
$("#tileCount").addEventListener("change",()=>{const count=Number($("#tileCount").value);if(!Number.isInteger(count)||count<1||count>100){toast("Số ô phải từ 1 đến 100.");return;}game.pictureTileCount=count;game.pictureTeams=game.teams.map((_,i)=>{const p=game.pictureTeams[i]||{};return {...p,imageTiles:Array(count).fill(null),tiles:Array.from({length:count},(_,n)=>p.tiles?.[n]||({question:{type:"text",text:""},answer:null,points:10,answerVisible:false,used:false,revealed:false}))};});render();toast("Đã đổi số ô. Hãy kiểm tra và lưu thiết lập.");});
$("#addTeam").onclick=()=>{if(game.teams.length>=8)return;game.teams.push({name:"Đội "+(game.teams.length+1),score:0});game.pictureTeams.push({imageTiles:Array(game.pictureTileCount||15).fill(null),durationSeconds:60,tiles:Array.from({length:game.pictureTileCount||15},()=>({question:{type:"text",text:""},answer:null,points:10,answerVisible:false,used:false,revealed:false}))});render();};
$("#copyLink").onclick=async()=>{const url=location.origin+"/play/"+id;try{await navigator.clipboard.writeText(url);toast("Đã copy link người chơi.");}catch{prompt("Copy link:",url);}};
$("#finishGame").onclick=async()=>{if(!confirm("Kết thúc trò chơi và chốt bảng điểm?"))return;try{await post("/api/games/"+id+"/finish");await load();toast("Đã kết thúc trò chơi.");}catch(e){toast(e.message);}};
$("#undo").onclick=async()=>{if(!confirm("Hoàn tác thao tác tính điểm gần nhất?"))return;try{await post("/api/games/"+id+"/undo-score");await load();}catch(e){toast(e.message);}};
$("#newRound").onclick=async()=>{if(!confirm("Bắt đầu ván mới? Giữ nguyên ảnh và thời lượng, mở lại các ô theo số lượng đã thiết lập."))return;try{await post("/api/games/"+id+"/new-round");await load();toast("Đã bắt đầu ván mới.");}catch(e){toast(e.message);}};
$("#logout").onclick=async()=>{await post("/api/auth/logout");location.href="/admin";};
async function boot(){try{await api("/api/auth/me");await load();window.PartyMcMusic?.init(id);setInterval(async()=>{if(polling)return;polling=true;try{const latest=await api("/api/games/"+id+"/admin");if(latest.updated_at!==lastUpdated){const editing=!!document.activeElement?.closest("#teamSetup");const hasChosenFile=[...document.querySelectorAll("#teamSetup input[type=file]")].some(input=>input.files?.length);if(savingSetup||editing||hasChosenFile)return;game=latest.data;lastUpdated=latest.updated_at;render();}}catch{}finally{polling=false;}},1500);}catch(e){location.href="/admin";}}
boot();