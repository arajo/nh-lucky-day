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
const ctx=vm.createContext({document:{getElementById:$,createElement:()=>new E(),querySelectorAll:()=>[],body:new E()},window:{PointerEvent:true},location:{search:'',protocol:'https:',host:'fixture'},URLSearchParams,sessionStorage,localStorage,Date:class extends Date{static now(){return time}},GameSound:{now:()=>time,observe(){},sync(){},bind(){},enabled:false},fetch,WebSocket:class{readyState=1},setTimeout,clearTimeout(){},setInterval(){},AbortController,Math,console});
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
// Native audio with default ON, one gesture, and stable per-round anchor.
const audioScript=fs.readFileSync(new URL('../public/game-audio.js',import.meta.url),'utf8');
function device(deviceTime,store=new Map()){
  let current=deviceTime,media,plays=[],seeks=[],reject=false,listeners={};
  class Audio{
    constructor(url){this.url=url;this.paused=true;this._time=0;this.duration=40;media=this}
    get currentTime(){return this._time}set currentTime(t){seeks.push(t);this._time=t}
    addEventListener(){}
    play(){plays.push(this.currentTime);if(reject){const e=Error('autoplay');e.name='NotAllowedError';return Promise.reject(e)}this.paused=false;return Promise.resolve()}
    pause(){this.paused=true}
  }
  const button={textContent:'',setAttribute(k,v){this[k]=v},contains(){return false}},hint={textContent:''};
  const sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
  const context=vm.createContext({window:{navigator:{userAgent:'iPhone'}},Audio,sessionStorage,document:{addEventListener:(k,f)=>listeners[k]=f},setTimeout,clearTimeout,Date:class extends Date{static now(){return current}},Math});
  vm.runInContext(audioScript,context);context.window.GameSound.bind(button,hint);
  return {g:context.window.GameSound,plays,seeks,media,button,hint,store,set:n=>current=n,block:v=>reject=v,touch:()=>listeners.pointerup({target:{}})};
}
const a=device(11000),b=device(21000);
assert.equal(a.g.wanted,true);assert.match(a.button.textContent,/ON/);assert.equal(a.plays.length,0);
a.g.observe(10000,10980,11020);b.g.observe(10000,20980,21020);
a.touch();assert.equal(a.plays.length,1);await settle();b.touch();await settle();
assert.equal(a.g.enabled,true);assert.equal(a.media.paused,false);assert.equal(a.media.url,'/lucky-bgm-long.mp3?v=20261228-5');
a.g.sync(null);assert.equal(a.media.paused,false);
a.set(12500);b.set(22500);a.g.sync(null);b.g.sync(null);assert.equal(a.media.paused,true);assert.equal(b.media.paused,true);
a.g.sync('race',12000);b.g.sync('race',12000);assert.equal(a.media.paused,true);assert.equal(b.media.paused,true);
a.set(13000);b.set(23000);a.g.sync('race',12000);b.g.sync('race',12000);await settle();
assert.equal(a.media.currentTime,0);assert.equal(b.media.currentTime,0);assert.equal(a.media.paused,false);
const before=a.seeks.length;
for(let i=1;i<=30;i++){
  a.set(13000+i*200);a.media._time=i*.2;
  a.g.observe(12000+i*200+(i%2===0?500:-300),13000+i*200-2,13000+i*200+2);
  a.g.sync('race',12000);
}
assert.equal(a.seeks.length,before,'no playback seeks due to clock jitter');
const c=device(22250);c.g.observe(10000,20980,21020);c.g.sync('late',10500);c.touch();await settle();
assert.ok(Math.abs(c.media.currentTime-.75)<.001);
a.g.sync('race',12000,12001);assert.equal(a.media.paused,true);
a.block(true);a.set(22000);a.g.sync('next',13000);await settle();assert.equal(a.g.enabled,false);assert.match(a.g.error,/차단/);
a.block(false);await a.g.unlock();a.g.mute();assert.equal(a.media.paused,true);assert.equal(a.g.wanted,false);
const d=device(22000,a.store);assert.equal(d.g.wanted,false);d.touch();assert.equal(d.plays.length,0);assert.match(d.button.textContent,/OFF/);d.button.onclick();await settle();assert.equal(d.g.wanted,true);assert.equal(d.plays.length,1);
console.log('PASS: default ON first gesture, persistent OFF, smooth fixed-anchor playback without repeated seeks, late join, error/retry, preview and game end (mocked media)');
