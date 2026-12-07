// REPORT TEMPLATES: builds the TSU CCS internship documents with docx.js.
// Narrative Report  -> F2F_Internship_Narrative_Report_FINAL_01222024_1.docx
// Daily Accomplishment Report -> F2F_Internship_Daily_Accomplishment_Report_FINAL_01222024_1.docx
// (page, header, footer, spacing, fonts and signature blocks are copied from them).

import { getSettings } from './store.js';
import { dayMin, weekNumber } from './calc.js';

const d = () => window.docx; // docx is loaded as a global (UMD), so always read it lazily

// ---- Page: Legal 8.5 x 13 in, 1 in margins, header 0.5 in, footer 330 twips ----
const PAGE_WIDTH = 12240;
const PAGE_HEIGHT = 18720;
const MARGIN = 1440;
const HEADER_DIST = 720;
const FOOTER_DIST = 330;
const TEXT_WIDTH = PAGE_WIDTH - MARGIN * 2; // 9360

const FONT = 'Times New Roman';
const SIZE_10 = 20;
const SIZE_11 = 22;
const SIZE_12 = 24;
const SIZE_14 = 28;
const SIZE_18 = 36;

// ---- Shared styles (same as the template: Calibri 11, "No Spacing" paragraphs) ----
function buildStyles() {
  const { TabStopType, LineRuleType } = d();
  const AUTO = LineRuleType.AUTO; // without an explicit rule some apps read `line` as an exact height
  const tabs = [
    { type: TabStopType.CENTER, position: 4680 },
    { type: TabStopType.RIGHT, position: 9360 },
  ];
  return {
    default: {
      document: {
        run: { font: 'Calibri', size: SIZE_11 },
        paragraph: { spacing: { after: 200, line: 276, lineRule: AUTO } }, // template's "Normal"
      },
    },
    paragraphStyles: [
      { id: 'NoSpacing', name: 'No Spacing', quickFormat: true, run: { size: SIZE_11 }, paragraph: { spacing: { before: 0, after: 0, line: 240, lineRule: AUTO } } },
      { id: 'Header', name: 'header', run: { size: SIZE_11 }, paragraph: { tabStops: tabs, spacing: { before: 0, after: 0, line: 240, lineRule: AUTO } } },
      { id: 'Footer', name: 'footer', run: { size: SIZE_11 }, paragraph: { tabStops: tabs, spacing: { before: 0, after: 0, line: 240, lineRule: AUTO } } },
    ],
  };
}

// ---- Small builders ----
function tnr(text, opts = {}) {
  const { TextRun } = d();
  return new TextRun({ text, font: FONT, ...opts });
}

function para(children, opts = {}) {
  const { Paragraph } = d();
  return new Paragraph({ style: 'NoSpacing', ...opts, children });
}

// the template's empty lines are Times New Roman, which sets their height
const blank = (opts = {}) => para([], { run: { font: FONT }, ...opts });

// "Label:<tab><tab>value" in bold, exactly like the template's info lines
function infoLine(label, tabCount, value) {
  const { TextRun, Tab } = d();
  const tabs = Array.from({ length: tabCount }, () => new Tab());
  return para([new TextRun({ children: [label, ...tabs, value], font: FONT, bold: true })]);
}

// underlined name / signature line
function signatureName(name, { normal = false, ...opts } = {}) {
  const { Paragraph, UnderlineType } = d();
  const text = name ? `${name}    ` : ' '.repeat(44);
  const run = tnr(text, { underline: { type: UnderlineType.SINGLE } });
  // template: the first signature line uses Normal (space after), the second uses No Spacing
  return normal ? new Paragraph({ ...opts, children: [run] }) : para([run], opts);
}

function resolveWeekNum(entries, weekStart, ojtStartKey) {
  const first = entries.length ? entries[0].key : weekStart;
  const start = ojtStartKey || getSettings().startDate || first;
  return weekNumber(first, start);
}

// ---- Header: floating logo + school name (Calibri 14) ----
let logoCache = null;
async function loadLogo() {
  if (logoCache) return logoCache;
  try {
    const response = await fetch('Picture1.png');
    if (response.ok) logoCache = new Uint8Array(await (await response.blob()).arrayBuffer());
  } catch (e) {
    console.log('[loadLogo] Could not load logo:', e);
  }
  return logoCache;
}

async function buildHeader() {
  const { Header, Paragraph, ImageRun, TextRun, HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom, TextWrappingType } = d();
  const logo = await loadLogo();

  const logoPara = new Paragraph({
    style: 'Header',
    children: logo ? [new ImageRun({
      type: 'png',
      data: logo,
      transformation: { width: 143, height: 107 }, // 1359167 x 1019175 EMU in the template
      floating: {
        horizontalPosition: { relative: HorizontalPositionRelativeFrom.COLUMN, offset: -523875 },
        verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: -238125 },
        wrap: { type: TextWrappingType.NONE },
        behindDocument: false,
        allowOverlap: true,
        lockAnchor: false,
        layoutInCell: true,
      },
    })] : [],
  });

  const indent = { left: 720, firstLine: 720 };
  return new Header({
    children: [
      logoPara,
      para([new TextRun({ text: 'Tarlac State University ', size: SIZE_14 })], { indent }),
      para([new TextRun({ text: 'COLLEGE OF COMPUTER STUDIES ', size: SIZE_14, bold: true })], { indent }),
      new Paragraph({ style: 'Header', children: [] }),
    ],
  });
}

// ---- Footer: one-row form box (Arial 8) ----
function buildFooter(formNumber) {
  const { Footer, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle, VerticalAlign, HeightRule, PageNumber, UnderlineType } = d();

  const line = { style: BorderStyle.SINGLE, size: 4, space: 0, color: 'auto' };
  const borders = { top: line, bottom: line, left: line, right: line };
  const cols = [2743, 1666, 3316, 1635]; // = 9360
  const f = (text, extra = {}) => new TextRun({ text, font: 'Arial', size: 16, ...extra });
  const u = { underline: { type: UnderlineType.SINGLE } };

  const cell = (i, children, alignment = AlignmentType.LEFT) => new TableCell({
    width: { size: cols[i], type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    borders,
    children: [new Paragraph({ style: 'NoSpacing', alignment, run: { font: 'Arial', size: 16 }, children })],
  });

  const table = new Table({
    width: { size: TEXT_WIDTH, type: WidthType.DXA },
    columnWidths: cols,
    rows: [new TableRow({
      height: { value: 350, rule: HeightRule.ATLEAST },
      children: [
        cell(0, [f(`Form No.: TSU-CCS-SF- ${formNumber}`)]),
        cell(1, [f('Revision No.: 00')]),
        cell(2, [f('Effectivity Date:  March 9, 2021')]),
        cell(3, [
          f('Page '),
          new TextRun({ children: [PageNumber.CURRENT], font: 'Arial', size: 16, ...u }),
          f(' of '),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], font: 'Arial', size: 16, ...u }),
        ], AlignmentType.CENTER),
      ],
    })],
  });

  return new Footer({ children: [table, new Paragraph({ style: 'Footer', children: [] })] });
}

function sectionProps() {
  return {
    page: {
      size: { width: PAGE_WIDTH, height: PAGE_HEIGHT },
      margin: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN, header: HEADER_DIST, footer: FOOTER_DIST, gutter: 0 },
    },
  };
}

// =====================================================================
// NARRATIVE REPORT  (TSU-CCS-SF-79)
// =====================================================================
export async function downloadNarrativeReport(weekStart, entries, paragraphs = [], ojtStartKey) {
  console.log('[downloadNarrativeReport] Starting...', { entriesCount: entries.length, paragraphsCount: paragraphs.length });

  const { Document, Packer, Paragraph, AlignmentType, UnderlineType } = d();
  const settings = getSettings();
  const weekNum = resolveWeekNum(entries, weekStart, ojtStartKey);
  const totalHours = entries.reduce((sum, { day }) => sum + dayMin(day) / 60, 0);

  // One block per day: "Date: Month D, YYYY" (bold) / blank / justified paragraph
  const body = [];
  entries.forEach(({ key, day }, i) => {
    const dateStr = new Date(key + 'T00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const text = (typeof paragraphs?.[i] === 'string' && paragraphs[i].trim()) || day.tasks || 'No tasks recorded.';

    body.push(para([tnr('Date: ', { bold: true }), tnr(dateStr, { bold: true })]), blank());
    text.split(/\r?\n/).filter(t => t.trim()).forEach(t =>
      body.push(para([tnr(t.trim())], { alignment: AlignmentType.JUSTIFIED })));

    body.push(blank());
    if (i < entries.length - 1) body.push(blank()); // template leaves two blank lines between days
  });

  const children = [
    para([tnr('NARRATIVE REPORT ON WEEKLY ACTIVITIES', { size: SIZE_18 })], { alignment: AlignmentType.CENTER }),
    blank({ run: { font: FONT, size: SIZE_12 } }),
    infoLine('Name of Intern:', 3, settings.internName || '________________________'),
    infoLine('Company:', 4, settings.company || '________________________'),
    infoLine('Designation:', 4, settings.designation || '________________________'),
    infoLine('No. of Hours Rendered for the Week:', 1, totalHours.toFixed(2)),
    blank(),
    para([tnr(`WEEK #${weekNum >= 1 ? weekNum : ''}`, { bold: true, underline: { type: UnderlineType.SINGLE } })], { alignment: AlignmentType.CENTER }),
    blank(),
    ...body,
    // Signature block: same paragraph styles and order as the template
    new Paragraph({ children: [tnr('Accomplished by:')] }),
    signatureName(settings.internName, { normal: true }),
    para([tnr('Student Intern')]),
    blank(),
    new Paragraph({ children: [tnr('Certified by:')] }),
    signatureName(settings.supervisorName),
    para([tnr('Trainer/Immediate Supervisor')]),
    para([tnr(' ')], { alignment: AlignmentType.CENTER }),
  ];

  const doc = new Document({
    styles: buildStyles(),
    sections: [{
      properties: sectionProps(),
      headers: { default: await buildHeader() },
      footers: { default: buildFooter('79') },
      children,
    }],
  });

  const blob = await Packer.toBlob(doc);
  console.log('[downloadNarrativeReport] Document created, blob size:', blob.size);
  const fileBase = weekNum >= 1 ? `week-${weekNum}` : weekStart;
  return { blob, filename: `narrative-report-${fileBase}.docx` };
}

// =====================================================================
// DAILY ACCOMPLISHMENT REPORT  (TSU-CCS-SF-77)
// Follows F2F_Internship_Daily_Accomplishment_Report_FINAL_01222024_1.docx
// =====================================================================
export async function downloadIdarReport(weekStart, entries, ojtStartKey) {
  console.log('[downloadIdarReport] Starting...', { entriesCount: entries.length });

  const { Document, Packer, Paragraph, TextRun, Tab, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle, VerticalAlign, LevelFormat, LineRuleType, UnderlineType } = d();
  const settings = getSettings();
  const weekNum = resolveWeekNum(entries, weekStart, ojtStartKey);

  const T = (text, o = {}) => tnr(text, { size: SIZE_12, ...o });
  const mark12 = { font: FONT, size: SIZE_12 };          // paragraph-mark size of the template's empty lines
  const blank12 = (o = {}) => para([], { run: mark12, ...o });                 // "No Spacing" empty line
  const normal12 = (children = []) => new Paragraph({ run: mark12, children }); // "Normal" line (10 pt space after)
  const fmtHours = h => String(Number(h.toFixed(2)));    // hours only, no minutes
  const u = { underline: { type: UnderlineType.SINGLE } };
  const NB = '\u00A0';

  // ---- table: same column widths and borders as the template ("Table Grid") ----
  const cols = [1527, 1688, 4678, 1457]; // = 9350
  const line = { style: BorderStyle.SINGLE, size: 4, space: 0, color: '000000' };
  const borders = { top: line, bottom: line, left: line, right: line };

  const cell = (i, lines, { bold = false, size = SIZE_12, align = AlignmentType.CENTER, bullets = false } = {}) => {
    const list = (Array.isArray(lines) ? lines : [lines]);
    return new TableCell({
      width: { size: cols[i], type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      borders,
      children: list.map(t => new Paragraph({
        style: 'NoSpacing',
        alignment: align,
        run: { font: FONT, size },
        ...(bullets && t ? { numbering: { reference: 'bullets', level: 0 } } : {}),
        children: t ? [tnr(t, { size, bold })] : [],
      })),
    });
  };

  const head = (t, i) => cell(i, t, { bold: true });
  const rows = [new TableRow({ children: [head('DAY', 0), head('DATE', 1), head('DAILY ACCOMPLISHMENTS', 2), head('NO. OF WORKING HOURS', 3)] })];

  for (const { key, day } of entries) {
    const dt = new Date(key + 'T00:00');
    // Strip "Week X Day Y:" prefixes from each task line
    const rawTasks = (day.tasks || 'No tasks recorded').split(/\r?\n/).map(t => t.trim()).filter(Boolean);
    const tasks = rawTasks.map(t => t.replace(/^Week\s+\d+\s+Day\s+\d+:\s*/i, ''));
    rows.push(new TableRow({
      children: [
        cell(0, dt.toLocaleDateString('en-US', { weekday: 'long' }), { size: SIZE_10 }),
        cell(1, dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), { size: SIZE_10 }),
        cell(2, tasks, { size: SIZE_10, align: AlignmentType.LEFT, bullets: true }),
        cell(3, fmtHours(dayMin(day) / 60), { size: SIZE_10 }),
      ],
    }));
  }
  // the template shows 5 rows; keep that look when fewer days were logged
  for (let n = entries.length; n < 5; n++) {
    rows.push(new TableRow({ children: cols.map((_, i) => cell(i, '', { align: i === 2 ? AlignmentType.LEFT : AlignmentType.CENTER })) }));
  }

  const totalHours = entries.reduce((sum, { day }) => sum + dayMin(day) / 60, 0);
  const totalText = fmtHours(totalHours);
  const pad = NB.repeat(Math.max(2, Math.round((67 - totalText.length * 5.5) / 2 / 2.75)));

  // signature lines are centred under the name, like the template
  const sigIndent = { left: 600, right: 3760 };
  const sigName = name => para(
    [T(name ? `${NB.repeat(4)}${name}${NB.repeat(4)}` : NB.repeat(30), u), T('\u200B')],
    { alignment: AlignmentType.CENTER, indent: sigIndent });
  const sigTitle = t => para([T(t)], { alignment: AlignmentType.CENTER, indent: sigIndent });

  const children = [
    new Paragraph({ alignment: AlignmentType.CENTER, children: [T('Daily Accomplishment Report', { bold: true })] }),
    para([T('Student Intern:', { bold: true }), new TextRun({ children: [new Tab(), settings.internName || '________________________'], font: FONT, size: SIZE_12, bold: true })]),
    para([new TextRun({ children: ['Company:', new Tab(), new Tab(), settings.company || '________________________'], font: FONT, size: SIZE_12, bold: true })]),
    para([new TextRun({ children: ['Designation:', new Tab(), new Tab(), settings.designation || '________________________'], font: FONT, size: SIZE_12, bold: true })]),
    blank12(),
    para([T('DAILY WORK ACTIVITIES', { bold: true })], { alignment: AlignmentType.CENTER }),
    para([T(`WEEK ${weekNum >= 1 ? weekNum : ''}`.trim(), { bold: true })], { alignment: AlignmentType.CENTER, spacing: { line: 259, lineRule: LineRuleType.AUTO } }),
    blank12({ alignment: AlignmentType.CENTER }),
    new Table({ width: { size: 9350, type: WidthType.DXA }, columnWidths: cols, rows }),

    // TOTAL NO. OF HOURS (a floating text box + line in the template; in-flow here so it never drifts)
    para([
      tnr('TOTAL NO. OF HOURS:', { bold: true }),
      tnr(NB.repeat(3)),
      tnr(`${pad}${totalText}${pad}`, u),
      tnr('\u200B'), // keeps the trailing padding from being trimmed at the end of the line
    ], { alignment: AlignmentType.RIGHT, spacing: { before: 855, after: 718, line: 240, lineRule: LineRuleType.AUTO } }),

    // signature block: same paragraph types and order as the template
    normal12([T('Accomplished by:')]),
    sigName(settings.internName),
    sigTitle('Student Intern'),
    normal12(),
    normal12([T('Certified by:')]),
    sigName(settings.supervisorName),
    sigTitle('Trainer/Immediate Supervisor'),
    normal12(),
    normal12(),
    normal12([T('Enclosures: Scanned copy of Daily Time Record, Narrative Report')]),
    normal12(),
  ];

  const doc = new Document({
    styles: buildStyles(),
    numbering: {
      config: [{
        reference: 'bullets',
        levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 220 } } } }],
      }],
    },
    sections: [{
      properties: sectionProps(),
      headers: { default: await buildHeader() },
      footers: { default: buildFooter('77') },
      children,
    }],
  });

  const blob = await Packer.toBlob(doc);
  console.log('[downloadIdarReport] Document created, blob size:', blob.size);
  const fileBase = weekNum >= 1 ? `week-${weekNum}` : weekStart;
  return { blob, filename: `daily-accomplishment-report-${fileBase}.docx` };
}

// =====================================================================
// Saving (unchanged)
// =====================================================================
export async function saveAs(blob, filename) {
  console.log('[saveAs] Saving:', filename, 'blob size:', blob?.size);
  const { Filesystem, Share } = window.Capacitor?.Plugins || {};
  if (Filesystem && Share) {
    const { uri } = await Filesystem.writeFile({ path: filename, data: await blobToBase64(blob), directory: 'CACHE' });
    await Share.share({ title: filename, files: [uri] });
    console.log('[saveAs] Shared via Capacitor');
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  console.log('[saveAs] Clicked download link');
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}