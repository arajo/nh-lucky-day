// Shared original soundtrack, played through an actual media element for mobile browsers.
(() => {
  let context, media, enabled=false, key='', samples=[], offset=0, lastSync=0, previewUntil=0, attempt=0, playing=false, problem='';
  const fallbackDuration=8, file='/lucky-bgm.mp3?v=20261228-4';
  function observe(serverTime,sent,received=Date.now()){
    if(!Number.isFinite(serverTime))return;
    const rtt=Math.max(0,received-sent);
    samples.push({rtt,offset:serverTime-(sent+received)/2});if(samples.length>8)samples.shift();
    offset=[...samples].sort((a,b)=>a.rtt-b.rtt)[0].offset;
  }
  function now(){return Date.now()+offset}
  function ensure(){
    if(media)return media;
    media=new Audio(file);media.preload='auto';media.loop=true;media.muted=false;
    media.addEventListener('error',()=>{problem='BGM 파일을 불러오지 못했어요. 새로고침 후 다시 눌러주세요.';enabled=false;playing=false});
    return media;
  }
  try{ensure()}catch{problem='이 브라우저에서 BGM 재생을 준비하지 못했어요.'}
  function duration(){const d=media?.duration;return Number.isFinite(d)&&d>0?d:fallbackDuration}
  function phase(start){const d=duration();return ((now()-start)/1000%d+d)%d}
  function seek(t){try{media.currentTime=t}catch{}}
  function failure(e){return e?.name==='NotAllowedError'?'자동 재생이 차단됐어요. BGM 켜기를 다시 눌러주세요.':'BGM 재생 실패. 새로고침하거나 Safari에서 다시 눌러주세요.'}
  async function play(){
    const stamp=++attempt;playing=true;let timer;
    try{
      // Call play() itself synchronously in the button's gesture; don't await
      // a fetch, decode or AudioContext resume first.
      const promise=ensure().play();
      await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('시간 초과')),6000)})]);
      if(stamp!==attempt)return false;
      playing=false;problem='';return true;
    }catch(e){
      if(stamp===attempt){playing=false;enabled=false;problem=failure(e);try{media.pause()}catch{}}
      return false;
    }finally{clearTimeout(timer)}
  }
  async function unlock(){
    try{
      ensure();enabled=true;problem='';previewUntil=now()+1400;key='';media.muted=false;seek(0);
      const p=play();
      // Keep legacy effects on non-iOS browsers. iOS uses the native media
      // path only, avoiding a second Web Audio session interfering with BGM.
      const nav=window.navigator||{},ios=/iPad|iPhone|iPod/.test(nav.userAgent||'')||(nav.platform==='MacIntel'&&nav.maxTouchPoints>1);
      if(!ios){try{const C=window.AudioContext||window.webkitAudioContext;if(C){context ||= new C();context.resume().catch(()=>{})}}catch{}}
      const ok=await p;
      if(ok)previewUntil=now()+1400;return ok;
    }catch(e){enabled=false;playing=false;problem=failure(e);return false}
  }
  function stop(){if(media&&!media.paused)media.pause();attempt++;playing=false;key='';previewUntil=0}
  function mute(){enabled=false;problem='';stop()}
  function sync(id,start,end=Infinity){
    if(!enabled||!media)return;
    const current=now();
    if(!id||!Number.isFinite(start)||current>=end||current<start){
      if(previewUntil&&(playing||current<previewUntil)&&current<end)return;
      if(key||!media.paused||playing)stop();return;
    }
    previewUntil=0;const target=phase(start);
    if(key!==id){key=id;seek(target);lastSync=current;if(media.paused&&!playing)play();return}
    const d=duration(),delta=Math.abs(media.currentTime-target),drift=Math.min(delta,Math.abs(d-delta));
    if(current-lastSync>1200&&drift>.2){seek(target);lastSync=current}
    if(media.paused&&!playing)play();
  }
  window.GameSound={observe,now,unlock,mute,stop,sync,get context(){return context},get enabled(){return enabled},get error(){return problem},get playing(){return !!media&&!media.paused&&!playing}};
})();
