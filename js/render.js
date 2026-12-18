/* MEGABOARD · host board renderer (SVG) with smooth camera, tokens, hops and fx. */
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});
  const A = () => MB.art;
  const INK = '#2b2118';
  const TILE = 88;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  MB.Renderer = class Renderer {
    constructor(svg, stageEl) {
      this.svg = svg; this.stage = stageEl; this.game = null; this.tokens = {};
      this.cam = { cx: 300, cy: 300, vw: 900 }; this.camT = { cx: 300, cy: 300, vw: 900 };
      this.insets = { left: 20, right: 310, top: 80, bottom: 150 };
      svg.innerHTML =
        '<defs>' +
        '<pattern id="corr" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M0 3 H14 M0 10 H14" stroke="#7a4f1e" stroke-opacity=".16" stroke-width="2"/></pattern>' +
        '<filter id="sh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="3" dy="5" stdDeviation="2.5" flood-color="#2b2118" flood-opacity=".38"/></filter>' +
        '</defs><g id="gBoards"></g><g id="gRelics"></g><g id="gGhost"></g><g id="gTokens"></g>';
      this.gB = svg.querySelector('#gBoards'); this.gR = svg.querySelector('#gRelics'); this.gG = svg.querySelector('#gGhost'); this.sig = {}; this.ghostCand = null; this.gT = svg.querySelector('#gTokens');
      this._last = performance.now();
      const loop = (now) => { this.stepCam(now); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
      window.addEventListener('resize', () => this.refit(true));
    }

    /* ---------- camera ---------- */
    size() { const r = this.svg.getBoundingClientRect(); return { W: r.width || 1280, H: r.height || 720 }; }

    /** Center of the "free" screen area (not covered by HUD), in screen px. */
    freeCenter() {
      const { W, H } = this.size(), i = this.insets;
      return { sx: i.left + (W - i.left - i.right) / 2, sy: i.top + (H - i.top - i.bottom) / 2, fw: W - i.left - i.right, fh: H - i.top - i.bottom };
    }
    bounds() {
      const g = this.game; if (!g || !g.instances.length) return { x: 0, y: 0, w: 600, h: 600 };
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const i of g.instances) { x0 = Math.min(x0, i.bounds.x); y0 = Math.min(y0, i.bounds.y); x1 = Math.max(x1, i.bounds.x + i.bounds.w); y1 = Math.max(y1, i.bounds.y + i.bounds.h); }
      const gc = this.ghostCand;
      if (gc) { x0 = Math.min(x0, gc.rect.x); y0 = Math.min(y0, gc.rect.y); x1 = Math.max(x1, gc.rect.x + gc.rect.w); y1 = Math.max(y1, gc.rect.y + gc.rect.h); }
      return { x: x0 - 50, y: y0 - 50, w: x1 - x0 + 100, h: y1 - y0 + 100 };
    }
    centerTo(wx, wy, bw, bh) {
      // choose scale so (bw,bh) fits the free area, then put (wx,wy) at the free area's center
      const { W, H } = this.size(), f = this.freeCenter();
      const s = Math.min(f.fw / bw, f.fh / bh), vw = W / s;
      return { vw, cx: wx - f.sx / s + vw / 2, cy: wy - f.sy / s + (H / s) / 2, s };
    }
    refit(now) { this.camT = this.autoTarget(); if (now) this.cam = Object.assign({}, this.camT); }
    /** Fit the whole mega board when it is readable; otherwise follow the active token. */
    autoTarget(tile) {
      const b = this.bounds(), fit = this.centerTo(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h);
      if (fit.s >= 0.5 || !tile) return fit;
      return this.centerTo(tile.x, tile.y, 700, 460);
    }
    follow(tile) { this.camT = this.autoTarget(tile); }
    stepCam(now) {
      const dt = Math.min(0.05, (now - this._last) / 1000); this._last = now;
      const k = 1 - Math.pow(0.0008, dt), c = this.cam, t = this.camT;
      c.cx += (t.cx - c.cx) * k; c.cy += (t.cy - c.cy) * k; c.vw += (t.vw - c.vw) * k;
      const { W, H } = this.size(), vh = c.vw * H / W;
      this.svg.setAttribute('viewBox', (c.cx - c.vw / 2).toFixed(1) + ' ' + (c.cy - vh / 2).toFixed(1) + ' ' + c.vw.toFixed(1) + ' ' + vh.toFixed(1));
    }
    screenPos(wx, wy) {
      const { W, H } = this.size(), c = this.cam, vh = c.vw * H / W, s = W / c.vw;
      return { x: (wx - (c.cx - c.vw / 2)) * s, y: (wy - (c.cy - vh / 2)) * s };
    }

    /* ---------- board drawing ---------- */
    setGame(game) { this.game = game; this.gT.innerHTML = ''; this.tokens = {}; this.lastSnap = null; this.rebuild(); this.refit(true); }

    rebuild() {
      const g = this.game; if (!g) return;
      let out = '';
      for (const inst of g.instances) {
        const def = MB.boards.get(inst.boardId), b = inst.bounds, pal = def.palette || {};
        const seed = A().hash(inst.id + inst.boardId);
        const torn = A().tornRect(b.x - 34, b.y - 34, b.w + 68, b.h + 68, seed);
        out += '<g class="piece" id="pc-' + inst.id + '" style="transform-box:fill-box;transform-origin:center">';
        out += '<g class="board" data-inst="' + inst.id + '" filter="url(#sh)">' +
          '<path d="' + torn + '" fill="' + (pal.base || '#d6a566') + '" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' +
          '<path d="' + torn + '" fill="url(#corr)"/>' +
          '<rect x="' + (b.x - 62) + '" y="' + (b.y - 44) + '" width="96" height="30" fill="rgba(255,244,170,.8)" stroke="rgba(150,130,50,.5)" transform="rotate(-38 ' + (b.x - 14) + ' ' + (b.y - 29) + ')"/>' +
          '</g>';
        out += '<g class="deco">' + (def.decorate ? def.decorate(inst) : '') + '</g>';
        out += '<g class="tiles">';
        for (const id of inst.tileIds) out += this.tileSvg(g.tiles[id], def);
        out += '</g></g>';
      }
      // seam tape drawn on top of everything so the docking joints look taped together
      for (const inst of g.instances) {
        (inst.seams || []).forEach((sm, i) => {
          const mx = (sm.from.x + sm.to.x) / 2, my = (sm.from.y + sm.to.y) / 2, ang = Math.atan2(sm.to.y - sm.from.y, sm.to.x - sm.from.x) * 180 / Math.PI + (i ? 6 : -6);
          out += '<g class="seam seam-' + inst.id + '" style="transform-box:fill-box;transform-origin:center"><rect x="' + (mx - 56) + '" y="' + (my - 16) + '" width="112" height="32" rx="2" fill="rgba(255,240,150,.82)" stroke="rgba(150,130,50,.6)" stroke-width="2" transform="rotate(' + ang.toFixed(1) + ' ' + mx + ' ' + my + ')"/></g>';
        });
      }
      this.gB.innerHTML = out;
      this.sig = {};
      this.sync(this.lastSnap || { players: [] });
    }

    tileSvg(t, def) {
      const tt = def.tileTypes[t.type] || {}, seed = A().hash(t.id);
      let s = '<g id="tl-' + t.id + '" transform="translate(' + t.x + ' ' + t.y + ')" class="tile t-' + t.type + '">';
      s += '<path d="' + A().wobbleRect(-TILE / 2, -TILE / 2, TILE, TILE, seed, 2.4) + '" fill="' + (tt.colorOf ? tt.colorOf(t) : (tt.color || '#f6e7c8')) + '" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round" filter="url(#sh)"/>';
      if (t.flags && t.flags.safe) s += '<path d="' + A().wobbleRect(-TILE / 2 + 6, -TILE / 2 + 6, TILE - 12, TILE - 12, seed + 1, 1.4) + '" fill="none" stroke="' + INK + '" stroke-width="2" stroke-dasharray="4 5" opacity=".55"/>';
      if (tt.icon) {
        const ic = tt.icon(t);
        s += ic ? '<g transform="translate(0 ' + (tt.label ? -6 : 0) + ') scale(.82)">' + ic + '</g>' : A().doodle(seed);
      }
      if (tt.label) s += '<text text-anchor="middle" y="33" font-size="12.5" font-weight="900" fill="' + INK + '" style="font-family:var(--marker)">' + MB.tr(tt.label) + '</text>';
      // direction chevrons toward every next tile (forks show several)
      for (const nid of (t.next || [])) {
        const nx = this.game.tiles[nid]; if (!nx) continue;
        const ang = Math.atan2(nx.y - t.y, nx.x - t.x) * 180 / Math.PI;
        s += '<g transform="rotate(' + ang + ') translate(' + (TILE / 2 + 7) + ' 0)"><path d="M-6 -8 L5 0 L-6 8" fill="none" stroke="' + INK + '" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/></g>';
      }
      return s + '</g>';
    }

    /* ---------- relics + tokens ---------- */
    sync(snap) {
      this.lastSnap = snap;
      const g = this.game; if (!g) return;
      let r = '';
      for (const id in g.tiles) {
        const t = g.tiles[id];
        if (t.relic) r += '<g transform="translate(' + t.x + ' ' + (t.y - 30) + ')"><g class="relic"><circle r="22" fill="#fff6a8" opacity=".75"/><path d="M0 -16 L14 -4 L8 14 L-8 14 L-14 -4 Z" fill="#7ee7ff" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><path d="M-14 -4 H14 M0 -16 L-4 -4 L0 14 M0 -16 L4 -4 L0 14" stroke="' + INK + '" stroke-width="2" fill="none"/></g></g>';
      }
      this.gR.innerHTML = r;
      for (const id in g.tiles) {                       // live tile refresh (owner flags etc.)
        const t = g.tiles[id], sg = t.type + JSON.stringify(t.data);
        if (this.sig[id] === undefined) { this.sig[id] = sg; continue; }
        if (this.sig[id] !== sg) {
          this.sig[id] = sg; const el = this.svg.querySelector('#tl-' + id);
          if (el) { const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'g'); tmp.innerHTML = this.tileSvg(t, this.boardDef(t)); el.replaceWith(tmp.firstChild); }
        }
      }
      this.layoutTokens(snap);
    }

    boardDef(t) { return MB.boards.get(t.boardId); }

    slotOffsets(n, i) {
      const L = { 1: [[0, 0]], 2: [[-15, 6], [15, 6]], 3: [[-17, 12], [17, 12], [0, -14]], 4: [[-17, -12], [17, -12], [-17, 17], [17, 17]] };
      return (L[Math.min(4, n)] || L[1])[i % 4];
    }
    tokenTarget(p, snap) {
      const t = this.game.tiles[p.pos]; if (!t) return null;
      const here = snap.players.filter((q) => q.pos === p.pos), idx = here.findIndex((q) => q.id === p.id), o = this.slotOffsets(here.length, Math.max(0, idx));
      return { x: t.x + o[0], y: t.y + o[1] + 4 };
    }
    ensureToken(p) {
      let tk = this.tokens[p.id];
      if (!tk) {
        const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        el.innerHTML = '<g class="tk-in" filter="url(#sh)"><g class="tk-sc">' + A().avatarInner(p.avatar, p.color) + '</g></g>';
        this.gT.appendChild(el);
        tk = this.tokens[p.id] = { el, x: 0, y: 0, z: 0, s: 1, busy: false, tween: null, placed: false };
      }
      return tk;
    }
    draw(tk) {
      tk.el.setAttribute('transform', 'translate(' + tk.x.toFixed(1) + ' ' + (tk.y - tk.z).toFixed(1) + ') scale(' + tk.s.toFixed(3) + ')');
    }
    layoutTokens(snap) {
      const base = 0.62;
      for (const p of snap.players) {
        const tk = this.ensureToken(p), tg = this.tokenTarget(p, snap); if (!tg) continue;
        tk.base = base;
        if (tk.busy) continue;
        if (!tk.placed) { tk.x = tg.x; tk.y = tg.y; tk.s = base; tk.placed = true; this.draw(tk); continue; }
        this.slide(tk, tg.x, tg.y, 220);
      }
      // keep the player whose turn it is on top
      const cur = snap.turnId && this.tokens[snap.turnId]; if (cur) this.gT.appendChild(cur.el);
    }
    slide(tk, x, y, ms) {
      const x0 = tk.x, y0 = tk.y, t0 = performance.now(); const id = (tk.tween = Symbol());
      const f = (now) => {
        if (tk.tween !== id) return;
        const k = Math.min(1, (now - t0) / ms), e = ease(k);
        tk.x = x0 + (x - x0) * e; tk.y = y0 + (y - y0) * e; this.draw(tk);
        if (k < 1) requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    }

    /* ---------- animations (return promises) ---------- */
    async hop(p, from, to, landing) {
      const tk = this.ensureToken(p); tk.busy = true; tk.tween = null;
      this.follow(to);
      const snap = this.lastSnap || { players: [] };
      const tg = this.tokenTarget(p, Object.assign({}, snap, { players: snap.players.map((q) => q.id === p.id ? Object.assign({}, q, { pos: to.id }) : q) })) || { x: to.x, y: to.y };
      const x0 = tk.x, y0 = tk.y, dur = 240, t0 = performance.now(), base = tk.base || 0.62;
      MB.audio && MB.audio.hop();
      await new Promise((res) => {
        const f = (now) => {
          const k = Math.min(1, (now - t0) / dur), e = ease(k);
          tk.x = x0 + (tg.x - x0) * e; tk.y = y0 + (tg.y - y0) * e; tk.z = Math.sin(Math.PI * k) * 34;
          tk.s = base * (1 + 0.12 * Math.sin(Math.PI * k)); this.draw(tk);
          if (k < 1) requestAnimationFrame(f); else res();
        };
        requestAnimationFrame(f);
      });
      tk.z = 0; tk.s = base; tk.x = tg.x; tk.y = tg.y; this.draw(tk); tk.busy = false;
      if (landing) MB.audio && MB.audio.land();
      await sleep(landing ? 120 : 40);
    }

    async teleport(p, from, to, style) {
      const tk = this.ensureToken(p); tk.busy = true; tk.tween = null;
      const base = tk.base || 0.62;
      MB.audio && (style === 'boom' ? MB.audio.boom() : MB.audio.whoosh());
      const anim = (ms, fn) => new Promise((res) => { const t0 = performance.now(); const f = (n) => { const k = Math.min(1, (n - t0) / ms); fn(k); this.draw(tk); k < 1 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
      await anim(240, (k) => { tk.s = base * (1 - ease(k)); tk.z = 30 * k; });
      this.follow(to);
      const snap = this.lastSnap || { players: [] };
      const tg = this.tokenTarget(p, Object.assign({}, snap, { players: snap.players.map((q) => q.id === p.id ? Object.assign({}, q, { pos: to.id }) : q) })) || { x: to.x, y: to.y };
      tk.x = tg.x; tk.y = tg.y;
      await anim(320, (k) => { const o = 1 + 0.35 * Math.sin(Math.PI * k) * (1 - k); tk.s = base * ease(k) * o; tk.z = 30 * (1 - k); });
      tk.s = base; tk.z = 0; this.draw(tk); tk.busy = false;
      await sleep(120);
    }

    /** Floating label above a world point (coins, hits...). */
    floaty(html, wx, wy, color) {
      const sp = this.screenPos(wx, wy), el = document.createElement('div');
      el.className = 'floaty'; el.style.left = sp.x + 'px'; el.style.top = (sp.y - 36) + 'px'; el.style.color = color || INK; el.innerHTML = html;
      this.stage.appendChild(el); setTimeout(() => el.remove(), 1400);
    }
    /* ---------- docking ---------- */
    /** Translucent preview of where a piece would land (cand = MB.Dock candidate or null). */
    showGhost(cand) {
      this.ghostCand = cand;
      if (!cand) { this.gG.innerHTML = ''; this.refit(false); return; }
      let o = '<rect x="' + (cand.rect.x - 30) + '" y="' + (cand.rect.y - 30) + '" width="' + (cand.rect.w + 60) + '" height="' + (cand.rect.h + 60) + '" rx="18" fill="rgba(47,191,113,.16)" stroke="#1d8f52" stroke-width="5" stroke-dasharray="14 10"/>';
      cand.cells.forEach((c) => { o += '<rect x="' + (c.x - 40) + '" y="' + (c.y - 40) + '" width="80" height="80" rx="10" fill="rgba(255,255,255,.55)" stroke="#1d8f52" stroke-width="3" stroke-dasharray="8 6"/>'; });
      cand.links.forEach((l) => { o += '<path d="M' + l.from.x + ' ' + l.from.y + ' L' + l.to.x + ' ' + l.to.y + '" stroke="#1d8f52" stroke-width="9" stroke-linecap="round" stroke-dasharray="2 16"/>'; });
      this.gG.innerHTML = o; this.refit(false);
    }

    /** Tape-slap: the new piece drops in, gets slapped flat, and the seam tape snaps on. */
    async slapIn(inst) {
      this.showGhost(null);
      this.rebuild(); this.refit(false);
      const el = this.svg.querySelector('#pc-' + inst.id), tapes = [...this.svg.querySelectorAll('.seam-' + inst.id)];
      tapes.forEach((t) => { t.style.opacity = 0; });
      MB.audio && MB.audio.whoosh();
      if (el && el.animate) {
        el.animate([{ transform: 'translateY(-420px) rotate(-14deg) scale(1.7)', opacity: 0 }, { opacity: 1, offset: .15 }, { transform: 'translateY(0) rotate(0) scale(1)', opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.5,0,.8,.6)' });
      }
      await sleep(620);
      MB.audio && MB.audio.slap(); this.shake();
      await sleep(260);
      MB.audio && MB.audio.tape();
      tapes.forEach((t, i) => {
        t.style.opacity = 1;
        if (t.animate) t.animate([{ transform: 'scale(2.4) rotate(18deg)', opacity: 0 }, { transform: 'scale(1) rotate(0)', opacity: 1 }], { duration: 220, delay: i * 130, easing: 'ease-out', fill: 'backwards' });
      });
      await sleep(700);
    }

    shake() { this.svg.classList.remove('shake'); void this.svg.getBoundingClientRect(); this.svg.classList.add('shake'); }

    async fx(type, d) {
      const tile = d.tile || (d.player && this.game.tiles[d.player.pos]); const tk = d.player && this.tokens[d.player.id];
      const wx = tk ? tk.x : tile.x, wy = tk ? tk.y - 20 : tile.y - 20;
      const L = MB.lang === 'es';
      switch (type) {
        case 'coins':
          this.floaty((d.n > 0 ? '+' : '') + d.n + ' ' + A().coinIcon() + (d.why === 'lap' ? '<small style="font-size:1rem"> ' + MB.t('lap_bonus') + '</small>' : ''), wx, wy, d.n > 0 ? '#1a7f37' : '#b00020');
          MB.audio && (d.n > 0 ? MB.audio.coin() : MB.audio.tick());
          await sleep(d.why === 'lap' ? 520 : 380); break;
        case 'relic':
          this.floaty(A().gemIcon(34) + ' +5', wx, wy - 10, '#0b6e8a'); MB.audio && MB.audio.relic(); await sleep(900); break;
        case 'capture':
          this.floaty(L ? '¡ZAS!' : 'SMACK!', wx, wy, '#b00020'); MB.audio && MB.audio.capture(); this.shake(); await sleep(650); break;
        case 'boom':
          this.floaty(L ? '¡BOOM!' : 'BOOM!', wx, wy, '#d94f00'); MB.audio && MB.audio.boom(); this.shake(); await sleep(600); break;
        case 'note':
          this.floaty(String(d.text), wx, wy - 14, '#2b2118'); await sleep(450); break;
        default: await sleep(200);
      }
    }
  };
})();
