import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/balloon.html',import.meta.url),'utf8');
const script=source.split('<script>').at(-1).split('</script>')[0];
class E{
  constructor(){this.hidden=false;this.value='';this.disabled=false;this.listeners={};this.children=[];this.style={setProperty(){}};this.classList={toggle(){}};this.textContent='';}
  get firstChild(){return this.children[0]} get lastChild(){return this.children.at(-1)}
  replaceChildren(...c){this.children=c} append(...c){this.children.push(...c)} remove(){}
  addEventListener(k,f){this.listeners[k]=f}
  emit(k,more={}){this.listeners[k]?.({currentTarget:this,pointerType:'touch',detail:1,preventDefault(){},...more})}
}
const els=new Map();const $=k=>{if(!els.has(k))els.set(k,new E());return els.get(k)};
const makeStore=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
const sessionStorage=makeStore(),localStorage=makeStore();
sessionStorage.setItem('balloonToken','testtoken');sessionStorage.setItem('balloonId','p1');
let time=10000, requests=[],pendingHttp=[],count=0,seq=0,phase='waiting',run='round1',start=0;
const state=()=>({kind:'race',ready:1,round:1,phase,players:[{id:'p1',name:'fixture',count,color:80,seq}],history:[],practice:false,excluded:[],winner:null,run,start,goal:50,now:time});
const fetch=async(url,opts={})=>{
  if(url==='/api/game')return {ok:true,json:async()=>({game:'race'})};
  const path=url.split('/').at(-1);
  if(path==='tap'){
    const b=JSON.parse(opts.body);requests.push(b);
    return new Promise((resolve,reject)=>pendingHttp.push({b,resolve,reject}));
  }
  return {ok:true,json:async()=>state()};
};
const fakeTimers=[];
const setTimeout=(f,ms)=>{if(ms===300)fakeTimers.push(f);return 1};
const ctx=vm.createContext({document:{getElementById:$,createElement:()=>new E(),querySelectorAll:()=>[],body:new E()},window:{PointerEvent:true},location:{search:'',protocol:'https:',host:'fixture'},URLSearchParams,sessionStorage,localStorage,Date:class extends Date{static now(){return time}},GameSound:{now:()=>time,observe(){},sync(){},enabled:false},fetch,WebSocket:class{readyState=1},setTimeout,clearTimeout(){},setInterval(){},AbortController,Math,console});
vm.runInContext(script,ctx);
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve()};
await settle();assert.equal($('goLeft').disabled,true);assert.match($('controlHint').textContent,/등록 완료/);
phase='running';start=10100;time=10050;vm.runInContext('update('+JSON.stringify(state())+')',ctx);assert.equal($('goRight').disabled,true);
time=10100;vm.runInContext('tick()',ctx);assert.equal($('goLeft').disabled,false);
$('goLeft').emit('pointerdown');$('goLeft').emit('click');$('goRight').emit('pointerdown');$('goRight').emit('click');
assert.equal($('count').textContent,'2 / 50');assert.equal(requests.length,1);
let first=pendingHttp.shift();count+=first.b.count;seq=first.b.seq;time+=50;first.resolve({ok:true,json:async()=>state()});await settle();
assert.equal(requests.length,2);assert.equal($('count').textContent,'2 / 50');
let second=pendingHttp.shift();const seq2=second.b.seq;second.reject(Error('lost response'));await settle();assert.equal($('count').textContent,'2 / 50');fakeTimers.shift()();await settle();assert.equal(requests.at(-1).seq,seq2);let retry=pendingHttp.shift();count+=retry.b.count;seq=retry.b.seq;time+=50;retry.resolve({ok:true,json:async()=>state()});await settle();assert.equal($('count').textContent,'2 / 50');
// Assistive technology/keyboard-generated click works without pointerdown.
$('goLeft').emit('click',{detail:0});assert.equal($('count').textContent,'3 / 50');
assert.match(source,/>TOUCH<\/button>/);assert.equal((source.match(/>TOUCH<\/button>/g)||[]).length,2);
console.log('PASS: both mobile pointer targets, click deduplication, countdown gating, optimistic 1-step movement, same-sequence retry, accessible click');
// Audio scheduling: different device clocks and a late join converge to the same server phase.
const audioScript=fs.readFileSync(new URL('../public/game-audio.js',import.meta.url),'utf8');
function device(deviceTime){
  let current=deviceTime,starts=[];
  class AudioContext{
    sampleRate=8000;currentTime=10;state='running';destination={};
    resume(){return Promise.resolve()}
    createBuffer(ch,n){const data=new Float32Array(n);return {getChannelData:()=>data}}
    createBufferSource(){return {connect(){},start(t,p){starts.push({t,p})},stop(){}}}
  }
  const context=vm.createContext({window:{AudioContext},Date:class extends Date{static now(){return current}},Math,Float32Array});
  vm.runInContext(audioScript,context);
  return {g:context.window.GameSound,starts,set:n=>current=n};
}
const a=device(11000),b=device(21000);
a.g.observe(10000,10980,11020);b.g.observe(10000,20980,21020);
await a.g.unlock();await b.g.unlock();a.g.sync('race',10500);b.g.sync('race',10500);
assert.ok(Math.abs(a.starts[0].t-b.starts[0].t)<.001);assert.ok(Math.abs(a.starts[0].p-b.starts[0].p)<.001);
b.set(22250);b.g.sync('newrace',10500);assert.ok(Math.abs(b.starts.at(-1).p-.775)<.001);
console.log('PASS: offset-corrected shared BGM start and late join phase; mocked audio scheduling');
