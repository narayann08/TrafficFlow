# Configuration and Security

## 1. Backend environment variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and fill in the values. **`.env` is never committed.**

| Variable | Example | Required | Used for |
|---|---|---|---|
| `MONGODB_URI` | `mongodb+srv://trafficflow_app:<password>@cluster0.xxxxx.mongodb.net/` | ✅ | Database connection |
| `MONGODB_DB` | `trafficflow_dev` (local) / `trafficflow` (production) | ✅ | Which database to use |
| `TOMTOM_API_KEY` | `abc123...` | ✅ (collector) | Live traffic |
| `CITY_NAME` | `Ahmedabad` | | Labels |
| `CITY_LAT` | `23.0225` | | Weather location |
| `CITY_LON` | `72.5714` | | Weather location |
| `TIMEZONE` | `Asia/Kolkata` | | Features + display |
| `COLLECT_INTERVAL_MIN` | `30` | | Slot size (15 or 30) |
| `MIN_TRAINING_DAYS` | `14` | | Training gate |
| `ADMIN_TOKEN` | 40+ random characters | ✅ (production) | Protects `/api/admin/*` |
| `CORS_ORIGINS` | `http://localhost:3000` | | Allowed website origins (comma-separated) |
| `LOG_LEVEL` | `INFO` | | Logging detail |

`backend/.env.example` (this file **is** committed; it contains no real secrets):

```dotenv
# --- Database (MongoDB Atlas) ---
MONGODB_URI=mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/
MONGODB_DB=trafficflow_dev

# --- Live traffic (TomTom) ---
TOMTOM_API_KEY=put-your-key-here

# --- City ---
CITY_NAME=Ahmedabad
CITY_LAT=23.0225
CITY_LON=72.5714
TIMEZONE=Asia/Kolkata

# --- Collection + ML ---
COLLECT_INTERVAL_MIN=30
MIN_TRAINING_DAYS=14

# --- Security ---
ADMIN_TOKEN=change-me-to-a-long-random-string
CORS_ORIGINS=http://localhost:3000

LOG_LEVEL=INFO
```

Generate a strong admin token:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(40))"
```

### `backend/app/config.py` sketch

```python
"""
config.py: reads all settings from environment variables (or the .env file).

Why: keeps secrets out of the code and puts every setting in one place.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mongodb_uri: str
    mongodb_db: str = "trafficflow_dev"
    tomtom_api_key: str = ""
    city_name: str = "Ahmedabad"
    city_lat: float = 23.0225
    city_lon: float = 72.5714
    timezone: str = "Asia/Kolkata"
    collect_interval_min: int = 30
    min_training_days: int = 14
    admin_token: str = ""
    cors_origins: str = "http://localhost:3000"
    log_level: str = "INFO"


settings = Settings()
```

## 2. Frontend environment variables (`frontend/.env.local`)

| Variable | Example | Required | Note |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | ✅ | Backend base URL |
| `NEXT_PUBLIC_TOMTOM_MAP_KEY` | `xyz...` | optional | **Separate**, domain-restricted key, only for traffic map tiles |

> ⚠️ Anything starting with `NEXT_PUBLIC_` is **visible to every visitor** in the browser. Never put `TOMTOM_API_KEY`, `MONGODB_URI` or `ADMIN_TOKEN` in the frontend.

## 3. Where each secret lives

| Secret | Local | GitHub Actions | Render (backend) | Vercel (frontend) |
|---|---|---|---|---|
| `MONGODB_URI` | `backend/.env` | Repository secret | Environment var | — |
| `MONGODB_DB` | `backend/.env` | Repository secret (`trafficflow`) | Environment var | — |
| `TOMTOM_API_KEY` | `backend/.env` | Repository secret | Environment var (only if `/api/admin/collect` is used) | — |
| `ADMIN_TOKEN` | `backend/.env` | Repository secret | Environment var | — |
| `BACKEND_URL` | — | Repository secret (Render URL) | — | — |
| `NEXT_PUBLIC_API_URL` | `frontend/.env.local` | — | — | Environment var |

GitHub: **Settings → Secrets and variables → Actions → New repository secret**. GitHub automatically hides secret values in workflow logs.

## 4. Secrets: never-leak checklist

- [ ] `.gitignore` contains `.env`, `.env.*` (except `.env.example`), `.venv/`, `node_modules/`, `.next/`, `*.joblib`, `*.pkl`.
- [ ] **TomTom error messages never include the URL.** `requests`' `raise_for_status()` message contains the full URL, **including `key=...`**. Catch it and raise our own message instead:

  ```python
  if response.status_code != 200:
      # Don't use response.raise_for_status(): its message contains the URL with our API key.
      raise TomTomError(f"TomTom returned HTTP {response.status_code}")
  ```

- [ ] Never log `settings` as a whole object or the MongoDB URI.
- [ ] Error responses from the API never include stack traces (only `code` + `message`).
- [ ] Before making the repo public: search for keys with `git grep -i "key="` and `git grep -i "mongodb+srv"`.
- [ ] **If a key leaks:** rotate it immediately (TomTom dashboard → regenerate; Atlas → Database Access → edit password), update all places in §3, then see [runbook.md](../guides/runbook.md#a-secret-leaked).

## 5. MongoDB Atlas security

- Create a **dedicated database user** (e.g. `trafficflow_app`) with role **readWrite** on the `trafficflow` and `trafficflow_dev` databases only. Don't use an admin user.
- Use a long random password (Atlas can generate one).
- **Network access:** GitHub Actions and Render use changing IP addresses, so the allowlist must be `0.0.0.0/0`. This is acceptable for a student project **only because** the user is limited and the password is strong. Mention it as a known trade-off.

## 6. API security

| Concern | Measure |
|---|---|
| Admin endpoints | `X-Admin-Token` header compared with `secrets.compare_digest(given, settings.admin_token)`; if `ADMIN_TOKEN` is empty, admin endpoints are **disabled** (always 401) |
| CORS | Only the origins in `CORS_ORIGINS`; methods `GET`, `POST` |
| Input validation | Path/query parameters validated (FastAPI types + explicit range checks); unknown hotspot ids → 404 |
| Quota abuse | Public endpoints **never** call TomTom; only the collector does ([architecture.md](architecture.md#1-the-big-picture)) |
| Weather API abuse | Weather forecast cached in memory for 60 min; at most ~24 calls/day from the API |
| No user data | No accounts, no personal data stored. The v1 prediction-history feature is removed |

## 7. Licences and attribution (must be visible in the UI footer)

| Data | Attribution text |
|---|---|
| TomTom | "Traffic data © TomTom" |
| Open-Meteo | "Weather data by Open-Meteo.com" (CC BY 4.0) |
| OpenStreetMap | "© OpenStreetMap contributors" |

Also show: "Forecasts are estimates. Don't use this app while driving."
