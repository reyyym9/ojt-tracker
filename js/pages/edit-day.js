// EDIT DAY (edit-day.html?date=2026-11-03): change the times and note of one saved day.
import { $, setText, longDate, weekday, fmt } from '../util.js';
import { getDay, saveDay, hasDay, deleteDay, usedImageIds, allDays, getSettings } from '../store.js';
import { dayMin, validate, NOTES, dayStatus, statusMessage, ojtStartKey, weekNumber } from '../calc.js';
import { autosizeAll } from '../autosize.js';
import { setupPhotos } from '../photos.js';
import { pruneImages, deleteImages } from '../images.js';

const key = new URLSearchParams(location.search).get('date'); // the ?date=... part of the address
if (!/^\d{4}-\d{2}-\d{2}$/.test(key || '')) location.replace('history.html');

const saved = getDay(key);
let whole = saved.mode === 'whole';
const value = id => $('#edit-' + id).value;

// A date with no log yet gets the "Log day" form, with the mode toggle shown; a saved day keeps its locked mode
const isNew = !hasDay(key);
setText('title', isNew ? 'Log day' : 'Edit day');
$('#mode-toggle').hidden = !isNew;

// Show the whole-day box or the morning/afternoon boxes, following the current mode
const applyMode = () => document.querySelectorAll('[data-mode-only]').forEach(box => { box.hidden = box.dataset.modeOnly !== (whole ? 'whole' : 'split'); });
applyMode();
$('#mode-toggle').addEventListener('change', () => { whole = $('#mode-whole').checked; applyMode(); showHours(); });

if (whole) { $('#edit-day-in').value = saved.am.in || ''; $('#edit-day-out').value = saved.am.out || ''; }
else {
  $('#edit-am-in').value = saved.am.in || ''; $('#edit-am-out').value = saved.am.out || '';
  $('#edit-pm-in').value = saved.pm.in || ''; $('#edit-pm-out').value = saved.pm.out || '';
}
NOTES.forEach(([field]) => { $('#edit-' + field).value = saved[field] || ''; });
autosizeAll(); // fit the boxes to the saved text
pruneImages(usedImageIds()).catch(() => {}); // clean up photos that were never submitted
const photos = setupPhotos(saved.images || [], saved.captions || {});
setText('weekday', weekday(key));
const first = ojtStartKey(getSettings(), allDays());
setText('week', 'Week ' + weekNumber(key, first && first < key ? first : key)); // a day before the OJT start would become Week 1
setText('date', longDate(key).replace(/^\w+, /, '')); // "Tuesday, November 3, 2026" -> "November 3, 2026"

// Read the form back into a day object
function readForm() {
  const notes = Object.fromEntries(NOTES.map(([field]) => [field, value(field).trim()]));
  const photoData = { images: photos.getIds(), captions: photos.getCaptions() };
  return whole
    ? { mode: 'whole', am: { in: value('day-in'), out: value('day-out') }, pm: {}, ...notes, ...photoData }
    : { mode: 'split', am: { in: value('am-in'), out: value('am-out') }, pm: { in: value('pm-in'), out: value('pm-out') }, ...notes, ...photoData };
}

// Update "hours worked" while typing
const showHours = () => setText('hours', fmt(dayMin(readForm())));
document.addEventListener('input', showHours);
showHours();

$('form').addEventListener('submit', e => {
  e.preventDefault();
  const day = readForm(), error = validate(day);
  if (error) { alert(error); return; }
  saveDay(key, day);
  $('#delete-btn').hidden = false;
  const status = dayStatus(day), message = statusMessage(status);
  if (message) {                      // saved, but the day is not finished: stay here so the user can add what is missing
    alert(message);
    if (status === 'needs-notes') $('#edit-tasks').focus();
    return;
  }
  location.href = 'history.html';
});

// Delete: ask first, because this cannot be undone. Only shown for days that are actually saved.
$('#delete-btn').hidden = !hasDay(key);
$('#delete-btn').addEventListener('click', async () => {
  if (confirm(`Delete the log for ${longDate(key)}? This cannot be undone.`)) {
    await deleteImages(saved.images || []); // its photos go too
    deleteDay(key);
    location.href = 'history.html';
  }
});
