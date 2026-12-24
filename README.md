<p align="center">
  <img src=".github/images/banner.webp" width="100%" alt="The top of the home page: a drawing of Ahmedabad by the Sabarmati with the headline &quot;Ahmedabad is busy but moving&quot;, and road signs giving West Ahmedabad 71% and East Ahmedabad 79% of empty-road speed">
</p>

<h1 align="center">TrafficFlow</h1>

<p align="center">
  Live traffic and seven-day forecasts for 40 of Ahmedabad's busiest junctions,<br>
  so you know when to leave.
</p>

<p align="center">
  <a href="https://traffic-flow-drab.vercel.app"><b>Open the website: traffic-flow-drab.vercel.app</b></a><br>
  <sub>After a quiet half hour the server is asleep, so the first numbers can take some seconds to appear.</sub>
</p>

<p align="center">
  <a href="https://github.com/narayann08/TrafficFlow/actions/workflows/ci.yml"><img src="https://github.com/narayann08/TrafficFlow/actions/workflows/ci.yml/badge.svg?branch=main" alt="Status of the tests"></a>
  <a href="https://github.com/narayann08/TrafficFlow/actions/workflows/collect.yml"><img src="https://github.com/narayann08/TrafficFlow/actions/workflows/collect.yml/badge.svg?branch=main" alt="Status of the traffic collector"></a>
  <a href="https://github.com/narayann08/TrafficFlow/actions/workflows/train.yml"><img src="https://github.com/narayann08/TrafficFlow/actions/workflows/train.yml/badge.svg?branch=main" alt="Status of the model training"></a>
</p>

<p align="center">
  <a href="#a-look-around">A look around</a> &nbsp;·&nbsp;
  <a href="#how-it-works">How it works</a> &nbsp;·&nbsp;
  <a href="#how-good-are-the-forecasts">Accuracy</a> &nbsp;·&nbsp;
  <a href="#run-it-yourself">Run it yourself</a> &nbsp;·&nbsp;
  <a href="DEPLOYMENT.md">Deployment</a>
</p>

A navigation app shows the jam you are already in. TrafficFlow keeps its own record of the city instead. Every 30 minutes it measures how fast the roads around each junction are moving. From that record it can tell you whether today is unusual for a Thursday, what the next seven days look like, and which half hour is best for your trip. Every night it checks its own forecasts against what really happened and shows the score on the website, good or bad.

Every figure comes from a real reading or is labelled as a forecast. Nothing is simulated.

## A look around

### The city right now

The live map, the junctions with the slowest first, and today's traffic against the same weekday before. You can search in English or Gujarati and star the junctions you use. Stars are saved on your device, so there is no account.

<img src=".github/images/live-map.webp" width="100%" alt="The live map of Ahmedabad with a coloured dot at each of the 40 junctions, the list of junctions with the slowest first, and a line chart of today against last Thursday">

### One junction, or a whole trip

Every junction has its own page: how it is moving against its usual, and a map of the 250 m around it that a reading covers. The planner takes up to three junctions in the order you pass them, a day and a time window. It answers with the half hour to leave, the half hour to avoid, and how long the trip takes at both. Each junction is counted at the time you would reach it, and every plan has a link you can share.

<p align="center">
  <img src=".github/images/junction.webp" width="49%" alt="The page of Paldi Cross Roads: its name in English and Gujarati on a road sign, 75% of empty-road speed against a usual 77%, and a map with the measured circle">
  <img src=".github/images/plan.webp" width="49%" alt="The planner with three junctions chosen for Monday evening. The answer on a road sign: leave at 4 pm, about 17 minutes, and avoid 7:30 pm, about 25 minutes">
</p>

### The next seven days

The forecast is the dashed line. What was really measured is drawn over it through the day, so you can see for yourself how well it is doing. When a junction is slow at the same hours again and again, the page says so.

<img src=".github/images/forecast.webp" width="100%" alt="Today's forecast for Shivranjani Cross Roads as a dashed line with the measured readings drawn over it until 11 am. The busiest time, 6:30 to 8:30 pm, is shaded">

### A typical week

When each junction is usually slow, hour by hour. Striped squares rest on fewer than three readings, so they are less certain.

<img src=".github/images/typical-week.webp" width="100%" alt="A grid of seven days by 24 hours for Shivranjani Cross Roads: free flow at night, moderate from 10 am, and slow between 6 and 9 pm on every day but Sunday">

### On a phone

<img src=".github/images/phones.webp" width="100%" alt="Three phone screens: the home page, the page of Paldi Cross Roads, and a planned trip that says to leave at 4 pm">

<sub>These pictures show the website on 24 December 2026 at about 11:20 am, with the real readings of that moment. Traffic data © TomTom. Map © OpenStreetMap contributors. Weather data by Open-Meteo.com.</sub>

## How it works

```mermaid
flowchart LR
    TT["TomTom<br/>traffic map tiles"]
    OM["Open-Meteo<br/>weather"]

    subgraph GA["GitHub Actions"]
        C["Collect<br/>every 30 minutes"]
        S["Score the forecasts<br/>every night"]
        T["Train and compare models<br/>about once a week"]
    end

    DB[("MongoDB Atlas<br/>readings, models, scores")]
    API["FastAPI<br/>REST API and forecasts"]
    WEB["Next.js website"]

    TT --> C
    OM --> C
    C --> DB
    S <--> DB
    T <--> DB
    DB --> API
    OM --> API
    API --> WEB
```

**A reading** compares two times: how long the main roads within 250 m of a junction take to drive when they are empty, and how long they take now. 100% is free-flowing traffic, and 50% means the same drive takes twice as long. Only the scheduled collector asks TomTom for readings. The website shows what is stored, however many people visit.

<img src=".github/images/levels.webp" width="100%" alt="The four levels: Jammed under 40%, Slow 40 to 60%, Moderate 60 to 80%, and Free flow 80 to 100%, each with a strip of road showing how close the traffic is and a dot for every junction at that level">

**A forecast** has to earn its place. Four models compete: the plain average of past weeks (the baseline), KNN, Random Forest and Gradient Boosting. Each is tested only on days it has never seen. A machine learning model is used only if its error is at least 5% lower than the baseline's **and** it wins more than half of the test windows. Until one does, the forecast is that average, worked out again every day from the last four weeks.

**A trip time** is the road distance between the junctions, from OpenStreetMap, at Ahmedabad's empty-road speed of 30.6 km/h (worked out from TomTom's Traffic Index for 2025), slowed by the forecast at the time you pass each one. It is an estimate by car, from the first junction to the last.

[backend/README.md](backend/README.md) goes further: the idea in five steps, and the ten files to read first.

### Built with

| Part | Tools |
|---|---|
| Website | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Leaflet, Recharts, SWR |
| API | Python 3.12, FastAPI |
| Forecasts | scikit-learn, pandas |
| Database | MongoDB Atlas |
| Automation | GitHub Actions |
| Tests | pytest, Node's test runner, Playwright in a real Chrome |

## How good are the forecasts?

The first comparison was on 23 December 2026, with 9 full days of readings from 40 junctions: 17,680 half hours. Each model was tested on the newest 5 days, one day at a time, having learned only from the days before.

| Model | Average error | Level right | Error against the baseline | Days it beat the baseline |
|---|---:|---:|---:|---:|
| **Baseline (average of past weeks), in use** | **4.7 points** | **83%** | | |
| Gradient Boosting | 4.6 points | 82% | 2% lower | 3 of 5 |
| Random Forest | 5.5 points | 79% | 17% higher | 0 of 5 |
| KNN | 6.9 points | 77% | 47% higher | 0 of 5 |

- **No machine learning model is in use yet.** Gradient Boosting was 2% better than the average, short of the 5% the rule asks for. The models are compared again about once a week, with more days to learn from.
- **The 83% is flattered by empty nights.** In the rush hours (8 to 11 am and 5 to 9 pm), the forecasts of 20 to 23 December had the right level 76% of the time.
- **Bad traffic is the weak spot.** In that comparison, Free flow was predicted right 90% of the time, Moderate 73%, Slow 44%, and Jammed never (0 of 51 half hours). Nine days hold too few jams to learn from.

The website's "How it works" page always has the current figures.

## Run it yourself

You need Python **3.12**, Node.js **22** or newer, a MongoDB database (a free Atlas cluster is enough) and a free [TomTom key](https://developer.tomtom.com). The commands are for PowerShell. On macOS and Linux, use `python3.12 -m venv .venv`, `source .venv/bin/activate` and `cp`.

**1. The backend**, at `http://localhost:8000`

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# fill in MONGODB_URI, TOMTOM_API_KEY and a long random ADMIN_TOKEN in backend/.env
uvicorn app.main:app --reload --port 8000
```

`http://localhost:8000/api/health` should say `"db":"connected"`; if not, check `MONGODB_URI`. Every endpoint is listed at `http://localhost:8000/docs`.

**2. The first readings**, from `backend/` in a second terminal with the same environment active

```powershell
python -m scripts.collect_once
```

A new database is empty, so the website says "No readings yet" until you do this. Run it again whenever you want new ones. Forecasts begin after 3 days of readings.

**3. The website**, at `http://localhost:3000`

```powershell
cd frontend
npm ci
Copy-Item .env.local.example .env.local
npm run dev
```

It finds the backend on port 8000 by itself.

<details>
<summary><b>Checks and tests</b></summary>
<br>

None of these needs a database or a key.

```powershell
cd backend
ruff check .
pytest --cov
```

```powershell
cd frontend
npm run lint
npx tsc --noEmit
npm test
npm run test:pages   # builds the site, then tests it in your installed Chrome with made-up data
```

</details>

<details>
<summary><b>Commands for the data and the models</b></summary>
<br>

Run these from `backend/`.

| Task | Command |
|---|---|
| Check TomTom, Open-Meteo and the holidays | `python -m scripts.check_apis` |
| Collect one half hour | `python -m scripts.collect_once` |
| Report how complete and how fresh the data is | `python -m scripts.data_report --days 7` |
| Compare all four models and save nothing (`--force`: also with under 14 days) | `python -m scripts.train_models --dry-run --force` |
| Train, and save the winner if a week has passed | `python -m scripts.train_models --weekly` |
| Save today's forecasts and score yesterday's | `python -m scripts.daily_forecasts` |
| Measure the road distances again, after changing the junctions | `python -m scripts.road_distances --write` |
| Back up the whole database to a private folder | `python -m scripts.backup` |
| List the saved models, or go back to one | `python -m scripts.set_champion --list` |

Commands that change data stop when `MONGODB_DB` is the live database (`trafficflow`). Add `--production` if you mean it.

</details>

<details>
<summary><b>What is where</b></summary>
<br>

```text
TrafficFlow/
├── backend/
│   ├── app/
│   │   ├── routers/        # the API's addresses: health, hotspots, traffic, forecast, model, admin
│   │   ├── services/       # the logic: collecting, forecasting, trips, scoring
│   │   ├── ml/             # inputs, the four models, testing, choosing the winner
│   │   └── levels.py       # what Free flow, Moderate, Slow and Jammed mean
│   ├── data/               # the 40 junctions, the road distances, festivals and events
│   ├── scripts/            # the commands above
│   ├── tests/              # pytest, with a made-up database and no calls to other sites
│   ├── Procfile            # start command on Heroku
│   └── README.md           # how the backend works, and which files to read first
├── frontend/
│   ├── app/                # the pages: /, /hotspots/[id], /plan, /model
│   ├── components/         # home, map, charts, forecast, plan, model and shared parts
│   ├── hooks/              # loading data, the clock in Ahmedabad, what is saved on the device
│   ├── lib/                # the API client, levels, times, search
│   └── tests/              # unit tests, and page tests in Chrome
├── .github/workflows/      # tests, collecting, training
├── DEPLOYMENT.md           # putting it online
└── render.yaml             # the fallback host for the backend
```

</details>

To put it online, follow [DEPLOYMENT.md](DEPLOYMENT.md).

## Good to know

- **Forecasts are estimates.** They know the usual pattern and the holidays, but nobody can predict an accident or sudden road work. **Do not use this app while driving.**
- **Traffic data © [TomTom](https://www.tomtom.com).** The raw readings stay in a private database, for non-commercial use, and are not published here. Before running this in public or commercially, get TomTom's written permission, or change the provider in `backend/app/services/tomtom.py` and `flow_tiles.py`.
- **Weather data by [Open-Meteo.com](https://open-meteo.com)**, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Map and road distances © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**, under the ODbL. The distances were measured with [OSRM](https://project-osrm.org).

## License

The source code is under the [MIT License](LICENSE). That does not cover other people's data: `backend/data/road_distances.json` is under the ODbL.
