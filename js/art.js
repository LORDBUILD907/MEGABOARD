/* MEGABOARD · all art is drawn in code. Marker doodles, wobbly outlines, stickers. */
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});
  const INK = '#2b2118';

  function rng(seed) {                       // mulberry32
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /** Rounded rect with a hand-drawn wobble. Returns an SVG path `d`. */
  function wobbleRect(x, y, w, h, seed, amp) {
    const r = rng(seed), a = amp == null ? 2.2 : amp, c = Math.min(14, w / 4, h / 4);
    const j = () => (r() - 0.5) * 2 * a;
    const pts = [
      [x + c, y + j()], [x + w / 2, y + j()], [x + w - c, y + j()],
      [x + w + j(), y + c], [x + w + j(), y + h / 2], [x + w + j(), y + h - c],
      [x + w - c, y + h + j()], [x + w / 2, y + h + j()], [x + c, y + h + j()],
      [x + j(), y + h - c], [x + j(), y + h / 2], [x + j(), y + c]
    ];
    const corners = [[x + w, y], [x + w, y + h], [x, y + h], [x, y]];
    let d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    // quadratic curves through side points, corner points used as controls
    let ci = 0;
    for (let s = 0; s < 4; s++) {
      const a1 = pts[s * 3 + 1], a2 = pts[s * 3 + 2], b0 = pts[(s * 3 + 3) % 12];
      d += ' L' + a1[0].toFixed(1) + ' ' + a1[1].toFixed(1) + ' L' + a2[0].toFixed(1) + ' ' + a2[1].toFixed(1);
      d += ' Q' + (corners[ci][0] + j()).toFixed(1) + ' ' + (corners[ci][1] + j()).toFixed(1) + ' ' + b0[0].toFixed(1) + ' ' + b0[1].toFixed(1);
      ci++;
    }
    return d + ' Z';
  }

  /** Torn-cardboard polygon (jagged edge) around a rect. */
  function tornRect(x, y, w, h, seed) {
    const r = rng(seed), step = 26, pts = [];
    const jit = () => (r() - 0.5) * 12 + (r() > 0.85 ? (r() - 0.5) * 14 : 0);
    for (let px = 0; px < w; px += step) pts.push([x + px, y + jit()]);
    for (let py = 0; py < h; py += step) pts.push([x + w + jit(), y + py]);
    for (let px = w; px > 0; px -= step) pts.push([x + px, y + h + jit()]);
    for (let py = h; py > 0; py -= step) pts.push([x + jit(), y + py]);
    return 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L') + ' Z';
  }

  /** Little marker doodle for blank tiles (deterministic per seed). */
  function doodle(seed) {
    const r = rng(seed), k = Math.floor(r() * 5), s = 'stroke="' + INK + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".45"';
    const ox = (r() - 0.5) * 16, oy = (r() - 0.5) * 12;
    switch (k) {
      case 0: return '<path ' + s + ' transform="translate(' + ox + ' ' + oy + ')" d="M-10 0 L-3 8 L10 -8"/>';
      case 1: return '<path ' + s + ' transform="translate(' + ox + ' ' + oy + ')" d="M0 -9 L3 -2 L10 -2 L4 3 L6 10 L0 6 L-6 10 L-4 3 L-10 -2 L-3 -2 Z"/>';
      case 2: return '<path ' + s + ' transform="translate(' + ox + ' ' + oy + ')" d="M-10 4 C-10 -10 8 -10 8 0 C8 8 -4 8 -2 0"/>';
      case 3: return '<g ' + s + ' transform="translate(' + ox + ' ' + oy + ')"><circle cx="-7" cy="-4" r="2"/><circle cx="7" cy="-4" r="2"/><path d="M-8 6 Q0 13 8 6"/></g>';
      default: return '<path ' + s + ' transform="translate(' + ox + ' ' + oy + ')" d="M-10 -8 L10 8 M10 -8 L-10 8"/>';
    }
  }

  /** Sticker avatar (inner markup centered at 0,0, radius ~29). */
  function avatarInner(i, color) {
    const s = 'stroke="' + INK + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
    const eyes = '<circle cx="-8" cy="-5" r="3.6" fill="' + INK + '"/><circle cx="8" cy="-5" r="3.6" fill="' + INK + '"/>';
    let face;
    switch (i % 4) {
      case 0: face = eyes + '<path ' + s + ' fill="none" d="M-10 7 Q0 17 10 7"/>'; break;
      case 1: face = eyes + '<path ' + s + ' fill="none" d="M-10 6 Q0 14 10 6"/><ellipse cx="4" cy="13" rx="4.5" ry="5.5" fill="#ff7b9c" ' + s + '/>'; break;
      case 2: face = eyes + '<path ' + s + ' fill="none" d="M-14 -13 L-4 -9 M14 -13 L4 -9"/><path ' + s + ' fill="none" d="M-9 13 Q0 5 9 13"/>'; break;
      default: face = '<path fill="' + INK + '" d="M-8 -10 l2.2 4.6 5 .6 -3.7 3.4 1 5 -4.5 -2.5 -4.5 2.5 1 -5 -3.7 -3.4 5 -.6z" transform="scale(.8) translate(-4 0)"/><path fill="' + INK + '" d="M8 -10 l2.2 4.6 5 .6 -3.7 3.4 1 5 -4.5 -2.5 -4.5 2.5 1 -5 -3.7 -3.4 5 -.6z" transform="scale(.8) translate(14 0)"/><path ' + s + ' fill="' + INK + '" d="M-8 7 Q0 19 8 7 Z"/>';
    }
    return '<circle r="29" fill="#fff" stroke="' + INK + '" stroke-width="3"/><circle r="24" fill="' + color + '" ' + s + '/>' + face;
  }
  function avatar(i, color, cls) {
    return '<svg class="av ' + (cls || '') + '" viewBox="-32 -32 64 64" aria-hidden="true">' + avatarInner(i, color) + '</svg>';
  }

  /** A die face (1..6) as a standalone SVG. */
  const PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[28, 28], [50, 50], [72, 72]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
  function dieFace(v, cls) {
    const pips = (PIPS[v] || PIPS[1]).map((p) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="8.5" fill="' + INK + '"/>').join('');
    return '<svg class="' + (cls || '') + '" viewBox="0 0 100 100"><path d="' + wobbleRect(8, 8, 84, 84, 7 + v, 2) + '" fill="#fffdf5" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' + pips + '</svg>';
  }

  /** Señor Dado / Mr. Die: grumpy sentient die. */
  function narratorDie() {
    return '<svg class="die" viewBox="0 0 120 120"><g transform="rotate(-7 60 60)">' +
      '<path d="' + wobbleRect(14, 14, 92, 92, 99, 2.4) + '" fill="#fffdf5" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<circle cx="38" cy="46" r="11" fill="#fff" stroke="' + INK + '" stroke-width="4"/><circle cx="82" cy="46" r="11" fill="#fff" stroke="' + INK + '" stroke-width="4"/>' +
      '<circle cx="41" cy="49" r="5" fill="' + INK + '"/><circle cx="79" cy="49" r="5" fill="' + INK + '"/>' +
      '<path d="M22 30 L52 40 M98 30 L68 40" stroke="' + INK + '" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M40 88 Q60 70 80 88" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/>' +
      '<circle cx="28" cy="76" r="4" fill="' + INK + '"/><circle cx="92" cy="76" r="4" fill="' + INK + '"/>' +
      '</g></svg>';
  }

  function coinIcon() {
    return '<svg viewBox="-12 -12 24 24" width="26" height="26" style="vertical-align:-6px"><circle r="10" fill="#ffd54a" stroke="' + INK + '" stroke-width="2.5"/><path d="M0 -6 V6 M-4 -3 Q0 -7 4 -3 M-4 3 Q0 7 4 3" stroke="' + INK + '" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  }
  function gemIcon(size) {
    const s = size || 26;
    return '<svg viewBox="-16 -16 32 32" width="' + s + '" height="' + s + '" style="vertical-align:-6px"><path d="M0 -14 L13 -4 L8 13 L-8 13 L-13 -4 Z" fill="#7ee7ff" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/><path d="M-13 -4 H13 M0 -14 L-4 -4 L0 13 M0 -14 L4 -4 L0 13" stroke="' + INK + '" stroke-width="1.6" fill="none"/></svg>';
  }

  /** Mini picture of a piece (cells with tile colours) for vote cards. thumb = {w,h,cells:[[x,y,color]]} */
  function thumb(th, cls) {
    const c = 12, w = th.w * c, h = th.h * c;
    const r = th.cells.map((q) => '<rect x="' + (q[0] * c + 1) + '" y="' + (q[1] * c + 1) + '" width="' + (c - 2) + '" height="' + (c - 2) + '" rx="2.5" fill="' + q[2] + '" stroke="' + INK + '" stroke-width="1.6"/>').join('');
    return '<svg class="' + (cls || 'thumb') + '" viewBox="-4 -4 ' + (w + 8) + ' ' + (h + 8) + '"><rect x="-3" y="-3" width="' + (w + 6) + '" height="' + (h + 6) + '" rx="5" fill="#d6a566" stroke="' + INK + '" stroke-width="2"/>' + r + '</svg>';
  }

  MB.art = { thumb, INK, rng, hash, wobbleRect, tornRect, doodle, avatarInner, avatar, dieFace, narratorDie, coinIcon, gemIcon };
})();
