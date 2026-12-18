/* MEGABOARD · authoritative game engine (runs on the host only).
   Phones never touch this state; they send inputs and receive snapshots.
   The engine talks to the screen through a `view` object (all methods return promises or nothing),
   so it also runs headless in tests. */
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});
  const CELL = 100;
  MB.CELL = CELL;

  MB.LENGTHS = { quick: 6, normal: 10, marathon: 15 };
  MB.COLORS = ['#e63946', '#2a7fff', '#2fbf71', '#ffb703'];
  MB.BOT_NAMES = ['Bot Paco', 'Bot Lola', 'Bot Chuchi', 'Bot Manolo', 'Bot Pili', 'Bot Chus'];

  const nullView = new Proxy({}, { get: () => () => Promise.resolve() });

  MB.Game = class Game {
    constructor(view, opts) {
      opts = opts || {};
      this.view = view || nullView;
      this.emit = opts.emit || (() => {});          // emit(type, data, playerId|null) -> private/phone events
      this.onChange = opts.onChange || (() => {});  // state changed -> resend phone snapshots
      this.fast = !!opts.fast;                      // tests: no waiting
      this.lang = opts.lang || 'en';
      this.rng = opts.rng || Math.random;
      this.totalRounds = opts.rounds || 10;

      this.players = [];
      this.tiles = {};
      this.instances = [];
      this.round = 0;
      this.phase = 'lobby';
      this.turnPlayer = null;
      this.rollWait = null;
      this.stopped = false;
      this.lastSay = 0;
    }

    /* ---------- helpers ---------- */
    sleep(ms) { return this.fast ? Promise.resolve() : new Promise((r) => setTimeout(r, ms)); }
    pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }
    d6() { return 1 + Math.floor(this.rng() * 6); }
    tile(id) { return this.tiles[id]; }
    tilesOfInst(instId) { return Object.values(this.tiles).filter((t) => t.inst === instId); }
    playersAt(tileId) { return this.players.filter((p) => p.pos === tileId); }
    tr(o) { return typeof o === 'string' ? o : (o[this.lang] || o.en); }

    /* ---------- setup ---------- */
    addPlayer(info) {
      const p = {
        id: info.id, name: info.name, bot: !!info.bot, connected: info.bot ? true : !!info.connected,
        color: info.color, avatar: info.avatar, pos: null,
        coins: 3, relics: 0, bonus: 0, laps: 0, hand: [], mission: null
      };
      this.players.push(p);
      return p;
    }

    /** Instantiate a board module on the mega board at grid offset (gx,gy). */
    addBoard(boardId, gx, gy, opts) {
      const def = MB.boards.get(boardId);
      opts = opts || {};
      const data = opts.data || def.create({ rng: this.rng, variant: opts.variant });
      const instId = 'b' + (this.instances.length + 1);
      const inst = {
        id: instId, boardId, variant: opts.variant || 'main', gx: gx || 0, gy: gy || 0, w: data.w, h: data.h, seams: [],
        start: instId + '_' + data.start, tileIds: [],
        bounds: { x: (gx || 0) * CELL, y: (gy || 0) * CELL, w: data.w * CELL, h: data.h * CELL }
      };
      for (const t of data.tiles) {
        const id = instId + '_' + t.key;
        this.tiles[id] = {
          id, inst: instId, boardId, type: t.type,
          x: ((gx || 0) + t.x + 0.5) * CELL, y: ((gy || 0) + t.y + 0.5) * CELL,
          next: t.next.map((k) => instId + '_' + k), flags: Object.assign({}, t.flags), data: Object.assign({}, t.data), relic: false
        };
        inst.tileIds.push(id);
      }
      this.instances.push(inst);
      return inst;
    }

    boardDef(tile) { return MB.boards.get(tile.boardId); }
    activeDefs() { return this.instances.map((i) => MB.boards.get(i.boardId)); }

    /* ---------- narrator / fx ---------- */
    say(trigger, extra, chance) {
      if (chance != null && chance < 1 && this.rng() > chance) return;
      const name = this.turnPlayer ? this.turnPlayer.name : '';
      const params = Object.assign({ p: name, n: this.round }, extra || {});
      const text = MB.narrator.pick(trigger, params, this.lang);
      if (text) { this.lastSay = Date.now(); this.view.say(text, trigger); }
    }
    fx(type, data) { return this.view.fx(type, data) || Promise.resolve(); }

    /* ---------- scoring ---------- */
    scoreOf(p) {
      let s = p.relics * 5 + Math.floor(p.coins / 3) + (p.bonus || 0);
      for (const d of this.activeDefs()) if (d.rules && d.rules.score) s += d.rules.score(this, p) || 0;
      return s;
    }
    pub(p) {
      return { id: p.id, name: p.name, color: p.color, avatar: p.avatar, coins: p.coins, relics: p.relics, score: this.scoreOf(p), bot: p.bot, connected: p.connected };
    }
    snapshot() {
      return {
        phase: this.phase, round: this.round, total: this.totalRounds,
        turnId: this.turnPlayer ? this.turnPlayer.id : null,
        players: this.players.map((p) => Object.assign(this.pub(p), { pos: p.pos }))
      };
    }
    phoneState(p) {
      return {
        t: 's', phase: this.phase, round: this.round, total: this.totalRounds,
        turnId: this.turnPlayer ? this.turnPlayer.id : null,
        ask: this.asks && this.asks[p.id] ? { qid: this.asks[p.id].qid, kind: this.asks[p.id].spec.kind, title: this.asks[p.id].spec.title, hint: this.asks[p.id].spec.hint || '', options: this.asks[p.id].spec.options } : null,
        prompt: (this.asks && this.asks[p.id]) ? 'ask' : (this.rollWait && this.rollWait.player === p) ? 'roll' : 'wait',
        you: this.pub(p), players: this.players.map((q) => this.pub(q)), lang: this.lang
      };
    }
    changed() { this.view.sync(this.snapshot()); this.onChange(); }

    /* ---------- primitives used by board modules ---------- */
    async addCoins(p, n, why) {
      const before = p.coins;
      p.coins = Math.max(0, p.coins + n);
      const real = p.coins - before;
      if (real !== 0) { await this.fx('coins', { player: p, n: real, why, tile: this.tile(p.pos) }); }
      this.changed();
    }

    async teleport(p, tileId, style) {
      const from = this.tile(p.pos), to = this.tile(tileId);
      await this.view.teleport(p, from, to, style || 'poof');
      p.pos = tileId;
      this.changed();
    }

    async sendToStart(p) {
      const home = this.instances[0].start;
      if (p.pos === home) return;
      await this.teleport(p, home, 'whoosh');
    }

    ensureRelics() {
      let want = 0;
      for (const d of this.activeDefs()) want += d.relics || 0;
      let have = Object.values(this.tiles).filter((t) => t.relic).length;
      const cands = () => Object.values(this.tiles).filter((t) => !t.relic && t.type !== 'start');
      while (have < want) {
        const c = cands();
        if (!c.length) break;
        this.pick(c).relic = true; have++;
      }
    }

    /* ---------- main loop ---------- */
    async run() {
      this.phase = 'play';
      const home = this.instances[0].start;
      this.players.forEach((p) => { p.pos = home; });
      this.ensureRelics();
      this.changed();
      this.say('start', {}, 1);
      await this.sleep(1800);

      for (this.round = 1; this.round <= this.totalRounds; this.round++) {
        if (this.stopped) return;
        this.turnPlayer = null;
        this.changed();
        const last = this.round === this.totalRounds;
        await this.view.banner(MB.t('round_start', { n: this.round }) + ' / ' + this.totalRounds, last ? MB.t('last_round') : '');
        this.say(last ? 'lastRound' : 'roundStart', { n: this.round }, 1);
        await this.sleep(900);

        for (const p of this.players) {
          if (this.stopped) return;
          await this.takeTurn(p);
        }
        await this.endRound();
      }
      await this.finish();
    }

    async endRound() {
      this.turnPlayer = null;
      this.ensureRelics();
      this.changed();
      if (this.round < this.totalRounds && !this.stopped) await this.dockPhase();
      await this.sleep(500);
    }

    async finish() {
      this.phase = 'over';
      this.turnPlayer = null;
      const results = this.players.map((p) => this.pub(p))
        .sort((a, b) => b.score - a.score || b.relics - a.relics || b.coins - a.coins);
      this.changed();
      this.sayWinner(results[0]);
      await this.view.gameOver(results);
    }
    sayWinner(w) {
      const text = MB.narrator.pick('gameOver', { p: w.name }, this.lang);
      if (text) this.view.say(text, 'gameOver');
    }

    /* ---------- a turn ---------- */
    async takeTurn(p) {
      this.turnPlayer = p;
      this.changed();
      await this.view.turnStart(p);
      this.emit('buzz', { pattern: [200] }, p.id);
      if (!p.connected && !p.bot) this.say('away', {}, 1); else this.say('turn', {}, 0.3);

      let sixes = 0;
      for (let guard = 0; guard < 12; guard++) {
        const v = await this.requestRoll(p);
        if (v < 1 || this.stopped) return;
        await this.view.rollDice(p, v);
        this.emit('rolled', { v }, p.id);
        if (v === 1) this.say('roll1', {}, 0.7);
        if (v === 6) { sixes++; this.say('roll6', {}, 0.7); } else sixes = 0;

        if (sixes >= 3) {
          this.say('threeSixes', {}, 1);
          await this.fx('boom', { player: p, tile: this.tile(p.pos) });
          await this.sendToStart(p);
          break;
        }
        await this.moveSteps(p, v);
        await this.resolveLanding(p, 0);
        this.changed();
        if (v === 6) { await this.sleep(400); continue; }   // bonus roll on a 6
        break;
      }
      await this.sleep(350);
    }

    /** Wait for the player to roll. Bots and absent humans roll on their own. */
    requestRoll(p) {
      return new Promise((resolve) => {
        const started = Date.now();
        let nagged = false;
        const wait = { player: p, resolve, started };
        this.rollWait = wait;
        this.changed();
        if (this.fast) { setTimeout(() => this.submitRoll(p.id), 0); return; }   // tests: everyone auto-rolls
        const timer = setInterval(() => {
          if (this.rollWait !== wait) { clearInterval(timer); return; }
          if (this.stopped) { clearInterval(timer); this.rollWait = null; resolve(-1); return; }
          const idle = Date.now() - started;
          if (p.bot && idle > 1300) this.submitRoll(p.id);
          else if (!p.bot && !p.connected && idle > 6000) this.submitRoll(p.id);
          else if (!p.bot && p.connected && !nagged && idle > 25000) { nagged = true; this.say('idle', {}, 1); }
          else if (!p.bot && p.connected && idle > 120000) this.submitRoll(p.id);
        }, 250);
      });
    }

    /** Called by the network layer (or host keyboard) when someone rolls. Host decides the number. */
    submitRoll(playerId) {
      const w = this.rollWait;
      if (!w || w.player.id !== playerId) return false;
      this.rollWait = null;
      w.resolve(this.d6());
      return true;
    }

    async pickNext(p, tile, options) {
      if (options.length === 1) return options[0];
      this.say('fork', {}, 0.5);
      const opts = options.map((id) => {
        const t = this.tile(id), bn = MB.tr(this.boardDef(t).name);
        return { id, text: t.inst === tile.inst ? MB.t('stay_in', { b: bn }) : MB.t('go_to', { b: bn }) };
      });
      const id = await this.ask(p, { kind: 'choice', title: MB.t('fork_q'), options: opts, auto: options[0], timeout: 30000, botPick: () => this.pick(options) });
      return id && this.tiles[id] ? id : options[0];
    }

    /* ---------- prompts to a player's phone (vote, choice, dock placement) ---------- */
    ask(p, spec) {
      return new Promise((resolve) => {
        this.asks = this.asks || {};
        const qid = (this._qid = (this._qid || 0) + 1), ids = spec.options.map((o) => o.id), t0 = Date.now();
        const q = { qid, p, spec, resolve };
        const finish = (id) => {
          if (this.asks[p.id] !== q) return;
          delete this.asks[p.id]; clearInterval(q.watch); resolve(id); this.changed();
        };
        q.finish = finish;
        const auto = () => finish(spec.auto != null && ids.includes(spec.auto) ? spec.auto : this.pick(ids));
        this.asks[p.id] = q;
        this.changed();
        if (this.fast) { setTimeout(() => finish(this.pick(ids)), 0); return; }
        if (p.bot) {
          setTimeout(() => { const b = spec.botPick ? spec.botPick(spec.options) : null; finish(ids.includes(b) ? b : this.pick(ids)); }, 900 + this.rng() * 1800);
          return;
        }
        q.watch = setInterval(() => {
          if (this.stopped) return finish(null);
          const idle = Date.now() - t0;
          if ((!p.connected && idle > 4000) || idle > (spec.timeout || 45000)) auto();
        }, 400);
      });
    }
    answer(pid, qid, id) {
      const q = this.asks && this.asks[pid];
      if (!q || q.qid !== qid || !q.spec.options.some((o) => o.id === id)) return false;
      q.finish(id); return true;
    }
    preview(pid, qid, id) {
      const q = this.asks && this.asks[pid];
      if (q && q.qid === qid && q.spec.onPreview && q.spec.options.some((o) => o.id === id)) q.spec.onPreview(id);
    }

    /* ---------- the Dock Phase ---------- */
    leader() {
      const best = Math.max(...this.players.map((p) => this.scoreOf(p)));
      return this.pick(this.players.filter((p) => this.scoreOf(p) === best));
    }
    sample(arr, n) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); }

    async duel(offers) {
      for (let guard = 0; guard < 12; guard++) {
        const rolls = offers.map((o) => ({ key: o.id, offer: o, v: this.d6() }));
        const mx = Math.max(...rolls.map((r) => r.v)), top = rolls.filter((r) => r.v === mx);
        await this.view.duel(rolls, top.length > 1);
        if (top.length === 1) return top[0].offer;
        offers = top.map((r) => r.offer);
      }
      return offers[0];
    }

    async dockPhase() {
      const pool = MB.Dock.pool();
      if (!pool.length) return;
      this.turnPlayer = null; this.phase = 'dock'; this.changed();
      await this.view.banner(MB.t('dock_phase'), MB.t('vote_title'));
      this.say('dockStart', {}, 1);

      // 1. everyone secretly votes on 3 random pieces
      const mk = (o) => ({ id: o.id, text: MB.tr(o.name), sub: MB.tr(o.blurb), thumb: o.thumb });
      this.view.voteOpen(this.players, pool);
      const votes = await Promise.all(this.players.map(async (p) => {
        const id = await this.ask(p, { kind: 'vote', title: MB.t('vote_title'), options: this.sample(pool, Math.min(3, pool.length)).map(mk), timeout: 40000 });
        this.view.voteProgress(p); return id;
      }));
      if (this.stopped) return;
      const counts = {}; pool.forEach((o) => { counts[o.id] = 0; });
      votes.forEach((v) => { if (v && counts[v] != null) counts[v]++; });
      const max = Math.max(...Object.values(counts)), tied = pool.filter((o) => counts[o.id] === max);
      await this.view.voteReveal(pool.map((o) => ({ offer: o, count: counts[o.id] })));

      // 2. ties go to a dice duel
      let winner = tied[0];
      if (tied.length > 1) { this.say('duel', {}, 1); winner = await this.duel(tied); }
      this.say('voteWin', { b: MB.tr(winner.name) }, 0.6);
      await this.view.voteWinner(winner);

      // 3. the round leader picks side + rotation
      const piece = MB.Dock.makePiece(winner, Math.floor(this.rng() * 1e9));
      const cands = MB.Dock.candidates(this, piece);
      if (!cands.length) { this.say('noDock', {}, 1); this.phase = 'play'; return; }
      const leader = this.leader();
      this.turnPlayer = leader; this.say('leaderPick', { p: leader.name }, 1);
      this.view.dockLeader(leader);
      const cid = await this.ask(leader, {
        kind: 'dock', title: MB.t('choose_where'), hint: MB.tr(winner.name),
        options: cands.map((c) => ({ id: c.id, side: c.dir, rot: c.rot * 90 })),
        timeout: 60000, botPick: () => this.pick(cands).id,
        onPreview: (id) => this.view.dockPreview(piece, cands.find((c) => c.id === id))
      });
      this.view.dockPreview(piece, null);
      if (this.stopped) return;
      const cand = cands.find((c) => c.id === cid) || cands[0];

      // 4. tape it on
      const inst = this.dock(piece, cand);
      this.turnPlayer = null; this.changed();
      await this.view.dockPiece(inst, cand);
      this.say('dockDone', { b: MB.tr(winner.name) }, 1);
      this.phase = 'play';
      await this.sleep(900);
    }

    /** Attach a piece to the mega board using a candidate from MB.Dock.candidates and splice the paths. */
    dock(piece, cand) {
      const inst = this.addBoard(piece.boardId, cand.gx, cand.gy, { data: cand.rp, variant: piece.variant });
      const A = this.tiles[cand.A], B = this.tiles[cand.B];
      const entry = this.tiles[inst.id + '_' + cand.entry], exit = this.tiles[inst.id + '_' + cand.exit];
      A.next.push(entry.id);
      exit.next.push(B.id);
      inst.seams = [{ from: { x: A.x, y: A.y }, to: { x: entry.x, y: entry.y } }, { from: { x: B.x, y: B.y }, to: { x: exit.x, y: exit.y } }];
      this.ensureRelics();
      const problems = MB.Dock.validate(this);
      if (problems.length) console.warn('MEGABOARD graph problems', problems);
      return inst;
    }

    async moveSteps(p, n) {
      for (let i = 1; i <= n; i++) {
        const from = this.tile(p.pos);
        const nextId = await this.pickNext(p, from, from.next);
        const to = this.tile(nextId);
        p.pos = nextId;
        await this.view.hop(p, from, to, i === n);
        if (to.type === 'start') {
          p.laps++;
          await this.addCoins(p, 2, 'lap');
          this.say('lap', {}, 0.5);
        }
        for (const d of this.activeDefs()) {
          if (d.rules && d.rules.onPass && i < n) await d.rules.onPass({ game: this, player: p, tile: to });
        }
      }
    }

    async resolveLanding(p, depth) {
      if (depth > 3 || this.stopped) return;
      const tile = this.tile(p.pos);
      if (tile.relic) {
        tile.relic = false; p.relics++;
        await this.fx('relic', { player: p, tile });
        this.say('relic', {}, 1);
        this.changed();
      }
      const def = this.boardDef(tile);
      const tt = def.tileTypes[tile.type];
      const ctx = { game: this, player: p, tile, depth };
      const startPos = p.pos;
      if (tt && tt.land) await tt.land(ctx);
      if (p.pos !== startPos) return;           // tile effect moved the player (it resolved its own landing)
      for (const d of this.activeDefs()) {
        if (d.rules && d.rules.afterLand) await d.rules.afterLand(ctx);
      }
    }

    stop() { this.stopped = true; this.rollWait = null; for (const id in (this.asks || {})) this.asks[id].finish(null); }
  };
})();
