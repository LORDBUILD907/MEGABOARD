/* MEGABOARD · board module registry.

   A board is a self-contained module registered with MB.boards.register({...}). To add a new board later
   (sliding maze, battleship, mansion, trivia wheel, candy path...) create js/boards/<name>.js, register it,
   and add one <script> tag. The core never needs editing.

   BOARD DEFINITION
   ----------------
   {
     id: 'parchiboom',
     name:  {es, en},               // parody name
     blurb: {es, en},               // one-liner shown on the vote card / banner
     palette: { base, tile, ink },  // cardboard tint of the piece
     relics: 1,                     // relic spawn slots the piece brings
     create(ctx) -> {               // ctx = { rng }
        w, h,                       // size in grid cells (1 cell = 100 world px)
        start: 'key',               // tile where players spawn / get sent back to
        tiles: [{ key, x, y, type, next:[keys], flags:{safe:true,...}, data:{} }]
        // Stage 2 adds: ports (docking edges) and in/out tiles for splicing into the mega path.
     },
     tileTypes: {
        <type>: { color, label:{es,en}, icon(label) -> svg string (centered at 0,0, ~60 units),
                  async land(ctx) }   // ctx = { game, player, tile, depth }
     },
     rules: {                       // GLOBAL rules: they apply on every tile of the mega board once this board is docked.
        async afterLand(ctx) {},    // this is how rules from different boards interact
        async onPass(ctx) {},       // (reserved) fires for each tile walked over
        score(game, player) -> n    // (optional) extra points, e.g. property value
     },
     decorate(inst) -> svg string   // marker doodles on the cardboard (inst.bounds gives world rect)
   }
*/
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});
  const store = {};
  MB.boards = {
    register(def) { store[def.id] = def; return def; },
    get(id) { return store[id]; },
    list() { return Object.keys(store).map((k) => store[k]); },

    /** Cells of a w x h rectangular ring in clockwise order, starting top-left. */
    ring(w, h) {
      const pts = [];
      for (let x = 0; x < w; x++) pts.push([x, 0]);
      for (let y = 1; y < h; y++) pts.push([w - 1, y]);
      if (h > 1) for (let x = w - 2; x >= 0; x--) pts.push([x, h - 1]);
      if (w > 1) for (let y = h - 2; y >= 1; y--) pts.push([0, y]);
      return pts;
    },
    /** Ring tiles; spec(i, n) -> { type, flags?, data? }. The path is a closed cycle (tile i -> tile i+1). */
    ringTiles(w, h, spec) {
      const pts = MB.boards.ring(w, h), n = pts.length;
      return pts.map((p, i) => {
        const s = spec(i, n) || { type: 'normal' };
        return { key: 't' + i, x: p[0], y: p[1], type: s.type, next: ['t' + ((i + 1) % n)], flags: s.flags || {}, data: s.data || {} };
      });
    },
    /** Marker title for a piece: centered when it has an interior, on the top margin otherwise. */
    title(def, inst) {
      const b = inst.bounds, name = MB.tr(def.name).toUpperCase(), roomy = inst.w >= 4 && inst.h >= 4;
      const fs = roomy ? Math.min(46, ((inst.w - 2) * 100) / (name.length * 0.62)) : 20;
      const x = b.x + b.w / 2, y = roomy ? b.y + b.h / 2 : b.y - 10;
      return '<text class="doodle-title" text-anchor="middle" x="' + x + '" y="' + y + '" font-size="' + fs.toFixed(0) + '" transform="rotate(' + (roomy ? -4 : -1) + ' ' + x + ' ' + y + ')">' + name + '</text>';
    }
  };
})();
