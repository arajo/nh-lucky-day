export default {async fetch(req,env){const u=new URL(req.url);if(u.pathname.startsWith('/api/')){const room=env.ROOM.get(env.ROOM.idFromName('event'));if(req.method!=='GET'&&!['/api/admin/session','/api/join','/api/balloon/join','/api/balloon/tap'].includes(u.pathname)){const auth=await room.fetch(new Request(new URL('/api/admin/session',req.url),{headers:{Cookie:req.headers.get('Cookie')||''}}));if(req.headers.get('Origin')!==u.origin||!auth.ok)return Response.json({error:'관리자 로그인이 필요합니다'},{status:403});}return room.fetch(req);}return env.ASSETS.fetch(req)}};
export class Room {
 constructor(ctx,env){this.ctx=ctx;this.env=env;}
 async fetch(req){if(new URL(req.url).pathname==='/api/admin/session')return this.adminSession(req);if(new URL(req.url).pathname==='/api/game')return this.game(req);if(new URL(req.url).pathname.startsWith('/api/balloon/'))return this.balloon(req);return this.ctx.blockConcurrencyWhile(async()=>{let s=await this.ctx.storage.get('state')||{names:[],winners:[],closed:false,spin:null};const path=new URL(req.url).pathname;const now=Date.now();if(s.spin&&now>=s.spin.end){s.winners.push(s.spin.name);s.spin=null;await this.ctx.storage.put('state',s)}
 const out=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});const view=()=>({...s,now:Date.now(),spin:s.spin?{...s.spin}:null});
 if(path==='/api/state'&&req.method==='GET')return out(view());if(req.method!=='POST')return out({error:'Method not allowed'},405);let b;try{b=await req.json()}catch{return out({error:'Invalid request'},400)}
 if(path==='/api/join'){const n=String(b.name||'').trim().normalize('NFC');if(s.closed||!n||n.length>30||s.names.length>=100||s.names.includes(n))return out({error:'참여 마감, 중복 이름 또는 입력 오류'},400);s.names.push(n)}else{if(path==='/api/reset-draw'||path==='/api/reset-all'){if(s.spin)return out({error:'추첨 중에는 초기화할 수 없습니다'},409);s.winners=[];s.spin=null;s.resetId=crypto.randomUUID();if(path==='/api/reset-all'){s.names=[];s.closed=false;s.eventId=s.resetId;const z={round:1,phase:'waiting',players:[],history:[],winner:null,run:crypto.randomUUID(),start:0};this.balloonCache=z;await this.ctx.storage.put('balloon',z);}}else if(path==='/api/close')s.closed=true;else if(path==='/api/spin'){const pool=s.names.filter(n=>!s.winners.includes(n));if(!s.closed||s.spin||s.winners.length>=10||!pool.length)return out({error:'추첨 불가'},400);const a=new Uint32Array(1);const limit=Math.floor(4294967296/pool.length)*pool.length;do{crypto.getRandomValues(a)}while(a[0]>=limit);const index=a[0]%pool.length;s.spin={pool,index,name:pool[index],start:now+700,end:now+5700,id:crypto.randomUUID()}}else return out({error:'Not found'},404)}await this.ctx.storage.put('state',s);return out(view())})}

 async balloon(req){
 if(new URL(req.url).pathname.endsWith('/socket')&&req.headers.get('Upgrade')?.toLowerCase()==='websocket'){const pair=new WebSocketPair();this.ctx.acceptWebSocket(pair[1]);return new Response(null,{status:101,webSocket:pair[0]});}
 return this.ctx.blockConcurrencyWhile(async()=>{
 const fresh=()=>({round:1,phase:'waiting',players:[],history:[],winner:null,run:crypto.randomUUID(),start:0});
 let s=this.balloonCache||(this.balloonCache=await this.ctx.storage.get('balloon')||fresh());
 const path=new URL(req.url).pathname.split('/').pop(), now=Date.now(), goal=()=>40+s.round*10;
 const out=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
 const view=()=>({round:s.round,phase:s.phase,players:s.players.map(({id,name,count,color})=>({id,name,count,color})),history:s.history,winner:s.winner,run:s.run,start:s.start,goal:goal(),now:Date.now()});
 if(path==='state'&&req.method==='GET')return out(view());
 if(req.method!=='POST')return out({error:'잘못된 요청'},405);
 let b;try{b=await req.json()}catch{return out({error:'잘못된 입력'},400)}
 let token;
 if(path==='join'){
 const name=String(b.name||'').trim().normalize('NFC');
 const existing=s.players.find(p=>p.name===name);
 if(existing&&!existing.token&&s.phase==='waiting'){token=crypto.randomUUID();existing.token=token;}
 else {if(s.phase!=='waiting'||!name||name.length>30||s.players.length>=100||existing)return out({error:'참가 마감 또는 중복 이름'},400);
 token=crypto.randomUUID();s.players.push({id:crypto.randomUUID(),token,name,count:0,color:Math.round(s.players.length*137.508)%360,last:0,seq:0});}
 }else if(path==='tap'){
 const p=b.token&&s.players.find(p=>p.token===b.token);
 if(!p)return out({error:'다시 참가해주세요'},403);
 if(s.phase!=='running'||now<s.start||b.run!==s.run)return out(view());
 if(!Number.isSafeInteger(b.seq)||b.seq<=p.seq)return out(view());
 if(now-p.last<45)return out(view());
 p.last=now;p.seq=b.seq;p.count++;
 if(p.count>=goal()){s.phase='finished';s.winner={id:p.id,name:p.name,round:s.round};s.history.push(s.winner);}
 }else{
 
 if(path==='start'){if(s.phase!=='waiting'||!s.players.length)return out({error:'시작할 수 없습니다'},409);s.phase='running';s.start=now+3000;}
 else if(path==='next'||path==='reset-round'){if(path==='next'&&s.phase!=='finished')return out({error:'현재 라운드를 완료하세요'},409);if(path==='next')s.round++;else s.history=s.history.filter(w=>w.round!==s.round);s.phase='waiting';s.winner=null;s.start=0;s.run=crypto.randomUUID();s.players.forEach(p=>{p.count=0;p.last=0;p.seq=0});}
 else if(path==='reset-all'){s=fresh();const resetId=crypto.randomUUID();await this.ctx.storage.put('state',{names:[],winners:[],closed:false,spin:null,resetId,eventId:resetId});}else return out({error:'Not found'},404);
 }
 this.balloonCache=s;if(path!=='tap'||s.phase==='finished'||now-(this.lastSave||0)>=500){await this.ctx.storage.put('balloon',s);this.lastSave=now;}if(path!=='tap'||s.phase==='finished'||now-(this.lastBroadcast||0)>=100){this.lastBroadcast=now;for(const ws of this.ctx.getWebSockets()){try{ws.send(JSON.stringify(view()))}catch{}}}return out({...view(),...(token?{token,id:s.players.find(p=>p.token===token).id}:{})});
 });
 }
async game(req){return this.ctx.blockConcurrencyWhile(async()=>{const out=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});let game=await this.ctx.storage.get('game')||'roulette';if(req.method==='GET')return out({game});if(req.method!=='POST')return out({error:'Invalid method'},405);let b;try{b=await req.json()}catch{return out({error:'Invalid request'},400)}if(!['roulette','balloon'].includes(b.game))return out({error:'Invalid game'},400);const a=await this.ctx.storage.get('state')||{names:[],winners:[],closed:false,spin:null},z=this.balloonCache||await this.ctx.storage.get('balloon')||{round:1,phase:'waiting',players:[],history:[],winner:null,run:crypto.randomUUID(),start:0};if((a?.spin&&a.spin.end>Date.now())||z?.phase==='running')return out({error:'진행 중인 게임을 종료하거나 초기화하세요'},409);const names=[...new Set([...a.names,...z.players.map(p=>p.name)])];a.names=names;for(const name of names){if(!z.players.some(p=>p.name===name))z.players.push({id:crypto.randomUUID(),token:null,name,count:0,color:Math.round(z.players.length*137.508)%360,last:0,seq:0});}await this.ctx.storage.put({state:a,balloon:z,game:b.game});this.balloonCache=z;for(const ws of this.ctx.getWebSockets()){try{ws.send(JSON.stringify({game:b.game}))}catch{}}return out({game:b.game})})}
async webSocketMessage(ws,msg){try{const b=JSON.parse(msg);if(b.type!=='tap')return;const r=await this.balloon(new Request('https://internal/api/balloon/tap',{method:'POST',body:JSON.stringify(b)}));ws.send(JSON.stringify({ack:true,state:await r.json(),ok:r.ok}));}catch{try{ws.send(JSON.stringify({ack:true,ok:false,state:{error:'연결 오류'}}))}catch{}}}
webSocketClose(ws){try{ws.close()}catch{}}
async adminSession(req){return this.ctx.blockConcurrencyWhile(async()=>{const out=(x,status=200,headers={})=>Response.json(x,{status,headers:{'Cache-Control':'no-store',...headers}});const token=req.headers.get('Cookie')?.match(/(?:^|;\s*)nh_admin=([^;]+)/)?.[1];let sessions=await this.ctx.storage.get('adminSessions')||[];const now=Date.now();sessions=sessions.filter(s=>s.expiry>now);if(req.method==='GET'){const ok=!!token&&sessions.some(s=>s.token===token);return out({authenticated:ok},ok?200:401)}if(req.method!=='POST'||req.headers.get('Origin')!==new URL(req.url).origin)return out({error:'Invalid request'},403);let b;try{b=await req.json()}catch{return out({error:'Invalid request'},400)}if(b.logout){await this.ctx.storage.put('adminSessions',sessions.filter(s=>s.token!==token));return out({authenticated:false},200,{'Set-Cookie':'nh_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0'})}let attempts=(await this.ctx.storage.get('adminAttempts')||[]).filter(t=>now-t<60000);if(attempts.length>=5)return out({error:'잠시 후 다시 시도하세요'},429);if(!this.env.ADMIN_PASSWORD||b.password!==this.env.ADMIN_PASSWORD){attempts.push(now);await this.ctx.storage.put('adminAttempts',attempts);return out({error:'관리자 비밀번호 오류'},403)}const key=crypto.randomUUID()+crypto.randomUUID();sessions.push({token:key,expiry:now+43200000});await this.ctx.storage.put('adminSessions',sessions.slice(-20));await this.ctx.storage.delete('adminAttempts');return out({authenticated:true},200,{'Set-Cookie':'nh_admin='+key+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=43200'})})}
}