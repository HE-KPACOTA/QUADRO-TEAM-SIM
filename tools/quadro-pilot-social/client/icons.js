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
const ic=name=>'<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+(icons[name]||icons.right)+'</svg>';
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
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for(const [k,path] of Object.entries({
 user:'M4 21v-2a6 6 0 016-6h4a6 6 0 016 6v2 M16 6a4 4 0 11-8 0 4 4 0 018 0',
 chat:'M3 4h18v13H9l-6 4z M7 9h10M7 13h6', cloud:'M6 18a4.5 4.5 0 01-.4-9A6.5 6.5 0 0118 8a5 5 0 010 10z M9 13l2 2 4-4',
 stats:'M4 19V9M12 19V4M20 19v-7', bolt:'M14 2 4 14h7l-1 8 10-13h-7z', more:'M5 11v2M12 11v2M19 11v2',
 attach:'M20 11 11 20a6 6 0 01-8-8l9-9a4 4 0 016 6l-9 9a2 2 0 01-3-3l9-9',
 people:'M2 20v-1a5 5 0 015-5h4a5 5 0 015 5v1 M13 7a4 4 0 11-8 0 4 4 0 018 0 M17 4q6 3 0 6M18 14q4 1 4 6',
 medal:'M6 2 10 9M18 2l-4 7M10 2l3 5M19 15a7 7 0 11-14 0 7 7 0 0114 0 M10 15l2 2 3-4',
 trend:'M3 17l6-6 4 4 8-10M14 5h7v7',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 018 0v3', copy:'M8 8h13v13H8z M15 5V3H3v12h2',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 back:'M20 12H4M10 6l-6 6 6 6',
}))icons[k]='<path d="'+path+'"/>';

Object.assign(icons,{
 pen:'<path d="m4 15 13-13 5 5-13 13-6 1z M14 5l5 5"/>',
 shirt:'<path d="m8 3-6 3 2 6 3-1v10h10V11l3 1 2-6-6-3a4 4 0 0 1-8 0Z"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18M8 16h2m4 0h2"/>',
 photo:'<path d="M3 6h4l2-3h6l2 3h4v14H3z"/><circle cx="12" cy="13" r="4"/>',
 shield:'<path d="M12 2l9 4v6q-1 6-9 10Q4 18 3 12V6zM8 11l3 3 5-5"/>',
 star:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>',
 bell:'<path d="M3 17h18l-2-4V9a7 7 0 0 0-14 0v4zM10 21h4"/>',
 crown:'<path d="m3 5 5 6 4-8 4 8 5-6-2 12H5zM6 21h12"/>',
 time:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'
});
const uriSvg=s=>'data:image/svg+xml;base64,'+btoa(unescape(encodeURIComponent(s)));
const sigColors=['#ff304d','#15c7f1','#fab632','#9e69fe','#ff661e','#00cc8b','#e735a1','#3568fa'];
const marks=['M9 35H70L56 52H0zM23 58H90L76 75H9zM48 13H100L86 30H34z','M50 0l44 78H69L50 44 31 78H6zM50 58l16 27H34z','M2 62l15-19 27 1L58 21h40L77 44H62L34 82H3l25-20z','M32 13h57L71 32H40l-8 16h40L47 85H11l12-18h14l4-6H6z','M53 4 4 62h37l-7 32 61-64H55z','M47 13 3 27l15 18 29 12zM53 13l44 14-15 18-29 12zM16 53l34 13 34-13-34 40z','M16 9h70l-7 25-42 23h41L67 81H1l12-32 40-20H8z','M6 14h21l23 38 24-38h20L50 87z'];
const clubMark=n=>{n=Math.abs(n)%8;return uriSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 104"><path fill="#101321" stroke="${sigColors[n]}" stroke-width="4" d="M52 3 98 18 91 73 52 100 13 73 6 18Z"/><path fill="${sigColors[n]}" d="M52 8 93 21 86 70 52 94Z" opacity=".29"/><path transform="translate(16 19) scale(.71)" fill="${sigColors[n]}" d="${marks[n]}"/><path d="M15 22 52 9 89 22" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/></svg>`)};
function driver(n){
 const c=sigColors[n%8], pale=[0,2,4,6].includes(n),shell=pale?'#eff4ff':'#58627b';
 return uriSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180">
 <defs><linearGradient id="t" x1="0" x2=".95" y1=".1" y2=".6"><stop stop-color="${shell}"/><stop offset=".5" stop-color="white"/><stop offset=".53" stop-color="${shell}"/><stop offset="1" stop-color="${pale?'#91a7be':'#273146'}"/></linearGradient><linearGradient id="v" x2=".4" y2="1"><stop stop-color="${c}"/><stop offset=".55" stop-color="#161a2e"/><stop offset="1" stop-color="#02040e"/></linearGradient><pattern id="g" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 10 10 0" stroke="#fff" opacity=".21"/></pattern></defs>
 <rect width="180" height="180" fill="${c}"/><rect width="180" height="180" fill="url(#g)"/><path d="M0 139 180 28v152H0" fill="#060b17" opacity=".34"/><path d="M-5 116 180 4" stroke="white" opacity=".53" stroke-width="5"/><g transform="translate(${n%2?180:0},0) scale(${n%2?-1:1} 1)" stroke-linejoin="round">
 <path fill="#0c101c" stroke="#080a14" stroke-width="6" d="m-4 180 11-27 56-23 4-24 47 5 5 21 49 19 17 29Z"/>
 <path d="m5 180 9-24 44-18 25 42m85 0-12-26-35-16-16 42" fill="${c}"/><path d="m25 180 23-38m83 1 18 37" stroke="#eee" stroke-width="5"/><path fill="#282d3c" d="M51 127 72 120l42 3 20 7-40 48z"/><path fill="#05090f" d="M53 115 45 63l82 8-7 53-23 29-19-4Z"/>
 <path d="M50 94Q28 29 80 22 137 9 137 81l-17 35-2-35-56-6-1 33Z" fill="url(#t)" stroke="#0a1120" stroke-width="6"/>
 <path d="M54 57Q59 30 88 29l-10 23 22-25 16 6-13 18 23-8 5 18Z" fill="#0a1022" opacity=".8"/>
 <path d="m60 104 25 2 14-9 20 2-3 27-18 18-25-8Z" fill="#232e44"/><path d="m70 113 24 12 23-15-6 16-14 14-19-7z" fill="#090d18"/>
 <path d="M48 89 31 43m91 24 11-38" stroke="#111522" stroke-width="5"/><rect x="18" y="29" width="23" height="14" rx="6" fill="#161c2b" transform="rotate(-20 30 40)"/><rect x="126" y="19" width="17" height="14" rx="4" fill="#101426"/>
 <path d="M41 65h21l11-6 63-4 6 29-12 15-18-1-12-9-11 12-29 3-9-12-13-1Z" fill="url(#t)" stroke="#090e1b" stroke-width="6"/>
 <path d="m45 71 13-3 3 19-17-2Z" fill="#171c26"/><path fill="url(#v)" stroke="#0a1223" stroke-width="4" d="m67 70 30-4 1 14-11 14-13 1Zm40-4 23-2 4 17-8 10-10-2-8-10Z"/>
 <path fill="#fff" opacity=".85" d="m72 73 16-2-12 7zm40-4 15-1-12 5Z"/><path d="m61 108 22 28m32-28-10 24M72 154l19 18 28-23" stroke="${c}" stroke-width="3"/>
 </g></svg>`)
}
export const faces=Array.from({length:8},(_,n)=>driver(n));
