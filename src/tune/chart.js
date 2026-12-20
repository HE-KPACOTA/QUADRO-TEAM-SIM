import { rateDps, throttleCurve } from './curves.js';

const axes = ['roll', 'pitch', 'yaw'];
const paints = ['#dd132d', '#128449', '#255ed7', '#d87a00'];
const copy = {
  ru: ['Рейты', '°/с', 'Газ', 'Стик', 'Крен', 'Тангаж', 'Рыскание', 'Пульт'],
  be: ['Рэйты', '°/с', 'Газ', 'Сцік', 'Крэн', 'Тангаж', 'Рысканне', 'Пульт'],
  en: ['Rates', '°/s', 'Throttle', 'Stick', 'Roll', 'Pitch', 'Yaw', 'Radio'],
};
const clamp = (x, lo) => Math.min(1, Math.max(lo, Number.isFinite(x) ? x : 0));
const pct = n => Math.round(n * 100) + '%';

export function mountCharts(host, lang) {
  const [rates, unit, throttle, stick, roll, pitch, yaw, radio] = copy[lang] || copy.ru;
  const labels = [roll, pitch, yaw];
  const root = document.createElement('div');
  root.className = 'qt-graphs';
  root.innerHTML = `
    <figure class="qt-plot">
      <figcaption class="qt-plot-title">
        <strong>${rates}<small>${unit}</small></strong><span></span>
      </figcaption>
      <canvas data-curve="rates" aria-label="${rates}, ${stick}"></canvas>
      <div class="qt-legend">${labels.map((label, i) =>
        '<span style="--swatch:' + paints[i] + '">' + label + '<b></b></span>').join('')}</div>
    </figure>
    <figure class="qt-plot">
      <figcaption class="qt-plot-title">
        <strong>${throttle}</strong><span class="qt-gas-read"></span>
      </figcaption>
      <canvas data-curve="throttle" aria-label="${throttle}, ${stick}"></canvas>
    </figure>`;
  host.append(root);
  const fields = root.querySelectorAll('.qt-legend b');
  const controller = new AbortController();
  let profile, live;

  function plot(canvas, gas) {
    // Cache the sampled curve and grid. Only redraw indicators on radio input.
    const ctx = canvas.getContext('2d');
    const plate = document.createElement('canvas');
    const grid = plate.getContext('2d');
    const readout = canvas.previousElementSibling.querySelector('span');
    const low = gas ? 0 : -1;
    const series = gas ? [3] : [0, 1, 2];
    let span, width, height, manual = 0, probing = false;
    const left = 40, top = 8;
    const X = x => left + width * (x - low) / (1 - low);
    const Y = y => top + height * (1 - y / span) / (1 - low);
    const calculate = (x, i) => gas ? throttleCurve(x, profile) : rateDps(x, profile, axes[i]);

    function drawGrid() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!profile || w < left + 24 || h < 40) { width = 0; return; }
      const scale = Math.min(3, window.devicePixelRatio || 1);
      plate.width = canvas.width = Math.round(w * scale);
      plate.height = canvas.height = Math.round(h * scale);
      grid.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      width = w - left - 11;
      height = h - top - 22;
      const peak = Math.max(...series.map(i => calculate(1, i)));
      const step = peak <= 300 ? 50 : peak <= 1000 ? 100 : 200;
      span = gas ? 1 : Math.max(step, Math.ceil(peak / step) * step);
      grid.fillStyle = '#f9fafc';
      grid.fillRect(left, top, width, height);
      grid.font = '550 11px system-ui, sans-serif';
      grid.textBaseline = 'middle';
      grid.lineWidth = 1;
      for (let j = 0; j <= 10; j++) {
        const f = j / 10;
        const a = left + width * f, b = top + height * f;
        grid.strokeStyle = (!gas && j === 5) ? '#99a5b2' : '#e1e6ed';
        grid.beginPath();
        grid.moveTo(a, top); grid.lineTo(a, top + height);
        grid.moveTo(left, b); grid.lineTo(left + width, b);
        grid.stroke();
        if (j % 5) continue;
        const y = span * (1 - (1 - low) * f);
        grid.fillStyle = '#596777';
        grid.textAlign = 'right';
        grid.fillText(gas ? pct(y) : String(Math.round(y)), left - 7, b);
        grid.textAlign = j === 0 ? 'left' : j === 10 ? 'right' : 'center';
        grid.fillText(pct(low + f * (1 - low)), a, h - 8);
      }
      // Distinct line patterns keep identical roll/pitch curves readable.
      for (const i of series) {
        grid.strokeStyle = paints[i];
        grid.lineWidth = [2.7, 2.4, 2, 2.5][i];
        grid.setLineDash([[], [6, 5], [2, 4], []][i]);
        grid.beginPath();
        for (let j = 0; j <= 200; j++) {
          const x = low + (1 - low) * j / 200;
          grid.lineTo(X(x), Y(calculate(x, i)));
        }
        grid.stroke();
      }
      indicators();
    }

    function indicators() {
      if (!profile || !width) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(plate, 0, 0, canvas.clientWidth, canvas.clientHeight);
      const rc = live && !probing;
      const spoken = [];
      if (!gas) readout.textContent = rc ? radio : stick + ' ' + pct(manual);
      for (const i of series) {
        const x = rc ? clamp(live[gas ? 'throttle' : axes[i]], low) : manual;
        const y = calculate(x, i);
        const pointX = X(x), pointY = Y(y);
        if (gas) readout.textContent = pct(x) + '  →  ' + pct(y);
        else {
          fields[i].textContent = Math.round(y);
          spoken.push(labels[i] + ' ' + fields[i].textContent + ' ' + unit);
        }
        if (!rc && i === series[0]) {
          ctx.strokeStyle = '#68748685';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pointX, top); ctx.lineTo(pointX, top + height);
          ctx.stroke();
        }
        ctx.fillStyle = paints[i];
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(pointX, pointY, [6.8, 5, 3.2, 4.8][i], 0, 2 * Math.PI);
        ctx.fill(); ctx.stroke();
      }
      const current = rc ? clamp(live[gas ? 'throttle' : 'roll'], low) : manual;
      canvas.setAttribute('aria-valuenow', Math.round(current * 100));
      canvas.setAttribute('aria-valuetext', [readout.textContent, ...spoken].join(', '));
    }

    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-valuemin', 100 * low);
    canvas.setAttribute('aria-valuemax', 100);
    const listen = (event, handler) => canvas.addEventListener(event, handler, { signal: controller.signal });
    function probe(e) {
      if (!width || !e.isPrimary) return;
      const rect = canvas.getBoundingClientRect();
      manual = clamp(low + (1 - low) * ((e.clientX - rect.left) * canvas.clientWidth / rect.width - left) / width, low);
      probing = true;
      indicators();
    }
    function release() { probing = false; indicators(); }
    listen('pointerdown', probe);
    listen('pointermove', probe);
    listen('pointerleave', release);
    listen('pointercancel', release);
    listen('blur', release);
    listen('keydown', e => {
      const delta = e.shiftKey ? .1 : .01;
      const next = { ArrowRight: manual + delta, ArrowUp: manual + delta, ArrowLeft: manual - delta,
        ArrowDown: manual - delta, Home: low, End: 1 }[e.key];
      if (!Number.isFinite(next)) return;
      e.preventDefault();
      manual = clamp(next, low);
      probing = true;
      indicators();
    });
    const resize = new ResizeObserver(drawGrid);
    resize.observe(canvas);
    return { drawGrid, indicators, stop: () => resize.disconnect() };
  }

  const charts = [...root.querySelectorAll('canvas')].map((c, i) => plot(c, i === 1));
  const channels = [...axes, 'throttle'];
  return {
    update(next) { profile = next; charts.forEach(c => c.drawGrid()); },
    sample(sticks) {
      if (!sticks && !live) return;
      if (live && sticks && channels.every(key => live[key] === sticks[key])) return;
      // Some input readers update the same object between samples.
      live = sticks && { roll: sticks.roll, pitch: sticks.pitch, yaw: sticks.yaw, throttle: sticks.throttle };
      charts.forEach(c => c.indicators());
    },
    destroy() {
      controller.abort();
      charts.forEach(c => c.stop());
      root.remove();
    },
  };
}
