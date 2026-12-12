// SETTINGS (settings.html): OJT details, work schedule, reminders, appearance, backup.
// Reminders ring as phone notifications in the Android app (see reminders.js).
import { $, todayKey } from '../util.js';
import { getSettings, saveSettings, exportJSON, importJSON, usedImageIds } from '../store.js';
import { exportImages, importImages, pruneImages } from '../images.js';
import { getChoice, setChoice, getColor, setColor } from '../theme.js';
import { signIn, signOut, connectDrive, finishDriveConnect, getUser, ensureDriveToken } from '../auth.js';
import { syncNow, getSyncStatus } from '../sync.js';
import { remindersSupported, applyReminders, workDaysText, exactAlarmsAllowed, openExactAlarmSetting } from '../reminders.js';

const settings = getSettings();
const field = id => $('#' + id);
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// ---- Philippine holidays (custom list) ----
const PH_HOLIDAYS = [
  { date: '2026-12-24', name: 'Christmas Eve' },
  { date: '2026-12-25', name: 'Christmas Day' },
  { date: '2026-12-30', name: 'Rizal Day' },
  { date: '2026-12-31', name: 'New Year\'s Eve' },
  { date: '2027-01-01', name: 'New Year\'s Day' },
  { date: '2027-01-20', name: 'Tarlac City Fiesta' },
  { date: '2027-02-08', name: 'Ramadan' },
  { date: '2027-02-25', name: 'People Power Anniversary' },
  { date: '2027-03-10', name: 'Eid Al-Fitr' },
  { date: '2027-04-01', name: 'Maundy Thursday' },
  { date: '2027-04-02', name: 'Good Friday' },
  { date: '2027-04-09', name: 'Araw ng Kagitingan (Day of Valor)' },
];

// ---- load saved values into the form ----
field('required-hours').value = settings.required;
field('company-name').value = settings.company;
field('intern-name').value = settings.internName || '';
field('designation').value = settings.designation || '';
field('supervisor-name').value = settings.supervisorName || '';
field('official-time-in').value = settings.officialIn;
field('hours-per-day').value = settings.hoursPerDay;
field('ojt-start-date').value = settings.startDate || '';
field('remind-in-on').checked = settings.remind.in.on;
field('remind-in-time').value = settings.remind.in.time;
field('remind-out-on').checked = settings.remind.out.on;
field('remind-out-time').value = settings.remind.out.time;
renderWorkDays();
renderHolidays();

// ---- save button ----
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const current = getSettings();
  const chosen = {
    ...current,
    required: Number(field('required-hours').value),
    company: field('company-name').value.trim(),
    internName: field('intern-name').value.trim(),
    designation: field('designation').value.trim(),
    supervisorName: field('supervisor-name').value.trim(),
    officialIn: field('official-time-in').value,
    hoursPerDay: Number(field('hours-per-day').value),
    workDays: readWorkDays(),
    startDate: field('ojt-start-date').value,
    remind: readReminders(),
  };
  saveSettings(chosen);
  const button = $('[type="submit"]');
  button.textContent = 'Saved!';
  setTimeout(() => { button.textContent = 'Save settings'; }, 1500);
  updateReminders(chosen);
});

// ---- work days: the weekdays the user actually works (Mon=0 .. Sun=6) ----
function renderWorkDays() {
  const saved = getSettings().workDays || [0, 1, 2, 3, 4];
  document.querySelectorAll('#work-days .tag').forEach(tag => {
    const dow = Number(tag.firstElementChild.value);
    tag.classList.toggle('picked', saved.includes(dow));
    tag.firstElementChild.checked = saved.includes(dow); // keep DOM state in sync
  });
  updateWorkDaysNote();
}

function readWorkDays() {
  return [...document.querySelectorAll('#work-days .tag.picked')]
    .map(tag => Number(tag.firstElementChild.value))
    .sort((a, b) => a - b);
}

// Keeps the count and the note in step with the picks
function updateWorkDaysNote() {
  const days = readWorkDays();
  const note = $('#work-days-note');
  if (!days.length) {
    note.textContent = 'Pick at least one work day. The estimated finish date needs it.';
    return;
  }
  note.textContent = `${days.length} day${days.length > 1 ? 's' : ''} a week: ${days.map(d => DAY_LABELS[d]).join(', ')}.`;
}

// Changing a tag saves it right away and refreshes reminders
document.querySelectorAll('#work-days .tag').forEach(tag => {
  tag.addEventListener('click', e => {
    e.preventDefault();   // stop the label re-clicking its hidden checkbox (would toggle twice)
    tag.classList.toggle('picked');
    tag.firstElementChild.checked = tag.classList.contains('picked');
    const days = readWorkDays();
    if (!days.length) { tag.classList.toggle('picked'); return; }   // at least one day is required
    const chosen = { ...getSettings(), workDays: days };
    saveSettings(chosen);
    updateWorkDaysNote();
    updateReminders(chosen);
  });
});

// ---- reminders: phone notifications in the Android app ----
function readReminders() {
  return {
    in: { on: field('remind-in-on').checked, time: field('remind-in-time').value },
    out: { on: field('remind-out-on').checked, time: field('remind-out-time').value },
  };
}

// Reminders save as soon as they change, like Appearance, so closing the app can't lose them
['remind-in-on', 'remind-in-time', 'remind-out-on', 'remind-out-time'].forEach(id => field(id).addEventListener('change', () => {
  const chosen = { ...getSettings(), remind: readReminders() };
  saveSettings(chosen);
  updateReminders(chosen);
}));

// ---- holidays ----
function renderHolidays() {
  const list = $('#holiday-list');
  const holidays = getSettings().holidays || [];
  list.innerHTML = holidays.map(h => {
    const date = h.date || h;
    const name = h.name || '';
    // T00:00:00 parses as local time, so the weekday never shifts a day
    const weekday = new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
    return `
      <span class="tag" style="background:var(--color-warn-soft);color:var(--color-on-warn);cursor:pointer;" data-date="${date}">
        <strong>${date}</strong> (${weekday})${name ? ` — ${name}` : ''} <span style="margin-left:6px;">×</span>
      </span>
    `;
  }).join('');
  list.querySelectorAll('.tag').forEach(el => {
    el.addEventListener('click', () => removeHoliday(el.dataset.date));
  });
}

function saveHolidays(holidays) {
  const s = getSettings();
  s.holidays = holidays;
  saveSettings(s);
  renderHolidays();
}

function addHoliday(dateStr, nameStr = '') {
  if (!dateStr) return;
  const holidays = getSettings().holidays || [];
  if (!holidays.some(h => (h.date || h) === dateStr)) {
    holidays.push({ date: dateStr, name: nameStr.trim() });
    holidays.sort((a, b) => (a.date || a).localeCompare(b.date || b));
    saveHolidays(holidays);
  }
}

function removeHoliday(dateStr) {
  const holidays = (getSettings().holidays || []).filter(h => (h.date || h) !== dateStr);
  saveHolidays(holidays);
}

field('add-holiday').addEventListener('click', () => {
  const dateStr = field('holiday-date').value;
  const nameStr = field('holiday-name').value;
  if (dateStr) { addHoliday(dateStr, nameStr); field('holiday-date').value = ''; field('holiday-name').value = ''; }
});

field('load-ph-holidays').addEventListener('click', () => {
  if (confirm('Replace all current holidays with this list?')) {
    saveHolidays([...PH_HOLIDAYS]);
    alert('Loaded Philippine holidays (12 dates). Previous holidays replaced.');
  }
});

const reminderNote = chosen => remindersSupported
  ? `Reminders save automatically and ring on this phone ${workDaysText(chosen.workDays)}, based on your work days.`
  : 'Reminders ring in the Android app. Sign in there and your choices here sync to it.';
field('remind-note').textContent = reminderNote(settings);

async function updateReminders(chosen) {
  field('remind-note').textContent = reminderNote(chosen);
  if (!remindersSupported) return;
  try {
    const status = await applyReminders(chosen, { ask: true });
    if (status === 'denied') { alert('Reminders are off because notifications are blocked for OJT Tracker. Allow notifications in your phone settings, then save again.'); return; }
    if (status !== 'on' || localStorage.getItem('ojt-asked-exact-alarms') || await exactAlarmsAllowed()) return;
    localStorage.setItem('ojt-asked-exact-alarms', '1');
    if (confirm('For reminders to ring on time, allow "Alarms & reminders" for OJT Tracker. Open that setting now?')) await openExactAlarmSetting();
  } catch (error) { alert(`Could not set the reminders. ${error.message}`); }
}

// ---- appearance (mode + color): applies immediately, no need to press Save ----
field('theme-' + getChoice()).checked = true;
document.querySelectorAll('input[name="theme"]').forEach(radio => {
  radio.addEventListener('change', () => setChoice(radio.value));
});

field('color-' + getColor()).checked = true;
document.querySelectorAll('input[name="color"]').forEach(radio => {
  radio.addEventListener('change', () => setColor(radio.value));
});

// ---- backup ----
field('export-btn').addEventListener('click', async () => {
  const data = JSON.parse(exportJSON());
  data.images = await exportImages(); // photos are added to the backup as text
  const file = new File([JSON.stringify(data)], `ojt-backup-${todayKey()}.json`, { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

field('import-file').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  if (confirm('Replace all current data with this backup?')) {
    try {
      const text = await file.text();
      importJSON(text);                                      // days and settings
      await importImages(JSON.parse(text).images || []);     // photos
      await pruneImages(usedImageIds());
      alert('Backup restored.'); location.reload();
    }
    catch (err) { alert('That file is not a valid OJT backup.'); }
  }
  e.target.value = ''; // lets you pick the same file again later
});

// ---- account: Google sign-in and Drive connection ----
const showError = e => alert(e?.message || 'Something went wrong with Google. Please try again.');

async function renderAccount() {
  const user = await getUser();
  field('account-signed-out').hidden = !!user;
  field('account-signed-in').hidden = !user;
  if (!user) return;

  const name = user.user_metadata?.full_name || user.email;
  field('account-avatar').textContent = name.charAt(0).toUpperCase();
  field('account-name').textContent = name;
  field('account-email').textContent = user.email;

  const connected = !!(await ensureDriveToken());
  field('drive-status').textContent = connected ? 'Saving to Google Drive' : 'Drive not connected';
  field('connect-drive').textContent = connected ? 'Connected' : 'Connect';
  field('connect-drive').disabled = connected;
  renderSyncStatus();
}

// "just now", "2 mins ago", "3 hrs ago", "1 day ago"
function timeAgo(time) {
  const unit = (count, name) => `${count} ${name}${count > 1 ? 's' : ''} ago`;
  const mins = Math.floor((Date.now() - time) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return unit(mins, 'min');
  const hours = Math.floor(mins / 60);
  return hours < 24 ? unit(hours, 'hr') : unit(Math.floor(hours / 24), 'day');
}

function renderSyncStatus() {
  const status = getSyncStatus();
  const last = status.lastSync ? `Last synced ${timeAgo(status.lastSync)}` : 'Not synced yet';
  let text = last;
  if (status.syncing) text = 'Syncing...';
  else if (navigator.onLine === false) text = `Offline. ${last}`;
  else if (status.failed) text = `Couldn't sync. Will try again. ${last}`;
  else if (status.photosFailed) text = `${last}. Some photos are waiting to upload`;
  field('sync-status').textContent = text;
}

['ojt-sync-status', 'online', 'offline'].forEach(name => window.addEventListener(name, renderSyncStatus));
setInterval(renderSyncStatus, 30000); // keeps "2 mins ago" up to date

// Disables the button while Google is working, then redraws the card
async function runAccountAction(button, work) {
  button.disabled = true;
  try { await work(); }
  catch (e) { showError(e); }
  button.disabled = false;
  renderAccount();
  if (await syncNow()) location.reload();
}

field('google-sign-in').addEventListener('click', e => runAccountAction(e.currentTarget, signIn));
field('connect-drive').addEventListener('click', e => runAccountAction(e.currentTarget, connectDrive));
field('sign-out').addEventListener('click', e => runAccountAction(e.currentTarget, signOut));

finishDriveConnect().catch(showError).then(renderAccount).catch(showError).then(syncNow).then(changed => { if (changed) location.reload(); });
