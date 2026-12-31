const express=require("express"),path=require("path"),fs=require("fs"),crypto=require("crypto");
const app=express(),PORT=process.env.PORT||3000,GROUP_ID="34475042",DATA_FILE=process.env.DATA_FILE||path.join(__dirname,"data.json");
const sessions=new Map(),attempts=new Map(),SESSION_TTL=5*60*1000;
app.disable("x-powered-by");app.use(express.json({limit:"2mb"}));app.use(express.static(path.join(__dirname,"public")));
function load(){try{const d=JSON.parse(fs.readFileSync(DATA_FILE,"utf8"));if(["hicom","investigative","legal","personnel","cases"].every(k=>Array.isArray(d[k])))return d}catch(e){console.error(e.message)}return {hicom:[],investigative:[],legal:[],personnel:[],cases:[]}}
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
app.put("/api/admin-data",async(q,r)=>{const s=sessionFor(q);if(!s)return r.status(401).json({message:"Session expired. Verify again with your reusable code."});try{const v=await verify(s.username);if(!v.ok||!v.isAdmin){for(const [k,x] of sessions)if(x.username.toLowerCase()===s.username.toLowerCase())sessions.delete(k);return r.status(403).json({message:"Access revoked: this account left the group or is no longer in the top five ranks."})}const d=q.body?.data;if(!d||!["hicom","investigative","legal","personnel","cases"].every(k=>Array.isArray(d[k])))return r.status(400).json({message:"Invalid database."});save(d);r.json({ok:true})}catch(e){console.error(e);r.status(502).json({message:"Could not recheck Roblox rank. Try again."})}});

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
app.get("/api/health",(_,r)=>r.json({ok:true}));app.get("*",(_,r)=>r.sendFile(path.join(__dirname,"public","index.html")));app.listen(PORT,()=>{
  console.log("JAGC website on "+PORT);
  const scheduleNext = () => {
    const elapsed = lastRosterSync ? Date.now() - Date.parse(lastRosterSync) : ROSTER_SYNC_INTERVAL;
    const delay = Math.max(15000, ROSTER_SYNC_INTERVAL - elapsed);
    setTimeout(async () => { await syncPersonnelRoster(); scheduleNext(); }, delay);
  };
  scheduleNext();
});

// Optional Discord BGC/blacklist bot. The website remains available if no bot token is configured.
try { require("./discord-bot").startBot().catch(e => console.error("Discord bot startup failed:", e.message)); }
catch (e) { console.error("Discord bot could not be started:", e.message); }
