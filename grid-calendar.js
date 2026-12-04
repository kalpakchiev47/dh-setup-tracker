'use strict';

const raceCategories = [
  { id: 'dh', label: 'DH', color: '#f20a0a', rgb: [249, 15, 15], radius: 102 },
  { id: 'dh-kids', label: 'DH Kids', color: '#ca39ed', rgb: [201, 49, 239], radius: 98 },
  { id: 'enduro', label: t('Ендуро'), color: '#1616e7', rgb: [25, 16, 236], radius: 110 },
  { id: 'pump-track', label: 'Pump Track', color: '#f4c92a', rgb: [244, 202, 25], radius: 72 },
  { id: 'dirt-jump', label: 'Dirt Jump', color: '#23e015', rgb: [29, 237, 21], radius: 100 },
  { id: 'bmx', label: t('BMX парк'), color: '#a15a46', rgb: [158, 89, 73], radius: 74 },
  { id: 'dh-balkan', label: 'DH Balkan Championship', color: '#b3d015', rgb: [179, 209, 15], radius: 69 },
  { id: 'dh-regional', label: t('DH по Балканите'), color: '#b9ebbe', rgb: [184, 232, 188], radius: 52 },
  { id: 'dh-rookies', label: 'DH Rookies Cup', color: '#8198cc', rgb: [130, 152, 202], radius: 65 },
  { id: 'dh-ixs', label: 'DH iXS European Cup', color: '#f9b9bf', rgb: [248, 185, 191], radius: 58 },
  { id: '', label: t('Без категория'), color: '#e3e5e3' },
];
const categoryById = new Map(raceCategories.map(category => [category.id, category]));
const numberedMonths = new RegExp('(?:^|[^\\p{L}])(' + monthWord + ')(?=[^\\p{L}]|$)', 'iu');

function gridPixels(canvas) {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
  return { data, width, height };
}

function headerCandidates(pixels) {
  const { data, width, height } = pixels;
  const minimumWidth = width * .13;
  const gap = Math.max(5, Math.round(width * .019));
  const groups = [];
  for (let y = 0; y < height; y += 2) {
    let start = -1;
    let latest = -1;
    const record = () => {
      if (latest - start < minimumWidth) return;
      const center = (start + latest) / 2;
      const current = groups.find(group => y - group.bottom < width * .013 &&
        Math.abs(center - (group.left + group.right) / 2) < minimumWidth * .28);
      if (current) {
        current.left = Math.min(start, current.left);
        current.right = Math.max(latest, current.right);
        current.bottom = y;
      } else {
        groups.push({ left: start, right: latest, top: y, bottom: y });
      }
    };
    for (let x = 0; x < width; x += 2) {
      const offset = (y * width + x) * 4;
      const green = data[offset + 1] > 137 && data[offset + 1] - data[offset] > 76 &&
        data[offset + 1] - data[offset + 2] > 58;
      if (!green) continue;
      if (x - latest > gap && start !== -1) {
        record();
        start = -1;
      }
      if (start === -1) start = x;
      latest = x;
    }
    if (start !== -1) record();
  }
  return groups.filter(group => (group.bottom - group.top) / (group.right - group.left) >= .033).slice(0, 24);
}

function peakLines(from, to, score, threshold) {
  const centers = [];
  let first = -1;
  for (let i = from; i <= to; i += 1) {
    if (score(i) >= threshold) {
      if (first < 0) first = i;
    } else if (first >= 0) {
      centers.push(Math.round((first + i - 1) / 2));
      first = -1;
    }
  }
  if (first >= 0) centers.push(Math.round((first + to) / 2));
  return centers;
}

function monthGeometry(header, pixels) {
  const { data, width, height } = pixels;
  const range = header.right - header.left;
  const isLine = (x, y) => {
    const p = (y * width + x) * 4;
    return Math.max(data[p], data[p + 1], data[p + 2]) < 189 &&
      Math.max(data[p], data[p + 1], data[p + 2]) - Math.min(data[p], data[p + 1], data[p + 2]) < 31;
  };
  const yCandidates = peakLines(header.bottom + 5, Math.min(height - 1, header.bottom + Math.round(range * .96)), y => {
    let sum = 0;
    for (let x = header.left + 5; x < header.right - 5; x += 2) if (isLine(x, y)) sum += 2;
    return sum / (range - 10);
  }, .40);
  const top = yCandidates.find(y => y - header.bottom >= range * .05 && y - header.bottom <= range * .22);
  if (top === undefined) return null;
  const expectedStep = range * .119;
  const choices = yCandidates.filter(y => y > top).map(y => {
    const level = Math.round((y - top) / expectedStep);
    return level >= 1 && level <= 6 ? (y - top) / level : 0;
  }).filter(step => step > range * .101 && step < range * .139);
  const best = choices.map(step => {
    const aligned = yCandidates.map(y => ({ y, level: Math.round((y - top) / step) }))
      .filter(({ y, level }) => level >= 0 && level <= 6 && Math.abs(y - top - level * step) <= step * .14);
    const levels = new Set(aligned.map(line => line.level));
    return { step, levels, last: Math.max(...levels), score: levels.size - Math.abs(expectedStep - step) / expectedStep };
  }).sort((a, b) => b.score - a.score)[0];
  if (!best || best.levels.size < 3) return null;
  const rows = Array.from({ length: best.last + 1 }, (_, level) => Math.round(top + level * best.step));
  if (rows.length < 5) return null;
  const endY = rows[Math.min(5, rows.length - 1)];
  const columns = peakLines(Math.max(0, header.left - Math.round(range * .05)),
    Math.min(width - 1, header.right + Math.round(range * .05)), x => {
      let sum = 0;
      for (let y = rows[0] + 1; y < endY; y += 2) if (isLine(x, y)) sum += 2;
      return sum / (endY - rows[0]);
    }, .29);
  const first = columns.find(x => Math.abs(x - header.left) < range * .034) ?? header.left;
  const last = columns.findLast(x => Math.abs(x - header.right) < range * .034) ?? header.right;
  if (last - first < range * .9) return null;
  const predicted = Array.from({ length: 8 }, (_, position) => Math.round(first + (last - first) * position / 7));
  if (predicted.filter(x => columns.some(known => Math.abs(known - x) <= range * .02)).length < 4) return null;
  return { header, rows, columns: predicted };
}

function findMonthGrids(canvas) {
  const pixels = gridPixels(canvas);
  return headerCandidates(pixels).map(header => monthGeometry(header, pixels)).filter(Boolean);
}

function cropGrid(canvas, x, y, width, height, scale = 1) {
  const cropped = node('canvas');
  cropped.width = Math.max(1, Math.round(width * scale));
  cropped.height = Math.max(1, Math.round(height * scale));
  cropped.getContext('2d').drawImage(canvas, x, y, width, height, 0, 0, cropped.width, cropped.height);
  return cropped;
}

function thresholdGrid(canvas, choose) {
  const context = canvas.getContext('2d');
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const shade = choose(image.data[i], image.data[i + 1], image.data[i + 2]);
    image.data[i] = shade;
    image.data[i + 1] = shade;
    image.data[i + 2] = shade;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function stackGridCrops(crops) {
  const sheet = node('canvas');
  const margin = 15;
  sheet.width = Math.max(...crops.map(crop => crop.width)) + margin * 2;
  sheet.height = crops.reduce((height, crop) => height + crop.height + margin, margin);
  const context = sheet.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, sheet.width, sheet.height);
  let y = margin;
  const ranges = crops.map(crop => {
    const start = y;
    context.drawImage(crop, margin, y);
    y += crop.height + margin;
    return [start, start + crop.height];
  });
  return { sheet, ranges };
}

async function readGridCrops(worker, crops, minimumConfidence = 0) {
  if (!crops.length) return [];
  const { sheet, ranges } = stackGridCrops(crops);
  const { data } = await worker.recognize(sheet, {}, { blocks: true });
  const lines = (data.blocks ?? []).flatMap(block => block.paragraphs.flatMap(paragraph =>
    paragraph.lines.filter(line => line.confidence >= minimumConfidence)));
  return ranges.map(([top, bottom]) => lines.filter(line => (line.bbox.y0 + line.bbox.y1) / 2 >= top &&
    (line.bbox.y0 + line.bbox.y1) / 2 <= bottom).sort((a, b) => a.bbox.y0 - b.bbox.y0).map(line => line.text.trim()).join(' '));
}

function headerTextCrop(canvas, grid) {
  const { left, right, top, bottom } = grid.header;
  return thresholdGrid(cropGrid(canvas, left, top + 2, right - left, bottom - top - 3, 2.2),
    (r, g, b) => Math.max(r, g, b) < 112 ? 0 : 255);
}

function headerMonth(text) {
  const word = text.match(numberedMonths);
  if (word) return monthNumbers.get(word[1].toLowerCase());
  const numbers = [...text.matchAll(/\b(0?[1-9]|1[0-2])\b/g)];
  return numbers.length === 1 ? Number(numbers[0][1]) : null;
}

function headerNumberCrop(canvas, grid) {
  const { left, right, top, bottom } = grid.header;
  const width = right - left;
  return thresholdGrid(cropGrid(canvas, left + width * .39, top - 1, width * .27, bottom - top + 3, 2.5),
    (r, g, b) => Math.min(r, g, b) > 168 ? 0 : 255);
}

function firstDayColumn(grid, pixels, fallback) {
  const { data, width } = pixels;
  const top = grid.rows[0];
  const bottom = grid.rows[1];
  const height = bottom - top;
  for (let column = 0; column < 7; column += 1) {
    const left = grid.columns[column];
    const span = grid.columns[column + 1] - left;
    let marked = 0;
    for (let y = Math.ceil(top + height * .18); y < top + height * .77; y += 1) {
      for (let x = Math.ceil(left + span * .17); x < left + span * .82; x += 1) {
        const i = (y * width + x) * 4;
        if (Math.min(data[i], data[i + 1], data[i + 2]) < 115) marked += 1;
      }
    }
    if (marked / (height * span) > .035) return column;
  }
  return fallback;
}

function monthDays(grid, month, year, pixels) {
  const numberOfDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const expectedIndex = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const printedIndex = pixels ? firstDayColumn(grid, pixels, expectedIndex) : expectedIndex;
  const capacity = (grid.rows.length - 1) * 7;
  const mondayIndex = printedIndex + numberOfDays <= capacity ? printedIndex : expectedIndex;
  if (mondayIndex + numberOfDays > capacity) return [];
  return Array.from({ length: numberOfDays }, (_, index) => {
    const slot = index + mondayIndex;
    const row = Math.floor(slot / 7);
    const column = slot % 7;
    return {
      date: isoDate(year, month, index + 1),
      left: grid.columns[column], right: grid.columns[column + 1],
      top: grid.rows[row], bottom: grid.rows[row + 1],
    };
  });
}

function colorMatches(pixels, cell) {
  const { data, width } = pixels;
  const palettes = raceCategories.filter(category => category.rgb);
  const counts = new Map();
  let total = 0;
  let stripes = 0;
  let dark = 0;
  const margin = Math.max(2, Math.round((cell.right - cell.left) * .075));
  for (let y = cell.top + margin; y < cell.bottom - margin; y += 1) {
    let previousStripe = '';
    let changes = 0;
    for (let x = cell.left + margin; x < cell.right - margin; x += 1) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      total += 1;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max < 100) dark += 1;
      let best;
      let distance = Infinity;
      if (max - min >= 30 && max >= 100) {
        for (const category of palettes) {
          const [red, green, blue] = category.rgb;
          const squared = (r - red) ** 2 + (g - green) ** 2 + (b - blue) ** 2;
          if (squared <= category.radius ** 2 && squared < distance) {
            distance = squared;
            best = category.id;
          }
        }
      }
      if (best) counts.set(best, (counts.get(best) ?? 0) + 1);
      const stripe = max < 100 ? 'black' : best === 'pump-track' ? 'yellow' : '';
      if (stripe) {
        if (previousStripe && stripe !== previousStripe) changes += 1;
        previousStripe = stripe;
      }
    }
    if (changes >= 2) stripes += 1;
  }
  const pump = dark / total >= .13 && stripes >= Math.max(1, (cell.bottom - cell.top) * .07);
  return palettes.filter(category => (counts.get(category.id) ?? 0) / total >=
    (category.id === 'pump-track' ? .075 : .13) && (category.id !== 'pump-track' || pump)).map(category => category.id);
}

function groupColoredDays(canvas, grids) {
  const dayGroups = new Map();
  const pixels = gridPixels(canvas);
  for (const { grid, month, year } of grids) {
    for (const cell of monthDays(grid, month, year, pixels)) {
      const categories = colorMatches(pixels, cell);
      for (const category of categories) {
        if (!dayGroups.has(category)) dayGroups.set(category, new Map());
        dayGroups.get(category).set(cell.date, { ...cell, mixed: categories.length > 1 });
      }
    }
  }
  const grouped = [];
  for (const [category, days] of dayGroups) {
    let current;
    for (const day of [...days.values()].sort((a, b) => a.date.localeCompare(b.date))) {
      if (!current || offsetDate(current.end, 1) !== day.date) {
        current = { category, start: day.date, end: day.date, cells: [], mixed: false };
        grouped.push(current);
      }
      current.end = day.date;
      current.mixed ||= day.mixed;
      current.cells.push(day);
    }
  }
  return grouped.sort((a, b) => a.start.localeCompare(b.start) || a.category.localeCompare(b.category)).slice(0, 160);
}

function labelBand(pixels, box, category) {
  const { data, width } = pixels;
  const palette = categoryById.get(category);
  const [red, green, blue] = palette.rgb;
  const first = box.top + 1;
  const height = box.bottom - box.top;
  const threshold = (box.right - box.left) * .20;
  const counts = [];
  for (let y = first; y < box.bottom - 1; y += 1) {
    let matching = 0;
    for (let x = box.left + 2; x < box.right - 2; x += 2) {
      const i = (y * width + x) * 4;
      if ((data[i] - red) ** 2 + (data[i + 1] - green) ** 2 + (data[i + 2] - blue) ** 2 < palette.radius ** 2) matching += 2;
    }
    counts.push(matching >= threshold);
  }
  const start = counts.findIndex((match, i) => match && counts[i + 1] && counts[i + 2]);
  if (start < 0) return null;
  return { top: first + Math.max(0, start - 1), height: Math.max(6, Math.round(height * .24)) };
}

function gridLabelCrops(canvas, event, pixels) {
  const lines = [];
  for (const cell of event.cells) {
    const last = lines.at(-1);
    if (last && last.top === cell.top && last.right === cell.left) last.right = cell.right;
    else lines.push({ ...cell });
  }
  const labels = [];
  for (const line of lines.slice(0, 3)) {
    const width = line.right - line.left - 4;
    const height = line.bottom - line.top;
    const band = labelBand(pixels, line, event.category) ?? { top: line.top + 1, height: height * .24 };
    const bright = (r, g, b) => Math.min(r, g, b) > 157 && Math.max(r, g, b) - Math.min(r, g, b) < 79 ? 0 : 255;
    const dark = (r, g, b) => Math.max(r, g, b) < 124 ? 0 : 255;
    labels.push(thresholdGrid(cropGrid(canvas, line.left + 2, band.top, width, band.height, 4), bright));
    if (event.category !== 'pump-track') {
      labels.push(thresholdGrid(cropGrid(canvas, line.left + 2, band.top, width, band.height, 4), dark));
    }
    if (band.top - line.top > height * .39) {
      labels.push(thresholdGrid(cropGrid(canvas, line.left + 2, line.bottom - height * .22, width, height * .2, 4), bright));
    }
  }
  return labels;
}

function gridPreview(canvas, cells) {
  const crops = cells.slice(0, 7).map(cell => cropGrid(canvas, cell.left, cell.top,
    cell.right - cell.left, cell.bottom - cell.top, 1.8));
  const preview = node('canvas');
  preview.width = crops.reduce((width, crop) => width + crop.width + 2, 0);
  preview.height = Math.max(...crops.map(crop => crop.height));
  let x = 0;
  for (const crop of crops) {
    preview.getContext('2d').drawImage(crop, x, 0);
    x += crop.width + 2;
  }
  return preview.toDataURL('image/png');
}

function cleanGridName(text) {
  return text.toUpperCase().replace(/[^\p{L}\s-]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

async function readGridCalendar(canvas, worker, fallbackYear, onProgress = () => {}) {
  const candidates = findMonthGrids(canvas);
  if (!candidates.length) return { rows: [], months: 0 };
  onProgress(t('Разчитам месеците и цветните клетки…'));
  const headers = await readGridCrops(worker, candidates.map(grid => headerTextCrop(canvas, grid)));
  const digits = await readGridCrops(worker, candidates.map(grid => headerNumberCrop(canvas, grid)));
  const pixels = gridPixels(canvas);
  const grids = candidates.map((grid, index) => {
    const text = headers[index];
    return { grid, month: headerMonth(text) ?? headerMonth(digits[index]), year: Number(text.match(/\b(?:19|20|21)\d{2}\b/)?.[0] ?? fallbackYear) };
  }).filter(item => item.month && monthDays(item.grid, item.month, item.year, pixels).length);
  const grouped = groupColoredDays(canvas, grids);
  if (!grouped.length) return { rows: [], months: grids.length };
  onProgress(t('Разчитам надписите върху цветните клетки…'));
  const crops = grouped.map(event => gridLabelCrops(canvas, event, pixels));
  const all = crops.flat();
  const names = [];
  for (let i = 0; i < all.length; i += 30) {
    names.push(...await readGridCrops(worker, all.slice(i, i + 30), 42));
  }
  let cursor = 0;
  const rows = grouped.map((event, index) => {
    const guesses = names.slice(cursor, cursor + crops[index].length).map(cleanGridName)
      .filter(name => /^\p{Script=Cyrillic}{3,}(?:[ -]\p{Script=Cyrillic}{2,})*$/u.test(name));
    cursor += crops[index].length;
    const location = guesses[0] ?? '';
    const label = categoryById.get(event.category).label;
    return { ...event, location, name: location ? label + ' · ' + location : label,
      end: event.end === event.start ? '' : event.end, preview: gridPreview(canvas, event.cells) };
  });
  return { rows, months: grids.length };
}
