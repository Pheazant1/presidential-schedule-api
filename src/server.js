import http from 'node:http';
import { fetchSchedule, DEFAULTS } from './schedule.js';

const PORT = Number(process.env.PORT) || 3000;

// Factbase updates roughly daily, so 15 minutes is already generous. The cache
// also doubles as a stale fallback: if Factbase errors, the last good payload
// is served with `stale: true`. A slightly outdated schedule beats an empty one.
const TTL_MS = 15 * 60 * 1000;

let cache = null; // { events, fetchedAt }

async function getEvents() {
  if (cache && Date.now() - cache.fetchedAt < TTL_MS) {
    return { events: cache.events, stale: false, fetchedAt: cache.fetchedAt };
  }
  try {
    const events = await fetchSchedule({ signal: AbortSignal.timeout(15_000) });
    cache = { events, fetchedAt: Date.now() };
    return { events, stale: false, fetchedAt: cache.fetchedAt };
  } catch (err) {
    if (cache) return { events: cache.events, stale: true, fetchedAt: cache.fetchedAt };
    throw err;
  }
}

function send(res, status, body, cacheControl) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    ...(cacheControl ? { 'Cache-Control': cacheControl } : {}),
  });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname === '/') {
    return send(res, 200, {
      endpoints: {
        '/schedule': 'all events (past window + everything upcoming)',
        '/schedule?category=briefing': 'press briefings only',
        '/schedule?category=presidential': 'presidential events only',
        '/schedule?from=today': 'drop past events',
      },
      defaults: DEFAULTS,
    });
  }

  if (url.pathname !== '/schedule') {
    return send(res, 404, { error: 'Not found' });
  }

  const category = url.searchParams.get('category');
  if (category && !['briefing', 'presidential'].includes(category)) {
    return send(res, 400, { error: "category must be 'briefing' or 'presidential'" });
  }

  try {
    const { events, stale, fetchedAt } = await getEvents();

    let out = events;
    if (category) out = out.filter(e => e.category === category);
    if (url.searchParams.get('from') === 'today') {
      const today = new Date().toISOString().slice(0, 10);
      out = out.filter(e => e.date >= today);
    }

    return send(
      res,
      200,
      { count: out.length, stale, fetched_at: new Date(fetchedAt).toISOString(), events: out },
      stale ? 'public, s-maxage=120' : 'public, s-maxage=900, stale-while-revalidate=1800',
    );
  } catch (err) {
    return send(res, 502, { error: err.message, events: [] });
  }
});

server.listen(PORT, () => {
  console.log(`presidential-schedule-api listening on http://localhost:${PORT}`);
});
