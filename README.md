# CleanBreath Companion

CleanBreath Companion is a production-ready GenAI web application that helps Indian families and communities navigate severe winter smog and urban air pollution with personalised, budget-aware, science-grounded routines, indoor air hacks, sustainable alternatives, and quantified impact explanations.

---

## 1. Problem Understanding

Winter air pollution in Indian cities (Delhi NCR, Lucknow, Patna, Mumbai, Pune, and industrial corridors) combines seasonal temperature inversions, vehicular emissions, solid-fuel/biomass cooking or heating, construction dust, and local waste/leaf burning. Existing AQI apps usually show a single number without telling families **what to do right now** for their specific household (children, elderly, asthma-prone members, pets), commute, cooking fuel, home layout, and budget—nor explaining *why* a measure works or how much exposure it realistically reduces.

CleanBreath Companion bridges that gap by pairing live Open-Meteo AQI data with **Google Gemini 2.5 Flash** structured JSON guidance, an interactive **What-If Exposure Simulator**, **6-turn follow-up Q&A**, **English/Hindi/Marathi** support, and a printable/shareable **Family Clean Air Plan**.

---

## 2. Architecture Diagram

```text
+-------------------------------------------------------------------+
|  Browser SPA (Vanilla HTML / CSS / ES Modules, Mobile-First)      |
|  - Debounced Location Search & Quick City Shortcuts               |
|  - Live AQI Card (Colour + Icon + Meaning) & Manual AQI Fallback  |
|  - Household Profile Form & Multilingual UI (EN / HI / MR)        |
|  - Lazy-Loaded Modules: What-If Simulator, 6-Turn Chat, Print/Share|
+----------------------------------+--------------------------------+
                                   | HTTPS (JSON, CSP, CORS, Rate Limit)
                                   v
+-------------------------------------------------------------------+
|  Node.js + Express Backend Proxy (src/server.js, src/routes/)     |
|  - Helmet CSP & Security Headers, Input Validation & Sanitisation |
|  - Safe-Mode Evaluator (AQI > 300 or Vulnerable Members)          |
|  - Ajv Strict JSON Schema Validator (src/schemas/planSchema.js)  |
|  - In-Memory 15-min TTL Cache (src/utils/cache.js)                |
+----------------+---------------------------------+----------------+
                 |                                 |
                 v                                 v
+-------------------------------+   +-------------------------------+
|  Open-Meteo APIs (No Key)     |   |  Google Gemini 2.5 Flash API  |
|  - Geocoding API              |   |  - x-goog-api-key Server-Only |
|  - Air Quality (US AQI, PM)   |   |  - System Prompt (prompts/*.md)|
|  - Retry/Backoff + Fallback   |   |  - responseSchema JSON Output |
+-------------------------------+   +-------------------------------+
```

---

## 3. Project File Tree

```text
.
├── .dockerignore
├── .env.example
├── .gitignore
├── .prettierrc
├── Dockerfile
├── README.md
├── eslint.config.js
├── jest.config.js
├── package.json
├── vercel.json
├── prompts/
│   └── system-prompt.md
├── public/
│   ├── index.html
│   ├── styles.css
│   └── js/
│       ├── api.js
│       ├── app.js
│       ├── chat.js
│       ├── i18n.js
│       ├── printPlan.js
│       └── simulator.js
├── src/
│   ├── config/
│   │   └── constants.js
│   ├── prompts/
│   │   └── promptBuilder.js
│   ├── routes/
│   │   └── api.js
│   ├── schemas/
│   │   └── planSchema.js
│   ├── services/
│   │   ├── aqiService.js
│   │   ├── geminiService.js
│   │   ├── impactService.js
│   │   └── openMeteoService.js
│   ├── utils/
│   │   ├── cache.js
│   │   ├── httpClient.js
│   │   └── validation.js
│   └── server.js
└── tests/
    ├── aqiAndImpact.test.js
    ├── schemaAndFallback.test.js
    └── validation.test.js
```

---

## 4. Setup & Environment Variables

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Add your Google Gemini API key to `.env`:
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   ```

### Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes | — | Google Gemini API key (server-side only; never sent to browser) |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model ID |
| `PORT` | No | `8080` | HTTP port (automatically set by Cloud Run) |
| `NODE_ENV` | No | `development` | Set to `production` in deployed containers |
| `CORS_ORIGINS` | No | `http://localhost:8080,...` | Comma-separated allowed browser origins |
| `CACHE_TTL_MS` | No | `900000` | TTL for Open-Meteo geocoding & AQI cache (15 minutes) |
| `RATE_LIMIT_WINDOW_MS` | No | `60000` | Rate limiter window in ms |
| `RATE_LIMIT_MAX_REQUESTS` | No | `30` | Max API requests per window per IP |

---

## 5. Run, Lint, Format & Test

```bash
# Install dependencies
npm install

# Run the application (single command after setting GEMINI_API_KEY in .env)
npm start

# Run all unit tests
npm test

# Lint and check formatting
npm run lint
npm run format:check
```

Open `http://localhost:8080` in your browser.

---

## 6. Deploy to Vercel or Google Cloud Run

### Vercel (Serverless)
1. Import the repository in Vercel (`vercel.json` routes `/api/*` to `src/server.js` via `@vercel/node` and serves static assets from `/public`).
2. Add `GEMINI_API_KEY` in Vercel **Project Settings → Environment Variables**.
3. Deploy — `src/server.js` exports the Express `app` (`module.exports = app`) and skips `app.listen` when `process.env.VERCEL` is set.

### Google Cloud Run

```bash
# Authenticate and set project
gcloud config set project YOUR_GCP_PROJECT_ID

# Build and deploy directly from source using Dockerfile
gcloud run deploy cleanbreath-companion \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,GEMINI_MODEL=gemini-2.5-flash" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

*(For quick testing without Secret Manager, replace `--set-secrets` with `--set-env-vars "GEMINI_API_KEY=..."`, though Secret Manager is recommended for production.)*

---

## 7. What-If Simulator Formula & Assumptions

The simulator (`src/services/impactService.js` and `public/js/simulator.js`) uses a transparent multiplicative model so combined actions never produce unrealistic >100% reductions:

1. **Ambient PM2.5**: Uses live/manual PM2.5 if known, or piecewise US EPA AQI inversion (`estimatePm25FromAqi`).
2. **Time-Weighted Infiltration**:
   `timeWeightedFactor = (outdoorHours / 24) * 1.0 + (1 - outdoorHours / 24) * 0.65`
   *(Assumes typical indoor infiltration factor of 0.65 for closed-window urban Indian homes.)*
3. **Baseline Effective PM2.5**: `ambientPM2.5 * timeWeightedFactor`
4. **Multiplicative Action Reduction**:
   `remainingFraction = Π (1 - action_reduction_fraction)` across active toggles (N95 mask `-30%`, Metro/WFH `-20%`, Smart ventilation/sealing `-15%`, Bedroom HEPA/DIY `-28%`, Clean induction cooking `-16%`, Stop open burning `-12%`), capped at **90% max reduction**.
5. **Projected Effective PM2.5**: `baselineEffectivePM2.5 * (1 - clampedReduction)`

### Limitations
- Open-Meteo Air Quality uses global atmospheric assimilation (~11–40 km grid) and may smooth hyper-local street/construction plumes; manual AQI fallback lets users enter ground-monitor readings (e.g., CPCB/SAFAR).
- Exposure reductions depend heavily on real-world adherence (mask facial seal, room door closure, filter maintenance).
- Informational tool only — **not a medical device or clinical guidance**.

---

## 8. Mapping to Evaluation Criteria

| Criterion | Implementation Highlights |
| --- | --- |
| **Core Problem & Personalisation** | Captures city, AQI, household sensitivities, commute, cooking fuel, home type, and budget (`public/index.html`, `src/routes/api.js`) to generate tailored 6-section plans (`prompts/system-prompt.md`). |
| **Gemini Structured Output** | Uses `gemini-2.5-flash` with `responseMimeType: "application/json"`, OpenAPI `responseSchema`, and server-side Ajv validation (`src/schemas/planSchema.js`, `src/services/geminiService.js`). |
| **Live Data & Graceful Fallback** | Open-Meteo geocoding + AQI with 15-min TTL cache, timeout + exponential backoff (`src/services/openMeteoService.js`), and automatic fallback to manual AQI entry. |
| **Responsible AI** | Prominent medical disclaimer, server-enforced Safe Mode (`AQI > 300` or vulnerable members), honest plant science, range-only reduction estimates with confidence & assumptions, and polite off-topic/harmful refusal. |
| **Security** | Server-only `GEMINI_API_KEY` via `x-goog-api-key` header, `.env.example`, Helmet strict CSP (zero inline scripts/styles), CORS allow-list, rate limiting, input allow-lists/sanitisation, `<USER_INPUT_JSON>` prompt delimiters, and XSS-safe `textContent` DOM rendering. |
| **Efficiency** | Zero-build lightweight vanilla frontend, dynamic `import()` lazy-loading for simulator/chat/share modules, debounced geocoding, 15-min TTL cache, and HTTP retry/backoff. |
| **Accessibility (WCAG 2.1 AA)** | Semantic landmarks, skip link, ARIA live regions, keyboard navigation, high-contrast palettes, AQI conveyed by text + icon + colour, 320px+ responsive layout, dark mode, `prefers-reduced-motion`. |
| **Code Quality & Testing** | Modular `config / prompts / schemas / services / utils / routes` layout, ESLint + Prettier config, and 12+ Jest unit tests covering validation, AQI categories, impact formula, schema validation, and API failure fallbacks. |
