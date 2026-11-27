import { listEvents, normalizeEvent, saveEvent } from './eventos.js';

const courseId = 'cep-cordoba-271408fp007';

function decodeBase64Url(text) {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
}

export async function installCepCourse(secret) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(secret)) throw new Error('Enlace privado incompleto.');

  const { default: bank } = await import('./curso-cep-cifrado.js');
  const key = await crypto.subtle.importKey('raw', decodeBase64Url(secret), 'AES-GCM', false, ['decrypt']);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decodeBase64Url(bank.nonce) }, key, decodeBase64Url(bank.data));
  const event = normalizeEvent(JSON.parse(new TextDecoder().decode(clear)));

  // Keep changes a teammate has already saved in this browser.
  if (!listEvents().some(saved => saved.id === courseId)) saveEvent(event, courseId);
  return courseId;
}
