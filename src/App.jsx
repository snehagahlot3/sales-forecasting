import { useState, useEffect, useRef, useCallback } from "react";
import { AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, ReferenceLine } from "recharts";

// ═══════════════════════════════════════════════════════════
//  SAMPLE DATA GENERATOR — auto-loads, no CSV needed
// ═══════════════════════════════════════════════════════════
function generateSampleData() {
  const rows = [];
  const start = new Date("2024-01-01");
  for (let i = 0; i < 400; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const t = i / 400;
    const trend = 42000 + t * 28000 + Math.sin(t * Math.PI) * 8000;
    const weekly = Math.sin((i / 7) * 2 * Math.PI) * 3200 + Math.cos((i / 7) * 2 * Math.PI) * 900;
    const monthly = Math.sin((i / 30.5) * 2 * Math.PI) * 5500;
    const quarterly = Math.sin((i / 91) * 2 * Math.PI) * 4000;
    const noise = (Math.random() - 0.5) * 3500;
    const spike = (i === 90 || i === 180 || i === 270 || i === 360) ? 15000 * Math.random() : 0;
    const sales = Math.max(18000, trend + weekly + monthly + quarterly + noise + spike);
    rows.push({ date: d, sales: Math.round(sales), ds: d.toISOString().split("T")[0] });
  }
  return rows;
}

// ═══════════════════════════════════════════════════════════
//  FORECASTING ENGINE
// ═══════════════════════════════════════════════════════════
function linReg(data) {
  const n = data.length;
  let sx = 0, sy = 0, sxy = 0, sx2 = 0;
  data.forEach((d, i) => { sx += i; sy += d.sales; sxy += i * d.sales; sx2 += i * i; });
  const slope = (n * sxy - sx * sy) / (n * sx2 - sx * sx);
  const intercept = (sy - slope * sx) / n;
  return { slope, intercept };
}

function seasonFactors(data) {
  const bins = Array(7).fill(null).map(() => []);
  data.forEach(d => bins[d.date.getDay()].push(d.sales));
  const avgs = bins.map(b => b.length ? b.reduce((a, v) => a + v, 0) / b.length : 1);
  const mean = avgs.reduce((a, v) => a + v, 0) / 7;
  return avgs.map(a => a / mean);
}

function buildForecast(data, days) {
  const { slope, intercept } = linReg(data);
  const sf = seasonFactors(data);
  const residuals = data.map((d, i) => d.sales - (intercept + slope * i) * sf[d.date.getDay()]);
  const std = Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / residuals.length);
  const last = new Date(data[data.length - 1].date);
  return Array.from({ length: days }, (_, k) => {
    const d = new Date(last); d.setDate(last.getDate() + k + 1);
    const idx = data.length + k;
    const base = (intercept + slope * idx) * sf[d.getDay()];
    return { date: d, ds: d.toISOString().split("T")[0], yhat: Math.round(base), yhat_upper: Math.round(base + 1.96 * std), yhat_lower: Math.round(Math.max(0, base - 1.96 * std)) };
  });
}

function stats(data, preds) {
  const total = data.reduce((s, d) => s + d.sales, 0);
  const avg = total / data.length;
  const last30 = data.slice(-30), prev30 = data.slice(-60, -30);
  const r30 = last30.reduce((s, d) => s + d.sales, 0) / last30.length;
  const p30 = prev30.length ? prev30.reduce((s, d) => s + d.sales, 0) / prev30.length : r30;
  const growth = ((r30 - p30) / p30) * 100;
  const foreTotal = preds.reduce((s, d) => s + d.yhat, 0);
  const { slope } = linReg(data);
  const sf = seasonFactors(data);
  const peakDow = sf.indexOf(Math.max(...sf));
  const lowDow = sf.indexOf(Math.min(...sf));
  return { total, avg, growth, foreTotal, r30, slope, sf, peakDow, lowDow };
}

// ═══════════════════════════════════════════════════════════
//  FORMATTERS
// ═══════════════════════════════════════════════════════════
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
const rupee = n => n >= 1e7 ? `₹${(n/1e7).toFixed(2)}CR` : n >= 1e5 ? `₹${(n/1e5).toFixed(1)}L` : `₹${Math.round(n).toLocaleString()}`;
const short = n => n >= 1e5 ? `₹${(n/1e5).toFixed(1)}L` : `₹${Math.round(n/1000)}K`;

// ═══════════════════════════════════════════════════════════
//  GROQ API
// ═══════════════════════════════════════════════════════════
async function callGroq(prompt) {
  const res = await fetch("https://sales-forecasting-2q4y.onrender.com/api/insights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      max_tokens: 900,
      messages: [
        { role: "system", content: "You are a sharp, senior sales analyst. Give data-driven business insights. Be direct and specific. Use numbers. No filler." },
        { role: "user", content: prompt }
      ]
    })
  });
  if (!res.ok) { const e = await res.json(); throw new Error(e.error?.message || "Groq API error"); }
  const j = await res.json();
  return j.choices[0].message.content;
}

// ═══════════════════════════════════════════════════════════
//  CUSTOM TOOLTIP
// ═══════════════════════════════════════════════════════════
const CRTTip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "#0a0a0a", border: "1px solid #39ff14", padding: "8px 14px", fontFamily: "'Courier New', monospace", fontSize: 11 }}>
      <div style={{ color: "#666", marginBottom: 3 }}>{label}</div>
      {payload.map((p, i) => p.value != null && (
        <div key={i} style={{ color: p.color || "#39ff14" }}>{p.name?.toUpperCase()}: {short(p.value)}</div>
      ))}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════
//  TYPEWRITER HOOK
// ═══════════════════════════════════════════════════════════
function useTypewriter(text, speed = 12) {
  const [displayed, setDisplayed] = useState("");
  useEffect(() => {
    setDisplayed("");
    if (!text) return;
    let i = 0;
    const t = setInterval(() => {
      setDisplayed(text.slice(0, ++i));
      if (i >= text.length) clearInterval(t);
    }, speed);
    return () => clearInterval(t);
  }, [text, speed]);
  return displayed;
}

// ═══════════════════════════════════════════════════════════
//  MAIN APP
// ═══════════════════════════════════════════════════════════
export default function App() {
  const [data, setData] = useState(null);
  const [preds, setPreds] = useState(null);
  const [st, setSt] = useState(null);
  const [fdays, setFdays] = useState(30);
  const [tab, setTab] = useState("OVERVIEW");
  const [insight, setInsight] = useState("");
  const [insightLoading, setInsightLoading] = useState(false);
  const [insightError, setInsightError] = useState("");
  const [bootLines, setBootLines] = useState([]);
  const [booted, setBooted] = useState(false);
  const [csvError, setCsvError] = useState("");
  const fileRef = useRef();
  const typed = useTypewriter(insight, 8);

  // ── Boot sequence
  useEffect(() => {
    const lines = [
      "SALESCAST-OS v2.4.1 .............. INIT",
      "LOADING FORECASTING ENGINE ........ OK",
      "REGRESSION MODULE ................. READY",
      "SEASONALITY DETECTOR .............. READY",
      "CONFIDENCE INTERVAL CALC .......... READY",
      "GROQ AI INTERFACE ................. STANDBY",
      "AUTO-LOADING SAMPLE DATASET ....... RUNNING",
    ];
    let i = 0;
    const t = setInterval(() => {
      setBootLines(prev => [...prev, lines[i++]]);
      if (i >= lines.length) { clearInterval(t); setTimeout(() => setBooted(true), 600); }
    }, 160);
    return () => clearInterval(t);
  }, []);

  // ── Auto-load sample data after boot
  useEffect(() => {
    if (!booted) return;
    const rows = generateSampleData();
    const p = buildForecast(rows, fdays);
    const s = stats(rows, p);
    setData(rows); setPreds(p); setSt(s);
  }, [booted]);

  const reforecast = (days) => {
    if (!data) return;
    const p = buildForecast(data, days);
    setSt(stats(data, p));
    setPreds(p);
    setFdays(days);
  };

  const handleCSV = (file) => {
    setCsvError("");
    const reader = new FileReader();
    reader.onload = e => {
      const lines = e.target.result.trim().split("\n");
      const rows = [];
      for (let i = 1; i < lines.length; i++) {
        const [d, v] = lines[i].split(",");
        const val = parseFloat((v || "").replace(/[^0-9.]/g, ""));
        if (d && !isNaN(val)) rows.push({ date: new Date(d.trim()), sales: val, ds: d.trim() });
      }
      if (rows.length < 14) { setCsvError("ERROR: Need at least 14 rows. Check CSV format: Date,Sales"); return; }
      rows.sort((a, b) => a.date - b.date);
      const p = buildForecast(rows, fdays);
      setData(rows); setPreds(p); setSt(stats(rows, p));
      setInsight(""); setInsightError("");
    };
    reader.readAsText(file);
  };

  const fetchInsight = async () => {
    if (!st) return;
    setInsightLoading(true); setInsight(""); setInsightError("");
    const prompt = `Sales data analysis:
- Period: ${data.length} days of historical data
- Total revenue: ${rupee(st.total)}
- Avg daily: ${short(st.avg)}
- Recent 30-day avg: ${short(st.r30)}
- MoM growth: ${st.growth.toFixed(1)}%
- Daily trend: ₹${Math.round(st.slope)}/day
- Peak sales day: ${DAYS[st.peakDow]} (${((st.sf[st.peakDow]-1)*100).toFixed(0)}% above avg)
- Weakest day: ${DAYS[st.lowDow]} (${((1-st.sf[st.lowDow])*100).toFixed(0)}% below avg)
- ${fdays}-day forecast total: ${rupee(st.foreTotal)}
- Best forecast day: ${short(Math.max(...preds.map(p=>p.yhat)))}

Give exactly 4 insights. Each starts with a tag like [TREND], [SEASONALITY], [FORECAST], [ACTION]. Each is 2-3 sentences. Be specific with numbers. No markdown, no bullets, plain text only.`;
    try {
      const txt = await callGroq(prompt);
      setInsight(txt);
    } catch (e) {
      setInsightError(`GROQ ERROR: ${e.message}`);
    }
    setInsightLoading(false);
  };

  // Chart data: last 120 historical + all forecast
  const chartData = data && preds ? [
    ...data.slice(-120).map(d => ({ date: d.ds.slice(5), actual: d.sales })),
    ...preds.map(p => ({ date: p.ds.slice(5), forecast: p.yhat, upper: p.yhat_upper, lower: p.yhat_lower }))
  ] : [];

  const G = "#39ff14"; // phosphor green
  const DIM = "#1a3a1a";
  const BG = "#060a06";
  const CARD = "#0a0f0a";
  const BORDER = "#1e3a1e";
  const AMBER = "#ffb300";
  const RED = "#ff4444";
  const MUTED = "#3a5c3a";

  if (!booted) return (
    <div style={{ background: BG, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Courier New', monospace" }}>
      <div style={{ width: 500 }}>
        <div style={{ color: G, fontSize: 20, fontWeight: "bold", marginBottom: 24, letterSpacing: 2 }}>
          ████ SALESCAST-OS ████
        </div>
        {bootLines.map((l, i) => (
          <div key={i} style={{ color: i < bootLines.length - 1 ? "#2a6a2a" : G, fontSize: 13, marginBottom: 4, animation: "fadeIn 0.2s ease" }}>{l}</div>
        ))}
        <div style={{ color: G, fontSize: 13, marginTop: 8, animation: "blink 1s infinite" }}>█</div>
      </div>
      <style>{`@keyframes blink{0%,100%{opacity:1}50%{opacity:0}} @keyframes fadeIn{from{opacity:0}to{opacity:1}}`}</style>
    </div>
  );

  return (
    <div style={{ background: BG, minHeight: "100vh", color: G, fontFamily: "'Courier New', monospace", fontSize: 13 }}>
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 6px; } ::-webkit-scrollbar-track { background: ${BG}; } ::-webkit-scrollbar-thumb { background: ${BORDER}; }
        .tab { background: none; border: 1px solid transparent; padding: 6px 18px; cursor: pointer; font-family: 'Courier New', monospace; font-size: 12px; letter-spacing: 2px; transition: all 0.15s; }
        .tab:hover { border-color: ${G}; color: ${G}; }
        .tab.on { border-color: ${G}; background: ${DIM}; color: ${G}; }
        .tab.off { color: ${MUTED}; border-color: transparent; }
        .crt-btn { background: ${DIM}; border: 1px solid ${G}; color: ${G}; padding: 8px 18px; font-family: 'Courier New', monospace; font-size: 12px; cursor: pointer; letter-spacing: 1px; transition: all 0.15s; }
        .crt-btn:hover { background: #1e5a1e; }
        .crt-input { background: #040704; border: 1px solid ${MUTED}; color: ${G}; padding: 8px 12px; font-family: 'Courier New', monospace; font-size: 12px; outline: none; width: 100%; }
        .crt-input:focus { border-color: ${G}; box-shadow: 0 0 6px #39ff1430; }
        .scanline { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.03) 2px, rgba(0,0,0,0.03) 4px); pointer-events: none; z-index: 1000; }
        .glow { text-shadow: 0 0 8px #39ff1480; }
        .card { background: ${CARD}; border: 1px solid ${BORDER}; }
        @keyframes flicker { 0%,100%{opacity:1} 50%{opacity:0.97} 92%{opacity:0.95} }
        .screen { animation: flicker 4s infinite; }
        .blink { animation: blink2 1s step-end infinite; }
        @keyframes blink2 { 0%,100%{opacity:1}50%{opacity:0} }
        .row-hover:hover { background: ${DIM}; }
        @keyframes slideIn { from{opacity:0;transform:translateX(-8px)} to{opacity:1;transform:translateX(0)} }
        .slide-in { animation: slideIn 0.3s ease; }
      `}</style>
      <div className="scanline" />

      {/* ── HEADER ── */}
      <div style={{ borderBottom: `1px solid ${BORDER}`, padding: "10px 28px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#040704" }}>
        <div>
          <span className="glow" style={{ fontSize: 16, fontWeight: "bold", letterSpacing: 3, color: G }}>▐ SALESCAST-OS</span>
          <span style={{ color: MUTED, marginLeft: 16, fontSize: 11, letterSpacing: 2 }}>FORECASTING TERMINAL v2.4</span>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          {["OVERVIEW", "FORECAST", "ANALYTICS", "AI_INTEL"].map(t => (
            <button key={t} className={`tab ${tab === t ? "on" : "off"}`} onClick={() => setTab(t)}>{t}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button className="crt-btn" style={{ fontSize: 11 }} onClick={() => fileRef.current?.click()}>▲ LOAD CSV</button>
          <input ref={fileRef} type="file" accept=".csv" style={{ display: "none" }} onChange={e => handleCSV(e.target.files[0])} />
          {preds && <button className="crt-btn" style={{ fontSize: 11, borderColor: AMBER, color: AMBER }} onClick={() => {
            const csv = ["Date,Forecast,Lower,Upper", ...preds.map(p => `${p.ds},${p.yhat},${p.yhat_lower},${p.yhat_upper}`)].join("\n");
            const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "forecast.csv"; a.click();
          }}>▼ EXPORT</button>}
          <div style={{ color: MUTED, fontSize: 11 }}>{new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase()}</div>
        </div>
      </div>

      {csvError && <div style={{ background: "#1a0000", border: `1px solid ${RED}`, padding: "8px 28px", color: RED, fontSize: 12 }}>{csvError}</div>}

      <div className="screen" style={{ padding: "20px 28px", maxWidth: 1300, margin: "0 auto" }}>

        {/* ── STATUS BAR ── */}
        {data && st && (
          <div style={{ display: "flex", gap: 0, marginBottom: 20, border: `1px solid ${BORDER}`, overflow: "hidden" }}>
            {[
              { l: "DATASET", v: `${data.length} RECORDS`, c: G },
              { l: "TOTAL REV", v: rupee(st.total), c: AMBER },
              { l: "AVG/DAY", v: short(st.avg), c: G },
              { l: "MoM GROWTH", v: `${st.growth >= 0 ? "+" : ""}${st.growth.toFixed(1)}%`, c: st.growth >= 0 ? G : RED },
              { l: "FORECAST", v: `${fdays}D / ${rupee(st.foreTotal)}`, c: AMBER },
              { l: "TREND", v: `${st.slope >= 0 ? "▲" : "▼"} ₹${Math.abs(Math.round(st.slope))}/DAY`, c: st.slope >= 0 ? G : RED },
            ].map((s, i) => (
              <div key={i} style={{ flex: 1, padding: "10px 16px", borderRight: i < 5 ? `1px solid ${BORDER}` : "none", background: i % 2 ? "#080d08" : CARD }}>
                <div style={{ color: MUTED, fontSize: 10, letterSpacing: 2, marginBottom: 3 }}>{s.l}</div>
                <div className="glow" style={{ color: s.c, fontSize: 14, fontWeight: "bold" }}>{s.v}</div>
              </div>
            ))}
          </div>
        )}

        {/* ══════════════ OVERVIEW TAB ══════════════ */}
        {tab === "OVERVIEW" && data && (
          <div className="slide-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Historical chart */}
            <div className="card" style={{ padding: "16px 20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <div>
                  <span style={{ color: AMBER, letterSpacing: 2 }}>■</span>
                  <span style={{ marginLeft: 8, letterSpacing: 2 }}>HISTORICAL SALES — {data[0].ds} TO {data[data.length - 1].ds}</span>
                </div>
                <span style={{ color: MUTED, fontSize: 11 }}>{data.length} DATA POINTS</span>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={data.map(d => ({ d: d.ds.slice(5), v: d.sales }))}>
                  <defs>
                    <linearGradient id="hg" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={G} stopOpacity={0.25} />
                      <stop offset="100%" stopColor={G} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="2 4" stroke="#112011" />
                  <XAxis dataKey="d" stroke={MUTED} tick={{ fontSize: 10, fill: MUTED }} interval={Math.floor(data.length / 9)} />
                  <YAxis stroke={MUTED} tick={{ fontSize: 10, fill: MUTED }} tickFormatter={short} />
                  <Tooltip content={({ active, payload, label }) => active && payload?.length ? (
                    <div style={{ background: "#0a0a0a", border: `1px solid ${G}`, padding: "8px 14px", fontFamily: "Courier New", fontSize: 11 }}>
                      <div style={{ color: MUTED }}>{label}</div>
                      <div style={{ color: G }}>SALES: {short(payload[0]?.value)}</div>
                    </div>
                  ) : null} />
                  <Area dataKey="v" stroke={G} strokeWidth={1.5} fill="url(#hg)" dot={false} name="Sales" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Weekly pattern + monthly bar side by side */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
              {/* DOW heatmap */}
              <div className="card" style={{ padding: "16px 20px" }}>
                <div style={{ marginBottom: 14, color: AMBER, letterSpacing: 2, fontSize: 12 }}>■ DAY-OF-WEEK PATTERN</div>
                <div style={{ display: "flex", gap: 6, alignItems: "flex-end", height: 120 }}>
                  {DAYS.map((day, i) => {
                    const f = st.sf[i];
                    const pct = Math.round((f - 1) * 100);
                    const h = Math.max(8, Math.round(f * 75));
                    const col = f >= 1.05 ? G : f >= 0.97 ? "#88cc44" : f >= 0.90 ? AMBER : RED;
                    return (
                      <div key={day} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
                        <div style={{ fontSize: 9, color: pct >= 0 ? G : RED }}>{pct >= 0 ? "+" : ""}{pct}%</div>
                        <div style={{ width: "100%", height: h, background: col, opacity: 0.8, transition: "height 0.5s" }} />
                        <div style={{ fontSize: 10, color: i === st.peakDow ? G : MUTED }}>{day}</div>
                      </div>
                    );
                  })}
                </div>
                <div style={{ marginTop: 12, fontSize: 11, color: MUTED }}>
                  PEAK: <span style={{ color: G }}>{DAYS[st.peakDow]}</span> &nbsp;|&nbsp; LOW: <span style={{ color: RED }}>{DAYS[st.lowDow]}</span>
                </div>
              </div>

              {/* Monthly avg bar */}
              <div className="card" style={{ padding: "16px 20px" }}>
                <div style={{ marginBottom: 14, color: AMBER, letterSpacing: 2, fontSize: 12 }}>■ MONTHLY AVERAGES</div>
                {(() => {
                  const byMonth = {};
                  data.forEach(d => {
                    const key = `${d.date.getFullYear()}-${String(d.date.getMonth() + 1).padStart(2, "0")}`;
                    if (!byMonth[key]) byMonth[key] = [];
                    byMonth[key].push(d.sales);
                  });
                  const entries = Object.entries(byMonth).slice(-12).map(([k, v]) => ({ m: k.slice(5) + " " + k.slice(2, 4), v: Math.round(v.reduce((a, b) => a + b) / v.length) }));
                  return (
                    <ResponsiveContainer width="100%" height={120}>
                      <BarChart data={entries} barSize={14}>
                        <XAxis dataKey="m" stroke={MUTED} tick={{ fontSize: 9, fill: MUTED }} />
                        <YAxis stroke={MUTED} tick={{ fontSize: 9, fill: MUTED }} tickFormatter={short} />
                        <Tooltip content={<CRTTip />} />
                        <Bar dataKey="v" fill={DIM} stroke={G} strokeWidth={1} name="avg" />
                      </BarChart>
                    </ResponsiveContainer>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════ FORECAST TAB ══════════════ */}
        {tab === "FORECAST" && preds && (
          <div className="slide-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Period selector */}
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ color: MUTED, letterSpacing: 2, fontSize: 11 }}>FORECAST PERIOD:</span>
              {[7, 14, 30, 60, 90].map(d => (
                <button key={d} className={`tab ${fdays === d ? "on" : "off"}`} onClick={() => reforecast(d)}>{d}D</button>
              ))}
              <span style={{ marginLeft: "auto", color: MUTED, fontSize: 11 }}>PROJECTED: <span style={{ color: AMBER }}>{rupee(st.foreTotal)}</span></span>
            </div>

            {/* Forecast chart */}
            <div className="card" style={{ padding: "16px 20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
                <div style={{ letterSpacing: 2 }}><span style={{ color: AMBER }}>■</span> FORECAST — NEXT {fdays} DAYS</div>
                <div style={{ display: "flex", gap: 20, fontSize: 11 }}>
                  {[["──── ACTUAL", G], ["- - - FORECAST", AMBER], ["░░░ 95% CI", MUTED]].map(([l, c]) => (
                    <span key={l} style={{ color: c }}>{l}</span>
                  ))}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={G} stopOpacity={0.2} /><stop offset="100%" stopColor={G} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="fg" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={AMBER} stopOpacity={0.2} /><stop offset="100%" stopColor={AMBER} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="2 4" stroke="#112011" />
                  <XAxis dataKey="date" stroke={MUTED} tick={{ fontSize: 9, fill: MUTED }} interval={Math.floor(chartData.length / 10)} />
                  <YAxis stroke={MUTED} tick={{ fontSize: 9, fill: MUTED }} tickFormatter={short} />
                  <Tooltip content={<CRTTip />} />
                  <Area dataKey="upper" stroke="none" fill={`${MUTED}18`} name="upper" />
                  <Area dataKey="lower" stroke="none" fill={BG} name="lower" />
                  <Area dataKey="actual" stroke={G} strokeWidth={1.5} fill="url(#ag)" dot={false} name="actual" />
                  <Area dataKey="forecast" stroke={AMBER} strokeWidth={1.5} fill="url(#fg)" dot={false} strokeDasharray="5 3" name="forecast" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Forecast table */}
            <div className="card" style={{ padding: "16px 20px", maxHeight: 320, overflow: "hidden", display: "flex", flexDirection: "column" }}>
              <div style={{ letterSpacing: 2, marginBottom: 12, color: AMBER, fontSize: 12 }}>■ PREDICTION TABLE [{fdays} ROWS]</div>
              <div style={{ overflowY: "auto", flex: 1 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead style={{ position: "sticky", top: 0, background: "#080d08" }}>
                    <tr>
                      {["#", "DATE", "DAY", "PREDICTED", "LOWER CI", "UPPER CI", "RANGE"].map(h => (
                        <th key={h} style={{ padding: "6px 12px", textAlign: "left", color: MUTED, fontSize: 10, letterSpacing: 2, borderBottom: `1px solid ${BORDER}` }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preds.map((p, i) => {
                      const isWeekend = p.date.getDay() === 0 || p.date.getDay() === 6;
                      const isPeak = p.yhat === Math.max(...preds.map(x => x.yhat));
                      return (
                        <tr key={i} className="row-hover" style={{ borderBottom: `1px solid #0d1a0d` }}>
                          <td style={{ padding: "5px 12px", color: MUTED, fontSize: 11 }}>{String(i + 1).padStart(2, "0")}</td>
                          <td style={{ padding: "5px 12px", color: G, fontSize: 11 }}>{p.ds}</td>
                          <td style={{ padding: "5px 12px", color: isWeekend ? AMBER : MUTED, fontSize: 11 }}>{DAYS[p.date.getDay()]}</td>
                          <td style={{ padding: "5px 12px", color: isPeak ? AMBER : G, fontWeight: isPeak ? "bold" : "normal", fontSize: 11 }}>{short(p.yhat)}{isPeak ? " ◄ PEAK" : ""}</td>
                          <td style={{ padding: "5px 12px", color: MUTED, fontSize: 11 }}>{short(p.yhat_lower)}</td>
                          <td style={{ padding: "5px 12px", color: MUTED, fontSize: 11 }}>{short(p.yhat_upper)}</td>
                          <td style={{ padding: "5px 12px", color: "#2a5a2a", fontSize: 11 }}>{short(p.yhat_upper - p.yhat_lower)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════ ANALYTICS TAB ══════════════ */}
        {tab === "ANALYTICS" && data && (
          <div className="slide-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Rolling 7-day avg */}
            <div className="card" style={{ padding: "16px 20px" }}>
              <div style={{ marginBottom: 14, letterSpacing: 2 }}><span style={{ color: AMBER }}>■</span> ROLLING 7-DAY AVERAGE vs RAW SALES</div>
              {(() => {
                const roll = data.map((d, i) => {
                  if (i < 6) return { d: d.ds.slice(5), raw: d.sales, roll7: null };
                  const slice = data.slice(i - 6, i + 1);
                  return { d: d.ds.slice(5), raw: d.sales, roll7: Math.round(slice.reduce((s, x) => s + x.sales, 0) / 7) };
                });
                return (
                  <ResponsiveContainer width="100%" height={240}>
                    <LineChart data={roll.slice(-180)}>
                      <CartesianGrid strokeDasharray="2 4" stroke="#112011" />
                      <XAxis dataKey="d" stroke={MUTED} tick={{ fontSize: 9, fill: MUTED }} interval={25} />
                      <YAxis stroke={MUTED} tick={{ fontSize: 9, fill: MUTED }} tickFormatter={short} />
                      <Tooltip content={<CRTTip />} />
                      <Line dataKey="raw" stroke={`${G}55`} strokeWidth={1} dot={false} name="raw" />
                      <Line dataKey="roll7" stroke={G} strokeWidth={2} dot={false} name="7d avg" />
                    </LineChart>
                  </ResponsiveContainer>
                );
              })()}
            </div>

            {/* Top/Bottom days */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
              {[
                { title: "▲ TOP 10 SALES DAYS", days: [...data].sort((a, b) => b.sales - a.sales).slice(0, 10), col: G },
                { title: "▼ BOTTOM 10 SALES DAYS", days: [...data].sort((a, b) => a.sales - b.sales).slice(0, 10), col: RED },
              ].map(({ title, days, col }) => (
                <div key={title} className="card" style={{ padding: "16px 20px" }}>
                  <div style={{ marginBottom: 12, color: col, letterSpacing: 2, fontSize: 12 }}>{title}</div>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr>
                        {["DATE", "DAY", "SALES"].map(h => (
                          <th key={h} style={{ padding: "4px 10px", textAlign: "left", color: MUTED, fontSize: 10, letterSpacing: 1, borderBottom: `1px solid ${BORDER}` }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {days.map((d, i) => (
                        <tr key={i} className="row-hover" style={{ borderBottom: `1px solid #0d1a0d` }}>
                          <td style={{ padding: "5px 10px", color: G, fontSize: 11 }}>{d.ds}</td>
                          <td style={{ padding: "5px 10px", color: MUTED, fontSize: 11 }}>{DAYS[d.date.getDay()]}</td>
                          <td style={{ padding: "5px 10px", color: col, fontSize: 11, fontWeight: "bold" }}>{short(d.sales)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══════════════ AI INTEL TAB ══════════════ */}
        {tab === "AI_INTEL" && (
          <div className="slide-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Run Analysis button */}
            <div className="card" style={{ padding: "16px 20px" }}>
              <div style={{ marginBottom: 12, color: AMBER, letterSpacing: 2, fontSize: 12 }}>■ GROQ AI ANALYSIS</div>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button className="crt-btn" onClick={fetchInsight} disabled={insightLoading}
                  style={{ whiteSpace: "nowrap", opacity: insightLoading ? 0.6 : 1 }}>
                  {insightLoading ? "ANALYZING..." : "▶ RUN ANALYSIS"}
                </button>
                <div style={{ fontSize: 10, color: MUTED }}>
                  POWERED BY GROQ × LLAMA-3.3-70B &nbsp;|&nbsp; KEY SECURED ON BACKEND &nbsp;|&nbsp; NEVER EXPOSED TO BROWSER
                </div>
              </div>
              {insightError && <div style={{ marginTop: 8, color: RED, fontSize: 11 }}>⚠ {insightError}</div>}
            </div>

            {/* Insight output */}
            <div className="card" style={{ padding: "20px 24px", minHeight: 320 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
                <div style={{ color: G, letterSpacing: 2, fontSize: 12 }}>■ AI INTELLIGENCE REPORT</div>
                {insight && <span style={{ color: MUTED, fontSize: 10 }}>POWERED BY GROQ × LLAMA-3.3-70B</span>}
              </div>

              {insightLoading && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ color: MUTED, fontSize: 11, marginBottom: 8, letterSpacing: 2 }}>QUERYING GROQ INFERENCE ENGINE...</div>
                  {[...Array(6)].map((_, i) => (
                    <div key={i} style={{ height: 14, background: `${G}${(15 - i * 2).toString(16).padStart(2, "0")}`, borderRadius: 2, width: `${85 - i * 5}%`, animation: `shimmer 1.5s ${i * 0.1}s infinite` }} />
                  ))}
                </div>
              )}

              {!insightLoading && !insight && (
                <div style={{ color: MUTED, fontSize: 12, lineHeight: 2, letterSpacing: 1 }}>
                  <div>SYSTEM READY. CLICK RUN ANALYSIS TO BEGIN.</div>
                  <div style={{ marginTop: 8 }}>CAPABILITIES:</div>
                  <div>  ├─ TREND ANALYSIS &amp; GROWTH TRAJECTORY</div>
                  <div>  ├─ SEASONALITY PATTERN DETECTION</div>
                  <div>  ├─ REVENUE FORECAST INTERPRETATION</div>
                  <div>  └─ STRATEGIC BUSINESS RECOMMENDATIONS</div>
                  <div style={{ marginTop: 16, color: `${G}66` }}>FREE TIER: 14,400 REQUESTS/DAY · NO CREDIT CARD REQUIRED</div>
                </div>
              )}

              {!insightLoading && typed && (
                <div style={{ lineHeight: 2.1, fontSize: 13, color: `${G}cc`, whiteSpace: "pre-wrap" }}>
                  {typed.split("\n").map((line, i) => {
                    const isTag = line.match(/^\[(.+?)\]/);
                    return (
                      <div key={i} style={{ marginBottom: isTag ? 4 : 0 }}>
                        {isTag ? (
                          <span>
                            <span style={{ color: AMBER, fontWeight: "bold" }}>{isTag[0]}</span>
                            <span style={{ color: G }}>{line.slice(isTag[0].length)}</span>
                          </span>
                        ) : (
                          <span style={{ color: `${G}bb` }}>{line}</span>
                        )}
                      </div>
                    );
                  })}
                  <span className="blink" style={{ color: G }}>█</span>
                </div>
              )}
            </div>

            {/* Data snapshot sent to AI */}
            {st && (
              <div className="card" style={{ padding: "16px 20px" }}>
                <div style={{ color: MUTED, letterSpacing: 2, fontSize: 11, marginBottom: 10 }}>■ DATA SNAPSHOT SENT TO AI</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, fontSize: 11, color: MUTED }}>
                  {[
                    ["PERIOD", `${data.length} DAYS`],
                    ["TOTAL REV", rupee(st.total)],
                    ["AVG DAILY", short(st.avg)],
                    ["MoM GROWTH", `${st.growth.toFixed(1)}%`],
                    ["TREND", `₹${Math.round(st.slope)}/DAY`],
                    ["PEAK DOW", DAYS[st.peakDow]],
                    ["WEAK DOW", DAYS[st.lowDow]],
                    ["FORECAST", rupee(st.foreTotal)],
                    ["FORECAST DAYS", `${fdays}D`],
                  ].map(([k, v]) => (
                    <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", borderBottom: `1px solid ${BORDER}` }}>
                      <span>{k}</span><span style={{ color: G }}>{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

      </div>
      <style>{`@keyframes shimmer{0%,100%{opacity:0.3}50%{opacity:0.7}}`}</style>
    </div>
  );
}