// Factbase maintains the only public machine-readable feed of the president's
// calendar, including pool reports. The White House itself publishes no forward
// schedule. The full feed reaches back to inauguration (~5k events, ~2MB of
// JSON), so consumers almost always want it trimmed to a recent window.
const FACTBASE_URL = 'https://media-cdn.factba.se/rss/json/trump/calendar-full.json';

// Press briefings only happen every week or two, so they get a much longer
// default window than regular schedule events. A 14 day window would usually
// contain zero briefings, and there are so few of them the payload cost is nil.
export const DEFAULTS = {
  lookbackDays: 14,
  briefingLookbackDays: 90,
};

// Factbase types briefings inconsistently: "Briefing Schedule", "Briefing
// Schedule:" (trailing colon), and occasionally a briefing filed under
// "President Schedule" or "Pool Report Schedule" where the briefing is only
// visible in the details text.
function isBriefingEvent(e) {
  if ((e.type || '').replace(/:$/, '').trim() === 'Briefing Schedule') return true;
  return /\bpress briefing\b/i.test(e.details || '');
}

function normalize(e) {
  const id = `${e.date}-${(e.time || '00:00:00').slice(0, 5)}-${e.details.slice(0, 30)}`
    .replace(/[^a-z0-9-]/gi, '-');
  return {
    id,
    date: e.date,
    time: e.time ? e.time.slice(0, 5) : null,
    time_formatted: e.time_formatted || null,
    type: (e.type || 'President Schedule').replace(/:$/, '').trim(),
    category: isBriefingEvent(e) ? 'briefing' : 'presidential',
    details: e.details.trim(),
    location: e.location && e.location.trim() ? e.location.trim() : null,
    coverage: e.coverage && e.coverage.trim() ? e.coverage.trim() : null,
    url: e.url || null,
    video_url: e.video_url || null,
    tags: {
      golf: !!e.day_summary?.golf,
      rally: !!e.day_summary?.political_rally,
      fundraiser: !!e.day_summary?.fundraiser,
      international: !!e.day_summary?.international,
      trump_property: !!e.day_summary?.trump_property,
    },
  };
}

/**
 * Fetch the presidential schedule, trimmed and normalized.
 *
 * @param {object}  [options]
 * @param {number}  [options.lookbackDays]         days of past events to keep
 * @param {number}  [options.briefingLookbackDays] separate window for briefings
 * @param {AbortSignal} [options.signal]
 * @returns {Promise<Array>} events sorted chronologically (past to future)
 */
export async function fetchSchedule({
  lookbackDays = DEFAULTS.lookbackDays,
  briefingLookbackDays = DEFAULTS.briefingLookbackDays,
  signal,
} = {}) {
  const res = await fetch(FACTBASE_URL, {
    headers: { 'User-Agent': 'presidential-schedule-api/1.0' },
    signal,
  });
  if (!res.ok) throw new Error(`Factbase returned ${res.status}`);

  const raw = await res.json();
  const arr = Array.isArray(raw) ? raw : [];
  if (arr.length === 0) throw new Error('Factbase returned an empty calendar');

  const cutoff = new Date(Date.now() - lookbackDays * 86400_000).toISOString().slice(0, 10);
  const briefingCutoff = new Date(Date.now() - briefingLookbackDays * 86400_000).toISOString().slice(0, 10);

  const seen = new Set();
  return arr
    .filter(e => e.date && e.details && e.details.trim().length > 3)
    .filter(e => e.date >= (isBriefingEvent(e) ? briefingCutoff : cutoff))
    .map(normalize)
    // The feed occasionally repeats an event (e.g. a pool report re-filed with
    // an updated timestamp); the composite id catches those.
    .filter(e => { if (seen.has(e.id)) return false; seen.add(e.id); return true; })
    .sort((a, b) => {
      const da = a.date + (a.time || '00:00');
      const db = b.date + (b.time || '00:00');
      return da < db ? -1 : da > db ? 1 : 0;
    });
}
