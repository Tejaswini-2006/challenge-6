# CleanBreath Companion

CleanBreath Companion is a GenAI assistant that helps Indian families and communities navigate severe winter smog and urban air pollution with personalised, budget-aware, science-grounded routines, indoor air hacks, sustainable alternatives, and quantified impact explanations.

---

## 1. Project Overview

Winter air pollution in Indian cities combines seasonal temperature inversions, traffic emissions, solid-fuel cooking/heating, construction dust, and local waste burning. CleanBreath Companion pairs live Open-Meteo AQI data (with manual AQI fallback) and **Google Gemini** structured JSON guidance with:

- **Live AQI Card & Safe Mode**: 6-tier colour + icon + plain-language risk classification, automatically activating Safe Mode when `AQI > 300` or vulnerable household members (kids, elderly, asthma-prone, pregnant) are present.
- **Personalised 6-Section Clean Air Plan**: Priority Top 3, Morning/Evening windows, Indoor Air Hacks (including an honest science check on indoor plants), Sustainable Alternatives, Community Actions, and an `impact_explainer` for every recommendation.
- **What-If Exposure Simulator**: Transparent multiplicative daily exposure calculator.
- **Follow-Up Q&A Chat**: Contextual assistant retaining the last 6 conversation turns.
- **Multilingual & Printable**: English, Hindi, and Marathi UI/output plus a print/share-friendly *Family Clean Air Plan*.

---

## 2. Architecture

```text
+-------------------------------------------------------------------+
|  Browser SPA (Vanilla HTML / CSS / ES Modules, Mobile-First)      |
|  - public/js/locationView.js (debounced geocode, AQI card, manual)|
|  - public/js/planView.js (profile form, safe mode, plan cards)    |
|  - public/js/simulator.js, chat.js, printPlan.js (lazy-loaded)    |
+----------------------------------+--------------------------------+
                                   | HTTPS (JSON, Helmet CSP, CORS, Rate Limit)
                                   v
+-------------------------------------------------------------------+
|  Node.js + Express Serverless App (src/server.js)                 |
|  - Centralized env validation (src/config/env.js)                 |
|  - Centralized error formatting (src/utils/errors.js)             |
|  - Input validation & prompt delimiters (src/utils/validation.js) |
|  - Ajv strict schema validation (src/schemas/planSchema.js)       |
|  - In-memory 15-min TTL cache (src/utils/cache.js)                |
+----------------+---------------------------------+----------------+
                 |                                 |
                 v                                 v
+-------------------------------+   +-------------------------------+
|  Open-Meteo APIs (No Key)     |   |  Google Gemini API            |
|  - Geocoding & Air Quality    |   |  - x-goog-api-key Server-Only |
|  - Retry/backoff + fallback   |   |  - responseSchema JSON Output |
+-------------------------------+   +-------------------------------+
```

---

## 3. Folder Structure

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
│       ├── constants.js
│       ├── i18n.js
│       ├── locationView.js
│       ├── planView.js
│       ├── printPlan.js
│       ├── simulator.js
│       └── theme.js
├── scripts/
│   └── verify-build.js
├── src/
│   ├── config/
│   │   ├── constants.js
│   │   └── env.js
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
│   │   ├── errors.js
│   │   ├── httpClient.js
│   │   ├── number.js
│   │   └── validation.js
│   └── server.js
└── tests/
    ├── aqiAndImpact.test.js
    ├── envAndPrompts.test.js
    ├── routes.test.js
    ├── schemaAndFallback.test.js
    └── validation.test.js
```

---

## 4. Setup & Environment Variables

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and populate your Gemini API key:
   ```bash
   cp .env.example .env
   ```
3. Start locally:
   ```bash
   npm start
   ```
   Open `http://localhost:8080`.

### Environment Variable Names

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Server-side Google Gemini API key (never exposed to browser) |
| `GEMINI_MODEL` | No | Gemini model override (defaults to `gemini-2.5-flash` with `gemini-3.1-flash-lite` 404 fallback) |
| `PORT` | No | Local/Cloud Run HTTP port (defaults to `8080`) |
| `NODE_ENV` | No | Runtime mode (`development`, `production`, or `test`) |
| `CORS_ORIGINS` | No | Comma-separated allowed browser origins |
| `CACHE_TTL_MS` | No | Open-Meteo cache TTL in milliseconds (defaults to 15 minutes) |
| `RATE_LIMIT_WINDOW_MS` | No | Rate-limiter window in milliseconds |
| `RATE_LIMIT_MAX_REQUESTS` | No | Maximum API requests per window per IP |
| `VERCEL` | Auto | Set automatically by Vercel serverless runtime to skip `app.listen()` |

---

## 5. Run Tests, Lint, Format & Production Build

```bash
# Run all unit and API route integration tests
npm test

# Lint all source, frontend, test, and build scripts
npm run lint

# Format or verify formatting with Prettier
npm run format
npm run format:check

# Verify production build readiness
npm run build
```

---

## 6. Deploy to Vercel

1. Connect the GitHub repository in the Vercel dashboard.
2. [vercel.json](file:///c:/Users/tejaw/OneDrive/Dokumen/Desktop/pw/vercel.json) automatically:
   - Routes `/api/*` and fallback routes to `src/server.js` using `@vercel/node` (including `prompts/**` and `public/**`).
   - Serves static assets from `/public`.
3. In Vercel **Project Settings → Environment Variables**, add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`).
4. Deploy. `src/server.js` exports `module.exports = app` and skips `app.listen` when `process.env.VERCEL` is set. If `GEMINI_API_KEY` is missing, startup succeeds and AI endpoints return a clear `503` JSON error rather than crashing.

### Google Cloud Run (Alternative)

```bash
gcloud run deploy cleanbreath-companion \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,GEMINI_MODEL=gemini-2.5-flash" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```
