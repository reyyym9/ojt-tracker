# Design: Log forgotten days from the History calendar

Date: 2026-12-20
Status: approved

## Intent and why

Days sometimes go unlogged. Today the History calendar shows those dates as
dead text, and the only way to log is "Log today" — so a forgotten day can
never be recorded. The user wants to tap any unlogged date in the calendar
and fill in its log after the fact.

## Goals

- In the History calendar view, every unlogged day from today backwards is
  tappable and opens the existing edit-day page for that date, starting blank.
- On a date with no log yet, edit-day shows the same
  "Morning + afternoon / Whole day" mode toggle the Log today page has, and
  the header reads "Log day" instead of "Edit day".
- Saving works exactly like editing an existing day (same validation, notes,
  photos, sync).

## Non-goals

- No changes to the list view (it only lists logged days).
- No separate "log a past day" page.
- No way to pick a date outside the calendar.

## Anti-goals (what would make this a failure)

- Logging a **future** date must stay impossible — the calendar must not
  make days after today tappable.

## Approaches considered

1. **Reuse edit-day for new dates (chosen).** `getDay()` already returns a
   blank day object for unknown dates, and edit-day already hides its delete
   button when nothing is saved, so the page nearly works for new dates.
   Only the calendar cells, the mode toggle, and the title need work.
2. **Separate "log a past day" page.** Rejected: it would duplicate edit-day's
   form, photos, and save logic for no benefit.

## Decisions made

- Only dates up to and including today are tappable; future dates stay plain
  text (user confirmed).
- New dates open in split mode by default with the mode toggle visible;
  saved days keep the toggle hidden and their saved mode locked (unchanged).
- The calendar footnote text is updated to say empty dates can be tapped.

## Left to the builder

- Exact empty-day cell styling (dashed outline, muted color) so tappable
  empty days read as "empty — tap to log" next to the colored logged days.
- Footnote wording.
- `sw.js` cache version bump so installed PWAs pick up the change.
