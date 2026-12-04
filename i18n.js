'use strict';

const languageKey = 'dh-setup-tracker.language';
const viewAfterLanguageChange = 'dh-setup-tracker.view-after-language-change';
let appLanguage = 'bg';
try {
  if (localStorage.getItem(languageKey) === 'en') appLanguage = 'en';
} catch { /* The interface can still load when storage is disabled. */ }
const localeTag = appLanguage === 'en' ? 'en-GB' : 'bg-BG';

// Each entry has the English translation and, where needed, a clearer Bulgarian version.
const copy = new Map([
  ['Custom DH Tracker от Custom Bike Shop. Дневник за настройки, състезания и поддръжка.', ['Custom DH Tracker by Custom Bike Shop. A log for suspension setups, races and bike maintenance.']],
  ['Custom DH Tracker, начало', ['Custom DH Tracker home']],
  ['Офлайн готово', ['Ready offline']],
  ['Език', ['Language']],
  ['Раздели', ['Sections']],
  ['Настройки', ['Setups']],
  ['Календар', ['Calendar']],
  ['Проблеми', ['Bike issues']],
  ['Настройки на окачването', ['Suspension setups']],
  ['Дневник за вилката и задния амортисьор.', ['Keep track of your fork and rear shock settings.', 'Записвай настройките на вилката и задния амортисьор.']],
  ['Нова настройка', ['New setup']],
  ['Запазени настройки', ['Saved setups']],
  ['Резервно копие', ['Backup']],
  ['Изчисти', ['Clear selection']],
  ['Сравни', ['Compare']],
  ['Записите остават на това устройство. Можеш да ги прехвърлиш с JSON файл.', ['Your records are saved on this device. Use a JSON backup to move them to another device.', 'Записите се пазят на това устройство. Прехвърли ги на друг телефон с резервно копие във формат JSON.']],
  ['Импорт', ['Import']],
  ['Експорт', ['Export']],
  ['От снимка', ['Import photo', 'Добави от снимка']],
  ['Добави ръчно', ['Add manually']],
  ['Състезания', ['Races']],
  ['Експорт за календар (.ics)', ['Export calendar (.ics)', 'Изтегли календар (.ics)']],
  ['Импортирай .ics в календара си за известия при затворено приложение.', ['Import the .ics file into your phone calendar to get reminders when the app is closed.', 'За известия при затворено приложение добави .ics файла в календара на телефона.']],
  ['Проблеми по колелото', ['Bike issues']],
  ['Записвай какво има за проверка и как е отстранено.', ['Log what needs attention and what you did to fix it.', 'Записвай какво трябва да се провери и как е отстранен проблемът.']],
  ['Нов проблем', ['Log an issue']],
  ['Дневник', ['Issue log']],
  ['Покажи', ['Show']],
  ['Отворени', ['Open', 'Нерешени']],
  ['Отстранени', ['Resolved']],
  ['Всички', ['All']],
  ['Затвори', ['Close']],
  ['Име', ['Name', 'Име на настройката']],
  ['Напр. Базова настройка', ['e.g. Baseline setup']],
  ['Колело', ['Bike']],
  ['Марка и модел', ['Make and model']],
  ['Локация', ['Venue', 'Място']],
  ['Напр. Боровец', ['e.g. Borovets']],
  ['Точно трасе', ['Trail', 'Трасе']],
  ['Напр. Scary Movie', ['e.g. Scary Movie']],
  ['Свързано състезание', ['Linked race', 'Състезание (по избор)']],
  ['Бележки', ['Notes']],
  ['Усещане, терен или какво да пробваш следващия път', ['How it felt, terrain, or what to try next', 'Как се усеща колелото, какъв е теренът и какво да пробваш следващия път']],
  ['Отказ', ['Cancel']],
  ['Запази', ['Save']],
  ['Сравнение', ['Compare setups', 'Сравнение на настройки']],
  ['Готово', ['Done']],
  ['Изтриване на настройка', ['Delete setup']],
  ['Изтрий', ['Delete']],
  ['Ново състезание', ['New race']],
  ['Име на състезанието', ['Race name']],
  ['Напр. Borovets DH 2026', ['e.g. Borovets DH 2026']],
  ['Начална дата', ['Start date', 'Първи ден']],
  ['Последен ден (по избор)', ['Last day (optional)']],
  ['Категория', ['Category']],
  ['Преглед (дни преди)', ['Bike check — days before race', 'Преглед — дни преди старта']],
  ['Сервиз (дни след)', ['Suspension service — days after race', 'Сервиз — дни след финала']],
  ['Проблем', ['Issue']],
  ['Напр. Луфт в задната главина', ['e.g. Play in the rear hub']],
  ['Дата', ['Date']],
  ['Симптоми и ремонт', ['Symptoms and repair']],
  ['Състояние', ['Status']],
  ['Отворен', ['Open', 'Нерешен']],
  ['Отстранен', ['Resolved']],
  ['Календар от снимка', ['Import a calendar photo']],
  ['За цветна решетка качи цялата снимка с месеците и легендата. После избери категориите и прегледай датите.',
    ['Use a full photo showing the month headings and colour key. Pick your categories and check the dates before saving.',
      'Качи целия календар с имената на месеците и легендата. Избери категориите и провери датите преди запис.']],
  ['Година за дати без година', ['Year to use when the date has none', 'Година, ако липсва на снимката']],
  ['Снимка на календара', ['Calendar photo']],
  ['Категории за импорт', ['Categories to import', 'Категории за добавяне']],
  ['Всички категории', ['Select all categories', 'Избери всички']],
  ['Разпознат текст', ['Recognised text']],
  ['Поправи текста при нужда', ['Edit the text if needed']],
  ['Извлечи датите от текста', ['Find dates in the text', 'Намери датите в текста']],
  ['Добави избраните', ['Add selected races']],
  ['Изтриване на запис', ['Delete record']],
  ['Вилка', ['Fork']],
  ['Заден амортисьор', ['Rear shock']],
  ['Модел', ['Model']],
  ['Налягане (psi)', ['Pressure (psi)']],
  ['Пружина (lb/in)', ['Spring rate (lb/in)', 'Твърдост на пружината (lb/in)']],
  ['Провисване (sag, %)', ['Sag (%)']],
  ['Отскок (клика)', ['Rebound (clicks)']],
  ['Бавен отскок LSR (клика)', ['Low-speed rebound (LSR), clicks', 'Отскок при ниска скорост (LSR), клика']],
  ['Бърз отскок HSR (клика)', ['High-speed rebound (HSR), clicks', 'Отскок при висока скорост (HSR), клика']],
  ['Компресия (клика)', ['Compression (clicks)']],
  ['Бавна компресия LSC (клика)', ['Low-speed compression (LSC), clicks', 'Компресия при ниска скорост (LSC), клика']],
  ['Бърза компресия HSC (клика)', ['High-speed compression (HSC), clicks', 'Компресия при висока скорост (HSC), клика']],
  ['Токени (брой)', ['Volume spacers (count)', 'Дистанционери за обем (брой)']],
  ['Сравни ', ['Compare ']],
  ['Можеш да сравниш две настройки.', ['You can compare two setups at a time.', 'Избери до две настройки за сравнение.']],
  ['Редактирай', ['Edit']],
  ['Дублирай', ['Duplicate']],
  ['Да изтрия ли „', ['Delete “', 'Да се изтрие ли „']],
  ['“ от това устройство?', ['” from this device?']],
  ['Избрани за сравнение: ', ['Selected for comparison: ']],
  [' от 2', [' of 2']],
  ['Още няма записани настройки', ['No saved setups yet']],
  ['Създай първата настройка или импортирай резервно копие.', ['Create your first setup or restore a backup.', 'Добави настройка или възстанови резервно копие.']],
  ['Дублиране', ['Duplicate setup', 'Копие на настройка']],
  ['Редактиране', ['Edit setup', 'Редактиране на настройка']],
  [' (копие)', [' (copy)']],
  ['Въведи име на настройката.', ['Enter a name for the setup.']],
  ['Настройката е запазена.', ['Setup saved.']],
  ['Записът не бе запазен. Провери свободното място и достъпа до локалните данни.', ['Could not save the setup. Check available storage and browser settings.', 'Настройката не се запази. Провери свободното място и настройките на браузъра.']],
  ['Поле', ['Field']],
  [' · различно', [' · changed', ' · разлика']],
  ['Полетата съвпадат.', ['All values match.', 'Всички стойности съвпадат.']],
  ['1 различно поле.', ['1 field differs.']],
  [' различни полета.', [' fields differ.']],
  ['Резервното копие не можа да се създаде.', ['Could not create a backup.']],
  ['Файлът не е валидно резервно копие на Custom DH Tracker.', ['This file is not a valid Custom DH Tracker backup.']],
  ['Добавени записи: ', ['Records added: ']],
  ['Всички записи от файла вече са запазени.', ['All records in this file are already saved.']],
  ['Импортът не бе запазен. Провери свободното място и достъпа до локалните данни.', ['Could not import the backup. Check available storage and browser settings.', 'Резервното копие не се импортира. Провери свободното място и настройките на браузъра.']],
  ['Локалните записи са недостъпни.', ['Records on this device could not be opened.', 'Записите на това устройство не могат да се отворят.']],
  ['Настройката е изтрита.', ['Setup deleted.']],
  ['Промяната не бе запазена.', ['Could not save the change.', 'Промяната не се запази.']],
  ['Офлайн режимът не се зареди. Презареди страницата при връзка.', ['Offline mode could not start. Reload the page when connected.', 'Офлайн режимът не се зареди. Опитай да презаредиш при връзка с интернет.']],
  ['Да изтрия ли записа „', ['Delete the record “', 'Да се изтрие ли записът „']],
  ['“?', ['”?']],
  ['Преглед на колелото', ['Pre-race bike check']],
  ['Сервиз на окачването', ['Suspension service']],
  ['Просрочен срок · ', ['Overdue · ', 'Просрочено · ']],
  ['Днес · ', ['Today · ']],
  ['Създай настройка', ['Create setup', 'Добави настройка за старта']],
  ['Отбележи като отстранен', ['Mark resolved']],
  ['Отвори отново', ['Reopen']],
  ['Проблемът е отбелязан като отстранен.', ['Issue marked as resolved.']],
  ['Проблемът е отворен отново.', ['Issue reopened.', 'Проблемът отново е отбелязан като нерешен.']],
  ['Предстоящи', ['Upcoming']],
  ['Минали', ['Past']],
  ['Още няма състезания', ['No races yet']],
  ['Добави състезание ръчно или извлечи датите от снимка.', ['Add a race manually or import dates from a photo.', 'Добави състезание ръчно или качи снимка на календара.']],
  ['Няма проблеми в този изглед', ['No issues match this filter', 'Няма записи с този статус']],
  ['Избери друг филтър или добави нов запис.', ['Choose another filter or log a new issue.']],
  ['Без състезание', ['No race']],
  ['Редактиране на състезание', ['Edit race']],
  ['Редактиране на проблем', ['Edit issue']],
  ['Няма предстоящи дати за експорт.', ['No upcoming dates to export.', 'Няма предстоящи дати за изтегляне.']],
  ['dh-състезания.ics', ['custom-dh-races.ics']],
  ['Състезанието е запазено.', ['Race saved.']],
  ['Провери името, датите и дните за напомняне. Последният ден трябва да е на или след началната дата.', ['Check the name, dates and reminder offsets. The last day cannot be before the start.', 'Провери името, датите и сроковете за напомняне. Последният ден не може да е преди първия.']],
  ['Проблемът е запазен.', ['Issue saved.']],
  ['Провери името на проблема, колелото и датата.', ['Check the issue name, bike and date.', 'Провери описанието, колелото и датата.']],
  ['Записът е изтрит.', ['Record deleted.']],
  ['Импортирай този запис', ['Include this race', 'Добави това състезание']],
  ['Състезание ', ['Race ']],
  ['Състезание', ['Race']],
  ['Клетките съдържат повече от една категория.', ['These cells contain more than one category.']],
  ['Клетките на състезанието от снимката', ['Race cells from the photo', 'Изрезка от календара']],
  ['Разпознати състезания: ', ['Races found: ']],
  ['. Избери категории. Сравни надписите с изрезките от снимката.', ['. Choose categories and check the text against the image crops.', '. Избери категории и свери надписите със снимката.']],
  ['Разпознати дати: ', ['Dates found: ']],
  ['. Прегледай предложенията.', ['. Review the suggestions.']],
  ['Няма разпознати дати. Поправи текста или добави състезание ръчно.', ['No dates found. Edit the text or add the race manually.', 'Не намерихме дати. Поправи текста или добави състезанието ръчно.']],
  ['Избрани за импорт: ', ['Selected for import: ', 'Избрани за добавяне: ']],
  ['Избери поне едно състезание.', ['Select at least one race.']],
  ['Добавени състезания: ', ['Races added: ']],
  ['Избраните състезания вече са запазени.', ['The selected races are already saved.']],
  ['Провери имената и датите на избраните състезания.', ['Check the names and dates of the selected races.']],
  ['Снимката е твърде голяма. Избери файл до 24 MB.', ['The image is too large. Choose a file up to 24 MB.']],
  ['Подготвям разпознаването…', ['Preparing image recognition…']],
  ['Разпознавам текст… ', ['Reading text… ']],
  ['Снимката не можа да се разпознае. Пробвай с по-четлив JPG или PNG, или въведи датите ръчно.', ['Could not read the image. Try a clearer JPG or PNG, or add the races manually.', 'Снимката не се разчете. Опитай с по-ясен JPG или PNG или въведи датите ръчно.']],
  ['Ендуро', ['Enduro']],
  ['BMX парк', ['BMX Park']],
  ['DH по Балканите', ['DH across the Balkans']],
  ['Без категория', ['Uncategorised']],
  ['Разчитам месеците и цветните клетки…', ['Reading months and coloured cells…']],
  ['Разчитам надписите върху цветните клетки…', ['Reading labels in the coloured cells…']],
]);

function t(source) {
  const translation = copy.get(source);
  return appLanguage === 'en' ? translation?.[0] ?? source : translation?.[1] ?? source;
}

document.documentElement.lang = appLanguage;
const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
for (let text = walker.nextNode(); text; text = walker.nextNode()) {
  const key = text.nodeValue.trim();
  if (copy.has(key)) text.nodeValue = text.nodeValue.replace(key, t(key));
}
for (const attribute of ['aria-label', 'placeholder', 'content']) {
  for (const element of document.querySelectorAll('[' + attribute + ']')) {
    const value = element.getAttribute(attribute);
    if (copy.has(value)) element.setAttribute(attribute, t(value));
  }
}
const languageSelect = document.getElementById('language');
languageSelect.value = appLanguage;
languageSelect.addEventListener('change', () => {
  try {
    localStorage.setItem(languageKey, languageSelect.value);
    const active = document.querySelector('.sections [aria-pressed=true]');
    if (active) sessionStorage.setItem(viewAfterLanguageChange, active.getAttribute('aria-controls'));
  } catch {
    languageSelect.value = appLanguage;
    return;
  }
  location.reload();
});
