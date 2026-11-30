import { listEvents, normalizeEvent, saveEvent } from './eventos.js?v=texto1';

const courseId = 'cep-cordoba-271408fp007';
const revisedId = courseId + '-docente-20261127';
const individualId = courseId + '-individual';
const versionKey = 'esmeeting-quiz-curso-individual';
const dayTwoPrefix = 'Día 2 | Antonio | ';
const dayThreePrefix = 'Día 3 | Nuria | ';
const priorHashes = new Set(['9f362af80680e754013d6acd2c7cfa0ef25e8f49b95051ac29ebbac4cadd4177', '1a888492a9821ebf0b121a3f4661a77916bd3803314125dc4f167b7f62836ccc', '4ebee2579235be67ed6806a83ab9d64ba21383138ff041599ec87ea69c06bcaf']);

async function bankHash(event) {
  const content = JSON.stringify({ title: event.title, quizzes: event.quizzes });
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
}

function decodeBase64Url(text) {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
}

async function updateActivities(saved, official) {
  const marker = 'esmeeting-quiz-actividades-v1:' + saved.id;
  if (localStorage.getItem(marker)) return;
  const activities = saved.textActivities ?? [];
  const additions = official.textActivities.filter(a => !activities.some(old => old.id === a.id));
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(saved.quizzes)));
  const hash = Array.from(new Uint8Array(bytes), v=>v.toString(16).padStart(2,'0')).join('');
  const quizzes = hash === '3464aba425f593de6c0f115e634353b1db1b0acc55a936a8d16074956c7f70bb' ? official.quizzes : saved.quizzes;
  saveEvent({...saved, quizzes, textActivities:[...activities,...additions]}, saved.id);
  localStorage.setItem(marker, '1');
}

function addRounds(id, official, prefix, slug, title) {
  const marker = 'esmeeting-quiz-' + slug + ':' + id;
  if (localStorage.getItem(marker)) return id;
  const extraId = id + '-' + slug;
  const events = listEvents();
  if (events.some(event => event.id === extraId)) return extraId;
  const saved = events.find(event => event.id === id);
  const additions = official.quizzes.filter(round =>
    round.title.startsWith(prefix) && !saved.quizzes.some(existing => existing.title === round.title)
  );
  if (saved.quizzes.length + additions.length > 40) {
    saveEvent({ title, quizzes: additions }, extraId);
    return extraId;
  }
  if (additions.length) {
    saveEvent({ ...saved, quizzes: [...saved.quizzes, ...additions] }, id);
  }
  localStorage.setItem(marker, '1');
  return id;
}

function updateDayTwoRounds(id, official) {
  return addRounds(id, official, dayTwoPrefix, 'dia-2-antonio', 'Curso MICE CEP Córdoba | Día 2 | Antonio');
}

function updateDayThreeRounds(id, official) {
  return addRounds(id, official, dayThreePrefix, 'dia-3-nuria', 'Curso MICE CEP Córdoba | Día 3 | Nuria');
}

function updateExtraRounds(id, official) {
  const afterTwo = updateDayTwoRounds(id, official);
  const afterThree = updateDayThreeRounds(id, official);
  return afterTwo !== id ? afterTwo : afterThree;
}

export async function installCepCourse(secret) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(secret)) throw new Error('Enlace privado incompleto.');

  const { default: bank } = await import('./curso-cep-cifrado.js?v=dia-3-nuria-2');
  const key = await crypto.subtle.importKey('raw', decodeBase64Url(secret), 'AES-GCM', false, ['decrypt']);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decodeBase64Url(bank.nonce) }, key, decodeBase64Url(bank.data));
  const event = normalizeEvent(JSON.parse(new TextDecoder().decode(clear)));

  const events = listEvents();
  const savedId = localStorage.getItem(versionKey);
  const saved = events.find(item => item.id === savedId);
  if (saved && [individualId, revisedId, courseId].includes(savedId)) {
    await updateActivities(saved,event);
    return updateExtraRounds(savedId, event);
  }
  const individual = { ...event, title: event.title + ' · Individual' };
  const priorEvents = [revisedId, courseId]
    .map(id => events.find(item => item.id === id))
    .filter(Boolean);
  let targetId = priorEvents.length ? individualId : courseId;
  for (const saved of priorEvents) {
    if (priorHashes.has(await bankHash(saved))) {
      targetId = saved.id;
      break;
    }
  }
  // Never replace custom edits if the marker was lost but the individual copy remains.
  const existing = events.find(item => item.id === individualId || ([courseId, revisedId].includes(item.id) && item.title === individual.title));
  if (existing) {
    targetId = existing.id;
    await updateActivities(existing,event);
  }
  else {
    saveEvent(individual, targetId);
    localStorage.setItem('esmeeting-quiz-actividades-v1:' + targetId,'1');
  }
  const preferredId = updateExtraRounds(targetId, event);
  localStorage.setItem(versionKey, targetId);
  return preferredId;
}
