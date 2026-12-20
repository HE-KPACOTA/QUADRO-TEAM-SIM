import { transmitter } from './radioArt.js';
import { positions } from '../input/controller.js';

// The SVG reflects the same normalized input and stick-mode layout as the simulator.
// No pointer gestures or synthetic samples are fed back to the game.
export function displayRadio(node, pad, state, mode) {
  if (!node) return;
  const type = pad ? 'pad' : 'tx';
  if (node.dataset.type !== type) {
    node.dataset.type = type;
    node.innerHTML = transmitter(pad, node.id || 'rc');
  }
  const coords = state ? positions(state, mode) : [[0, 0], [0, 0]];
  node.querySelectorAll('[data-gimbal]').forEach((stick, i) => {
    const [x, y] = coords[i];
    const value = 'translate(' + Math.round(44 * x) + ' ' + Math.round(-44 * y) + ')';
    if (stick.getAttribute('transform') !== value) stick.setAttribute('transform', value);
  });
}

export function quickPanel(section) {
  if (!section) return;
  const details = section.querySelector('details');
  const panel = document.createElement('div');
  panel.className = 'rc-quick';
  panel.innerHTML = '<div><div id="rc-quick-art" aria-hidden="true"></div></div><div></div>';
  panel.firstChild.prepend(section.querySelector('#qm-device'));
  panel.lastChild.append(...section.querySelectorAll('.qm-axis-head, #qm-axes, .qm-note, #qm-open-controller'));
  panel.lastChild.insertAdjacentHTML('beforeend', '<button type="button" data-controller data-rc-tab="keys" data-rc="keysHeading" aria-haspopup="dialog" aria-controls="rc-dialog"></button>');
  section.insertBefore(panel, details);
}

export function renderQuickRadio(pad) {
  displayRadio(document.getElementById('rc-quick-art'), pad?.presetName === 'gamepadStandard', pad, pad?.current?.stickMode || 2);
}

const glyphs = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc' };
function cap(code) {
  const name = glyphs[code] || code;
  const attr = code === 'Space' ? ' data-rc="space"' : '';
  return '<kbd data-key="' + (code.length === 1 ? 'Key' + code : code) + '"' + attr + '>' + name + '</kbd>';
}

export function keyboardLayout(dialog) {
  const panel = dialog.querySelector('#rc-keys');
  const column = (header, rows, note, subhead = '') => '<article><h3 data-rc="' + header + '"></h3>' +
    (header === 'sticks' ? '<div class="rc-wasd">' + 'WASD'.split('').map(cap).join('') + '</div>' : '') +
    rows.map(([text, ...keys]) => '<div class="rc-key-line"><span data-rc="' + text + '"></span>' + keys.map(cap).join('') + '</div>').join('') +
    '<p>' + (subhead ? '<strong data-rc="' + subhead + '"></strong>' : '') + '<span data-rc="' + note + '"></span></p></article>';
  panel.innerHTML = column('sticks', [
    ['moreGas', 'W', 'S'], ['turn', 'A', 'D'], ['tilt', 'ArrowUp', 'ArrowDown'], ['bank', 'ArrowLeft', 'ArrowRight'],
  ], 'location') + column('actions', [
    ['engines', 'P', 'F'], ['changeMode', 'M'], ['camera', 'C'], ['reset', 'R'], ['pause', 'Escape'], ['bf', 'B'],
  ], 'precheck', 'beforeArm') + column('races', [
    ['join', 'Space'], ['nextRace', 'G'], ['retry', 'R'], ['finish', 'X'], ['skip', 'Space', 'Escape'], ['back', 'Escape'],
  ], 'ownHint', 'ownPoint');
  const keys = [...panel.querySelectorAll('kbd')];
  function releaseKeys() { keys.forEach(n => n.classList.remove('pressed')); }
  dialog.addEventListener('keydown', e => {
    if (dialog.dataset.tab !== 'keys' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.code.startsWith('Arrow') || (e.code === 'Space' && !e.target.closest('button'))) e.preventDefault();
    for (const n of keys) if (n.dataset.key === e.code) n.classList.add('pressed');
  });
  window.addEventListener('keyup', e => {
    if (dialog.open) for (const n of keys) if (n.dataset.key === e.code) n.classList.remove('pressed');
  });
  window.addEventListener('blur', releaseKeys);
  dialog.addEventListener('close', releaseKeys);
}
