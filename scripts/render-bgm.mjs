import fs from 'node:fs';
const rate=24000,duration=8,step=.25,data=new Float32Array(rate*duration);
const melody=[72,76,79,76,74,77,81,77,71,74,77,79,72,76,74,67,69,72,76,72,71,74,77,74,72,79,76,74,72,67,69,71];
const bass=[48,50,55,48,45,47,48,55],hz=n=>440*2**((n-69)/12);
function note(at,len,n,amp,type){
  const start=Math.round(at*rate), count=Math.min(Math.floor(len*rate),data.length-start), f=hz(n);
  for(let i=0;i<count;i++){
    const t=i/rate,p=2*Math.PI*f*t,env=Math.min(1,t/.009)*Math.min(1,(len-t)/.055)*Math.exp(-t*4);
    data[start+i]+=amp*env*(type==='bass'?Math.sin(p)+.25*Math.sin(2*p):Math.sin(p)+.22*Math.sin(3*p));
  }
}
for(let j=0;j<32;j++){
  const at=j*step;note(at,.21,melody[j],.085,'lead');
  if(j%2===0)note(at,.44,bass[Math.floor(j/4)],.10,'bass');
  let seed=j+7;
  for(let i=0;i<Math.floor(.085*rate)&&Math.round(at*rate)+i<data.length;i++){
    const t=i/rate;seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    data[Math.round(at*rate)+i]+=(j%2===0?.12*Math.sin(2*Math.PI*(72*t-105*t*t))*Math.exp(-t*43):.045*(seed/4294967296*2-1)*Math.exp(-t*70))*Math.min(1,t/.003);
  }
}
let peak=data.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
const wav=Buffer.alloc(44+data.length*2);
wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(data.length*2,40);
for(let i=0;i<data.length;i++)wav.writeInt16LE(Math.round(data[i]/peak*.88*32767),44+i*2);
fs.writeFileSync(process.argv[2]||'/tmp/lucky-bgm.wav',wav);
