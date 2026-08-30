# Trailmark

# Job Intel

Local-first job application intelligence. Click once on a job posting to score it against your resume, click once more to log the application. Everything stays on your machine.

## Quick start (Node)

```bash
npm install
npm run setup        # creates .env with a generated API token, plus data/ dirs
# edit .env and choose an LLM provider (see below)
npm run dev          # backend on 127.0.0.1:4173, dashboard on localhost:3000
```

Open the dashboard, upload a resume, then install the userscript.

## Quick start (Docker)

```bash
node scripts/setup.mjs      # generates .env; needs Node but no npm install
npm run docker:up           # build + start backend and dashboard
npm run docker:logs         # follow logs
npm run docker:down         # stop
```

Both containers publish to `127.0.0.1` only, so nothing is reachable from your
local network. `data/` is bind-mounted, so your database (`job-intel.db`) and
resumes live on the host and survive rebuilds.

Docker runs as project **job-intel** with containers `job-intel-backend` and
`job-intel-dashboard`.

## Choosing an LLM

Set `LLM_PROVIDER` in `.env` to `anthropic`, `openai`, `groq`, or `ollama`.
The hosted providers need `LLM_API_KEY`; Ollama does not.

### Local model with Ollama (no API key)

On macOS, install Ollama natively rather than using the Docker profile —
containers cannot reach Apple Silicon's GPU, so an in-container Ollama runs
CPU-only:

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

Running under Docker, compose overrides `LLM_BASE_URL` to
`http://host.docker.internal:11434/v1` so the container reaches the host's
Ollama. Nothing else changes.

`qwen2.5:3b` is a ~1.9 GB download and is the smallest model that reliably
produces the nested JSON this tool needs. `qwen2.5:7b` extracts noticeably
better if you have the bandwidth and RAM.

On Linux with an NVIDIA GPU you can instead run Ollama in a container with
`docker compose --profile ollama up`, and set
`LLM_BASE_URL=http://ollama:11434/v1`.

## Installing the userscript

1. Install [Tampermonkey](https://www.tampermonkey.net/) or Violentmonkey.
2. **Grant Chrome permission to run userscripts.** Chrome requires an explicit
   opt-in beyond installing the extension, and Tampermonkey does nothing until
   you give it:
   - **Chrome 138 and newer:** open `chrome://extensions`, click *Details* on
     Tampermonkey, and enable **Allow user scripts**.
   - **Older Chrome:** enable the global **Developer mode** toggle at the top
     right of `chrome://extensions`.
3. Create a new script and paste in `packages/userscript/job-intel.user.js`.
4. Open a LinkedIn or Upwork job. The widget asks for your API token once — copy
   it from `API_TOKEN` in `.env`. It is stored with `GM_setValue` after that.

The widget runs anywhere under `linkedin.com/jobs/*` and `upwork.com/jobs/*`,
which covers both a job opened as its own page and a job selected from search,
recommendations, or collections. It only reads the page when you click.

Because LinkedIn shows the posting in a side pane on search pages, the script
looks for that pane first and falls back to Readability, then to manual paste.
If a posting ever extracts as a jumble of *other* job titles, use the paste box.

## How it works

- **Userscript** injects a shadow-DOM widget and extracts the posting with Readability.
- **Backend** (Fastify, `127.0.0.1:4173`) structures the posting with your LLM, scores it against your resumes, and stores everything in SQLite.
- **Dashboard** (Next.js, `localhost:3000`) handles resume upload, job history, and application tracking.

## Cost control

Extraction results are cached per job URL. The URL is first reduced to a
canonical `linkedin.com/jobs/view/<id>` form, because browsing from search
appends tracking parameters (`origin`, `refId`, `originToLandingJobPostings`)
that change on every visit and would otherwise make one posting look like an
endless stream of new jobs. Revisiting a posting therefore costs nothing. Job pages contain volatile text (applicant counts, "posted 3 hours ago"), so caching on the URL rather than the page content avoids paying for an identical re-extraction on every visit. When the page text has changed, the widget says so and offers an explicit **Re-score** button — that is the only path that triggers a new paid call.

## Privacy

- No telemetry, no analytics, no phone-home.
- Your API key lives in `.env` (written with `0600` permissions) and is sent only to the LLM provider you configured.
- The backend binds to `127.0.0.1`, so it is not reachable from your local network.
- Mutating endpoints require the `x-jobintel-token` header. Without it, any site you visit could POST to your local API. The dashboard injects the token server-side, so it never reaches the browser bundle.
- All data lives in `data/job-intel.db` plus `data/resumes/`.

## Backing up and moving machines

There is no sync. To move or back up your data, copy the `data/` directory and your `.env`. Deleting the project folder deletes all your history permanently — that is by design, but there is no undo.

## Configuration

Set in `.env`:

| Key | Default | Notes |
| --- | --- | --- |
| `PORT` | `4173` | Change if it collides with another local service |
| `HOST` | `127.0.0.1` | Leave as-is unless you know why you're changing it |
| `DATABASE_PATH` | `./data/job-intel.db` | Relative to the repo root, or absolute |
| `LLM_PROVIDER` | `anthropic` | `anthropic`, `openai`, `groq`, or `ollama` |
| `LLM_BASE_URL` | Ollama local URL | Only used by `ollama` |
| `LLM_MODEL` | provider default | |

If you change `PORT`, also update `API_URL` and the `API_BASE` constant at the top of the userscript.

## Known limitations

- **Non-English postings.** Extraction usually works, but skills are matched against an English resume without a translation step, so scores on non-English listings are unreliable.
- **Skill matching is lexical.** Synonyms are normalized (`Postgres`/`PostgreSQL`, `k8s`/`Kubernetes`, `C#`/`csharp`) but there is no embedding similarity, so unusual phrasings can be missed.
- **Postings with no listed skills** are reported as unscorable rather than given a misleading number.
- **You have to remember to click "Mark as applied."** Nothing is logged automatically. Applications can be backfilled from the dashboard.
- **Status drift.** Nothing detects replies for you; statuses are updated by hand.
- **Duplicate detection is approximate.** Reposts are flagged when the company matches and the title is highly similar, and it is only a warning — it never blocks you.

## Terms of service

Reading the DOM of a page you are already authorized to view, only when you click, is a lower-risk activity than automated bulk scraping — but it is still technically contrary to most platforms' terms. This tool runs only on explicit click, reads only what is already on your screen, and sends nothing to any central server. Platforms could still flag unusual activity. Use it knowing that.

## Development

```bash
npm test                  # backend unit tests
npm run db:generate       # after changing packages/backend/src/db/schema.ts
node packages/backend/test/manual-smoke.mjs   # end-to-end checks against a running backend
```
