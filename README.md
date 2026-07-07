# presidential-schedule-api

A zero-dependency JSON API and CLI for the US president's public schedule and press briefings.

The White House publishes no forward-looking machine-readable schedule. The only public source is [Roll Call Factbase](https://rollcall.com/factbase/), whose raw calendar feed reaches back to inauguration: roughly 5,000 events and ~2MB of JSON per request, with inconsistent event typing and occasional duplicates. This project turns that into a small, clean, cache-friendly API.

## What it does

- **Trims the feed to a useful window.** Regular events keep 14 days of history plus everything upcoming. Press briefings keep 90 days, because they only happen every week or two and a 14-day window would usually contain none.
- **Fixes miscategorized briefings.** Factbase types briefings inconsistently (`Briefing Schedule`, `Briefing Schedule:`, or filed under `President Schedule` with the briefing only mentioned in the details text). Every event is re-tagged with a reliable `category: 'briefing' | 'presidential'`.
- **Deduplicates re-filed events** using a composite id of date, time, and details.
- **Surfaces day-summary flags** as boolean tags per event: `golf`, `rally`, `fundraiser`, `international`, `trump_property`.
- **Degrades gracefully.** Responses are cached in memory for 15 minutes; if the upstream feed errors, the last good payload is served with `stale: true`. A slightly outdated schedule beats an empty one.

## API

```bash
npm start          # serves on http://localhost:3000 (PORT env to change)
```

| Endpoint | Description |
|---|---|
| `GET /schedule` | all events, chronological |
| `GET /schedule?category=briefing` | press briefings only |
| `GET /schedule?category=presidential` | presidential events only |
| `GET /schedule?from=today` | drop past events |

Response shape:

```json
{
  "count": 42,
  "stale": false,
  "fetched_at": "2026-07-06T12:00:00.000Z",
  "events": [
    {
      "id": "2026-07-08-10-00-President-Trump-departs-the-",
      "date": "2026-07-08",
      "time": "10:00",
      "time_formatted": "10:00 AM",
      "type": "President Schedule",
      "category": "presidential",
      "details": "President Trump departs the White House en route to ...",
      "location": "South Lawn",
      "coverage": "Open Press",
      "url": null,
      "video_url": null,
      "tags": { "golf": false, "rally": false, "fundraiser": false, "international": false, "trump_property": false }
    }
  ]
}
```

## CLI

```bash
node src/cli.js               # upcoming events, grouped by day
node src/cli.js --briefings   # press briefings only
node src/cli.js --past        # include the past window
node src/cli.js --json        # raw JSON
```

## As a module

```js
import { fetchSchedule } from './src/schedule.js';

const events = await fetchSchedule({ lookbackDays: 7 });
```

## Requirements

Node 18+ (uses the built-in `fetch`). No dependencies.

## Data source

Event data comes from the public Factbase calendar feed. This project is not affiliated with Roll Call or Factbase; be considerate with request volume (the built-in cache handles that for the server).
