/* MEGABOARD · host controller: lobby, network, game view. The host is the single source of truth. */
(function () {
  const MB = globalThis.MB;
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let seats = [];            // lobby seats (become game players on start)
  let game = null, renderer = null, net = null, roomCode = null, length = 'normal';
  const prevScore = {};

  const players = () => (game ? game.players : seats);
  const byConn = (c) => players().find((p) => p.conn === c);
  const byId = (id) => players().find((p) => p.id === id);
  const humans = () => players().filter((p) => !p.bot);
  const dieName = () => (MB.lang === 'es' ? 'Señor Dado' : 'Mr. Die');

  /* ============ QR ============ */
  function qrSvg(text) {
    const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
    const n = qr.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
    return '<svg viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" shape-rendering="crispEdges"><rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><path d="' + d + '" fill="#2b2118"/></svg>';
  }
  function joinUrl() { return new URL('play.html?room=' + roomCode, location.href).href; }

  /* ============ networking ============ */
  function send(p, msg) { if (p && p.conn && !p.bot) net.send(p.conn, msg); }

  function onMsg(conn, m) {
    if (!m || !m.t) return;
    if (m.t === 'join') return onJoin(conn, m);
    const p = byConn(conn); if (!p) { net.send(conn, { t: 'rejected', reason: 'unknown' }); return; }
    p.lastSeen = Date.now();
    if (!p.connected) setConnected(p, true);
    if (m.t === 'ping') net.send(conn, { t: 'pong' });
    else if (m.t === 'roll') { if (game) game.submitRoll(p.id); }
    else if (m.t === 'answer') { if (game) game.answer(p.id, m.qid, m.id); }
    else if (m.t === 'preview') { if (game) game.preview(p.id, m.qid, m.id); }
  }

  function onClose(conn) { const p = byConn(conn); if (p && p.conn === conn) setConnected(p, false); }

  function onJoin(conn, m) {
    const name = String(m.name || '').replace(/\s+/g, ' ').trim().slice(0, 12);
    if (!name) return net.send(conn, { t: 'rejected', reason: 'name' });
    const existing = players().find((p) => !p.bot && p.name.toLowerCase() === name.toLowerCase());
    let p;
    if (existing) {
      const live = existing.connected && existing.conn && existing.conn.open && existing.conn !== conn;
      if (live && m.token !== existing.token) return net.send(conn, { t: 'rejected', reason: 'taken' });
      if (existing.conn && existing.conn !== conn) { try { existing.conn.close(); } catch (e) {} }
      existing.conn = conn; existing.token = m.token || existing.token; p = existing;
      const was = existing.connected; existing.lastSeen = Date.now();
      setConnected(existing, true, was);
      send(p, { t: 'welcome', id: p.id, name: p.name, color: p.color, avatar: p.avatar, lang: MB.lang, room: roomCode, rejoin: true });
    } else {
      if (game) return net.send(conn, { t: 'rejected', reason: 'started' });
      if (seats.length >= 4) return net.send(conn, { t: 'rejected', reason: 'full' });
      p = newSeat(name, false); p.conn = conn; p.token = m.token; p.connected = true; p.lastSeen = Date.now();
      seats.push(p);
      send(p, { t: 'welcome', id: p.id, name: p.name, color: p.color, avatar: p.avatar, lang: MB.lang, room: roomCode });
      MB.audio.tick();
    }
    if (game) { send(p, game.phoneState(p)); renderScoreboard(); } else { renderLobby(); broadcastLobby(); }
  }

  function setConnected(p, v, wasOverride) {
    const was = wasOverride != null ? wasOverride : p.connected;
    p.connected = v;
    if (v && !was && game) { game.turnPlayer && game.say('back', { p: p.name }, 1); send(p, game.phoneState(p)); }
    if (game) { game.changed(); } else { renderLobby(); broadcastLobby(); }
  }

  setInterval(() => {
    const now = Date.now();
    for (const p of humans()) if (p.connected && now - (p.lastSeen || 0) > 9000) setConnected(p, false);
  }, 2000);

  function lobbyMsg(p) {
    return { t: 'lobby', lang: MB.lang, length, rounds: MB.LENGTHS[length], players: seats.map(pub) };
  }
  const pub = (p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, bot: p.bot, connected: p.connected });
  function broadcastLobby() { for (const p of humans()) send(p, lobbyMsg(p)); }

  let bq = null;
  function queueBroadcast() {
    if (bq) return;
    bq = setTimeout(() => { bq = null; if (game) for (const p of humans()) send(p, game.phoneState(p)); }, 40);
  }

  /* ============ seats ============ */
  function freeSlot() { for (let i = 0; i < 4; i++) if (!seats.some((s) => s.slot === i)) return i; return -1; }
  function newSeat(name, bot) {
    const slot = freeSlot();
    return { id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), name, bot, slot, color: MB.COLORS[slot], avatar: slot, connected: !!bot, conn: null, token: null, lastSeen: 0 };
  }
  function addBot() {
    if (seats.length >= 4) return;
    const used = seats.map((s) => s.name), name = MB.BOT_NAMES.find((n) => !used.includes(n)) || 'Bot ' + seats.length;
    seats.push(newSeat(name, true)); renderLobby(); broadcastLobby();
  }
  function kick(id) {
    const p = seats.find((s) => s.id === id); if (!p) return;
    if (p.conn) { send(p, { t: 'rejected', reason: 'kicked' }); setTimeout(() => { try { p.conn.close(); } catch (e) {} }, 200); }
    seats = seats.filter((s) => s !== p); renderLobby(); broadcastLobby();
  }

  /* ============ lobby UI ============ */
  function renderLobby() {
    const ul = $('plist'); ul.innerHTML = '';
    seats.forEach((p) => {
      const li = document.createElement('li'); li.className = 'paper' + (p.connected ? '' : ' off');
      li.innerHTML = MB.art.avatar(p.avatar, p.color) + '<span class="nm"></span>';
      li.querySelector('.nm').textContent = p.name;
      if (p.bot || !p.connected) { const s = document.createElement('small'); s.textContent = p.bot ? MB.t('bot') : MB.t('away'); li.querySelector('.nm').appendChild(document.createTextNode(' ')); li.querySelector('.nm').appendChild(s); }
      const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.title = MB.t('kick'); x.onclick = () => kick(p.id); li.appendChild(x);
      ul.appendChild(li);
    });
    if (!seats.length) { const li = document.createElement('li'); li.className = 'paper'; li.style.opacity = '.6'; li.textContent = MB.t('waiting_players'); ul.appendChild(li); }
    ['quick', 'normal', 'marathon'].forEach((k) => {
      const b = $('len-' + k); b.textContent = MB.t(k) + ' (' + MB.LENGTHS[k] + ')'; b.classList.toggle('on', k === length);
    });
    $('startBtn').disabled = seats.length < 2;
    $('btnBot').disabled = seats.length >= 4;
    $('starthint').textContent = seats.length < 2 ? MB.t('need_two') : '';
  }

  /* ============ game view (called by the engine) ============ */
  let bubbleTimer = null;
  function showBubble(text) {
    $('bubblename').textContent = dieName(); $('bubbletext').textContent = text;
    const b = $('bubble'); b.classList.add('show');
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => b.classList.remove('show'), 3200 + text.length * 55);
  }

  function renderScoreboard() {
    if (!game) return;
    const snap = game.snapshot(); $('sbtitle').textContent = MB.t('players');
    const sorted = snap.players.slice();
    $('sbrows').innerHTML = '';
    sorted.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'srow' + (p.id === snap.turnId ? ' turn' : '') + (p.connected ? '' : ' off') + (prevScore[p.id] != null && prevScore[p.id] !== p.score ? ' bump' : '');
      row.innerHTML = MB.art.avatar(p.avatar, p.color) + '<span class="nm"></span><span class="sc">' + p.score + '</span><span class="sub"></span>';
      row.querySelector('.nm').textContent = p.name;
      row.querySelector('.sub').innerHTML = p.coins + ' ' + MB.art.coinIcon().replace('width="26" height="26"', 'width="13" height="13"') + ' · ' + p.relics + ' ' + MB.art.gemIcon(13);
      $('sbrows').appendChild(row); prevScore[p.id] = p.score;
    });
  }

  function renderBars(snap) {
    $('roundtxt').textContent = snap.round ? MB.t('round') + ' ' + snap.round + ' / ' + snap.total : '';
    const names = game ? game.instances.map((i) => MB.tr(MB.boards.get(i.boardId).name)) : [];
    $('roundsub').textContent = names.length > 2 ? names[0] + ' + ' + (names.length - 1) : names.join(' + ');
    const tp = snap.players.find((p) => p.id === snap.turnId);
    $('turnbar').style.display = tp ? 'flex' : 'none';
    if (tp) { $('turnchip').style.background = tp.color; $('turntxt').textContent = snap.phase === 'dock' ? MB.t('leader_picks', { p: tp.name }) : MB.t('turn_of') + ' ' + tp.name; }
  }

  const view = {
    sync(snap) { renderer.sync(snap); renderScoreboard(); renderBars(snap); },
    say(text) { showBubble(text); },
    async banner(big, small) {
      $('bannerbig').textContent = big; $('bannersmall').textContent = small || '';
      const b = $('banner'); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
      await sleep(1500); b.classList.remove('on');
    },
    async turnStart(p) {
      const tile = game.tile(p.pos); renderer.follow(tile); MB.audio.tick(); await sleep(450);
    },
    async rollDice(p, v) {
      const d = $('bigdie'); d.innerHTML = MB.art.dieFace(1); d.className = 'hud on tumble';
      MB.audio.dice();
      const t0 = Date.now(), faces = setInterval(() => { d.innerHTML = MB.art.dieFace(1 + Math.floor(Math.random() * 6)); d.className = 'hud on tumble'; }, 110);
      await sleep(900); clearInterval(faces);
      d.innerHTML = MB.art.dieFace(v); d.className = 'hud on land'; MB.audio.land();
      await sleep(700); d.className = 'hud';
    },
    hop: (p, f, t, l) => renderer.hop(p, f, t, l),
    teleport: (p, f, t, s) => renderer.teleport(p, f, t, s),
    fx: (type, d) => renderer.fx(type, d),
    /* ----- dock phase overlay ----- */
    voteOpen(plist, pool) {
      $('dbTitle').textContent = MB.t('dock_phase'); $('dbSub').textContent = MB.t('vote_title');
      $('dbChips').innerHTML = ''; $('dbCards').innerHTML = '';
      plist.forEach((p) => {
        const c = document.createElement('div'); c.className = 'chip2 paper'; c.id = 'chip-' + p.id;
        c.innerHTML = MB.art.avatar(p.avatar, p.color) + '<span class="nm"></span><small>' + MB.t('thinking') + '</small>';
        c.querySelector('.nm').textContent = p.name; $('dbChips').appendChild(c);
      });
      pool.forEach((o) => {
        const c = document.createElement('div'); c.className = 'ocard paper'; c.id = 'oc-' + o.id.replace(/[^a-z0-9]/gi, '_');
        c.innerHTML = MB.art.thumb(o.thumb) + '<div class="nm"></div><div class="bl"></div>';
        c.querySelector('.nm').textContent = MB.tr(o.name); c.querySelector('.bl').textContent = MB.tr(o.blurb); $('dbCards').appendChild(c);
      });
      const b = $('dockbox'); b.classList.remove('fade'); b.classList.add('on');
    },
    voteProgress(p) {
      const c = $('chip-' + p.id); if (!c) return; c.classList.add('done'); c.querySelector('small').textContent = MB.t('voted'); MB.audio.tick();
    },
    async voteReveal(tally) {
      const mx = Math.max(...tally.map((t) => t.count));
      tally.forEach((t) => {
        const c = $('oc-' + t.offer.id.replace(/[^a-z0-9]/gi, '_')); if (!c) return;
        if (t.count) { const b = document.createElement('div'); b.className = 'cnt'; b.textContent = t.count; c.appendChild(b); }
        c.classList.toggle('dim', t.count < mx);
      });
      $('dbSub').textContent = MB.t('votes_word') + '!'; MB.audio.coin();
      await sleep(1900);
    },
    async duel(rolls, tie) {
      $('dbSub').textContent = MB.t('tie_duel');
      document.querySelectorAll('#dbCards .dd').forEach((e) => e.remove());
      document.querySelectorAll('#dbCards .ocard').forEach((e) => { e.classList.remove('dim', 'duel'); });
      rolls.forEach((r) => { const c = $('oc-' + r.key.replace(/[^a-z0-9]/gi, '_')); if (c) c.classList.add('duel'); });
      MB.audio.dice(); await sleep(900);
      rolls.forEach((r) => { const c = $('oc-' + r.key.replace(/[^a-z0-9]/gi, '_')); if (c) { const d = document.createElement('div'); d.className = 'dd'; d.innerHTML = MB.art.dieFace(r.v); c.appendChild(d); } });
      MB.audio.land(); await sleep(tie ? 1500 : 1200);
    },
    async voteWinner(offer) {
      document.querySelectorAll('#dbCards .ocard').forEach((e) => e.classList.remove('duel', 'dim'));
      const key = 'oc-' + offer.id.replace(/[^a-z0-9]/gi, '_');
      document.querySelectorAll('#dbCards .ocard').forEach((e) => { if (e.id === key) e.classList.add('win'); else e.classList.add('dim'); });
      $('dbSub').textContent = MB.t('winner_piece') + ': ' + MB.tr(offer.name); MB.audio.fanfare();
      await sleep(2000); $('dockbox').classList.remove('on');
    },
    dockLeader() { /* turn bar already shows the leader */ },
    dockPreview(piece, cand) { renderer.showGhost(cand || null); if (cand) MB.audio.tick(); },
    async dockPiece(inst) { await renderer.slapIn(inst); renderer.follow(null); },
    async gameOver(results) {
      MB.audio.fanfare();
      const ol = $('overlist'); ol.innerHTML = '';
      results.forEach((r, i) => {
        const li = document.createElement('li'); li.className = 'paper';
        li.innerHTML = '<b>' + (i + 1) + '.</b>' + MB.art.avatar(r.avatar, r.color) + '<span class="nm"></span><span class="sc">' + r.score + ' ' + MB.t('points') + '</span>';
        li.querySelector('.nm').textContent = r.name; ol.appendChild(li);
      });
      $('over').classList.add('on');
    }
  };

  /* ============ start / restart ============ */
  function startGame() {
    if (seats.length < 2) return;
    MB.audio.unlock();
    game = new MB.Game(view, {
      rounds: MB.LENGTHS[length], lang: MB.lang,
      onChange: queueBroadcast,
      emit: (type, data, pid) => { const p = byId(pid); if (p) send(p, Object.assign({ t: 'ev', type }, data)); }
    });
    seats.forEach((s) => {
      const p = game.addPlayer(s); p.conn = s.conn; p.token = s.token; p.lastSeen = s.lastSeen; p.slot = s.slot; p.connected = s.connected;
    });
    seats = game.players;
    game.addBoard('parchiboom', 0, 0);
    $('lobby').style.display = 'none'; $('stage').classList.add('on'); $('over').classList.remove('on'); $('dockbox').classList.remove('on');
    $('narratorDie').innerHTML = MB.art.narratorDie();
    renderer.setGame(game);
    queueBroadcast();
    game.run().catch((e) => console.error('game crashed', e));
  }

  function backToLobby() {
    if (game) { game.stop(); seats = game.players.map((p) => Object.assign({}, p)); game = null; }
    $('over').classList.remove('on'); $('stage').classList.remove('on'); $('lobby').style.display = 'flex'; $('dockbox').classList.remove('on');
    $('bubble').classList.remove('show');
    renderLobby(); broadcastLobby();
  }

  /* ============ init ============ */
  /** If GitHub Pages is missing a file (404), say which one instead of crashing mysteriously. */
  function missingFiles() {
    const m = [];
    if (typeof Peer === 'undefined') m.push('js/vendor/peerjs.min.js');
    if (typeof qrcode === 'undefined') m.push('js/vendor/qrcode.js');
    if (!MB.art) m.push('js/art.js');
    if (!MB.audio) m.push('js/audio.js');
    if (!MB.narrator) m.push('js/narrator.js');
    if (!MB.boards) m.push('js/boards.js');
    if (!MB.Dock) m.push('js/dock.js');
    if (MB.boards && !MB.boards.get('parchiboom')) m.push('js/boards/parchiboom.js');
    if (MB.boards && !MB.boards.get('monopolee')) m.push('js/boards/monopolee.js');
    if (!MB.Game) m.push('js/engine.js');
    if (!MB.HostNet) m.push('js/net.js');
    if (!MB.Renderer) m.push('js/render.js');
    return m;
  }

  async function init() {
    MB.setLang(MB.detectLang(), true);
    const missing = missingFiles();
    if (missing.length) { $('warn').textContent = 'Missing files on the server (404): ' + missing.join(', ') + '. Upload the full folder, keeping the js/ and css/ subfolders.'; MB.applyDom(); return; }
    MB.applyDom();
    renderer = new MB.Renderer($('board-svg'), $('stage'));
    renderLobby();

    if (location.protocol === 'file:') $('warn').textContent = MB.t('deploy');
    try {
      net = new MB.HostNet({ onMsg, onClose, onError: (e) => console.warn('peer error', e) });
      roomCode = await net.open();
    } catch (e) {
      $('warn').textContent = 'Network error: ' + (e && e.type || e); console.error(e); return;
    }
    $('roomcode').textContent = roomCode; $('chipcode').textContent = roomCode;
    $('joinurl').textContent = joinUrl().replace(/^https?:\/\//, '');
    const q = qrSvg(joinUrl()); $('qrbox').innerHTML = q; $('chipqr').innerHTML = q;

    document.querySelectorAll('[data-lang-btn]').forEach((b) => b.addEventListener('click', () => {
      MB.setLang(b.dataset.langBtn); renderLobby(); broadcastLobby();
    }));
    ['quick', 'normal', 'marathon'].forEach((k) => $('len-' + k).addEventListener('click', () => { length = k; renderLobby(); broadcastLobby(); }));
    $('btnBot').onclick = addBot;
    $('btnSolo').onclick = () => {
      const needed = 2 - seats.filter((s) => s.bot).length - seats.filter((s) => !s.bot && s.name !== 'Tester').length;
      for (let i = 0; i < needed; i++) addBot();
      openPhone(true);
    };
    $('startBtn').onclick = startGame;
    $('againBtn').onclick = backToLobby;
    $('btnPhone').onclick = () => openPhone();
    $('phoneX').onclick = () => $('phonebox').classList.remove('on');
    $('btnMute').onclick = () => { MB.audio.setMuted(!MB.audio.muted); $('btnMute').classList.toggle('on', MB.audio.muted); };
    $('btnFs').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); };
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && game && game.turnPlayer) { e.preventDefault(); game.submitRoll(game.turnPlayer.id); }   // host override roll
      if (e.key === 'm') $('btnMute').click();
    });
    MB.onLang = () => { if (game) { renderer.rebuild(); renderScoreboard(); } };
  }

  function openPhone(reload) {
    const f = $('phoneframe'), pb = $('phonebox');
    if (!f.src || reload) f.src = 'play.html?room=' + roomCode + '&name=Tester&solo=1';
    pb.classList.add('on');
  }

  init();
})();
