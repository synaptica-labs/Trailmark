# Trailmark (Job Intel)

Local-first job application intelligence. Score a posting against your resumes, track applications with interview timelines, and keep company notes — all on your machine.

**Repo:** [synaptica-labs/Trailmark](https://github.com/synaptica-labs/Trailmark)

## What you get

| Surface | URL | Purpose |
| --- | --- | --- |
| Dashboard | `http://127.0.0.1:3000` | Resumes, score job, job history, applications hub, company flags |
| Backend API | `http://127.0.0.1:4173` | LLM extraction, scoring, SQLite storage |
| Userscript | LinkedIn & Upwork job pages | Floating widget — extract, score, mark applied |

## Quick start (Node)

```bash
npm install
npm run setup        # creates .env with a generated API token, plus data/ dirs
# edit .env and choose an LLM provider (see below)
npm run dev          # backend on 127.0.0.1:4173, dashboard on localhost:3000
```

Open the dashboard, upload a resume on **Resumes**, then install the userscript.

## Quick start (Docker)

```bash
node scripts/setup.mjs      # generates .env; needs Node but no npm install
npm run docker:up           # build + start backend and dashboard
npm run docker:logs         # follow logs
npm run docker:down         # stop
```

Both containers publish to `127.0.0.1` only, so nothing is reachable from your local network. `data/` is bind-mounted, so your database (`job-intel.db`) and resumes live on the host and survive rebuilds.

Docker runs as project **job-intel** with containers `job-intel-backend` and `job-intel-dashboard`.

> **Note:** Do not run `npm run dev:backend` and Docker backend at the same time — both bind port `4173`.

## Choosing an LLM

Set `LLM_PROVIDER` in `.env` to `anthropic`, `openai`, `groq`, or `ollama`. Hosted providers need `LLM_API_KEY`; Ollama does not.

### Local model with Ollama (no API key)

On macOS, install Ollama natively rather than using the Docker profile — containers cannot reach Apple Silicon's GPU, so an in-container Ollama runs CPU-only:

```bash
brew install ollama
brew services start ollama
ollama pull qwen2.5:3b
```

Then in `.env`:

```
LLM_PROVIDER=ollama
LLM_MODEL=qwen2.5:3b
LLM_BASE_URL=http://127.0.0.1:11434/v1
```

Running under Docker, compose overrides `LLM_BASE_URL` to `http://host.docker.internal:11434/v1` so the container reaches the host's Ollama.

`qwen2.5:3b` is a ~1.9 GB download and is the smallest model that reliably produces the nested JSON this tool needs. `qwen2.5:7b` extracts noticeably better if you have the bandwidth and RAM.

On Linux with an NVIDIA GPU you can instead run Ollama in a container with `docker compose --profile ollama up`, and set `LLM_BASE_URL=http://ollama:11434/v1`.

## Installing the userscript

1. Install [Tampermonkey](https://www.tampermonkey.net/) or Violentmonkey.
2. **Grant Chrome permission to run userscripts.** Chrome requires an explicit opt-in beyond installing the extension:
   - **Chrome 138+:** open `chrome://extensions`, click *Details* on Tampermonkey, enable **Allow user scripts**.
   - **Older Chrome:** enable **Developer mode** at the top right of `chrome://extensions`.
3. Create a new script and paste in `packages/userscript/job-intel.user.js` (currently **v0.4.8**).
4. Open a LinkedIn or Upwork job page. Click the **⚙** settings button in the widget header to set:
   - **Backend URL** — `http://127.0.0.1:4173` (default)
   - **API token** — copy from `API_TOKEN` in `.env`

Both values are stored with `GM_setValue` after the first save.

### Supported pages

The widget runs on:

- `linkedin.com/jobs/*` — standalone job view (`/jobs/view/<id>`) and search split-pane (`/jobs/search-results/?currentJobId=…`)
- `upwork.com/jobs/*` and `upwork.com/nx/search/jobs/*`

Job URLs are normalized to a canonical form before caching, so tracking parameters on search pages do not create duplicate extractions.

### Widget flow

1. **Get job details** — reads the job pane (not the whole page), structures via LLM, caches by URL
2. **Score against resume** — pick a resume, get matched/missing skills and experience gaps
3. **Mark as applied** — persists the job, score, and application record

If auto-extraction fails, use the manual paste box in the widget. The dashboard **Score job** page supports the same two-step flow.

### Troubleshooting the widget

| Symptom | Fix |
| --- | --- |
| Widget never appears | Filter DevTools console for `Job Intel` — you should see `script loaded` then `widget mounted` after ~5–8s. Reinstall the script after updates. |
| `Backend unreachable` | Confirm backend is running (`curl http://127.0.0.1:4173/health`). Check ⚙ settings URL and token. |
| `chrome-extension://invalid/` spam | **Not from Job Intel** — another browser extension. Try incognito with only Tampermonkey enabled, or filter console with `-chrome-extension://invalid`. |
| LinkedIn React #418 in console | LinkedIn's own bundle during hydration. v0.4.8 defers mounting until the DOM is stable to avoid fighting it. |

## How it works

```
┌─────────────┐     extract / score / apply      ┌──────────────┐
│  Userscript │ ───────────────────────────────► │   Backend    │
│  (widget)   │         x-jobintel-token         │   Fastify    │
└─────────────┘                                  │   SQLite     │
       ▲                                         └──────┬───────┘
       │                                                │
┌─────────────┐         server-side proxy                │
│  Dashboard  │ ◄────────────────────────────────────────┘
│  (Next.js)  │
└─────────────┘
```

- **Userscript** — shadow-DOM widget; reads known job-pane selectors on LinkedIn/Upwork; calls the backend directly at `127.0.0.1:4173`.
- **Backend** — structures postings with your LLM, scores against resumes (lexical matching with synonym families), stores jobs/applications/company notes in SQLite.
- **Dashboard** — resume upload, job history, applications hub (status, steps, timeline), company reliability flags, and a paste-to-score page.

### Score-only cache vs apply persistence

`POST /api/extract` caches structured job details for LLM dedupe without creating a full job row. `POST /api/score` is in-memory. `POST /api/applications` materializes the job, score, and application when you mark applied.

## Cost control

Extraction results are cached per canonical job URL. Revisiting a posting costs nothing unless the page text has changed — then the widget offers an explicit **Re-score** path. Browsing from LinkedIn search appends tracking params (`origin`, `refId`, etc.) that are stripped before caching.

## Privacy

- No telemetry, no analytics, no phone-home.
- Your LLM API key lives in `.env` (written with `0600` permissions) and is sent only to the provider you configured.
- The backend binds to `127.0.0.1`, so it is not reachable from your local network.
- Mutating endpoints require the `x-jobintel-token` header. The dashboard injects the token server-side so it never reaches the browser bundle.
- All data lives in `data/job-intel.db` plus `data/resumes/`.

## Backing up and moving machines

Copy the `data/` directory and your `.env`. Deleting the project folder deletes all history permanently — that is by design, but there is no undo.

## Configuration

Set in `.env` (see `.env.example`):

| Key | Default | Notes |
| --- | --- | --- |
| `API_TOKEN` | *(generated by setup)* | Required for API auth; also set in userscript ⚙ settings |
| `PORT` | `4173` | Backend listen port |
| `HOST` | `127.0.0.1` | Leave as-is unless you know why you're changing it |
| `DATABASE_PATH` | `./data/job-intel.db` | Relative to repo root, or absolute |
| `API_URL` | `http://127.0.0.1:4173` | Dashboard server-side proxy target |
| `LLM_PROVIDER` | `anthropic` | `anthropic`, `openai`, `groq`, or `ollama` |
| `LLM_API_KEY` | — | Required for hosted providers |
| `LLM_MODEL` | provider default | e.g. `claude-sonnet-4-20250514`, `qwen2.5:3b` |
| `LLM_BASE_URL` | Ollama local URL | Only used by `ollama` provider |

If you change `PORT`, update `API_URL` in `.env` and the backend URL in the userscript ⚙ settings.

## Development

```bash
npm test                  # backend unit tests (vitest)
npm run test:smoke        # manual smoke against running backend
npm run test:userscript   # E2E mirroring userscript API flow
npm run build             # build all packages
npm run db:generate       # after changing packages/backend/src/db/schema.ts
npm run db:migrate        # apply migrations
```

Run the full check before pushing:

```bash
npm test && npm run test:smoke && npm run test:userscript && npm run build
```

### Project layout

```
packages/
  backend/     Fastify API, Drizzle/SQLite, LLM extraction & scoring
  dashboard/   Next.js UI
  shared/      Shared types and constants
  userscript/  Tampermonkey script (job-intel.user.js)
data/          SQLite DB and uploaded resumes (gitignored)
```

## Known limitations

- **Non-English postings** — extraction usually works, but skills are matched against an English resume without translation.
- **Skill matching is lexical** — synonyms are normalized (`Postgres`/`PostgreSQL`, `k8s`/`Kubernetes`) but there is no embedding similarity.
- **Postings with no listed skills** are reported as unscorable rather than given a misleading number.
- **You must click "Mark as applied"** — nothing is logged automatically. Applications can be backfilled from the dashboard.
- **Status drift** — nothing detects replies for you; statuses are updated by hand.
- **Duplicate detection is approximate** — reposts are flagged when company matches and title is highly similar; warning only, never blocks.

## Terms of service

Reading the DOM of a page you are already authorized to view, only when you click, is lower risk than automated bulk scraping — but it is still technically contrary to most platforms' terms. This tool runs only on explicit click, reads only what is on your screen, and sends nothing to any central server. Use it knowing that.
