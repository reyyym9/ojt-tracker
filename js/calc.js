// CALC: all the math (hours, late, overtime, progress). No page code in here.
import { toMin, keyOf, parseKey, mondayOf, todayKey } from './util.js';

export const GRACE_MINUTES = 0; // minutes after the official time in that still count as on time
const sum = list => list.reduce((a, b) => a + b, 0);
const slotMin = slot => (slot && slot.in && slot.out && toMin(slot.out) > toMin(slot.in)) ? toMin(slot.out) - toMin(slot.in) : 0;

// Minutes worked in a day
export const dayMin = day => slotMin(day.am) + (day.mode === 'whole' ? 0 : slotMin(day.pm));

// Minutes late: first time in compared with the official time in
export function lateMin(day, settings) {
  if (!day.am.in) return 0;
  const diff = toMin(day.am.in) - toMin(settings.officialIn);
  return diff > GRACE_MINUTES ? diff : 0;
}
// Minutes worked beyond the hours-per-day target
export const overtimeMin = (day, settings) => Math.max(0, dayMin(day) - settings.hoursPerDay * 60);

// Progress toward the required OJT hours
export function overall(days, settings) {
  const worked = Object.values(days).map(dayMin).filter(m => m > 0);
  const done = sum(worked), required = settings.required * 60, left = Math.max(0, required - done);
  return {
    done, left,
    pct: required ? Math.min(100, done / required * 100) : 0,
    daysLogged: worked.length,
    daysLeft: Math.ceil(left / (settings.hoursPerDay * 60)),
  };
}

// Which weekdays are work days? array of Mon=0..Sun=6 (e.g. [0,1,2,3] = Mon-Thu)
const isWorkDay = (dow, workDays) => Array.isArray(workDays) && workDays.includes(dow);

// The day OJT started: the date set in Settings, or the first logged day when it is not set.
export function ojtStartKey(settings, days = {}) {
  const set = settings.startDate;
  if (set && /^\d{4}-\d{2}-\d{2}$/.test(set)) return set;
  return firstLoggedKey(days);
}

// Estimated last day: count working days forward from tomorrow, skipping holidays.
// Hours already logged are subtracted by the caller (leftMin), so days already worked
// are accounted for. If an OJT start date is set and it is still in the future,
// counting begins on that date instead of tomorrow.
export function finishDate(leftMin, settings) {
  if (leftMin <= 0) return null;
  const workDays = settings.workDays || [0, 1, 2, 3, 4]; // default Mon-Fri
  const holidays = new Set((settings.holidays || []).map(h => (h.date || h).split('T')[0])); // normalize to YYYY-MM-DD
  let daysToGo = Math.ceil(leftMin / (settings.hoursPerDay * 60));
  const start = settings.startDate && /^\d{4}-\d{2}-\d{2}$/.test(settings.startDate) ? settings.startDate : null;
  const d = start && start > todayKey() ? parseKey(start) : new Date();
  while (daysToGo > 0) {
    d.setDate(d.getDate() + 1);
    const dow = (d.getDay() + 6) % 7; // Mon=0..Sun=6
    const key = keyOf(d);
    if (isWorkDay(dow, workDays) && !holidays.has(key)) daysToGo--;
  }
  return keyOf(d);
}

// The daily notes used for the weekly narrative report: [field name, label]
export const NOTES = [
  ['tasks', 'Tasks done'],
  ['challenges', 'Challenges encountered'],
  ['solutions', 'How I overcame these challenges'],
];
export const REQUIRE_PHOTO = false; // set to true to also ask for at least one photo before a day counts as finished

// Returns an error message, or '' when the times can be saved.
// A day may be saved with only a time in; the notes are checked separately by dayStatus().
export function validate(day) {
  const slots = day.mode === 'whole' ? [['Whole day', day.am]] : [['Morning', day.am], ['Afternoon', day.pm]];
  let hasTimeIn = false;
  for (const [name, slot] of slots) {
    if (!slot.in && !slot.out) continue;
    if (!slot.in) return `${name}: add a time in.`;
    hasTimeIn = true;
    if (slot.out && toMin(slot.out) <= toMin(slot.in)) return `${name}: time out must be after time in.`;
  }
  return hasTimeIn ? '' : 'Enter a time in to save.';
}

// Where is this day in its life?
//   "empty"       no time in yet
//   "open"        timed in, but no time out yet (still working)
//   "needs-notes" has a time out, but "Tasks done" is empty
//   "needs-photo" only when REQUIRE_PHOTO is on and there are no photos
//   "complete"    has a time out and Tasks done: the total hours can be shown
export function dayStatus(day) {
  const slots = day.mode === 'whole' ? [day.am] : [day.am, day.pm];
  if (!slots.some(slot => slot.in)) return 'empty';
  if (!slots.some(slot => slot.in && slot.out)) return 'open';
  if (!String(day.tasks || '').trim()) return 'needs-notes';   // spaces only does not count
  if (REQUIRE_PHOTO && !(day.images || []).length) return 'needs-photo';
  return 'complete';
}

// The reminder shown after saving, or '' when nothing is missing
export const statusMessage = status => ({
  'needs-notes': "You've timed out. Add what you did today under Tasks done to finish this entry.",
  'needs-photo': 'Add at least one photo to finish this entry.',
}[status] || '');

// ---- logged days and OJT week numbers ----
// A day counts as "logged" once it has a time in (or notes)
export const isLogged = day => dayStatus(day) !== 'empty' || String(day.tasks || '').trim() !== '';

// The first day the user logged = the start of Week 1 (or null before any log)
export function firstLoggedKey(days) {
  const keys = Object.keys(days).filter(key => isLogged(days[key])).sort();
  return keys[0] || null;
}

// Weeks run Monday to Sunday. Week 1 is the week that contains the start day.
// Returns 1, 2, 3...  (0 or less means the date is before the OJT started)
export function weekNumber(key, startKey) {
  const weeks = (parseKey(mondayOf(key)) - parseKey(mondayOf(startKey))) / (7 * 24 * 60 * 60 * 1000);
  return Math.round(weeks) + 1; // round() absorbs daylight-saving hour changes
}
