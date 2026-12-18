/* Board 2 · Monopolio de Barrio / Neighborhood Monopolee (property)
   Buy silly properties, charge rent, dodge the Bankrupt Pigeon. Points: every property you own counts.
   Because Parchi-Boom's capture rule is global, getting captured while standing on a rival's street hurts twice. */
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});
  const ink = '#2b2118';
  const S = 'stroke="' + ink + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"';

  const NAMES = [
    ['Balcón de la Tía Pepa', "Aunt Pepa's Balcony"], ['Portal del Gato Gordo', 'Fat Cat Doorway'],
    ['Kiosco de Pipas Mojadas', 'Soggy Seed Kiosk'], ['Bar Sin Tapa', 'Tapaless Bar'],
    ['Azotea del Primo Paco', "Cousin Paco's Roof"], ['Parque de las Palomas Sospechosas', 'Suspicious Pigeon Park'],
    ['Panadería La Barra Rota', 'Broken Baguette Bakery'], ['Peluquería Rizos Raros', 'Weird Curls Salon'],
    ['Lavandería El Calcetín Fugitivo', 'Fugitive Sock Laundromat'], ['Ferretería Tornillo Suelto', 'Loose Screw Hardware'],
    ['Estanco Humo Feliz', 'Happy Smoke Shop'], ['Cine Palomitas Frías', 'Cold Popcorn Cinema'],
    ['Plaza del Chisme', 'Gossip Square'], ['Fuente Que No Mana', "Fountain That Doesn't"],
    ['Garaje del Cuñado', "Brother-in-law's Garage"], ['Mercado de Pescado Dudoso', 'Dubious Fish Market'],
    ['Colegio Sin Recreo', 'Recess-less School'], ['Farmacia de Guardia Eterna', 'Forever-on-Duty Pharmacy']
  ];
  const TIER = { 3: '#d8f0c8', 4: '#c8e6f5', 5: '#f5d8e8', 6: '#f5c8a8' };
  const SHAPES = { barrio: [5, 4], plaza: [6, 5], calle: [7, 2] };

  MB.boards.register({
    id: 'monopolee',
    name: { es: 'Monopolio de Barrio', en: 'Neighborhood Monopolee' },
    blurb: { es: 'Compra calles ridículas y cobra alquiler.', en: 'Buy ridiculous streets and charge rent.' },
    palette: { base: '#c9b27a', tile: '#f6e7c8', ink },
    relics: 1,
    offers: [
      { variant: 'barrio', name: { es: 'Monopolio: Barrio', en: 'Monopolee: Block' }, blurb: { es: 'Un barrio de 14 casillas.', en: 'A 14-tile neighborhood.' } },
      { variant: 'plaza', name: { es: 'Monopolio: Plaza Mayor', en: 'Monopolee: Main Square' }, blurb: { es: 'Plaza grande, alquileres grandes.', en: 'Big square, big rents.' } },
      { variant: 'calle', name: { es: 'Monopolio: Calle Larga', en: 'Monopolee: Long Street' }, blurb: { es: 'Una calle larguísima y estrecha.', en: 'A very long, narrow street.' } }
    ],

    create(ctx) {
      const [w, h] = SHAPES[(ctx && ctx.variant) || 'barrio'] || SHAPES.barrio;
      const rng = (ctx && ctx.rng) || Math.random;
      const names = NAMES.slice().sort(() => rng() - 0.5);
      let ni = 0;
      const tiles = MB.boards.ringTiles(w, h, (i, n) => {
        if (i === Math.floor(n * 0.6)) return { type: 'pigeon' };
        if (i === Math.floor(n * 0.2)) return { type: 'rest' };
        const nm = names[ni++ % names.length], price = 3 + Math.floor(rng() * 4);
        return { type: 'prop', data: { name: { es: nm[0], en: nm[1] }, price, rent: Math.ceil(price * 0.6), owner: null, ownerColor: null } };
      });
      return { w, h, start: 't0', tiles };
    },

    tileTypes: {
      prop: {
        color: TIER[3], colorOf: (t) => TIER[(t.data && t.data.price) || 3] || TIER[3], label: null,
        icon: (t) => {
          const d = (t && t.data) || {};
          return '<g transform="translate(0 -8)"><path ' + S + ' d="M-20 2 L0 -18 L20 2 M-14 0 V16 H14 V0 M-4 16 V6 H4 V16"/></g>' +
            '<text text-anchor="middle" y="33" font-size="19" font-weight="900" fill="' + ink + '" style="font-family:var(--marker)">' + (d.price != null ? d.price : '') + '</text>' +
            (d.ownerColor ? '<g transform="translate(26 -26)"><path d="M0 22 V-14" ' + S + '/><path d="M0 -14 L22 -6 L0 4 Z" fill="' + d.ownerColor + '" stroke="' + ink + '" stroke-width="3.5" stroke-linejoin="round"/></g>' : '');
        },
        async land({ game, player, tile }) {
          const d = tile.data, name = MB.tr(d.name);
          if (!d.owner) {
            if (player.coins < d.price) { game.say('broke', { b: name }, 0.6); return; }
            const pick = await game.ask(player, {
              kind: 'choice', title: MB.t('buy_q', { name, price: d.price }),
              options: [{ id: 'y', text: MB.t('yes_buy', { price: d.price }) }, { id: 'n', text: MB.t('no_buy') }],
              auto: 'n', timeout: 30000,
              botPick: () => (player.coins - d.price >= 1 && game.rng() < 0.85 ? 'y' : 'n')
            });
            if (pick === 'y') {
              d.owner = player.id; d.ownerColor = player.color;
              await game.addCoins(player, -d.price, 'buy');
              await game.fx('note', { player, tile, text: name });
              game.say('buy', { b: name }, 1);
              game.changed();
            }
            return;
          }
          if (d.owner === player.id) { game.say('home', { b: name }, 0.4); return; }
          const owner = game.players.find((p) => p.id === d.owner);
          const pay = Math.min(d.rent, player.coins);
          if (pay > 0 && owner) {
            await game.addCoins(player, -pay, 'rent');
            await game.addCoins(owner, pay, 'rentIn');
          }
          game.say('rent', { q: owner ? owner.name : '?', b: name }, 1);
        }
      },
      rest: {
        color: '#e3d4f5', label: { es: 'VERMÚ', en: 'VERMOUTH' },
        icon: () => '<path ' + S + ' d="M-14 -14 H14 L0 6 Z M0 6 V20 M-9 20 H9"/><circle cx="6" cy="-6" r="3" fill="#c0392b" stroke="' + ink + '" stroke-width="2"/>',
        async land({ game, player }) { await game.addCoins(player, 1, 'rest'); game.say('rest', {}, 0.4); }
      },
      pigeon: {
        color: '#d9d9d9', label: { es: 'PALOMA', en: 'PIGEON' },
        icon: () => '<path ' + S + ' d="M-20 6 C-18 -12 6 -18 14 -6 L24 -10 L18 0 C16 14 0 20 -12 14 Z"/><circle cx="8" cy="-8" r="2.5" fill="' + ink + '"/><path ' + S + ' d="M-4 22 L-6 28 M4 22 L6 28"/>',
        async land({ game, player, tile }) {
          game.say('pigeon', {}, 1);
          await game.fx('note', { player, tile, text: MB.t('pigeon_fx') });
          await game.addCoins(player, -Math.min(2, player.coins), 'pigeon');
        }
      }
    },

    rules: {
      /* Every owned property is worth ceil(price / 3) points. */
      score(game, player) {
        let s = 0;
        for (const id in game.tiles) { const t = game.tiles[id]; if (t.boardId === 'monopolee' && t.type === 'prop' && t.data.owner === player.id) s += Math.ceil(t.data.price / 3); }
        return s;
      }
    },

    decorate(inst) { return MB.boards.title(this, inst); }
  });
})();
