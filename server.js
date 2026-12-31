const express=require("express"),path=require("path"),fs=require("fs"),crypto=require("crypto");
const app=express(),PORT=process.env.PORT||3000,GROUP_ID="34475042",DATA_FILE=process.env.DATA_FILE||path.join(__dirname,"data.json");
const sessions=new Map(),attempts=new Map(),SESSION_TTL=5*60*1000;
app.disable("x-powered-by");app.use(express.json({limit:"2mb"}));app.use(express.static(path.join(__dirname,"public")));
function load(){try{const d=JSON.parse(fs.readFileSync(DATA_FILE,"utf8"));if(["hicom","investigative","legal","personnel","cases"].every(k=>Array.isArray(d[k])))d.blacklist=Array.isArray(d.blacklist)?d.blacklist:[];return d}catch(e){console.error(e.message)}return {hicom:[],investigative:[],legal:[],personnel:[],cases:[],blacklist:[]}}
function save(d){fs.mkdirSync(path.dirname(DATA_FILE),{recursive:true});const t=DATA_FILE+".tmp";fs.writeFileSync(t,JSON.stringify(d,null,2));fs.renameSync(t,DATA_FILE)}
function codes(){try{const x=JSON.parse(process.env.JAGC_ADMIN_CODES||"{}");return Object.fromEntries(Object.entries(x).map(([u,c])=>[u.toLowerCase(),String(c)]))}catch{return {}}}
function equal(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function limited(ip){const now=Date.now(),a=(attempts.get(ip)||[]).filter(t=>now-t<600000);if(a.length>=8)return true;a.push(now);attempts.set(ip,a);return false}
async function getJson(url,opts={}){const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000);try{const r=await fetch(url,{...opts,signal:c.signal,headers:{Accept:"application/json",...(opts.headers||{})}});if(!r.ok)throw Error("Roblox HTTP "+r.status);return await r.json()}finally{clearTimeout(timer)}}
async function verify(username){const f=await getJson("https://users.roblox.com/v1/usernames/users",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({usernames:[username],excludeBannedUsers:false})});const u=f.data&&f.data[0];if(!u)return {ok:false,message:"Roblox username not found."};const [g,ri]=await Promise.all([getJson(`https://groups.roblox.com/v2/users/${u.id}/groups/roles`),getJson(`https://groups.roblox.com/v1/groups/${GROUP_ID}/roles`)]);const m=(g.data||[]).find(x=>String(x.group&&x.group.id)===GROUP_ID);if(!m)return {ok:false,message:"This account is no longer a member of the JAGC main group."};const top=(ri.roles||[]).slice().sort((a,b)=>b.rank-a.rank).slice(0,5).map(x=>Number(x.rank));const rank=Number(m.role.rank);return {ok:true,username:u.name,rankName:m.role.name,rank,isAdmin:top.includes(rank)}}

const JAGC_GROUP_ID = "34475042";
const ARMY_GROUP_ID = "6051042";
const ROSTER_SYNC_INTERVAL = 24 * 60 * 60 * 1000;
let rosterSyncRunning = false;
const ROSTER_STATE_FILE = process.env.ROSTER_STATE_FILE || path.join(path.dirname(DATA_FILE), "roster-sync-state.json");
let lastRosterSync = null;
try { lastRosterSync = JSON.parse(fs.readFileSync(ROSTER_STATE_FILE,"utf8")).lastSync || null; } catch {}

async function getGroupMembers(groupId) {
  let cursor = null, members = [];
  do {
    const url = new URL(`https://groups.roblox.com/v1/groups/${groupId}/users`);
    url.searchParams.set("limit", "100");
    url.searchParams.set("sortOrder", "Asc");
    if (cursor) url.searchParams.set("cursor", cursor);
    const page = await getJson(url.toString());
    members = members.concat(page.data || []);
    cursor = page.nextPageCursor || null;
    if (members.length > 10000) throw new Error("Group roster exceeds the safety limit.");
  } while (cursor);
  return members;
}
async function getArmyGrade(userId) {
  try {
    const result = await getJson(`https://groups.roblox.com/v2/users/${userId}/groups/roles`);
    const entry = (result.data || []).find(x => String(x.group?.id) === ARMY_GROUP_ID);
    return entry?.role?.name || "N/A";
  } catch (error) {
    console.warn("Could not retrieve Army grade for Roblox user", userId, error.message);
    return "N/A";
  }
}
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length); let next = 0;
  await Promise.all(Array.from({length: Math.min(limit, items.length)}, async () => {
    while (next < items.length) { const i = next++; results[i] = await fn(items[i], i); }
  }));
  return results;
}
async function syncPersonnelRoster() {
  if (rosterSyncRunning) return { ok:false, message:"A roster refresh is already running." };
  rosterSyncRunning = true;
  try {
    const members = await getGroupMembers(JAGC_GROUP_ID);
    if (!members.length) throw new Error("Roblox returned no group members; roster was not replaced.");
    const now = new Date().toISOString().slice(0,10);
    const existing = load();
    const byUsername = new Map(existing.personnel.map((row, i) => [String(row[1] || "").toLowerCase(), i]));
    const rows = await mapLimit(members, 5, async member => {
      const username = member.user?.username || member.username || member.name || "";
      const userId = member.user?.userId || member.userId || member.id;
      if (!username || !userId) throw new Error("Roblox returned a group member without a username or user ID; roster was not replaced.");
      const rankName = member.role?.name || "Member";
      const grade = await getArmyGrade(userId);
      const oldIndex = byUsername.get(username.toLowerCase());
      const old = oldIndex === undefined ? null : existing.personnel[oldIndex];
      return [
        "Yes", username, old?.[2] || "N/A", rankName, grade,
        old?.[5] || "Unassigned", "Active", old?.[7] || now, old?.[8] || ""
      ];
    });
    const currentNames = new Set(rows.map(r => r[1].toLowerCase()));
    for (const old of existing.personnel) {
      const name = String(old[1] || "").toLowerCase();
      if (name && !currentNames.has(name)) {
        const former = old.slice();
        former[6] = "Former";
        rows.push(former);
      }
    }
    existing.personnel = rows;
    save(existing);
    lastRosterSync = new Date().toISOString();
    fs.mkdirSync(path.dirname(ROSTER_STATE_FILE),{recursive:true});
    fs.writeFileSync(ROSTER_STATE_FILE,JSON.stringify({lastSync:lastRosterSync,count:members.length},null,2));
    return { ok:true, count:members.length, lastSync:lastRosterSync };
  } catch (error) {
    console.error("Daily JAGC roster refresh failed:", error);
    return { ok:false, message:error.message || "Roster refresh failed." };
  } finally { rosterSyncRunning = false; }
}

function sessionFor(req){const token=String(req.get("x-jagc-session")||""),s=sessions.get(token);if(!s||s.expires<Date.now()){sessions.delete(token);return null}return s}
app.get("/api/public-data",(_,r)=>r.json(load()));
app.post("/api/verify",async(q,r)=>{const username=String(q.body?.username||"").trim(),code=String(q.body?.code||"");if(limited(q.ip))return r.status(429).json({ok:false,message:"Too many attempts. Wait 10 minutes."});if(!/^[A-Za-z0-9_]{3,20}$/.test(username)||code.length<24||code.length>200)return r.status(400).json({ok:false,message:"Enter your Roblox username and assigned code."});const expected=codes()[username.toLowerCase()];if(!expected||!equal(code,expected))return r.status(403).json({ok:false,message:"Username or assigned code is incorrect."});try{const v=await verify(username);if(!v.ok||!v.isAdmin)return r.status(403).json({ok:false,message:v.message||"This account is no longer in the top five JAGC ranks."});const token=crypto.randomBytes(32).toString("base64url");sessions.set(token,{username:v.username,expires:Date.now()+SESSION_TTL});r.json({ok:true,isAdmin:true,username:v.username,rankName:v.rankName,sessionToken:token})}catch(e){console.error(e);r.status(502).json({ok:false,message:"Could not check Roblox right now."})}});
app.put("/api/admin-data",async(q,r)=>{const s=sessionFor(q);if(!s)return r.status(401).json({message:"Session expired. Verify again with your reusable code."});try{const v=await verify(s.username);if(!v.ok||!v.isAdmin){for(const [k,x] of sessions)if(x.username.toLowerCase()===s.username.toLowerCase())sessions.delete(k);return r.status(403).json({message:"Access revoked: this account left the group or is no longer in the top five ranks."})}const d=q.body?.data;if(!d||!["hicom","investigative","legal","personnel","cases"].every(k=>Array.isArray(d[k])))return r.status(400).json({message:"Invalid database."});d.blacklist=Array.isArray(d.blacklist)?d.blacklist:[];save(d);r.json({ok:true})}catch(e){console.error(e);r.status(502).json({message:"Could not recheck Roblox rank. Try again."})}});

app.post("/api/admin-roster-sync", async (req,res) => {
  const s=sessionFor(req);
  if(!s) return res.status(401).json({ok:false,message:"Administrator session expired."});
  try {
    const live=await verify(s.username);
    if(!live.ok||!live.isAdmin) return res.status(403).json({ok:false,message:"Administrator rank is no longer eligible."});
    const result=await syncPersonnelRoster();
    return res.status(result.ok?200:502).json(result);
  } catch(e) { return res.status(502).json({ok:false,message:"Could not verify administrator or refresh roster."}); }
});
app.get("/api/roster-sync-status",(_,res)=>res.json({running:rosterSyncRunning,lastSync:lastRosterSync,intervalHours:24}));

function parseRobloxInput(value){
  const raw=String(value||"").trim();
  if(!raw) throw new Error("Enter a Roblox profile link, username, or user ID.");
  const idMatch=raw.match(/(?:users\/)?(\d{3,})(?:\/|$)/i);
  if(/^\d+$/.test(raw)) return {id:raw};
  if(idMatch && /roblox\.com/i.test(raw)) return {id:idMatch[1]};
  const name=raw.replace(/^@/,"");
  if(!/^[A-Za-z0-9_]{3,20}$/.test(name)) throw new Error("That does not look like a valid Roblox username or profile link.");
  return {username:name};
}
async function resolveRobloxUser(input){
  const parsed=parseRobloxInput(input);
  if(parsed.id){
    const u=await getJson(`https://users.roblox.com/v1/users/${parsed.id}`);
    return {id:String(u.id),name:u.name,displayName:u.displayName,created:u.created,description:u.description||"",isBanned:!!u.isBanned};
  }
  const result=await getJson("https://users.roblox.com/v1/usernames/users",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({usernames:[parsed.username],excludeBannedUsers:false})});
  const found=result.data?.[0]; if(!found) throw new Error("Roblox username not found.");
  const u=await getJson(`https://users.roblox.com/v1/users/${found.id}`);
  return {id:String(u.id),name:u.name,displayName:u.displayName,created:u.created,description:u.description||"",isBanned:!!u.isBanned};
}
async function optionalJson(url){
  try { return {data:await getJson(url),error:null,status:200}; }
  catch(e) {
    const m=String(e.message||e), status=(m.match(/HTTP\s+(\d{3})/)||[])[1]||null;
    return {data:null,error:m,status:status?Number(status):null};
  }
}
app.get("/api/bgc",async(req,res)=>{
  try{
    const user=await resolveRobloxUser(req.query.profile);
    const [groupResult,friendResult,badgeResult]=await Promise.all([
      optionalJson(`https://groups.roblox.com/v2/users/${user.id}/groups/roles`),
      optionalJson(`https://friends.roblox.com/v1/users/${user.id}/friends?limit=100&sortOrder=Asc`),
      optionalJson(`https://badges.roblox.com/v1/users/${user.id}/badges?limit=100&sortOrder=Desc`)
    ]);
    let friendsCountResult={data:null,error:null,status:null};
    if(!friendResult.data) {
      friendsCountResult=await optionalJson(`https://friends.roblox.com/v1/users/${user.id}/friends/count`);
    }
    const groups=groupResult.data, friends=friendResult.data, badges=badgeResult.data;
    const db=load(); const matches=(db.blacklist||[]).filter(x=>String(x.userId)===user.id);
    const friendCount=friendResult.data ? (friends?.data||[]).length : (friendsCountResult.data?.count ?? null);
    const apiErrors={
      groups:groupResult.error,
      friends:friendResult.error,
      friendsCount:friendsCountResult.error,
      badges:badgeResult.error
    };
    const apiStatus={
      groups:groupResult.status,
      friends:friendResult.status,
      friendsCount:friendsCountResult.status,
      badges:badgeResult.status
    };
    res.json({ok:true,user,
      groups:(groups?.data||[]).map(x=>({groupName:x.group?.name||"Unknown group",groupId:x.group?.id,rankName:x.role?.name||"Unknown",rank:x.role?.rank??null})),
      friends:(friends?.data||[]).slice(0,25).map(x=>({name:x.name,displayName:x.displayName,id:x.id})),
      friendsCount,
      badges:(badges?.data||[]).slice(0,25).map(x=>({name:x.name,description:x.description,awarded:x.awardedDate})),
      availability:{groups:!!groups,friends:!!friends,badges:!!badges},
      apiErrors,apiStatus,blacklist:matches});
  }catch(e){res.status(400).json({ok:false,message:e.message||"Background check failed."})}
});
function requireAdmin(req,res,next){
 const s=sessionFor(req); if(!s)return res.status(401).json({ok:false,message:"Verify as a JAGC administrator first."});
 verify(s.username).then(v=>{if(!v.ok||!v.isAdmin)return res.status(403).json({ok:false,message:"Administrator access is no longer valid."});req.jagcAdmin=s.username;next()}).catch(()=>res.status(502).json({ok:false,message:"Could not verify administrator with Roblox."}));
}
app.post("/api/blacklist",requireAdmin,(req,res)=>{
 const userId=String(req.body?.userId||"").trim(),username=String(req.body?.username||"").trim(),discordId=String(req.body?.discordId||"").trim(),reason=String(req.body?.reason||"").trim(),length=String(req.body?.length||"").trim(),type=String(req.body?.type||"Appealable").trim(),approvedBy=String(req.body?.approvedBy||"").trim(),division=String(req.body?.division||"JAGC").trim();
 if(!/^\d{3,}$/.test(userId)||!reason)return res.status(400).json({ok:false,message:"A numeric Roblox user ID and reason are required."});
 if(!["Appealable","Unappealable"].includes(type))return res.status(400).json({ok:false,message:"Type must be Appealable or Unappealable."});
 const d=load();d.blacklist=d.blacklist||[];
 if(d.blacklist.some(x=>String(x.userId)===userId))return res.status(409).json({ok:false,message:"That Roblox ID is already listed."});
 d.blacklist.push({userId,username,discordId,reason,length,type,approvedBy,division,addedBy:req.jagcAdmin,addedAt:new Date().toISOString(),source:"JAGC website"});
 save(d);res.json({ok:true,blacklist:d.blacklist});
});
app.delete("/api/blacklist/:userId",requireAdmin,(req,res)=>{
 const d=load();d.blacklist=(d.blacklist||[]).filter(x=>String(x.userId)!==String(req.params.userId));save(d);res.json({ok:true,blacklist:d.blacklist});
});
app.post("/api/blacklist/sync-discord",requireAdmin,async(req,res)=>{
 const token=process.env.DISCORD_BOT_TOKEN,channel=process.env.JAGC_BLACKLIST_CHANNEL_ID||"1425604176762638407";
 const admins=(process.env.JAGC_DISCORD_ADMIN_IDS||"").split(",").map(x=>x.trim()).filter(Boolean);
 if(!token)return res.status(503).json({ok:false,message:"Set DISCORD_BOT_TOKEN in your hosting environment before syncing."});
 if(!admins.length)return res.status(503).json({ok:false,message:"Set JAGC_DISCORD_ADMIN_IDS to the Discord user IDs allowed to create blacklist records."});
 try{
  let messages=[],before="";
  for(let page=0;page<5;page++){
   const url=`https://discord.com/api/v10/channels/${channel}/messages?limit=100${before?"&before="+before:""}`;
   const r=await fetch(url,{headers:{Authorization:"Bot "+token}});
   if(!r.ok)throw new Error("Discord returned HTTP "+r.status+". Check bot access and channel permissions.");
   const batch=await r.json();if(!batch.length)break;messages=messages.concat(batch);before=batch[batch.length-1].id;if(batch.length<100)break;
  }
  const records=[];
  for(const m of messages){
   if(!admins.includes(String(m.author?.id)))continue;
   const text=[m.content,...(m.embeds||[]).flatMap(e=>[e.title,e.description,...(e.fields||[]).flatMap(f=>[f.name,f.value])])].filter(Boolean).join("\n");
   const field=(label)=>{const match=text.match(new RegExp("(?:^|\\\\n)\\\\s*"+label+"\\\\s*[:#]\\\\s*([^\\\\n]+)","i"));return match?.[1]?.trim()||""};
   const userId=field("Roblox\\\\s*ID")||field("User\\\\s*ID")||field("ID");
   const reason=field("Reason"),username=field("Username"),discordId=field("Discord\\\\s*ID"),length=field("Length"),rawType=field("Type"),approvedBy=field("Approved\\\\s*by"),postedAddedBy=field("Added\\\\s*by"),date=field("Date");
   const type=/unappealable/i.test(rawType)?"Unappealable":"Appealable";
   const division=field("Division")||field("List");
   if(/^\\d{3,}$/.test(userId)&&reason)records.push({userId,username,discordId,reason,length,type,approvedBy,division:division||"Discord blacklist",addedBy:postedAddedBy||m.author.username||m.author.id,addedAt:date?new Date(date).toISOString():m.timestamp,source:"Discord",sourceMessageId:m.id});
  }
  const d=load();d.blacklist=records;save(d);res.json({ok:true,count:records.length,blacklist:records});
 }catch(e){res.status(502).json({ok:false,message:e.message||"Discord sync failed."})}
});

app.get("/api/health",(_,r)=>r.json({ok:true}));app.get("*",(_,r)=>r.sendFile(path.join(__dirname,"public","index.html")));app.listen(PORT,()=>{
  console.log("JAGC website on "+PORT);
  const scheduleNext = () => {
    const elapsed = lastRosterSync ? Date.now() - Date.parse(lastRosterSync) : ROSTER_SYNC_INTERVAL;
    const delay = Math.max(15000, ROSTER_SYNC_INTERVAL - elapsed);
    setTimeout(async () => { await syncPersonnelRoster(); scheduleNext(); }, delay);
  };
  scheduleNext();
});
