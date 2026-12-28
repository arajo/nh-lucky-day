import worker,{Room} from '../src/index.js';
import assert from 'node:assert/strict';
const makeRoom=()=>{
 const m=new Map();let chain=Promise.resolve();
 const storage={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>{if(typeof k==='object'){for(const [a,b] of Object.entries(k))m.set(a,structuredClone(b))}else m.set(k,structuredClone(v))},delete:async k=>m.delete(k)};
 const ctx={storage,blockConcurrencyWhile(fn){const r=chain.then(fn);chain=r.catch(()=>{});return r},getWebSockets:()=>[]};
 const room=new Room(ctx,{ADMIN_PASSWORD:'fixture-secret'});
 const env={ROOM:{idFromName:k=>k,get:()=>room},ASSETS:{fetch:async()=>new Response('fixture')}};
 return {m,env};
};
const {env,m}=makeRoom(),origin='https://fixture.test';let cookie='';
const req=async (path,body,authorized=true)=>{const r=await worker.fetch(new Request(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',...(authorized?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);return {status:r.status,data:await r.json(),cookie:r.headers.get('Set-Cookie')}};
const login=await req('admin/session',{password:'fixture-secret'});assert.equal(login.status,200);cookie=login.cookie.split(';')[0];for(let i=1;i<=35;i++)assert.equal((await req('join',{name:'참가 '+String(i).padStart(2,'0')},false)).status,200);
assert.equal((await req('game',{game:'race'},false)).status,403);
assert.equal((await req('game',{game:'race'})).status,200);
let fakeNow=Date.now();const realNow=Date.now;Date.now=()=>fakeNow;
let winners=[];
try {
 for(let i=0;i<10;i++){
  const spin=await req('spin',{});assert.equal(spin.status,200);const sp=spin.data.spin;assert.equal(sp.mode,'race');assert.equal(sp.pool.length,35-i);assert.ok(!winners.includes(sp.name));assert.equal(sp.end-sp.start,12000);
  assert.equal((await req('spin',{})).status,400);
  assert.equal((await req('join',{name:'늦은 참가'},false)).status,400);
  const shared=await req('state',undefined,false);assert.equal(shared.data.spin.id,sp.id);assert.equal(shared.data.spin.name,sp.name);
  fakeNow=sp.end+1;const done=await req('state',undefined,false);winners.push(sp.name);assert.deepEqual(done.data.winners,winners);assert.equal(done.data.lastRace.name,sp.name);assert.equal(done.data.spin,null);
 }
 assert.equal((await req('spin',{})).status,400);assert.equal(new Set(winners).size,10);
 assert.equal((await req('reset-draw',{})).status,200);const after=await req('state');assert.equal(after.data.names.length,35);assert.equal(after.data.lastRace,undefined);
 assert.equal((await req('game',{game:'balloon'})).status,200);
 const player=await req('balloon/join',{name:'참가 01'},false);assert.equal(player.status,200);
 const start=await req('balloon/start',{});assert.equal(start.status,200);fakeNow=start.data.start+10;let last;
 for(let i=1;i<=50;i++){fakeNow+=50;last=await req('balloon/tap',{token:player.data.token,run:start.data.run,seq:i},false);assert.equal(last.status,200)}
 assert.equal(last.data.winner.name,'참가 01');
 assert.equal((await req('game',{game:'race'})).status,200);assert.equal((await req('state')).data.names.length,35);
 const mixed=await req('spin',{});assert.equal(mixed.status,200);assert.equal(mixed.data.spin.pool.length,34);assert.ok(!mixed.data.spin.pool.includes('참가 01'));fakeNow=mixed.data.spin.end+1;const result=await req('state');assert.equal(result.data.winners.length,1);assert.deepEqual(result.data.otherWinners,['참가 01']);
 assert.equal((await req('game',{game:'box'})).status,200);const box=await req('spin',{});assert.equal(box.status,200);assert.equal(box.data.spin.mode,'box');assert.equal(box.data.spin.pool.length,33);
 console.log('PASS 35 unique entrants, guest authorization, 10 distinct race winners, shared spin/result after refresh, during-race lock, reset, switch roster');
} finally {Date.now=realNow}

