/* Watercolour card faces, in the Lexicon Spire plate style: paper, washed pigment with pooled edges,
   thin wavering ink, faceless hooded figures for the court cards. Each face is one small SVG document
   used as an <img>; the rank and suit index is drawn by the page on top, in the page's own font. */
(function (root) {
  'use strict';
  const P = { paper: '#F4F0E8', slate: '#8C9AA8', indigo: '#3B4558', indigo2: '#4A556B', sage: '#9AA592', ochre: '#B58F4A',
    pale: '#E0CB98', umber: '#8B6F55', red: '#8E4E43', red2: '#A4553F', ground: '#B7A68A', ink: '#2F3338' };
  const SUIT_COL = { H: '#A3392A', D: '#B4562E', S: '#2B3550', C: '#33463F', J: P.ochre };
  const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  /* suit shapes in a 100 x 100 box */
  const SUIT = {
    H: 'M50 90C20 66 5 48 5 30C5 15 16 7 29 7C39 7 46 13 50 22C54 13 61 7 71 7C84 7 95 15 95 30C95 48 80 66 50 90Z',
    D: 'M50 4L86 50L50 96L14 50Z',
    S: 'M50 4C62 25 93 41 93 62C93 76 83 84 71 84C63 84 57 80 54 74C55 84 59 90 66 95L34 95C41 90 45 84 46 74C43 80 37 84 29 84C17 84 7 76 7 62C7 41 38 25 50 4Z',
    C: circ(50, 28, 19) + circ(27, 57, 19) + circ(73, 57, 19) + 'M42 45L58 45L58 64L42 64Z M46 60C46 76 42 86 34 95L66 95C58 86 54 76 54 60Z'
  };
  root.SUIT_PATHS = SUIT;

  const defs = seed => `<defs>
<filter id="w" filterUnits="userSpaceOnUse" x="-40" y="-40" width="280" height="360"><feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="4" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="12" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="3" seed="${seed + 4}" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.2 1.22" result="g2"/><feComposite in="d" in2="g2" operator="in" result="t"/><feGaussianBlur in="t" stdDeviation="0.8"/></filter>
<filter id="e" filterUnits="userSpaceOnUse" x="-40" y="-40" width="280" height="360"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="${seed + 9}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="6" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="1"/></filter>
<filter id="i" filterUnits="userSpaceOnUse" x="-40" y="-40" width="280" height="360"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="${seed + 2}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="p" filterUnits="userSpaceOnUse" x="0" y="0" width="200" height="280"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="3" seed="${seed + 1}" result="p"/><feColorMatrix in="p" type="matrix" values="0 0 0 0 0.42  0 0 0 0 0.37  0 0 0 0 0.30  0 0 0 0.18 0"/></filter>
</defs>`;
  /* one painted shape: wash + pooled edge + ink contour */
  const paint = (d, col, op = 0.85, inkOp = 0.75, sw = 1.1) =>
    `<path d="${d}" fill="${col}" opacity="${op}" filter="url(#w)"/><path d="${d}" fill="none" stroke="${col}" stroke-width="3" opacity="0.45" filter="url(#e)"/>` +
    (inkOp ? `<path d="${d}" fill="none" stroke="${P.ink}" stroke-width="${sw}" opacity="${inkOp}" stroke-linejoin="round" filter="url(#i)"/>` : '');
  const wash = (d, col, op) => `<path d="${d}" fill="${col}" opacity="${op}" filter="url(#w)"/>`;
  const pip = (s, x, y, size, flip, op) => {
    const k = size / 100;
    return `<g transform="translate(${x} ${y}) rotate(${flip ? 180 : 0}) translate(${-size / 2} ${-size / 2}) scale(${k})">${paint(SUIT[s], SUIT_COL[s], op || 0.93, 0.7, 1.1 / k)}</g>`;
  };
  const ANIM = `<style>.br{transform-origin:100px 238px;animation:br 4.6s ease-in-out infinite alternate}@keyframes br{to{transform:scale(1.018,1.035)}}
.gl{animation:gl 3.4s ease-in-out infinite alternate}@keyframes gl{to{opacity:.45}}
.fl{animation:fl 1.7s ease-in-out infinite}@keyframes fl{0%,100%{opacity:1}30%{opacity:.55}55%{opacity:.9}75%{opacity:.6}}
.sw{transform-origin:72px 150px;animation:sw 3.2s ease-in-out infinite alternate}@keyframes sw{from{transform:rotate(-6deg)}to{transform:rotate(7deg)}}
.fo{transform-origin:100px 140px;animation:fo 4s ease-in-out infinite alternate}@keyframes fo{to{transform:translateY(-5px) scale(1.03)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>`;
  const doc = (body, seed, anim) => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="280" viewBox="0 0 200 280">${anim ? ANIM : ''}${defs(seed)}<rect width="200" height="280" fill="${P.paper}"/>${body}<rect width="200" height="280" filter="url(#p)"/></svg>`;

  const L = 70, C = 100, R = 130;
  const LAY = {
    2: [[C, 66], [C, 214, 1]], 3: [[C, 66], [C, 140], [C, 214, 1]],
    4: [[L, 66], [R, 66], [L, 214, 1], [R, 214, 1]], 5: [[L, 66], [R, 66], [C, 140], [L, 214, 1], [R, 214, 1]],
    6: [[L, 66], [R, 66], [L, 140], [R, 140], [L, 214, 1], [R, 214, 1]],
    7: [[L, 66], [R, 66], [C, 103], [L, 140], [R, 140], [L, 214, 1], [R, 214, 1]],
    8: [[L, 66], [R, 66], [C, 103], [L, 140], [R, 140], [C, 177, 1], [L, 214, 1], [R, 214, 1]],
    9: [[L, 62], [R, 62], [L, 114], [R, 114], [C, 140], [L, 166, 1], [R, 166, 1], [L, 218, 1], [R, 218, 1]],
    10: [[L, 62], [R, 62], [C, 88], [L, 114], [R, 114], [L, 166, 1], [R, 166, 1], [C, 192, 1], [L, 218, 1], [R, 218, 1]]
  };

  /* Faceless hooded figure. kind: 11 jack (lantern), 12 queen (sprig, circlet), 13 king (crown, seal), 0 joker */
  function figure(r, s) {
    const robe = s === 'J' ? P.sage : (s === 'H' || s === 'D') ? P.red : P.indigo2;
    const robe2 = s === 'J' ? P.ochre : (s === 'H' || s === 'D') ? P.umber : P.slate;
    let o = '';
    o += `<g class="gl">${wash(circ(100, 118, 64), P.pale, 0.55)}</g><g class="br">`;
    o += wash('M30 236C60 222 140 222 170 236C150 250 50 250 30 236Z', P.ground, 0.55);
    // robe
    const robeD = r === 13 ? 'M68 128C60 160 48 200 40 236L160 236C152 200 140 160 132 128C120 120 80 120 68 128Z'
      : r === 12 ? 'M74 126C66 160 58 204 50 236L150 236C142 204 134 160 126 126C116 118 84 118 74 126Z'
        : 'M76 128C70 162 62 204 56 236L144 236C138 204 130 162 124 128C114 120 86 120 76 128Z';
    o += paint(robeD, robe, 0.8);
    // inner fold
    o += wash(r === 13 ? 'M92 132L86 236L114 236L108 132Z' : 'M95 134L90 236L110 236L105 134Z', robe2, 0.55);
    // hood
    const hoodD = r === 11 ? 'M100 52C114 66 128 88 128 112C128 124 118 132 100 132C82 132 72 124 72 112C72 88 86 66 100 52Z'
      : r === 0 ? 'M70 60C80 72 86 80 92 84C96 76 100 64 104 58C110 70 114 80 112 86C120 80 126 72 132 62C134 84 130 104 126 116C122 128 112 134 100 134C88 134 78 128 74 116C70 104 68 84 70 60Z'
        : 'M100 72C120 72 130 88 130 108C130 124 118 134 100 134C82 134 70 124 70 108C70 88 80 72 100 72Z';
    o += paint(hoodD, r === 0 ? P.ochre : robe, 0.85);
    // face: a shadow
    o += `<ellipse cx="100" cy="110" rx="13" ry="16" fill="${P.ink}" opacity="0.85" filter="url(#w)"/>`;
    if (r === 13) o += paint('M78 78L84 58L92 70L100 52L108 70L116 58L122 78Z', P.ochre, 0.9) + paint(circ(100, 160, 11), P.ochre, 0.85);
    if (r === 12) o += paint('M80 80C90 70 110 70 120 80C110 76 90 76 80 80Z', P.ochre, 0.9, 0.6) +
      paint('M128 200C130 180 134 160 140 146', 'none', 0, 0.8, 1.4) + paint(circ(141, 142, 7), P.sage, 0.85) + paint(circ(133, 156, 5), P.sage, 0.8) + paint(circ(146, 158, 5), P.sage, 0.8);
    if (r === 11) o += paint('M140 128L140 150', 'none', 0, 0.8, 1.4) + `<g class="fl">${wash(circ(140, 168, 22), P.pale, 0.8)}</g>` + paint('M130 152L150 152L148 184L132 184Z', P.ochre, 0.85);
    if (r === 0) o += `<g class="sw">` + paint('M58 168C64 156 80 156 86 168C80 180 64 180 58 168Z', P.paper, 0.95, 0.8) + `<ellipse cx="66" cy="168" rx="3" ry="2" fill="${P.ink}" opacity=".8"/><ellipse cx="78" cy="168" rx="3" ry="2" fill="${P.ink}" opacity=".8"/></g>` +
      paint('M92 150L100 162L108 150L100 138Z M92 190L100 202L108 190L100 178Z', P.ochre, 0.7, 0.5);
    // suit mark on the chest
    if (r) o += pip(s, 100, r === 13 ? 196 : 182, 22, false, 0.9).replace(SUIT_COL[s], P.pale);
    return o + '</g>';
  }

  const cache = {};
  function url(svg) {
    if (typeof Blob !== 'undefined' && root.URL && URL.createObjectURL) return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function face(r, s, anim) {
    anim = !!anim && (r === 0 || r === 1 || r > 10);
    const key = r + s + (anim ? 'a' : '');
    if (cache[key]) return cache[key];
    const seed = (r * 7 + 'SHDCJ'.indexOf(s) * 13) % 97 + 1;
    let body = '';
    if (r === 1) body = `<g class="gl">${wash(circ(100, 140, 62), P.pale, 0.6)}</g><g class="fo">${pip(s, 100, 140, 92, false, 0.88)}</g>`;
    else if (r >= 2 && r <= 10) body = LAY[r].map(([x, y, f]) => pip(s, x, y, 38, f)).join('');
    else body = figure(r, s);
    return (cache[key] = url(doc(body, seed, anim)));
  }
  function back() {
    if (cache.back) return cache.back;
    let o = `<rect x="0" y="0" width="200" height="280" fill="${P.indigo}" opacity=".92" filter="url(#w)"/>`;
    let lat = '';
    for (let x = -280; x < 200; x += 28) lat += `M${x} 0L${x + 280} 280M${x + 280} 0L${x} 280`;
    o += `<path d="${lat}" stroke="${P.pale}" stroke-width="1.2" opacity=".28" filter="url(#i)"/>`;
    o += `<rect x="12" y="12" width="176" height="256" fill="none" stroke="${P.ochre}" stroke-width="2" opacity=".8" filter="url(#i)"/>`;
    o += wash(circ(100, 140, 44), P.pale, 0.75) + wash(circ(112, 132, 40), P.indigo, 0.55);
    return (cache.back = url(doc(o, 41)));
  }
  root.CardArt = { face, back, SUIT, P };
})(typeof window !== 'undefined' ? window : globalThis);
