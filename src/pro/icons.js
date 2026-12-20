const icons={
 plane:'<path d="M22 2 7 15M22 2l-7 20-4-9-9-4z"/>',
 play:'<path d="M6 3.8 20 12 6 20z" fill="currentColor" stroke="none"/>',
 right:'<path d="m9 5 7 7-7 7"/>',left:'<path d="m15 5-7 7 7 7"/>',down:'<path d="m5 9 7 7 7-7"/>',up:'<path d="m5 15 7-7 7 7"/>',
 route:'<circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M9 6h7a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h7"/>',
 close:'<path d="M5 5l14 14m0-14L5 19"/>',check:'<path d="m4 12 5 5 11-11" stroke-width="2.6"/>',
 checkCircle:'<circle cx="12" cy="12" r="9.5"/><path d="m7.7 12.2 3 3 5.9-6"/>',
 exit:'<path d="M12 2v10M6.7 5a9 9 0 1 0 10.6 0"/>',plus:'<path d="M4 12h16M12 4v16"/>',minus:'<path d="M4 12h16"/>',
 info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7v.5" stroke-width="2.3"/>',
 gear:'<path d="m10 3 .6-1h2.8l1 2.4 2 .8 2.4-1 2 2-1 2.4.8 2 2.3 1v2.8l-2.3 1-.8 2 1 2.4-2 2-2.4-1-2 .8-1 2.3h-2.8l-1-2.3-2-.8-2.4 1-2-2 1-2.4-.8-2-2.3-1v-2.8l2.3-1 .8-2-1-2.4 2-2 2.4 1 2-.8z" transform="translate(1.2 .3) scale(.9)"/><circle cx="12" cy="12" r="3.3"/>',
 signal:'<path stroke-width="3" d="M3 19v-2m6 2v-6m6 6V9m6 10V4"/>',
 flag:'<path d="M4 21V4c6-5 10 5 17 0v11c-7 5-11-5-17 0"/>',
 tool:'<path d="M21 5a6.4 6.4 0 0 1-8 8L6 20a2.1 2.1 0 0 1-3-3l7-7A6.4 6.4 0 0 1 18 2l-4 4 4 3z"/>',
 trophy:'<path d="M6 3h12v5a6 6 0 0 1-12 0zm6 11v6m-5 1h10M6 5H2v1c0 3 2 5 5 5m11-6h4v1c0 3-2 5-5 5"/>',
 expand:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
 sound:'<path d="M3 9h4l5-4v14l-5-4H3zm13 0q3 3 0 6m3-9q6 6 0 12"/>',mute:'<path d="M3 9h4l5-4v14l-5-4H3zm13 0 6 6m0-6-6 6"/>',
 drone:'<path d="M6 6l12 12M6 18 18 6"/><circle cx="6" cy="6" r="4"/><circle cx="6" cy="18" r="4"/><circle cx="18" cy="6" r="4"/><circle cx="18" cy="18" r="4"/>',
 map:'<path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15M15 6v15"/>',pin:'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0"/><circle cx="12" cy="10" r="2.8"/>',
 view:'<rect x="2" y="5" width="20" height="14" rx="3"/><circle cx="12" cy="12" r="4"/>',
 next:'<path d="M3 12h17M13 5l7 7-7 7"/>',warning:'<path d="M12 3 2 21h20ZM12 10v4m0 3v.2"/>',
};
const ic=name=>'<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
Object.assign(icons,{
 search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
 radio:'<path d="m4 8-2 9a3 3 0 0 0 5 3l3-3h4l3 3a3 3 0 0 0 5-3l-2-9c-.5-2-3-3-5-2l-3 1-3-1C7 5 5 6 4 8Zm8-2V2M6 12h4M8 10v4m7-2h.1m2.8-2h.1"/>',
 screen:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 18v3m-5 0h10"/>',pause:'<path stroke-width="4" d="M8 4v16M16 4v16"/>',
 video:'<rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 10 7-4v12l-7-4Z"/>',
 keys:'<rect x="1" y="5" width="22" height="14" rx="2"/><path d="M5 9h.1M8 9h.1M12 9h.1M16 9h.1M19 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8"/>',eye:'<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 box:'<path d="m12 2 10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10M7 5l10 5"/>',
 music:'<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="18" cy="16" rx="3" ry="2.5"/>',
 clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',return:'<path d="M21 5v10H4m5 5-5-5 5-5"/>',upload:'<path d="M3 16v5h18v-5M6 9l6-6 6 6M12 3v13"/>',
 list:'<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>',
 sliders:'<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8" cy="7" r="2.5"/><circle cx="16" cy="17" r="2.5"/>',
 power:icons.exit,keyboard:icons.keys
})
export {ic}
