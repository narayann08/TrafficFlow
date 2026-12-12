# Runbook: Running and Fixing TrafficFlow

> How to run the project, what to check regularly, and what to do when something breaks. Each problem is described as **symptom → check → fix**.

---

## 1. Run it locally

### Backend

**Windows (PowerShell):**

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1          # if blocked: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
pip install -r requirements.txt
Copy-Item .env.example .env           # then fill in the values (see config-and-security.md)
uvicorn app.main:app --reload --port 8000
```

**macOS / Linux:**

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Open http://localhost:8000/api/health and http://localhost:8000/docs.

### Frontend

```powershell
cd frontend
npm ci
Copy-Item .env.local.example .env.local      # macOS/Linux: cp .env.local.example .env.local
npm run dev
```

Open http://localhost:3000.

> **Local = `trafficflow_dev`.** Your `.env` should point to the dev database. Only switch to `MONGODB_DB=trafficflow` (production) on purpose, for one command, and know what that command writes.

> **Windows PowerShell 5.1:** `curl` is an alias for `Invoke-WebRequest` there, and flags like `-X` and `-H` fail. Type **`curl.exe`**, which is the real curl that ships with Windows 10/11.

### Everyday commands (in `backend/`, venv active)

| Task | Command |
|---|---|
| Run tests | `pytest` (coverage: `pytest --cov`) |
| Lint | `ruff check .` (auto-fix: `ruff check . --fix`) |
| Check TomTom + Open-Meteo work | `python -m scripts.check_apis` |
| Collect one round now | `python -m scripts.collect_once` |
| Data quality | `python -m scripts.data_report --days 7` |
| Train (compare only) | `python -m scripts.train_models --dry-run` |
| Train (save champion) | `python -m scripts.train_models` |
| Weekly-style retrain | `python -m scripts.train_models --weekly` |
| Save today's forecasts | `python -m scripts.snapshot_forecasts` |
| Score a day | `python -m scripts.score_forecasts --date YYYY-MM-DD` |
| List / switch models | `python -m scripts.set_champion --list` / `python -m scripts.set_champion <version>` |

Frontend (in `frontend/`): `npm run dev`, `npm run lint`, `npx tsc --noEmit`, `npm run build`.

---

## 2. Routine checks

| How often | What | Where |
|---|---|---|
| Daily (first week), then weekly | All workflows green | GitHub → **Actions** |
| Weekly | `data_report --days 7` ≥ 95% per hotspot | Terminal (production DB) |
| Weekly | Tracked accuracy above the baseline line | Website `/model` |
| Weekly | Did the Sunday retrain promote or keep? | Actions → Weekly retrain → log |
| Monthly | TomTom usage vs quota | TomTom developer dashboard |
| Monthly | Atlas storage (< 400 MB of 512 MB) | Atlas → Cluster → Metrics |
| Monthly | A commit to the repo (keeps schedules alive) | See [GitHub schedules stopped](#github-schedules-stopped) |
| Before festivals | Add rows to `special_days.csv` | Uttarayan, Navratri, Rath Yatra, big matches |

---

## 3. Troubleshooting

### Collector workflow is failing (red runs in Actions)

- **Check:** open the failed run → the `collect_once` step → read the last lines. Then check `collection_runs` for the newest document's `errors`.
- **Fix by error:**
  - `TomTom returned HTTP 403`: key wrong, deleted, or the Traffic API isn't enabled for it. Check the GitHub secret `TOMTOM_API_KEY` and the TomTom dashboard.
  - `TomTom returned HTTP 429`: see [Quota exceeded](#tomtom-quota-exceeded-http-429).
  - `ServerSelectionTimeoutError` / `DB_UNAVAILABLE`: see [Can't connect to Atlas](#cant-connect-to-atlas).
  - Only one hotspot fails every time: its point may no longer match a road segment (road works, new flyover). Run `python -m scripts.check_apis --hotspot <id>` and re-verify it as in [phase 1, step 4](../specs/phase-1-data-sources-and-hotspots.md#step-4-pick-and-verify-10-hotspots).

### TomTom quota exceeded (HTTP 429)

- **Check:** TomTom dashboard usage. `collection_runs.tomtom_requests` per day (`data_report` prints it).
- **Fix:**
  1. Are two schedulers running at once (GitHub **and** cron-job.org)? Turn one off.
  2. Did someone add hotspots or switch to every 15 minutes? Recalculate: hotspots × runs per day ([data-sources.md §6](../reference/data-sources.md#6-request-budget)).
  3. Did a retry loop go wrong? Each failed call is retried at most twice ([phase 2](../specs/phase-2-data-collector.md)).
  4. Until the quota resets, the site shows "stale" honestly. Nothing else to do.

### Can't connect to Atlas

- **Check:** the error text, and whether `/api/health` shows `"db": "down"`.
- **Fix:**
  - "IP not allowed": Atlas → Network Access must include `0.0.0.0/0` (Render and GitHub use changing IPs).
  - "Authentication failed": wrong password, **or** the password has special characters that aren't URL-encoded in the URI (`@` → `%40`, `:` → `%3A`, `/` → `%2F`). Easiest: generate a password with only letters and numbers.
  - DNS / SRV errors on a home network: try another network or the phone hotspot. Some routers block SRV lookups.
  - Atlas paused the cluster after long inactivity (free tier): resume it in the Atlas UI.

### The website shows "stale" data

- **Check:** `/api/health` → `last_reading_at`. Then the Actions tab: when did "Collect traffic data" last run?
- **Fix:** the collector is failing (above) or GitHub stopped running it (below). Start a run by hand (**Run workflow**) to fill the gap right away.

### GitHub schedules stopped

GitHub **disables scheduled workflows in public repos after 60 days without repository activity** (commits, etc.). Workflow runs themselves don't count. Schedules can also be delayed or skipped when GitHub is busy.

- **Check:** Actions tab → the workflow shows a banner "This scheduled workflow is disabled…", or the last run is hours or days old.
- **Fix:**
  1. Actions → select the workflow → **Enable workflow**. Do it for `collect`, `daily` and `train`.
  2. Run **Collect traffic data** once by hand.
  3. Prevent it: make a small commit at least monthly (updating `special_days.csv` before festivals is a natural one).
  4. If schedules keep being unreliable, switch collection to the cron-job.org fallback ([phase 2, step 7](../specs/phase-2-data-collector.md#step-7-fallback-scheduler-only-if-github-schedules-dont-run)).
  5. Fill weather gaps from the Open-Meteo archive if needed ([data-sources.md §2](../reference/data-sources.md#archive-fill-gaps-in-collected-weather-eg-after-downtime)). Traffic gaps can't be filled; that's fine, because training handles missing slots.

### The site is slow on first load / "server is waking up"

- **Check:** cron-job.org → keep-warm job history. Are the pings succeeding every 10 minutes?
- **Fix:** re-enable the job, or check that the URL is right. Render's free instance hours are limited per month; if they ran out, the service stays down until the next month (Render dashboard shows this).

### CORS error in the browser console

- **Check:** the exact origin in the error (e.g. `https://trafficflow.vercel.app`).
- **Fix:** add it to `CORS_ORIGINS` on Render: exact match, `https://`, **no trailing slash**. Render restarts by itself. Vercel preview URLs are expected to fail (see [phase 8](../specs/phase-8-testing-deployment-handover.md#step-5-connect-them-cors)).

### Model fails to load / "version mismatch" warnings

- **Symptom:** Render logs show an error from `joblib.load`, or `InconsistentVersionWarning`, and `/api/health` → `model.method` is `"baseline"` or `"none"`.
- **Cause:** the model was trained with different `scikit-learn` / `numpy` versions than the server runs. The model card's `library_versions` shows what it was trained with.
- **Fix:** make sure everything uses the **same pinned `requirements.txt`** (your laptop venv, GitHub Actions and Render). Then retrain (`train_models` or run **Weekly retrain** by hand) and reload the model.

### Forecasts look wrong

- **Flat line, the same every day:** the champion may be the baseline with too little data, or features are broken. Check `/api/model` → `champion.name` and `training_data`. Run `pytest tests/test_features.py`.
- **Shifted by 5½ hours:** a UTC/IST mix-up, usually in `make_slots()` or the frontend formatting. All display times must go through `lib/format.ts`.
- **One junction is always wrong:** its TomTom segment may have changed. Re-verify the hotspot (`check_apis --hotspot <id>`).
- **Everything got worse after a date:** a real change (monsoon, new metro works, a flyover). Retrain. If it keeps happening, consider the drift alarm ([phase 9](../specs/phase-9-stretch-ideas.md#98-drift-alarm)).
- **A festival day was badly predicted:** was it in `special_days.csv`? Add it (even afterwards; it helps future training).

---

## 4. Procedures

### Retrain by hand

1. Easiest: GitHub → Actions → **Weekly retrain** → **Run workflow**. It trains, applies the promotion rule and reloads the API.
2. From your laptop (production data):

   ```powershell
   $env:MONGODB_DB = "trafficflow"
   python -m scripts.train_models --dry-run     # look at the table first
   python -m scripts.train_models --weekly      # applies the promotion rule
   Remove-Item Env:MONGODB_DB                   # back to dev
   ```

3. Reload the API (next section).

### Reload the model on the live API

```powershell
curl.exe -X POST https://trafficflow-api.onrender.com/api/admin/reload-model -H "X-Admin-Token: <ADMIN_TOKEN>"
```

Restarting the Render service does the same (it loads the champion at startup).

### Roll back to an earlier model

```powershell
$env:MONGODB_DB = "trafficflow"
python -m scripts.set_champion --list
python -m scripts.set_champion 2027-01-17-gradient_boosting
Remove-Item Env:MONGODB_DB
```

Then [reload the model](#reload-the-model-on-the-live-api). Only versions that still have a file can be chosen (the newest 8 are kept). Write down why you rolled back in the decisions log.

### Add or retire a hotspot

- **Add:** verify it first ([phase 1, step 4](../specs/phase-1-data-sources-and-hotspots.md#step-4-pick-and-verify-10-hotspots)), add it to `hotspots.json` with a new, permanent `id`, and recheck the quota. Forecasts for it are weak until it has ~2 weeks of data; the model page should say so.
- **Retire:** set `"active": false`. **Never delete or rename an `id`**, because old readings refer to it.

### Add a special day

Add a row to `backend/data/special_days.csv` (`date,name,type,note`), commit and push. The collector and predictor read it on their next run. The model learns its effect at the next weekly retrain.

### A secret leaked

A secret is "leaked" if it was ever **pushed to GitHub** (even for a minute, even in a deleted commit), pasted in a chat or screenshot, or printed in a public log. **Rotating is the fix; deleting is not enough.**

1. **Rotate immediately:**
   - **TomTom key:** developer portal → create a new key, then delete the old one.
   - **Atlas password:** Atlas → Database Access → edit `trafficflow_app` → new password.
   - **`ADMIN_TOKEN`:** generate a new one: `python -c "import secrets; print(secrets.token_urlsafe(32))"`.
2. **Update every place it lives:** local `.env`, GitHub secrets, Render environment, cron-job.org headers ([where secrets live](../reference/config-and-security.md)).
3. **Check for misuse:** TomTom usage graph (unexpected spikes?), Atlas → Activity feed.
4. **Clean up the repo** if it was committed: remove it in a new commit. Rewriting history (`git filter-repo`) is optional because the old value is already dead after step 1.
5. **Prevent it:** check `.gitignore`, run `git status` before every commit, and never print settings in logs.

### Atlas storage is getting full

1. `data_report` / Atlas metrics: which collection is biggest?
2. Run the model clean-up by hand: `python -c "from app.ml.model_store import cleanup_old_models; print(cleanup_old_models(keep=8))"`.
3. Check that the TTL index on `collection_runs` exists ([phase 7, step 8](../specs/phase-7-accuracy-tracking-and-automation.md#step-8-housekeeping)).
4. Last resort: delete `forecast_snapshots` older than 6 months (scores are kept, so the accuracy history survives).

### Stop everything (e.g. a terms-of-use problem with TomTom)

1. GitHub → Actions → **Disable** the `Collect traffic data` workflow (and the cron-job.org fallback if used).
2. The website keeps working with the last data, marked **stale**, and forecasts continue from the trained model.
3. Record the situation in [decisions-log.md](../reference/decisions-log.md) (D-03).
