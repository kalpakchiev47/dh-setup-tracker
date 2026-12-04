'use strict';

const monthNames = [
  'януари|яну|january|jan', 'февруари|фев|february|feb', 'март|мар|march|mar',
  'април|апр|april|apr', 'май|may', 'юни|jun|june', 'юли|jul|july',
  'август|авг|august|aug', 'септември|септ|сеп|september|sept|sep',
  'октомври|окт|october|oct', 'ноември|ное|november|nov', 'декември|дек|december|dec',
];
const monthNumbers = new Map(monthNames.flatMap((names, i) => names.split('|').map(name => [name, i + 1])));
const monthWord = '(?:' + [...monthNumbers.keys()].sort((a, b) => b.length - a.length).join('|') + ')';
const dateSeparator = '[./]';
const dayPattern = '\\d{1,2}';
const yearPattern = '\\d{4}|\\d{2}';
const namedDate = new RegExp(
  '(?<![\\d.])(?:(?<first>' + dayPattern + ')\\s*-\\s*)?(?<day>' + dayPattern + ')\\s+' +
  '(?<month>' + monthWord + ')(?![\\p{L}])\\.?(?:[ ,]+(?<year>' + yearPattern + ')(?!\\d))?', 'giu');
const numericDate = new RegExp(
  '(?<![\\d.])(?:(?<first>' + dayPattern + ')\\s*(?:' + dateSeparator + '\\s*(?<firstMonth>' +
  dayPattern + ')(?:' + dateSeparator + '(?<firstYear>' + yearPattern + '))?)?\\s*-\\s*)?' +
  '(?<day>' + dayPattern + ')' + dateSeparator + '(?<month>' + dayPattern + ')' +
  '(?:' + dateSeparator + '(?<year>' + yearPattern + '))?(?![\\d/]|\\.\\d)', 'gu');
const isoPattern = /(?<!\d)(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})(?:\s*-\s*(?<endYear>\d{4})-(?<endMonth>\d{2})-(?<endDay>\d{2}))?(?!\d)/g;
const padDate = amount => String(amount).padStart(2, '0');

function isoDate(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || y < 1900 || y > 2199 || m < 1 || m > 12 || d < 1 || d > 31) return '';
  const result = new Date(Date.UTC(y, m - 1, d));
  if (result.getUTCMonth() !== m - 1 || result.getUTCDate() !== d) return '';
  return y + '-' + padDate(m) + '-' + padDate(d);
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return isoDate(...value.split('-')) === value;
}

function todayDate() {
  const now = new Date();
  return isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function offsetDate(iso, days) {
  const date = new Date(iso + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dateLabel(iso) {
  return new Intl.DateTimeFormat(localeTag, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
}

function parseCalendarPhoto(raw, fallbackYear) {
  const rows = [];
  for (const original of raw.normalize('NFKC').replace(/[‐‑‒–—−]/g, '-').split(/\r?\n/)) {
    const line = original.trim().replace(/(?<=\d)\s*([./])\s*(?=\d)/g, '$1');
    if (!line || line.length > 500) continue;
    const usable = [];
    for (const pattern of [isoPattern, namedDate, numericDate]) {
      for (const match of line.matchAll(pattern)) {
        const from = match.index;
        const to = from + match[0].length;
        if (usable.some(found => from < found.to && to > found.from)) continue;
        const fields = match.groups;
        const month = monthNumbers.get(fields.month.toLowerCase()) ?? Number(fields.month);
        const year = photoYear(fields.year, fallbackYear);
        let start = isoDate(year, month, fields.day);
        let end = fields.endDay ? isoDate(fields.endYear, fields.endMonth, fields.endDay) : '';
        if (fields.first) {
          end = start;
          const firstMonth = Number(fields.firstMonth || month);
          const previousYear = !fields.firstYear && firstMonth > month ? year - 1 : year;
          start = isoDate(photoYear(fields.firstYear, previousYear), firstMonth, fields.first);
        }
        if (start && (!end || start <= end)) usable.push({ from, to, start, end });
      }
    }
    usable.sort((a, b) => a.from - b.from);
    for (const [i, found] of usable.entries()) {
      const before = i === 0 ? cleanRaceTitle(line.slice(0, found.from)) : '';
      const after = cleanRaceTitle(line.slice(found.to, usable[i + 1]?.from ?? line.length));
      const joined = [before, after].filter(Boolean).join(' ');
      rows.push({ start: found.start, end: found.end, name: (joined || t('Състезание')).slice(0, 100) });
      if (rows.length >= 80) return rows;
    }
  }
  return rows;
}

function photoYear(raw, fallback) {
  if (!raw) return Number(fallback);
  return raw.length === 2 ? 2000 + Number(raw) : Number(raw);
}

function cleanRaceTitle(value) {
  return value.replace(/^[\s|,:;./#*•-]+|[\s|,:;./#*•-]+$/g, '').trim();
}
