import { definition } from './texto.js';
import { demo, validated } from './catalogo.js?v=2';

const prefix = 'esmeeting-quiz-evento:';
const format = 'esmeeting-evento-1';
const maxEventBytes = 2_500_000;
export const example = { id: 'ensayo', title: 'Ensayo de sala', quizzes: [demo] };

function nameOf(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 180) {
    throw new Error('Escribe un nombre de evento de hasta 180 caracteres.');
  }
  return value.trim();
}

export function normalizeEvent(raw, fallbackName = '') {
  if (Array.isArray(raw) || Array.isArray(raw?.questions)) {
    return { title: nameOf(fallbackName || raw.title || 'Banco importado'), quizzes: validated(raw) };
  }
  if (raw?.format !== format || !Array.isArray(raw.quizzes)) {
    throw new Error('El archivo debe contener un evento o un banco de preguntas de Esmeeting Quiz.');
  }
  const title = nameOf(raw.title);
  if (raw.quizzes.length > 40) throw new Error('El evento admite hasta 40 rondas.');
  const quizzes = raw.quizzes.map((round, index) => {
    try {
      if (!round || Array.isArray(round) || !Array.isArray(round.questions)) throw new Error('Falta la lista de preguntas.');
      return validated(round)[0];
    }
    catch (error) { throw new Error('Ronda ' + (index + 1) + '. ' + error.message); }
  });
  const activities = raw.textActivities ?? [];
  if (!Array.isArray(activities) || activities.length > 80) throw new Error('El evento admite hasta 80 actividades de texto.');
  const textActivities = activities.map(definition);
  return { title, quizzes, textActivities };
}

export function listEvents() {
  try {
    const result = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const value = JSON.parse(localStorage.getItem(key));
        result.push({ ...normalizeEvent(value), id: key.slice(prefix.length), savedAt: value.savedAt ?? 0 });
      } catch { /* A corrupt entry must not hide the other events. */ }
    }
    return result.sort((a, b) => b.savedAt - a.savedAt);
  } catch { return []; }
}

function eventJson(event) {
  return JSON.stringify({ format, title: event.title, quizzes: event.quizzes, textActivities: event.textActivities ?? [] }, null, 2) + '\n';
}

export function saveEvent(event, previousId) {
  const data = normalizeEvent({ ...event, format });
  if (new Blob([eventJson(data)]).size > maxEventBytes) {
    throw new Error('El evento supera 2,5 MB. Reparte las rondas en dos eventos.');
  }
  const id = previousId ?? crypto.randomUUID();
  const entry = { ...data, format, savedAt: Date.now() };
  try {
    localStorage.setItem(prefix + id, JSON.stringify(entry));
  } catch {
    throw new Error('El navegador no pudo guardar el evento. Habilita el almacenamiento del sitio o libera espacio.');
  }
  return { ...entry, id };
}

export async function importEvent(file) {
  if (file.size > maxEventBytes) throw new Error('El archivo supera 2,5 MB.');
  let json;
  try { json = JSON.parse(await file.text()); }
  catch { throw new Error('El archivo no contiene JSON válido.'); }
  return saveEvent(normalizeEvent(json, file.name.replace(/\.json$/i, '')));
}

export function exportEvent(event) {
  const body = eventJson(event);
  const filename = event.title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 105) || 'Evento Esmeeting Quiz';
  const url = URL.createObjectURL(new Blob([body], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1600);
}

export function eventEditor(event, { node, button, labelled, header, accepted, back }) {
  const model = { title: event?.title ?? '', textActivities: structuredClone(event?.textActivities ?? []), quizzes: structuredClone(event?.quizzes ?? []) };
  const form = node('form', { class: 'box stack event-form', method: 'post' });
  const rounds = node('div', { class: 'stack event-rounds' });
  const notice = node('p', { class: 'alert', role: 'alert', hidden: '' });
  const newQuestion = () => ({ text: '', options: ['', '', '', ''], correct: 0, seconds: 90, explanation: '' });
  const field = (label, id, value, update, attributes = {}, tag = 'input') => {
    const control = node(tag, { id, ...attributes });
    control.value = value;
    control.addEventListener('input', () => update(control.value));
    return labelled(label, control);
  };
  const error = text => {
    notice.textContent = text;
    notice.hidden = !text;
  };
  function paint(roundToOpen = 0) {
    const blocks = model.quizzes.map((round, index) => {
      const id = 'round-' + index;
      const list = round.questions.map((question, i) => {
        const questionId = id + '-question-' + i;
        const title = field('Enunciado', questionId + '-text', question.text, v => { question.text = v; }, { maxlength: 330, rows: 2 }, 'textarea');
        const options = Array.from({ length: 4 }, (_, n) => field('Opción ' + 'ABCD'[n], questionId + '-answer-' + n, question.options[n] ?? '',
          v => { question.options[n] = v; }, { maxlength: 180 }));
        const solution = node('select', { id: questionId + '-correct' },
          [...'ABCD'].map((label, n) => node('option', { value: n }, label)));
        solution.value = String(question.correct);
        solution.addEventListener('change', () => { question.correct = Number(solution.value); });
        const time = field('Segundos', questionId + '-duration', question.seconds, v => { question.seconds = Number(v); }, { type: 'number', min: 10, max: 300, step: 1 });
        const explanation = field('Explicación', questionId + '-explanation', question.explanation, v => { question.explanation = v; }, { maxlength: 460, rows: 2 }, 'textarea');
        const remove = button('Quitar pregunta', () => {
          round.questions.splice(i, 1);
          paint(index);
        }, 'outline', { 'aria-label': 'Quitar pregunta ' + (i + 1) });
        const item = node('fieldset', { class: 'event-question stack' }, node('legend', {}, 'Pregunta ' + (i + 1)), title,
          node('div', { class: 'event-grid' }, options),
          node('div', { class: 'event-grid' }, labelled('Opción correcta', solution), time), explanation,
          node('div', { class: 'row' }, remove));
        return item;
      });
      const add = button('Añadir pregunta', () => {
        if (round.questions.length === 40) return error('La ronda admite hasta 40 preguntas.');
        round.questions.push(newQuestion());
        paint(index);
        document.getElementById(id + '-question-' + (round.questions.length - 1) + '-text')?.focus();
      }, 'outline');
      const remove = button('Quitar ronda', () => {
        model.quizzes.splice(index, 1);
        paint(Math.max(0, index - 1));
      }, 'outline', { 'aria-label': 'Quitar ronda ' + (index + 1) });
      const holder = node('details', { class: 'event-round', open: index === roundToOpen ? '' : undefined },
        node('summary', {}, round.title || 'Ronda ' + (index + 1)),
        node('div', { class: 'stack' },
          field('Nombre de la ronda', id + '-name', round.title, v => { round.title = v; }, { maxlength: 90 }),
          list, node('div', { class: 'row' }, add, remove)));
      return holder;
    });
    rounds.replaceChildren(...blocks);
  }
  function complete() {
    return { ...model, quizzes: model.quizzes.map(round => ({
      ...round, questions: round.questions.map(question => {
        const options = Array.from(question.options, value => value?.trim() ?? '');
        while (options.length && !options.at(-1)) options.pop();
        if (options.some(value => !value)) throw new Error('Rellena las opciones de cada pregunta en orden, desde A.');
        return { ...question, options };
      })
    })) };
  }
  const addRound = button('Añadir ronda', () => {
    if (model.quizzes.length === 40) return error('El evento admite hasta 40 rondas.');
    model.quizzes.push({ title: '', questions: [newQuestion()] });
    paint(model.quizzes.length - 1);
    document.getElementById('round-' + (model.quizzes.length - 1) + '-name')?.focus();
  }, 'outline');
  const activities = node('div', { class: 'stack' });
  function paintActivities() {
    activities.replaceChildren(...model.textActivities.map((a, i) => {
      const base = 'plan-' + i;
      const kind = node('select', {id:base+'-kind'}, node('option',{value:'written'},'Respuesta escrita'), node('option',{value:'queries'},'Preguntas del público'));
      kind.value = a.kind;
      kind.addEventListener('change', () => { a.kind = kind.value; });
      return node('fieldset',{class:'event-question stack'}, node('legend',{},'Actividad ' + (i+1)),
        labelled('Tipo de actividad',kind),
        field('Título',base+'-title',a.title,v=>{a.title=v;},{maxlength:100}),
        field('Enunciado',base+'-prompt',a.prompt,v=>{a.prompt=v;},{maxlength:500,rows:3},'textarea'),
        button('Quitar actividad',()=>{model.textActivities.splice(i,1);paintActivities();},'outline'));
    }));
  }
  paintActivities();
  const addActivity = button('Añadir actividad de texto',()=>{
    if (model.textActivities.length >= 80) return error('El evento admite hasta 80 actividades.');
    model.textActivities.push({id:crypto.randomUUID(),kind:'written',title:'',prompt:''});
    paintActivities();
    document.getElementById('plan-'+(model.textActivities.length-1)+'-title').focus();
  },'outline');
  form.append(
    field('Nombre del evento', 'event-title-edit', model.title, value => { model.title = value; }, { maxlength: 180 }),
    rounds, addRound, node('h3',{},'Actividades de texto'), activities, addActivity, notice,
    node('div', { class: 'row' }, node('button', { type: 'submit', class: 'primary' }, 'Guardar evento'),
      button('Volver a eventos', back, 'outline'))
  );
  form.addEventListener('submit', e => {
    e.preventDefault();
    error('');
    try { accepted(saveEvent(complete(), event?.id)); }
    catch (problem) { error(problem.message); }
  });
  paint();
  return node('section', { class: 'studio' }, header(event ? 'Editar evento' : 'Nuevo evento'), form);
}
