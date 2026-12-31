let db=null, adminUser=null, adminSession=null, saveTimer=null;
const initialFallback={"blacklist":[],"hicom":[["HICOM-01","Judge Advocate General","O-8","JAGC-wide command","Leads the entire JAGC; sets policy; makes final command decisions; oversees both branches and their commanders."],["HICOM-02","Deputy Judge Advocate General","O-7","JAGC-wide command","Second-in-command; supports the JAG and coordinates both branches; acts for the JAG when delegated."],["HICOM-03","Assistant Judge Advocate General","EB","JAGC-wide command","Third-in-command; coordinates branch commanders, monitors performance, and reports branch matters to the Deputy and JAG."]],"investigative":[["INV-01","Investigative Unit Commander","O-6","Investigative Branch","Commands the Investigative Branch; assigns priorities; oversees investigations and personnel; reports to JAGC HICOM."],["INV-02","Deputy Investigative Unit Commander","O-5","Investigative Branch","Second-in-command; assists the commander and manages day-to-day branch operations."],["INV-03","Investigative Executive Officer","O-4","Investigative Branch","Coordinates administration, staffing, case tracking, schedules, and internal communication."],["INV-04","Chief Investigator","O-3","Investigative Branch","Leads investigative work; reviews case progress and evidence summaries; guides investigators."],["INV-05","Deputy Chief Investigator","O-2","Investigative Branch","Assists the Chief Investigator; checks reports and helps coordinate assigned investigators."],["INV-06","Senior Investigator","O-1","Investigative Branch","Handles complex investigations and mentors junior investigators; prepares detailed findings."],["INV-07","Investigator","E-9","Investigative Branch","Conducts assigned investigations, gathers and verifies information, and writes factual reports."],["INV-08","Associate Investigator","E-8","Investigative Branch","Supports investigations, organizes records, follows supervisor-assigned leads, and drafts case notes."],["INV-09","Junior Investigator","E-7","Investigative Branch","Assists with information review, prepares basic reports, and learns investigative procedures."],["INV-10","Investigative Specialist","E-6","Investigative Branch","Provides support with records, documentation, timelines, and case-file organization."],["INV-11","Investigative Trainee","E-5","Investigative Branch","Learns JAGC investigative rules and assists with supervised research and administrative tasks."],["INV-12","Investigative Intern","E-4","Investigative Branch","Entry-level member who observes, learns procedures, organizes case materials, and assists under supervision."]],"legal":[["LEG-01","Legal Unit Commander","O-6","Legal Branch","Commands the Legal Branch; oversees ban appeals, legal reviews, disciplinary recommendations, and branch personnel."],["LEG-02","Deputy Legal Unit Commander","O-5","Legal Branch","Second-in-command; assists the commander and manages daily legal-branch operations."],["LEG-03","Legal Executive Officer","O-4","Legal Branch","Coordinates staffing, case assignments, schedules, records, and branch administration."],["LEG-04","Chief Judge Advocate","O-3","Legal Branch","Oversees legal casework; reviews recommendations and ensures decisions follow JAGC rules."],["LEG-05","Deputy Chief Judge Advocate","O-2","Legal Branch","Assists the Chief Judge Advocate; reviews case files and coordinates Judge Advocates."],["LEG-06","Senior Judge Advocate","O-1","Legal Branch","Handles complex appeals and disciplinary reviews; mentors junior Judge Advocates."],["LEG-07","Judge Advocate","E-9","Legal Branch","Reviews ban appeals, evaluates case materials, advises on rights and applicable rules, and recommends fair outcomes."],["LEG-08","Associate Judge Advocate","E-8","Legal Branch","Assists with appeals, prepares case summaries, and reviews records for completeness."],["LEG-09","Junior Judge Advocate","E-7","Legal Branch","Assists with rights and punishment reviews, checks relevant rules, and drafts supervised recommendations."],["LEG-10","Legal Specialist","E-6","Legal Branch","Organizes legal records, checks documentation, and supports appeal and disciplinary case preparation."],["LEG-11","Legal Trainee","E-5","Legal Branch","Learns JAGC legal procedures and assists with supervised research and administrative tasks."],["LEG-12","Legal Intern","E-4","Legal Branch","Entry-level member who observes legal reviews, organizes files, and assists under supervision."]],"personnel":[],"cases":[]};
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function loadDB(){try{const r=await fetch("/api/public-data");if(!r.ok)throw Error();db=await r.json();db.settings=db.settings||{}}catch(e){db={...initialFallback,settings:{}};status("Could not load the shared database. Showing the built-in starter data.")}applySiteSettings();renderAll();setupSiteEditor()}
function status(t){if($("saveStatus"))$("saveStatus").textContent=t}
function changed(){status("Unsaved changes…");clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(adminUser)saveNow();else status("Changes are local until an authorized administrator verifies and saves.")},700)}
function showTab(id){if(id==="bgc")renderBlacklist();document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("active",b.dataset.tab===id));document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("active",p.id===id))}
function isAdmin(){return Boolean(adminUser&&adminSession)}
function adminVisibility(){document.querySelectorAll(".admin-only").forEach(el=>{el.hidden=!isAdmin()});document.querySelectorAll("[data-tab=admin]").forEach(el=>{el.textContent=isAdmin()?"Admin Access · Verified":"Admin Access"});setupSiteEditor()}
function rankTable(target,key){const headers=["ID","Rank / Position","Grade","Branch / Scope","Duties / Responsibilities"];let out='<div class="toolbar">'+(isAdmin()?'<button class="primary" data-add-rank="'+key+'">+ Add rank</button>':'')+'</div><div class="tablewrap"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join("")+(isAdmin()?'<th>Actions</th>':'')+'</tr></thead><tbody>';db[key].forEach((r,i)=>{out+='<tr>'+r.map((v,j)=>`<td>${isAdmin()?`<input ${j===4?'class="duty"':''} data-rank-key="${key}" data-row="${i}" data-col="${j}" value="${esc(v)}">`:esc(v)}</td>`).join("")+(isAdmin()?`<td class="actions"><button class="danger" data-delete-rank="${key}" data-row="${i}">Delete</button></td>`:'')+'</tr>'});$(target).innerHTML=out+'</tbody></table></div>'}
const ph=["Member","Username","Discord","Current Rank","Grade","Branch","Status","Appointment Date","Notes"], ch=["Case ID","Case Type","Subject / Username","Assigned Investigator","Reviewing Judge Advocate","Date Opened","Status","Summary / Notes","Decision / Outcome"];
function genericTable(target,rows,headers,key){const indices=rows.map(r=>db[key].indexOf(r));let out='<div class="tablewrap"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join("")+(isAdmin()?'<th>Actions</th>':'')+'</tr></thead><tbody>';rows.forEach((r,i)=>{out+='<tr>'+headers.map((h,j)=>`<td>${isAdmin()?`<input value="${esc(r[j]||"")}" data-generic-key="${key}" data-row="${indices[i]}" data-col="${j}">`:esc(r[j]||"")}</td>`).join("")+(isAdmin()?`<td class="actions"><button class="danger" data-delete-generic="${key}" data-row="${indices[i]}">Delete</button></td>`:'')+'</tr>'});$(target).innerHTML=out+'</tbody></table></div>'}
function renderPersonnel(){let q=($("personSearch")?.value||"").toLowerCase();genericTable("personnelTable",db.personnel.filter(r=>r.join(" ").toLowerCase().includes(q)),ph,"personnel")}
function renderCases(){let q=($("caseSearch")?.value||"").toLowerCase();genericTable("casesTable",db.cases.filter(r=>r.join(" ").toLowerCase().includes(q)),ch,"cases")}
function renderAll(){adminVisibility();rankTable("hicomTable","hicom");rankTable("investigativeTable","investigative");rankTable("legalTable","legal");renderPersonnel();renderCases()}

const siteTextSelector='h1,h2,h3,p,li,small,strong,nav button,.eyebrow,.seal';
function siteTextNodes(){return [...document.querySelectorAll(siteTextSelector)].filter(el=>!el.closest('#admin')&&!el.closest('.admin-only')&&!el.closest('#hicomTable')&&!el.closest('#investigativeTable')&&!el.closest('#legalTable')&&!el.closest('#personnelTable')&&!el.closest('#casesTable'))}
function applySiteSettings(){
 const st=db?.settings||{};
 if(st.colors){for(const [k,v] of Object.entries(st.colors)){if(/^#[0-9a-f]{6}$/i.test(v))document.documentElement.style.setProperty('--'+k,v)}}
 if(Array.isArray(st.texts)){siteTextNodes().forEach((el,i)=>{if(typeof st.texts[i]==='string')el.textContent=st.texts[i]})}
}
function setupSiteEditor(){
 const editor=$('siteEditor');if(!editor)return;
 editor.hidden=!isAdmin();
 const colors={navy:'colorNavy',navy2:'colorNavy2',gold:'colorGold',paper:'colorPaper',ink:'colorInk'};
 const st=db.settings||{};
 for(const [key,id] of Object.entries(colors)){const value=st.colors?.[key];if(value&&/^#[0-9a-f]{6}$/i.test(value))$(id).value=value}
 if(isAdmin()){
   siteTextNodes().forEach(el=>{el.contentEditable='true';el.spellcheck=true;el.style.outline='1px dashed #c6a45b';el.title='Click to edit this website text'});
 }else{
   siteTextNodes().forEach(el=>{el.removeAttribute('contenteditable');el.style.outline='';el.removeAttribute('title')});
 }
}
function captureSiteSettings(){
 if(!isAdmin())return;
 db.settings=db.settings||{};
 db.settings.texts=siteTextNodes().map(el=>el.innerText);
 db.settings.colors={navy:$('colorNavy').value,navy2:$('colorNavy2').value,gold:$('colorGold').value,paper:$('colorPaper').value,ink:$('colorInk').value};
}

async function verifyAdmin(){const username=$("adminUsername").value.trim(),code=$("adminCode").value.trim();$("adminStatus").textContent="Checking username, code and rank…";adminUser=null;adminSession=null;try{const r=await fetch("/api/verify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,code})});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.message||"Verification failed.");adminUser=d.username;adminSession=d.sessionToken;renderAll();renderBlacklist();adminVisibility();$("adminStatus").textContent=`Verified: ${d.username} — ${d.rankName}. You can now save database changes.`;status("Administrator verified.")}catch(e){adminUser=null;adminSession=null;renderAll();renderBlacklist();adminVisibility();$("adminStatus").textContent=e.message}}
async function saveNow(){if(!adminUser){status("Verify an authorized administrator in Admin Access before saving.");return}captureSiteSettings();status("Saving website text, colors and database…");try{const r=await fetch("/api/admin-data",{method:"PUT",headers:{"Content-Type":"application/json","x-jagc-session":adminSession},body:JSON.stringify({data:db})});const d=await r.json();if(!r.ok){if(r.status===401||r.status===403){adminUser=null;adminSession=null;renderAll();adminVisibility()}throw Error(d.message||"Save failed.")}status("Saved to the shared website database.")}catch(e){status(e.message)}}
function addRank(k){if(!isAdmin())return;const p=k==="hicom"?"HICOM":k==="legal"?"LEG":"INV";db[k].push([p+"-"+String(db[k].length+1).padStart(2,"0"),"New Rank","TBD",k==="hicom"?"JAGC-wide command":k==="legal"?"Legal Branch":"Investigative Branch","Add responsibilities here."]);renderAll();changed()}

async function syncRosterNow(){
 if(!isAdmin()){status("Only verified administrators can refresh the roster.");return}
 const label=$("rosterSyncStatus");if(label)label.textContent="Refreshing roster from Roblox…";
 try{
  const r=await fetch("/api/admin-roster-sync",{method:"POST",headers:{"x-jagc-session":adminSession}});
  const d=await r.json();if(!r.ok||!d.ok)throw Error(d.message||"Roster refresh failed.");
  await loadDB();
  if(label)label.textContent=`Last roster refresh: ${new Date(d.lastSync).toLocaleString()} · ${d.count} JAGC members found.`;
  status("Personnel roster refreshed from Roblox.");
 }catch(e){if(label)label.textContent=e.message;status(e.message)}
}
async function loadRosterSyncStatus(){
 try{const r=await fetch("/api/roster-sync-status");const d=await r.json();if($("rosterSyncStatus"))$("rosterSyncStatus").textContent=d.lastSync?`Last automatic refresh: ${new Date(d.lastSync).toLocaleString()} · repeats every 24 hours.`:"Automatic Roblox roster refresh: scheduled once every 24 hours."}catch{}
}
function addPersonnel(){if(!isAdmin())return;db.personnel.push(["","","","","","","Active","",""]);renderPersonnel();changed()}
function addCase(){if(!isAdmin())return;db.cases.push(["","Ban Appeal / Investigation / Indictment Review","","","","","Open","",""]);renderCases();changed()}
function exportBackup(){if(!isAdmin())return;const blob=new Blob([JSON.stringify(db,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="JAGC_Database_Backup.json";a.click();URL.revokeObjectURL(a.href)}
function importBackup(e){if(!isAdmin())return;const f=e.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{try{const d=JSON.parse(rd.result);if(!["hicom","investigative","legal","personnel","cases"].every(k=>Array.isArray(d[k])))throw Error();db=d;renderAll();changed();alert("Backup loaded. Verify as an administrator and save to publish it.")}catch{alert("Invalid JAGC backup file.")}};rd.readAsText(f);e.target.value=""}

function renderBlacklist(){
 const target=$("blacklistTable");if(!target||!db)return;
 const rows=db.blacklist||[];
 let out='<div class="tablewrap"><table><thead><tr><th>Username</th><th>Roblox ID</th><th>Discord ID</th><th>Reason</th><th>Length</th><th>Type</th><th>Approved by</th><th>Added by</th><th>Date</th>'+(isAdmin()?'<th>Actions</th>':'')+'</tr></thead><tbody>';
 if(!rows.length)out+='<tr><td colspan="'+(isAdmin()?10:9)+'">No blacklist records currently stored.</td></tr>';
 rows.forEach(x=>{out+=`<tr><td>${esc(x.username||"N/A")}</td><td>${esc(x.userId||"N/A")}</td><td>${esc(x.discordId||"N/A")}</td><td>${esc(x.reason||"N/A")}</td><td>${esc(x.length||"N/A")}</td><td>${esc(x.type||"N/A")}</td><td>${esc(x.approvedBy||"N/A")}</td><td>${esc(x.addedBy||"N/A")}</td><td>${esc(x.addedAt?new Date(x.addedAt).toLocaleDateString():"N/A")}</td>`+(isAdmin()?`<td><button class="danger" data-remove-blacklist="${esc(x.userId)}">Remove</button></td>`:"")+"</tr>"});
 target.innerHTML=out+"</tbody></table></div>";
}
function renderBgcResult(d){
 const u=d.user,match=d.blacklist||[];
 let out=`<div class="notice"><b>${esc(u.displayName)} (@${esc(u.name)})</b><br>Roblox ID: ${esc(u.id)}<br>Account created: ${u.created?new Date(u.created).toLocaleDateString():"Unavailable"}<br>Account moderation status: ${u.isBanned?"Banned":"Not marked banned by Roblox"}</div>`;
 if(match.length){out+='<div class="notice" style="border-left-color:#a83232"><b>BLACKLIST MATCH FOUND</b>';match.forEach(x=>out+=`<p><b>Username:</b> ${esc(x.username||u.name)}<br><b>Roblox ID:</b> ${esc(x.userId||u.id)}<br><b>Discord ID:</b> ${esc(x.discordId||"N/A")}<br><b>Reason:</b> ${esc(x.reason||"N/A")}<br><b>Length:</b> ${esc(x.length||"N/A")}<br><b>Type:</b> ${esc(x.type||"N/A")}<br><b>Approved by:</b> ${esc(x.approvedBy||"N/A")}<br><b>Added by:</b> ${esc(x.addedBy||"N/A")}<br><b>Date:</b> ${esc(x.addedAt?new Date(x.addedAt).toLocaleString():"N/A")}</p>`);out+='</div>'}else out+='<div class="notice"><b>No matching JAGC blacklist record found.</b></div>';
 out+='<h3>Roblox Groups and Ranks</h3><div class="tablewrap"><table><thead><tr><th>Group</th><th>Group ID</th><th>Rank</th><th>Rank Number</th></tr></thead><tbody>';
 out+=(d.groups||[]).map(g=>`<tr><td>${esc(g.groupName)}</td><td>${esc(g.groupId)}</td><td>${esc(g.rankName)}</td><td>${esc(g.rank??"N/A")}</td></tr>`).join("")||'<tr><td colspan="4">No public group memberships found.</td></tr>';
 out+='</tbody></table></div><h3>Friends ('+(d.friends||[]).length+' shown, up to 25)</h3>';
 if(d.availability?.friends) out+='<p>'+((d.friends||[]).map(f=>esc(f.displayName)+" (@"+esc(f.name)+")").join(", ")||"Roblox returned an empty public friends list.")+'</p>';
 else {
   const friendError=d.apiErrors?.friends||"The Roblox API did not return data.";
   if(d.apiStatus?.friends===403) out+='<p>Roblox restricted access to the friends list (HTTP 403). '+(d.friendsCount!==null&&d.friendsCount!==undefined?`Roblox still reported a total of ${esc(d.friendsCount)} friends, but did not provide the names.`:"A friend total was not available either.")+' This is an access restriction, not proof that the account has no friends.</p>';
   else out+='<p>Friends list unavailable: '+esc(friendError)+'. '+(d.friendsCount!==null&&d.friendsCount!==undefined?`Available friend count: ${esc(d.friendsCount)}.`:"")+'</p>';
 }
 out+='<h3>Badges ('+(d.badges||[]).length+' shown, up to 25)</h3>';
 if(d.availability?.badges) out+='<ul>'+((d.badges||[]).map(b=>`<li>${esc(b.name)}${b.description?" — "+esc(b.description):""}</li>`).join("")||"<li>Roblox returned no badges for this account.</li>")+'</ul>';
 else {
   const badgeError=d.apiErrors?.badges||"The Roblox API did not return data.";
   out+='<p>Badge list unavailable: '+esc(badgeError)+'. '+(d.apiStatus?.badges===403?"Roblox restricted access to this badge request (HTTP 403); this does not mean the account has no badges.":"The badge endpoint did not return usable data.")+'</p>';
 }
 $("bgcResults").innerHTML=out;
 const missing=Object.entries(d.availability||{}).filter(([,v])=>!v).map(([k])=>k);
 $("bgcStatus").textContent=missing.length?"Check complete. Some Roblox public information was unavailable: "+missing.join(", ")+".":"Background check complete.";
}
async function runBgc(){
 const profile=$("bgcProfile").value.trim();$("bgcStatus").textContent="Checking public Roblox information…";$("bgcResults").innerHTML="";
 try{const r=await fetch("/api/bgc?profile="+encodeURIComponent(profile));const d=await r.json();if(!r.ok||!d.ok)throw Error(d.message||"Background check failed.");renderBgcResult(d)}catch(e){$("bgcStatus").textContent=e.message}
}
async function addBlacklist(){
 if(!isAdmin())return;
 const payload={userId:$("blacklistUserId").value.trim(),username:$("blacklistUsername").value.trim(),discordId:$("blacklistDiscordId").value.trim(),reason:$("blacklistReason").value.trim(),length:$("blacklistLength").value.trim(),type:$("blacklistType").value,approvedBy:$("blacklistApprovedBy").value.trim(),division:$("blacklistDivision").value.trim()};
 try{const r=await fetch("/api/blacklist",{method:"POST",headers:{"Content-Type":"application/json","x-jagc-session":adminSession},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok)throw Error(d.message);db.blacklist=d.blacklist;renderBlacklist();["blacklistUserId","blacklistUsername","blacklistDiscordId","blacklistReason","blacklistLength","blacklistApprovedBy","blacklistDivision"].forEach(id=>$(id).value="");$("blacklistType").value="Appealable";$("blacklistSyncStatus").textContent="Blacklist record added."; }catch(e){$("blacklistSyncStatus").textContent=e.message}
}
async function removeBlacklist(userId){
 if(!isAdmin())return;
 try{const r=await fetch("/api/blacklist/"+encodeURIComponent(userId),{method:"DELETE",headers:{"x-jagc-session":adminSession}});const d=await r.json();if(!r.ok)throw Error(d.message);db.blacklist=d.blacklist;renderBlacklist()}catch(e){alert(e.message)}
}
async function syncBlacklist(){
 if(!isAdmin())return;$("blacklistSyncStatus").textContent="Reading Discord blacklist channel…";
 try{const r=await fetch("/api/blacklist/sync-discord",{method:"POST",headers:{"x-jagc-session":adminSession}});const d=await r.json();if(!r.ok)throw Error(d.message);db.blacklist=d.blacklist;renderBlacklist();$("blacklistSyncStatus").textContent=`Synced ${d.count} structured records from Discord.`}catch(e){$("blacklistSyncStatus").textContent=e.message}
}

document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
 if(b.dataset.tab)showTab(b.dataset.tab);
 if(b.id==="verifyAdmin")verifyAdmin();
 if(b.id==="runBgc")runBgc();if(b.id==="addBlacklist")addBlacklist();if(b.id==="syncBlacklist")syncBlacklist();if(b.dataset.removeBlacklist)removeBlacklist(b.dataset.removeBlacklist);
 if(b.id==="saveChanges")saveNow();
 if(b.id==="addPersonnel")addPersonnel();
 if(b.id==="syncRoster"&&isAdmin())syncRosterNow();
 if(b.id==="addCase")addCase();
 if(b.dataset.addRank&&isAdmin())addRank(b.dataset.addRank);
 if(b.dataset.deleteRank&&isAdmin()){const k=b.dataset.deleteRank,i=+b.dataset.row;if(confirm("Delete this rank?")){db[k].splice(i,1);renderAll();changed()}}
 if(b.dataset.deleteGeneric&&isAdmin()){const k=b.dataset.deleteGeneric,i=+b.dataset.row;if(confirm("Delete this entry?")){db[k].splice(i,1);renderAll();changed()}}
 if(b.id==="exportBackup"&&isAdmin())exportBackup();
});
document.addEventListener("input",e=>{const t=e.target;if(isAdmin()&&t.dataset.rankKey){db[t.dataset.rankKey][+t.dataset.row][+t.dataset.col]=t.value;changed()}if(isAdmin()&&t.dataset.genericKey){db[t.dataset.genericKey][+t.dataset.row][+t.dataset.col]=t.value;changed()}if(t.id==="personSearch")renderPersonnel();if(t.id==="caseSearch")renderCases();if(isAdmin()&&["colorNavy","colorNavy2","colorGold","colorPaper","colorInk"].includes(t.id)){const keys={colorNavy:"navy",colorNavy2:"navy2",colorGold:"gold",colorPaper:"paper",colorInk:"ink"};document.documentElement.style.setProperty("--"+keys[t.id],t.value);captureSiteSettings();changed()}});
document.addEventListener("change",e=>{if(e.target.id==="backupFile"&&isAdmin())importBackup(e)});
document.addEventListener("DOMContentLoaded",()=>{loadDB();loadRosterSyncStatus()});

document.addEventListener("click",e=>{if(e.target.id==="printDatabase"&&isAdmin())window.print()});

document.addEventListener("focusout",e=>{if(isAdmin()&&e.target.isContentEditable){captureSiteSettings();changed()}});
