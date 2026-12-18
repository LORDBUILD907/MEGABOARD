/* MEGABOARD · phone controller. Sends inputs only; renders whatever the host tells it. */
(function () {
  const MB = globalThis.MB;
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const room = (q.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const solo = q.get('solo') === '1';

  let answered = 0, dockSel = null;
  let net = null, me = null, st = null, joined = false, rolling = false, lastRoll = null, wantName = '';
  let shake = 'unknown';   // unknown | on | needperm
  let token = '';
  try { token = localStorage.getItem('mb_tok') || ''; if (!token) { token = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('mb_tok', token); } } catch (e) { token = Math.random().toString(36).slice(2); }
  if (solo) token = 'solo-' + token;

  function show(id) { document.querySelectorAll('.pscreen').forEach((s) => s.classList.toggle('on', s.id === id)); }
  function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function setStatus(txt) { const s = $('status'); s.textContent = txt || ''; s.classList.toggle('on', !!txt); }

  /* ---------- shake to roll ---------- */
  let lastAcc = null, lastShake = 0;
  function onMotion(e) {
    const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
    if (lastAcc) {
      const d = Math.abs(a.x - lastAcc.x) + Math.abs(a.y - lastAcc.y) + Math.abs(a.z - lastAcc.z);
      if (d > 34 && Date.now() - lastShake > 1200 && canRoll()) { lastShake = Date.now(); doRoll(); }
    }
    lastAcc = { x: a.x, y: a.y, z: a.z };
  }
  function enableShake() {
    if (typeof DeviceMotionEvent === 'undefined') return;
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      DeviceMotionEvent.requestPermission().then((r) => {
        if (r === 'granted') { window.addEventListener('devicemotion', onMotion); shake = 'on'; } else shake = 'needperm';
        render();
      }).catch(() => { shake = 'needperm'; render(); });
    } else { window.addEventListener('devicemotion', onMotion); shake = 'on'; }
  }
  async function keepAwake() { try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) {} }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && joined) keepAwake(); });

  /* ---------- networking ---------- */
  function connect(name) {
    wantName = name;
    if (net) net.stop();
    net = new MB.ClientNet({
      room,
      onOpen: () => net.send({ t: 'join', name: wantName, token }),
      onMsg: onMsg,
      onStatus: (s) => {
        if (s === 'open') setStatus('');
        else if (s === 'noroom') { setStatus(MB.t('err_room')); if (!joined) { $('joinErr').textContent = MB.t('err_room'); $('joinBtn').disabled = false; } }
        else if (s === 'reconnecting') setStatus(MB.t('reconnecting'));
        else setStatus(MB.t('connecting'));
      }
    });
    net.start();
  }

  function onMsg(m) {
    switch (m.t) {
      case 'welcome':
        me = m; joined = true; setLang(m.lang);
        try { localStorage.setItem('mb_name', m.name); if (!solo) localStorage.setItem('mb_room_' + room, m.name); } catch (e) {}
        keepAwake(); $('joinErr').textContent = '';
        show('s-lobby'); renderLobby({ players: [] });
        break;
      case 'rejected': return onRejected(m.reason);
      case 'lobby': setLang(m.lang); st = null; renderLobby(m); break;
      case 's': st = m; setLang(m.lang); render(); break;
      case 'ev':
        if (m.type === 'rolled') { rolling = false; lastRoll = m.v; if (st) st.prompt = 'wait'; buzz([60, 40, 140]); render(); }
        else if (m.type === 'buzz') buzz(m.pattern || [200]);
        break;
    }
  }

  function onRejected(reason) {
    if (reason === 'unknown' && me) { net.send({ t: 'join', name: wantName, token }); return; }
    joined = false;
    const key = { taken: 'err_taken', full: 'err_full', started: 'err_started', name: 'err_name', kicked: 'host_closed' }[reason] || 'err_room';
    show('s-join'); $('joinErr').textContent = MB.t(key); $('joinBtn').disabled = false;
    if (reason === 'kicked' || reason === 'started' || reason === 'full') { try { localStorage.removeItem('mb_room_' + room); } catch (e) {} if (net) net.stop(); setStatus(''); }
  }

  function setLang(l) { if ((l === 'es' || l === 'en') && l !== MB.lang) { MB.lang = l; MB.applyDom(); } }

  /* ---------- rolling ---------- */
  function canRoll() { return st && st.phase === 'play' && st.prompt === 'roll' && !rolling; }
  function doRoll() {
    if (!canRoll()) return;
    rolling = true; buzz(30); render();
    if (!net.send({ t: 'roll' })) rolling = false;
    setTimeout(() => { if (rolling) { rolling = false; render(); } }, 4000);   // lost message? let them retry
  }

  /* ---------- rendering ---------- */
  function renderLobby(m) {
    $('lobAv').innerHTML = MB.art.avatar(me.avatar, me.color); $('lobName').textContent = me.name;
    const ul = $('lobList'); ul.innerHTML = '';
    (m.players || []).forEach((p) => {
      const li = document.createElement('li'); li.className = 'paper' + (p.connected ? '' : ' off');
      li.innerHTML = MB.art.avatar(p.avatar, p.color) + '<span class="nm">' + esc(p.name) + (p.bot ? ' <small>' + MB.t('bot') + '</small>' : '') + '</span>';
      ul.appendChild(li);
    });
    $('lobInfo').textContent = m.rounds ? m.rounds + ' ' + MB.t('rounds') : '';
    show('s-lobby');
  }

  function render() {
    if (!me) return;
    if (!st) { return; }
    if (st.phase === 'over') return renderOver();
    show('s-game');
    const you = st.players.find((p) => p.id === me.id) || st.you;
    $('gAv').innerHTML = MB.art.avatar(you.avatar, you.color); $('gName').textContent = you.name;
    $('gRound').textContent = st.round ? MB.t('round') + ' ' + st.round + ' / ' + st.total : '';
    $('gScore').textContent = you.score; $('gSub').textContent = you.coins + ' ' + MB.t('coins') + ' · ' + you.relics + ' ' + MB.t('relics');

    const main = $('pmain'), myTurn = st.turnId === me.id;
    if (!myTurn) lastRoll = null;
    if (st.ask) {
      if (answered === st.ask.qid) main.innerHTML = '<div class="bigmsg wobble">' + MB.t('vote_wait') + '</div>';
      else renderAsk(main, st.ask);
    } else if (st.prompt === 'roll' || rolling) {
      main.innerHTML = '<div class="bigmsg pop">' + MB.t('your_turn') + '</div>' +
        '<button class="rollbtn' + (rolling ? ' rolling' : '') + '" id="rollBtn">' + MB.art.dieFace(lastRoll && !rolling ? lastRoll : 6) + (rolling ? '' : '<span>' + MB.t('roll') + '</span>') + '</button>' +
        '<div class="hintmsg">' + MB.t('roll_hint') + '</div>' +
        (shake === 'needperm' ? '<button class="btn small blue" id="shakeBtn">' + MB.t('shake_on') + '</button>' : '');
      $('rollBtn').onclick = doRoll;
      const sb = $('shakeBtn'); if (sb) sb.onclick = enableShake;
    } else if (myTurn) {
      main.innerHTML = (lastRoll ? '<div style="width:46vw;max-width:200px" class="pop">' + MB.art.dieFace(lastRoll) + '</div>' : '') + '<div class="bigmsg wobble">…</div>';
    } else if (st.phase === 'dock') {
      const tp = st.players.find((p) => p.id === st.turnId);
      main.innerHTML = tp ? '<div style="width:34vw;max-width:150px" class="wobble">' + MB.art.avatar(tp.avatar, tp.color) + '</div><div class="bigmsg">' + esc(MB.t('leader_picks', { p: tp.name })) + '</div>' : '<div class="bigmsg wobble">' + MB.t('dock_phase') + '</div>';
    } else {
      const tp = st.players.find((p) => p.id === st.turnId);
      main.innerHTML = tp
        ? '<div style="width:34vw;max-width:150px" class="wobble">' + MB.art.avatar(tp.avatar, tp.color) + '</div><div class="bigmsg">' + MB.t('wait_turn') + '<br><b>' + esc(tp.name) + '</b></div>'
        : '<div class="bigmsg wobble">' + MB.t('lobby_hint') + '</div>';
    }

    $('minisb').innerHTML = st.players.map((p) =>
      '<div>' + MB.art.avatar(p.avatar, p.color) + '<span class="n' + (p.id === st.turnId ? ' turn' : '') + '">' + esc(p.name) + (p.connected ? '' : ' (' + MB.t('away') + ')') + '</span><b>' + p.score + '</b></div>').join('');
  }

  /* ---------- prompts: vote / choice / dock placement ---------- */
  function sendAnswer(qid, id) { if (net.send({ t: 'answer', qid, id })) { answered = qid; buzz(30); render(); } }
  const ARROW = { N: '▲', E: '▶', S: '▼', W: '◀' };

  function renderAsk(main, a) {
    if (a.kind === 'dock') return renderDock(main, a);
    main.innerHTML = '<div class="askbox"><h2>' + esc(a.title) + '</h2>' + (a.hint ? '<div class="hintmsg">' + esc(a.hint) + '</div>' : '') +
      a.options.map((o) => '<button class="opt" data-id="' + esc(o.id) + '">' + (o.thumb ? MB.art.thumb(o.thumb) : '') + '<span><b>' + esc(o.text) + '</b>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span></button>').join('') + '</div>';
    main.querySelectorAll('.opt').forEach((b) => { b.onclick = () => sendAnswer(a.qid, b.dataset.id); });
  }

  function renderDock(main, a) {
    if (!dockSel || dockSel.qid !== a.qid) { const f = a.options[0]; dockSel = { qid: a.qid, side: f.side, rot: f.rot }; sendPreview(a); }
    const has = (side, rot) => a.options.find((o) => o.side === side && (rot == null || o.rot === rot));
    if (!has(dockSel.side, dockSel.rot)) { const f = has(dockSel.side); if (f) dockSel.rot = f.rot; }
    main.innerHTML = '<div class="askbox"><h2>' + esc(a.title) + '</h2><div class="hintmsg">' + esc(a.hint || '') + '</div>' +
      '<div class="sidegrid">' + ['N', 'E', 'S', 'W'].map((sd) => '<button class="opt' + (dockSel.side === sd ? ' sel' : '') + '" data-side="' + sd + '"' + (has(sd) ? '' : ' disabled') + '>' + ARROW[sd] + ' ' + MB.t('side_' + sd) + '</button>').join('') + '</div>' +
      '<div class="hintmsg">' + MB.t('rot_label') + '</div>' +
      '<div class="rotrow">' + [0, 90, 180, 270].map((r) => '<button class="opt' + (dockSel.rot === r ? ' sel' : '') + '" data-rot="' + r + '"' + (has(dockSel.side, r) ? '' : ' disabled') + '>' + r + '°</button>').join('') + '</div>' +
      '<button class="btn green" id="dockOk" style="font-size:1.8rem">' + MB.t('confirm') + '</button></div>';
    main.querySelectorAll('[data-side]').forEach((b) => { b.onclick = () => { dockSel.side = b.dataset.side; const f = has(dockSel.side, dockSel.rot) || has(dockSel.side); dockSel.rot = f.rot; sendPreview(a); render(); }; });
    main.querySelectorAll('[data-rot]').forEach((b) => { b.onclick = () => { dockSel.rot = +b.dataset.rot; sendPreview(a); render(); }; });
    $('dockOk').onclick = () => { const o = has(dockSel.side, dockSel.rot); if (o) sendAnswer(a.qid, o.id); };
  }
  function sendPreview(a) { const o = a.options.find((x) => x.side === dockSel.side && x.rot === dockSel.rot); if (o) net.send({ t: 'preview', qid: a.qid, id: o.id }); buzz(15); }

  function renderOver() {
    show('s-over');
    const sorted = st.players.slice().sort((a, b) => b.score - a.score || b.relics - a.relics || b.coins - a.coins);
    const place = sorted.findIndex((p) => p.id === me.id) + 1;
    $('overAv').innerHTML = '<div style="width:30vw;max-width:130px">' + MB.art.avatar(me.avatar, me.color) + '</div>';
    $('overPlace').textContent = MB.t('place') + ' ' + place + (place === 1 ? ' ★' : '');
    $('overList').innerHTML = sorted.map((p, i) => '<li class="paper">' + MB.art.avatar(p.avatar, p.color) + '<span class="nm">' + (i + 1) + '. ' + esc(p.name) + '</span><b>' + p.score + '</b></li>').join('');
    if (place === 1) buzz([100, 60, 100, 60, 300]);
  }

  /* ---------- boot ---------- */
  MB.setLang(MB.detectLang(), true); MB.applyDom();
  document.querySelectorAll('[data-lang-btn]').forEach((b) => b.addEventListener('click', () => { MB.setLang(b.dataset.langBtn); }));
  MB.onLang = () => { if (st) render(); };
  $('roomlabel').textContent = room || '????';

  let saved = '';
  try { saved = (!solo && localStorage.getItem('mb_room_' + room)) || ''; $('nameIn').value = q.get('name') || localStorage.getItem('mb_name') || ''; } catch (e) { $('nameIn').value = q.get('name') || ''; }

  function tryJoin() {
    const name = $('nameIn').value.replace(/\s+/g, ' ').trim();
    if (!name) { $('joinErr').textContent = MB.t('err_name'); return; }
    if (room.length !== 4) { $('joinErr').textContent = MB.t('err_room'); return; }
    $('joinErr').textContent = MB.t('joining'); $('joinBtn').disabled = true;
    enableShake();   // must run inside the tap on iOS
    connect(name);
  }
  $('joinBtn').onclick = tryJoin;
  $('nameIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') tryJoin(); });

  if (room.length !== 4) { $('joinErr').textContent = MB.t('err_room'); }
  else if (solo) { enableShake(); connect(q.get('name') || 'Tester'); }
  else if (saved) { $('nameIn').value = saved; connect(saved); shake = (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') ? 'needperm' : 'unknown'; if (shake === 'unknown') enableShake(); show('s-join'); $('joinErr').textContent = MB.t('connecting'); }
})();
