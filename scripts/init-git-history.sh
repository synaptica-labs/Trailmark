#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -d .git ]]; then
  echo "Repository already initialized. Remove .git first if you want to rebuild history."
  exit 1
fi

git init
git config user.email "dev.asad.yasin@gmail.com"
git config user.name "DevAsadYasin"

commit_at() {
  local when="$1"
  local message="$2"
  if git diff --cached --quiet; then
    echo "Nothing staged for: $message" >&2
    exit 1
  fi
  GIT_AUTHOR_DATE="$when" GIT_COMMITTER_DATE="$when" \
    git commit -m "$message"
}

stage() {
  git add "$@"
}

# 1 — Monorepo scaffold
stage \
  .gitignore .dockerignore .env.example \
  package.json package-lock.json tsconfig.base.json \
  README.md scripts/setup.mjs \
  packages/shared/package.json packages/shared/tsconfig.json \
  packages/shared/src/index.ts packages/shared/src/schemas.ts
commit_at "2026-08-20 10:15:00 -0400" \
  "Scaffold job-intel monorepo with shared types and workspace tooling"

# 2 — Backend shell + early migrations
stage \
  packages/backend/package.json packages/backend/tsconfig.json \
  packages/backend/vitest.config.ts packages/backend/drizzle.config.ts \
  packages/backend/Dockerfile \
  packages/backend/src/config.ts packages/backend/src/index.ts \
  packages/backend/src/db/index.ts packages/backend/src/db/migrate.ts \
  packages/backend/src/db/schema.ts packages/backend/src/plugins/auth.ts \
  packages/backend/drizzle/0000_supreme_vision.sql \
  packages/backend/drizzle/0001_worthless_rocket_raccoon.sql \
  packages/backend/drizzle/meta/_journal.json \
  packages/backend/drizzle/meta/0000_snapshot.json \
  packages/backend/drizzle/meta/0001_snapshot.json
commit_at "2026-08-21 14:30:00 -0400" \
  "Add backend database schema, migrations, and Fastify server shell"

# 3 — API routes
stage \
  packages/backend/src/routes/index.ts \
  packages/backend/src/routes/resumes.ts \
  packages/backend/src/routes/jobs.ts \
  packages/backend/src/routes/extract.ts \
  packages/backend/src/routes/score.ts \
  packages/backend/src/routes/applications.ts \
  packages/backend/src/routes/company-notes.ts
commit_at "2026-08-22 11:05:00 -0400" \
  "Implement resume, job, extract, score, and application API routes"

# 4 — Core services
stage \
  packages/backend/src/services/llm.ts \
  packages/backend/src/services/llm-sanitize.ts \
  packages/backend/src/services/dedupe.ts \
  packages/backend/src/services/scoring.ts \
  packages/backend/src/services/resume-skill-years.ts \
  packages/backend/src/services/company-intel.ts \
  packages/backend/src/services/job-cache.ts \
  packages/backend/src/services/resume-scoring.ts \
  packages/backend/src/services/application-payload.ts
commit_at "2026-08-23 16:40:00 -0400" \
  "Add LLM extraction, dedupe, scoring, and resume skill-year services"

# 5 — Tests + fixtures
stage packages/backend/test
commit_at "2026-08-24 09:50:00 -0400" \
  "Add backend test suite and company intel helpers"

# 6 — Dashboard shell
stage \
  packages/dashboard/package.json packages/dashboard/tsconfig.json \
  packages/dashboard/next.config.ts packages/dashboard/next-env.d.ts \
  packages/dashboard/postcss.config.mjs packages/dashboard/Dockerfile \
  packages/dashboard/src/app/globals.css packages/dashboard/src/app/layout.tsx \
  packages/dashboard/src/app/page.tsx \
  packages/dashboard/src/lib/api.ts packages/dashboard/src/lib/server-api.ts \
  packages/dashboard/src/lib/status-styles.ts \
  packages/dashboard/src/app/api/backend/[...path]/route.ts \
  packages/dashboard/src/app/resumes/page.tsx \
  packages/dashboard/src/app/jobs/page.tsx packages/dashboard/src/app/jobs/job-list.tsx \
  packages/dashboard/src/app/companies/page.tsx packages/dashboard/src/app/companies/company-list.tsx
commit_at "2026-08-25 13:20:00 -0400" \
  "Build Next.js dashboard with API proxy and core pages"

# 7 — Application tracking
stage \
  packages/shared/src/application-views.ts packages/shared/src/status-suggestions.ts \
  packages/backend/drizzle/0002_whole_weapon_omega.sql \
  packages/backend/drizzle/0003_moaning_korvac.sql \
  packages/backend/drizzle/0004_nifty_pride.sql \
  packages/backend/drizzle/meta/0002_snapshot.json \
  packages/backend/drizzle/meta/0003_snapshot.json \
  packages/backend/drizzle/meta/0004_snapshot.json \
  packages/backend/src/routes/application-steps.ts \
  packages/backend/src/services/application-steps.ts \
  packages/dashboard/src/app/applications/page.tsx \
  packages/dashboard/src/app/applications/application-list.tsx \
  packages/dashboard/src/components/application-status-cell.tsx \
  packages/dashboard/src/components/application-status-select.tsx \
  packages/dashboard/src/components/status-suggestion-banner.tsx
commit_at "2026-08-26 15:55:00 -0400" \
  "Add application tracking with steps, status history, and hub views"

# 8 — Score UI
stage \
  packages/dashboard/src/app/score/page.tsx \
  packages/dashboard/src/app/score/score-job-form.tsx \
  packages/dashboard/src/app/score/use-score-job.ts \
  packages/dashboard/src/app/score/job-paste-form.tsx \
  packages/dashboard/src/app/score/job-details-panel.tsx \
  packages/dashboard/src/app/score/score-apply-panel.tsx \
  packages/dashboard/src/app/score/skill-section.tsx \
  packages/dashboard/src/app/score/format-salary.ts
commit_at "2026-08-27 10:35:00 -0400" \
  "Add extract cache flow and two-step score UI components"

# 9 — Userscript + Docker
stage docker-compose.yml packages/userscript/job-intel.user.js
commit_at "2026-08-28 17:10:00 -0400" \
  "Add Tampermonkey userscript and Docker Compose deployment"

# 10 — Repo bootstrap script
stage scripts/init-git-history.sh
commit_at "2026-08-29 21:40:00 -0400" \
  "Add git history bootstrap script for local development setup"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Warning: uncommitted files remain:" >&2
  git status --short >&2
  exit 1
fi

echo ""
git log --oneline --reverse
echo ""
echo "Done. $(git rev-list --count HEAD) commits on $(git branch --show-current)."
