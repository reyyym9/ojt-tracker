// STORE: the app's "backend". Saves everything in the browser/phone with localStorage (works offline).
//   settings : { required, company, officialIn, hoursPerDay, workDays:[dow..], startDate, remind:{in:{on,time}, out:{on,time}} }
//   workDays : array of Mon=0..Sun=6 (e.g. [0,1,2,3] = Mon-Thu)
//   startDate: 'YYYY-MM-DD' optional OJT start date; when unset, first logged day is used
//   reports  : { "2026-11-02": { text, generatedAt } }  (key = Monday of the week; the saved weekly report)
//   days     : { "2026-11-03": { mode: "split" | "whole", am:{in,out}, pm:{in,out}, tasks, challenges, solutions, images:[photoIds], captions:{ photoId: text } } }
//              (in "whole" mode the whole-day times are kept in `am`)
const KEY = 'ojt-diy-v1';

const defaults = () => ({
  settings: {
    required: 240, company: '', officialIn: '08:00', hoursPerDay: 8,
    workDays: [0, 1, 2, 3, 4], // Mon-Fri by default
    startDate: '', // YYYY-MM-DD; when unset first logged day is used
    remind: { in: { on: false, time: '07:45' }, out: { on: false, time: '17:00' } },
    holidays: [], // array of { date: 'YYYY-MM-DD', name: 'Holiday name' }
    internName: '', designation: '', supervisorName: '',
  },
  days: {}, reports: {},
});

// Turns saved or imported data into a complete, safe object (fills in anything missing)
function normalize(saved) {
  const base = defaults().settings, s = (saved && saved.settings) || {};
  const days = {};
  for (const [key, d] of Object.entries((saved && saved.days) || {})) {
    const images = Array.isArray(d.images) ? d.images.map(String) : [];
    const hasCaption = id => typeof d.captions?.[id] === 'string' && d.captions[id].trim();
    days[key] = {
      mode: d.mode === 'whole' ? 'whole' : 'split', am: { ...d.am }, pm: { ...d.pm },
      tasks: String(d.tasks ?? d.log ?? ''), challenges: String(d.challenges || ''), solutions: String(d.solutions || ''),
      images, captions: Object.fromEntries(images.filter(hasCaption).map(id => [id, d.captions[id].trim()])),
    };
  }
  const reports = {};
  for (const [week, r] of Object.entries((saved && saved.reports) || {})) {
    if (r && typeof r.text === 'string') reports[week] = { text: r.text, generatedAt: Number(r.generatedAt) || 0, fingerprint: String(r.fingerprint || '') };
  }
  // Work days: array of Mon=0..Sun=6. Old data had only a day count, so rebuild
  // the list from it ("5 days" = Mon-Fri, starting on Monday).
  let workDays = s.workDays;
  if (Array.isArray(s.workDays)) {
    workDays = [...new Set(s.workDays.map(Number).filter(d => d >= 0 && d <= 6))].sort((a, b) => a - b);
  } else if (Number.isFinite(Number(s.daysPerWeek))) {
    workDays = [0, 1, 2, 3, 4, 5, 6].slice(0, Math.min(7, Math.max(1, Math.round(Number(s.daysPerWeek)))));
  } else {
    workDays = base.workDays;
  }
  // Start date: keep only a real date string
  const startDate = typeof s.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.startDate) ? s.startDate : '';

  // Normalize holidays: support both old string[] and new object[] formats
  let holidays = [];
  if (Array.isArray(s.holidays)) {
    holidays = s.holidays.map(h => {
      if (typeof h === 'string') return { date: h, name: '' };
      if (h && typeof h.date === 'string') return { date: h.date, name: String(h.name || '') };
      return null;
    }).filter(Boolean);
  }
  return {
    settings: {
      ...base, ...s,
      workDays,
      startDate,
      remind: { ...base.remind, ...s.remind },
      holidays,
      internName: s.internName || '',
      designation: s.designation || '',
      supervisorName: s.supervisorName || '',
    },
    days, reports
  };
}

let db = defaults();
try { db = normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* first run or unreadable data */ }

const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { alert('Could not save your data.'); } };

// Tells sync.js when something changed on this device
let notifySync = () => {};
export const setSyncListener = listener => { notifySync = listener; };

export const getSettings = () => db.settings;
export const saveSettings = settings => { db.settings = settings; persist(); notifySync('settings', 'me'); };
export const allDays = () => db.days;
export const getDay = key => db.days[key] || { mode: 'split', am: {}, pm: {}, tasks: '', challenges: '', solutions: '', images: [], captions: {} }; // blank day if none saved
export const saveDay = (key, day) => { db.days[key] = day; persist(); notifySync('days', key); };
export const usedImageIds = () => Object.values(db.days).flatMap(day => day.images); // photos that days still use
export const getReport = week => db.reports[week] || null;          // the saved report of a week (or null)
export const saveReport = (week, text, fingerprint = '') => { db.reports[week] = { text, generatedAt: Date.now(), fingerprint }; persist(); notifySync('reports', week); };
export const hasDay = key => key in db.days;
export const deleteDay = key => { delete db.days[key]; persist(); notifySync('days', key); };

// Backup: everything as one JSON text, and the way back
export const exportJSON = () => JSON.stringify(db, null, 1);
export function importJSON(text) {
  const data = JSON.parse(text);
  if (!data || typeof data.days !== 'object') throw new Error('Not an OJT backup');
  db = normalize(data);
  persist();
  notifySync('all');
}

// ---- used by sync.js ----
export const syncKeys = () => ({ settings: ['me'], days: Object.keys(db.days), reports: Object.keys(db.reports) });
export function syncValue(table, key) {
  if (table === 'settings') return db.settings;
  return (table === 'days' ? db.days[key] : db.reports[key]) || null;
}
export function applyRemote(table, key, value) {
  if (table === 'settings') db.settings = normalize({ settings: value }).settings;
  else if (table === 'days') {
    if (value) db.days[key] = normalize({ days: { [key]: value } }).days[key];
    else delete db.days[key];
  } else db.reports[key] = value;
  persist();
}
export function resetLocal() { db = defaults(); persist(); }

import('./sync.js').then(sync => sync.startSync()).catch(() => {});
import('./reminders.js').then(reminders => reminders.startReminders(db.settings)).catch(() => {});

if ('serviceWorker' in navigator && !window.Capacitor && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});