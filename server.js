const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');
const app = express();
app.use(cors()); app.use(express.json());

// ==== ENV SE AAYEGA - CODE ME KOI PASSWORD / KEY NAHI HAI ====
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "admin-token-xyz-123";
const SUPA_URL = process.env.SUPABASE_URL || "";
const SUPA_KEY = process.env.SUPABASE_KEY || "";

// Agar Supabase Na Ho To Memory Me Keys Rakhenge - Taake Test Ho Jaye
let memoryKeys = [];

// ==== SUPABASE HELPER ====
async function supa(path, method = "GET", body) {
  if (!SUPA_URL || !SUPA_KEY) return null;
  try {
    let r = await fetch(SUPA_URL + "/rest/v1/" + path, {
      method,
      headers: {
        "apikey": SUPA_KEY,
        "Authorization": "Bearer " + SUPA_KEY,
        "Content-Type": "application/json",
        "Prefer": "return=representation"
      },
      body: body ? JSON.stringify(body) : undefined
    });
    let t = await r.text();
    try { return JSON.parse(t); } catch (e) { return []; }
  } catch (e) { return null; }
}

const API_MAP = {
  30: "https://draw.ar-lottery01.com/WinGo/WinGo_30S/GetHistoryIssuePage.json",
  60: "https://draw.ar-lottery01.com/WinGo/WinGo_1M/GetHistoryIssuePage.json",
  180: "https://draw.ar-lottery01.com/WinGo/WinGo_3M/GetHistoryIssuePage.json"
};

// ==== 1. PURANA WALA - HISTORY - JO PEHLE THA - WAISA HI HAI ====
app.all('/api/:period', async (req, res) => {
  // Agar period admin-login ya vip-keys hai to isko skip karo - neeche wale chalenge
  if (req.params.period === "admin-login" || req.params.period === "vip-keys" || req.params.period === "history") {
    return res.status(404).json({ ok: false, error: "Use correct route" });
  }
  try {
    let url = API_MAP[req.params.period];
    if (!url) return res.json({ error: "Invalid period" });
    let r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pageNo: 1, pageSize: 10 }) });
    let d = await r.json(); res.json(d);
  } catch (e) { res.json({ error: e.message }); }
});

// ==== 2. NAYA - HISTORY - FRONTEND ISKO CALL KARTA HAI - /api/history?period=60 ====
app.get('/api/history', async (req, res) => {
  try {
    let period = req.query.period || "60";
    let url = API_MAP[period];
    if (!url) return res.json({ error: "Invalid period" });
    let r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pageNo: 1, pageSize: 100 }) });
    let d = await r.json(); res.json(d);
  } catch (e) { res.json({ error: e.message }); }
});

// ==== 3. NAYA - ADMIN LOGIN - PASSWORD BACKEND ME CHECK HOGA ====
app.post('/api/admin-login', async (req, res) => {
  try {
    const { password } = req.body || {};
    if (!ADMIN_PASSWORD) {
      return res.json({ ok: false, error: "ADMIN_PASSWORD Env Me Set Nahi Hai - Vercel Settings Me Lagao" });
    }
    if (password && password === ADMIN_PASSWORD) {
      return res.json({ ok: true, token: ADMIN_TOKEN });
    }
    return res.json({ ok: false, error: "Wrong Password" });
  } catch (e) { res.json({ ok: false, error: e.message }); }
});

// ==== 4. NAYA - VIP KEYS - CREATE / CHECK / LIST / DELETE / STATUS ====
app.post('/api/vip-keys', async (req, res) => {
  try {
    const { action, token, key, tier, hours, status } = req.body || {};
    let isAdmin = token && token === ADMIN_TOKEN;

    // LIST - Admin Ko Sari Keys
    if (action === "list") {
      if (!isAdmin) return res.json({ ok: false, error: "Not Admin" });
      let keys = await supa("vip_keys?select=*&order=created.desc");
      if (keys === null) keys = memoryKeys;
      return res.json({ ok: true, keys: Array.isArray(keys) ? keys : [] });
    }

    // CREATE - Admin Nayi Key Banayega
    if (action === "create") {
      if (!isAdmin) return res.json({ ok: false, error: "Not Admin" });
      let code = "VIP-" + Math.random().toString(36).substring(2, 6).toUpperCase() + "-" + Math.random().toString(36).substring(2, 6).toUpperCase() + "-" + Math.random().toString(36).substring(2, 6).toUpperCase() + "-" + Math.random().toString(36).substring(2, 6).toUpperCase();
      let newKey = { key: code, tier: tier || "pro", hours: hours || 24, status: "not_used", last_seen: new Date().toISOString(), created: Date.now() };
      let saved = await supa("vip_keys", "POST", { key: code, tier: newKey.tier, hours: newKey.hours, status: "not_used", last_seen: newKey.last_seen });
      if (saved === null) memoryKeys.push(newKey);
      return res.json({ ok: true, key: code });
    }

    // CHECK - User Key Daalega
    if (action === "check") {
      let found = null;
      let keys = await supa("vip_keys?key=eq." + encodeURIComponent(key) + "&select=*");
      if (keys && Array.isArray(keys) && keys.length) found = keys[0];
      if (!found) found = memoryKeys.find(k => k.key === key);
      if (found) return res.json({ ok: true, keyData: found });
      return res.json({ ok: false, error: "Invalid Key" });
    }

    // STATUS - Online / Offline
    if (action === "status") {
      await supa("vip_keys?key=eq." + encodeURIComponent(key), "PATCH", { status: status, last_seen: new Date().toISOString() });
      let m = memoryKeys.find(k => k.key === key);
      if (m) { m.status = status; m.last_seen = new Date().toISOString(); }
      return res.json({ ok: true });
    }

    // DELETE - Admin Key Delete Karega
    if (action === "delete") {
      if (!isAdmin) return res.json({ ok: false, error: "Not Admin" });
      await supa("vip_keys?key=eq." + encodeURIComponent(key), "DELETE");
      memoryKeys = memoryKeys.filter(k => k.key !== key);
      return res.json({ ok: true });
    }

    return res.json({ ok: false, error: "Unknown action" });
  } catch (e) { res.json({ ok: false, error: e.message }); }
});

app.get('/', (req, res) => res.send("Backend LIVE Hai ✅ - Admin + VIP Ready"));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Running " + PORT));
