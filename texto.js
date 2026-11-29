// Actividades en directo. El ordenador del ponente conserva los textos originales.
export function definition(raw) {
  const kind = raw?.kind;
  if (kind !== 'queries' && kind !== 'written') throw new Error('Selecciona el tipo de actividad.');
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : '';
  if (!title || title.length > 100) throw new Error('Escribe un título de hasta 100 caracteres.');
  if (!prompt || prompt.length > 500) throw new Error('Escribe un enunciado de hasta 500 caracteres.');
  const id = typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(raw.id) ? raw.id : undefined;
  return { ...(id ? {id} : {}), kind, title, prompt };
}

export function beginActivity(room, raw) {
  if (room.currentText || !['lobby', 'reveal', 'scores', 'finished'].includes(room.phase)) {
    throw new Error('Cierra la pregunta o la actividad antes de abrir otra.');
  }
  const plan = definition(raw);
  const history = room.textHistory ??= [];
  if (history.length >= 80) throw new Error('Esta sala ha completado 80 actividades. Descarga las aportaciones y abre otra sala.');
  const activity = { ...plan, id: crypto.randomUUID(), open: true, entries: [], selected: [] };
  history.push(activity);
  room.currentText = activity.id;
  return activity;
}

export function currentActivity(room) {
  return room.currentText ? room.textHistory?.find(a => a.id === room.currentText) : null;
}

function personal(activity, person) {
  return activity.entries.filter(row => row.person === person);
}

export function receiveText(room, person, {activityId, seq, text}) {
  const a = currentActivity(room);
  if (!room.teams[person] || !a || a.id !== activityId) throw new Error('Esta actividad ya no está en pantalla.');
  if (!Number.isSafeInteger(seq) || seq < 1) throw new Error('Vuelve a conectar tu dispositivo.');
  const value = typeof text === 'string' ? text.replace(/\r\n?/g,'\n').trim() : '';
  if (!value || value.length > 1000) throw new Error('Escribe entre 1 y 1.000 caracteres.');
  const rows = personal(a, person);
  const last = rows.at(-1)?.seq ?? 0;
  if (seq <= last) return false; // A retry after a lost receipt is already applied.
  if (!a.open) throw new Error('El ponente ha cerrado la actividad.');
  if (seq !== last + 1) throw new Error('La respuesta cambió en otro dispositivo. Revisa la última versión.');
  if (a.kind === 'queries' && rows.length >= 20) throw new Error('Ya has enviado 20 preguntas en este turno.');
  const prev = a.kind === 'written' ? rows[0] : null;
  if ((room.textChars ?? 0) + value.length - (prev?.text.length ?? 0) > 400000) {
    throw new Error('La sala está llena. Avisa al ponente para que descargue las aportaciones.');
  }
  room.textChars = (room.textChars ?? 0) + value.length - (prev?.text.length ?? 0);
  if (prev) {
    prev.text = value;
    prev.seq = seq;
    // The revised wording must be explicitly approved for projection again.
    a.selected = a.selected.filter(id => id !== prev.id);
  } else {
    a.entries.push({ id: crypto.randomUUID(), person, seq, text: value, answered: false });
  }
  return true;
}

export function textView(room, person) {
  const a = currentActivity(room);
  if (!a) return null;
  const own = personal(a,person);
  return { id:a.id, kind:a.kind, title:a.title, prompt:a.prompt, open:a.open,
    total:a.entries.length, participants:new Set(a.entries.map(e=>e.person)).size,
    lastSeq:own.at(-1)?.seq ?? 0, lastText:own.at(-1)?.text ?? '',
    projected:a.selected.map(id=>a.entries.find(e=>e.id===id)?.text).filter(Boolean) };
}

export function chooseText(room, id) {
  const a=currentActivity(room);
  if (!a?.entries.some(e=>e.id===id)) throw new Error('No se encuentra la aportación.');
  if (a.selected.includes(id)) a.selected=a.selected.filter(value=>value!==id);
  else if (a.kind==='queries') a.selected=[id];
  else if (a.selected.length<2) a.selected.push(id);
  else throw new Error('Retira un texto antes de proyectar otro.');
}

export function endActivity(room) {
  const a=currentActivity(room);
  if (!a) throw new Error('No hay una actividad en curso.');
  a.open=false;
}

export function returnToQuiz(room) {
  if (currentActivity(room)?.open) throw new Error('Cierra primero la actividad.');
  room.currentText=null;
}

export function contributionRows(room) {
  const rows=[['Evento','Sesión o ronda','Actividad','Enunciado','Tipo','Participante','Texto','Respondida']];
  for (const a of room.textHistory ?? []) for (const entry of a.entries) {
    rows.push([room.eventTitle,room.deck.title,a.title,a.prompt,a.kind==='queries'?'Pregunta':'Respuesta escrita',
      room.teams[entry.person]?.nick ?? '',entry.text,a.kind==='queries'?(entry.answered?'Sí':'No'):'']);
  }
  return rows;
}
