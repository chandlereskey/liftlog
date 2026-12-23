# LiftLog

A local training journal for timed circuits, lifting intervals and strength sessions. The dashboard summarizes training minutes, sessions, circuit rounds and consecutive training days. Training minutes are a volume proxy for work capacity and do not measure fitness directly.

## Run the website

```sh
npm install
npm run dev
```

Open http://localhost:3000. The first visit includes clearly marked sample workouts. Use **Clear samples** to remove them. Workouts are stored in the browser on that device. Download a JSON backup from **Data & sync** and import it to restore or transfer workouts. Existing LiftLog v2 sets are migrated with duration left at zero until you edit it.

## Log a session

Choose **Log workout** and enter the total duration, rounds and exercise blocks. For a five-minute circuit repeated seven times, enter 35 minutes and 7 rounds. For four five-minute lifting intervals, enter 20 minutes and four blocks of 5 minutes each. Add sets, reps and pounds where applicable.

The description field supports browser dictation when the browser provides Speech Recognition. Type or dictate a description, select **Convert to fields**, then review the result before saving. The built-in parser recognizes common exercise names and simple durations and rounds. It can miss details, so check the fields. Browser speech recognition may use the browser vendor's online service.

## Zepp imports

Use **Data & sync → Choose file** to import CSV, JSON or an unencrypted ZIP containing those files. Import runs in the browser. Supported records contain a date or start time and a duration in minutes or seconds, such as

```csv
date,title,duration_minutes
2026-01-12,Training circuit,35
```

The importer also recognizes the supplied Zepp SPORT format, including `startTime` and `sportTime(s)`. Numeric sport types are shown as codes for review. Other sample exports are documented in [reference/README.md](reference/README.md). For password-protected downloads, use the password supplied by Zepp to extract the files first. The importer does not unlock encrypted archives or request exports from the mobile app.

## Optional local Python service

The service provides the Pydantic workout schema and description parser, plus a file inbox. It scans the inbox at startup and every 24 hours while running. **Check inbox** scans on demand. Place supported CSV, JSON or ZIP exports in `zepp-inbox/` in the project root. Imported items are reviewed in the website before acknowledgement.

With Python 3.10 or newer installed, run in a separate terminal from the project root

```sh
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
python -m pip install -r service/requirements.txt
python -m uvicorn service.app:app --host 127.0.0.1 --port 8000
```

The Vite development server forwards `/api` to the local service. Configure `LIFTLOG_INBOX` and `LIFTLOG_STATE` to change the inbox and acknowledgement-state paths. The service and browser store data separately. The static production build does not run the Python service automatically.

Direct Zepp cloud synchronization is not connected. Zepp's official platform requires enterprise verification, approved data permissions, an application and HTTPS callbacks. Activity delivery uses asynchronous FIT notifications. See [Zepp partner onboarding](https://devopen.zepp.com/docs/getting-started/partner-onboarding) and [the platform introduction](https://devopen.zepp.com/docs/getting-started/introduction). The local inbox automates processing of files already placed in it. It does not automate email delivery or the Zepp app.

## Build

```sh
npm run build
```

The static output is in `dist/`. The existing Railway configuration serves the frontend. Browser storage is device-specific, so keep a backup before clearing browser data.
