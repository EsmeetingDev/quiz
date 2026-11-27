'use strict';

const get = selector => document.querySelector(selector);
const screen = get('#screen');
const entry = get('#entry');
const logout = get('#logout');
const numbers = new Intl.NumberFormat('es-ES');
const letters = ['A', 'B', 'C', 'D'];
const demo = {
  title: 'Ensayo | Una jornada profesional',
  questions: [
    {
      text: 'El aforo de la sala es de 160 personas. Hay 151 inscritos, 10 ponentes y 7 personas de organización. Todos estarán dentro en la apertura. ¿Qué haces?',
      options: ['Validar otro espacio o limitar el acceso antes de confirmar la apertura', 'Mantener el programa porque los inscritos caben', 'Añadir ocho sillas al fondo', 'Contar solo a quienes ocupan una silla'],
      correct: 0, seconds: 105,
      explanation: 'El supuesto suma 168 personas dentro. Confirma con la sede qué ocupación está autorizada y ajusta el plan antes de abrir.'
    },
    {
      text: 'La apertura se retrasa 15 minutos. El intérprete termina a la hora prevista y la ponencia siguiente necesita interpretación. ¿Qué verificas primero?',
      options: ['Si puedes alargar la pausa de después', 'Si sigue habiendo servicio y cómo reordenar la escaleta con sala, técnica e interpretación', 'Si hay otra sala disponible al acabar', 'Si puedes enviar la grabación al público'],
      correct: 1, seconds: 90,
      explanation: 'Confirma la disponibilidad que condiciona la ponencia. Después ajusta la escaleta y avisa a quienes ejecutan el cambio.'
    },
    {
      text: 'Has reservado 40 comidas a 24 € por persona. El proveedor confirma que hasta hoy puedes reducir la reserva a 34 sin penalización. Ya tienes 34 confirmaciones. ¿Qué decisión está respaldada?',
      options: ['Cancelar seis después del servicio si sobran', 'Mantener 40 y anotar un ahorro previsto de 144 €', 'Confirmar la reducción por escrito y actualizar el presupuesto en 144 €', 'Cambiar el precio por persona para conservar el total'],
      correct: 2, seconds: 120,
      explanation: 'Seis comidas a 24 € suman 144 €. El ahorro se puede imputar cuando la reducción quede confirmada según las condiciones.'
    },
    {
      text: 'Una persona muestra un correo de inscripción que no aparece en el lector. Hay cola. ¿Qué actuación conserva el flujo y permite resolver el caso?',
      options: ['Registrar otra alta directamente en el lector', 'Parar ambas colas mientras buscas el correo', 'Emitir una acreditación nueva y revisar al cierre', 'Pasar el caso a incidencias y mantener abierta la acreditación normal'],
      correct: 3, seconds: 90,
      explanation: 'Separa la gestión de excepciones de la acreditación normal. Comprueba la inscripción con la fuente autorizada antes de emitir una credencial.'
    },
    {
      text: 'La encuesta obtuvo 40 respuestas de 160 asistentes y una media de 4,5 sobre 5. ¿Cómo presentas el resultado?',
      options: ['La satisfacción de la jornada fue del 90 %', 'Entre 40 respuestas, la media fue 4,5 sobre 5. Respondió el 25 % de asistentes', 'El 75 % del público no quedó satisfecho', 'La media fue 4,5 y representa el resultado de todos'],
      correct: 1, seconds: 105,
      explanation: '40 de 160 es una tasa de respuesta del 25 %. La media describe las respuestas recibidas. No demuestra el grado de satisfacción de quienes no respondieron.'
    }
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
  if (focus && view) {
    view.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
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
  const packs = Array.isArray(raw) ? raw : raw?.format === 'esmeeting-evento-1' ? raw.quizzes : [raw];
  if (!Array.isArray(packs) || !packs.length || packs.length > 40) throw new Error('Incluye entre 1 y 40 cuestionarios.');
  return packs.map(pack => {
    if (!pack || !Array.isArray(pack.questions) || !pack.questions.length || pack.questions.length > 40) throw new Error('Cada cuestionario necesita entre 1 y 40 preguntas.');
    const questions = pack.questions.map((question, i) => {
      if (!question || !Array.isArray(question.options) || question.options.length < 2 || question.options.length > 4 ||
          !Number.isInteger(question.correct) || question.correct < 0 || question.correct >= question.options.length) {
        throw new Error('La pregunta ' + (i + 1) + ' necesita de 2 a 4 opciones y una solución válida.');
      }
      const seconds = question.seconds ?? 90;
      if (!Number.isInteger(seconds) || seconds < 10 || seconds > 300) throw new Error('Usa tiempos de 10 a 300 segundos.');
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
  names.value = '';
  names.placeholder = 'Un nombre por línea';
  const timer = el('select', { id: 'timer' },
    el('option', { value: '0' }, 'Sin límite'),
    el('option', { value: '90', selected: '' }, '1 min 30 s'),
    el('option', { value: '120' }, '2 minutos'),
    el('option', { value: '180' }, '3 minutos'),
    el('option', { value: 'bank' }, 'El tiempo del cuestionario'));
  const message = el('p', { class: 'alert', role: 'alert', hidden: '' });
  const teamError = el('p', { class: 'alert', role: 'alert', hidden: '' });
  const start = el('button', { class: 'primary full', type: 'submit' }, 'Empezar el concurso', el('span', { 'aria-hidden': 'true' }, '→'));
  const status = el('p', { class: 'muted tiny', role: 'status', hidden: '' });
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
        errorTo(status, bank.length + (bank.length === 1 ? ' cuestionario importado.' : ' cuestionarios importados.'));
      } else {
        bank = [demo];
        errorTo(status, '');
      }
      update();
    } catch (error) {
      errorTo(message, error.message);
      bank = [demo];
      file.value = '';
      errorTo(status, '');
      update();
    } finally {
      importing = false;
      file.disabled = false;
      start.disabled = false;
    }
  });

  const form = el('form', { class: 'setup-form', method: 'post' },
    el('div', { class: 'box stack setup-card' },
      el('h3', {}, 'Cuestionario'), field('Selecciona el cuestionario', choice, 'deck'),
      field('Cargar archivo JSON', file, 'bank-file'), status, message),
    el('div', { class: 'box stack setup-card' },
      el('h3', {}, 'Participantes y tiempo'), field('Nombres, uno por línea', names, 'teams'), teamError,
      field('Tiempo para responder', timer, 'timer'),
      el('p', { class: 'muted tiny' }, 'Si se acaba el tiempo, puedes terminar de registrar las respuestas.'), start));
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (start.disabled) return;
    const teams = names.value.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
    if (!teams.length || teams.length > 20 || teams.some(name => name.length > 28) ||
        new Set(teams.map(name => name.toLocaleLowerCase('es'))).size !== teams.length) {
      errorTo(teamError, 'Escribe entre 1 y 20 nombres distintos, de hasta 28 caracteres.');
      names.focus();
      return;
    }
    const deck = bank[Number(choice.value)];
    game = { deck, teams, scores: teams.map(() => 0), votes: teams.map(() => null), index: 0, phase: 'question', duration: timer.value, started: Date.now() };
    save();
    render();
  });
  return el('div', { class: 'studio' },
    el('div', { class: 'setup-head' }, heading('h2', 'Prepara el concurso'),
      el('p', { class: 'muted' }, 'Proyecta las preguntas y registra la respuesta de cada persona.')), form);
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
  const seconds = Math.ceil(remaining / 1000);
  clock.label.textContent = seconds ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : 'Tiempo cumplido';
  clock.label.classList.toggle('expired', seconds === 0);
  clock.meter.value = remaining;
}
function timeFor(q) {
  const value = game.duration ?? (game.timed ? 'bank' : '0');
  return value === 'bank' ? q.seconds : Number(value);
}
function band(q, label, seconds) {
  const counter = el('span', { class: 'time' }, seconds ? '' : label === 'Pregunta' ? 'Sin límite' : '');
  const milliseconds = seconds * 1000;
  const meter = seconds > 0 && el('progress', { 'aria-label': 'Tiempo restante', max: milliseconds, value: milliseconds });
  if (seconds) clock = { label: counter, meter, milliseconds };
  return el('div', { class: 'box dark question-head heading-band' },
    el('div', { class: 'question-meta' }, el('p', { class: 'eyebrow' }, label + ' ' + (game.index + 1) + ' de ' + game.deck.questions.length), counter),
    el('h2', { tabindex: '-1', class: q.text.length > 145 ? 'question-long' : '' }, q.text), meter);
}

function question(q) {
  const answered = el('p', { class: 'muted tiny progress-summary', role: 'status' });
  const updateCount = () => { answered.textContent = game.votes.filter(vote => vote !== null).length + ' de ' + game.teams.length + ' participantes con respuesta.'; };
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
    el('div', { class: 'record-head' }, el('h3', {}, 'Registrar respuestas'), answered),
    el('div', { class: 'roster-responses', role: 'group', 'aria-label': 'Participantes y opciones' }, rows),
    btn('Mostrar solución', () => {
      game.scores = game.scores.map((score, i) => score + Number(game.votes[i] === q.correct));
      game.phase = 'reveal';
      save();
      render();
    }));
  return el('div', { class: 'controls-shell' }, band(q, 'Pregunta', timeFor(q)), options(q), record);
}

function reveal(q) {
  return el('div', { class: 'stage' }, band(q, 'Resultado', 0), options(q, true),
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
  const list = el('ol', { class: 'scores', 'aria-label': 'Clasificación individual' }, ranks.map(row =>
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
  const table = [['Puesto', 'Participante', 'Aciertos'], ...rows.map(row => [row.rank, row.name, row.score])];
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
