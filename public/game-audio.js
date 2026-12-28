// Shared original soundtrack. Align once at round start; don't interrupt music
// with frequent seeks when network clock samples or browser timestamps wobble.
(() => {
  let context,media,ready=false,wanted=true,key='',round='',roundStart=0,localStart=0,localEnd=Infinity,roundOffset=0,
    samples=[],offset=0,previewUntil=0,attempt=0,pending=false,problem='',notify=()=>{},autoTried=false;
  const fallbackDuration=40,file='/lucky-bgm-long.mp3?v=20261228-5',pref='nh-lucky-bgm';
  try{wanted=sessionStorage.getItem(pref)!=='off'}catch{}
  function save(){try{sessionStorage.setItem(pref,wanted?'on':'off')}catch{}}
  function observe(serverTime,sent,received=Date.now()){
    if(!Number.isFinite(serverTime))return;
    const rtt=Math.max(0,received-sent);samples.push({rtt,offset:serverTime-(sent+received)/2});if(samples.length>8)samples.shift();
    offset=[...samples].sort((a,b)=>a.rtt-b.rtt)[0].offset;
  }
  function now(){return Date.now()+offset}
  function ensure(){
    if(media)return media;
    media=new Audio(file);media.preload='auto';media.loop=true;media.muted=false;
    media.addEventListener('error',()=>{problem='BGM 파일을 불러오지 못했어요. 새로고침 후 다시 눌러주세요.';ready=false;pending=false;notify()});
    return media;
  }
  try{ensure()}catch{problem='이 브라우저에서 BGM 재생을 준비하지 못했어요.'}
  function duration(){const d=media?.duration;return Number.isFinite(d)&&d>0?d:fallbackDuration}
  function active(){const t=Date.now();return !!round&&t>=localStart&&t<localEnd}
  function phase(){const d=duration();return ((Date.now()-localStart)/1000%d+d)%d}
  function seek(t){try{media.currentTime=t}catch{}}
  function failure(e){return e?.name==='NotAllowedError'?'자동 재생이 차단됐어요. 소리 ON을 한 번 더 눌러주세요.':'BGM 재생 실패. 새로고침하거나 Safari에서 다시 눌러주세요.'}
  async function play(){
    const stamp=++attempt;pending=true;let timer;notify();
    try{
      const promise=ensure().play();
      await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('시간 초과')),6000)})]);
      if(stamp!==attempt)return false;
      pending=false;problem='';notify();return true;
    }catch(e){
      if(stamp===attempt){pending=false;ready=false;problem=failure(e);try{media.pause()}catch{}notify()}
      return false;
    }finally{clearTimeout(timer)}
  }
  function stop(){if(media&&!media.paused)media.pause();attempt++;pending=false;key='';previewUntil=0;notify()}
  function mute(){wanted=false;save();ready=false;problem='';stop();notify()}
  function track(){
    if(!wanted||!ready||!media)return;
    if(!active()){
      if(previewUntil&&(pending||Date.now()<previewUntil))return;
      if(key||!media.paused||pending)stop();return;
    }
    previewUntil=0;
    if(key!==round||media.paused&&!pending){
      // Only seek on a new round or genuine pause/resume, not every poll.
      const thisRound=round;key=thisRound;seek(phase());
      if(media.paused&&!pending)play().then(ok=>{
        if(ok&&wanted&&ready&&active()&&key===thisRound){
          const d=duration(),delta=Math.abs(media.currentTime-phase());
          // One correction only when starting was truly delayed (buffering).
          if(Math.min(delta,Math.abs(d-delta))>1)seek(phase());
        }
      });
    }
  }
  function sync(id,start,end=Infinity){
    const next=Number.isFinite(start)?id||'':'';
    if(next!==round||next&&start!==roundStart){
      round=next;roundStart=start;roundOffset=offset;localStart=start-roundOffset;key='';
    }
    localEnd=Number.isFinite(end)?end-roundOffset:Infinity;
    track();
  }
  async function unlock(){
    if(pending||ready&&wanted)return ready;
    try{
      ensure();wanted=true;save();problem='';autoTried=true;media.muted=false;
      const inRound=active();if(inRound){key=round;seek(phase());previewUntil=0}else{key='';seek(0);previewUntil=Date.now()+1400}
      const p=play();
      const nav=window.navigator||{},ios=/iPad|iPhone|iPod/.test(nav.userAgent||'')||(nav.platform==='MacIntel'&&nav.maxTouchPoints>1);
      if(!ios){try{const C=window.AudioContext||window.webkitAudioContext;if(C){context ||= new C();context.resume().catch(()=>{})}}catch{}}
      const ok=await p;
      if(!ok||!wanted)return false;
      ready=true;if(!active())previewUntil=Date.now()+1400;else {previewUntil=0;if(key===round){const d=duration(),delta=Math.abs(media.currentTime-phase());if(Math.min(delta,Math.abs(d-delta))>1)seek(phase())}}
      notify();track();return true;
    }catch(e){ready=false;pending=false;problem=failure(e);notify();return false}
  }
  function bind(button,hint,onContext){
    notify=()=>{
      button.setAttribute('aria-pressed',String(wanted));
      button.textContent=wanted?'🔊 소리 ON':'🔇 소리 OFF';
      hint.textContent=problem||(!wanted?'소리 꺼짐 · 다시 눌러 켤 수 있어요.':pending?'BGM 준비 중…':ready?(previewUntil&&!active()?'1초 확인 음악 · 본 게임부터 연속 재생':'소리 ON · 게임 시작 시 자동 재생'):'기본 소리 ON · 화면을 한 번 터치하면 활성화됩니다.');
      if(onContext)onContext(wanted&&ready?context:null);
    };
    button.onclick=()=>{if(wanted&&(ready||pending))mute();else unlock()};
    const first=e=>{
      if(e.target===button||button.contains?.(e.target))return;
      if(wanted&&!ready&&!pending&&!autoTried){autoTried=true;unlock()}
    };
    // An actual gesture is required on iOS; don't cancel gameplay gestures.
    document.addEventListener('pointerup',first,true);document.addEventListener('click',first,true);
    document.addEventListener('touchend',first,true);notify();
  }
  window.GameSound={observe,now,unlock,mute,stop,sync,bind,get context(){return context},get wanted(){return wanted},get enabled(){return ready&&wanted},get error(){return problem},get playing(){return !!media&&!media.paused&&!pending}};
})();
