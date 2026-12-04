'use strict';

const raceForm = byId('race-form');
const issueForm = byId('issue-form');
const scanForm = byId('scan-form');
const journalRemove = byId('journal-remove');
let editingRace;
let editingIssue;
let journalToRemove;
let scanDraft = [];
let ocrLibrary;
let scanning = false;
let scanGrid = false;

function requiredText(value, limit) {
  const text = textValue(value, limit).trim();
  if (!text) throw new Error('Empty field');
  return text;
}

function journalId(value) {
  if (typeof value !== 'string' || !/^[\w-]{1,100}$/.test(value)) throw new Error('Invalid identifier');
  return value;
}

function reminderDays(value) {
  const amount = Number(value);
  if (!Number.isInteger(amount) || amount < 1 || amount > 60) throw new Error('Invalid reminder');
  return amount;
}

function normalizeRace(race) {
  if (!race || !validDate(race.start) ||
      (race.end !== '' && (!validDate(race.end) || race.end < race.start))) throw new Error('Invalid race date');
  return {
    id: journalId(race.id),
    name: requiredText(race.name, 100),
    start: race.start, end: race.end,
    location: textValue(race.location, 100).trim(), trail: textValue(race.trail, 100).trim(),
    bike: textValue(race.bike, 100).trim(),
    category: categoryById.has(race.category) ? race.category : '',
    sourceKey: textValue(race.sourceKey ?? '', 100),
    checkDays: reminderDays(race.checkDays), serviceDays: reminderDays(race.serviceDays),
    checked: race.checked === true, serviced: race.serviced === true,
  };
}

function normalizeIssue(issue) {
  if (!issue || !validDate(issue.date) || !['open', 'resolved'].includes(issue.status)) throw new Error('Invalid issue');
  return {
    id: journalId(issue.id), name: requiredText(issue.name, 100), bike: requiredText(issue.bike, 100),
    date: issue.date, notes: textValue(issue.notes, 2000).trim(), status: issue.status,
  };
}

function normalizeJournal(items, normalize) {
  if (!Array.isArray(items) || items.length > maxRecords) throw new Error('Invalid journal');
  const result = items.map(normalize);
  if (new Set(result.map(item => item.id)).size !== result.length) throw new Error('Duplicate journal identifiers');
  return result;
}

function setJournalEntry(collection, entry) {
  updateWorkspace(workspace => ({
    ...workspace,
    [collection]: [entry, ...workspace[collection].filter(item => item.id !== entry.id)],
  }));
}

function currentItem(collection, id) {
  return readWorkspace()[collection].find(item => item.id === id);
}

function selectView(button) {
  for (const other of document.querySelectorAll('.sections button')) {
    other.setAttribute('aria-pressed', String(other === button));
    byId(other.getAttribute('aria-controls')).hidden = other !== button;
  }
}

function emptyJournal(title, description) {
  const box = node('div', undefined, 'empty');
  box.append(node('h3', title), node('p', description));
  return box;
}

function requestRemoval(collection, entry) {
  journalToRemove = { collection, id: entry.id };
  byId('journal-remove-message').textContent = t('Да изтрия ли записа „') + entry.name + t('“?');
  journalRemove.returnValue = 'cancel';
  journalRemove.showModal();
}

function raceDateLabel(race) {
  return race.end && race.end !== race.start
    ? dateLabel(race.start) + ' – ' + dateLabel(race.end) : dateLabel(race.start);
}

function raceTasks(race) {
  return [
    { key: 'checked', title: t('Преглед на колелото'), date: offsetDate(race.start, -race.checkDays), done: race.checked },
    { key: 'serviced', title: t('Сервиз на окачването'), date: offsetDate(race.end || race.start, race.serviceDays), done: race.serviced },
  ];
}

function raceCard(race, today) {
  const card = node('article', undefined, 'journal-card');
  const head = node('header', undefined, 'journal-heading');
  const date = node('p', raceDateLabel(race), 'journal-date');
  head.append(date, node('h3', race.name));
  const metadata = [race.category && categoryById.get(race.category)?.label, race.bike,
    [race.location, race.trail].filter(Boolean).join(' / ')].filter(Boolean);
  if (metadata.length) head.append(node('p', metadata.join(' · '), 'metadata'));
  const tasks = node('ul', undefined, 'race-tasks');
  for (const task of raceTasks(race)) {
    const row = node('li');
    const toggle = node('input');
    toggle.type = 'checkbox';
    toggle.checked = task.done;
    const label = node('label');
    label.append(toggle, node('span', task.title));
    const overdue = !task.done && task.date <= today;
    const due = node('span', dateLabel(task.date), overdue ? 'due-date due-now' : 'due-date');
    if (overdue) due.prepend(node('strong', task.date < today ? t('Просрочен срок · ') : t('Днес · ')));
    toggle.addEventListener('change', () => {
      try {
        const latest = currentItem('races', race.id);
        if (latest) setJournalEntry('races', { ...latest, [task.key]: toggle.checked });
      } catch {
        toggle.checked = task.done;
        notify(t('Промяната не бе запазена.'));
      }
    });
    row.append(label, due);
    tasks.append(row);
  }
  const controls = node('div', undefined, 'card-actions');
  controls.append(action(t('Създай настройка'), () => {
    selectView(document.querySelector('[aria-controls="setups-view"]'));
    openEditor();
    form.elements.raceId.value = race.id;
    fillSetupFromRace(race);
  }), action(t('Редактирай'), () => openRace(race)), action(t('Изтрий'), () => requestRemoval('races', race)));
  card.append(head, tasks, controls);
  return card;
}

function issueCard(issue) {
  const card = node('article', undefined, 'journal-card');
  const head = node('header', undefined, 'journal-heading');
  head.append(node('h3', issue.name), node('p', issue.bike + ' · ' + dateLabel(issue.date), 'metadata'),
    node('p', issue.status === 'open' ? t('Отворен') : t('Отстранен'), issue.status === 'open' ? 'journal-status due-now' : 'journal-status'));
  const controls = node('div', undefined, 'card-actions');
  const next = issue.status === 'open' ? 'resolved' : 'open';
  controls.append(action(next === 'resolved' ? t('Отбележи като отстранен') : t('Отвори отново'), () => {
    try {
      const latest = currentItem('issues', issue.id);
      if (latest) setJournalEntry('issues', { ...latest, status: next });
      notify(next === 'resolved' ? t('Проблемът е отбелязан като отстранен.') : t('Проблемът е отворен отново.'));
    } catch {
      notify(t('Промяната не бе запазена.'));
    }
  }), action(t('Редактирай'), () => openIssue(issue)), action(t('Изтрий'), () => requestRemoval('issues', issue)));
  card.append(head);
  if (issue.notes) card.append(node('p', issue.notes, 'issue-notes'));
  card.append(controls);
  return card;
}

function renderJournal() {
  let workspace;
  try { workspace = readWorkspace(); } catch { return; }
  const today = todayDate();
  const byStart = (a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name, localeTag);
  const upcoming = workspace.races.filter(race => (race.end || race.start) >= today).sort(byStart);
  const past = workspace.races.filter(race => (race.end || race.start) < today).sort((a, b) => byStart(b, a));
  const sections = [];
  if (upcoming.length) sections.push(node('h3', t('Предстоящи'), 'journal-group'), ...upcoming.map(race => raceCard(race, today)));
  if (past.length) sections.push(node('h3', t('Минали'), 'journal-group'), ...past.map(race => raceCard(race, today)));
  if (!sections.length) sections.push(emptyJournal(t('Още няма състезания'), t('Добави състезание ръчно или извлечи датите от снимка.')));
  byId('race-list').replaceChildren(...sections);
  byId('export-calendar').disabled = workspace.races.length === 0;
  const selectedStatus = byId('issue-filter').value;
  const visible = workspace.issues.filter(issue => selectedStatus === 'all' || issue.status === selectedStatus)
    .sort((a, b) => b.date.localeCompare(a.date));
  byId('issue-list').replaceChildren(...(visible.length ? visible.map(issueCard) :
    [emptyJournal(t('Няма проблеми в този изглед'), t('Избери друг филтър или добави нов запис.'))]));
  const raceSelect = byId('setup-race');
  const selectedRace = raceSelect.value;
  raceSelect.replaceChildren(new Option(t('Без състезание'), ''), ...[...upcoming, ...past]
    .map(race => new Option(race.name + ' · ' + dateLabel(race.start), race.id)));
  raceSelect.value = [...raceSelect.options].some(option => option.value === selectedRace) ? selectedRace : '';
  const bikes = new Set([...workspace.records, ...workspace.races, ...workspace.issues].map(item => item.bike).filter(Boolean));
  byId('known-bikes').replaceChildren(...Array.from(bikes).sort((a, b) => a.localeCompare(b, localeTag)).map(bike => new Option(bike, bike)));
  byId('export').disabled = !(workspace.records.length || workspace.races.length || workspace.issues.length);
}

function openRace(race) {
  editingRace = race?.id;
  raceForm.reset();
  byId('race-error').textContent = '';
  byId('race-editor-heading').textContent = race ? t('Редактиране на състезание') : t('Ново състезание');
  if (race) {
    for (const key of ['name', 'start', 'end', 'location', 'trail', 'bike', 'category', 'checkDays', 'serviceDays']) {
      raceForm.elements[key].value = race[key] ?? '';
    }
  } else {
    raceForm.elements.start.value = todayDate();
  }
  byId('race-editor').showModal();
}

function openIssue(issue) {
  editingIssue = issue?.id;
  issueForm.reset();
  byId('issue-error').textContent = '';
  byId('issue-editor-heading').textContent = issue ? t('Редактиране на проблем') : t('Нов проблем');
  if (issue) {
    for (const key of ['name', 'bike', 'date', 'notes', 'status']) issueForm.elements[key].value = issue[key];
  } else {
    issueForm.elements.date.value = todayDate();
  }
  byId('issue-editor').showModal();
}

function fillSetupFromRace(race) {
  if (!race) return;
  for (const key of ['bike', 'location', 'trail']) {
    if (!form.elements[key].value.trim()) form.elements[key].value = race[key];
  }
}

function calendarText(value) {
  return value.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
}

function foldCalendarLine(line) {
  const encoder = new TextEncoder();
  let bytes = 0;
  let result = '';
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      result += '\r\n ';
      bytes = 1;
    }
    result += char;
    bytes += size;
  }
  return result;
}

function exportRaceCalendar() {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Custom DH Tracker//Race Calendar//BG', 'CALSCALE:GREGORIAN'];
  const compact = date => date.replaceAll('-', '');
  const today = todayDate();
  for (const race of readWorkspace().races) {
    const last = race.end || race.start;
    const place = [race.location, race.trail].filter(Boolean).join(' / ');
    if (last >= today) {
      lines.push('BEGIN:VEVENT', 'UID:' + race.id + '-race@dh-setup-tracker', 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + compact(race.start), 'DTEND;VALUE=DATE:' + compact(offsetDate(last, 1)),
        'SUMMARY:' + calendarText(race.name), 'LOCATION:' + calendarText(place), 'END:VEVENT');
    }
    for (const task of raceTasks(race).filter(item => !item.done && item.date >= today)) {
      const summary = calendarText(task.title + ': ' + race.name);
      lines.push('BEGIN:VEVENT', 'UID:' + race.id + '-' + task.key + '@dh-setup-tracker', 'DTSTAMP:' + stamp,
        'DTSTART:' + compact(task.date) + 'T090000', 'DTEND:' + compact(task.date) + 'T091500',
        'SUMMARY:' + summary, 'DESCRIPTION:' + calendarText([race.bike, place].filter(Boolean).join(' · ')),
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', 'DESCRIPTION:' + summary,
        'END:VALARM', 'END:VEVENT');
    }
  }
  if (lines.length === 4) {
    notify(t('Няма предстоящи дати за експорт.'));
    return;
  }
  lines.push('END:VCALENDAR');
  downloadFile(lines.map(foldCalendarLine).join('\r\n') + '\r\n', 'text/calendar;charset=utf-8', t('dh-състезания.ics'));
}

function raceFormEntry(formElement) {
  return Object.fromEntries([...new FormData(formElement)].map(([key, value]) => [key, value.trim()]));
}

raceForm.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const previous = editingRace ? currentItem('races', editingRace) : null;
    const record = normalizeRace({ ...previous, ...raceFormEntry(raceForm), id: editingRace ?? crypto.randomUUID() });
    setJournalEntry('races', record);
    byId('race-editor').close();
    notify(t('Състезанието е запазено.'));
  } catch {
    byId('race-error').textContent = t('Провери името, датите и дните за напомняне. Последният ден трябва да е на или след началната дата.');
  }
});

issueForm.addEventListener('submit', event => {
  event.preventDefault();
  try {
    setJournalEntry('issues', normalizeIssue({ ...raceFormEntry(issueForm), id: editingIssue ?? crypto.randomUUID() }));
    byId('issue-editor').close();
    notify(t('Проблемът е запазен.'));
  } catch {
    byId('issue-error').textContent = t('Провери името на проблема, колелото и датата.');
  }
});

journalRemove.addEventListener('close', () => {
  if (journalRemove.returnValue !== 'delete' || !journalToRemove) return;
  const { collection, id } = journalToRemove;
  try {
    updateWorkspace(workspace => ({
      ...workspace,
      records: collection === 'races' ? workspace.records.map(record => record.raceId === id ?
        { ...record, raceId: '' } : record) : workspace.records,
      [collection]: workspace[collection].filter(item => item.id !== id),
    }));
    notify(t('Записът е изтрит.'));
  } catch {
    notify(t('Промяната не бе запазена.'));
  }
});

function importDraft(label, field, value, type = 'text') {
  const wrapper = node('label', label);
  const input = node('input');
  input.name = field;
  input.type = type;
  input.value = value || '';
  if (type === 'text') input.maxLength = 100;
  wrapper.append(input);
  return wrapper;
}

function parseDraft() {
  const season = byId('scan-year');
  if (!season.reportValidity()) return;
  showDraft(parseCalendarPhoto(byId('scan-raw').value, season.value));
}

function showDraft(draftRows, grid = false) {
  scanGrid = grid;
  scanDraft = draftRows;
  const cards = scanDraft.map((draft, index) => {
    const fields = node('fieldset', undefined, 'fields scan-entry');
    fields.dataset.index = index;
    fields.dataset.category = draft.category ?? '';
    const category = categoryById.get(fields.dataset.category);
    const include = node('label', undefined, 'check wide');
    const checkbox = node('input');
    checkbox.type = 'checkbox';
    checkbox.name = 'include';
    checkbox.checked = true;
    include.append(checkbox, node('span', t('Импортирай този запис')));
    fields.append(node('legend', grid ? category.label + ' · ' + raceDateLabel(draft) : t('Състезание ') + (index + 1)), include,
      importDraft('Име на състезанието', 'name', draft.name),
      importDraft('Локация', 'location', draft.location),
      importDraft('Начална дата', 'start', draft.start, 'date'),
      importDraft('Последен ден (по избор)', 'end', draft.end, 'date'),
      importDraft('Точно трасе', 'trail', ''));
    if (draft.preview) {
      if (draft.mixed) fields.append(node('p', t('Клетките съдържат повече от една категория.'), 'helper wide'));
      const preview = node('img', undefined, 'scan-preview wide');
      preview.src = draft.preview;
      preview.alt = t('Клетките на състезанието от снимката');
      fields.append(preview);
    }
    return fields;
  });
  byId('scan-results').replaceChildren(...cards);
  const counts = new Map();
  for (const draft of draftRows) counts.set(draft.category, (counts.get(draft.category) ?? 0) + 1);
  byId('scan-categories').hidden = !grid || !cards.length;
  byId('scan-category-list').replaceChildren(...raceCategories.filter(category => grid && counts.has(category.id))
    .map(category => {
      const label = node('label', undefined, 'check category-option');
      const input = node('input');
      input.type = 'checkbox';
      input.value = category.id;
      const swatch = node('span', undefined, 'category-swatch');
      swatch.dataset.color = category.id;
      swatch.setAttribute('aria-hidden', 'true');
      label.append(input, swatch, node('span', category.label + ' (' + counts.get(category.id) + ')'));
      return label;
    }));
  byId('scan-status').textContent = cards.length ? grid ?
    t('Разпознати състезания: ') + cards.length + t('. Избери категории. Сравни надписите с изрезките от снимката.') :
    t('Разпознати дати: ') + cards.length + t('. Прегледай предложенията.') :
    t('Няма разпознати дати. Поправи текста или добави състезание ръчно.');
  byId('scan-text').hidden = grid;
  byId('scan-text').open = !cards.length;
  filterScanDraft();
}

function filterScanDraft() {
  const enabled = new Set([...byId('scan-category-list').querySelectorAll('input:checked')].map(input => input.value));
  const cards = [...scanForm.querySelectorAll('.scan-entry')];
  for (const card of cards) card.hidden = scanGrid && !enabled.has(card.dataset.category);
  const chosen = cards.filter(card => !card.hidden && card.querySelector('[name=include]').checked).length;
  byId('scan-count').textContent = cards.length ? t('Избрани за импорт: ') + chosen : '';
  byId('save-scanned').disabled = scanning || !chosen;
}

function raceSignature(race) {
  return JSON.stringify([race.category, race.start, race.end || race.start, race.name.toLocaleLowerCase('bg'),
    race.location.toLocaleLowerCase('bg'), race.trail.toLocaleLowerCase('bg')]);
}

scanForm.addEventListener('submit', event => {
  event.preventDefault();
  const selectedDrafts = [...scanForm.querySelectorAll('.scan-entry')].filter(row => !row.hidden && row.querySelector('[name=include]').checked);
  if (!selectedDrafts.length) {
    byId('scan-status').textContent = t('Избери поне едно състезание.');
    return;
  }
  try {
    const additions = selectedDrafts.map(row => {
      const fields = Object.fromEntries([...row.querySelectorAll('input:not([type=checkbox])')].map(input => [input.name, input.value.trim()]));
      const draft = scanDraft[Number(row.dataset.index)];
      const sourceKey = scanGrid ? ['grid', draft.category, draft.start, draft.end || draft.start].join(':') : '';
      return normalizeRace({ ...fields, category: row.dataset.category, sourceKey,
        id: crypto.randomUUID(), bike: '', checkDays: 3, serviceDays: 1 });
    });
    let count = 0;
    updateWorkspace(workspace => {
      const known = new Set(workspace.races.map(raceSignature));
      const sources = new Set(workspace.races.map(race => race.sourceKey).filter(Boolean));
      const fresh = additions.filter(race => {
        const signature = raceSignature(race);
        if (known.has(signature) || sources.has(race.sourceKey)) return false;
        known.add(signature);
        if (race.sourceKey) sources.add(race.sourceKey);
        return true;
      });
      count = fresh.length;
      return { ...workspace, races: [...workspace.races, ...fresh] };
    });
    byId('scan-editor').close();
    notify(count ? t('Добавени състезания: ') + count + '.' : t('Избраните състезания вече са запазени.'));
  } catch {
    byId('scan-status').textContent = t('Провери имената и датите на избраните състезания.');
  }
});

function loadOCR() {
  if (!ocrLibrary) {
    ocrLibrary = new Promise((resolve, reject) => {
      const script = node('script');
      script.src = './ocr-main.js';
      script.onload = () => resolve(window.Tesseract);
      script.onerror = () => {
        script.remove();
        ocrLibrary = undefined;
        reject(new Error('OCR library unavailable'));
      };
      document.head.append(script);
    });
  }
  return ocrLibrary;
}

async function preparePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 2600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = node('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function scanPhoto(file) {
  if (!file || scanning) return;
  const status = byId('scan-status');
  if (file.size > 24_000_000) {
    status.textContent = t('Снимката е твърде голяма. Избери файл до 24 MB.');
    return;
  }
  scanning = true;
  scanDraft = [];
  byId('scan-results').replaceChildren();
  byId('scan-category-list').replaceChildren();
  byId('scan-categories').hidden = true;
  byId('scan-count').textContent = '';
  byId('scan-raw').value = '';
  byId('scan-text').hidden = false;
  byId('scan-file').disabled = true;
  byId('scan-parse').disabled = true;
  byId('save-scanned').disabled = true;
  status.textContent = t('Подготвям разпознаването…');
  let worker;
  try {
    const image = await preparePhoto(file);
    const ocr = await loadOCR();
    worker = await ocr.createWorker('bul+eng', 1, {
      workerPath: './ocr-worker.js',
      workerBlobURL: false,
      corePath: new URL('./ocr-core.wasm.js', document.baseURI).href,
      langPath: new URL('./', document.baseURI).href,
      logger: message => {
        if (message.status === 'recognizing text') status.textContent = t('Разпознавам текст… ') + Math.round(message.progress * 100) + '%';
      },
    });
    await worker.setParameters({ tessedit_pageseg_mode: ocr.PSM.SPARSE_TEXT });
    const calendar = await readGridCalendar(image, worker, byId('scan-year').value, message => { status.textContent = message; });
    if (calendar.rows.length) {
      showDraft(calendar.rows, true);
      return;
    }
    const { data } = await worker.recognize(image);
    byId('scan-raw').value = data.text;
    parseDraft();
  } catch {
    status.textContent = t('Снимката не можа да се разпознае. Пробвай с по-четлив JPG или PNG, или въведи датите ръчно.');
  } finally {
    scanning = false;
    byId('scan-file').disabled = false;
    byId('scan-parse').disabled = false;
    filterScanDraft();
    if (worker) await worker.terminate().catch(() => {});
  }
}

document.querySelectorAll('.sections button').forEach(button => button.addEventListener('click', () => selectView(button)));
byId('new-race').addEventListener('click', () => openRace());
byId('new-issue').addEventListener('click', () => openIssue());
byId('issue-filter').addEventListener('change', renderJournal);
byId('setup-race').addEventListener('change', event => fillSetupFromRace(currentItem('races', event.target.value)));
byId('export-calendar').addEventListener('click', exportRaceCalendar);
byId('scan-year').value = todayDate().slice(0, 4);
byId('scan-calendar').addEventListener('click', () => byId('scan-editor').showModal());
byId('scan-parse').addEventListener('click', parseDraft);
byId('scan-category-list').addEventListener('change', filterScanDraft);
byId('scan-results').addEventListener('change', filterScanDraft);
for (const [id, checked] of [['scan-select-all', true], ['scan-select-none', false]]) {
  byId(id).addEventListener('click', () => {
    for (const input of byId('scan-category-list').querySelectorAll('input')) input.checked = checked;
    filterScanDraft();
  });
}
byId('scan-year').addEventListener('change', () => {
  if (byId('scan-raw').value.trim() && !scanning) parseDraft();
});
byId('scan-file').addEventListener('change', event => {
  const file = event.target.files[0];
  event.target.value = '';
  void scanPhoto(file);
});
window.addEventListener('journalchange', renderJournal);
window.addEventListener('focus', renderJournal);
byId('race-category').replaceChildren(...raceCategories.map(category => new Option(category.label, category.id)));
renderJournal();
try {
  const previous = sessionStorage.getItem(viewAfterLanguageChange);
  sessionStorage.removeItem(viewAfterLanguageChange);
  const section = [...document.querySelectorAll('.sections button')].find(button => button.getAttribute('aria-controls') === previous);
  if (section) selectView(section);
} catch { /* Leave the default section visible if session storage is disabled. */ }
