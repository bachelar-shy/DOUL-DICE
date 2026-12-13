import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const CAL_DIR = process.env.DICE_CALENDAR_DIR
  ? path.resolve(process.env.DICE_CALENDAR_DIR)
  : path.resolve(import.meta.dirname, '../../development/apps/web/calendar');

const [calCss, calUiJs] = await Promise.all([
  readFile(path.join(CAL_DIR, 'calendar.css'), 'utf8'),
  readFile(path.join(CAL_DIR, 'calendar-ui.js'), 'utf8'),
]);

test('UIQA-NEON-001: .dc-new-window is excluded from 28px icon-button rule and sized cleanly', () => {
  assert.match(
    calCss,
    /\.dc-reference-shell \.dc-header>button:not\(\.dc-primary\):not\(\.dc-new-window\)\{[^}]*width:28px;height:28px[^}]*flex:none/,
    '28px icon-button rule must exclude .dc-new-window and enforce flex:none'
  );
  assert.match(
    calCss,
    /\.dc-reference-shell \.dc-header>\.dc-primary\{[^}]*height:32px[^}]*flex:none/,
    'Primary create button must set flex:none'
  );
  assert.match(
    calCss,
    /\.dc-reference-shell \.dc-header>\.dc-new-window\{[^}]*width:auto;height:32px;padding:0 10px;[^}]*white-space:nowrap;flex:none/,
    '.dc-new-window must have natural width, 32px height, padding, and flex:none'
  );
  assert.doesNotMatch(
    calCss,
    /@media\(max-width:1000px\)\{\.dc-reference-shell \.dc-header>\.dc-new-window\{max-width:110px/,
    'Must not truncate .dc-new-window at 1000px desktop width'
  );
});

test('UIQA-NEON-001: desktop reference shell geometry invariants remain untouched', () => {
  assert.match(calCss, /\.dc-reference-shell \.dc-header\{height:56px;min-height:56px;/);
  assert.match(calCss, /\.dc-reference-shell \.dc-layout\{grid-template-columns:276px minmax\(0,1fr\)/);
  assert.match(calCss, /\.dc-reference-shell \.dc-toolbar\{box-sizing:border-box;height:65px;min-height:65px;/);
  assert.match(calCss, /\.dc-reference-shell \.dc-toolbar \.dc-today\{width:52px;height:33px;/);
  assert.match(calCss, /\.dc-reference-shell \.dc-toolbar \.dc-date-arrow\{width:24px;height:25px;/);
  assert.match(calCss, /\.dc-reference-shell \.dc-day-head\{[^}]*height:61px;/);
});

test('UIQA-NEON-002: desktop editor separates scrollable .dc-editor-body from fixed opaque footer', () => {
  assert.match(
    calCss,
    /html:not\(\[data-dice-mobile=true\]\) \.dc-reference-shell \.dc-event-editor\[open\]\{align-items:stretch;grid-template-rows:minmax\(0,1fr\)\}/
  );
  assert.match(
    calCss,
    /html:not\(\[data-dice-mobile=true\]\) \.dc-event-editor>form\{display:flex;flex-direction:column;overflow:hidden;height:100%;max-height:100%;min-height:0;gap:0\}/
  );
  assert.match(
    calCss,
    /html:not\(\[data-dice-mobile=true\]\) \.dc-event-editor \.dc-editor-body\{flex:1 1 auto;min-height:0;overflow-y:auto;/
  );
  assert.match(
    calCss,
    /html:not\(\[data-dice-mobile=true\]\) \.dc-event-editor \.dc-dialog-actions\{flex:none;position:static;background:var\(--surface,#fff\);border-top:1px solid var\(--line,#e9e9e9\);padding:10px 0 0;margin:0\}/
  );
  assert.match(
    calCss,
    /\.dc-event-editor\[data-expanded=true\]>form,\.dc-event-editor\[data-expanded=true\]>\.dc-editor-availability\{max-height:100%;height:100%\}/
  );
  assert.match(
    calCss,
    /\.dc-editor-only \.dc-event-editor \.dc-dialog-actions\{justify-content:flex-end;column-gap:12px\}/
  );
  assert.match(
    calCss,
    /\.dc-editor-only \.dc-event-editor \.dc-dialog-actions>button:first-child\{margin-inline-end:0\}/
  );
});

test('UIQA-NEON-002: calendar-ui.js wraps editor fields in .dc-editor-body while preserving form footer and features', () => {
  assert.match(
    calUiJs,
    /const fields=host\?node\('div',undefined,'dc-editor-body'\):form;if\(host\)form\.append\(fields\);/
  );
  assert.match(
    calUiJs,
    /const initialRepeat=!edit&&host\?initialRepeatFields\(fields,start,location\.parentNode\):null;/
  );
  assert.match(
    calUiJs,
    /const actions=footer\(form,d,err,/,
    'footer(form, ...) must remain attached directly to <form> below .dc-editor-body'
  );
  assert.match(
    calUiJs,
    /if\(!editable\)\{for\(const i of form\.querySelectorAll\('input,select,textarea'\)\)i\.disabled=true;const roActions=host\?node\('div',undefined,'dc-dialog-actions'\):form;/,
    'Read-only editor mode must preserve disabled inputs and footer placement'
  );
  assert.match(
    calUiJs,
    /export function mountCalendar\(/
  );
  assert.match(
    calUiJs,
    /export function resolveTimedEdit\(/
  );
  assert.match(
    calUiJs,
    /export function normalizeCalendarOptions\(/
  );
});
