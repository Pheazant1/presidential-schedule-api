#!/usr/bin/env node
import { fetchSchedule } from './schedule.js';

const args = process.argv.slice(2);
const wantJson = args.includes('--json');
const briefingsOnly = args.includes('--briefings');
const includePast = args.includes('--past');

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: node src/cli.js [options]

Options:
  --briefings   only press briefings
  --past        include past events (default: today and later)
  --json        raw JSON output
  -h, --help    this text`);
  process.exit(0);
}

const events = await fetchSchedule({ signal: AbortSignal.timeout(15_000) });
const today = new Date().toISOString().slice(0, 10);

let out = events;
if (briefingsOnly) out = out.filter(e => e.category === 'briefing');
if (!includePast) out = out.filter(e => e.date >= today);

if (wantJson) {
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

if (out.length === 0) {
  console.log('No events found.');
  process.exit(0);
}

let currentDate = null;
for (const e of out) {
  if (e.date !== currentDate) {
    currentDate = e.date;
    const label = e.date === today ? `${e.date} (today)` : e.date;
    console.log(`\n${label}`);
    console.log('-'.repeat(label.length));
  }
  const time = e.time_formatted || e.time || 'time TBD';
  const flags = Object.entries(e.tags).filter(([, v]) => v).map(([k]) => k);
  const suffix = [
    e.location ? `@ ${e.location}` : null,
    e.category === 'briefing' ? '[briefing]' : null,
    flags.length ? `[${flags.join(', ')}]` : null,
  ].filter(Boolean).join(' ');
  console.log(`  ${time.padEnd(10)} ${e.details}${suffix ? ' ' + suffix : ''}`);
}
console.log();
