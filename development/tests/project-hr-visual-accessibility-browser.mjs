import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const cssPaths = [
  '../apps/web/v018/shell.css',
  '../apps/web/v018/navigation.css',
  '../apps/web/v018/workplace.css',
  '../apps/web/project-execution/workspace.css'
];
const css = await Promise.all(cssPaths.map(path => readFile(new URL(path, import.meta.url), 'utf8')));
const contrast = (foreground, background) => {
  const luminance = color => {
    const values = color.match(/\d+/g).slice(0, 3).map(Number).map(value => value / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
  };
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.DICE_CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent(`<!doctype html><html><head><style>${css.join('\n')}</style></head><body>
    <div id="app"><aside class="rail"><nav class="rail-menu"><button type="button"><span class="count nav-count">3</span></button></nav></aside></div>
    <main id="workplace-main"><section class="card wp-hero-card"><div class="wp-hero-metrics">
      <div class="wp-metric-cell"><span>In</span><strong>—</strong></div><div class="wp-metric-cell"><span>Out</span><strong>—</strong></div><div class="wp-metric-cell"><span>Plan</span><strong>—</strong></div>
    </div></section><section class="card"><div class="wp-kpi-grid"><div class="card wp-kpi-card"><span class="wp-kpi-sub muted">Synthetic summary</span></div></div></section></main>
    <section class="dice-execution execution-monograph"><div class="mono-detail-timeline-tools"><span role="status">Synthetic date range</span></div>
      <div class="mono-detail-axis"><div>Phases</div><div class="mono-detail-axis-track" style="width:320px"><span class="axis-tick" style="left:50%">01-02</span><span class="mono-detail-date-today" style="left:50%" title="Today 2027-01-02">01-02</span></div></div>
    </section></body></html>`);

  const results = {};
  for (const theme of ['light', 'dark']) {
    await page.evaluate(value => {
      if (value === 'dark') document.documentElement.dataset.theme = 'dark';
      else delete document.documentElement.dataset.theme;
    }, theme);
    for (const compact of [false, true]) {
      await page.locator('#app').evaluate((element, value) => {
        if (value) element.dataset.railCompact = 'true';
        else delete element.dataset.railCompact;
      }, compact);
      const badge = await page.locator('.nav-count').evaluate(element => {
        const style = getComputedStyle(element);
        return { color: style.color, background: style.backgroundColor };
      });
      const ratio = contrast(badge.color, badge.background);
      assert.ok(ratio >= 4.5, `${theme} compact=${compact} badge contrast ${ratio.toFixed(2)}:1`);
      results[`${theme}${compact ? 'Compact' : ''}BadgeContrast`] = Number(ratio.toFixed(2));
    }
  }

  const beforeDateOverlap = await page.locator('.mono-detail-axis-track').evaluate(track => {
    const tick = track.querySelector('.axis-tick').getBoundingClientRect();
    const old = track.querySelector('.mono-detail-date-today').cloneNode(true);
    old.removeAttribute('class');
    Object.assign(old.style, { display: 'block', width: 'auto', height: 'auto', top: '4px', padding: '3px 5px',
      borderLeft: '0', borderRadius: '3px', background: '#181f27', color: '#fff', fontSize: 'inherit', lineHeight: 'normal' });
    track.append(old);
    const box = old.getBoundingClientRect();
    old.remove();
    return box.left < tick.right && box.right > tick.left && box.top < tick.bottom && box.bottom > tick.top;
  });
  assert.equal(beforeDateOverlap, true, 'baseline today badge should reproduce the captured tick-label occlusion');
  const todayMarker = await page.locator('.mono-detail-date-today').evaluate(element => {
    const style = getComputedStyle(element), marker = element.getBoundingClientRect();
    const tick = element.parentElement.querySelector('.axis-tick').getBoundingClientRect();
    return { text: element.textContent, title: element.title, color: style.color, fontSize: style.fontSize,
      markerHeight: marker.height,
      overlap: marker.left < tick.right && marker.right > tick.left && marker.top < tick.bottom && marker.bottom > tick.top };
  });
  assert.equal(todayMarker.overlap, false, 'today indicator must not cover the axis date label');
  assert.equal(todayMarker.text, '01-02', 'today keeps its visible date label');
  assert.equal(todayMarker.title, 'Today 2027-01-02', 'today retains its accessible date title');
  assert.notEqual(todayMarker.color, 'rgba(0, 0, 0, 0)', 'today label must remain visible');
  assert.ok(Number.parseFloat(todayMarker.fontSize) >= 11, 'today label must retain readable type');
  const projectStatusFont = await page.locator('.mono-detail-timeline-tools [role=status]').evaluate(element => getComputedStyle(element).fontSize);
  const workplaceSubFont = await page.locator('.wp-kpi-sub').evaluate(element => getComputedStyle(element).fontSize);
  assert.equal(projectStatusFont, '13px');
  assert.equal(workplaceSubFont, '13px');
  assert.equal(await page.locator('.wp-hero-metrics .wp-metric-cell').count(), 3, 'keep the three-metric punch summary grouping');
  assert.equal(await page.locator('.wp-kpi-grid .wp-kpi-card').count(), 1, 'keep KPI card grouping and target');

  console.log(JSON.stringify({
    result: 'PASS',
    viewport: '1440x900 synthetic',
    before: { lightBadgeContrast: 3.8, projectTimelineStatusFont: '11px', workplaceKpiSubFont: '11.5px', todayAxisLabelOccluded: beforeDateOverlap },
    after: { ...results, projectTimelineStatusFont: projectStatusFont, workplaceKpiSubFont: workplaceSubFont,
      todayAxisLabelOccluded: todayMarker.overlap, todayDateLabelVisible: todayMarker.text,
      todayMarkerBandHeight: todayMarker.markerHeight }
  }));
} finally {
  await browser?.close();
}
