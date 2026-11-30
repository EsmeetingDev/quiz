import { textView } from './texto.js';

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

export class Room {
  constructor(state) { this.data = state; }

  static create({ id, pin, deck, nextDeck, duration, eventTitle, textActivities = [] }) {
    return new Room({ id, pin, deck, nextDeck, round: 1, duration, eventTitle, textActivities, phase: 'lobby', index: -1, deadline: null, teams: {}, votes: {},
      updated: 0, expires: Date.now() + 6 * 3600_000 });
  }

  join(pin, id, name) {
    const d = this.data;
    ensure(pin === d.pin && Date.now() < d.expires, 'El PIN no corresponde a esta partida.');
    ensure(typeof id === 'string' && /^[A-Za-z0-9_-]{24}$/.test(id), 'Vuelve a escanear el QR.');
    const nick = typeof name === 'string' ? name.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().replace(/\s+/g, ' ') : '';
    ensure(nick.length >= 2 && nick.length <= 28, 'Escribe un nombre de entre 2 y 28 caracteres.');
    const saved = d.teams[id];
    if (saved) {
      ensure(saved.nick === nick, 'Entra con el mismo nombre que usaste al principio.');
      return;
    }
    ensure(d.phase === 'lobby', 'La partida ya ha empezado. Si ya estabas en la sala, vuelve con el mismo móvil y nombre.');
    ensure(Object.keys(d.teams).length < 20, 'La sala admite 20 participantes.');
    ensure(!Object.values(d.teams).some(team => team.nick.toLocaleLowerCase('es') === nick.toLocaleLowerCase('es')), 'Elige otro nombre: ese ya está en uso.');
    d.teams[id] = { nick, score: 0 };
    this.touch();
  }

  touch() { this.data.updated += 1; }

  start() {
    const d = this.data;
    ensure(!d.currentText, 'Cierra primero la actividad.');
    const next = d.index + 1;
    ensure((d.phase === 'lobby' || d.phase === 'scores') && next < d.deck.questions.length, 'No hay otra pregunta disponible.');
    ensure(Object.keys(d.teams).length, 'Añade al menos una persona.');
    d.phase = 'question';
    d.index = next;
    d.votes = {};
    const time = d.duration === 'bank' ? d.deck.questions[next].seconds : Number(d.duration);
    d.started = Date.now();
    d.deadline = time ? d.started + time * 1000 : null;
    this.touch();
  }

  vote(id, number, option, round = 1) {
    const d = this.data;
    ensure(!d.currentText, 'Hay una actividad de texto en curso.');
    ensure(d.teams[id], 'Vuelve a conectar tu móvil.');
    ensure(round === (d.round ?? 1) && number === d.index + 1, 'Esa pregunta ya se cerró.');
    if (d.votes[id] !== undefined) {
      ensure(d.votes[id] === option, 'Ya has respondido.');
      return;
    }
    ensure(d.phase === 'question' && (d.deadline === null || Date.now() < d.deadline), 'Se han cerrado las respuestas.');
    ensure(Number.isInteger(option) && option >= 0 && option < d.deck.questions[d.index].options.length, 'Opción no válida.');
    d.votes[id] = option;
    this.touch();
    if (d.deadline !== null && Object.keys(d.votes).length === Object.keys(d.teams).length) this.reveal();
  }

  reveal() {
    const d = this.data;
    ensure(!d.currentText && d.phase === 'question', 'Las respuestas ya están cerradas.');
    const correct = d.deck.questions[d.index].correct;
    for (const [id, option] of Object.entries(d.votes)) {
      if (option === correct) d.teams[id].score += 1;
    }
    d.phase = 'reveal';
    this.touch();
  }

  showScores() {
    ensure(!this.data.currentText && this.data.phase === 'reveal', 'Muestra antes la explicación.');
    this.data.phase = this.data.index + 1 === this.data.deck.questions.length ? 'finished' : 'scores';
    this.touch();
  }

  prepareNextRound() {
    const d = this.data;
    ensure(!d.currentText && d.phase === 'finished' && d.nextDeck, 'Termina la primera ronda antes de preparar la siguiente.');
    d.deck = d.nextDeck;
    d.nextDeck = undefined;
    d.round = (d.round ?? 1) + 1;
    d.phase = 'lobby';
    d.index = -1;
    d.started = null;
    d.deadline = null;
    d.votes = {};
    for (const team of Object.values(d.teams)) team.score = 0;
    this.touch();
  }

  view(id, active) {
    const d = this.data;
    if (d.currentText) return {
      phase: 'activity', pin: d.pin, now: Date.now(), updated: d.updated, number: d.index + 1,
      count: Object.keys(d.teams).length, connected: active.size, activity: textView(d,id)
    };
    const q = d.deck.questions[d.index];
    const isAnswer = d.phase === 'question' || d.phase === 'reveal';
    const rows = Object.entries(d.teams).sort((a, b) => b[1].score - a[1].score);
    const result = d.phase === 'reveal' ? {
      correct: q.correct, explanation: q.explanation,
      votes: q.options.map((_, index) => Object.values(d.votes).filter(v => v === index).length)
    } : undefined;
    return {
      phase: d.phase, pin: d.pin, title: d.deck.title, eventTitle: d.eventTitle ?? d.deck.title, now: Date.now(), updated: d.updated,
      round: d.round ?? 1, nextTitle: d.nextDeck?.title,
      number: d.index + 1, total: d.deck.questions.length, started: d.started, deadline: d.phase === 'question' ? d.deadline : null,
      count: rows.length, connected: active.size, answered: Object.keys(d.votes).length,
      roster: id === null && d.phase === 'lobby' ? rows.map(([token, team]) => ({ nick: team.nick, connected: active.has(token) })) : undefined,
      question: q && isAnswer ? { text: q.text, options: q.options } : undefined,
      chosen: id === null ? undefined : d.votes[id] ?? null,
      nick: id === null ? undefined : d.teams[id]?.nick,
      result,
      scores: ['scores', 'finished'].includes(d.phase) ? rows.map(([token, team]) => ({
        nick: team.nick, score: team.score, rank: rows.findIndex(([, t]) => t.score === team.score) + 1, me: token === id
      })) : undefined
    };
  }
}
