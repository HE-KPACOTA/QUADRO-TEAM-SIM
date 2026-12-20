// SVG symbols for the editor. All paths share a 24×24 grid and inherit text colour.
const paths = {
  sendMap: 'M22 2 7 15M22 2l-7 20-4-9-9-4Z',
  flag: 'M4 22V3h8l2 2h7v10h-8l-2-2H4M8 3v10m8-8v10M4 8h7l3 2h7',
  pencil: 'M15 5l4 4M4 16 16.9 3.1a2.83 2.83 0 0 1 4 4L8 20l-5 1Z',
  undo: 'M9 5 3 11l6 6M4 11h10a7 7 0 0 1 7 7v1',
  redo: 'm15 5 6 6-6 6m5-6H10a7 7 0 0 0-7 7v1',
  folder: 'M2.5 18V6a2 2 0 0 1 2-2H9l2.5 3H19a2 2 0 0 1 2 2v1M3 19l2.3-7.5a1.5 1.5 0 0 1 1.4-1h14.1a1.2 1.2 0 0 1 1.1 1.5l-2 6.5a2 2 0 0 1-1.9 1.4H5q-2 0-2.5-1.9',
  save: 'M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM7 3v6h9V3M7 21v-7h10v7',
  play: 'M6 4.4a1.15 1.15 0 0 1 1.75-1l12.1 7.6a1.15 1.15 0 0 1 0 2l-12.1 7.6A1.15 1.15 0 0 1 6 19.6Z',
  cube: 'm12 2 9 5v10l-9 5-9-5V7Zm-9 5 9 5 9-5m-9 5v10',
  hill: 'm2 20 7-14 3.5 6L16 5l6 15Zm10.5-8 2 3.5M6.5 11l2.5 1.5 2-1.7',
  layers: 'm12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2.1 5.4 5 5',
  up: 'M12 16V3m-6 6 6-6 6 6M4 21h16',
  down: 'M12 3v13m-6-6 6 6 6-6M4 21h16',
  waves: 'M2 7q2.5-3 5 0t5 0 5 0 5 0M2 13q2.5-3 5 0t5 0 5 0 5 0M2 19q2.5-3 5 0t5 0 5 0 5 0',
  level: 'M3 12h18M12 2v6m-3-3 3 3 3-3M12 22v-6m-3 3 3-3 3 3',
  tree: 'M12 2 6.5 9H9l-5 6h3l-3 4h16l-3-4h3l-5-6h2.5ZM12 19v3',
  erase: 'm10 21 11-11a1.8 1.8 0 0 0 0-2.5l-5-5a1.8 1.8 0 0 0-2.5 0L2.8 13.2a2 2 0 0 0 0 2.8l5 5H21M7 9l8 8',
  mouse: 'M3.3 2.7 21 10.4l-7.7 2.5-2.8 7.8Z',
  move: 'M12 2v20M2 12h20M8.8 5.2 12 2l3.2 3.2M8.8 18.8 12 22l3.2-3.2M5.2 8.8 2 12l3.2 3.2M18.8 8.8 22 12l-3.2 3.2',
  rotate: 'M20.5 9H15m5.5 0V3.5m-.2 5.3A8.7 8.7 0 1 0 20 16',
  scale: 'M4 15v5h5M4 20l7-7m9-4V4h-5m5 0-7 7M4 9V4h5m6 16h5v-5',
  magnet: 'M3 4h5v9a4 4 0 0 0 8 0V4h5v9a9 9 0 0 1-18 0ZM3 9h5m8 0h5',
  grid: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
  box: 'M3 8h13v13H3zM8 3h13v13M3 8l5-5m8 5 5-5m-5 18 5-5M8 11v1m0 3v1h1m3 0h1',
  home: 'm2 11 10-8.5L22 11m-17-2v12h5v-7h4v7h5V9',
  focus: 'M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  back: 'M21 12H3m8-8-8 8 8 8',
  arrow: 'M3 12h18m-8-8 8 8-8 8',
  close: 'M5 5l14 14m0-14L5 19',
  unlock: 'M7 10V7a5 5 0 0 1 9.8-1.4M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm6 4v3',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm6 4v3',
  copy: 'M9 11a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2Zm6-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2',
  bin: 'M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13m-9 4v7m4-7v7',
  eye: 'M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  off: 'M3 3l18 18M6 7c-2.6 2-4 5-4 5s3.7 7 10 7c1.9 0 3.5-.6 4.9-1.4M10 5.2C10.7 5 11.4 5 12 5c6.3 0 10 7 10 7s-.6 1.3-2.1 2.9M9.8 9.8a3.1 3.1 0 0 0 4.4 4.4',
  check: 'm4 12 5.2 5.2L20 6.5',
  help: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM9.1 9a3 3 0 1 1 4.5 2.6c-1.1.7-1.6 1.1-1.6 2.3M12 17v.1',
};

export function icon(name) {
  if (!Object.hasOwn(paths, name)) return '';
  const fill = name === 'play' ? 'currentColor' : 'none';
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}
