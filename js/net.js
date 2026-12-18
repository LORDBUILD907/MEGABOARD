/* MEGABOARD · networking over PeerJS.
   Host owns the room (id = PREFIX + 4-letter code). Phones connect and send inputs only. */
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});
  const PREFIX = 'megaboard-tablerazo-';
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I/O-ish confusion

  MB.makeRoomCode = function () {
    let s = '';
    for (let i = 0; i < 4; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
    return s;
  };

  /* ---------- Host side ---------- */
  MB.HostNet = function (opts) {
    const self = this;
    let peer = null;
    this.code = null;

    this.open = function () {
      return new Promise((resolve, reject) => {
        let tries = 0;
        function attempt() {
          const code = MB.makeRoomCode();
          peer = new Peer(PREFIX + code, { debug: 1 });
          let opened = false;
          peer.on('open', () => { opened = true; self.code = code; resolve(code); });
          peer.on('error', (e) => {
            if (!opened && e.type === 'unavailable-id' && tries++ < 10) { try { peer.destroy(); } catch (x) {} attempt(); return; }
            if (!opened) { reject(e); return; }
            if (opts.onError) opts.onError(e);
          });
          peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
          peer.on('connection', (c) => {
            c.on('data', (d) => { try { opts.onMsg(c, d); } catch (e) { console.error(e); } });
            c.on('close', () => opts.onClose && opts.onClose(c));
            c.on('error', () => opts.onClose && opts.onClose(c));
          });
        }
        attempt();
      });
    };

    this.send = function (conn, msg) {
      try { if (conn && conn.open) conn.send(msg); } catch (e) { console.warn('send failed', e); }
    };
    this.close = function () { try { peer && peer.destroy(); } catch (e) {} };
  };

  /* ---------- Phone side (auto reconnect) ---------- */
  MB.ClientNet = function (opts) {
    // opts: room, onOpen(), onMsg(msg), onStatus('connecting'|'open'|'reconnecting'|'failed')
    const self = this;
    let peer = null, conn = null, retryTimer = null, lastPong = 0, pingTimer = null, stopped = false;
    this.room = opts.room;

    function status(s) { opts.onStatus && opts.onStatus(s); }

    function cleanup() {
      try { conn && conn.close(); } catch (e) {}
      try { peer && peer.destroy(); } catch (e) {}
      conn = null; peer = null;
    }

    function schedule(delay) {
      if (stopped) return;
      status('reconnecting');
      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, delay == null ? 2000 : delay);
    }

    function connect() {
      if (stopped) return;
      cleanup();
      status(self._everOpen ? 'reconnecting' : 'connecting');
      peer = new Peer({ debug: 1 });
      peer.on('open', () => {
        conn = peer.connect(PREFIX + opts.room, { serialization: 'json', reliable: true });
        conn.on('open', () => {
          self._everOpen = true; lastPong = Date.now(); status('open');
          opts.onOpen && opts.onOpen();
        });
        conn.on('data', (d) => {
          lastPong = Date.now();
          if (d && d.t === 'pong') return;
          opts.onMsg && opts.onMsg(d);
        });
        conn.on('close', () => schedule(1500));
        conn.on('error', () => schedule(2000));
      });
      peer.on('error', (e) => {
        if (e.type === 'peer-unavailable') { status(self._everOpen ? 'reconnecting' : 'noroom'); schedule(3000); return; }
        schedule(2500);
      });
      peer.on('disconnected', () => { /* signalling lost; data channel may live on */ });
    }

    this.send = function (msg) {
      try { if (conn && conn.open) { conn.send(msg); return true; } } catch (e) {}
      return false;
    };

    this.start = function () {
      stopped = false; connect();
      clearInterval(pingTimer);
      pingTimer = setInterval(() => {
        if (conn && conn.open) {
          self.send({ t: 'ping' });
          if (Date.now() - lastPong > 9000) schedule(100); // host silent: assume dead
        }
      }, 3000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && !(conn && conn.open)) schedule(100);
      });
    };
    this.stop = function () { stopped = true; clearInterval(pingTimer); clearTimeout(retryTimer); cleanup(); };
  };
})();
