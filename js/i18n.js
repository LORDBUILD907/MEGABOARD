/* MEGABOARD · i18n. Two languages: es / en. Default = browser language (saved choice wins). */
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});

  const dict = {
    es: {
      title: 'MEGATABLERO', subtitle: 'El tablero que no para de crecer',
      host_btn: 'Anfitrión (TV / portátil)', join_btn: 'Unirse con el móvil',
      code_ph: 'CÓDIGO', go: '¡Vamos!', how_title: 'Cómo se juega',
      how_text: 'Una pantalla grande hace de mesa y cada móvil es el mando. Al final de cada ronda se pega un tablero nuevo al mega tablero. ¡Y las reglas se mezclan!',
      lobby_title: 'Sala de espera', room: 'Sala', scan: 'Escanea con el móvil o entra en',
      enter_code: 'e introduce el código', players: 'Jugadores', waiting_players: 'Esperando jugadores…',
      language: 'Idioma', length: 'Duración', quick: 'Rápida', normal: 'Normal', marathon: 'Maratón',
      rounds: 'rondas', add_bot: '+ Bot', solo: 'Modo solo (con bots)', preview: 'Móvil de prueba',
      start: '¡Empezar!', need_two: 'Se necesitan al menos 2 jugadores', kick: 'Echar',
      bot: 'bot', away: 'sin conexión', round: 'Ronda', of: 'de', turn_of: 'Turno de',
      roll: '¡TIRA!', roll_hint: 'toca o sacude el móvil', your_turn: '¡Te toca!',
      wait_turn: 'Le toca a', wait_start: 'Esperando a que empiece la partida…',
      name_ph: 'Tu nombre', join: 'Entrar', joining: 'Entrando…', connecting: 'Conectando…',
      reconnecting: 'Reconectando…', connected: 'Conectado', err_room: 'No encuentro esa sala. ¿Código correcto?',
      err_taken: 'Ese nombre ya lo usa otro móvil.', err_full: 'La sala está llena.', err_started: 'La partida ya empezó.',
      err_name: 'Pon un nombre.', coins: 'monedas', relics: 'reliquias', points: 'puntos',
      game_over: '¡Fin de la partida!', winner: 'Ganador', play_again: 'Otra partida', you_are: 'Eres',
      place: 'Puesto', shake_on: 'Activar sacudida', mute: 'Silencio', fullscreen: 'Pantalla completa',
      round_start: 'Ronda {n}', last_round: '¡Última ronda!', board_parchi: 'Parchi-Boom',
      lap_bonus: 'Vuelta completa', start_tile: 'SALIDA', safe_tile: 'SEGURA', boom_tile: '¡BOOM!',
      coin_tile: 'MONEDAS', host_closed: 'El anfitrión cerró la sala.', lobby_hint: 'Mira la pantalla grande',
      deploy: 'Para jugar en el móvil, aloja esta carpeta en HTTPS (GitHub Pages) y abre host.html.',
      back: 'Volver', ready: 'Listo', seat: 'Asiento', rejoined: 'Has vuelto a la partida',
      tested_by: 'Hecho con cartón y mala leche',
      dock_phase: '¡FASE DE ACOPLE!', vote_title: 'Vota la próxima pieza', vote_wait: 'Voto enviado. Esperando al resto…',
      votes_word: 'votos', tie_duel: '¡Empate! Duelo de dados', winner_piece: 'Gana', leader_picks: '{p} elige dónde pegarla',
      choose_where: 'Elige lado y giro', side_N: 'Arriba', side_E: 'Derecha', side_S: 'Abajo', side_W: 'Izquierda',
      rot_label: 'Giro', confirm: '¡PEGAR!', buy_q: '¿Comprar {name} por {price}?', yes_buy: 'Comprar ({price})', no_buy: 'Paso',
      fork_q: '¡Bifurcación! ¿Por dónde?', go_to: 'Ir a {b}', stay_in: 'Seguir en {b}', pigeon_fx: '¡PLOP!',
      thinking: 'pensando…', voted: 'votó', waiting_leader: 'Esperando al líder…'
    },
    en: {
      title: 'MEGABOARD', subtitle: 'The board that keeps on growing',
      host_btn: 'Host (TV / laptop)', join_btn: 'Join with your phone',
      code_ph: 'CODE', go: "Let's go!", how_title: 'How it works',
      how_text: 'A big screen is the table and every phone is a controller. After each round a brand new board gets taped onto the mega board. And the rules mix together!',
      lobby_title: 'Lobby', room: 'Room', scan: 'Scan with your phone or open',
      enter_code: 'and enter the code', players: 'Players', waiting_players: 'Waiting for players…',
      language: 'Language', length: 'Length', quick: 'Quick', normal: 'Normal', marathon: 'Marathon',
      rounds: 'rounds', add_bot: '+ Bot', solo: 'Solo test (with bots)', preview: 'Test phone',
      start: 'Start!', need_two: 'At least 2 players needed', kick: 'Kick',
      bot: 'bot', away: 'offline', round: 'Round', of: 'of', turn_of: 'Turn:',
      roll: 'ROLL!', roll_hint: 'tap or shake your phone', your_turn: "It's your turn!",
      wait_turn: 'Now playing:', wait_start: 'Waiting for the game to start…',
      name_ph: 'Your name', join: 'Join', joining: 'Joining…', connecting: 'Connecting…',
      reconnecting: 'Reconnecting…', connected: 'Connected', err_room: "Can't find that room. Right code?",
      err_taken: 'Another phone is already using that name.', err_full: 'The room is full.', err_started: 'The game already started.',
      err_name: 'Type a name.', coins: 'coins', relics: 'relics', points: 'points',
      game_over: 'Game over!', winner: 'Winner', play_again: 'Play again', you_are: "You're",
      place: 'Place', shake_on: 'Enable shake', mute: 'Mute', fullscreen: 'Fullscreen',
      round_start: 'Round {n}', last_round: 'Final round!', board_parchi: 'Parchi-Boom',
      lap_bonus: 'Lap bonus', start_tile: 'START', safe_tile: 'SAFE', boom_tile: 'BOOM!',
      coin_tile: 'COINS', host_closed: 'The host closed the room.', lobby_hint: 'Look at the big screen',
      deploy: 'To play on phones, host this folder over HTTPS (GitHub Pages) and open host.html.',
      back: 'Back', ready: 'Ready', seat: 'Seat', rejoined: 'You are back in the game',
      tested_by: 'Made with cardboard and bad vibes',
      dock_phase: 'DOCK PHASE!', vote_title: 'Vote for the next piece', vote_wait: 'Vote sent. Waiting for the others…',
      votes_word: 'votes', tie_duel: 'Tie! Dice duel', winner_piece: 'Winner', leader_picks: '{p} picks where to tape it',
      choose_where: 'Pick a side and rotation', side_N: 'Up', side_E: 'Right', side_S: 'Down', side_W: 'Left',
      rot_label: 'Rotation', confirm: 'TAPE IT!', buy_q: 'Buy {name} for {price}?', yes_buy: 'Buy ({price})', no_buy: 'Pass',
      fork_q: 'Fork! Which way?', go_to: 'Go to {b}', stay_in: 'Stay in {b}', pigeon_fx: 'SPLAT!',
      thinking: 'thinking…', voted: 'voted', waiting_leader: 'Waiting for the leader…'
    }
  };

  MB.dict = dict;
  MB.lang = 'en';

  MB.detectLang = function () {
    try { const s = localStorage.getItem('mb_lang'); if (s === 'es' || s === 'en') return s; } catch (e) {}
    const n = (typeof navigator !== 'undefined' && navigator.language || 'en').toLowerCase();
    return n.startsWith('es') ? 'es' : 'en';
  };

  MB.t = function (key, params) {
    let s = (dict[MB.lang] && dict[MB.lang][key]) || dict.en[key] || key;
    if (params) for (const k in params) s = s.split('{' + k + '}').join(params[k]);
    return s;
  };

  /** Resolve a {es,en} text object (or plain string). */
  MB.tr = function (o) {
    if (o == null) return '';
    if (typeof o === 'string') return o;
    return o[MB.lang] || o.en || o.es || '';
  };

  MB.applyDom = function (root) {
    root = root || document;
    root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = MB.t(el.dataset.i18n); });
    root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = MB.t(el.dataset.i18nPh); });
    root.querySelectorAll('[data-lang-btn]').forEach((el) => { el.classList.toggle('on', el.dataset.langBtn === MB.lang); });
  };

  MB.setLang = function (l, silent) {
    if (l !== 'es' && l !== 'en') return;
    MB.lang = l;
    if (typeof document !== 'undefined') {
      document.documentElement.lang = l;
      MB.applyDom();
    }
    try { localStorage.setItem('mb_lang', l); } catch (e) {}
    if (!silent && MB.onLang) MB.onLang(l);
  };

  if (typeof document !== 'undefined') MB.lang = MB.detectLang();
})();
