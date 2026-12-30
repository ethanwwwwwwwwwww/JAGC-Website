const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const GROUP_ID = "34475042";
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, "data.json");
const FETCH_TIMEOUT_MS = 12000;

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

function loadData() {
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    if (data && Array.isArray(data.units) && Array.isArray(data.ranks) && Array.isArray(data.personnel)) return data;
  } catch (err) {
    console.error("Could not read site data:", err.message);
  }
  return { units: [], ranks: [], personnel: [] };
}
function saveData(data) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tempFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2));
  fs.renameSync(tempFile, DATA_FILE);
}
async function robloxJson(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: { "Accept": "application/json", ...(options.headers || {}) }
    });
    if (!response.ok) {
      const error = new Error(`Roblox returned HTTP ${response.status}.`);
      error.status = response.status;
      throw error;
    }
    return await response.json();
  } catch (err) {
    if (err.name === "AbortError") throw new Error("Roblox took too long to respond. Please try again.");
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
async function verifyLeadership(username) {
  const lookup = await robloxJson("https://users.roblox.com/v1/usernames/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false })
  });
  const user = lookup.data && lookup.data[0];
  if (!user) return { ok: false, message: "That Roblox username was not found. Check the spelling and try again." };

  const [userGroups, groupInfo] = await Promise.all([
    robloxJson(`https://groups.roblox.com/v2/users/${encodeURIComponent(user.id)}/groups/roles`),
    robloxJson(`https://groups.roblox.com/v1/groups/${GROUP_ID}/roles`)
  ]);

  const membership = (userGroups.data || []).find(item => String(item.group && item.group.id) === GROUP_ID);
  if (!membership) return { ok: false, message: "This Roblox account is not a member of the JAGC main group." };

  const roles = (groupInfo.roles || []).slice().sort((a, b) => Number(b.rank) - Number(a.rank));
  const topThreeRanks = roles.slice(0, 3).map(role => Number(role.rank));
  const rank = Number(membership.role && membership.role.rank);
  return {
    ok: true,
    username: user.name,
    displayName: user.displayName,
    rankName: membership.role && membership.role.name || "Unknown rank",
    rank,
    isAdmin: topThreeRanks.includes(rank)
  };
}

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "JAGC website" }));

app.post("/api/verify", async (req, res) => {
  const username = String(req.body && req.body.username || "").trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return res.status(400).json({ ok: false, message: "Enter a valid Roblox username (3–20 letters, numbers, or underscores)." });
  }
  try {
    res.json(await verifyLeadership(username));
  } catch (err) {
    console.error("Roblox verification error:", err.message);
    res.status(502).json({
      ok: false,
      message: err.message.startsWith("Roblox returned HTTP")
        ? "Roblox is temporarily limiting or refusing the request. Please wait a moment and try again."
        : "The website server could not reach Roblox. Please try again shortly."
    });
  }
});

app.get("/api/public-data", (_req, res) => res.json(loadData()));

app.put("/api/admin-data", async (req, res) => {
  try {
    const username = String(req.body && req.body.username || "").trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
      return res.status(400).json({ message: "A valid Roblox username is required." });
    }
    const verification = await verifyLeadership(username);
    if (!verification.ok || !verification.isAdmin) {
      return res.status(403).json({ message: "Administrator access denied. Only the top three JAGC main-group ranks can edit this website." });
    }
    const data = req.body.data;
    if (!data || !Array.isArray(data.units) || !Array.isArray(data.ranks) || !Array.isArray(data.personnel)) {
      return res.status(400).json({ message: "Invalid website data." });
    }
    saveData(data);
    res.json({ ok: true });
  } catch (err) {
    console.error("Admin save error:", err.message);
    res.status(502).json({ message: "Could not verify administrator access with Roblox. Please try again." });
  }
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`JAGC website running on port ${PORT}`));
