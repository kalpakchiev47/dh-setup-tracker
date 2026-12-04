'use strict';

const byId = id => document.getElementById(id);
const storageKey = 'dh-setup-tracker.records.v1';
const workspaceKey = 'dh-setup-tracker.workspace.v2';
const backupFormat = 'dh-setup-tracker';
const groups = [
  { key: 'fork', label: t('Вилка') },
  { key: 'shock', label: t('Заден амортисьор') },
];
const suspensionFields = [
  { key: 'model', label: t('Модел'), length: 100 },
  { key: 'pressure', label: t('Налягане (psi)'), max: 1000, step: 0.1 },
  { key: 'spring', label: t('Пружина (lb/in)'), max: 2000, step: 1 },
  { key: 'sag', label: t('Провисване (sag, %)'), max: 100, step: 0.1 },
  { key: 'rebound', label: t('Отскок (клика)'), max: 99, step: 1 },
  { key: 'lowRebound', label: t('Бавен отскок LSR (клика)'), max: 99, step: 1 },
  { key: 'highRebound', label: t('Бърз отскок HSR (клика)'), max: 99, step: 1 },
  { key: 'compression', label: t('Компресия (клика)'), max: 99, step: 1 },
  { key: 'lowCompression', label: t('Бавна компресия LSC (клика)'), max: 99, step: 1 },
  { key: 'highCompression', label: t('Бърза компресия HSC (клика)'), max: 99, step: 1 },
  { key: 'tokens', label: t('Токени (брой)'), max: 30, step: 1 },
];
const identityFields = { name: 80, bike: 100, location: 100, trail: 100, raceId: 100, notes: 2000 };
const maxRecords = 5000;
const selected = new Set();
const editDialog = byId('editor');
const form = byId('setup-form');
const removeDialog = byId('remove-dialog');
const dateFormat = new Intl.DateTimeFormat(localeTag, { dateStyle: 'medium' });
let noticeTimer;
let records = [];
let editingId;
let removingId;

function node(tag, label, className) {
  const element = document.createElement(tag);
  if (label !== undefined) element.textContent = label;
  if (className) element.className = className;
  return element;
}

function textValue(value, limit) {
  if (typeof value !== 'string' || value.length > limit) throw new Error('Invalid text');
  return value;
}

function normalizeReading(value, field) {
  if (value === '' || value === undefined) return '';
  if (field.length) return textValue(value, field.length);
  if (typeof value !== 'string' || value.length > 10 || !/^\d+(?:\.\d)?$/.test(value)) {
    throw new Error('Invalid reading');
  }
  const amount = Number(value);
  if (amount > field.max || (field.step === 1 && !Number.isInteger(amount))) {
    throw new Error('Out of range');
  }
  return String(amount);
}

function normalizeRecord(record) {
  if (!record || typeof record !== 'object' ||
      typeof record.id !== 'string' || !/^[\w-]{1,100}$/.test(record.id) ||
      typeof record.updatedAt !== 'string' || !Number.isFinite(Date.parse(record.updatedAt))) {
    throw new Error('Invalid record');
  }
  const result = { id: record.id, updatedAt: new Date(record.updatedAt).toISOString() };
  for (const [field, length] of Object.entries(identityFields)) {
    result[field] = textValue(record[field] ?? '', length);
  }
  if (!result.name.trim()) throw new Error('Missing name');
  for (const { key } of groups) {
    const readings = record[key];
    if (!readings || typeof readings !== 'object' || Array.isArray(readings)) throw new Error('Invalid readings');
    result[key] = Object.fromEntries(suspensionFields.map(field => [
      field.key, normalizeReading(readings[field.key], field),
    ]));
  }
  return result;
}

function normalizeRecords(items) {
  if (!Array.isArray(items) || items.length > maxRecords) throw new Error('Invalid records');
  const normalized = items.map(normalizeRecord);
  if (new Set(normalized.map(record => record.id)).size !== normalized.length) {
    throw new Error('Duplicate identifiers');
  }
  return normalized;
}

function readRecords() {
  return readWorkspace().records;
}

function readWorkspace() {
  const saved = localStorage.getItem(workspaceKey);
  const data = saved ? JSON.parse(saved) : { records: JSON.parse(localStorage.getItem(storageKey) ?? '[]'), races: [], issues: [] };
  return { records: normalizeRecords(data.records), races: data.races, issues: data.issues };
}

function updateWorkspace(change) {
  const updated = change(readWorkspace());
  updated.records = normalizeRecords(updated.records);
  if (typeof normalizeJournal === 'function') updated.races = normalizeJournal(updated.races, normalizeRace);
  if (typeof normalizeJournal === 'function') updated.issues = normalizeJournal(updated.issues, normalizeIssue);
  localStorage.setItem(workspaceKey, JSON.stringify(updated));
  records = updated.records;
  render();
  window.dispatchEvent(new Event('journalchange'));
}

function updateRecords(change) {
  updateWorkspace(workspace => ({ ...workspace, records: change(workspace.records) }));
}

function notify(message) {
  clearTimeout(noticeTimer);
  byId('notice').textContent = message;
  noticeTimer = setTimeout(() => { byId('notice').textContent = ''; }, 4300);
}

function action(label, callback) {
  const button = node('button', label, 'secondary');
  button.type = 'button';
  button.addEventListener('click', callback);
  return button;
}

function metric(group) {
  if (group.pressure !== '') return group.pressure + ' psi';
  if (group.spring !== '') return group.spring + ' lb/in';
  if (group.sag !== '') return group.sag + '% sag';
  return group.model || '—';
}

function makeCard(record) {
  const card = node('article', undefined, 'setup');
  card.classList.toggle('selected', selected.has(record.id));
  const header = node('header');
  const course = [record.location, record.trail].filter(Boolean).join(' / ');
  const metadata = [record.bike, course, dateFormat.format(new Date(record.updatedAt))];
  header.append(node('h3', record.name), node('p', metadata.filter(Boolean).join(' · '), 'metadata'));
  const readings = node('dl', undefined, 'metrics');
  for (const { key, label } of groups) {
    const item = node('div');
    item.append(node('dt', label), node('dd', metric(record[key])));
    readings.append(item);
  }
  const controls = node('div', undefined, 'card-actions');
  const label = node('label', undefined, 'check');
  const checkbox = node('input');
  checkbox.type = 'checkbox';
  checkbox.checked = selected.has(record.id);
  checkbox.setAttribute('aria-label', t('Сравни ') + record.name);
  checkbox.addEventListener('change', () => {
    if (checkbox.checked && selected.size === 2) {
      checkbox.checked = false;
      notify(t('Можеш да сравниш две настройки.'));
      return;
    }
    if (checkbox.checked) selected.add(record.id);
    else selected.delete(record.id);
    card.classList.toggle('selected', checkbox.checked);
    renderCompareBar();
  });
  label.append(checkbox, node('span', t('Сравни')));
  controls.append(label, action(t('Редактирай'), () => openEditor(record)),
    action(t('Дублирай'), () => openEditor(record, true)), action(t('Изтрий'), () => {
      removingId = record.id;
      removeDialog.returnValue = 'cancel';
      byId('remove-message').textContent = t('Да изтрия ли „') + record.name + t('“ от това устройство?');
      removeDialog.showModal();
    }));
  card.append(header, readings, controls);
  return card;
}

function renderCompareBar() {
  byId('compare-bar').hidden = selected.size === 0;
  byId('compare-summary').textContent = t('Избрани за сравнение: ') + selected.size + t(' от 2');
  byId('compare').disabled = selected.size !== 2;
}

function render() {
  const ids = new Set(records.map(record => record.id));
  for (const id of selected) if (!ids.has(id)) selected.delete(id);
  byId('count').textContent = records.length;
  byId('export').disabled = records.length === 0;
  const list = byId('setup-list');
  if (records.length) {
    const sorted = [...records].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    list.replaceChildren(...sorted.map(makeCard));
  } else {
    const empty = node('div', undefined, 'empty');
    empty.append(node('h3', t('Още няма записани настройки')),
      node('p', t('Създай първата настройка или импортирай резервно копие.')));
    list.replaceChildren(empty);
  }
  renderCompareBar();
}

function makeFormFields() {
  for (const group of groups) {
    const fieldset = node('fieldset');
    const fields = node('div', undefined, 'fields');
    fieldset.append(node('legend', group.label), fields);
    for (const field of suspensionFields) {
      const label = node('label', field.label, field.length ? 'wide' : undefined);
      const input = node('input');
      input.name = group.key + '-' + field.key;
      if (field.length) {
        input.maxLength = field.length;
      } else {
        input.type = 'number';
        input.min = 0;
        input.max = field.max;
        input.step = field.step;
        input.inputMode = field.step === 1 ? 'numeric' : 'decimal';
      }
      label.append(input);
      fields.append(label);
    }
    byId('suspension-fields').append(fieldset);
  }
}

function openEditor(record, duplicate = false) {
  editingId = duplicate ? undefined : record?.id;
  byId('editor-heading').textContent = duplicate ? t('Дублиране') : record ? t('Редактиране') : t('Нова настройка');
  form.reset();
  byId('form-error').textContent = '';
  if (record) {
    for (const field of Object.keys(identityFields)) form.elements[field].value = record[field];
    for (const { key } of groups) {
      for (const field of suspensionFields) form.elements[key + '-' + field.key].value = record[key][field.key];
    }
  }
  if (!form.elements.raceId.value) form.elements.raceId.value = '';
  if (duplicate) form.elements.name.value = record.name.slice(0, 71) + t(' (копие)');
  editDialog.showModal();
  byId('editor-heading').scrollIntoView({ block: 'nearest' });
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const inputs = new FormData(form);
  const id = editingId ?? crypto.randomUUID();
  const record = { id, updatedAt: new Date().toISOString() };
  for (const field of Object.keys(identityFields)) record[field] = inputs.get(field).trim();
  if (!record.name) {
    byId('form-error').textContent = t('Въведи име на настройката.');
    form.elements.name.focus();
    return;
  }
  for (const { key } of groups) {
    record[key] = Object.fromEntries(suspensionFields.map(field => {
      const input = form.elements[key + '-' + field.key];
      return [field.key, input.type === 'number' && input.value !== '' ? String(input.valueAsNumber) : input.value.trim()];
    }));
  }
  try {
    updateRecords(items => [record, ...items.filter(item => item.id !== id)]);
    editDialog.close();
    notify(t('Настройката е запазена.'));
  } catch {
    byId('form-error').textContent = t('Записът не бе запазен. Провери свободното място и достъпа до локалните данни.');
  }
});

function compareRecords() {
  const pair = [...selected].map(id => records.find(record => record.id === id));
  if (pair.length !== 2 || pair.some(record => !record)) return;
  const table = node('table');
  const head = table.createTHead().insertRow();
  for (const title of [t('Поле'), ...pair.map(record => record.name)]) {
    const cell = node('th', title);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = table.createTBody();
  let differences = 0;
  function addRow(label, key, get = record => record[key]) {
    const values = pair.map(get);
    const row = body.insertRow();
    const heading = node('th', label);
    heading.scope = 'row';
    row.append(heading);
    for (const value of values) row.append(node('td', value || '—'));
    if (values[0] !== values[1]) {
      row.className = 'changed';
      heading.append(node('span', t(' · различно'), 'metadata'));
      differences += 1;
    }
  }
  addRow(t('Колело'), 'bike');
  addRow(t('Локация'), 'location');
  addRow(t('Точно трасе'), 'trail');
  for (const group of groups) {
    const heading = node('th', group.label);
    heading.colSpan = 3;
    const row = body.insertRow();
    row.className = 'group';
    row.append(heading);
    for (const field of suspensionFields) addRow(field.label, field.key, record => record[group.key][field.key]);
  }
  addRow(t('Бележки'), 'notes');
  const wrapper = node('div', undefined, 'table-wrap');
  wrapper.append(table);
  byId('comparison-body').replaceChildren(node('p', differences === 0 ? t('Полетата съвпадат.') :
    differences === 1 ? t('1 различно поле.') : differences + t(' различни полета.')), wrapper);
  byId('comparison').showModal();
}

function downloadFile(content, type, filename) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = node('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function downloadBackup() {
  try {
    const backup = { format: backupFormat, version: 2, exportedAt: new Date().toISOString(), ...readWorkspace() };
    downloadFile(JSON.stringify(backup, null, 2), 'application/json',
      'dh-setup-backup-' + new Date().toISOString().slice(0, 10) + '.json');
  } catch {
    notify(t('Резервното копие не можа да се създаде.'));
  }
}

function mergeBackup(items, additions, remap) {
  const byIdentifier = new Map(items.map(item => [item.id, item]));
  const signature = ({ id, ...fields }) => JSON.stringify(fields);
  const byContent = new Map(items.map(item => [signature(item), item.id]));
  let added = 0;
  for (const item of additions) {
    const version = signature(item);
    const knownId = byContent.get(version);
    if (knownId) {
      remap?.set(item.id, knownId);
      continue;
    }
    const id = byIdentifier.has(item.id) ? crypto.randomUUID() : item.id;
    byIdentifier.set(id, { ...item, id });
    byContent.set(version, id);
    remap?.set(item.id, id);
    added += 1;
  }
  return { items: [...byIdentifier.values()], added };
}

async function importBackup(file) {
  let imported;
  try {
    if (file.size > 12_000_000) throw new Error('File too large');
    const data = JSON.parse(await file.text());
    if (data?.format !== backupFormat || ![1, 2].includes(data.version)) throw new Error('Unknown backup');
    imported = {
      records: normalizeRecords(data.records),
      races: data.version === 2 ? normalizeJournal(data.races, normalizeRace) : [],
      issues: data.version === 2 ? normalizeJournal(data.issues, normalizeIssue) : [],
    };
  } catch {
    notify(t('Файлът не е валидно резервно копие на Custom DH Tracker.'));
    return;
  }
  let added = 0;
  try {
    updateWorkspace(workspace => {
      const links = new Map();
      const races = mergeBackup(workspace.races, imported.races, links);
      const issues = mergeBackup(workspace.issues, imported.issues);
      const setups = mergeBackup(workspace.records, imported.records.map(record => ({
        ...record, raceId: links.get(record.raceId) ?? record.raceId,
      })));
      added = races.added + issues.added + setups.added;
      return { records: setups.items, races: races.items, issues: issues.items };
    });
    notify(added ? t('Добавени записи: ') + added + '.' : t('Всички записи от файла вече са запазени.'));
  } catch {
    notify(t('Импортът не бе запазен. Провери свободното място и достъпа до локалните данни.'));
  }
}

makeFormFields();
try {
  records = readRecords();
} catch {
  notify(t('Локалните записи са недостъпни.'));
}
render();
byId('new-setup').addEventListener('click', () => openEditor());
byId('jump-backup').addEventListener('click', () => byId('backup').focus());
byId('clear-compare').addEventListener('click', () => {
  selected.clear();
  render();
  byId('setups-heading').scrollIntoView({ block: 'nearest' });
});
byId('compare').addEventListener('click', compareRecords);
byId('export').addEventListener('click', downloadBackup);
byId('import').addEventListener('click', () => byId('import-file').click());
byId('import-file').addEventListener('change', event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (file) void importBackup(file);
});
document.querySelectorAll('[data-close]').forEach(button => {
  button.addEventListener('click', () => button.closest('dialog').close('cancel'));
});
removeDialog.addEventListener('close', () => {
  if (removeDialog.returnValue !== 'delete') return;
  try {
    updateRecords(items => items.filter(item => item.id !== removingId));
    notify(t('Настройката е изтрита.'));
  } catch {
    notify(t('Промяната не бе запазена.'));
  }
});
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== workspaceKey && event.key !== null) return;
  try {
    records = readRecords();
    render();
    window.dispatchEvent(new Event('journalchange'));
  } catch {
    notify(t('Локалните записи са недостъпни.'));
  }
});

if ('serviceWorker' in navigator) {
  const showOfflineReady = () => {
    byId('offline-state').hidden = !navigator.serviceWorker.controller;
  };
  navigator.serviceWorker.addEventListener('controllerchange', showOfflineReady);
  showOfflineReady();
  navigator.serviceWorker.register('./sw.js').catch(() => {
    notify(t('Офлайн режимът не се зареди. Презареди страницата при връзка.'));
  });
}
