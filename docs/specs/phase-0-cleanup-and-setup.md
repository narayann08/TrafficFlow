# Phase 0: Clean Slate and Project Setup

> **Goal:** Put the project under git, park the v1 code safely in `trafficflow-v1/`, fix basic hygiene, connect MongoDB Atlas, and get an empty Python FastAPI backend running with a real `/api/health` endpoint.

> **Update (after Phase 0):** the `trafficflow-v1/` folder and the `v1` tag were removed once Phase 0 was done. The steps below are kept as a record of how Phase 0 was built.

| | |
|---|---|
| **Effort** | 0.5–1 day |
| **Needs** | Nothing (first phase) |
| **Unlocks** | Phase 1 |

---

## 1. Why this phase matters

Right now the project is **not a git repo**, so any mistake is permanent. It also has three servers and inconsistent ports. Before building anything new we want:

- a safe copy of v1 we can always go back to (`git tag v1`);
- one clean place for the new backend;
- a database connection that **reports problems instead of crashing** (v1's Express server called `process.exit(1)` when MongoDB was down).

## 2. Prerequisites

- **Git** installed (`git --version`).
- **Python 3.12** installed (`py -3.12 --version` on Windows, `python3.12 --version` on macOS/Linux).
- **Node.js 20+** and npm (`node --version`).
- A **GitHub** account.
- A **MongoDB Atlas** account (free): https://www.mongodb.com/cloud/atlas

## 3. Deliverables

| File / thing | Description |
|---|---|
| Git repo + tag `v1` | Snapshot of the original project |
| GitHub repository | Public (recommended, see [D-11](../reference/decisions-log.md#d-11-scheduling-with-github-actions)) |
| `trafficflow-v1/express-backend/`, `trafficflow-v1/flask-ml/`, `trafficflow-v1/README-v1.md` | v1 code parked |
| `.gitignore` | Fixed (v1 had lines starting with a space, which never matched) |
| `backend/` | New Python backend skeleton |
| `backend/app/{__init__,main,config,db}.py`, `backend/app/routers/{__init__,health}.py` | Skeleton files |
| `backend/requirements.txt`, `backend/.env.example`, `backend/.env` (not committed) | Setup |
| `backend/tests/test_health.py` | First test |
| `frontend/` | One package manager (npm), `ignoreBuildErrors` removed, ESLint set up (`eslint.config.mjs`) |
| `README.md` (root) | Short placeholder pointing to `docs/` |

---

## 4. Steps

### Step 1: Fix `.gitignore` first

Replace the root `.gitignore` with:

```gitignore
# --- Secrets (never commit) ---
.env
.env.*
!.env.example
!.env.local.example

# --- Python ---
__pycache__/
*.py[cod]
.venv/
venv/
.pytest_cache/
.ruff_cache/
.coverage

# --- Node / Next.js ---
node_modules/
.next/
out/
*.tsbuildinfo

# --- ML artifacts (models live in MongoDB GridFS, never in git) ---
*.joblib
*.pkl

# --- Data exports (never commit raw third-party data) ---
backend/data_exports/

# --- OS / editor ---
.DS_Store
Thumbs.db
```

> Because `*.pkl` is ignored, v1's model files (e.g. the 7.4 MB `rf_model.pkl`) will **not** be in the v1 snapshot. That's fine; `trafficflow-v1/flask-ml/train.py` can recreate them.

### Step 2: Create the git repo and snapshot v1

Run from the project root:

```powershell
git init
git add .
git status            # check: no .env files, no node_modules, no .pkl files
git commit -m "v1: original TrafficFlow project (snapshot before v2 rebuild)"
git tag v1
```

### Step 3: Push to GitHub

1. Create a new **empty** repository on GitHub (no README, no .gitignore). Make it **public** if you can; see D-11 for why (free scheduled workflows).
2. Then run:

```powershell
git branch -M main
git remote add origin https://github.com/<your-user>/TrafficFlow.git
git push -u origin main --tags
```

### Step 4: Park v1 in `trafficflow-v1/`

```powershell
git checkout -b phase-0-setup
New-Item -ItemType Directory -Force trafficflow-v1 | Out-Null
git mv backend trafficflow-v1/express-backend
git mv ml trafficflow-v1/flask-ml
git mv README.md trafficflow-v1/README-v1.md
git commit -m "Move v1 backend and ML into trafficflow-v1/"
```

> The old website will now show errors when you click "Run Prediction", because its backend moved. **That's expected.** Phase 4 replaces the website.

### Step 5: Frontend hygiene

1. **Use one package manager (npm).** Delete `frontend/pnpm-lock.yaml` (v1 had both lock files).
2. **Remove `ignoreBuildErrors`** from `frontend/next.config.mjs`:

   ```js
   /** @type {import('next').NextConfig} */
   const nextConfig = {
     images: { unoptimized: true },
   }
   export default nextConfig
   ```

3. Run the type check and see what was being hidden:

   ```powershell
   cd frontend
   npm install
   npx tsc --noEmit
   ```

   - If errors are only in `components/traffic-dashboard.tsx` (the old 1,278-line component), you may leave them. That file is **deleted in Phase 4**. Write this down in the Phase 4 checklist.
   - Fix any errors in other files now.
4. **Make `npm run lint` work.** v1's `package.json` has `"lint": "eslint ."` but ESLint isn't installed and has no config. Note that Next.js 16 no longer has `next lint`, so we call ESLint directly.

   ```powershell
   npm install --save-dev eslint eslint-config-next
   ```

   Create `frontend/eslint.config.mjs`:

   ```js
   import { defineConfig, globalIgnores } from "eslint/config";
   import nextVitals from "eslint-config-next/core-web-vitals";
   import nextTs from "eslint-config-next/typescript";

   export default defineConfig([
     ...nextVitals,
     ...nextTs,
     globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
   ]);
   ```

   > This matches what `create-next-app` generates for Next.js 16. If your version generates something different, copy that instead. Then run `npm run lint`. As with `tsc`, lint errors in `traffic-dashboard.tsx` can wait for Phase 4.
5. Check whether `frontend/styles/globals.css` is imported anywhere (`app/layout.tsx` imports `app/globals.css`). If not, delete it.
6. Create `frontend/.env.local.example`:

   ```dotenv
   NEXT_PUBLIC_API_URL=http://localhost:8000
   # Optional, Phase 4+: separate, domain-restricted TomTom key for map tiles only
   # NEXT_PUBLIC_TOMTOM_MAP_KEY=
   ```

### Step 6: Create the MongoDB Atlas cluster

1. Atlas → **Create** → **M0 (Free)**. Provider **AWS**, region **Mumbai (ap-south-1)**, the closest to Ahmedabad.
2. **Database Access** → Add user `trafficflow_app` → password (auto-generate, save it in a password manager) → role: **readWrite** on databases `trafficflow` and `trafficflow_dev` ("Specific privileges").
3. **Network Access** → add your current IP for now. In Phase 2 you will add `0.0.0.0/0` for GitHub Actions; see [config-and-security.md §5](../reference/config-and-security.md#5-mongodb-atlas-security).
4. **Connect → Drivers → Python**: copy the `mongodb+srv://...` connection string.

### Step 7: Create the Python backend skeleton

```powershell
mkdir backend, backend/app, backend/app/routers, backend/tests, backend/scripts, backend/data
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1          # macOS/Linux: source .venv/bin/activate
```

> If PowerShell refuses to run `Activate.ps1`, run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

Create empty `__init__.py` files in `backend/app/`, `backend/app/routers/`, `backend/tests/` and `backend/scripts/`. This lets you run scripts as `python -m scripts.<name>` from the `backend/` folder.

**`backend/requirements.txt`** contains everything the whole project needs, so it is installed once:

```text
# Web API
fastapi
uvicorn[standard]
pydantic-settings
# Database
pymongo
# Talking to TomTom / Open-Meteo
requests
# Data + ML
pandas
numpy
scikit-learn
joblib
holidays
# Testing + code quality
pytest
pytest-cov
httpx
mongomock
ruff
```

```powershell
pip install -r requirements.txt
pip freeze | Select-String -Pattern "fastapi|uvicorn|pydantic-settings|pymongo|requests|pandas|numpy|scikit-learn|joblib|holidays|pytest|httpx|mongomock|ruff"
```

Then **pin the versions you got** in `requirements.txt` (e.g. `fastapi==0.x.y`). That way GitHub Actions, Render and teammates install exactly the same versions. A model saved with one scikit-learn version may not load with another.

**`backend/.env.example`** and **`backend/.env`**: copy the example from [config-and-security.md §1](../reference/config-and-security.md#1-backend-environment-variables-backendenv), then put the real `MONGODB_URI` in `.env`. Leave `TOMTOM_API_KEY` empty until Phase 1.

**`backend/app/config.py`**: as in [config-and-security.md](../reference/config-and-security.md#backendappconfigpy-sketch).

**`backend/app/db.py`:**

```python
"""
db.py: the ONE place that knows how to reach MongoDB.

Why: every other file calls get_db() instead of creating its own connection,
and tests can swap in a fake database with use_test_db().
"""
import logging

from pymongo import MongoClient
from pymongo.database import Database

from app.config import settings

logger = logging.getLogger(__name__)

_database: Database | None = None


def get_db() -> Database:
    """Return the MongoDB database, connecting on first use."""
    global _database
    if _database is None:
        # tz_aware=True -> datetimes come back with timezone info (UTC). See data-model.md §1.
        client = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=5000, tz_aware=True)
        _database = client[settings.mongodb_db]
    return _database


def use_test_db(fake_database: Database) -> None:
    """Tests call this to use a fake (mongomock) database instead of Atlas."""
    global _database
    _database = fake_database


def ping() -> bool:
    """True if MongoDB answers within 5 seconds. Never raises."""
    try:
        get_db().command("ping")
        return True
    except Exception as error:  # we only want a yes/no answer here
        logger.warning("MongoDB ping failed: %s", type(error).__name__)
        return False
```

**`backend/app/routers/health.py`** (Phase 0 version; Phase 3 adds data freshness and Phase 6 adds model info):

```python
"""
health.py: GET /api/health: "is the backend alive and can it reach the database?"

Used by the website's status badge, the keep-alive pinger and Render's health check.
"""
from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app import db

router = APIRouter()


@router.get("/api/health")
def health() -> JSONResponse:
    database_ok = db.ping()
    body = {
        "status": "ok" if database_ok else "down",
        "time": datetime.now(timezone.utc).isoformat(),
        "db": "connected" if database_ok else "unreachable",
    }
    return JSONResponse(body, status_code=200 if database_ok else 503)
```

**`backend/app/main.py`:**

```python
"""
main.py: creates the FastAPI app: settings, CORS, and all routers.

Run locally (from the backend/ folder):  uvicorn app.main:app --reload
"""
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import health

logging.basicConfig(level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

app = FastAPI(title="TrafficFlow API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",")],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(health.router)
```

### Step 8: First test

**`backend/tests/test_health.py`:**

```python
from fastapi.testclient import TestClient

from app import db
from app.main import app

client = TestClient(app)


def test_health_ok_when_database_answers(monkeypatch):
    monkeypatch.setattr(db, "ping", lambda: True)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["db"] == "connected"


def test_health_reports_down_instead_of_crashing(monkeypatch):
    monkeypatch.setattr(db, "ping", lambda: False)
    response = client.get("/api/health")
    assert response.status_code == 503
    assert response.json()["status"] == "down"
```

### Step 9: Root README placeholder

```markdown
# TrafficFlow v2: Ahmedabad live traffic + forecasts

🚧 Being rebuilt. Start with [docs/README.md](docs/README.md).
The original version is in `trafficflow-v1/` and at git tag `v1`.
```

Commit, push the branch, open a pull request, and merge it into `main`.

---

## 5. Definition of Done

- [ ] Git repo exists, tag `v1` pushed to GitHub.
- [ ] `trafficflow-v1/` holds the v1 Express backend, Flask ML and README; the root has `backend/` (new), `frontend/`, `docs/`.
- [ ] `.gitignore` is fixed; `git status` shows no `.env`, `.venv`, `node_modules`, `.pkl`.
- [ ] `uvicorn app.main:app --reload` starts and `GET http://localhost:8000/api/health` returns `"db": "connected"`.
- [ ] With a wrong `MONGODB_URI`, the server **keeps running** and `/api/health` returns `503` with `"status": "down"`.
- [ ] `pytest` passes (2 tests).
- [ ] `frontend/pnpm-lock.yaml` is deleted, `ignoreBuildErrors` is removed, and any remaining type errors are only in `traffic-dashboard.tsx` (noted for Phase 4).
- [ ] ESLint is installed with `eslint.config.mjs`; `npm run lint` runs (any remaining errors are only in `traffic-dashboard.tsx`).
- [ ] Versions are pinned in `backend/requirements.txt`.

## 6. How to verify

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
# In a second terminal:
curl.exe http://localhost:8000/api/health
# Expected: {"status":"ok","time":"2026-12-..","db":"connected"}
pytest -q
# Expected: 2 passed
```

Open http://localhost:8000/docs. Swagger UI should list `GET /api/health`.

## 7. Common pitfalls

| Problem | Fix |
|---|---|
| `ModuleNotFoundError: No module named 'app'` | Run commands **from the `backend/` folder**, and make sure `app/__init__.py` exists. |
| `/api/health` takes 5 s then says `unreachable` | Your IP isn't in Atlas **Network Access**, or the password in the URI is wrong. Special characters in the password must be URL-encoded. |
| `Activate.ps1 cannot be loaded` | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| Committed `.env` by accident | Remove it from git (`git rm --cached backend/.env`), commit, and **change the Atlas password**, because it is now in history. |
| `py -3.12` not found | Install Python 3.12 from python.org and tick "Add to PATH". |

## 8. Explain it in 3 sentences

> We saved the original project in git under the tag `v1` and moved its code into a `trafficflow-v1/` folder, so nothing is lost. We created a single new Python backend with FastAPI that connects to a free MongoDB Atlas database. Its `/api/health` endpoint honestly reports whether the database is reachable, instead of crashing like v1 did.
