# Log Forgotten Days from Calendar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the History calendar, any unlogged day up to today is tappable and opens the edit-day page blank ("Log day"), with the split/whole mode toggle available for new dates.

**Architecture:** Reuse `edit-day.html` for dates with no saved log — `getDay()` already returns a blank day object for unknown dates and the delete button already hides itself. The calendar gets a third cell kind (tappable empty day), and edit-day gets a mode toggle shown only for new dates.

**Tech Stack:** Vanilla JS ES modules, plain CSS, localStorage via `js/store.js`. No test framework — verification is manual in the browser via a local static server.

**Spec:** `docs/superpowers/specs/2026-12-20-calendar-log-past-days-design.md`

## Global Constraints

- Future dates (after today) must stay non-tappable plain text. Compare date keys as strings: `key <= todayKey()` (keys are `YYYY-MM-DD`).
- Saved days keep their existing behavior: mode locked, no toggle, title "Edit day".
- Date keys are `YYYY-MM-DD` strings throughout; `todayKey()` comes from `js/util.js`.
- `sw.js` `VERSION` must be bumped so installed PWAs pick up changes (this release: `v39` → `v40`).
- Do not touch `android/` — web assets are the source of truth; the user syncs separately.

## Review Focus

- **Future date taps the wrong way:** a day after today must render as a plain `<span>`, never a link. Test: Task 1 step 4.
- **"Empty" saved-day edge:** a day saved with no time in (`isLogged` false, e.g. notes-less accidental save cleared by validation) must be treated as unlogged/tappable, not a broken link. Test: Task 1 step 4.
- **Mode toggle leaks to saved days:** opening an existing logged day must show no toggle and keep its locked mode. Test: Task 2 step 4.
- **Hours display after toggling mode:** typing afternoon times then switching to Whole day must refresh the hours line (`dayMin` depends on mode). Test: Task 2 step 4.
- **PWA staleness:** without the version bump, phones keep running the old calendar. Test: Task 3 step 1.

---

### Task 1: Calendar — tappable empty days

**Files:**
- Modify: `js/pages/history.js` (the `renderCalendar` else branch, line ~164-165, and the footnote at line ~181)
- Modify: `css/components.css` (next to the other `.calendar-day-*` rules, lines 123-128)

**Interfaces:**
- Consumes: `todayKey`, `longDate` from `../util.js` (already imported in history.js), `isLogged` from `../calc.js` (already imported).
- Produces: an `<a class="calendar-cell calendar-day calendar-day-empty">` cell linking to `edit-day.html?date=<key>`; CSS class `.calendar-day-empty`.

- [ ] **Step 1: Add the empty-day style in `css/components.css`**

After the `.calendar-day-needs-notes, .calendar-day-needs-photo` rule (line 127), add:

```css
.calendar-day-empty { border: 1.5px dashed var(--color-muted); }
```

(`.calendar-day` already gives these cells the muted color; the dashed border is what marks them tappable-but-empty. The existing `a.calendar-day:hover` lift applies automatically.)

- [ ] **Step 2: Make unlogged past days tappable in `renderCalendar()`**

In `js/pages/history.js`, replace the else branch that renders the plain span with a two-way branch keyed on `key <= todayKey()`:

```js
} else if (key <= todayKey()) { // not logged: tappable, opens a blank log form for that date
  cells += `<a class="calendar-cell calendar-day calendar-day-empty${today}" href="edit-day.html?date=${key}" aria-label="${longDate(key)}, not logged yet, tap to log">${number}</a>`;
} else {      // future: plain text, nothing happens when tapped
  cells += `<span class="calendar-cell calendar-day${today}">${number}</span>`;
}
```

- [ ] **Step 3: Update the calendar footnote**

In the same function, change the footnote string (line ~181) to:

```
Tap a colored date to edit it, or a dashed one to log a day you missed. "Wk" is your OJT week number.
```

- [ ] **Step 4: Verify in the browser**

Run a static server from the project root (e.g. `npx serve -l 4173 .` or `python -m http.server 4173`) and open the History tab, calendar view.

Expected:
- Past/today unlogged days show a dashed outline and navigate to `edit-day.html?date=...` showing a blank split-mode form with NO delete button.
- Days after today stay plain text (Review Focus #1) — check next month via the › arrow.
- Logged days still colored and working as before.

- [ ] **Step 5: Commit**

```bash
git add js/pages/history.js css/components.css
git commit -m "feat: tappable empty days in history calendar open a blank log form"
```

### Task 2: Edit-day — "Log day" title and mode toggle for new dates

**Files:**
- Modify: `edit-day.html` (title h1, and a mode fieldset after the day-summary card, before the first session card at line ~48)
- Modify: `js/pages/edit-day.js`

**Interfaces:**
- Consumes: `hasDay` (already imported in edit-day.js), the `.segmented` fieldset pattern and `mode-split`/`mode-whole` input ids from `log.html:43-49`, `setText` from `../util.js`.
- Produces: `data-bind="title"` on the h1; fieldset `#mode-toggle`; JS behavior — title reads "Log day" when `!hasDay(key)`, toggle visible and switching it updates `whole`, the `data-mode-only` sections, and the hours line.

- [ ] **Step 1: Markup changes in `edit-day.html`**

Give the title a binding hook and add the toggle (hidden by default) between the day-summary card and the Morning card:

```html
<h1 class="screen-title" data-bind="title">Edit day</h1>
```

```html
<!-- Only shown when the date has no log yet (edit-day.js unhides it) -->
<fieldset class="segmented" id="mode-toggle" hidden>
  <legend class="visually-hidden">How do you want to log this day?</legend>
  <input type="radio" name="mode" id="mode-split" checked>
  <label for="mode-split">Morning + afternoon</label>
  <input type="radio" name="mode" id="mode-whole">
  <label for="mode-whole">Whole day</label>
</fieldset>
```

- [ ] **Step 2: Wire the new-date behavior in `js/pages/edit-day.js`**

After the `saved`/`whole` setup near the top (line ~13-17):

- Make `whole` reassignable: `const whole` → `let whole`.
- Set the title and toggle visibility:

```js
const isNew = !hasDay(key);
setText('title', isNew ? 'Log day' : 'Edit day');
$('#mode-toggle').hidden = !isNew;
```

- Replace the one-time visibility line with a function and a change listener (extract the existing `document.querySelectorAll('[data-mode-only]')...` line into it):

```js
const applyMode = () => document.querySelectorAll('[data-mode-only]').forEach(box => { box.hidden = box.dataset.modeOnly !== (whole ? 'whole' : 'split'); });
$('#mode-toggle').addEventListener('change', e => { whole = $('#mode-whole').checked; applyMode(); showHours(); });
```

- Call `applyMode()` where the old line ran (init), and keep the existing field-filling logic untouched (a blank day fills empty split fields, which is correct).

- [ ] **Step 3: Sanity-check the save path**

Trace without code changes: `readForm()` uses `whole` (now `let`) and blank `saved` fields; `validate()` requires a time in; `saveDay(key, day)` stores the new day; the delete button stays hidden (`hasDay(key)` was false at load). No changes expected here — this step is a review checkpoint, not an edit.

- [ ] **Step 4: Verify in the browser**

- Open a past unlogged day from the calendar: title "Log day", toggle visible, starts on Morning + afternoon; switch to Whole day → the morning/afternoon cards swap to one Whole day card, and the hours line updates after entering times (Review Focus #4).
- Save with just a time in → lands on History; the day now shows colored in the calendar.
- Open that saved day again: title "Edit day", NO toggle, its saved mode locked (Review Focus #3).
- Delete that day from edit-day to restore the empty state.

- [ ] **Step 5: Commit**

```bash
git add edit-day.html js/pages/edit-day.js
git commit -m "feat: blank log form with mode toggle for unlogged dates"
```

### Task 3: Cache bump and end-to-end check

**Files:**
- Modify: `sw.js:1`

**Interfaces:**
- Consumes: nothing. Produces: `VERSION = 'v40'`.

- [ ] **Step 1: Bump the service-worker version**

`const VERSION = 'v40';` (was `v39`).

- [ ] **Step 2: End-to-end verify the full flow**

Hard-reload the app (the SW cache-busts on the new version), then: History → calendar → tap an empty past day → toggle Whole day → enter times + Tasks done → Save → back in calendar the day is colored; edit it, delete it. Future month days still inert.

- [ ] **Step 3: Commit**

```bash
git add sw.js
git commit -m "chore: bump service worker cache to v40"
```
