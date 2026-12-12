// REPORTS (reports.html, the Report tab): one row per week that has logs, newest first.
// Tap a week: its saved report opens right away; if there is none yet, it asks first and generates it.
import { $, fmt, todayKey, mondayOf, addDays, shortDate } from '../util.js';
import { allDays, getReport, getSettings } from '../store.js';
import { dayMin, isLogged, ojtStartKey, weekNumber } from '../calc.js';
import { weekEntries, buildReport, generateReport, isOutdated, isBasicReport } from '../report-writer.js';

const days = allDays();
const startKey = ojtStartKey(getSettings(), days);
const sum = list => list.reduce((a, b) => a + b, 0);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Mondays of every week that has at least one logged day, newest first
const weeks = [...new Set(Object.keys(days).filter(key => isLogged(days[key])).map(mondayOf))].sort().reverse();

// Everything the row (and the tap) needs to know about one week
function info(weekStart) {
  const entries = weekEntries(weekStart, days), built = buildReport(weekStart, days), saved = getReport(weekStart);
  return {
    weekStart, saved,
    number: weekNumber(weekStart, startKey),
    range: `${shortDate(weekStart)} - ${shortDate(addDays(weekStart, 6))}`,
    minutes: sum(entries.map(e => dayMin(e.day))),
    daysLogged: entries.length,
    photos: sum(entries.map(e => e.day.images.length)),
    missing: built.missing.length,                       // days without Tasks done
    writable: built.paragraphs.length > 0,               // at least one day can be written
    outdated: !!saved && !isBasicReport(saved) && isOutdated(saved, weekStart, days), // logs changed after the academic version was saved
  };
}

const row = w => `
  <button class="card report-item" type="button" data-week="${w.weekStart}">
    <span class="report-item-badge"><small>Week</small><b>${w.number >= 1 ? w.number : '-'}</b></span>
    <div class="report-item-body">
      <div class="report-item-title">
        <span class="report-item-range">${w.range}</span>
        ${w.weekStart === mondayOf(todayKey()) ? '<span class="tag">This week</span>' : ''}
      </div>
      <p class="report-item-meta">${plural(w.daysLogged, 'day')} logged \u00b7 ${fmt(w.minutes)} \u00b7 ${plural(w.photos, 'photo')}</p>
      <div class="report-item-flags">
        ${w.saved ? `<span class="tag">${isBasicReport(w.saved) ? 'Draft' : 'Academic version'}</span>` : '<span class="tag">Not generated</span>'}
        ${w.outdated ? '<span class="tag tag-over">Logs changed since</span>' : ''}
        ${w.missing ? `<span class="tag tag-late">${plural(w.missing, 'day')} without Tasks done</span>` : ''}
      </div>
    </div>
    <svg class="icon report-item-go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
  </button>`;

$('[data-bind="list"]').innerHTML = weeks.length
  ? weeks.map(weekStart => row(info(weekStart))).join('')
  : `<div class="empty-state">
       <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>
       <p class="empty-title">No weeks yet</p>
       <p class="empty-text">Log your first day on the Home page and its week will appear here.</p>
     </div>`;

$('[data-bind="list"]').addEventListener('click', e => {
  const button = e.target.closest('[data-week]');
  if (!button) return;
  const w = info(button.dataset.week), url = `report.html?week=${w.weekStart}`;
  if (w.saved) { location.href = url; return; }                      // existing report: open it right away
  if (!w.writable) { alert(`Week ${w.number} has no Tasks done yet. Add Tasks done to at least one day first.`); return; }
  if (confirm(`Generate the weekly report for Week ${w.number} (${w.range})?`)) { generateReport(w.weekStart); location.href = url; }
});
