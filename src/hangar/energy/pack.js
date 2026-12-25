/* Quadro • virtual pack diagram, front, lid and cell stack in a shared projection. */
export function packArt(p) {
  const n = Math.max(1, Math.min(14, Math.round(Number(p.n) || 1))),
    cap = Math.max(0, Math.round(Number(p.cap) || 0)),
    accent = /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#ed1139',
    plain = (x) =>
      String(x ?? '')
        .replace(/[<>"'&]/g, '')
        .slice(0, 16),
    serial = plain(p.id),
    plug = plain(p.plug),
    small = n === 1,
    chemistry = plain(p.chem || p.chemistry || 'LiPo'),
    h = n === 1 ? 17 : n === 2 ? 27 : n === 3 ? 36 : n === 4 ? 42 : 49,
    y = 77 - h * 0.52,
    id = 'qtp' + (packArt.seq = (packArt.seq || 0) + 1) + '-',
    u = (s) => 'url(#' + id + s + ')',
    repeat = (c, fn) => Array.from({ length: c }, (_, i) => fn(i)).join(''),
    grad = (name, colors, axis = '') =>
      `<linearGradient id="${id + name}" ${axis === 'v' ? 'x2="0" y2="1"' : axis === 'd' ? 'x2="1" y2="1"' : ''}>${colors
        .split(' ')
        .map((el, i, arr) => {
          const [col, pos] = el.split(':');
          return `<stop offset="${pos || i / (arr.length - 1)}" stop-color="${col}"/>`;
        })
        .join('')}</linearGradient>`,
    tube = (d, red, w) =>
      `<path d="${d}" stroke="#06090d" stroke-width="${w + 1}"/><path d="${d}" stroke="${red ? '#96112b' : '#161a22'}" stroke-width="${w}"/><path d="${d}" transform="translate(-.6 -1)" stroke="${red ? '#f6293d' : '#373f4b'}" stroke-width="${w * 0.69}"/><path d="${d}" transform="translate(-.9 -2.05)" stroke="${red ? '#ff8b89' : '#6f7a8a'}" stroke-width="${w * 0.19}"/>`,
    layers = (len, end) =>
      repeat(n, (i) => {
        const a = (i * h) / n,
          z = h / n;
        return `<rect x="2" y="${a + 0.15}" width="${len - 4}" height="${z - 0.3}" rx="${Math.min(z * 0.4, 5)}" fill="${u('cell')}" opacity="${end ? 0.57 : 0.36}"/><path d="M5 ${a + 0.7}H${len - 6}" stroke="#a2aab9" opacity=".27" stroke-width=".66"/>`;
      }),
    poly = `<rect x="0" y="0" width="200" height="100" rx="8"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 360 184" role="img" aria-label="${serial} · ${n}S · ${cap} мА·ч · ${plug}" style="display:block">
  <defs>
    ${grad('cell', '#3e4555 #99aaba:.16 #626e83:.25 #393f51:.6 #171d28:.87 #0b111c', 'v')}
    ${grad('wrap', '#0d1724 #485468:.033 #223145:.075 #151e2f:.21 #293448:.47 #182334:.67 #364155:.92 #647082:.97 #111825')}
    ${grad('end', '#161d2a #758599:.06 #323b4d:.12 #1f2839:.84 #3b4658:.94 #0e1621')}
    ${grad('lid', '#828ea4 #394256:.06 #212937:.26 #1b2433:.7 #3a465c:.94 #94a1ba', 'd')}
    ${grad('graphite', '#111927 #262e3c #141e2e #0e141f', 'd')}
    ${grad('rim', '#0e1723 #394355 #0e1828', 'v')}
    ${grad('wrapend', '#101824 #424d5d #192434 #0d131e', 'v')}
    ${grad('snow', '#50738e #c9ebf5:.12 #f3fcff:.28 #a7cfe8:.53 #d4e5e9:.89 #607b96')}
    ${grad('socket', '#be7810 #f7bc29:.12 #ffcb4d:.28 #e6a10f:.53 #ffbb29:.89 #a9650d')}
    ${grad('contact', '#b36a12 #f2bf57 #98520e', 'v')}
    ${grad('bone', '#8797ac #fafcff #c5d0dc #8795a7')}
    <pattern id="${id}grain" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M-1 1L1 -1M0 4L4 0M3 5L5 3" stroke="#a3b2c4" opacity=".26" stroke-width="1"/></pattern>
    <filter id="${id}shade" x="-35%" y="-50%" width="180%" height="210%"><feGaussianBlur stdDeviation="3.3"/></filter>
  </defs>
  <g font-family="Inter,Arial,sans-serif" fill="#fff">
    <g transform="translate(14 ${y})">
      <g transform="matrix(.975 -.22 .53 .77 3 ${h + 4})" filter="url(#${id}shade)" opacity=".74" fill="#010915">${poly}</g>
      <g fill="#0a111d" transform="matrix(.975 -.22 .53 .77 0 ${h})">${poly}</g>
      <g transform="matrix(.53 .77 0 1 0 0)">
        <rect x="0" y="0" rx="5" width="100" height="${h}" fill="${u('end')}"/>
        ${layers(100, true)}
        <rect x="0" y="0" rx="5" width="100" height="${h}" fill="${u('end')}" opacity=".57"/>
        <path d="M9 0V${h}M91 0V${h}" stroke="#a0bacd" opacity=".36"/>
        <path d="M9 2L22 ${h * 0.5}L9 ${h - 2} M91 2L78 ${h * 0.5}L91 ${h - 2}" stroke="#0c121e" fill="none" stroke-width="2"/>
        <rect x="25" y="${h / 2 - 5.8}" width="51" height="11.6" rx="2.2" fill="#0d131d" stroke="#606e80"/>
        <text x="50" y="${h / 2 + 3.15}" font-size="9" font-weight="850" fill="#c8d6e5" text-anchor="middle">${plug}</text>
      </g>
      <g transform="matrix(.975 -.22 0 1 53 77)">
        <rect x="-3" y="-1" rx="5" width="203" height="${h + 2}" fill="${u('wrap')}"/>
        ${layers(200, false)}
        <rect x="-2" y="-1" rx="4" width="202" height="${h + 2}" fill="${u('wrap')}" opacity=".49"/>
        <path d="M13 1V${h - 1} M185 1V${h - 1}" stroke="#cdd8e1" opacity=".24" stroke-width=".9"/>
        <path d="M0 1H198" stroke="#aebed4" opacity=".62"/>
        <rect x="23" y="${(h - 14) / 2}" width="112" height="14" rx="1.8" fill="#e1e9ee"/>
        <g transform="translate(28 ${h / 2 - 4.9})" fill="#202c39">${repeat(21, (i) => `<rect x="${i * 2.15}" width="${[0.65, 1.35, 0.86, 1.71, 0.89][i % 5]}" height="9.7"/>`)}</g>
        <text x="78" y="${h * 0.5 + 3.45}" fill="#192434" font-family="monospace" font-size="10" font-weight="800" textLength="51" lengthAdjust="spacingAndGlyphs">${serial}</text>
        <g transform="translate(144 ${h / 2}) skewX(-23)" fill="${accent}">${repeat(3, (i) => `<rect x="${i * 10}" y="-5.5" width="6" height="11"/>`)}</g>
      </g>
      <g transform="matrix(.975 -.22 .53 .77 0 0)">
        <rect x="0" y="0" width="200" height="100" rx="8" fill="${u('lid')}" stroke="#8fa1b5" stroke-width=".94"/>
        <rect x="4" y="2.5" rx="7" width="192" height="95" fill="${u('grain')}" opacity=".46"/>
        <path d="M10 1.4H185" stroke="#b3bfce" opacity=".65"/>
        <path d="M5 5Q2 54 7 95 M195 5Q199 53 194 95" stroke="#cfdbe6" stroke-width="1.2" stroke-opacity=".43" fill="none"/>
        <rect x="12" y="6" width="176" height="88" rx="4" fill="${u('graphite')}" stroke="#7e8ba0" stroke-width=".75"/>
        <path d="M12 37H100L76 93H16Q12 93 12 89Z" fill="${accent}"/>
        <path d="M103 41H107L85 93H81Z" fill="${accent}"/>
        <rect x="13" y="7" width="174" height="86" rx="4" fill="${u('grain')}" opacity=".34"/>
        <path d="M12 38H188V41H12Z" fill="#090e18"/><path d="M107 38H188V40H107Z" fill="${accent}"/>
        <g transform="translate(24 30) skewX(-12)" font-weight="900">
        <text font-size="19.5" textLength="150" lengthAdjust="spacingAndGlyphs" letter-spacing="-.5">QUADRO.TEAM</text>
        </g>
        <g transform="translate(22 80) skewX(-10)">
        <text font-size="41.5" font-weight="950" textLength="53" lengthAdjust="spacingAndGlyphs">${n}S</text>
        <text x="79" y="-9" font-size="28.4" textLength="73" lengthAdjust="spacingAndGlyphs" font-weight="950">${cap}</text>
        <text x="81" y="4" font-size="10.9" letter-spacing=".25" font-weight="750" textLength="72" lengthAdjust="spacingAndGlyphs" fill="#c7d4e4">mAh · ${chemistry}</text>
        </g>
        <path d="M1 43Q98 31 198 9L199 24Q128 39 1 53Z" fill="white" opacity=".047"/>
      </g>
    </g>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      ${tube('M ' + 212 + ' ' + (y - 37) + ' C249 12 301 5 314 64', true, n === 1 ? 7.4 : 10.4)}
      ${tube('M ' + 224 + ' ' + (y - 21) + ' C265 29 289 23 299 68', false, n === 1 ? 7.4 : 10.4)}
    </g>
    <g transform="translate(306.5 64) rotate(-17)">
       ${
         small
           ? `<rect x="-15" y="-4" width="30" height="13" rx="3.5" fill="#5792a9"/><rect x="-18" y="0" width="36" height="29" rx="4" fill="${u('snow')}" stroke="#56899a"/><rect x="-19" y="2" width="38" height="4" rx="1" fill="#96c8dd"/><rect x="-17" y="23" width="34" height="13" rx="5" fill="#cde3f1" stroke="#f4fbff"/><text y="17" font-size="8" text-anchor="middle" fill="#204459" font-weight="800">${plug}</text>${[-8, 8].map((x) => `<ellipse cx="${x}" cy="29" rx="5.6" ry="4.3" fill="#44576c"/><ellipse cx="${x}" cy="29" rx="3.9" ry="2.85" fill="${u('contact')}"/><ellipse cx="${x}" cy="29" rx="2.3" ry="1.7" fill="#423123"/>`).join('')}`
           : `
       <path d="M-13 9V-8M-10 -10H-4V9M4 10V-8H13V10" fill="none" stroke="#0c121b" stroke-width="2.4"/>
       <rect x="-16" y="-3" width="32" height="17" rx="4" fill="${u('wrapend')}"/>
       <rect x="-19" y="4" width="38" height="37" rx="3" fill="${u('socket')}" stroke="#77500b"/>
       <rect x="-21" y="6" width="42" height="5" rx="1.3" fill="${u('socket')}" stroke="#d68c0e"/>
       <path d="M-19 20H19M-19 23H19M-19 26H19" stroke="#915912" stroke-width="1.3" opacity=".67"/>
       <path d="M-19 19H19M-19 22H19M-19 25H19" stroke="#ffe984" stroke-width="1" opacity=".64"/>
       <path d="M-20 33L-16 29H16L20 33V43L16 47H-16L-20 43Z" fill="#f3b32a" stroke="#ffdc60" stroke-width="1.5"/>
       ${[-10, 10].map((x) => `<g transform="translate(${x} 38)"><ellipse rx="7" ry="6.4" fill="#70440d"/><ellipse rx="5.6" ry="5.2" fill="${u('contact')}" stroke="#ffdf81"/><ellipse cy="-.5" rx="3.65" ry="3.3" fill="#352211"/></g>`).join('')}
       <text y="18" font-size="7.5" text-anchor="middle" fill="#7a4909" font-weight="800">${plug}</text>`
       }
    </g>
    ${
      n > 1
        ? `<g fill="none" stroke-linecap="round" stroke-width="2.6">
      ${repeat(n + 1, (i) => `<path d="M${253 + i * 1.3} ${y + 25 + h * 0.24 + i * 2.4} C${310 + i * 1.45} ${68 + i * 4} ${287 + i * 4} ${120 + i * 4} ${273 + i * 5} 142" stroke="${['#f3373b', '#f2f4ff', '#f2c334', '#547ebe', '#effaff', '#697380', '#121923'][Math.round((i / n) * 6)]}"/>`)}
      <g transform="translate(${273 + n * 2.5} 142) rotate(23)">
        <rect x="${-n * 2.65 - 4}" y="-4" height="20" width="${n * 5.3 + 8}" rx="1.5" fill="${u('bone')}"/>
        <rect x="${-n * 2.65 - 5}" y="0" height="3" width="${n * 5.3 + 10}" fill="#ccd6de"/>
        <rect x="${-n * 2.65 - 4}" y="10" height="9" width="${n * 5.3 + 8}" rx="1.5" fill="#e6edf2"/>
        ${repeat(n + 1, (i) => `<rect x="${-n * 2.65 + i * 5.3 - 1.68}" y="12.3" width="3.36" height="4" fill="#333d4b"/>`)}
      </g>
    </g>`
        : ''
    }
  </g></svg>`;
}
