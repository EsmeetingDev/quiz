import { listEvents, normalizeEvent, saveEvent } from './eventos.js';

const courseId = 'cep-cordoba-271408fp007';
const revisedId = courseId + '-docente-20261127';
const oldBankHash = '9f362af80680e754013d6acd2c7cfa0ef25e8f49b95051ac29ebbac4cadd4177';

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

  const { default: bank } = await import('./curso-cep-cifrado.js');
  const key = await crypto.subtle.importKey('raw', decodeBase64Url(secret), 'AES-GCM', false, ['decrypt']);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decodeBase64Url(bank.nonce) }, key, decodeBase64Url(bank.data));
  const event = normalizeEvent(JSON.parse(new TextDecoder().decode(clear)));

  const events = listEvents();
  const previous = events.find(item => item.id === courseId);
  const revision = events.find(item => item.id === revisedId);
  if (revision) return revisedId;
  const versionKey = 'esmeeting-quiz-version:' + courseId;
  if (previous && localStorage.getItem(versionKey) === 'docente-20261127') return courseId;
  if (!previous) {
    saveEvent(event, courseId);
    localStorage.setItem(versionKey, 'docente-20261127');
    return courseId;
  }
  const currentHash = await bankHash(previous);
  if (currentHash === await bankHash(event)) {
    localStorage.setItem(versionKey, 'docente-20261127');
    return courseId;
  }
  if (currentHash === oldBankHash) {
    saveEvent(event, courseId);
    localStorage.setItem(versionKey, 'docente-20261127');
    return courseId;
  }

  // Preserve a team's locally edited course as a separate event.
  saveEvent({ ...event, title: event.title + ' · Edición docente' }, revisedId);
  return revisedId;
}
