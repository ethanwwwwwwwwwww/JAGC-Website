const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const fs = require("fs");
const path = require("path");

const TOKEN = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID = process.env.DISCORD_GUILD_ID || "1425183361864958018";
const BLACKLIST_CHANNEL_ID = process.env.JAGC_BLACKLIST_CHANNEL_ID || "1425604176762638407";
const ADMIN_IDS = new Set(String(process.env.JAGC_DISCORD_ADMIN_IDS || "").split(",").map(x => x.trim()).filter(Boolean));
const STORE = process.env.BLACKLIST_FILE || path.join(__dirname, "blacklist.json");

function readStore() {
  try { const d = JSON.parse(fs.readFileSync(STORE, "utf8")); return { records: Array.isArray(d.records) ? d.records : [], removed: Array.isArray(d.removed) ? d.removed : [] }; }
  catch { return { records: [], removed: [] }; }
}
function writeStore(d) {
  fs.mkdirSync(path.dirname(STORE), { recursive: true });
  const tmp = STORE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, STORE);
}
function isAdmin(interaction) { return ADMIN_IDS.has(interaction.user.id); }
function parseRecord(text, author, messageId, url) {
  const get = (names) => {
    const re = new RegExp("^(?:" + names.join("|") + ")\\s*:\\s*(.+)$", "im");
    return (text.match(re) || [])[1]?.trim() || "";
  };
  const userId = get(["Roblox\\s*ID", "User\\s*ID", "ID"]);
  const reason = get(["Reason", "Offense", "Details"]);
  if (!/^\d{5,20}$/.test(userId) || !reason) return null;
  return { userId, username: get(["Username", "Roblox\\s*Username"]) || "Unknown", reason, division: get(["Division", "List", "Branch"]) || "JAGC", addedBy: author, date: new Date().toISOString(), sourceMessageId: messageId, sourceUrl: url || "" };
}
async function getJson(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { Accept: "application/json", ...(options.headers || {}) }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error("Roblox returned HTTP " + res.status);
  return res.json();
}
async function resolveUser(input) {
  const raw = String(input || "").trim();
  const idMatch = raw.match(/(?:users\/)?(\d{5,20})(?:\/|$)/);
  if (idMatch) {
    const id = idMatch[1], u = await getJson(`https://users.roblox.com/v1/users/${id}`);
    return { id: String(u.id), name: u.name, displayName: u.displayName, created: u.created, description: u.description || "" };
  }
  const username = raw.replace(/^@/, "").replace(/\/+$/, "").split("/").pop();
  const result = await getJson("https://users.roblox.com/v1/usernames/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }) });
  const found = result.data?.[0]; if (!found) throw new Error("Roblox username was not found.");
  const u = await getJson(`https://users.roblox.com/v1/users/${found.id}`);
  return { id: String(u.id), name: u.name, displayName: u.displayName, created: u.created, description: u.description || "" };
}
async function groupsFor(id) {
  const x = await getJson(`https://groups.roblox.com/v2/users/${id}/groups/roles`);
  return (x.data || []).map(g => ({ name: g.group?.name || "Unknown group", id: String(g.group?.id || ""), rank: g.role?.rank ?? "?", role: g.role?.name || "Unknown" }));
}
async function friendsFor(id) {
  const x = await getJson(`https://friends.roblox.com/v1/users/${id}/friends`);
  return (x.data || []).map(f => f.name).slice(0, 20);
}
async function badgesFor(id) {
  const x = await getJson(`https://badges.roblox.com/v1/users/${id}/badges?limit=100&sortOrder=Desc`);
  return (x.data || []).slice(0, 15).map(b => b.name);
}
async function syncBlacklist(client) {
  const channel = await client.channels.fetch(BLACKLIST_CHANNEL_ID);
  if (!channel?.isTextBased() || !channel.messages) throw new Error("Blacklist channel is not readable by the bot.");
  const store = readStore(), known = new Map(store.records.map(r => [String(r.userId), r]));
  let before;
  for (let page = 0; page < 10; page++) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!batch.size) break;
    for (const msg of batch.values()) {
      if (!ADMIN_IDS.has(msg.author.id)) continue;
      const content = [msg.content, ...msg.embeds.map(e => [e.title, e.description, ...(e.fields || []).flatMap(f => [f.name, f.value])].filter(Boolean).join("\n"))].filter(Boolean).join("\n");
      const rec = parseRecord(content, msg.author.tag || msg.author.username, msg.id, msg.url);
      if (rec && !store.removed.includes(rec.userId)) known.set(rec.userId, rec);
    }
    before = batch.last()?.id;
    if (batch.size < 100) break;
  }
  store.records = [...known.values()].filter(r => !store.removed.includes(String(r.userId)));
  writeStore(store);
  return store;
}
const commands = [
  new SlashCommandBuilder().setName("bgc").setDescription("Run a public Roblox background check")
    .addSubcommand(s => s.setName("profile").setDescription("Check a Roblox profile").addStringOption(o => o.setName("profile").setDescription("Roblox profile link, username, or user ID").setRequired(true))),
  new SlashCommandBuilder().setName("blacklist").setDescription("JAGC blacklist administration")
    .addSubcommand(s => s.setName("add").setDescription("Add a Roblox account to the blacklist").addStringOption(o => o.setName("roblox_id").setDescription("Numeric Roblox user ID").setRequired(true)).addStringOption(o => o.setName("reason").setDescription("Reason for the listing").setRequired(true)).addStringOption(o => o.setName("division").setDescription("Division or list name").setRequired(true)).addStringOption(o => o.setName("username").setDescription("Roblox username (optional)")))
    .addSubcommand(s => s.setName("remove").setDescription("Remove a Roblox account from the blacklist").addStringOption(o => o.setName("roblox_id").setDescription("Numeric Roblox user ID").setRequired(true)))
    .addSubcommand(s => s.setName("search").setDescription("Search blacklist by Roblox user ID").addStringOption(o => o.setName("roblox_id").setDescription("Numeric Roblox user ID").setRequired(true)))
    .addSubcommand(s => s.setName("list").setDescription("Show a short blacklist list"))
];
async function startBot() {
  if (!TOKEN) { console.log("Discord bot disabled: DISCORD_BOT_TOKEN is not configured."); return; }
  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });
  client.once("ready", async () => {
    console.log(`JAGC Discord bot logged in as ${client.user.tag}`);
    try {
      const rest = new REST({ version: "10" }).setToken(TOKEN);
      await rest.put(Routes.applicationGuildCommands(client.user.id, GUILD_ID), { body: commands.map(c => c.toJSON()) });
      console.log("JAGC slash commands registered.");
      await syncBlacklist(client);
    } catch (e) { console.error("JAGC Discord setup/sync failed:", e.message); }
    setInterval(() => syncBlacklist(client).catch(e => console.error("Blacklist sync failed:", e.message)), 5 * 60 * 1000);
  });
  client.on("interactionCreate", async interaction => {
    if (!interaction.isChatInputCommand()) return;
    try {
      if (interaction.commandName === "bgc") {
        await interaction.deferReply();
        const profile = interaction.options.getString("profile", true);
        const u = await resolveUser(profile);
        const [groups, friends, badges] = await Promise.allSettled([groupsFor(u.id), friendsFor(u.id), badgesFor(u.id)]);
        const store = await syncBlacklist(client).catch(() => readStore());
        const match = store.records.find(r => String(r.userId) === u.id);
        const fmt = (result, render) => result.status === "fulfilled" ? render(result.value) : "Unavailable";
        const groupText = fmt(groups, x => x.length ? x.slice(0, 20).map(g => `• ${g.name} — ${g.role} (rank ${g.rank})`).join("\n") : "No public group memberships returned.");
        const friendText = fmt(friends, x => x.length ? x.join(", ") : "No public friends returned.");
        const badgeText = fmt(badges, x => x.length ? x.join(", ") : "No public badges returned.");
        const lines = [
          `**${u.displayName} (@${u.name})**`,
          `Roblox ID: \`${u.id}\``,
          `Account created: ${u.created ? new Date(u.created).toISOString().slice(0,10) : "Unavailable"}`,
          "",
          "**Groups and ranks**", groupText,
          "",
          "**Friends** (up to 20):", friendText,
          "",
          "**Recent badges** (up to 15):", badgeText,
          "",
          match ? `⚠️ **BLACKLIST MATCH**\nList: ${match.division}\nReason: ${match.reason}\nAdded by: ${match.addedBy}\nDate: ${match.date.slice(0,10)}\nSource: ${match.sourceUrl || "Local admin entry"}` : "✅ **No match in the JAGC blacklist records currently synced.**",
          "",
          "_This checks public Roblox information and JAGC records only; it does not identify alternate accounts or prove misconduct._"
        ];
        let output = lines.join("\n");
        if (output.length > 1900) output = output.slice(0, 1880) + "\n…";
        await interaction.editReply(output);
        return;
      }
      if (interaction.commandName === "blacklist") {
        if (!isAdmin(interaction)) return interaction.reply({ content: "You are not authorized to manage the JAGC blacklist.", ephemeral: true });
        const sub = interaction.options.getSubcommand(), store = readStore();
        if (sub === "add") {
          const id = interaction.options.getString("roblox_id", true).trim();
          const reason = interaction.options.getString("reason", true).trim();
          const division = interaction.options.getString("division", true).trim();
          const username = interaction.options.getString("username") || "Unknown";
          if (!/^\d{5,20}$/.test(id)) return interaction.reply({ content: "Enter a numeric Roblox user ID.", ephemeral: true });
          const rec = { userId:id, username, reason, division, addedBy:interaction.user.tag, date:new Date().toISOString(), sourceMessageId:"", sourceUrl:"" };
          store.removed = store.removed.filter(x => String(x) !== id);
          store.records = store.records.filter(x => String(x.userId) !== id); store.records.push(rec); writeStore(store);
          const channel = await client.channels.fetch(BLACKLIST_CHANNEL_ID);
          const msg = await channel.send(`Roblox ID: ${id}\nUsername: ${username}\nReason: ${reason}\nDivision: ${division}\nAdded by: ${interaction.user.tag}`);
          rec.sourceMessageId = msg.id; rec.sourceUrl = msg.url; writeStore(store);
          return interaction.reply({ content: `Added **${id}** to the JAGC blacklist and logged it in the source channel.`, ephemeral: true });
        }
        const id = interaction.options.getString("roblox_id");
        if (sub === "remove") {
          if (!/^\d{5,20}$/.test(id)) return interaction.reply({ content: "Enter a numeric Roblox user ID.", ephemeral: true });
          store.records = store.records.filter(x => String(x.userId) !== id); if (!store.removed.includes(id)) store.removed.push(id); writeStore(store);
          return interaction.reply({ content: `Removed **${id}** from active blacklist records. Older channel messages will be ignored unless re-added by an administrator.`, ephemeral: true });
        }
        if (sub === "search") {
          const r = store.records.find(x => String(x.userId) === id);
          return interaction.reply({ content: r ? `**${r.username} (${r.userId})**\nList: ${r.division}\nReason: ${r.reason}\nAdded by: ${r.addedBy}\nDate: ${r.date.slice(0,10)}` : "No active record found.", ephemeral: true });
        }
        if (sub === "list") {
          const rows = store.records.slice(0, 25).map(r => `• ${r.username} — ${r.userId} — ${r.division}`);
          return interaction.reply({ content: rows.length ? rows.join("\n") : "The blacklist is currently empty.", ephemeral: true });
        }
      }
    } catch (e) {
      console.error("JAGC Discord command failed:", e);
      const msg = "The request could not be completed. Check the bot's Roblox/API and Discord permissions.";
      if (interaction.deferred || interaction.replied) await interaction.followUp({ content: msg, ephemeral: true }).catch(() => {});
      else await interaction.reply({ content: msg, ephemeral: true }).catch(() => {});
    }
  });
  await client.login(TOKEN);
}
module.exports = { startBot };
