const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');
const app = express();
app.use(cors()); app.use(express.json());
const API_MAP = {
  30: "https://draw.ar-lottery01.com/WinGo/WinGo_30S/GetHistoryIssuePage.json",
  60: "https://draw.ar-lottery01.com/WinGo/WinGo_1M/GetHistoryIssuePage.json",
  180: "https://draw.ar-lottery01.com/WinGo/WinGo_3M/GetHistoryIssuePage.json"
};
app.all('/api/:period', async (req, res) => {
  try {
    let url = API_MAP[req.params.period];
    let r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pageNo: 1, pageSize: 10 }) });
    let d = await r.json(); res.json(d);
  } catch (e) { res.json({ error: e.message }); }
});
app.get('/', (req, res) => res.send("Backend LIVE Hai ✅"));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Running " + PORT));
