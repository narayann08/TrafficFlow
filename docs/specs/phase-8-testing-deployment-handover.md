# Phase 8: Testing, Deployment and Handover

> **Goal:** Put TrafficFlow v2 on the internet for real users, with automatic checks on every push. Clean out the old code and write a README good enough that a new teammate can run everything from scratch in **30 minutes or less**.

| | |
|---|---|
| **Effort** | 3–4 days |
| **Needs** | Phases 0–7 |
| **Unlocks** | Phase 9 (optional), the demo / viva |

---

## 1. Why this phase matters

A project that runs only on one laptop isn't usable. After this phase anyone can open a link on their phone and see live Ahmedabad traffic. Every change is checked automatically before it can break the site. And the repo explains itself: the README, the docs and clean code tell the story without you in the room.

## 2. Prerequisites

- Phases 0–7 done and working locally.
- Accounts: **Render** (sign in with GitHub), **Vercel** (sign in with GitHub), **cron-job.org** (free).
- Read [config-and-security.md](../reference/config-and-security.md) once more. Deployment is where secrets most often leak.

## 3. Deliverables

| File / thing | Description |
|---|---|
| `.github/workflows/ci.yml` | Lint + tests + type check + build on every push and pull request |
| `backend/pyproject.toml` (or `pytest.ini`) | pytest and coverage settings, `integration` marker |
| Render web service | Backend at `https://<name>.onrender.com` |
| Vercel project | Frontend at `https://<name>.vercel.app` |
| cron-job.org jobs | Keep-warm ping (+ the collect fallback if you use it) |
| GitHub secrets | + `BACKEND_URL`, `ADMIN_TOKEN` (the weekly reload starts working) |
| `README.md` (root) | Final version: what, why, live link, screenshots, quick start, structure, credits |
| Deleted | `trafficflow-v1/`, unused shadcn components, unused npm packages |
| Git tag `v2.0.0` | The release |

---

## 4. Steps

### Step 1: Fill the test gaps

Goal: **≥ 70% line coverage of `backend/app/`**. Below that, CI fails.

```toml
# backend/pyproject.toml
[tool.pytest.ini_options]
testpaths = ["tests"]
markers = ["integration: needs a real MongoDB (skipped in CI)"]
addopts = "-m 'not integration'"

[tool.coverage.run]
source = ["app"]
```

```powershell
cd backend
pytest --cov --cov-report=term-missing
```

Look at the `Missing` column and add tests where it matters most. These must be covered:

| Area | Must-have tests |
|---|---|
| `levels.py`, `features.py` | Boundaries (0.80 → low, 0.7999 → normal), IST conversion, holidays, missing weather |
| `services/tomtom.py` | Parsing a saved sample response; 429 and 5xx handling; **error messages never contain the key** |
| `services/collector.py` | One failing hotspot doesn't stop the others; re-running a slot doesn't duplicate |
| API | Every endpoint: one success case + its main error codes ([api.md](../reference/api.md#errors)) |
| ML | Smoke training on synthetic data; metrics on perfect predictions; promotion rule |
| Scoring | `n_slots` counts only matched slots; re-scoring replaces |

Tests that need a real Atlas cluster (GridFS model store) get `@pytest.mark.integration`. Run them by hand with `pytest -m integration` against `trafficflow_dev`.

**Frontend:** no unit-test framework is required. The checks are `npm run lint`, `npx tsc --noEmit` and `npm run build`, plus the manual checklist in Step 9. If you want more, add Vitest for `lib/format.ts` and `lib/levels.ts` (they're pure functions).

### Step 2: `.github/workflows/ci.yml`

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request: {}

jobs:
  backend:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    defaults:
      run:
        working-directory: backend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
          cache: pip
          cache-dependency-path: backend/requirements.txt
      - run: pip install -r requirements.txt
      - name: Lint
        run: ruff check .
      - name: Tests with coverage
        run: pytest --cov --cov-fail-under=70
        # No secrets here: tests use mongomock and saved sample responses, never real APIs.

  frontend:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    defaults:
      run:
        working-directory: frontend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
          cache-dependency-path: frontend/package-lock.json
      - run: npm ci
      - run: npm run lint
      - run: npx tsc --noEmit
      - run: npm run build
        env:
          NEXT_PUBLIC_API_URL: http://localhost:8000     # any value; the build doesn't call it
```

- Use the newest major versions of the `actions/*` steps available when you build this.
- **GitHub → Settings → Branches → Add rule for `main`** → "Require status checks to pass" → choose `backend` and `frontend`. From now on, work in branches and merge through pull requests.

### Step 3: Deploy the backend to Render

1. Render → **New → Web Service** → connect the GitHub repo.
2. Settings:

   | Setting | Value |
   |---|---|
   | Name | `trafficflow-api` (becomes `trafficflow-api.onrender.com` if free) |
   | Region | **Singapore** (closest to Ahmedabad and to Atlas Mumbai) |
   | Branch | `main` |
   | Root Directory | `backend` |
   | Runtime | Python 3 |
   | Build Command | `pip install -r requirements.txt` |
   | Start Command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
   | Instance type | **Free** |
   | Health Check Path | `/api/health` |

3. **Environment variables** (Render → Environment). Copy the names from `backend/.env.example`:

   | Name | Value |
   |---|---|
   | `PYTHON_VERSION` | Your local version, e.g. `3.12.8` (`python --version`) |
   | `MONGODB_URI` | Atlas connection string |
   | `MONGODB_DB` | `trafficflow` |
   | `TOMTOM_API_KEY` | Only if you use the `/api/admin/collect` fallback; otherwise leave it out |
   | `ADMIN_TOKEN` | A new long random value (`python -c "import secrets; print(secrets.token_urlsafe(32))"`) |
   | `CORS_ORIGINS` | `http://localhost:3000` for now (the Vercel URL is added in Step 5) |
   | `LOG_LEVEL` | `INFO` |

4. Deploy. Watch the logs for `Predictor loaded: method=model version=...`.
5. Test: `curl https://trafficflow-api.onrender.com/api/health`. Open `/docs` too.

> **Free tier facts** (check Render's pricing page, since they change): 512 MB RAM, the service **sleeps after ~15 minutes without requests**, and waking takes up to a minute. Free instance hours are limited per month (750 at the time of writing). One always-awake service uses ~744 h in a 31-day month, so keep only **one** free service awake.

### Step 4: Deploy the frontend to Vercel

1. Vercel → **Add New → Project** → import the repo.
2. **Root Directory:** `frontend`. Framework is detected as Next.js.
3. Environment variable: `NEXT_PUBLIC_API_URL` = `https://trafficflow-api.onrender.com` (no trailing slash). Add `NEXT_PUBLIC_TOMTOM_MAP_KEY` only if you use TomTom map tiles with a **domain-restricted** key.
4. Deploy. You get `https://<project>.vercel.app`.

> `NEXT_PUBLIC_*` values are baked in **at build time**. After changing one in Vercel, **redeploy**, or the site keeps the old value.

### Step 5: Connect them (CORS)

On Render, set `CORS_ORIGINS` to:

```
http://localhost:3000,https://<project>.vercel.app
```

Save (Render restarts). Open the Vercel site; the browser console must show **no CORS errors**.

> Vercel **preview** deployments (for pull requests) have different URLs and will get CORS errors. That's expected. Test previews against a local backend, or add a specific preview URL temporarily.

### Step 6: Keep-warm and alerts with cron-job.org

1. **Keep-warm:** new job → URL `https://trafficflow-api.onrender.com/api/health` → every **10 minutes** → method GET. Turn on **"Notify me when the job fails"**. That email becomes your uptime alert.
2. **Collect fallback** (only if GitHub schedules don't run for you; see [phase 2](phase-2-data-collector.md#step-7-fallback-scheduler-only-if-github-schedules-dont-run)): POST `…/api/admin/collect` every 30 min with header `X-Admin-Token`.
3. Add the GitHub secrets `BACKEND_URL` = `https://trafficflow-api.onrender.com` and `ADMIN_TOKEN` (same value as on Render). Run **Weekly retrain** by hand once and check that the reload step goes green.

> Keeping a free server awake is a trade-off. If you'd rather not, skip the keep-warm job. The website then shows "Server is waking up…" for up to a minute on the first visit (Phase 4 already handles that state).

### Step 7: Production check of secrets and data

Before making the repo public (needed for free scheduled Actions), confirm:

- [ ] `git log --all -p | Select-String -Pattern "mongodb\+srv://|key=|ADMIN_TOKEN="` finds **nothing** real. (macOS/Linux: `git log --all -p | grep -E "mongodb\+srv://|key=|ADMIN_TOKEN="`.)
- [ ] No `.env` file was ever committed (`git log --all --diff-filter=A --name-only | Select-String "\.env$"`).
- [ ] No raw TomTom data in git (no CSV/JSON exports, `data_exports/` is ignored).
- [ ] Render logs don't print URLs with `key=`.
- [ ] If anything leaked at any time, **rotate it now** ([runbook: a secret leaked](../guides/runbook.md#a-secret-leaked)). Deleting the commit is not enough.

### Step 8: Clean up

1. **Delete `trafficflow-v1/`.** It's preserved in the `v1` tag forever (`git checkout v1` to look at it).
2. **Unused shadcn components:** v1 shipped 57 files in `components/ui/`. List the ones that are used:

   ```powershell
   Get-ChildItem frontend\components\ui -File | ForEach-Object {
     $name = $_.BaseName
     $used = Get-ChildItem -Recurse -Include *.ts,*.tsx frontend\app,frontend\components,frontend\hooks,frontend\lib |
       Where-Object { $_.FullName -notlike "*\components\ui\*" } |
       Select-String -Pattern "components/ui/$name['""]" -Quiet
     if (-not $used) { $_.Name }
   }
   ```

   Delete the printed files. Run lint, `tsc` and build again: some ui files import each other, so repeat until nothing more can go.
3. **Unused npm packages:** `npx depcheck` in `frontend/`. Remove what's really unused (`npm uninstall …`), then rebuild.
4. **`public/`:** remove placeholder images that aren't referenced.
5. Search for leftovers: `TODO`, `console.log`, `print(` (use the logger), commented-out code blocks.

### Step 9: Final manual test (desktop + phone)

| Check | Expected |
|---|---|
| Open the Vercel link on a phone over mobile data | Map + list load in < 5 s (warm server) |
| Health badge | Green "Live · updated N min ago" |
| Junction page | Live status, today's actual + forecast, history, heatmap |
| `/plan` with 2 junctions | Best / worst times shown |
| `/model` | Comparison table, importance, tracked accuracy chart |
| Turn off Wi-Fi briefly | Friendly error states, no white screen |
| Lighthouse (Chrome DevTools, mobile) | Accessibility ≥ 90; performance reasonable (map pages are heavier) |
| Attribution | "© TomTom", "Weather: Open-Meteo (CC BY 4.0)", "© OpenStreetMap contributors" visible |

### Step 10: The final README

Replace the Phase 0 placeholder. Suggested outline:

```markdown
# TrafficFlow: live traffic & forecasts for Ahmedabad

[CI badge] [Collect badge] [Daily badge]

One paragraph: what it does and who it's for. **Live site:** https://<project>.vercel.app

![screenshot of the map page](docs/images/map.png)

## Features
## How it works          ← 5 lines + the diagram from docs/reference/architecture.md
## Accuracy              ← link to /model; say plainly what "level right X%" means
## Run it locally        ← exact commands (backend, frontend), .env examples, 30-minute target
## Project structure     ← short tree
## Data sources & credits ← TomTom, Open-Meteo, OpenStreetMap, holidays
## Limitations
## Team                  ← Narayan, Arjun, Vency (roles)
## License
```

- **Screenshots:** save them in `docs/images/` (create the folder) and compress them to < 300 KB each.
- **License:** choose one for *your code* (MIT is common for student projects). Say clearly that TomTom data is **not** covered and is not in the repo.

### Step 11: Fresh-clone test (the real Definition of Done)

Ask a teammate who did **not** build the backend to do this on their machine, with only the README:

1. `git clone …`
2. Create the `.env` files from the examples (you give them the dev DB connection string privately).
3. Start the backend and the frontend, open `http://localhost:3000`, see real data from `trafficflow_dev`.
4. Run `pytest`.

**Time it.** Every place they got stuck is a README fix. Target: **≤ 30 minutes**.

### Step 12: Release

```powershell
git tag -a v2.0.0 -m "TrafficFlow v2: live Ahmedabad traffic, forecasts, tracked accuracy"
git push origin v2.0.0
```

Create a GitHub Release from the tag with a short changelog (v1 → v2 differences, from [product-vision.md](../reference/product-vision.md)).

---

## 5. Definition of Done

- [ ] `ci.yml` is green on `main`; branch protection requires it.
- [ ] Backend coverage ≥ 70% of `app/`.
- [ ] Backend live on Render; `/api/health` returns `ok` with fresh data and `method: "model"` (or an honest `"baseline"`).
- [ ] Frontend live on Vercel and talks to the backend without CORS errors.
- [ ] Keep-warm job running with failure emails on; weekly retrain's reload step is green.
- [ ] Secrets audit passed; nothing secret or raw TomTom data in git history.
- [ ] `trafficflow-v1/`, unused ui components and packages removed; build still passes.
- [ ] Final README with live link, screenshots, quick start, credits and limitations.
- [ ] Fresh-clone test done in ≤ 30 minutes, and the README was fixed where people got stuck.
- [ ] Tag `v2.0.0` pushed.

## 6. How to verify

```powershell
curl.exe https://trafficflow-api.onrender.com/api/health
curl.exe https://trafficflow-api.onrender.com/api/model
curl.exe -X POST https://trafficflow-api.onrender.com/api/admin/reload-model            # → 401 without a token
```

On GitHub, the **Actions** tab shows green runs for CI, Collect traffic data, Daily forecast check and Weekly retrain.

## 7. Common pitfalls

| Problem | Fix |
|---|---|
| Render build fails on a package | `PYTHON_VERSION` not set (Render used a different Python). Set it to your local version. |
| Render "Out of memory" | Model file too large (Random Forest). Retrain with smaller `max_depth` / `n_estimators`; aim for < 50 MB. |
| Site shows "Couldn't reach the server" | `NEXT_PUBLIC_API_URL` wrong or has a trailing slash; you changed it without redeploying. |
| CORS error in the browser console | Vercel URL missing from `CORS_ORIGINS`, or written with a trailing `/`. |
| Atlas "IP not allowed" from Render | Network Access must include `0.0.0.0/0` ([config-and-security.md](../reference/config-and-security.md)). |
| CI passes locally but fails on GitHub | Lock file out of date (`npm ci` is strict), or a test silently needs your `.env`. Tests must not need secrets. |
| The first page load is slow every morning | Keep-warm job is off or failing; check its history in cron-job.org. |
| Scheduled workflows stopped after 2 months | GitHub disables schedules after 60 days without repo activity. See the [runbook](../guides/runbook.md#github-schedules-stopped). |

## 8. Explain it in 3 sentences

> Every push to GitHub runs our tests and checks on both backend and frontend, and code can only reach `main` if they pass. The backend runs on Render's free tier in Singapore, the website on Vercel, and the database on MongoDB Atlas in Mumbai, with all secrets kept in those services' settings and never in the code. We deleted the old v1 code, wrote a README that a teammate followed from a fresh clone in under 30 minutes, and tagged the result as version 2.0.0.
