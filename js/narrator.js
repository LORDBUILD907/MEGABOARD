/* Señor Dado / Mr. Die. Grumpy sentient die. Lines grouped by trigger.
   Stage 1 ships the core set; Stage 4 expands every pool (target: 40+ per language, more triggers).
   Placeholders: {p} player name, {q} second player (victim), {n} number. */
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});

  const L = {
    start: {
      es: ['Otra partida de Tablerazo. Qué ilusión. Qué asco.', 'Venga, sentaos. Yo ya estoy rodando de los nervios.', 'Soy Señor Dado. Y tengo opiniones de todos vosotros.'],
      en: ["Another game of Megaboard. Joy. Misery.", "Sit down, all of you. I'm already rolling with dread.", "I'm Mr. Die. And I have opinions about every one of you."]
    },
    roundStart: {
      es: ['Ronda {n}. Que nadie se emocione.', 'Empieza la ronda {n}. Mis esquinas tiemblan.', 'Ronda {n}… y yo sin seguro médico.'],
      en: ["Round {n}. Nobody get excited.", "Round {n} begins. My corners are trembling.", "Round {n}… and I have no health insurance."]
    },
    lastRound: {
      es: ['¡Última ronda! Haced el ridículo con ganas.', 'Última ronda. Si ganas, no te lo vas a creer. Yo tampoco.'],
      en: ['Final round! Embarrass yourselves with commitment.', "Final round. If you win, you won't believe it. Neither will I."]
    },
    turn: {
      es: ['{p}, tira de una vez, que me salen canas.', 'Le toca a {p}. Aguantad la respiración.', 'Adelante, {p}. Sorpréndeme. (No lo harás).'],
      en: ["{p}, roll already, I'm growing pips on my head.", "{p}'s turn. Hold your breath.", "Go on, {p}. Surprise me. (You won't.)"]
    },
    roll1: {
      es: ['Un uno. {p}, eres la decepción en forma de cubo.', '¿Un uno? Ni yo lo habría hecho tan mal, {p}.', 'Uno. Una sola vez. Qué triste, {p}.'],
      en: ['A one. {p}, you are disappointment in cube form.', "A one? Even I couldn't do that badly, {p}.", 'One. Just one. Tragic, {p}.']
    },
    roll6: {
      es: ['¡Un seis! Suerte de principiante, {p}.', '¡Seis! Tiras otra vez. Qué asco de talento.', '¡{p} saca un seis! Que alguien lo pare.'],
      en: ['A six! Beginner\'s luck, {p}.', 'Six! Roll again. Disgusting talent.', '{p} rolls a six! Somebody stop them.']
    },
    threeSixes: {
      es: ['¡Tres seises! ¡BOOM! Me pasé de la raya, qué bien.', '¿Tres seises? Eso es sospechoso y por eso te castigo, {p}.'],
      en: ['Three sixes! BOOM! You went too far, wonderful.', "Three sixes? Suspicious. That's why I'm punishing you, {p}."]
    },
    capture: {
      es: ['¡{p} se carga a {q}! Qué bonito es el odio.', '{q} vuelve a casa llorando. Gracias, {p}.', '¡Zas! {q}, a la salida, y con la cabeza baja.'],
      en: ['{p} flattens {q}! Hatred is beautiful.', '{q} goes home crying. Thanks, {p}.', 'Smack! {q}, back to start with your head low.']
    },
    boom: {
      es: ['¡BOOM! Y {p} sale volando. Mi parte favorita.', 'Una bomba. {p} la pisó. Como era de esperar.', '{p} acaba de aprender qué significa "Boom".'],
      en: ['BOOM! And {p} goes flying. My favourite part.', 'A bomb. {p} stepped on it. Naturally.', '{p} just learned what "Boom" means.']
    },
    coin: {
      es: ['{p} se lleva monedas. Qué listo. Qué sospechoso.', 'Monedas para {p}. A mí nadie me paga.'],
      en: ['{p} grabs some coins. So clever. So suspicious.', "Coins for {p}. Nobody pays me."]
    },
    relic: {
      es: ['¡{p} se queda la reliquia! Seguro que la robó.', 'Reliquia para {p}. Que no se le suba a la cabeza.'],
      en: ['{p} snatches the relic! Surely stolen.', 'Relic for {p}. Let it not go to their head.']
    },
    lap: {
      es: ['{p} da una vuelta entera. ¿Quieres una medalla?', 'Vuelta completa de {p}. Mareo incluido.'],
      en: ['{p} completes a lap. Want a medal?', 'Lap done by {p}. Dizziness included.']
    },
    safe: {
      es: ['{p} se esconde en una casilla segura. Cobarde.', 'Casilla segura. Aquí no hay gloria, {p}.'],
      en: ['{p} hides on a safe square. Coward.', 'Safe square. No glory here, {p}.']
    },
    dockStart: {
      es: ['¡Fase de acople! Vais a votar, qué miedo.', 'Hora de pegar otro tablero. Cinta americana, por favor.'],
      en: ["Dock phase! You're voting. How terrifying.", 'Time to tape on another board. Duct tape, please.']
    },
    duel: {
      es: ['¡Empate! Duelo de dados. Yo arbitro y soy el favorito.', 'Dos piezas empatadas. Dejad que los dados decidan, que para eso estamos.'],
      en: ["A tie! Dice duel. I'm the referee and the favourite.", 'Two pieces tied. Let the dice decide, that is what we are for.']
    },
    voteWin: {
      es: ['Gana {b}. Democracia: dos tontos mandan más que uno listo.', 'Ha ganado {b}. Yo habría votado otra cosa.'],
      en: ['{b} wins. Democracy: two fools outrank one genius.', 'The winner is {b}. I would have voted differently.']
    },
    leaderPick: {
      es: ['{p} lidera, así que elige él. Qué poder, qué responsabilidad, qué desastre.', '{p}, tú que vas primero: pega eso donde más duela.'],
      en: ["{p} leads, so {p} chooses. Such power. Such disaster.", '{p}, you are ahead: tape it where it hurts most.']
    },
    dockDone: {
      es: ['¡Pegado! {b} ya es parte del mega tablero. No hay vuelta atrás.', 'Zas, cinta, y {b} ya está. Ahora las reglas se mezclan.'],
      en: ["Taped! {b} is now part of the mega board. No going back.", 'Slap, tape, and {b} is in. Now the rules mix.']
    },
    noDock: {
      es: ['No hay sitio para pegar nada. Increíble. Seguimos.'],
      en: ['No room to tape anything. Incredible. Moving on.']
    },
    fork: {
      es: ['Una bifurcación. Elegid mal, por favor.', 'Dos caminos. Ambos acaban mal, pero elige.'],
      en: ['A fork in the road. Choose badly, please.', 'Two paths. Both end badly, but pick one.']
    },
    buy: {
      es: ['{p} compra {b}. Capitalismo de cartón.', '{b} ahora es de {p}. Que se prepare para las quejas.'],
      en: ['{p} buys {b}. Cardboard capitalism.', '{b} now belongs to {p}. Brace for complaints.']
    },
    rent: {
      es: ['{p} paga alquiler a {q} por {b}. Los inquilinos siempre pierden.', 'Alquiler para {q}. {p} llora en {b}.'],
      en: ['{p} pays {q} rent for {b}. Tenants always lose.', 'Rent for {q}. {p} weeps in {b}.']
    },
    home: {
      es: ['{p} pisa su propia casa. Qué emocionante.'],
      en: ['{p} steps on their own property. Thrilling.']
    },
    broke: {
      es: ['{p} no tiene ni para {b}. Pobre criatura.'],
      en: ['{p} cannot even afford {b}. Poor creature.']
    },
    rest: {
      es: ['{p} se toma un vermú. Yo no tengo boca.'],
      en: ['{p} has a vermouth. I have no mouth.']
    },
    pigeon: {
      es: ['¡La Paloma Quebrada ataca a {p}! Justicia poética.', 'PLOP. {p} y la paloma. Ya está todo dicho.'],
      en: ['The Bankrupt Pigeon strikes {p}! Poetic justice.', 'SPLAT. {p} meets the pigeon. Nothing more to say.']
    },
    idle: {
      es: ['{p}, ¿estás vivo? Yo ya me aburro de rodar solo.', 'Tic, tac, {p}. Soy un dado, no un reloj, pero tic, tac.'],
      en: ["{p}, are you alive? I'm bored of rolling alone.", "Tick, tock, {p}. I'm a die, not a clock, but tick, tock."]
    },
    away: {
      es: ['{p} se ha dormido. Tiro yo, que total.', 'El móvil de {p} está en otra galaxia. Juego por ti.'],
      en: ['{p} fell asleep. I\'ll roll for you, whatever.', "{p}'s phone is in another galaxy. I'll play for you."]
    },
    back: {
      es: ['{p} ha vuelto. Nadie lo echó de menos.', 'Mira quién se digna a regresar: {p}.'],
      en: ['{p} is back. Nobody missed you.', 'Look who deigns to return: {p}.']
    },
    gameOver: {
      es: ['¡Fin! Gana {p}. Lo digo con dolor de esquinas.', '{p} gana. Yo exijo una revancha. Y un descanso.'],
      en: ['The end! {p} wins. I say this through painful corners.', "{p} wins. I demand a rematch. And a nap."]
    }
  };

  const last = {};
  MB.narrator = {
    lines: L,
    pick(trigger, params, lang) {
      const pool = L[trigger] && (L[trigger][lang || MB.lang] || L[trigger].en);
      if (!pool || !pool.length) return null;
      let i = Math.floor(Math.random() * pool.length);
      if (pool.length > 1 && i === last[trigger]) i = (i + 1) % pool.length; // no immediate repeats
      last[trigger] = i;
      let s = pool[i];
      if (params) for (const k in params) s = s.split('{' + k + '}').join(params[k]);
      return s;
    },
    count(lang) { let n = 0; for (const k in L) n += (L[k][lang] || []).length; return n; }
  };
})();
