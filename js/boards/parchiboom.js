/* Board 1 · Parchípum / Parchi-Boom  (race track)
   Rules: safe squares protect you, landing on a rival captures them (sent back to start),
   a 6 gives a bonus roll (core), BOOM tiles fling you somewhere random, coin tiles pay.
   The capture rule is GLOBAL: once other boards dock, it applies there too (unless the tile is safe). */
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});
  const ink = '#2b2118';
  const S = 'stroke="' + ink + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"';

  /* ring of 20 tiles on a 6x6 grid, clockwise from top-left */
  const N = 6;
  const path = [];
  for (let x = 0; x < N; x++) path.push([x, 0]);
  for (let y = 1; y < N; y++) path.push([N - 1, y]);
  for (let x = N - 2; x >= 0; x--) path.push([x, N - 1]);
  for (let y = N - 2; y >= 1; y--) path.push([0, y]);

  const TYPES_AT = { 0: 'start', 2: 'coin', 4: 'boom', 5: 'safe', 7: 'coin', 10: 'safe', 11: 'coin', 13: 'boom', 15: 'safe', 17: 'coin' };

  MB.boards.register({
    id: 'parchiboom',
    name: { es: 'Parchípum', en: 'Parchi-Boom' },
    blurb: { es: 'Carrera de cartón: come, huye y explota.', en: 'Cardboard race: chomp, flee and explode.' },
    palette: { base: '#d6a566', tile: '#f6e7c8', ink },
    relics: 1,
    offers: [{
      variant: 'mini',
      name: { es: 'Parchípum Mini', en: 'Parchi-Boom Mini' },
      blurb: { es: 'Un anillo extra con bombas y monedas.', en: 'A bonus ring of bombs and coins.' }
    }],

    create(ctx) {
      if (ctx && ctx.variant === 'mini') {
        const M = { 2: 'coin', 5: 'safe', 8: 'coin', 10: 'boom' };
        const tiles = MB.boards.ringTiles(4, 4, (i) => ({ type: M[i] || 'normal', flags: M[i] === 'safe' ? { safe: true } : {} }));
        return { w: 4, h: 4, start: 't0', tiles };
      }
      const tiles = path.map((p, i) => ({
        key: 't' + i, x: p[0], y: p[1],
        type: TYPES_AT[i] || 'normal',
        next: ['t' + ((i + 1) % path.length)],
        flags: (TYPES_AT[i] === 'safe' || TYPES_AT[i] === 'start') ? { safe: true } : {}
      }));
      return { w: N, h: N, start: 't0', tiles };
    },

    tileTypes: {
      normal: { color: '#f6e7c8', label: null, icon: () => '' },
      start: {
        color: '#bfe7b0', label: { es: 'SALIDA', en: 'START' },
        icon: () => '<path ' + S + ' d="M-22 4 H16 M4 -10 L18 4 L4 18"/>'
      },
      safe: {
        color: '#cfe3ff', label: { es: 'SEGURA', en: 'SAFE' },
        icon: () => '<path ' + S + ' d="M0 -22 L20 -14 V4 C20 16 8 22 0 26 C-8 22 -20 16 -20 4 V-14 Z"/><path ' + S + ' d="M-8 2 L-2 9 L10 -6"/>'
      },
      coin: {
        color: '#ffe38a', label: { es: 'MONEDAS', en: 'COINS' },
        icon: () => '<circle cx="0" cy="0" r="19" ' + S + '/><path ' + S + ' d="M-7 -8 C-12 -3 -2 0 -2 0 C-2 0 8 3 5 9 M0 -13 V14"/>',
        async land({ game, player }) {
          await game.addCoins(player, 2, 'coin');
          game.say('coin', {}, 0.4);
        }
      },
      boom: {
        color: '#ffb4a2', label: { es: '¡BOOM!', en: 'BOOM!' },
        icon: () => '<circle cx="-3" cy="6" r="16" fill="' + ink + '" stroke="' + ink + '" stroke-width="3"/><path ' + S + ' d="M8 -6 C14 -16 18 -14 22 -20"/><path stroke="#ff7b00" stroke-width="4" stroke-linecap="round" d="M22 -28 V-20 M16 -24 H28 M17 -29 L27 -19 M27 -29 L17 -19"/>',
        async land({ game, player, tile, depth }) {
          game.say('boom', {}, 1);
          await game.fx('boom', { player, tile });
          await game.addCoins(player, -1, 'boom');
          const cands = game.tilesOfInst(tile.inst).filter((t) => t.id !== tile.id && ['normal', 'coin', 'safe'].includes(t.type));
          if (!cands.length) return;
          const dest = game.pick(cands);
          await game.teleport(player, dest.id, 'boom');
          await game.resolveLanding(player, (depth || 0) + 1);
        }
      }
    },

    rules: {
      /* Capture: landing on a rival on a non-safe tile sends them back to start and steals 1 coin. */
      async afterLand({ game, player, tile }) {
        if (tile.flags && tile.flags.safe) {
          if (tile.type === 'safe') game.say('safe', {}, 0.3);
          return;
        }
        const victims = game.playersAt(tile.id).filter((o) => o !== player);
        for (const v of victims) {
          game.say('capture', { q: v.name }, 1);
          await game.fx('capture', { player, victim: v, tile });
          if (v.coins > 0) { v.coins -= 1; await game.addCoins(player, 1, 'steal'); }
          await game.sendToStart(v);
        }
      }
    },

    decorate(inst) {
      if (inst.variant === 'mini') return MB.boards.title(this, inst);
      const b = inst.bounds, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const name = MB.tr(this.name).toUpperCase();
      return '<g transform="translate(' + cx + ' ' + cy + ') rotate(-4)">' +
        '<text class="doodle-title" text-anchor="middle" y="-6" font-size="46">' + name + '</text>' +
        '<path d="M-150 14 C-90 28 -40 6 20 20 S110 10 150 22" ' + S + ' stroke-width="4"/>' +
        '<g transform="translate(0 78) rotate(8)">' +
          '<rect x="-30" y="-30" width="60" height="60" rx="12" fill="#fff" ' + S + '/>' +
          '<circle cx="-14" cy="-14" r="5" fill="' + ink + '"/><circle cx="14" cy="14" r="5" fill="' + ink + '"/><circle cx="0" cy="0" r="5" fill="' + ink + '"/>' +
          '<circle cx="14" cy="-14" r="5" fill="' + ink + '"/><circle cx="-14" cy="14" r="5" fill="' + ink + '"/>' +
        '</g></g>';
    }
  });
})();
