'use strict';
const $=s=>document.querySelector(s),sea=$('#sea'),sky=$('#sky'),scene=$('#scene');
const surf=sea.getContext('2d'),air=sky.getContext('2d',{alpha:false});
const buttons=[...document.querySelectorAll('.modes button')];
const tau=2*Math.PI,clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
let gpu=null;
let basic=false;
try{basic=sessionStorage.getItem('basicSea')==='1'}catch{}
if(!basic){
 try{gpu=gpuRenderer()}catch(err){console.warn(err)}
}
function fallback(){
 try{sessionStorage.setItem('basicSea','1');location.reload()}catch{notice('Lütfen sayfayı yenile',10000)}
}
if(gpu){
 gpu.surface.addEventListener('webglcontextlost',fallback,{once:true});
 gpu.surface.id='ocean';
 scene.appendChild(gpu.surface);
}
const workers=gpu?[]:Array.from({length:clamp((navigator.hardwareConcurrency||6)-1,2,7)},()=>new Worker('water.js'));
const skySize=innerWidth<=700?4096:8192;
const skies=[],cache=[],assets=[],blocks=[];
let yaw=-.074,pitch=.049,goalX=yaw,goalY=pitch,focus=1,zoom=1;
let from=1,to=1,choice=1,blend=0,started=0;
let pixels=gpu?8294400:2073600,last=0,simTime=1.7,frameTime=30,samples=0,busy=false,drag,view='';
const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{willReadFrequently:true});
async function load(id){
 if(skies[id])return;
 let img=new Image();assets[id]=img;img.src='sky'+id+'.jpg';await img.decode();
 if(gpu){
  try{gpu.add(id,img)}catch(err){console.warn(err);fallback();return}
  skies[id]=true;assets[id]=null;return;
 }
 canvas.width=1024;canvas.height=256;g.drawImage(img,0,0,1024,256);
 let map=g.getImageData(0,0,1024,256).data.buffer;
 for(let w of workers)w.postMessage({map,id});
 canvas.width=skySize;canvas.height=canvas.width/4;
 g.drawImage(img,0,0,canvas.width,canvas.height);
 skies[id]={side:canvas.width,data:new Uint32Array(g.getImageData(0,0,canvas.width,canvas.height).data.buffer)};
 canvas.width=canvas.height=1;assets[id]=null;
}
function choose(i){
 choice=i;
 buttons.forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
 if(!skies[i]&&!assets[i])load(i).catch(()=>{assets[i]=null;loadError()});
}
buttons.forEach((b,i)=>b.onclick=()=>choose(i));
function loadError(){notice('Manzara yüklenemedi. Sayfayı yenileyerek tekrar dene.',12000)}
// Retain the subpixel position while panning the panorama.
function smoothPixel(map,x,y,side){
 const ix=Math.floor(x),iy=Math.floor(y),mask=side-1;
 let top=iy*side,bot=top+side,l=ix&mask,r=(ix+1)&mask;
 const a=map[top+l],b=map[top+r],c=map[bot+l],d=map[bot+r];
 const tx=((x-ix)*256)|0,ty=((y-iy)*256)|0;
 const rb=0xff00ff;
 let m=(((a&rb)*(256-tx)+(b&rb)*tx)>>>8)&rb;
 let n=(((c&rb)*(256-tx)+(d&rb)*tx)>>>8)&rb;
 let g=(((a>>8&255)*(256-tx)+(b>>8&255)*tx)*(256-ty)+((c>>8&255)*(256-tx)+(d>>8&255)*tx)*ty);
 return 0xff000000|(((m*(256-ty)+n*ty)>>>8)&rb)|((g>>8)&0xff00);
}
function showSky(w,h,f,a,b,m){
 const key=[w,h,f,yaw,pitch,a,b,m].join();
 if(view===key)return null;
 view=key;
 if(sky.width!==w||sky.height!==h)cache.length=0;
 // Interpolate the projected azimuth and elevation over small screen cells.
 const cp=Math.cos(pitch),sp=Math.sin(pitch);
 const side=skies[a].side,scale=side/tau,A=skies[a].data,B=skies[b].data;
 let rows=clamp(Math.ceil(h*.5-f*Math.tan(pitch)+8),1,h);
 if(!cache[0]||cache[0].height!==rows)cache[0]=air.createImageData(w,rows);
 const out=new Uint32Array(cache[0].data.buffer);
 const turn=(.5+yaw/tau)*side;
 const step=10;
 for(let j=0;j<rows;j++){
  let v=(j+.5-h*.5)/f,z=cp-sp*v,up=Math.max(0,-sp-v*cp);
  let u0=Math.atan2(-w*.5/f,z)*scale+turn;
  let v0=Math.atan2(up,Math.sqrt(z*z+.25*w*w/(f*f)))*scale;
  for(let start=0;start<w;){
   let length=Math.min(Math.abs(z)<.03?1:step,w-start);
   let x=(start+length-w*.5)/f;
   let u1=Math.atan2(x,z)*scale+turn;
   let v1=Math.atan2(up,Math.sqrt(z*z+x*x))*scale;
   let du=(u1-u0)/length,dv=(v1-v0)/length;
   for(let k=0;k<length;k++){
    let ux=u0+du*(k+.5)-.5,vy=clamp(v0+dv*(k+.5)-.5,0,side/4-1.001);
    let q=smoothPixel(A,ux,vy,side);
    if(m!==0){
     const r=smoothPixel(B,ux,vy,side);
     q=0xff000000|(((q&255)*(1-m)+(r&255)*m)|0)|(((q>>8&255)*(1-m)+(r>>8&255)*m)<<8)|(((q>>16&255)*(1-m)+(r>>16&255)*m)<<16);
    }
    out[j*w+start+k]=q;
   }
   u0=u1;v0=v1;start+=length;
  }
 }
 return cache[0];
}
const held=new Set();
function frame(now){
 if(busy)return;
 busy=true;
 let dt=clamp((now-last)/1000,.001,.065);last=now;
 simTime+=Math.min(dt,.048)*.68;
 const oldX=yaw,oldY=pitch,oldZ=zoom;
 if(held.has('ArrowLeft'))goalX-=dt*.93;
 if(held.has('ArrowRight'))goalX+=dt*.93;
 if(held.has('ArrowUp'))goalY-=dt*.75;
 if(held.has('ArrowDown'))goalY+=dt*.75;
 goalY=clamp(goalY,-1.51,1.51);
 const s=1-Math.exp(-dt*(drag?21:12));
 function ease(v,goal){return Math.abs(goal-v)<.00008?goal:v+(goal-v)*s}
 yaw=ease(yaw,goalX);pitch=ease(pitch,goalY);zoom=ease(zoom,focus);
 if(Math.abs(yaw)>tau){const d=Math.trunc(yaw/tau)*tau;yaw-=d;goalX-=d}
 if(from===to&&choice!==to&&skies[choice]){to=choice;started=now}
 if(from!==to){
  blend=Math.min(1,(now-started)/1200);blend=blend*blend*(3-2*blend);
  if(blend===1){from=to;blend=0}
 }
 const aspect=innerWidth/innerHeight;
 const sf=Math.min(devicePixelRatio,Math.sqrt(8294400/innerWidth/innerHeight));
 const wf=Math.min(devicePixelRatio,Math.sqrt(pixels/innerWidth/innerHeight));
 const w=Math.max(1,workers.length,Math.round(innerWidth*wf)),h=Math.max(1,Math.round(innerHeight*wf));
 const fl=zoom*Math.max(.985,aspect/2.3);
 let done=0;
 const state={width:w,height:h,f:h*fl,time:simTime,angle:yaw,pitch,from,to,blend,
  steady:oldX===yaw&&oldY===pitch&&oldZ===zoom&&from===to};
 if(gpu){
  gpu.draw(state);
  busy=false;requestAnimationFrame(frame);return;
 }
 const skyW=Math.max(1,Math.round(innerWidth*sf)),skyH=Math.max(1,Math.round(innerHeight*sf));
 let projection=null;
 const stamp=performance.now();
 const submit=()=>{
  if(projection){
   if(sky.width!==skyW||sky.height!==skyH){sky.width=skyW;sky.height=skyH}
   air.putImageData(projection,0,0);
  }
  if(sea.width!==w||sea.height!==h){sea.width=w;sea.height=h}
  for(const {block,offset,span} of blocks){
   surf.putImageData(new ImageData(new Uint8ClampedArray(block),span,h),offset,0)
  }
  let elapsed=performance.now()-stamp;
  // Calibrate once, then hold the raster size to avoid oscillations.
  if(!document.hidden&&!drag&&from===to&&pitch>-.22&&pitch<.38&&samples<46){
   samples++;
   if(samples>12)frameTime+=.1*(elapsed-frameTime);
   if(samples===46&&frameTime>43){
    const actual=w*h;
    pixels=Math.max(921600,Math.round(actual*38/frameTime));
   }
  }
  busy=false;
  if(pitch<-.91&&pitch===goalY&&from===to&&!drag&&!held.size)setTimeout(()=>requestAnimationFrame(frame),42);
  else requestAnimationFrame(frame);
 };
 workers.forEach((worker,i)=>{
  let offset=Math.floor(i*w/workers.length),span=Math.floor((i+1)*w/workers.length)-offset;
  let block=blocks[i]?.block;
  if(block?.byteLength!==4*span*h)block=null;
  worker.onmessage=({data})=>{
   blocks[i]={block:data.block,offset,span};
   if(++done===workers.length)submit();
  };
  worker.postMessage({...state,offset,span,block},block?[block]:[]);
 });
 projection=showSky(skyW,skyH,skyH*fl,from,to,blend);
}
load(1).then(()=>{
 requestAnimationFrame(frame);
 for(let i of [0,2])if(!assets[i]&&!skies[i])load(i).catch(()=>{assets[i]=null;if(choice===i)loadError()});
}).catch(loadError);
function reset(){
 goalX=-.074+Math.round((yaw+.074)/tau)*tau;goalY=.049;focus=1;
}
function understood(){$('#hint').style.opacity=0}
let timer;
function notice(msg,duration=2300){
 const text=$('#notice');text.textContent=msg;text.style.opacity=1;
 clearTimeout(timer);timer=setTimeout(()=>text.style.opacity=0,duration);
}
function clean(){
 const hidden=document.body.classList.toggle('hidden');
 if(hidden){scene.focus();notice('Kontrolleri göstermek için bir kez dokun')}
 else $('#notice').style.opacity=0;
}
$('#clean').onclick=clean;
scene.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return;
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,a:goalX,b:goalY,d:0};scene.setPointerCapture(e.pointerId);
};
scene.onpointermove=e=>{
 if(!drag||e.pointerId!==drag.id)return;
 let x=e.clientX-drag.x,y=e.clientY-drag.y,k=1.25/(Math.max(innerHeight*.985,innerWidth/2.3)*focus);
 drag.d=Math.max(drag.d,Math.hypot(x,y));
 if(drag.d>4){goalX=drag.a-x*k;goalY=drag.b-y*k;understood()}
};
scene.onpointerup=e=>{
 if(!drag||e.pointerId!==drag.id)return;
 if(drag.d<5&&document.body.classList.contains('hidden'))clean();
 drag=null;
};
scene.onlostpointercapture=scene.onpointercancel=()=>drag=null;
scene.ondblclick=reset;
scene.onwheel=e=>{e.preventDefault();focus=clamp(focus*Math.exp(-e.deltaY*.00085),.78,2.7)};
const full=$('#full');
if(!document.fullscreenEnabled)full.style.display='none';
full.onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{
  if(!document.fullscreenElement){
   if(!document.body.classList.contains('hidden'))clean();
   notice('Tam ekran desteklenmiyor. Kontroller için ekrana dokun.',3500)
  }
 }
};
document.onfullscreenchange=()=>{
 const active=!!document.fullscreenElement;full.setAttribute('aria-pressed',active);
 full.title=active?'Tam ekrandan çık':'Tam ekran';full.setAttribute('aria-label',full.title)
};
window.onkeydown=e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key.startsWith('Arrow')){e.preventDefault();held.add(e.key);understood()}
 if(e.repeat)return;
 if(e.code==='KeyH'||(e.key==='Escape'&&document.body.classList.contains('hidden')))clean();
 if(e.code==='KeyF')full.click();
 if(e.key==='Home'||e.code==='KeyR')reset();
 if(/^[123]$/.test(e.key))choose(+e.key-1);
};
window.onkeyup=e=>held.delete(e.key);
window.onblur=()=>held.clear();
// Independent bands of filtered stereo noise swell and recede like surf.
let context,volume,audible=false;
function waveSound(){
 context=new AudioContext();volume=context.createGain();volume.gain.value=0;volume.connect(context.destination);
 const buffer=context.createBuffer(2,context.sampleRate*9,context.sampleRate);
 for(let k=0;k<2;k++){const channel=buffer.getChannelData(k);for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1}
 for(let [hz,amount,rate] of [[270,.55,.12],[640,.28,.153],[1450,.115,.19],[3500,.032,.31]]){
  const src=context.createBufferSource(),filter=context.createBiquadFilter(),amp=context.createGain();
  src.buffer=buffer;src.loop=true;filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.66;
  src.connect(filter).connect(amp).connect(volume);amp.gain.value=amount;
  for(let freq of [rate,rate*.41]){
   let lfo=context.createOscillator(),g=context.createGain();lfo.frequency.value=freq;
   g.gain.value=amount*.44;lfo.connect(g).connect(amp.gain);lfo.start();
  }
  src.start(0,Math.random()*8);
 }
}
const sound=$('#sound');
sound.onclick=async()=>{
 try{
  if(!context)waveSound();await context.resume();audible=!audible;
  volume.gain.setTargetAtTime(audible?.56:0,context.currentTime,.22);
  sound.setAttribute('aria-pressed',audible);sound.title=audible?'Dalga sesini kapat':'Dalga sesini aç';sound.setAttribute('aria-label',sound.title);
 }catch{notice('Ses bu tarayıcıda kullanılamıyor')}
};
