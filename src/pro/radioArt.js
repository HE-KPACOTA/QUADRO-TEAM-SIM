export function transmitter(pad=false, prefix="rc") {
const body=pad?'M68 115Q93 46 163 75H377Q447 46 472 115L520 264Q527 316 477 312Q456 308 426 274L384 232H156L114 274Q84 308 63 312Q13 316 20 264Z':'M67 116L86 70L163 54L211 79H329L377 54L454 70L473 116L476 270L440 318L379 319L346 297H194L161 319L100 318L64 270Z'
return `<svg viewBox="0 0 540 345" xmlns="http://www.w3.org/2000/svg"><defs>
<linearGradient id="${prefix}-frame" x2="0.11" y2="1"><stop stop-color="#657287"/><stop offset=".18" stop-color="#293340"/><stop offset=".7" stop-color="#1b222d"/><stop offset="1" stop-color="#0b0f16"/></linearGradient>
<linearGradient id="${prefix}-metal"><stop stop-color="#1b222b"/><stop offset=".2" stop-color="#989eac"/><stop offset=".4" stop-color="#edf4ff"/><stop offset=".76" stop-color="#646c7b"/><stop offset="1" stop-color="#171a20"/></linearGradient>
<radialGradient id="${prefix}-axis"><stop stop-color="#424955"/><stop offset=".74" stop-color="#222b37"/><stop offset="1" stop-color="#090e16"/></radialGradient>
<pattern id="${prefix}-grip" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#141922"/><path d="M0 4L4 0" stroke="#262c36"/></pattern>
</defs>
${pad?'':`<path d="M177 66V47Q177 37 190 37H350Q363 37 363 47V66" stroke="#091017" fill="none" stroke-width="10"/><path d="M270 79V8" stroke="#1b2129" stroke-width="23" stroke-linecap="round"/><rect x="260" y="12" width="20" height="56" rx="5" fill="#11161e" stroke="#474f58"/>`}
<path d="${body}" stroke="#080b11" stroke-width="8" fill="url(#${prefix}-frame)"/><path d="${body}" stroke="#697587" fill="none" stroke-width="1.5"/>
${[0,1].map(n=>`<g transform="translate(${n?540:0} 0) scale(${n?-1:1} 1)">${pad?'':`
<path d="M68 128L100 226L174 260L163 315L100 315L68 270Z" fill="url(#${prefix}-grip)" stroke="#070809"/><path d="M75 199L98 233L147 255" stroke="#ec2437" stroke-width="3" fill="none"/>
${[101,132].map((x,i)=>`<g transform="translate(${x} ${i?71:78}) rotate(${i?12:-22})"><circle r="9" stroke="#707882" stroke-width="2" fill="#0d131a"/><rect x="-4" y="-35" width="8" height="36" rx="3" fill="url(#${prefix}-metal)"/><rect x="-5" y="-38" width="10" height="16" fill="${i?'#222731':'#e3243e'}" rx="3"/></g>`).join('')}
<circle cx="185" cy="82" r="13" fill="#12161d" stroke="#667283"/><path d="M185 70v7" stroke="white" stroke-width="2"/>
<rect x="221" y="135" width="10" height="49" rx="5" stroke="#505868" fill="#060b11"/><rect x="219" y="151" width="14" height="17" rx="3" fill="#4a515e" stroke="#091019"/>
<rect x="124" y="229" width="52" height="11" rx="5" stroke="#475362" fill="#060b11"/><rect x="144" y="227" width="14" height="15" rx="3" fill="#4a515e" stroke="#091019"/>
<circle cx="124" cy="279" r="19" fill="#272e3a" stroke="#080a10" stroke-width="4"/><path d="M113 279h22M124 268v22" stroke="#080c12" stroke-width="6"/>`}
</g>`).join('')}
${pad?'':`<rect x="181" y="218" width="178" height="85" rx="9" fill="#0a0d14" stroke="#4c5361"/><rect x="189" y="225" width="162" height="70" rx="4" fill="#24354a"/>
<path d="M196 247H344M196 267H344" stroke="#42556e"/><path d="M198 266h18l7-9 10 18 12-33 10 36 7-14h28l6-9 5 17 10-19 6 13h25" fill="none" stroke="#73dcc8" stroke-width="2"/><text x="198" y="240" fill="white" font-size="10" font-weight="700">QUADRO</text><text x="343" y="240" fill="#84ecc0" font-size="10" text-anchor="end">RC</text><text x="198" y="288" fill="#bccce2" font-size="9">QUADRO.TEAM SIM</text>`}
<circle cx="270" cy="148" r="20" stroke="#465161" stroke-width="1.8" fill="#121720"/><path d="M270 137v10m-5-7a9 9 0 1 0 10 0" fill="none" stroke="#86f2d0" stroke-width="2.6" stroke-linecap="round"/><text x="270" y="105" fill="#e1e6ee" font-family="Mark" font-size="12" text-anchor="middle" font-weight="700">QUADRO</text>
${[150,390].map((x,i)=>`<g transform="translate(${x} 158)"><circle r="67" fill="#0a0c10" stroke="#4a515c" stroke-width="2"/><circle r="63" stroke="#cd2032" stroke-width="3" fill="url(#${prefix}-axis)"/><circle r="45" fill="none" stroke="#929da8" stroke-opacity=".5" stroke-dasharray="2 4"/><path d="M0 -59v118M-59 0h118" stroke="#8892a6" stroke-opacity=".65"/>
${Array.from({length:48},(_,j)=>`<path d="M0 -60v${j%3?3:6}" transform="rotate(${j*7.5})" stroke="#bdc7dd" opacity="${j%3?.38:.77}"/>`).join('')}
<g data-gimbal="${i}"><circle r="17" fill="#040912" opacity=".8" cy="5"/><circle r="15" fill="url(#${prefix}-metal)" stroke="#161c22" stroke-width="2"/><circle r="11.5" fill="#e62039" stroke="#ff677c" stroke-width="2.3"/><circle r="7" stroke="#641320" stroke-width="2.5" stroke-dasharray="1 2" fill="#9d1324"/></g>
</g>`).join('')}</svg>`
}
