import { beginActivity, currentActivity, chooseText, endActivity, returnToQuiz, contributionRows } from './texto.js';

export function activityUI({node, button, header, status, labelled, notify, dialog, getRoom, broadcast, downloadTable, connect, saved, remember, mobile, transmit}) {
  let projection;
  function paintProjection(state) {
    if (!projection || projection.closed) return;
    const doc=projection.document;
    const main=doc.getElementById('public-screen');
    if (!main) return;
    if (state.phase === 'activity') main.replaceChildren(publicCard(state.activity));
    else main.replaceChildren(node('section',{class:'box dark stack'},header('Esmeeting Quiz'),status('La actividad de texto ha terminado.')));
  }
  function openProjection(state) {
    if (!projection || projection.closed) {
      projection=window.open('','_blank','popup,width=1050,height=720');
      if (!projection) {notify('Permite abrir una ventana nueva para proyectar las respuestas.');return;}
      const doc=projection.document;
      doc.documentElement.lang='es';
      doc.title='Esmeeting Quiz | Proyección';
      for (const href of ['./quiz.css?v=2','./directo.css?v=3']) {
        const link=doc.createElement('link');link.rel='stylesheet';link.href=new URL(href,location.href);doc.head.append(link);
      }
      const main=doc.createElement('main');main.id='public-screen';main.className='frame main stage stack';doc.body.append(main);
    }
    paintProjection(state);
    projection.focus();
  }
  function closeProjection() { if (projection && !projection.closed) projection.close();projection=null; }
  const mutate = (change, focus=false) => {
    try {
      const room = getRoom();
      change(room.data);
      room.touch();
      notify();
      broadcast(focus);
    } catch (err) { notify(err.message); }
  };
  const download = () => downloadTable(contributionRows(getRoom().data),'esmeeting-aportaciones.csv');
  const exportButton = () => button('Descargar aportaciones',download,'outline');
  function launch(kind, prepared) {
    const title = kind === 'queries' ? 'Recoger preguntas' : 'Pedir respuesta escrita';
    const input = node('textarea',{id:'activity-prompt',required:'',maxlength:500,rows:3});
    input.value = prepared?.prompt ?? (kind === 'queries' ? '¿Qué te gustaría preguntar sobre esta sesión?' : '');
    const form = node('form',{class:'stack'},labelled('Enunciado que verá el público',input),
      node('button',{type:'submit',class:'primary'},'Abrir actividad'));
    form.addEventListener('submit',e=>{
      e.preventDefault();
      if (!input.value.trim()) { input.setCustomValidity('Escribe el enunciado.'); input.reportValidity(); return; }
      mutate(d=>{beginActivity(d,{kind,title:prepared?.title ?? title,prompt:input.value});dialog.close();},true);
    });
    input.addEventListener('input',()=>input.setCustomValidity(''));
    dialog.show(title,form);
  }
  function controls() {
    const room = getRoom().data;
    const plans = room.textActivities ?? [];
    const picker = node('select',{id:'activity-picker'},plans.map((a,i)=>node('option',{value:i},a.title)));
    const remembered = saved('esmeeting-plan:'+room.id);
    if (plans[remembered]) picker.value = String(remembered);
    picker.addEventListener('change',()=>remember('esmeeting-plan:'+room.id,Number(picker.value)));
    return node('section',{class:'box stack text-launch'},node('h3',{},'Participación por escrito'),
      node('div',{class:'row'},button('Recoger preguntas',()=>launch('queries'),'outline'),
        button('Pedir respuesta escrita',()=>launch('written'),'outline')),
      plans.length ? node('div',{class:'stack'},labelled('Actividad preparada',picker),
        button('Usar actividad preparada',()=>{const plan=plans[Number(picker.value)]; launch(plan.kind,plan);},'outline')) : null,
      room.textHistory?.length ? exportButton() : null);
  }
  function publicCard(a) {
    return node('section',{class:'box dark stack'},status(a.title), header(a.prompt),
      a.projected.map(text=>node('blockquote',{class:'projected-text'},text)));
  }
  function hostView(state) {
    const a = currentActivity(getRoom().data);
    const box = node('details',{id:'moderation',class:'box stack'},
      node('summary',{},'Revisar aportaciones ('+a.entries.length+')'));
    if (document.getElementById('moderation')?.open) box.open=true;
    const wasSelected = id=>a.selected.includes(id);
    for (const e of a.entries) {
      const name = getRoom().data.teams[e.person]?.nick ?? '';
      box.append(node('article',{class:'contribution stack'},node('strong',{},name),
        node('p',{class:'written-text'},e.text),
        node('div',{class:'row'},
          button(wasSelected(e.id)?'Retirar de la proyección':'Proyectar',()=>mutate(d=>chooseText(d,e.id)),'outline',{'aria-pressed':String(wasSelected(e.id))}),
          a.kind==='queries' ? button(e.answered?'Volver a pendientes':'Marcar como respondida',()=>mutate(()=>{e.answered=!e.answered;}),'outline') : null),
        e.answered ? status('Respondida') : null));
    }
    return node('div',{class:'stage stack'},publicCard(state.activity),
      node('p',{class:'score-live',role:'status'},(a.open?'Actividad abierta':'Actividad cerrada')+' · '+state.activity.participants+' de '+state.count+' participantes han escrito.'),
      node('div',{class:'row'},button('Abrir ventana de proyección',()=>openProjection(state),'outline'),
        button('Vincular participante',connect,'outline')),
      status('Comparte solo la ventana de proyección. Los nombres y las aportaciones pendientes se ven aquí.'),
      box, node('div',{class:'row'},exportButton(),a.open ?
        button('Cerrar actividad',()=>mutate(endActivity,true)) :
        button('Volver a la partida',()=>mutate(returnToQuiz,true))));
  }
  function mobileKey(a) { const p=mobile();return 'esmeeting-texto:'+p.roomId+':'+p.id+':'+a.id; }
  function acknowledge(state) {
    const a=state.activity;
    if (!a || !mobile()) return;
    const key=mobileKey(a), data=saved(key);
    if (!data?.pending) return;
    if (a.lastSeq >= data.pending.seq) {
      if (a.kind==='queries' && data.value?.trim()===data.pending.text) data.value='';
      delete data.pending; remember(key,data);
    } else if (a.open && mobile().retryKey !== key+':'+data.pending.seq) {
      if (transmit(data.pending)) mobile().retryKey=key+':'+data.pending.seq;
    }
  }
  function failed(state) {
    const a=state?.activity;
    if (!a || !mobile()) return;
    const key=mobileKey(a), data=saved(key);
    if (data?.pending) {delete data.pending;remember(key,data);}
  }
  function playerView(state) {
    const a=state.activity, key=mobileKey(a), data=saved(key) ?? {};
    const view=node('div',{class:'stage compact stack'},publicCard(a));
    if (!a.open) {
      view.append(status('Actividad cerrada. El ponente continuará la sesión.'),
        a.lastSeq ? node('div',{class:'box stack'},node('strong',{},a.kind==='written'?'Tu respuesta guardada':'Tu última pregunta recibida'),node('p',{class:'written-text'},a.lastText)) : status('No se recibió una aportación tuya.'));
      return view;
    }
    const field=node('textarea',{id:'own-contribution',rows:4,required:'',maxlength:1000});
    field.value=data.value ?? (a.kind==='written'?a.lastText:'');
    field.addEventListener('input',()=>{data.value=field.value;remember(key,data);field.setCustomValidity('');});
    const save=node('button',{type:'submit',class:'primary'},a.kind==='written'?'Guardar respuesta':'Enviar pregunta');
    const receipt=node('p',{role:'status',class:'muted'},data.pending?'Esperando confirmación…':a.lastSeq?(a.kind==='written'?'Respuesta guardada. Puedes corregirla hasta el cierre.':'Pregunta recibida. Puedes enviar otra.'):'');
    const form=node('form',{class:'box stack'},labelled(a.kind==='written'?'Tu respuesta':'Tu pregunta',field),save,receipt);
    save.disabled=Boolean(data.pending);
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const text=field.value.trim();
      if (!text) {field.setCustomValidity('Escribe algo antes de enviarlo.');field.reportValidity();return;}
      const packet={kind:'text',activityId:a.id,seq:a.lastSeq+1,text};
      data.value=field.value; data.pending=packet;
      remember(key,data);
      if (transmit(packet)) {mobile().retryKey=key+':'+packet.seq; save.disabled=true;receipt.textContent='Esperando confirmación…';}
      else notify('Se ha guardado el texto en este dispositivo. Vuelve a vincularlo para enviarlo.');
    });
    view.append(form);
    return view;
  }
  return {controls,hostView,playerView,acknowledge,failed,paintProjection,closeProjection};
}
