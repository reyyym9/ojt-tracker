// HISTORY (history.html): every logged day, as a list or as a month calendar.
import { $, esc, fmt, parseKey, monthShort, weekday, longDate, shortDate, keyOf, todayKey, mondayOf, addDays } from '../util.js';
import { getSettings, allDays } from '../store.js';
import { dayMin, lateMin, overtimeMin, dayStatus, isLogged, ojtStartKey, weekNumber } from '../calc.js';
import { deleteDay } from '../store.js';

const settings = getSettings(), days = allDays();
const startKey = ojtStartKey(settings, days);                   // OJT start date, or first logged day when not set
const entries = Object.entries(days).filter(([, day]) => isLogged(day)).sort((a, b) => b[0].localeCompare(a[0])); // newest first

// ================= MULTI-SELECT STATE =================
let selectMode = false;
const selectedKeys = new Set();

// ================= LIST VIEW =================
const row = ([key, day]) => {
  const late = lateMin(day, settings) > 0, overtime = overtimeMin(day, settings) > 0, status = dayStatus(day);
  const photos = day.images.length;
  const tags = [
    late ? '<span class="tag tag-late">Late</span>' : '',
    overtime ? '<span class="tag tag-over">Overtime</span>' : '',
    status === 'open' ? '<span class="tag">In progress</span>' : '',
    status === 'needs-notes' ? '<span class="tag tag-over">Needs notes</span>' : '',
    photos ? `<span class="tag">${photos} photo${photos > 1 ? 's' : ''}</span>` : '',
  ].join('');
  const checked = selectedKeys.has(key) ? 'checked' : '';
  return `
    <a class="day-item day-item-${status} ${selectMode ? 'select-mode' : ''}" href="edit-day.html?date=${key}" data-key="${key}">
      <label class="day-checkbox" style="${selectMode ? '' : 'display:none;'}">
        <input type="checkbox" ${checked} data-key="${key}">
      </label>
      <div class="day-date"><span class="day-number">${parseKey(key).getDate()}</span><span class="day-month">${monthShort(key)}</span></div>
      <div class="day-info">
        <p class="day-weekday">${weekday(key)}</p>
        <div class="day-tags">${tags}</div>
        <p class="day-note">${esc(day.tasks) || 'No notes yet'}</p>
      </div>
      <p class="day-hours">${status === 'open' ? 'Open' : fmt(dayMin(day))}</p>
    </a>`;
};

// Three small totals at the top
const workedDays = entries.filter(([, day]) => dayMin(day) > 0);
const totalMin = workedDays.reduce((sum, [, day]) => sum + dayMin(day), 0);
const summary = `
  <div class="summary-strip">
    <div class="summary-item"><p class="summary-value">${fmt(totalMin)}</p><p class="summary-label">Total worked</p></div>
    <div class="summary-item"><p class="summary-value">${workedDays.length}</p><p class="summary-label">Days logged</p></div>
    <div class="summary-item"><p class="summary-value">${workedDays.length ? fmt(totalMin / workedDays.length) : '0h 00m'}</p><p class="summary-label">Average a day</p></div>
  </div>`;

// Days grouped by OJT week, newest week first
const weeks = new Map();
for (const entry of entries) {
  const monday = mondayOf(entry[0]);
  if (!weeks.has(monday)) weeks.set(monday, []);
  weeks.get(monday).push(entry);
}
const group = ([monday, list]) => {
  const n = startKey ? weekNumber(monday, startKey) : 0;
  const minutes = list.reduce((sum, [, day]) => sum + dayMin(day), 0);
  return `
    <section class="week-group">
      <header class="week-group-header">
        <h2 class="week-group-title">${n >= 1 ? `Week ${n}` : 'Before Week 1'}<span class="week-group-range">${shortDate(monday)} - ${shortDate(addDays(monday, 6))}</span></h2>
        <p class="week-group-total">${fmt(minutes)}</p>
      </header>
      ${list.map(row).join('')}
    </section>`;
};

function renderList() {
  const container = $('[data-bind="list"]');
  container.innerHTML = entries.length
    ? summary + [...weeks].map(group).join('')
    : `<div class="empty-state">
         <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
         <p class="empty-title">No entries yet</p>
         <p class="empty-text">Tap "+ Log today" on the Home page to add your first day.</p>
       </div>`;

  // Show/hide select toggle
  $('#select-toggle').style.display = entries.length ? 'block' : 'none';
  updateSelectUI();
}

function updateSelectUI() {
  // Update checkboxes
  document.querySelectorAll('.day-item').forEach(item => {
    const key = item.dataset.key;
    const checkbox = item.querySelector('input[type="checkbox"]');
    const isSelected = selectedKeys.has(key);
    if (checkbox) checkbox.checked = isSelected;
    item.classList.toggle('select-mode', selectMode);
    item.classList.toggle('selected', isSelected);
    checkbox.style.display = selectMode ? '' : 'none';
  });

  // Update delete bar
  const count = selectedKeys.size;
  const bar = $('#delete-bar');
  if (count > 0) {
    bar.hidden = false;
    $('#delete-bar-count').textContent = `${count} selected`;
  } else {
    bar.hidden = true;
  }

  // Update select toggle icon
  const toggle = $('#select-toggle');
  toggle.innerHTML = selectMode
    ? '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 7l-9 9-4-4M21 7l-9 9-4-4"/></svg>'
    : '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15h18M3 9h18M3 3h18"/></svg>';
  toggle.setAttribute('aria-label', selectMode ? 'Exit select mode' : 'Select entries');
}

function toggleSelectMode() {
  selectMode = !selectMode;
  if (!selectMode) selectedKeys.clear(); // clear selection on exit
  renderList();
}

function toggleSelection(key) {
  if (selectedKeys.has(key)) selectedKeys.delete(key);
  else selectedKeys.add(key);
  updateSelectUI();
}

async function deleteSelected() {
  const count = selectedKeys.size;
  if (count === 0) return;

  const confirmed = confirm(`Delete ${count} logged day${count > 1 ? 's' : ''}? This cannot be undone.`);
  if (!confirmed) return;

  for (const key of selectedKeys) {
    deleteDay(key);
  }
  selectedKeys.clear();
  selectMode = false;
  location.reload(); // refresh to show updated list
}

// ================= CALENDAR VIEW =================
const STATUS_LABEL = { complete: 'Complete', open: 'In progress', 'needs-notes': 'Needs notes', 'needs-photo': 'Needs photo' };
const month = new Date(); month.setDate(1); // the month being shown (always the 1st)

function renderCalendar() {
  const year = month.getFullYear(), m = month.getMonth();
  const first = keyOf(new Date(year, m, 1)), last = keyOf(new Date(year, m + 1, 0));
  const title = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  let cells = '<span class="calendar-weekday">Wk</span>' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span class="calendar-weekday">${d}</span>`).join('');
  for (let monday = mondayOf(first); monday <= last; monday = addDays(monday, 7)) { // one row per week
    const n = startKey ? weekNumber(monday, startKey) : 0;
    cells += `<span class="calendar-week">${n >= 1 ? n : ''}</span>`;
    for (let i = 0; i < 7; i++) {
      const key = addDays(monday, i);
      if (key < first || key > last) { cells += '<span class="calendar-cell"></span>'; continue; } // day of another month
      const day = days[key], number = parseKey(key).getDate(), today = key === todayKey() ? ' calendar-today' : '';
      if (day && isLogged(day)) { // logged: a link to edit it
        const status = dayStatus(day) === 'empty' ? 'open' : dayStatus(day);
        cells += `<a class="calendar-cell calendar-day calendar-day-${status}${today}" href="edit-day.html?date=${key}" aria-label="${longDate(key)}, ${STATUS_LABEL[status]}">${number}</a>`;
      } else if (key <= todayKey()) { // not logged, today or earlier: tappable, opens a blank log form for that date
        cells += `<a class="calendar-cell calendar-day calendar-day-empty${today}" href="edit-day.html?date=${key}" aria-label="${longDate(key)}, not logged yet, tap to log">${number}</a>`;
      } else {      // future: plain text, nothing happens when tapped
        cells += `<span class="calendar-cell calendar-day${today}">${number}</span>`;
      }
    }
  }
  $('[data-bind="calendar"]').innerHTML = `
    <div class="calendar-header">
      <button class="btn-icon" type="button" data-month="-1" aria-label="Previous month">&lsaquo;</button>
      <h2 class="calendar-title">${title}</h2>
      <button class="btn-icon" type="button" data-month="1" aria-label="Next month">&rsaquo;</button>
    </div>
    <div class="calendar-grid">${cells}</div>
    <div class="calendar-legend">
      <span><span class="legend-dot calendar-day-complete"></span>Complete</span>
      <span><span class="legend-dot calendar-day-open"></span>In progress</span>
      <span><span class="legend-dot calendar-day-needs-notes"></span>Needs notes</span>
    </div>
    <p class="card-note">Tap a colored date to edit it, or a dashed one to log a day you missed. "Wk" is your OJT week number.</p>`;
}

// ================= SWITCHING BETWEEN THE TWO =================
const ICONS = {
  calendar: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  list: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
};
const VIEW_KEY = 'ojt-diy-history-view'; // remembers the last view you used
let view = 'list';
try { if (localStorage.getItem(VIEW_KEY) === 'calendar') view = 'calendar'; } catch (e) {}

function showView() {
  const calendar = view === 'calendar';
  $('[data-bind="list"]').hidden = calendar;
  $('[data-bind="calendar"]').hidden = !calendar;
  $('#view-toggle').innerHTML = calendar ? ICONS.list : ICONS.calendar; // the icon shows what you will switch TO
  $('#view-toggle').setAttribute('aria-label', calendar ? 'Show list' : 'Show calendar');
  if (calendar) renderCalendar();

  // Hide select mode when switching to calendar
  if (calendar && selectMode) {
    selectMode = false;
    selectedKeys.clear();
    updateSelectUI();
  }
}

document.addEventListener('click', e => {
  if (e.target.closest('#view-toggle')) {
    view = view === 'list' ? 'calendar' : 'list';
    try { localStorage.setItem(VIEW_KEY, view); } catch (err) {}
    showView();
  }
  if (e.target.closest('#select-toggle')) {
    toggleSelectMode();
  }
  if (e.target.closest('#delete-selected')) {
    deleteSelected();
  }
  // Checkbox clicks (let native behavior update visuals, then sync selection)
  const checkbox = e.target.closest('.day-checkbox input[type="checkbox"]');
  if (checkbox) {
    e.stopPropagation();  // prevent navigation to edit-day
    // Don't preventDefault - let browser toggle the checkbox visually
    // Then sync our selection set to match
    setTimeout(() => toggleSelection(checkbox.dataset.key), 0);
  }
  // Day-item clicks in select mode: prevent navigation, toggle checkbox instead
  const dayItem = e.target.closest('.day-item[data-key]');
  if (dayItem && selectMode && !e.target.closest('.day-checkbox')) {
    e.preventDefault();  // prevent navigation to edit-day
    const key = dayItem.dataset.key;
    // Toggle the checkbox visually
    const cb = dayItem.querySelector('input[type="checkbox"]');
    if (cb) {
      cb.checked = !cb.checked;
      setTimeout(() => toggleSelection(key), 0);
    }
  }
  const step = e.target.closest('[data-month]');
  if (step) { month.setMonth(month.getMonth() + Number(step.dataset.month)); renderCalendar(); }
});

renderList();
showView();
