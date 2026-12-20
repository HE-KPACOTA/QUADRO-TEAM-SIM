// Display strings only. Map files, model IDs and category filter values stay unchanged.
function readLanguage() {
  try {
    const lang = JSON.parse(localStorage.getItem('fpvsim.settings.v1'))?.language;
    if (lang === 'en' || lang === 'be') return lang;
  } catch { /* The editor also runs as a standalone offline file. */ }
  return 'ru';
}
let language = readLanguage();

const strings = `
Главное меню|Галоўнае меню|Main menu
В полёт|У палёт|Fly
Открыть карту в подготовке полёта|Адкрыць карту ў падрыхтоўцы палёту|Open map in flight setup
Черновик не сохранён|Чарнавік не захаваны|Draft not saved
Скачайте карту, чтобы не потерять изменения.|Спампуйце карту, каб не страціць змены.|Download the map to avoid losing your changes.
Остаться|Застацца|Stay
Выйти без сохранения|Выйсці без захавання|Leave without saving
Не удалось передать карту. Скачайте её и откройте в ангаре.|Не ўдалося перадаць карту. Спампуйце яе і адкрыйце ў ангары.|Could not transfer the map. Download it and open it in the hangar.
По прямым|Па прамых|Straight legs
Чекпоинты|Пункты|Checkpoints
Изменить маршрут|Змяніць маршрут|Edit route
Трасса готова|Траса гатовая|Ready to race
Выберите ворота на карте. В свойствах укажите роль проёма и сторону входа. Для точки без рамы используйте кнопки над каталогом.|Выберыце вароты на карце. Ва ўласцівасцях пазначце ролю праёма і бок уваходу. Для пункта без рамы скарыстайце кнопкі над каталогам.|Select a gate on the map. Set the role and entry side for each opening in Properties. Use the buttons above the catalog for a marker without a frame.
Гонка|Гонка|Race
Спринт|Спрынт|Sprint
Элементы|Элементы|Elements
Маршрут|Маршрут|Route
Старт|Старт|Start
Чекпоинт|Кантрольны пункт|Checkpoint
КП|КП|CP
Финиш|Фініш|Finish
Поиск по трассе|Пошук па трасе|Search track elements
Название или номер|Назва ці нумар|Name or number
Группа элементов|Група элементаў|Element group
Все элементы|Усе элементы|All elements
Барьеры|Бар’еры|Hurdles
Флаги|Сцягі|Flags
Другие классы|Іншыя класы|Other classes
Перенести площадку|Перамясціць пляцоўку|Move launch pad
Стрелки|Стрэлкі|Arrows
Открыть шаблон в меню карт|Адкрыць шаблон у меню карт|Open template in Maps
Проём|Праём|Opening
Роль|Роля|Role
Вне трассы|Па-за трасай|Off course
Развернуть|Развярнуць|Flip entry
Метка|Метка|Marker
Вход|Уваход|Entry
Вход сверху|Уваход зверху|From above
Вход снизу|Уваход знізу|From below
Скрыто|Схавана|Hidden
Поставить виртуальную метку без столкновений|Паставіць віртуальную метку без сутыкненняў|Place a virtual marker without collisions
На позицию выше|На пазіцыю вышэй|Move up
На позицию ниже|На пазіцыю ніжэй|Move down
Снять роль, оставить объект|Зняць ролю, пакінуць аб’ект|Unassign role, keep object
Назначьте старт гонки|Пазначце старт гонкі|Set the race start
Добавьте хотя бы один чекпоинт|Дадайце хаця б адзін кантрольны пункт|Add at least one checkpoint
Назначьте финиш|Пазначце фініш|Set the finish
Включите видимость всех точек трассы|Зрабіце бачнымі ўсе пункты трасы|Unhide all course points
Проём слишком мал для дрона. Увеличьте масштаб.|Праём замалы для дрона. Павялічце маштаб.|Opening too small. Increase the scale.
Верните точки трассы в границы карты|Вярніце пункты трасы ў межы карты|Move course points inside the map
Повреждён маршрут гонки|Маршрут гонкі пашкоджаны|Invalid race route
Таймер включится на нуле. Пролетите старт и следуйте стрелкам.|Таймер уключыцца на нулі. Праляціце старт і кіруйцеся стрэлкамі.|Timing starts at zero. Fly through the start gate and follow the arrows.
Загрузка моделей|Загрузка мадэляў|Loading models
Ошибка загрузки моделей. Проверьте файлы GLB.|Памылка загрузкі мадэляў. Праверце файлы GLB.|Models failed to load. Check the GLB files.
Обратный вход|Уваход з іншага боку|Wrong direction
Нарушен порядок|Парушаны парадак|Out of order
Мимо проёма|Міма праёма|Missed opening
Зачёт|Залік|Passed
Время пошло|Час пайшоў|Timer started
Результат|Вынік|Result
Вкладка «Трасса» содержит ворота и отдельные метки. Назначьте старт, чекпоинты и финиш. Выберите проём и разверните стрелку, чтобы поменять сторону входа. Порядок меняется в разделе «Маршрут».|На ўкладцы «Траса» ёсць вароты і асобныя меткі. Пазначце старт, кантрольныя пункты і фініш. Выберыце праём і развярніце стрэлку, каб змяніць бок уваходу. Парадак змяняецца ў раздзеле «Маршрут».|Use Course for gates and virtual markers. Set a start, checkpoints and a finish. Choose an opening and flip its arrow to change entry direction. Reorder checkpoints under Route.
Площадка задаёт место взлёта. В гонке время идёт с нуля. Пролетите старт, чекпоинты и финиш по порядку. Для тренировки выберите «Спринт» в разделе «Карты».|Пляцоўка задае месца ўзлёту. У гонцы час ідзе з нуля. Праляціце старт, кантрольныя пункты і фініш па парадку. Для трэніроўкі адкрыйце «Карты» і выберыце «Спрынт».|The launch pad sets the takeoff position. Race timing begins at zero. Cross the start, checkpoints and finish in order. To practise, open Maps and choose Sprint.
Сохранённые копии|Захаваныя копіі|Saved copies
Сохранить копию|Захаваць копію|Save a copy
Удалить копию|Выдаліць копію|Delete copy
Подтвердить удаление|Пацвердзіць выдаленне|Confirm deletion
Браузер ограничил хранение карт. Используйте скачивание файла.|Браўзер абмежаваў захоўванне карт. Спампуйце файл.|Browser storage unavailable. Download your map instead.
QUADRO.TEAM SIM · Редактор карт|QUADRO.TEAM SIM · Рэдактар карт|QUADRO.TEAM SIM · Map editor
РЕДАКТОР КАРТ|РЭДАКТАР КАРТ|MAP EDITOR
Название карты|Назва карты|Map name
Отменить|Адмяніць|Undo
Повторить|Паўтарыць|Redo
Карты|Карты|Maps
Скачать карту|Спампаваць карту|Download map
Сохранить|Захаваць|Save
Тестовый полёт|Пробны палёт|Test flight
Полёт|Палёт|Fly
Объекты|Аб’екты|Objects
Рельеф|Рэльеф|Terrain
Сцена|Сцэна|Scene
Поиск объектов|Пошук аб’ектаў|Find an object
Категория|Катэгорыя|Category
Все категории|Усе катэгорыі|All categories
Строения|Будынкі|Buildings
Промзона|Прамзона|Industrial
Природа|Прырода|Nature
Трасса|Траса|Course
Перетащите объект на карту или выберите его и укажите место.|Перацягніце аб’ект на карту або выберыце яго і пазначце месца.|Drag an object onto the map, or select it and click where you want it.
Кисть рельефа|Пэндзаль рэльефу|Terrain brush
Поднять|Узняць|Raise
Опустить|Апусціць|Lower
Сгладить|Згладзіць|Smooth
Выровнять|Выраўнаваць|Flatten
Лес|Лес|Forest
Проредить|Прарэдзіць|Thin out
Радиус|Радыус|Radius
Сила|Сіла|Strength
Высота|Вышыня|Height
Проведите кистью по карте. Один мазок можно отменить за один шаг.|Правядзіце пэндзлем па карце. Адзін мазок можна адмяніць за адзін крок.|Drag the brush over the map. Undo removes one stroke at a time.
Окружение|Асяроддзе|Environment
Уровень воды|Узровень вады|Water level
Высота солнца|Вышыня сонца|Sun elevation
Поиск на карте|Пошук на карце|Search this map
Скрытые объекты не участвуют в полёте. Замок защищает от изменений.|Схаваныя аб’екты не ўдзельнічаюць у палёце. Замок абараняе ад змен.|Hidden objects are excluded from flight. Lock an object to prevent edits.
Рабочее поле|Працоўная вобласць|Workspace
Трёхмерная карта|Трохмерная карта|3D map
Выбор|Выбар|Select
Перемещение|Перамяшчэнне|Move
Поворот|Паварот|Rotate
Масштаб|Маштаб|Scale
Привязка по 1 м и 15°|Прывязка праз 1 м і 15°|Snap to 1 m and 15°
Сетка|Сетка|Grid
Показать области столкновения|Паказаць зоны сутыкненняў|Show collision boxes
Перспектива|Перспектыва|Perspective
Вид сверху|Выгляд зверху|Top view
Сверху|Зверху|Top
Исходный вид|Пачатковы выгляд|Reset view
К выделенному|Да выбранага|Focus selection
Приблизить|Наблізіць|Zoom in
Отдалить|Аддаліць|Zoom out
Подготовка карты…|Падрыхтоўка карты…|Preparing map…
ПКМ · вращать|ПКМ · круціць|Right drag · orbit
Shift + ЛКМ · сдвиг|Shift + ЛКМ · зрух|Shift + drag · pan
Колесо · зум|Кола · маштаб|Scroll · zoom
В редактор|У рэдактар|Back to editor
На старт|На старт|Restart
Свойства|Уласцівасці|Properties
Снять выделение|Зняць вылучэнне|Deselect
Выберите объект на карте или откройте список «Сцена».|Выберыце аб’ект на карце або адкрыйце спіс «Сцэна».|Select an object on the map or open the Scene tab.
Закрепить|Замацаваць|Lock
Положение|Становішча|Position
м|м|m
км/ч|км/г|km/h
Смещение от земли|Зрух адносна зямлі|Offset from ground
На землю|На зямлю|Snap to ground
Поворот, °|Паварот, °|Rotation, °
Цвет|Колер|Colour
Дублировать|Дубляваць|Duplicate
Удалить|Выдаліць|Delete
Мини-карта|Міні-карта|Minimap
Нажмите, чтобы переместить камеру|Націсніце, каб перамясціць камеру|Click to move the camera
Управление|Кіраванне|Controls
Мои карты|Мае карты|My maps
Закрыть|Закрыць|Close
Редактор хранит последний черновик в браузере. Скачайте карту, чтобы оставить отдельную копию.|Рэдактар захоўвае апошні чарнавік у браўзеры. Спампуйце карту, каб мець асобную копію.|The editor keeps the latest draft in this browser. Download the map for a separate copy.
Открыть файл|Адкрыць файл|Open file
Создать из шаблона|Стварыць з шаблону|Start from a template
Равнина|Раўніна|Plain
Долина|Даліна|Valley
Холмы|Пагоркі|Hills
Текущий черновик сменится. Вернуть его можно через «Отменить» до перезагрузки страницы.|Гэты чарнавік будзе заменены. Да перазагрузкі старонкі яго можна вярнуць кнопкай «Адмяніць».|This replaces the current draft. You can undo it until you reload the page.
← В главное меню|← У галоўнае меню|← Main menu
ПКМ или ⌥ + ЛКМ|ПКМ або ⌥ + ЛКМ|Right click or ⌥ + left click
Вращать камеру|Круціць камеру|Orbit camera
Shift + ЛКМ|Shift + ЛКМ|Shift + left click
Сдвигать вид|Зрушваць выгляд|Pan view
Колесо или трекпад|Кола або трэкпад|Scroll wheel or trackpad
Приближать и отдалять|Набліжаць і аддаляць|Zoom in and out
⌘ + щелчок|⌘ + націск|⌘ + click
Выбрать несколько объектов|Выбраць некалькі аб’ектаў|Select multiple objects
Выбрать, двигать, вращать, менять размер. Тяните за объект.|Выбірайце, рухайце, круціце і змяняйце памер. Цягніце за аб’ект.|Select, move, rotate or scale. Drag the object to transform it.
Объект / исходный вид|Аб’ект / пачатковы выгляд|Focus object / reset view
Дублировать / удалить|Дубляваць / выдаліць|Duplicate / delete
Отменить / повторить|Адмяніць / паўтарыць|Undo / redo
Скачать / открыть карту|Спампаваць / адкрыць карту|Download / open map
Отменить инструмент или выйти из полёта|Скасаваць дзеянне або выйсці з палёту|Cancel tool or exit flight
Перенесите «Площадку», чтобы задать старт. Поверните её в нужную сторону. Y задаёт высоту над рельефом. Цветные линии отмечают оси объекта.|Перамясціце «Пляцоўку», каб задаць старт. Павярніце яе ў патрэбны бок. Y задае вышыню над рэльефам. Каляровыя лініі пазначаюць восі аб’екта.|Move the launch pad to set the starting point. Rotate it to set the heading. Y sets the height above terrain. Coloured lines mark the object axes.
Понятно|Зразумела|Got it
Ангар|Ангар|Hangar
Каркас|Каркас|Frame
Контейнер|Кантэйнер|Container
Резервуар|Рэзервуар|Tank
Сосна|Хвоя|Pine
Ворота|Вароты|Gate
Трубы|Трубы|Pipes
Мачта|Мачта|Mast
Площадка|Пляцоўка|Launch pad
Ящик|Скрыня|Crate
Бочка|Бочка|Barrel
Куст|Куст|Bush
Трава|Трава|Grass
Стена|Сцяна|Wall
Колонна|Калона|Column
Плита|Пліта|Slab
Черновик сохранён|Чарнавік захаваны|Draft saved
Браузер не сохранил черновик. Скачайте карту.|Браўзер не захаваў чарнавік. Спампуйце карту.|Draft not saved. Download the map.
Сохранение…|Захаванне…|Saving…
Объектов|Аб’ектаў|Objects
Снимите замок со стартовой площадки|Разблакіруйце стартавую пляцоўку|Unlock the launch pad first
Перенести старт|Перамясціць старт|Move start
щелчок по земле|націсніце на зямлю|click the ground
Esc для отмены|Esc для адмены|Esc to cancel
Выберите участок внутри карты|Выберыце месца ў межах карты|Choose a spot inside the map
Лимит объектов на этой карте достигнут|На гэтай карце дасягнуты ліміт аб’ектаў|This map has reached its object limit
Перенести точку старта|Перамясціць пункт старту|Move the launch point
Нет совпадений|Супадзенняў няма|No matches
Двойной щелчок — показать на карте|Двойчы націсніце, каб убачыць на карце|Double-click to focus on the map
Показать на карте|Паказаць на карце|Show on map
Видимость в сцене и полёте|Бачнасць на сцэне і ў палёце|Visibility in the scene and in flight
Замок|Блакіроўка|Lock
Выбрано|Выбрана|Selected
Сдвиг и копирование|Зрух і капіяванне|Move and copy
Снять замок|Разблакіраваць|Unlock
Свой цвет|Свой колер|Custom colour
Не хватает места на карте|На карце не хапае месца|Not enough room on this map
Кисть сажает сосны и кусты на суше. Сила задаёт густоту.|Пэндзаль саджае хвоі і кусты на сушы. Сіла задае гушчыню.|Paint pines and bushes on dry land. Strength controls density.
Убирает незакреплённые деревья, кусты и траву.|Выдаляе незамацаваныя дрэвы, кусты і траву.|Removes unlocked trees, bushes and grass.
Достигнут лимит объектов|Дасягнуты ліміт аб’ектаў|Object limit reached
Привязка включена · 1 м и 15°|Прывязка ўключана · 1 м і 15°|Snapping on · 1 m and 15°
Свободное перемещение и поворот|Вольнае перамяшчэнне і паварот|Free move and rotation
Файл больше 3 МБ|Файл большы за 3 МБ|File exceeds 3 MB
Карта открыта|Карта адкрытая|Map opened
Не удалось прочитать JSON|Не ўдалося прачытаць JSON|Could not read JSON
Старт под водой или землёй. Переместите площадку.|Старт пад вадой або пад зямлёй. Перамясціце пляцоўку.|The start is under water or underground. Move the launch pad.
Старт слишком близко к краю карты|Старт занадта блізка да краю карты|Start is too close to the map edge
Старт перекрыт. Освободите место над площадкой.|Старт заблакіраваны. Вызваліце месца над пляцоўкай.|Start blocked. Clear the space above the launch pad.
Не удалось запустить полёт|Не ўдалося пачаць палёт|Could not start flight
Черновик недоступен. Открыта демонстрационная карта.|Чарнавік недаступны. Адкрыта дэманстрацыйная карта.|Draft unavailable. Opened the demo map.
Сохраните карту в файл|Захавайце карту ў файл|Save the map to a file
Локальный черновик|Мясцовы чарнавік|Local draft
Не удалось открыть 3D-сцену. Проверьте поддержку WebGL 2 в браузере.|Не ўдалося адкрыць 3D-сцэну. Праверце падтрымку WebGL 2 у браўзеры.|Could not load the 3D scene. Check WebGL 2 support in your browser.
P/F моторы · W/S газ · A/D поворот · Стрелки наклон · M режим · R на старт|P/F рухавікі · W/S газ · A/D паварот · Стрэлкі нахіл · M рэжым · R на старт|P/F motors · W/S throttle · A/D yaw · Arrows tilt · M mode · R restart
Пауза|Паўза|Paused
Авария|Аварыя|Crash
Снизь газ|Знізь газ|Lower throttle
Выключи тумблер|Выключы тумблер|Switch off
Включи тумблер или нажми P|Уключы тумблер ці націсні P|Switch on or press P
P/F старт|P/F старт|P/F start
Край карты|Край карты|Map edge
Вода|Вада|Water
W/S высота · A/D поворот · Стрелки движение · R на старт|W/S вышыня · A/D паварот · Стрэлкі рух · R на старт|W/S altitude · A/D turn · Arrows move · R restart
Обзор FPV|Агляд FPV|FPV preview
Препятствие|Перашкода|Obstacle
Нужна карта QUADRO версии 1 размером 384 м|Патрэбна карта QUADRO версіі 1 памерам 384 м|Select a 384 m QUADRO v1 map
Ошибка в параметрах карты|Памылка ў параметрах карты|Invalid map settings
Повреждены высоты рельефа|Пашкоджаныя даныя вышынь|Invalid terrain heights
Недопустимый объект карты|Недапушчальны аб’ект карты|Invalid map object
Неверный размер карты высот|Няправільны памер карты вышынь|Wrong heightmap size
Нужен числовой уровень воды|Узровень вады мусіць быць лікам|Water level must be a number
`.trim().split('\n').map(line => line.split('|'));
const dict = new Map();
function useLanguage(code) {
  const column = { ru: 0, be: 1, en: 2 }[code];
  if (column === undefined) return;
  language = code;
  for (const row of strings) dict.set(row[0], row[column]);
}
useLanguage(language);
if (globalThis.document?.getElementById?.('start-overlay')) {
  const sync = () => useLanguage(document.documentElement.lang);
  sync();
  document.addEventListener('quadro:language', sync);
}

function segment(s) {
  if (dict.has(s)) return dict.get(s);
  const item = s.match(/^(.+?)(\s+\d+)$/);
  if (item && dict.has(item[1])) return dict.get(item[1]) + item[2];
  return s.replace(/(\d) (км\/ч|м)$/, (_, n, unit) => n + ' ' + dict.get(unit));
}
export function translate(text) {
  if (language === 'ru' || !text || !/[а-яё]/i.test(text)) return text;
  const s = text.trim();
  let result = dict.get(s);
  if (result === undefined) {
    const limit = s.match(/^На карте должна быть одна стартовая площадка и не более (\d+) объектов$/);
    if (limit) {
      result = language === 'en'
        ? 'The map must have one launch pad and at most ' + limit[1] + ' objects'
        : 'На карце павінна быць адна стартавая пляцоўка і не больш за ' + limit[1] + ' аб’ектаў';
    } else result = s.split(' · ').map(segment).join(' · ');
  }
  return text.replace(s, () => result);
}

const attrs = ['title', 'placeholder', 'aria-label', 'alt'];
function visit(node) {
  if (node.nodeType === 3) {
    if(node.parentElement?.matches('.openCopy span'))return;
    const updated = translate(node.data);
    if (updated !== node.data) node.data = updated;
    return;
  }
  if (node.nodeType !== 1 || /^(script|style|svg|textarea)$/i.test(node.tagName)) return;
  for (const attr of attrs) {
    if (!node.hasAttribute(attr)) continue;
    const source = node.getAttribute(attr), result = translate(source);
    if (result !== source) node.setAttribute(attr, result);
  }
  for (const child of node.childNodes) visit(child);
}

let observer;
export function localize() {
  if (observer) return;
  document.documentElement.lang = language;
  for (const option of document.querySelectorAll('#category option')) {
    if (!option.hasAttribute('value')) option.value = option.textContent;
    option.dataset.column = option.value;
  }
  if (language === 'ru') return;
  visit(document.documentElement);
  observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'childList') {
        for (const node of record.addedNodes) if (node.isConnected) visit(node);
      } else if (record.target.isConnected) visit(record.target);
    }
    // Discard the text/attribute records generated by translation itself.
    observer.takeRecords();
  });
  observer.observe(document.documentElement, {
    subtree: true, childList: true, characterData: true, attributeFilter: attrs,
  });
}
