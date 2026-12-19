export const siteZone = 'Asia/Ho_Chi_Minh';
const minute = 60_000;
const day = 24 * 60 * minute;
const localDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: siteZone, year: 'numeric', month: '2-digit', day: '2-digit'
});

export const iso = value => new Date(value).toISOString();
export const workDate = value => localDay.format(new Date(value));
export const addDays = (date, amount) => iso(Date.parse(date) + amount * day).slice(0, 10);
export const midnight = date => Date.parse(date + 'T00:00:00+07:00');
export const atMinute = (date, value) => iso(midnight(date) + value * minute);

export function validDate(value) {
  return typeof value === 'string' && /^20\d{2}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && iso(value).slice(0, 10) === value;
}

export function validInstant(value) {
  return typeof value === 'string' && /^20\d{2}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && iso(value) === value;
}

export function scheduleWindow(date, plan, revision) {
  const { start, end, breaks, locations, workday } = plan;
  return {
    date, revision, workday, zone: siteZone, locations,
    start: workday ? atMinute(date, start) : null,
    end: workday ? atMinute(date, end) : null,
    breaks: breaks.map(([from, to]) => [atMinute(date, from), atMinute(date, to)])
  };
}

function normalize(ranges) {
  const sorted = ranges.map(([start, end]) => [Date.parse(start), Date.parse(end)])
    .filter(([start, end]) => start < end).sort(([a], [b]) => a - b);
  const merged = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push(range);
  }
  return merged;
}

export function netMinutes(work, breaks, date = null) {
  const from = date ? midnight(date) : -Infinity;
  const to = date ? from + day : Infinity;
  const exclusions = normalize(breaks);
  let total = 0;
  for (const [start, end] of normalize(work)) {
    const left = Math.max(start, from);
    const right = Math.min(end, to);
    if (left >= right) continue;
    total += right - left;
    for (const [a, b] of exclusions) total -= Math.max(0, Math.min(b, right) - Math.max(a, left));
  }
  return Math.floor(total / minute);
}
