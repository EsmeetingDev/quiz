import { activityUI } from './actividad-ui.js';
import { receiveText } from './texto.js';
import { eventEditor, example, exportEvent, importEvent, listEvents } from './eventos.js?v=texto1';
import { Room } from './motor.js?v=5';
import { collect, newConnection, pack, randomId, randomPin, unpack } from './enlace.js?v=2';

const get = selector => document.querySelector(selector);
const output = get('#screen');
const entry = get('#entry');
const problem = get('#problem');
const organizer = get('#organizer');
const pair = get('#pair');
const joinForm = get('#join');
const choices = ['A', 'B', 'C', 'D'];
const storedKey = 'esmeeting-quiz-directo-organizacion';
const mobileKey = 'esmeeting-quiz-directo-equipo';
const hostCode = '5a206e35f628fc991df8fe731d50318ee111286b5c928e5a5095fc808b92932c';
const inviteLifetime = 150_000;
const peers = new Map();

let room;
let invite;
let pending;
let player;
let latest;
let mode = 'entry';
let timer;
let stopCamera;
let qrReader;
let playerOffset = 0;
let inviteGeneration = 0;

function saved(key) {
  try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
}
function remember(key, data) {
  try {
    if (data === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(data));
  } catch { /* The open tab remains usable without storage. */ }
}
function identityFor(roomId) {
  let data;
  try { data = JSON.parse(localStorage.getItem(mobileKey)); } catch { data = saved(mobileKey); }
  return data?.room === roomId && data.expires > Date.now() ? data : null;
}
function rememberIdentity(data) {
  const record = { ...data, expires: Date.now() + 6 * 3600_000 };
  try { localStorage.setItem(mobileKey, JSON.stringify(record)); }
  catch { remember(mobileKey, record); }
}

function node(tag, attrs = {}, ...content) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) el.setAttribute(name, value);
  }
  el.append(...content.flat().filter(value => value != null && typeof value !== 'boolean'));
  return el;
}
function button(text, action, style = 'primary', props = {}) {
  const el = node('button', { type: 'button', class: style, ...props }, text);
  el.addEventListener('click', action);
  return el;
}
function header(text) { return node('h2', { tabindex: '-1' }, text); }
function status(text) { return node('p', { class: 'muted' }, text); }
function notify(text = '') { problem.textContent = text; problem.hidden = !text; }
function focusView(content, focus) {
  const previous = document.activeElement?.id;
  entry.hidden = Boolean(content);
  output.hidden = !content;
  organizer.hidden = mode !== 'entry';
  output.replaceChildren(...(content ? [content] : []));
  if (focus && content) {
    content.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } else if (previous && output.contains(document.getElementById(previous))) {
    document.getElementById(previous).focus({ preventScroll: true });
  }
}

async function guard(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ESM-QUIZ-2026:' + value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('') === hostCode;
}
function labelled(text, input) {
  return node('div', { class: 'setup-label' }, node('label', { for: input.id }, text), input);
}
let courseKey;
let courseLoading;

function takeCourseLink() {
  if (!location.hash.startsWith('#organizar=')) return false;
  courseKey = location.hash.slice('#organizar='.length);
  history.replaceState({}, '', location.pathname + location.search + '#organizar');
  return true;
}

async function openOrganization() {
  if (courseLoading) return;
  const currentView = output.firstElementChild;
  let preferred;
  let loadError;
  if (courseKey !== undefined) {
    const key = courseKey;
    courseKey = undefined;
    courseLoading = true;
    try {
      const { installCepCourse } = await import('./preparar-curso-cep.js?v=7');
      preferred = await installCepCourse(key);
    } catch {
      loadError = 'No se pudo cargar el curso del CEP. Abre de nuevo el enlace de Organización del manual.';
    } finally {
      courseLoading = false;
    }
  }
  if (mode !== 'setup' || output.firstElementChild !== currentView) return;
  const existing = saved(storedKey);
  if (existing?.expires > Date.now()) {
    room = new Room(existing);
    mode = 'host';
    renderHost(true);
  } else {
    showSetup(preferred);
  }
  if (loadError) notify(loadError);
}

function enterOrganization() {
  if (mode !== 'entry') return;
  stopCamera?.();
  mode = 'setup';
  history.replaceState({}, '', location.pathname + '#organizar');
  if (saved('esmeeting-quiz-directo-unlocked')) {
    void openOrganization();
    return;
  }
  const code = node('input', { id: 'team-code', type: 'password', inputmode: 'numeric', maxlength: 6, pattern: '[0-9]{6}', required: '' });
  const error = node('p', { class: 'alert', hidden: '', role: 'alert' });
  const submit = node('button', { type: 'submit', class: 'primary full' }, 'Abrir organización');
  const form = node('form', { class: 'stack', method: 'post' }, labelled('Clave de organización', code), submit, error);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    try {
      if (!await guard(code.value)) throw new Error('La clave no coincide.');
      remember('esmeeting-quiz-directo-unlocked', true);
      await openOrganization();
    } catch (errorValue) {
      error.textContent = errorValue.message;
      error.hidden = false;
      code.select();
    } finally {
      submit.disabled = false;
    }
  });
  focusView(node('div', { class: 'box compact stack' }, header('Organización'), form,
    node('a', { href: './aula.html', class: 'action-link outline' }, 'Jugar en una sola pantalla')), true);
}
function showSetup(preferred) {
  notify();
  const catalog = [example, ...listEvents()];
  const eventChoice = node('select', { id: 'event-picker' }, catalog.map(event => node('option', { value: event.id }, event.title)));
  const selected = preferred ?? saved('esmeeting-quiz-evento-seleccionado');
  eventChoice.value = catalog.some(event => event.id === selected) ? selected : catalog.at(1)?.id ?? example.id;
  const picker = node('select', { id: 'quiz-picker' });
  const nextPicker = node('select', { id: 'next-quiz-picker' });
  const file = node('input', { type: 'file', id: 'question-file', accept: '.json,application/json' });
  const time = node('select', { id: 'clock-picker' },
    node('option', { value: '0' }, 'Sin límite'),
    node('option', { value: '90' }, '1 min 30 s'),
    node('option', { value: '120' }, '2 minutos'),
    node('option', { value: '180' }, '3 minutos'),
    node('option', { value: 'bank', selected: '' }, 'Tiempo de cada pregunta'));
  const submit = node('button', { type: 'submit', class: 'primary full' }, 'Abrir sala');
  const chosen = () => catalog.find(event => event.id === eventChoice.value);
  const editor = event => {
    notify();
    const view = eventEditor(event, { node, button, labelled, header,
      accepted: savedEvent => showSetup(savedEvent.id),
      back: () => showSetup(event?.id)
    });
    focusView(view, true);
  };
  const edit = button('Editar evento', () => editor(chosen()), 'outline');
  const exportButton = button('Descargar evento', () => exportEvent(chosen()), 'outline');
  const summary = node('p', { class: 'muted tiny', role: 'status' });
  const form = node('form', { method: 'post', class: 'setup-form' },
    node('div', { class: 'box stack' }, node('h3', {}, 'Evento'),
      labelled('Selecciona el evento', eventChoice),
      node('div', { class: 'row' }, button('Nuevo evento', () => editor(null), 'outline'), edit, exportButton),
      labelled('Importar evento (JSON)', file),
      node('p', { class: 'muted tiny' }, 'Los eventos se guardan en este navegador. Descarga el archivo para compartirlos.')),
    node('div', { class: 'box stack' }, node('h3', {}, 'Partida'),
      labelled('Primera ronda', picker), labelled('Segunda ronda en la misma sala (opcional)', nextPicker),
      summary, labelled('Tiempo para responder', time), submit));
  const updateTime = () => {
    const previous = nextPicker.value;
    const textOnly = picker.value === 'text';
    time.disabled = nextPicker.disabled = textOnly;
    nextPicker.replaceChildren(node('option', { value: '' }, 'Sin segunda ronda'),
      ...chosen().quizzes.flatMap((deck, i) => String(i) === picker.value
        ? [] : [node('option', { value: i }, deck.title)]));
    if (!textOnly && [...nextPicker.options].some(option => option.value === previous)) nextPicker.value = previous;
  };
  picker.addEventListener('change',updateTime);
  function update() {
    const event = chosen();
    remember('esmeeting-quiz-evento-seleccionado', event.id);
    picker.replaceChildren(...event.quizzes.map((deck, i) => node('option', { value: i }, deck.title + ' (' + deck.questions.length + ')')));
    picker.append(node('option',{value:'text'},'Solo actividades de texto'));
    nextPicker.replaceChildren();
    updateTime();
    edit.disabled = exportButton.disabled = event.id === example.id;
    summary.textContent = 'Puedes abrir la sala para recoger preguntas o trabajar un caso por escrito.';
    summary.hidden = Boolean(event.quizzes.length);
    submit.disabled = false;
  }
  update();
  eventChoice.addEventListener('change', update);
  file.addEventListener('change', async () => {
    const selectedFile = file.files[0];
    if (!selectedFile) return;
    notify();
    file.disabled = submit.disabled = true;
    try {
      const event = await importEvent(selectedFile);
      if (form.isConnected) showSetup(event.id);
    } catch (error) {
      if (form.isConnected) notify(error.message);
      file.value = '';
      file.disabled = false;
      update();
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (submit.disabled) return;
    if (!window.RTCPeerConnection || !window.CompressionStream) {
      notify('Este navegador no admite la conexión con los móviles. Abre el concurso en un navegador actualizado.');
      return;
    }
    notify();
    const source = chosen();
    room = Room.create({ id: randomId(), pin: randomPin(), deck: picker.value === 'text' ? {title:'Solo actividades de texto',questions:[]} : source.quizzes[Number(picker.value)],
      nextDeck: nextPicker.disabled || nextPicker.value === '' ? undefined : source.quizzes[Number(nextPicker.value)],
      textActivities: source.textActivities ?? [],
      duration: time.value, eventTitle: source.title });
    mode = 'host';
    broadcast(true);
  });
  focusView(node('div', { class: 'studio' }, node('div', { class: 'setup-head' }, header('Eventos y partidas'),
    status('Elige un evento y una ronda. Conecta los móviles a la misma Wi-Fi.')), form), true);
}

function send(channel, payload) {
  if (channel?.readyState !== 'open' || channel.bufferedAmount > 65_536) return false;
  try { channel.send(JSON.stringify(payload)); return true; } catch { return false; }
}
function packet(raw, max) {
  if (typeof raw !== 'string' || raw.length > max) return null;
  try {
    const result = JSON.parse(raw);
    return result && typeof result === 'object' && !Array.isArray(result) ? result : null;
  } catch { return null; }
}
function active() { return new Set([...peers].filter(([, peer]) => peer.channel.readyState === 'open').map(([id]) => id)); }
function broadcast(focus = false) {
  if (!room) return;
  remember(storedKey, room.data);
  const connected = active();
  for (const [id, link] of peers) send(link.channel, { kind: 'state', state: room.view(id, connected) });
  renderHost(focus);
}
function action(method) {
  try {
    notify();
    room[method]();
    broadcast(true);
  } catch (error) { notify(error.message); }
}
function closeRoom() {
  if (!confirm('¿Cerrar esta partida?')) return;
  if (pair.open) pair.close();
  for (const peer of peers.values()) {
    send(peer.channel, { kind: 'closed' });
    setTimeout(() => peer.connection.close(), 120);
  }
  peers.clear();
  activities.closeProjection();
  room = null;
  remember(storedKey, null);
  mode = 'setup';
  showSetup();
}

function getQr(text, alt) {
  try {
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return node('img', { src: qr.createDataURL(6, 24), alt, class: 'link-qr' });
  } catch {
    return status('Este código ocupa demasiado. Usa la opción de copiar.');
  }
}
async function copy(text, label) {
  try { await navigator.clipboard.writeText(text); label.textContent = 'Copiado.'; }
  catch { label.textContent = 'Selecciona el código y cópialo manualmente.'; }
}
function parseOffer(text) {
  const url = new URL(text.trim(), location.href);
  const match = url.hash.match(/^#equipo=([A-Za-z0-9_-]{1,2000})$/);
  if (url.origin !== location.origin || !match) throw new Error('Escanea una invitación de Esmeeting Quiz.');
  return match[1];
}
function reader() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  if (!qrReader) qrReader = new Promise((resolve, reject) => {
    const script = node('script', { src: './vendor/jsQR.js' });
    script.onload = () => resolve(window.jsQR);
    script.onerror = () => { qrReader = null; script.remove(); reject(new Error('No se pudo abrir el lector QR.')); };
    document.head.append(script);
  });
  return qrReader;
}
function decoder(image, decode) {
  const canvas = document.createElement('canvas');
  const width = image.videoWidth || image.width;
  const height = image.videoHeight || image.height;
  if (!width || !height) return null;
  const scale = Math.min(1, 1080 / Math.max(width, height));
  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return decode(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
}
async function scanIn(video, accept, report, facingMode) {
  stopCamera?.();
  let stream;
  let stopped = false;
  let interval;
  const stop = () => {
    stopped = true;
    clearInterval(interval);
    stream?.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    video.hidden = true;
  };
  stopCamera = stop;
  try {
    const decode = await reader();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facingMode } }, audio: false });
    if (stopped) { stop(); return; }
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
    if (stopped) { stop(); return; }
    interval = setInterval(() => {
      if (video.readyState < 2 || stopped) return;
      try {
        const value = decoder(video, decode);
        if (value) { stop(); accept(value); }
      } catch {
        stop();
        report('No se pudo leer el QR de la cámara.');
      }
    }, 190);
  } catch {
    stop();
    if (stopCamera === stop) report('No se pudo abrir la cámara. Puedes leer una imagen o pegar el código.');
  }
}
pair.addEventListener('close', () => {
  stopCamera?.();
  stopCamera = null;
  if (pending) {
    clearTimeout(pending.timeout);
    pending.connection.close();
  }
  pending = null;
});
function setPair(title, content) {
  const label = node('h3', { id: 'pair-title' }, title);
  pair.replaceChildren(node('div', { class: 'stack' },
    node('div', { class: 'pair-head' }, label, button('Cancelar', () => pair.close(), 'outline')), content));
  if (!pair.open) pair.showModal();
}

function setupPeer(link) {
  link.channel.onmessage = event => {
    const value = packet(event.data, 10000);
    if (!value || !room) return;
    const fail = err => send(link.channel, { kind: 'notice', text: err.message });
    if (!link.team && value.kind === 'join') {
      try {
        if (pending !== link || !pair.open) throw new Error('La invitación ha caducado.');
        room.join(value.pin, value.id, value.name);
        link.team = value.id;
        const old = peers.get(link.team);
        peers.set(link.team, link);
        old?.connection.close();
        clearTimeout(link.timeout);
        pending = null;
        send(link.channel, { kind: 'joined', id: room.data.id });
        if (pair.open) pair.close();
        broadcast(true);
      } catch (error) { fail(error); }
    } else if (link.team && value.kind === 'text' && peers.get(link.team) === link) {
      try {
        if (receiveText(room.data,link.team,value)) room.touch();
        broadcast();
      } catch (err) { send(link.channel,{kind:'text-error',text:err.message}); }
    } else if (link.team && value.kind === 'vote' && peers.get(link.team) === link) {
      try {
        const previousPhase = room.data.phase;
        room.vote(link.team, value.number, value.option, value.round);
        broadcast(previousPhase !== room.data.phase);
      } catch (error) { fail(error); }
    }
  };
  link.channel.onclose = () => {
    if (!link.team || peers.get(link.team) !== link) return;
    peers.delete(link.team);
    broadcast();
  };
  link.connection.onconnectionstatechange = () => {
    if (link.connection.connectionState === 'failed' && pending === link) {
      link.onProblem?.('No se pudo conectar el móvil. Comprueba que los dos dispositivos están en la misma Wi-Fi y permite el acceso a la red local.');
    }
  };
}

async function startPair() {
  if (pending || !room) return;
  const before = room;
  notify();
  let link;
  try {
    const connection = newConnection();
    const channel = connection.createDataChannel('esmeeting-quiz');
    link = { connection, channel, id: randomId(12), team: null };
    pending = link;
    link.timeout = setTimeout(() => { if (pending === link) pair.close(); }, inviteLifetime);
    setupPeer(link);
    setPair('Añadir participante', status('Preparando el QR…'));
    const description = await collect(connection, await connection.createOffer());
    const code = await pack(description, link.id, room.data.pin, room.data.id);
    if (pending !== link || before !== room) return;
    const invitation = new URL('./', location.href);
    invitation.searchParams.set('v', '7');
    invitation.hash = 'equipo=' + code;
    const clipboard = node('p', { class: 'muted route-status', role: 'status' });
    const answer = node('textarea', { id: 'answer-input', rows: 2, maxlength: 2048, placeholder: 'Código del móvil' });
    const video = node('video', { class: 'scan-video', playsinline: '', muted: '', hidden: '' });
    const feedback = node('p', { class: 'muted route-status', role: 'status' });
    link.onProblem = message => { feedback.textContent = message; };
    const accept = async value => {
      if (pending !== link || link.receiving) return;
      link.receiving = true;
      try {
        const combined = value.trim().replace(/^ESMQ1:/, '');
        const reply = await unpack(combined, 'answer');
        if (reply.id !== link.id) throw new Error('Este código corresponde a otra invitación.');
        await connection.setRemoteDescription(reply.description);
        feedback.textContent = 'Conectando el móvil…';
      } catch (error) {
        link.receiving = false;
        feedback.textContent = error.message;
      }
    };
    const picture = node('input', { type: 'file', id: 'answer-image', accept: 'image/*' });
    picture.addEventListener('change', async () => {
      let bmp;
      try {
        bmp = await createImageBitmap(picture.files[0]);
        const result = decoder(bmp, await reader());
        if (!result) throw new Error();
        accept(result);
      } catch { feedback.textContent = 'No se pudo leer un QR en esa imagen.'; }
      finally { bmp?.close(); picture.value = ''; }
    });
    const read = button('Escanear QR del móvil', () => scanIn(video, accept,
      text => { feedback.textContent = text; }, 'user'), 'primary', { id: 'scan-return' });
    setPair('Añadir participante', node('div', { class: 'pair-grid' },
      node('div', { class: 'stack' }, node('h3', {}, '1. Muestra la invitación a una persona'), status('La persona escanea la invitación, escribe su nombre o alias y pulsa Continuar.'),
        getQr(invitation.href, 'QR de invitación para una persona'), node('a', { id: 'invitation-link', href: invitation.href, class: 'action-link outline', target: '_blank', rel: 'noopener noreferrer' }, 'Abrir invitación'),
        button('Copiar enlace', () => copy(invitation.href, clipboard), 'outline'), clipboard),
      node('div', { class: 'stack' }, node('h3', {}, '2. Escanea el QR de su móvil'), read, video,
        node('details', {}, node('summary', {}, 'Usar una imagen o pegar código'),
          labelled('Imagen del QR', picture), labelled('Código de respuesta', answer),
          button('Conectar', () => accept(answer.value), 'outline')),
        feedback)));
  } catch (error) {
    if (link && pending !== link) return;
    pair.close();
    notify(error.message);
  }
}

async function acceptInvite(code) {
  const generation = ++inviteGeneration;
  try {
    const decoded = await unpack(code, 'offer');
    if (generation !== inviteGeneration) return;
    invite = decoded;
    const previous = identityFor(invite.room);
    get('#team').value = previous?.name ?? '';
    get('#intro').textContent = 'Escribe tu nombre o alias y pulsa Continuar.';
    joinForm.hidden = false;
    get('#join-options').hidden = true;
    get('#team').focus();
  } catch (error) { if (generation === inviteGeneration) notify(error.message); }
}
function invitationOptions() {
  const input = node('input', { id: 'manual-invite', type: 'url', placeholder: 'https://…' });
  const video = node('video', { class: 'scan-video', playsinline: '', muted: '', hidden: '' });
  const accept = value => {
    try {
      const code = parseOffer(value);
      history.replaceState({}, '', location.pathname + '#equipo=' + code);
      acceptInvite(code);
    } catch (error) { notify(error.message); }
  };
  get('#join-options').replaceChildren(
    button('Escanear QR', () => scanIn(video, accept, notify, 'environment'), 'primary'), video,
    node('details', {}, node('summary', {}, 'Pegar enlace'), labelled('Invitación', input),
      button('Usar enlace', () => accept(input.value), 'outline')));
}

async function join(event) {
  event.preventDefault();
  if (!invite || player) return;
  const submit = joinForm.querySelector('button');
  submit.disabled = true;
  notify();
  try {
    const pin = invite.pin;
    const name = get('#team').value.trim();
    const roomId = invite.room;
    const identity = identityFor(roomId);
    const id = identity?.name === name ? identity.id : randomId();
    const connection = newConnection();
    player = { connection, id, pin, name, roomId };
    const current = player;
    connection.ondatachannel = event => {
      if (event.channel.label !== 'esmeeting-quiz') return event.channel.close();
      current.channel = event.channel;
      const handshake = () => send(current.channel, { kind: 'join', id, pin, name });
      current.channel.onopen = handshake;
      if (current.channel.readyState === 'open') handshake();
      current.channel.onmessage = event => {
        if (player !== current) return;
        const data = packet(event.data, 45_000);
        if (!data) return;
        if (data.kind === 'joined' && data.id === roomId) {
          clearTimeout(current.timeout);
          rememberIdentity({ id, room: roomId, name });
        } else if (data.kind === 'state' && data.state?.pin === pin) {
          const previous = latest;
          latest = data.state;
          activities.acknowledge(latest);
          playerOffset = latest.now - Date.now();
          notify();
          if (!previous || latest.updated !== previous.updated || latest.connected !== previous.connected) {
            renderPlayer(!previous || previous.phase !== latest.phase || previous.number !== latest.number);
          }
        } else if (data.kind === 'text-error') {
          activities.failed(latest);
          renderPlayer(false);
          notify(data.text);
        } else if (data.kind === 'notice') {
          notify(data.text);
        } else if (data.kind === 'closed') {
          disconnectPlayer('La organización ha cerrado la sala.');
        }
      };
      current.channel.onclose = () => {
        if (player === current) disconnectPlayer('Se perdió la conexión. Pide al ponente una invitación nueva y usa el mismo nombre.');
      };
    };
    connection.onconnectionstatechange = () => {
      if (player === current && connection.connectionState === 'failed') {
        disconnectPlayer('No se pudo conectar. Comprueba la Wi-Fi y permite el acceso a la red local.');
      }
    };
    await connection.setRemoteDescription(invite.description);
    const description = await collect(connection, await connection.createAnswer());
    const code = 'ESMQ1:' + await pack(description, invite.id);
    if (player !== current) return;
    mode = 'player';
    current.timeout = setTimeout(() => {
      if (player === current && !latest) disconnectPlayer('La invitación caducó. Pide un QR nuevo.');
    }, inviteLifetime);
    const feedback = node('p', { class: 'muted route-status', role: 'status' });
    const display = node('textarea', { id: 'return-code', rows: 2, readonly: '' });
    display.value = code;
    focusView(node('div', { class: 'box compact stack' }, header('Muestra tu QR al ponente'),
      status('Deja esta pantalla abierta hasta que el ponente escanee el código.'),
      getQr(code, 'QR de conexión de tu móvil'),
      node('details', {}, node('summary', {}, 'Copiar código'), display,
        button('Copiar', () => copy(code, feedback), 'outline'), feedback),
      button('Cancelar', () => disconnectPlayer('Puedes volver a escanear la invitación.'), 'outline')), true);
  } catch (error) { disconnectPlayer(error.message); }
  finally { submit.disabled = false; }
}
function disconnectPlayer(message, keepUrl = false) {
  const old = player;
  player = null;
  latest = null;
  timer = null;
  if (old) {
    clearTimeout(old.timeout);
    old.connection.close();
  }
  mode = 'entry';
  if (!keepUrl) history.replaceState({}, '', location.pathname);
  inviteGeneration += 1;
  invite = null;
  get('#intro').textContent = 'Escanea una nueva invitación de la sala.';
  joinForm.hidden = true;
  get('#join-options').hidden = false;
  focusView(null);
  notify(message);
}

function updateClock() {
  if (room?.data.phase === 'question' && room.data.deadline !== null && Date.now() >= room.data.deadline) action('reveal');
  if (!timer) return;
  const remaining = Math.max(0, timer.end - Date.now() - (mode === 'player' ? playerOffset : 0));
  const seconds = Math.ceil(remaining / 1000);
  timer.label.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  timer.bar.value = remaining;
  if (mode === 'player' && remaining === 0) output.querySelectorAll('[data-vote]').forEach(btn => { btn.disabled = true; });
}
function questionCard(state) {
  const label = node('span', { class: 'time' }, state.phase === 'question' && state.deadline === null ? 'Sin límite' : '');
  let bar;
  if (state.deadline) {
    const ms = state.deadline - state.started;
    bar = node('progress', { max: ms, value: ms, 'aria-label': 'Tiempo restante' });
    timer = { label, bar, end: state.deadline };
  }
  return node('div', { class: 'box dark question-head heading-band' },
    node('div', { class: 'question-meta' }, node('p', { class: 'eyebrow' }, 'Pregunta ' + state.number + ' de ' + state.total), label),
    node('h2', { tabindex: '-1', class: state.question.text.length > 145 ? 'question-long' : '' }, state.question.text), bar);
}
function optionsFor(state) {
  return node('div', { class: 'answers' }, state.question.options.map((text, index) => {
    const correct = state.result?.correct === index;
    const chosen = state.chosen === index;
    const voteCount = state.result?.votes[index];
    const line = node('span', {}, text);
    if (voteCount !== undefined) {
      line.append(node('small', {}, (correct ? 'Correcta · ' : '') + voteCount + (voteCount === 1 ? ' voto' : ' votos')),
        node('meter', { value: voteCount, max: Math.max(1, state.count), 'aria-label': voteCount + ' votos' }));
    } else if (chosen) line.append(node('small', {}, 'Tu respuesta'));
    const children = [node('span', { class: 'letter', 'aria-hidden': 'true' }, choices[index]), line];
    if (mode === 'player' && state.phase === 'question' && state.chosen === null) {
      return node('button', { type: 'button', class: 'answer', 'data-vote': index, 'aria-label': choices[index] + '. ' + text }, children);
    }
    return node('div', { class: 'answer' + (correct ? ' correct' : chosen ? ' recorded' : '') }, children);
  }));
}
function download(rows) {
  downloadTable([['Puesto', 'Participante', 'Aciertos'], ...rows.map(row => [row.rank, row.nick, row.score])],'esmeeting-quiz-resultados.csv');
}
function downloadTable(table,filename) {
  const cell = value => {
    const raw = String(value);
    return '"' + (/^\s*[=+@-]/.test(raw) ? "'" + raw : raw).replaceAll('"', '""') + '"';
  };
  const content = '\ufeff' + table.map(line => line.map(cell).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = node('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function scoreboard(state, host) {
  const finish = state.phase === 'finished';
  const title = finish ? 'Podio final' : 'Clasificación';
  const podium = finish && node('div', { class: 'podium' }, state.scores.slice(0, 3).map(score =>
    node('div', { class: score.rank === 1 ? 'podium-card first' : 'podium-card' },
      node('p', {}, 'Puesto ' + score.rank), node('b', {}, score.nick), node('p', {}, score.score + ' pt'))));
  const rows = node('ol', { class: 'scores', 'aria-label': 'Clasificación' }, state.scores.map(score =>
    node('li', { class: score.me ? 'me' : undefined }, node('span', { class: 'place' }, score.rank),
      node('strong', {}, score.nick), node('span', { class: 'points' }, score.score + ' pt'))));
  const controls = host && node('div', { class: 'row quiz-actions' },
    finish ? button('Descargar resultados', () => download(state.scores)) : button('Siguiente pregunta', () => action('start')),
    finish && state.nextTitle && button('Preparar segunda ronda', () => action('prepareNextRound')),
    button('Vincular de nuevo', startPair, 'outline', { id: 'reconnect' }),
    finish && button('Cerrar partida', closeRoom, 'outline'));
  return node('div', { class: 'stage compact' }, node('div', { class: 'box dark stack' }, header(title), podium),
    node('div', { class: 'box' }, rows), controls,
    !host && finish && state.nextTitle && status('Deja esta pestaña abierta. El ponente iniciará la siguiente ronda.'));
}
const activities = activityUI({node,button,header,status,labelled,notify,saved,remember,downloadTable,broadcast,
  getRoom:()=>room,connect:startPair,dialog:{show:setPair,close:()=>pair.close()},
  mobile:()=>player, transmit:packet=>send(player?.channel,packet)});

function playView(state, host) {
  if (state.phase === 'activity') return host ? activities.hostView(state) : activities.playerView(state);
  if (state.phase === 'lobby') {
    if (!host) return node('div', { class: 'box dark compact stack' }, header('Ya estás en la partida'), status(state.eventTitle), status(state.title), status(state.nick));
    const start = button('Empezar', () => action('start'), 'primary', { id: 'start' });
    start.disabled = state.connected === 0;
    return node('div', { class: 'room-layout' },
      node('div', { class: 'box dark stack' }, header(state.eventTitle), status(state.title), status('PIN de la partida'), node('strong', { class: 'pin-display lobby-pin', id: 'room-pin' }, state.pin),
        button('Añadir participante', startPair, 'primary', { id: 'link-team' })),
      node('div', { class: 'box stack' }, node('h3', {}, state.connected + (state.connected === 1 ? ' participante conectado' : ' participantes conectados')),
        state.roster.length ? node('ul', { class: 'roster' }, state.roster.map(row => node('li', {}, row.nick + (row.connected ? '' : ' (sin conexión)')))) : status('Aún no hay participantes.'),
        node('div', { class: 'row side-action' }, state.total ? start : null, button('Cerrar sala', closeRoom, 'outline'))));
  }
  if (state.phase === 'scores' || state.phase === 'finished') return scoreboard(state, host);
  const buttons = optionsFor(state);
  if (!host && state.phase === 'question' && state.chosen === null) {
    buttons.addEventListener('click', event => {
      const target = event.target.closest('[data-vote]');
      if (!target || target.disabled) return;
      if (send(player?.channel, { kind: 'vote', round: state.round ?? 1, number: state.number, option: Number(target.dataset.vote) })) {
        const group = [...buttons.querySelectorAll('[data-vote]')];
        group.forEach(item => { item.disabled = true; });
        setTimeout(() => {
          if (latest && (latest.round ?? 1) === (state.round ?? 1) && latest.number === state.number &&
              latest.chosen === null && latest.phase === 'question') {
            group.forEach(item => { item.disabled = false; });
          }
        }, 1800);
      } else notify('La conexión está interrumpida. Pide al ponente que vuelva a conectar tu móvil.');
    });
  }
  const result = state.result && node('div', { class: 'explanation' }, node('h3', {}, 'Explicación'), node('p', {}, state.result.explanation));
  const progress = state.phase === 'question' &&
    (host ? 'Respuestas recibidas: ' + state.answered + ' de ' + state.count + '.' : state.chosen === null ? 'Selecciona una respuesta.' : 'Respuesta recibida.');
  const controls = host && (state.phase === 'question' ?
    node('div', { class: 'row quiz-actions' }, button('Cerrar respuestas', () => action('reveal'), 'primary', { id: 'reveal' }),
      button('Vincular de nuevo', startPair, 'outline', { id: 'reconnect' })) :
    node('div', { class: 'row quiz-actions' },
      button(state.number === state.total ? 'Ver podio final' : 'Ver clasificación', () => action('showScores')),
      button('Vincular de nuevo', startPair, 'outline', { id: 'reconnect' })));
  return node('div', { class: 'stage' }, questionCard(state), buttons, progress && node('p', { class: 'score-live', role: 'status' }, progress), result, controls);
}
function renderHost(focus) {
  timer = null;
  const state = room.view(null, active());
  activities.paintProjection(state);
  const view = playView(state,true);
  if (['lobby','scores','reveal','finished'].includes(state.phase)) {
    focusView(node('div',{class:'stack'},view,activities.controls()),focus);
  } else focusView(view,focus);
  updateClock();
}
function renderPlayer(focus) {
  timer = null;
  const field=document.activeElement;
  const selection=field?.id === 'own-contribution' ? [field.selectionStart,field.selectionEnd] : null;
  focusView(playView(latest, false), focus);
  if (selection && !focus) document.getElementById('own-contribution')?.setSelectionRange(...selection);
  updateClock();
}

organizer.addEventListener('click', enterOrganization);
joinForm.addEventListener('submit', join);
invitationOptions();
function currentInvite() { return location.hash.match(/^#equipo=([A-Za-z0-9_-]{1,2000})$/)?.[1]; }
window.addEventListener('hashchange', () => {
  if (takeCourseLink() && mode === 'setup' && get('#event-picker')) {
    void openOrganization();
    return;
  }
  if (mode === 'host' || mode === 'setup' || location.hash === '#pantalla') return;
  if (currentInvite()) {
    const code = currentInvite();
    disconnectPlayer('', true);
    acceptInvite(code);
  } else if (!location.hash && (player || invite)) {
    disconnectPlayer('', true);
  } else if (location.hash === '#organizar') {
    enterOrganization();
  }
});
takeCourseLink();
if (currentInvite()) acceptInvite(currentInvite());
else if (location.hash === '#organizar') enterOrganization();
setInterval(updateClock, 270);
