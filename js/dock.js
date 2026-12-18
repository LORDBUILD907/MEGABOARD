/* MEGABOARD · docking: offers pool, piece creation, rotation, placement candidates and graph validation.
   Pieces are closed cycles of tiles. A placement "meshes" a piece into the mega path like a gear:
     mega edge  A -> B   (consecutive tiles, grid-adjacent, A has no branch yet)
     piece pair u -> v   (consecutive on the piece cycle)  with v next to A and u next to B.
   Splice: A.next += v ; u.next += B.   The old A->B link stays, so every tile can always keep moving and reach home.
   Overlap is impossible because the piece's whole w x h rectangle must be free of every other board's rectangle. */
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});
  const DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const CELL = 100;

  function mulberry(seed) {
    let a = seed >>> 0;
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const cellOf = (t) => ({ x: Math.round(t.x / CELL - 0.5), y: Math.round(t.y / CELL - 0.5) });

  const Dock = {
    DIRS,
    mulberry, hashStr,

    /** Everything that can be voted on. Each board module may list `offers` (variants); default is one offer. */
    pool() {
      const out = [];
      for (const def of MB.boards.list()) {
        if (def.dockable === false) continue;
        const offers = def.offers || [{ variant: 'default' }];
        for (const o of offers) {
          const offer = { id: def.id + ':' + o.variant, boardId: def.id, variant: o.variant, name: o.name || def.name, blurb: o.blurb || def.blurb };
          offer.thumb = Dock.thumb(Dock.makePiece(offer, hashStr(offer.id)));
          out.push(offer);
        }
      }
      return out;
    },

    makePiece(offer, seed) {
      const def = MB.boards.get(offer.boardId);
      const data = def.create({ rng: mulberry(seed), variant: offer.variant });
      return { offer, boardId: offer.boardId, variant: offer.variant, data };
    },

    /** Rotate piece geometry clockwise by rot * 90 degrees (tile links are by key, so they are unaffected). */
    rotate(data, rot) {
      let tiles = data.tiles.map((t) => Object.assign({}, t)), w = data.w, h = data.h;
      for (let i = 0; i < rot; i++) {
        tiles.forEach((t) => { const nx = h - 1 - t.y, ny = t.x; t.x = nx; t.y = ny; });
        const tmp = w; w = h; h = tmp;
      }
      return Object.assign({}, data, { tiles, w, h });
    },

    /** Little picture of a piece for vote cards: cells with their tile colours. */
    thumb(piece) {
      const def = MB.boards.get(piece.boardId);
      return {
        w: piece.data.w, h: piece.data.h,
        cells: piece.data.tiles.map((t) => { const tt = def.tileTypes[t.type] || {}; const c = tt.colorOf ? tt.colorOf({ type: t.type, data: t.data || {} }) : (tt.color || '#f6e7c8'); return [t.x, t.y, c]; })
      };
    },

    /** All legal placements for a piece: best one per (side, rotation). Pure geometry: nothing is mutated. */
    candidates(game, piece) {
      const rects = game.instances.map((i) => ({ x0: i.gx, y0: i.gy, x1: i.gx + i.w, y1: i.gy + i.h }));
      let mx0 = 1e9, my0 = 1e9, mx1 = -1e9, my1 = -1e9;
      rects.forEach((r) => { mx0 = Math.min(mx0, r.x0); my0 = Math.min(my0, r.y0); mx1 = Math.max(mx1, r.x1); my1 = Math.max(my1, r.y1); });
      const mcx = (mx0 + mx1) / 2, mcy = (my0 + my1) / 2;

      // anchors: consecutive, grid-adjacent tiles where A has exactly one exit (no branch yet)
      const anchors = [];
      for (const id in game.tiles) {
        const A = game.tiles[id]; if (A.next.length !== 1) continue;
        const B = game.tiles[A.next[0]], ca = cellOf(A), cb = cellOf(B);
        if (Math.abs(ca.x - cb.x) + Math.abs(ca.y - cb.y) !== 1) continue;
        anchors.push({ A, B, ca, cb, ax: cb.x - ca.x, ay: cb.y - ca.y });
      }

      const out = [];
      for (let rot = 0; rot < 4; rot++) {
        const rp = Dock.rotate(piece.data, rot), byKey = {};
        rp.tiles.forEach((t) => { byKey[t.key] = t; });
        const pairs = [];
        for (const u of rp.tiles) {
          if (u.next.length !== 1) continue;
          const v = byKey[u.next[0]];
          if (Math.abs(u.x - v.x) + Math.abs(u.y - v.y) === 1) pairs.push({ u, v });
        }
        for (const dir in DIRS) {
          const d = DIRS[dir]; let best = null;
          for (const an of anchors) {
            if (an.ax * d[0] + an.ay * d[1] !== 0) continue;          // dock direction must be perpendicular to the edge
            for (const pr of pairs) {
              if (pr.v.x - pr.u.x !== -an.ax || pr.v.y - pr.u.y !== -an.ay) continue;   // gears mesh: flows run opposite
              const gx = an.ca.x + d[0] - pr.v.x, gy = an.ca.y + d[1] - pr.v.y;
              const r = { x0: gx, y0: gy, x1: gx + rp.w, y1: gy + rp.h };
              if (rects.some((o) => r.x0 < o.x1 && o.x0 < r.x1 && r.y0 < o.y1 && o.y0 < r.y1)) continue;   // overlap
              const score = Math.hypot((r.x0 + r.x1) / 2 - mcx, (r.y0 + r.y1) / 2 - mcy);
              if (!best || score < best.score) best = { score, gx, gy, an, pr, rp };
            }
          }
          if (best) {
            const w = (x, y) => ({ x: (best.gx + x + 0.5) * CELL, y: (best.gy + y + 0.5) * CELL });
            out.push({
              id: dir + rot, dir, rot, gx: best.gx, gy: best.gy, A: best.an.A.id, B: best.an.B.id, entry: best.pr.v.key, exit: best.pr.u.key,
              rp: best.rp,
              rect: { x: best.gx * CELL, y: best.gy * CELL, w: best.rp.w * CELL, h: best.rp.h * CELL },
              cells: best.rp.tiles.map((t) => w(t.x, t.y)),
              links: [
                { from: { x: best.an.A.x, y: best.an.A.y }, to: w(best.pr.v.x, best.pr.v.y) },
                { from: w(best.pr.u.x, best.pr.u.y), to: { x: best.an.B.x, y: best.an.B.y } }
              ]
            });
          }
        }
      }
      return out;
    },

    /** Returns a list of problems (empty = healthy): every tile has an exit, is reachable from home, and can get back home. */
    validate(game) {
      const problems = [], ids = Object.keys(game.tiles), home = game.instances[0] && game.instances[0].start;
      if (!home) return problems;
      const rev = {}; ids.forEach((id) => { rev[id] = []; });
      for (const id of ids) {
        const t = game.tiles[id];
        if (!t.next.length) problems.push('dead end ' + id);
        t.next.forEach((n) => { if (!game.tiles[n]) problems.push('dangling ' + id + '->' + n); else rev[n].push(id); });
      }
      const bfs = (start, adj) => { const seen = new Set([start]), q = [start]; while (q.length) { const c = q.pop(); for (const n of adj(c)) if (!seen.has(n)) { seen.add(n); q.push(n); } } return seen; };
      const fwd = bfs(home, (id) => game.tiles[id].next.filter((n) => game.tiles[n]));
      const back = bfs(home, (id) => rev[id]);
      ids.forEach((id) => { if (!fwd.has(id)) problems.push('unreachable ' + id); if (!back.has(id)) problems.push('trapped ' + id); });
      // no two tiles share a cell
      const cells = {};
      for (const id of ids) { const c = cellOf(game.tiles[id]), k = c.x + ',' + c.y; if (cells[k]) problems.push('overlap ' + id + ' ' + cells[k]); cells[k] = id; }
      return problems;
    }
  };
  MB.Dock = Dock;
})();
