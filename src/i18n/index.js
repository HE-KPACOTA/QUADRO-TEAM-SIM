import ru from './ru.js';
import be from './be.js';
import en from './en.js';

export const messages = { ru, be, en };
const languageNames = { ru: 'Русский', be: 'Беларуская', en: 'English' };
let current = 'ru';

export function normalizeLanguage(code) {
  return typeof code === 'string' && Object.hasOwn(messages, code) ? code : 'ru';
}

export function t(key) {
  return messages[current][key] ?? ru[key] ?? key;
}

export function deviceName(pad) {
  return pad.connected
    ? pad.name + ' · ' + t(pad.presetName === 'gamepadRC' ? 'profileRC' : 'profilePad')
    : t('offline');
}

// Keep simulator state and input comparisons independent of displayed warnings.
export function warningText(warning) {
  if (warning === 'THROTTLE HIGH') return t('highThrottle');
  if (warning === 'RESET FIRST (R)') return t('resetFirst');
  return warning;
}

export function decimal(value, digits) {
  const text = value.toFixed(digits);
  return current === 'en' ? text : text.replace('.', ',');
}

export function translate(root) {
  for (const element of root.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const element of root.querySelectorAll('[data-i18n-aria]')) {
    element.setAttribute('aria-label', t(element.dataset.i18nAria));
  }
}

// Install once after both menus have been added to the DOM. Keep their live
// inputs in place so changing the language cannot reset focus or values.
export function installLanguages(cfg, save) {
  const groups = document.querySelectorAll('[data-languages]');
  function apply(code) {
    current = cfg.language = normalizeLanguage(code);
    document.documentElement.lang = current;
    translate(document);
    for (const input of document.querySelectorAll('[data-languages] input')) {
      input.checked = input.value === current;
    }
    document.dispatchEvent(new Event('quadro:language'));
  }

  for (const group of groups) {
    for (const [code, name] of Object.entries(languageNames)) {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = group.id;
      radio.value = code;
      radio.id = group.id + '-' + code;
      const text = document.createElement('span');
      text.lang = code;
      text.textContent = name;
      label.append(radio, text);
      group.append(label);
      radio.addEventListener('change', () => {
        if (!radio.checked || code === current) return;
        apply(code);
        const ok = save(code);
        const note = document.getElementById(group.dataset.languages);
        note.dataset.i18n = ok ? 'saved' : 'temporary';
        note.textContent = t(note.dataset.i18n);
        note.hidden = false;
      });
    }
  }
  apply(cfg.language);
  document.documentElement.classList.add('i18n-ready');
}
