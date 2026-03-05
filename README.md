# 📈 SalesCast-OS — AI Sales Forecasting System

> A retro terminal-themed AI-powered sales forecasting dashboard built with React, Express, and Groq AI.

🔗 **Live Demo:** [sales-forecasting-sneha.netlify.app](https://sales-forecasting-sneha.netlify.app)  
🛠 **Backend API:** [sales-forecasting-2q4y.onrender.com](https://sales-forecasting-2q4y.onrender.com)  
📦 **GitHub:** [github.com/snehagahlot3/sales-forecasting](https://github.com/snehagahlot3/sales-forecasting)

---

## 🖥 Preview

![SalesCast-OS Dashboard](https://sales-forecasting-sneha.netlify.app/preview.png)

A Bloomberg Terminal-inspired dark dashboard with phosphor green CRT aesthetic, scanline overlay, and boot sequence animation.

---

## ✨ Features

- **📊 Auto-loads synthetic sales data** — 400 days of realistic data with trends, seasonality, and noise. No CSV needed to get started.
- **🔮 AI Forecasting Engine** — Custom-built linear regression with day-of-week seasonality decomposition and 95% confidence intervals.
- **🧠 Groq AI Insights** — Powered by LLaMA 3.3 70B via Groq API. Generates real business insights like trend analysis, seasonality patterns, and strategic recommendations.
- **📂 CSV Upload** — Upload your own `Date, Sales` CSV file to forecast real data.
- **⬇ Export Forecast** — Download predicted sales as CSV.
- **🔒 Secure Architecture** — API key stored on backend, never exposed to the browser.

---

## 📋 Dashboard Tabs

| Tab | Description |
|-----|-------------|
| **OVERVIEW** | Historical sales chart, day-of-week pattern, monthly averages |
| **FORECAST** | AI prediction line with 95% confidence bands + full prediction table |
| **ANALYTICS** | 7-day rolling average, top 10 and bottom 10 sales days |
| **AI_INTEL** | Groq LLaMA-powered business insights with typewriter animation |

---

## 🛠 Tech Stack

**Frontend**
- React 18 + Vite
- Recharts (data visualization)
- Custom CSS — retro CRT terminal aesthetic

**Backend**
- Node.js + Express
- Groq API (LLaMA 3.3 70B) — free tier
- dotenv for secure key management

**Deployment**
- Frontend → Netlify
- Backend → Render

---

## 🧠 Forecasting Methodology

The forecasting engine is built from scratch in JavaScript:

1. **Linear Regression** — detects the overall sales trend (slope + intercept)
2. **Day-of-Week Seasonality** — calculates average sales factor for each day of the week
3. **Residual Analysis** — computes standard deviation of residuals
4. **Confidence Intervals** — applies 1.96× std dev for 95% CI bands

No external ML libraries used — pure math.

---

## 🚀 Run Locally

### Prerequisites
- Node.js v18+
- Groq API key (free at [console.groq.com](https://console.groq.com))

### Setup

```bash
# Clone the repo
git clone https://github.com/snehagahlot3/sales-forecasting.git
cd sales-forecasting

# Install dependencies
npm install

# Create .env file
echo "GROQ_API_KEY=your_groq_key_here" > .env
```

### Run

Open two terminals:

```bash
# Terminal 1 — Backend
node server.js

# Terminal 2 — Frontend
npm run dev
```

Visit `http://localhost:5173`

---

## 📁 Project Structure

```
sales-forecasting/
├── src/
│   ├── App.jsx          # React frontend — full dashboard UI
│   └── main.jsx         # Entry point
├── server.js            # Express backend — Groq API proxy
├── .env                 # API key (never committed)
├── .gitignore           # Ignores .env and node_modules
├── package.json
└── vite.config.js
```

---

## 🔒 Security

- API key stored in `.env` on server only
- Backend acts as a proxy — key never reaches the browser
- `.env` is in `.gitignore` — never pushed to GitHub
- CORS enabled on backend

---

## 📊 Sample Data

The app auto-generates 400 days of synthetic sales data using:
- **Trend** — gradual upward growth over time
- **Weekly seasonality** — sine wave cycling every 7 days
- **Monthly seasonality** — sine wave cycling every ~30 days
- **Quarterly pattern** — sine wave cycling every ~91 days
- **Random noise** — simulates real-world variance
- **Occasional spikes** — mimics sale events or festivals

In production, connect to your actual sales database, ERP system, or upload a CSV.

--

## 👩‍💻 Author

**Sneha**  
[github.com/snehagahlot3](https://github.com/snehagahlot3)

---

## 📄 License

MIT License — feel free to use and modify.
