import worker,{Room} from '../src/index.js';
import assert from 'node:assert/strict';
const m=new Map();let chain=Promise.resolve();const storage={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>{if(typeof k==='object'){for(const [a,b] of Object.entries(k))m.set(a,structuredClone(b))}else m.set(k,structuredClone(v))},delete:async k=>m.delete(k)};
const room=new Room({storage,blockConcurrencyWhile(fn){const r=chain.then(fn);chain=r.catch(()=>{});return r},getWebSockets:()=>[]},{ADMIN_PASSWORD:'fixture-secret'});
const env={ROOM:{idFromName:k=>k,get:()=>room},ASSETS:{fetch:async()=>new Response('fixture')}};
let cookie='',fakeNow=Date.now();Date.now=()=>fakeNow;
const origin='https://fixture.test';
const req=async(path,body,admin=true)=>{const r=await worker.fetch(new Request(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',...(admin?{Cookie:cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);return {status:r.status,data:await r.json(),cookie:r.headers.get('Set-Cookie')}};
const login=await req('admin/session',{password:'fixture-secret'});cookie=login.cookie.split(';')[0];assert.equal(login.status,200);
for(let i=1;i<=35;i++)assert.equal((await req('join',{name:'참가 '+String(i).padStart(2,'0')},false)).status,200);
assert.equal((await req('game',{game:'race'},false)).status,403);
assert.equal((await req('game',{game:'race'})).status,200);
let st=(await req('balloon/state')).data;assert.equal(st.kind,'race');assert.equal(st.goal,50);assert.equal(st.players.length,35);assert.equal(st.ready,0);
assert.equal((await req('spin',{})).status,409);
const tokens=[];
for(const player of st.players){const x=await req('balloon/join',{name:player.name},false);assert.equal(x.status,200);tokens.push({token:x.data.token,id:x.data.id,name:player.name,seq:0});}
assert.equal((await req('balloon/state')).data.ready,35);
const tap=async(player,run,n=1)=>{const ret=await req('balloon/tap',{token:player.token,run,seq:++player.seq,count:n},false);assert.equal(ret.status,200);return ret.data};
let prac=(await req('balloon/practice',{})).data;assert.equal(prac.goal,10);fakeNow=prac.start+100;
let p=tokens[34];await tap(p,prac.run,5);fakeNow+=150;let result=await tap(p,prac.run,5);assert.equal(result.winner.name,p.name);assert.equal(result.history.length,0);
let race=(await req('balloon/start',{})).data;assert.equal(race.goal,50);assert.equal(race.kind,'race');fakeNow=race.start+100;
assert.equal((await req('game',{game:'box'})).status,409);
for(let step=1;step<=49;step++){fakeNow+=50;for(const pl of tokens){result=await tap(pl,race.run);assert.equal(result.players.find(x=>x.id===pl.id).count,step);} }
fakeNow+=50;result=await tap(tokens[7],race.run);assert.equal(result.winner.name,tokens[7].name);assert.equal(result.history.length,1);assert.equal(result.history[0].kind,'race');
assert.equal((await tap(tokens[8],race.run)).winner.name,tokens[7].name);
assert.equal((await req('game',{game:'roulette'})).status,200);
let shared=(await req('state')).data;assert.ok(shared.otherWinners.includes(tokens[7].name));assert.equal(shared.names.length,35);
let spin=(await req('spin',{})).data.spin;assert.equal(spin.pool.length,34);assert.ok(!spin.pool.includes(tokens[7].name));fakeNow=spin.end+10;
assert.equal((await req('game',{game:'race'})).status,200);
let r2=(await req('balloon/start',{})).data;assert.equal(r2.goal,50);assert.ok(r2.excluded.includes(spin.name));assert.ok(r2.excluded.includes(tokens[7].name));assert.equal(r2.ready,35);
fakeNow=r2.start+100;let candidate=tokens.find(t=>!r2.excluded.includes(t.name));
let out=await tap(candidate,r2.run,8);assert.equal(out.players.find(x=>x.id===candidate.id).count,8);
fakeNow+=100;let sameSeq=await req('balloon/tap',{token:candidate.token,run:r2.run,seq:candidate.seq,count:8},false);assert.equal(sameSeq.data.players.find(x=>x.id===candidate.id).count,8);
for(let i=0;i<6;i++){fakeNow+=250;out=await tap(candidate,r2.run,7);}
assert.equal(out.winner.name,candidate.name);assert.equal(out.history.length,2);
assert.equal((await req('game',{game:'balloon'})).status,200);let bl=(await req('balloon/state')).data;assert.equal(bl.kind,'balloon');assert.ok(bl.goal>=50);assert.equal(bl.history.length,2);
// A participant present in the shared roster can still claim controls mid-round.
const extra=await req('join',{name:'추가 참가자'},false);assert.equal(extra.status,200);
assert.equal((await req('game',{game:'race'})).status,200);
const lateRace=(await req('balloon/start',{})).data;fakeNow=lateRace.start+100;
assert.equal((await req('balloon/join',{name:'명단 밖'},false)).status,400);
const late=await req('balloon/join',{name:'추가 참가자'},false);assert.equal(late.status,200);
let lateTap=await req('balloon/tap',{token:late.data.token,run:lateRace.run,seq:1,count:1},false);
assert.equal(lateTap.data.players.find(p=>p.id===late.data.id).count,1);
assert.equal((await req('balloon/join',{name:'추가 참가자'},false)).status,409);
console.log('PASS: 35 claimed entries, practice 10 not awarded, 1,716+ tap requests, exactly one server winner, race/roulette/balloon roster and winner history, batch/replay, 50 goal');

