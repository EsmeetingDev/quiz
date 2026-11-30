import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../motor.js';
import { normalizeEvent, saveEvent, listEvents } from '../eventos.js';
import { beginActivity, currentActivity, receiveText, chooseText, endActivity, returnToQuiz, contributionRows } from '../texto.js';
import { demo } from '../catalogo.js';

const plan={id:'caso',kind:'written',title:'Caso de sala',prompt:'¿Qué dato comprobarías?'};
test('Dos rondas conservan la misma sala y rechazan un voto retrasado de la primera', () => {
  const nextDeck = { ...demo, title: 'Repaso' };
  const room = Room.create({id:'ensayo',pin:'000009',deck:demo,nextDeck,duration:'0'});
  const player = '1'.padStart(24, '0');
  room.join('000009', player, 'Docente');
  assert.throws(() => room.prepareNextRound());
  for (const [index, question] of demo.questions.entries()) {
    room.start();
    room.vote(player, index + 1, question.correct, 1);
    room.reveal();
    room.showScores();
  }
  assert.equal(room.data.teams[player].score, demo.questions.length);
  const restored = new Room(JSON.parse(JSON.stringify(room.data)));
  restored.prepareNextRound();
  const lobby = restored.view(player, new Set([player]));
  assert.equal(lobby.pin, '000009');
  assert.equal(lobby.nick, 'Docente');
  assert.equal(lobby.title, 'Repaso');
  assert.equal(lobby.round, 2);
  assert.equal(restored.data.teams[player].score, 0);
  restored.start();
  assert.throws(() => restored.vote(player, 1, demo.questions[0].correct, 1));
  restored.vote(player, 1, demo.questions[0].correct, 2);
  assert.equal(restored.view(player, new Set([player])).chosen, demo.questions[0].correct);
});
function fixture() {
  const room=Room.create({id:'ensayo',pin:'000009',deck:demo,duration:'0',eventTitle:'Ensayo'});
  const people=Array.from({length:9},(_,i)=>String(i+1).padStart(24,'0'));
  people.forEach((id,i)=>room.join(room.data.pin,id,'Docente '+(i+1)));
  return {room,people,data:room.data};
}
test('Una solución editable por persona y proyección de dos textos sin nombres',()=>{
  const {room,people,data}=fixture();
  room.start();assert.throws(()=>beginActivity(data,plan));room.vote(people[0],1,demo.questions[0].correct);room.reveal();
  const activity=beginActivity(data,plan), state=()=>room.view(people[8],new Set(people)).activity;
  const submit=(person,seq,text)=>receiveText(data,person,{activityId:activity.id,seq,text});
  people.forEach((p,i)=>submit(p,1,'Solución '+i));
  assert.equal(submit(people[0],1,'Duplicado'),false);
  assert.equal(state().participants,9); assert.equal(state().total,9);assert.equal(state().lastText,'Solución 8');
  assert(!JSON.stringify(state()).includes('Solución 0'));assert.throws(()=>room.showScores());
  const [one,two,three]=activity.entries.map(e=>e.id);
  chooseText(data,one);chooseText(data,two);assert.throws(()=>chooseText(data,three));
  assert.deepEqual(state().projected,['Solución 0','Solución 1']);
  submit(people[0],2,'Cambio');assert.deepEqual(state().projected,['Solución 1']);
  endActivity(data);assert.throws(()=>submit(people[0],3,'Tarde'));assert.equal(submit(people[0],2,'Cambio'),false);
  const restored=new Room(JSON.parse(JSON.stringify(data)));assert.equal(currentActivity(restored.data).entries.length,9);
  returnToQuiz(restored.data);restored.showScores();assert.equal(restored.data.teams[people[0]].score,1);
  restored.start();assert.equal(restored.data.index,1);assert.equal(contributionRows(data).length,10);
});
test('Turno con varias preguntas, control de versión y aislamiento de sesiones',()=>{
  const {room,people,data}=fixture(); const a=beginActivity(data,{...plan,kind:'queries'});
  const send=(id,seq,text)=>receiveText(data,people[0],{activityId:id,seq,text});
  assert.throws(()=>send(a.id,3,'Salto'));assert.throws(()=>send(a.id,1,' '));assert.throws(()=>send(a.id,1,'x'.repeat(1001)));
  send(a.id,1,' Primera ');send(a.id,2,'Segunda');assert.equal(send(a.id,1,'Primera'),false);
  chooseText(data,a.entries[0].id);chooseText(data,a.entries[1].id);
  assert.deepEqual(room.view(null,new Set()).activity.projected,['Segunda']);assert.equal(a.entries.length,2);
  endActivity(data);returnToQuiz(data);beginActivity(data,plan);assert.throws(()=>send(a.id,3,'Otro turno'));
});
test('Editor y persistencia admiten eventos anteriores y eventos solo de texto',()=>{
  const format='esmeeting-evento-1',store=new Map();
  globalThis.localStorage={get length(){return store.size;},key:i=>[...store.keys()][i],setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)};
  assert.deepEqual(normalizeEvent({title:'Anterior',format,quizzes:[demo]}).textActivities,[]);
  const e=saveEvent({title:'Caso',quizzes:[],textActivities:[plan]});assert.deepEqual(listEvents()[0].textActivities,[plan]);
  assert.equal(listEvents()[0].id,e.id);assert.throws(()=>saveEvent({title:'Error',quizzes:[],textActivities:[{...plan,kind:'otro'}]}));
});
