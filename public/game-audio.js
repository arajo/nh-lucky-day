// Original procedural arcade soundtrack. No external media or network requests.
(() => {
  let context, buffer, source, key='', muted=false, samples=[], offset=0, anchor=0, lastSync=0;
  const duration=8, step=.25;
  function observe(serverTime, sent, received=Date.now()){
    if(!Number.isFinite(serverTime))return;
    const rtt=Math.max(0,received-sent);
    samples.push({rtt,offset:serverTime-(sent+received)/2});if(samples.length>8)samples.shift();
    offset=[...samples].sort((a,b)=>a.rtt-b.rtt)[0].offset;
  }
  function now(){return Date.now()+offset}
  function makeLoop(ctx){
    const rate=ctx.sampleRate, b=ctx.createBuffer(1,rate*duration,rate), data=b.getChannelData(0);
    const melody=[72,76,79,76,74,77,81,77,71,74,77,79,72,76,74,67,69,72,76,72,71,74,77,74,72,79,76,74,72,67,69,71];
    const bass=[48,50,55,48,45,47,48,55];
    const hz=n=>440*2**((n-69)/12);
    function note(at,len,n,amp,type){
      const start=Math.round(at*rate), count=Math.min(Math.floor(len*rate),data.length-start), f=hz(n);
      for(let i=0;i<count;i++){
        const t=i/rate, p=2*Math.PI*f*t, env=Math.min(1,t/.009)*Math.min(1,(len-t)/.055)*Math.exp(-t*4);
        data[start+i]+=amp*env*(type==='bass'?Math.sin(p)+.25*Math.sin(2*p):Math.sin(p)+.22*Math.sin(3*p));
      }
    }
    for(let j=0;j<32;j++){
      const at=j*step;
      note(at,.21,melody[j],.085,'lead');
      if(j%2===0)note(at,.44,bass[Math.floor(j/4)],.10,'bass');
      // A soft deterministic kick and galloping high percussion.
      let seed=j+7;for(let i=0;i<Math.floor(.085*rate)&&Math.round(at*rate)+i<data.length;i++){
        const t=i/rate;seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        data[Math.round(at*rate)+i]+=(j%2===0?.12*Math.sin(2*Math.PI*(72*t-105*t*t))*Math.exp(-t*43):.045*(seed/4294967296*2-1)*Math.exp(-t*70))*Math.min(1,t/.003);
      }
    }
    return b;
  }
  async function unlock(){
    try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return false;
      context ||= new C();muted=false;
      await context.resume();return context.state==='running';
    }catch{return false}
  }
  function stop(){if(source){try{source.stop()}catch{}source=null}key=''}
  function mute(){muted=true;stop()}
  function sync(id,start,end=Infinity){
    if(!context||context.state!=='running'||muted||!id||!Number.isFinite(start)||now()>=end){stop();return}
    const current=now(), expected=context.currentTime+(start-current)/1000;
    if(source&&key===id&&(Math.abs(expected-anchor)<.14||current-lastSync<2000))return;
    stop();buffer ||= makeLoop(context);
    const delay=Math.max(.025,(start-current)/1000);
    const phase=((current+delay*1000-start)/1000%duration+duration)%duration;
    const src=context.createBufferSource();src.buffer=buffer;src.loop=true;src.connect(context.destination);
    src.start(context.currentTime+delay,phase);
    if(Number.isFinite(end))src.stop(context.currentTime+Math.max(delay+.001,(end-current)/1000));
    source=src;key=id;anchor=expected;lastSync=current;
  }
  window.GameSound={observe,now,unlock,mute,stop,sync,get context(){return context},get enabled(){return !muted&&context?.state==='running'}};
})();
