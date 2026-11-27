const maxDescription = 14_000;
const maxLink = 2_000;
const bases = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decode(code) {
  return Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), ch => ch.charCodeAt(0));
}

export function randomId(size = 18) {
  return encode(crypto.getRandomValues(new Uint8Array(size)));
}

export function randomPin() {
  const digits = crypto.getRandomValues(new Uint8Array(6)).map(value => value % 10);
  return Array.from(digits).join('');
}

async function readBounded(stream, max) {
  const reader = stream.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) {
        await reader.cancel();
        throw new Error('El código de vinculación es demasiado largo.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

function localAddress(address) {
  if (/^[A-Za-z0-9-]{1,63}\.local$/i.test(address)) return true;
  const ipv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(address) && address.split('.').every(part => Number(part) <= 255);
  return (ipv4 && /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(address)) ||
    (/^[a-f0-9:]+$/i.test(address) && /^(::1$|f[cd][a-f0-9]{2}:|fe[89ab][a-f0-9]:)/i.test(address));
}

function localDescription(sdp) {
  return sdp.split('\r\n').filter(line => {
    if (!line.startsWith('a=candidate:')) return true;
    const fields = line.split(/ +/);
    return fields[6] === 'typ' && fields[7] === 'host' && localAddress(fields[4] || '');
  }).join('\r\n');
}

export async function pack(description, id, pin = undefined, room = undefined) {
  const sdp = localDescription(description.sdp);
  if (!/^a=candidate:/m.test(sdp)) throw new Error('No hay una dirección local para conectar los dispositivos.');
  const stream = new Blob([JSON.stringify({ id, pin, room, sdp })]).stream();
  const bytes = await readBounded(stream.pipeThrough(new CompressionStream('deflate')), maxLink);
  const code = encode(bytes);
  if (code.length > maxLink) throw new Error('No se pudo reducir el código para mostrarlo por QR.');
  return code;
}

export async function unpack(code, type) {
  if (typeof code !== 'string' || !code || code.length > maxLink || Array.from(code).some(ch => !bases.includes(ch))) {
    throw new Error('El código de vinculación no es válido.');
  }
  try {
    const compressed = new Blob([decode(code)]).stream().pipeThrough(new DecompressionStream('deflate'));
    const { id, pin, room, sdp: original } = JSON.parse(new TextDecoder().decode(await readBounded(compressed, maxDescription)));
    if (typeof original !== 'string') throw new Error();
    const sdp = localDescription(original);
    if (!/^[A-Za-z0-9_-]{16}$/.test(id) || (type === 'offer' && (!/^\d{6}$/.test(pin) || !/^[A-Za-z0-9_-]{24}$/.test(room))) || !sdp.startsWith('v=0\r\n') ||
        !/^m=application /m.test(sdp) || /^m=(audio|video) /m.test(sdp) || !/^a=candidate:/m.test(sdp)) {
      throw new Error();
    }
    return { id, pin, room, description: { type, sdp } };
  } catch {
    throw new Error('El código no contiene un enlace válido para la red local.');
  }
}

export function newConnection() {
  if (!window.RTCPeerConnection || !window.CompressionStream) throw new Error('Usa un navegador actualizado para vincular móviles.');
  return new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' });
}

export async function collect(connection, description) {
  await connection.setLocalDescription(description);
  if (connection.iceGatheringState !== 'complete') {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish(new Error('El navegador no encontró una conexión local. Comprueba la Wi-Fi.')), 6500);
      function finish(error) {
        clearTimeout(timeout);
        connection.removeEventListener('icegatheringstatechange', check);
        if (error) reject(error); else resolve();
      }
      function check() {
        if (connection.iceGatheringState === 'complete') finish();
      }
      connection.addEventListener('icegatheringstatechange', check);
      check();
    });
  }
  if (!/^a=candidate:/m.test(connection.localDescription?.sdp ?? '')) {
    throw new Error('La red local no está disponible para este navegador.');
  }
  return connection.localDescription;
}
