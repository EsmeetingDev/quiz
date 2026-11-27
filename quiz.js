'use strict';

const get = selector => document.querySelector(selector);
const screen = get('#screen');
const entry = get('#entry');
const logout = get('#logout');
const numbers = new Intl.NumberFormat('es-ES');
const letters = ['A', 'B', 'C', 'D'];
const demo = {
  title: 'Ensayo de sala',
  questions: [
    { text: 'Una pregunta genera dos interpretaciones en el grupo. ¿Cómo diriges la puesta en común?', options: ['Pedir que expliquen qué dato apoya cada respuesta', 'Cambiar de pregunta sin comentarla', 'Contar solo las respuestas más rápidas'], correct: 0, seconds: 30, explanation: 'Pedir evidencias permite identificar por qué una opción encaja mejor.' },
    { text: '¿Qué documento ayuda a coordinar quién hace qué en cada momento del evento?', options: ['La encuesta', 'La escaleta operativa', 'La ficha de patrocinio'], correct: 1, seconds: 30, explanation: 'La escaleta asocia momentos, tareas y responsables.' }
  ]
};

const key = 'esmeeting-quiz-aula-v1';
let { allowed = false, game = null } = readStored();
let clock;

function readStored() {
  try { return JSON.parse(sessionStorage.getItem(key)) || {}; } catch { return {}; }
}
function save() {
  try { sessionStorage.setItem(key, JSON.stringify({ allowed, game })); } catch {
    // Storage can be unavailable in some browser privacy modes.
  }
}
function el(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) element.setAttribute(name, value);
  }
  element.append(...children.flat().filter(child => typeof child !== 'boolean' && child !== null && child !== undefined));
  return element;
}
function btn(text, action, kind = 'primary', attrs = {}) {
  const button = el('button', { type: 'button', class: kind, ...attrs }, text);
  button.addEventListener('click', action);
  return button;
}
function heading(tag, text) {
  return el(tag, { tabindex: '-1' }, text);
}
function errorTo(node, message) {
  node.textContent = message;
  node.hidden = !message;
}
function display(view, focus = true) {
  screen.hidden = !allowed;
  entry.hidden = allowed;
  logout.hidden = !allowed;
  screen.replaceChildren(...(view ? [view] : []));
  if (focus && view) view.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
}

async function digest(value) {
  const bytes = new TextEncoder().encode('ESM-QUIZ-2026:' + value);
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(result), x => x.toString(16).padStart(2, '0')).join('');
}
get('#access').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const input = get('#pin');
  const button = form.querySelector('button');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const hash = await digest(input.value);
    if (hash !== '5a206e35f628fc991df8fe731d50318ee111286b5c928e5a5095fc808b92932c') {
      errorTo(get('#access-error'), 'La clave no coincide.');
      input.select();
      return;
    }
    input.value = '';
    errorTo(get('#access-error'), '');
    allowed = true;
    save();
    render();
  } catch {
    errorTo(get('#access-error'), 'Abre la dirección HTTPS de Esmeeting Quiz.');
  } finally {
    button.disabled = false;
  }
});
logout.addEventListener('click', () => {
  if (game && !confirm('¿Cerrar el acceso y descartar la partida de esta pestaña?')) return;
  allowed = false;
  game = null;
  save();
  render();
  get('#pin').focus();
});

function validated(raw) {
  function text(value, max) {
    if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('Revisa el texto y la longitud del cuestionario.');
    return value.trim();
  }
  const packs = Array.isArray(raw) ? raw : [raw];
  if (!packs.length || packs.length > 40) throw new Error('Incluye entre 1 y 40 cuestionarios.');
  return packs.map(pack => {
    if (!pack || !Array.isArray(pack.questions) || !pack.questions.length || pack.questions.length > 40) throw new Error('Cada cuestionario necesita entre 1 y 40 preguntas.');
    const questions = pack.questions.map((question, i) => {
      if (!question || !Array.isArray(question.options) || question.options.length < 2 || question.options.length > 4 ||
          !Number.isInteger(question.correct) || question.correct < 0 || question.correct >= question.options.length) {
        throw new Error('La pregunta ' + (i + 1) + ' necesita de 2 a 4 opciones y una solución válida.');
      }
      const seconds = question.seconds ?? 30;
      if (!Number.isInteger(seconds) || seconds < 10 || seconds > 120) throw new Error('Usa tiempos de 10 a 120 segundos.');
      const options = question.options.map(option => text(option, 180));
      if (new Set(options.map(option => option.toLocaleLowerCase('es'))).size !== options.length) throw new Error('La pregunta ' + (i + 1) + ' tiene opciones repetidas.');
      return { text: text(question.text, 330), options, correct: question.correct, seconds, explanation: text(question.explanation, 460) };
    });
    return { title: text(pack.title, 90), questions };
  });
}

function field(label, input, id) {
  return el('div', { class: 'setup-label' }, el('label', { for: id }, label), input);
}
function setup() {
  let bank = [demo];
  let importing = false;
  const file = el('input', { type: 'file', id: 'bank-file', accept: '.json,application/json' });
  const choice = el('select', { id: 'deck' });
  const names = el('textarea', { id: 'teams', rows: 3, maxlength: 650, required: '' });
  names.value = 'Equipo 1\nEquipo 2\nEquipo 3';
  const timer = el('select', { id: 'timer' }, el('option', { value: 'manual' }, 'Cierre manual'), el('option', { value: 'timed' }, 'Cuenta atrás'));
  const message = el('p', { class: 'alert', role: 'alert', hidden: '' });
  const start = el('button', { class: 'primary full', type: 'submit' }, 'Empezar el concurso', el('span', { 'aria-hidden': 'true' }, '→'));
  const status = el('p', { class: 'muted tiny', role: 'status' }, 'Se incluye un ensayo de dos preguntas.');
  const update = () => {
    choice.replaceChildren(...bank.map((deck, i) => el('option', { value: i }, deck.title + ' (' + deck.questions.length + ')')));
  };
  update();
  file.addEventListener('change', async () => {
    if (importing) return;
    errorTo(message, '');
    start.disabled = true;
    importing = true;
    file.disabled = true;
    try {
      const imported = file.files[0];
      if (imported && imported.size > 400_000) throw new Error('El banco supera 400 KB.');
      if (imported) {
        let source;
        try { source = JSON.parse(await imported.text()); } catch { throw new Error('El archivo no contiene JSON válido.'); }
        bank = validated(source);
        status.textContent = bank.length + (bank.length === 1 ? ' cuestionario disponible.' : ' cuestionarios disponibles.');
      } else {
        bank = [demo];
        status.textContent = 'Se incluye un ensayo de dos preguntas.';
      }
      update();
    } catch (error) {
      errorTo(message, error.message);
      bank = [demo];
      file.value = '';
      status.textContent = 'Puedes usar el ensayo o elegir otro archivo.';
      update();
    } finally {
      importing = false;
      file.disabled = false;
      start.disabled = false;
    }
  });

  const form = el('form', { class: 'stack', method: 'post' },
    field('Importar banco JSON', file, 'bank-file'), status,
    field('Cuestionario', choice, 'deck'),
    field('Alias de los equipos, uno por línea', names, 'teams'),
    field('Tiempo por pregunta', timer, 'timer'),
    el('p', { class: 'muted tiny' }, 'La cuenta atrás avisa. Tú decides cuándo mostrar la solución.'),
    start, message);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (start.disabled) return;
    const teams = names.value.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
    if (!teams.length || teams.length > 20 || teams.some(name => name.length > 28) ||
        new Set(teams.map(name => name.toLocaleLowerCase('es'))).size !== teams.length) {
      errorTo(message, 'Usa de 1 a 20 alias diferentes, de hasta 28 caracteres.');
      return;
    }
    const deck = bank[Number(choice.value)];
    game = { deck, teams, scores: teams.map(() => 0), votes: teams.map(() => null), index: 0, phase: 'question', timed: timer.value === 'timed', started: Date.now() };
    save();
    render();
  });
  return el('div', { class: 'box compact stack' }, heading('h2', 'Prepara el concurso.'),
    el('p', { class: 'muted' }, 'Proyecta esta pantalla. Los equipos eligen una opción y tú marcas sus respuestas.'),
    form);
}

function options(q, results = false) {
  return el('div', { class: 'answers' }, q.options.map((option, index) => {
    const correct = results && q.correct === index;
    const total = results && game.votes.filter(vote => vote === index).length;
    return el('div', { class: correct ? 'answer correct' : 'answer' },
      el('span', { class: 'letter' }, letters[index]),
      el('span', {}, option, results && el('small', {}, (correct ? 'Correcta · ' : '') + total + (total === 1 ? ' voto' : ' votos')),
        results && el('meter', { value: total, max: game.teams.length, 'aria-label': total + ' votos' })));
  }));
}

function updateTimer() {
  if (!clock) return;
  const remaining = Math.max(0, clock.milliseconds - (Date.now() - game.started));
  clock.label.textContent = remaining ? Math.ceil(remaining / 1000) + ' s' : 'Tiempo terminado';
  clock.meter.value = remaining;
}
function band(q, label, timed) {
  const counter = el('span', { class: 'time' }, timed ? '' : label === 'Pregunta' ? 'Cierre manual' : '');
  const meter = timed && el('progress', { 'aria-label': 'Tiempo restante', max: q.seconds * 1000, value: q.seconds * 1000 });
  if (timed) clock = { label: counter, meter, milliseconds: q.seconds * 1000 };
  return el('div', { class: 'box dark question-head heading-band' },
    el('div', { class: 'question-meta' }, el('p', { class: 'eyebrow' }, label + ' ' + (game.index + 1) + ' de ' + game.deck.questions.length), counter),
    heading('h2', q.text), meter);
}

function question(q) {
  const answered = el('p', { class: 'muted tiny progress-summary', role: 'status' });
  const updateCount = () => { answered.textContent = game.votes.filter(vote => vote !== null).length + ' de ' + game.teams.length + ' equipos con respuesta.'; };
  updateCount();
  const rows = game.teams.map((name, team) => {
    const buttons = q.options.map((_, option) => btn(letters[option], () => {
      game.votes[team] = game.votes[team] === option ? null : option;
      buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(game.votes[team] === index)));
      updateCount();
      save();
    }, 'outline', { 'aria-label': name + ', opción ' + letters[option], 'aria-pressed': String(game.votes[team] === option) }));
    return el('div', { class: 'responder' }, el('span', {}, name), el('div', { class: 'response-buttons' }, buttons));
  });
  const record = el('div', { class: 'box stack' },
    el('h3', {}, 'Marcar respuestas'),
    el('div', { class: 'roster-responses' }, rows), answered,
    btn('Mostrar solución', () => {
      game.scores = game.scores.map((score, i) => score + Number(game.votes[i] === q.correct));
      game.phase = 'reveal';
      save();
      render();
    }));
  return el('div', { class: 'controls-shell' }, band(q, 'Pregunta', game.timed), options(q), record);
}

function reveal(q) {
  return el('div', { class: 'stage' }, band(q, 'Resultado', false), options(q, true),
    el('div', { class: 'explanation' }, el('h3', {}, 'Explicación'), el('p', {}, q.explanation)),
    el('div', { class: 'row' }, btn('Ver clasificación', () => { game.phase = 'scores'; save(); render(); })));
}

function ranking() {
  const rows = game.teams.map((name, i) => ({ name, score: game.scores[i] })).sort((a, b) => b.score - a.score);
  return rows.map(row => ({ ...row, rank: rows.findIndex(entry => entry.score === row.score) + 1 }));
}
function scores(finish) {
  const ranks = ranking();
  const podium = finish && el('div', { class: 'podium' }, ranks.slice(0, 3).map(row =>
    el('div', { class: row.rank === 1 ? 'podium-card first' : 'podium-card' },
      el('p', {}, 'Puesto ' + row.rank), el('b', {}, row.name), el('p', {}, row.score + ' pt'))));
  const list = el('ol', { class: 'scores', 'aria-label': 'Clasificación por equipos' }, ranks.map(row =>
    el('li', {}, el('span', { class: 'place' }, row.rank), el('strong', {}, row.name),
      el('span', { class: 'points' }, numbers.format(row.score) + ' pt'))));
  return el('div', { class: 'stage compact' },
    el('div', { class: 'box dark stack' }, heading('h2', finish ? 'Podio final.' : 'Clasificación.'), podium),
    el('div', { class: 'box' }, list),
    el('div', { class: 'row' },
      finish ? btn('Descargar resultados', () => download(ranks)) : btn(game.index + 1 === game.deck.questions.length ? 'Ver podio final' : 'Siguiente pregunta', next),
      finish && btn('Preparar otro concurso', () => { game = null; save(); render(); }, 'outline')));
}
function next() {
  if (game.index + 1 >= game.deck.questions.length) {
    game.phase = 'finished';
  } else {
    game.phase = 'question';
    game.index += 1;
    game.votes = game.teams.map(() => null);
    game.started = Date.now();
  }
  save();
  render();
}
function download(rows) {
  const cell = value => {
    const raw = String(value);
    return '"' + (/^\s*[=+@-]/.test(raw) ? "'" + raw : raw).replaceAll('"', '""') + '"';
  };
  const table = [['Puesto', 'Equipo', 'Aciertos'], ...rows.map(row => [row.rank, row.name, row.score])];
  const content = '\ufeff' + table.map(line => line.map(cell).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = el('a', { href: url, download: 'esmeeting-quiz-resultados.csv' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function render(focus = true) {
  clock = null;
  if (!allowed) return display(null, focus);
  if (!game) return display(setup(), focus);
  const q = game.deck.questions[game.index];
  const view = game.phase === 'question' ? question(q) :
    game.phase === 'reveal' ? reveal(q) : scores(game.phase === 'finished');
  display(view, focus);
  updateTimer();
}
render(false);
setInterval(updateTimer, 250);
