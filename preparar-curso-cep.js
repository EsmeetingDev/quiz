import { listEvents, normalizeEvent, saveEvent } from './eventos.js';

const courseId = 'cep-cordoba-271408fp007';
const revisedId = courseId + '-docente-20261127';
const individualId = courseId + '-individual';
const versionKey = 'esmeeting-quiz-curso-individual';
const priorHashes = new Set(['9f362af80680e754013d6acd2c7cfa0ef25e8f49b95051ac29ebbac4cadd4177', '1a888492a9821ebf0b121a3f4661a77916bd3803314125dc4f167b7f62836ccc', '4ebee2579235be67ed6806a83ab9d64ba21383138ff041599ec87ea69c06bcaf']);

async function bankHash(event) {
  const content = JSON.stringify({ title: event.title, quizzes: event.quizzes });
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
}

function decodeBase64Url(text) {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
}

export async function installCepCourse(secret) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(secret)) throw new Error('Enlace privado incompleto.');

  const { default: bank } = await import('./curso-cep-cifrado.js?v=individual-1');
  const key = await crypto.subtle.importKey('raw', decodeBase64Url(secret), 'AES-GCM', false, ['decrypt']);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decodeBase64Url(bank.nonce) }, key, decodeBase64Url(bank.data));
  const event = normalizeEvent(JSON.parse(new TextDecoder().decode(clear)));

  const events = listEvents();
  const savedId = localStorage.getItem(versionKey);
  if ([individualId, revisedId, courseId].includes(savedId) && events.some(item => item.id === savedId)) return savedId;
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
  if (existing) targetId = existing.id;
  else saveEvent(individual, targetId);
  localStorage.setItem(versionKey, targetId);
  return targetId;
}
