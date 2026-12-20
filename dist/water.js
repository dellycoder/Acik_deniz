importScripts('spectrum.js');
const buf=n=>new Float32Array(n);
function height(map,x,y){
 const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
 const a=(j&127)<<7,b=(j+1&127)<<7,l=i&127,r=i+1&127;
 return (map[a+l]*(1-u)+map[a+r]*u)*(1-v)+(map[b+l]*(1-u)+map[b+r]*u)*v;
}
let gx=0,gz=0;
function slope(map,x,y,weight){
 const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
 const a=(j&127)<<8,b=(j+1&127)<<8,l=(i&127)<<1,r=(i+1&127)<<1;
 let l1=(1-u)*(1-v)*weight,r1=u*(1-v)*weight,l2=(1-u)*v*weight,r2=u*v*weight;
 gx+=l1*map[a+l]+l2*map[b+l]+r1*map[a+r]+r2*map[b+r];
 gz+=l1*map[a+l+1]+l2*map[b+l+1]+r1*map[a+r+1]+r2*map[b+r+1];
}
function az(x,y){
 let a=Math.abs(x),b=Math.abs(y),t=Math.min(a,b)/(Math.max(a,b)+1e-8);
 let r=t*(.785398+(1-t)*(.2447+.0663*t));
 if(a>b)r=1.570796-r;if(y<0)r=3.141593-r;return x<0?-r:r;
}
const maps=[],pals=[
 [ .299, 3,59,81, 10,54,52, 255,255,248, 1, 1],
 [ .100, 4,25,45,  6,31,37, 255,165,72, .93,1],
 [ .184, 1,6,15, 3,9,16, 139,192,255,.78,.53]
];
let env=new Uint32Array(1024*256),pal=pals[1],last='';
function lighting(a,b,m){
 const key=a+'-'+b+'-'+m;
 if(last===key)return;
 last=key;
 let A=maps[a],B=maps[b];
 for(let i=0;i<env.length;i++){
  let x=A[i],y=B[i];env[i]=((x&255)*(1-m)+(y&255)*m)|0|(((x>>8&255)*(1-m)+(y>>8&255)*m)<<8)|(((x>>16&255)*(1-m)+(y>>16&255)*m)<<16);
 }
 pal=pals[a].map((n,j)=>n+(pals[b][j]-n)*m);
}
function render({width:w,height:h,offset,span,angle,pitch,f,time:t,from,to,blend,block,steady}){
 lighting(from,to,blend);
 
 const px=new Uint8ClampedArray(block||new ArrayBuffer(span*h*4));
 const sp=Math.sin(pitch),cp=Math.cos(pitch),sy=Math.sin(angle),cy=Math.cos(angle);
 const H=2.08;
 const horizon=h*.5-f*Math.tan(pitch);
 const [e,br,bg,bb,sr,sg,sb,lr,lg,lb,power,sunPower]=pal,ss=Math.sin(e),cs=Math.cos(e);
 if(horizon>=h){px.fill(0);return px.buffer}
 large.update(t);fine.update(t);
 const prev=buf(span),lastD=buf(span),lastH=buf(span),edge=new Int32Array(span);
 prev.fill(h+2);edge.fill(h);lastD.fill(H);
 // Traverse the water from foreground to horizon. Project displaced rows and
 // save the nearest visible sample in every column to resolve crest occlusion.
 const start=Math.ceil(h+Math.abs(cp-sp*h*.5/f)*f*.13);
 const stop=Math.max(-Math.ceil(f*.36),Math.floor(horizon));
 for(let row=start;row>=stop-1;row-=1){
  let dy=(row+.5-h*.5)/f,down=sp+cp*dy,z=cp-dy*sp;
  let D=H/Math.max(.0001,down);
  let amp=Math.min(1,39/D);
  for(let i=0;i<span;i++){
   let xx=(offset+i+.5-w*.5)/f;
   let dx=xx*cy+z*sy,dz=z*cy-xx*sy;
   let x=D*dx,y=D*dz;
   let hv=height(large.re,x*large.scale,y*large.scale)*amp;
   if(D<21)hv+=height(fine.re,x*fine.scale,y*fine.scale)*Math.min(1,(21-D)*.12);
   let pr=row-f*hv*z/(D-sp*hv);
   let top=Math.max(0,Math.round(horizon),Math.ceil(pr)),bottom=edge[i];
   if(top<bottom){
    let id=1/(prev[i]-pr);
    for(let j=top;j<bottom;j++){
     let k=(j-pr)*id;
     let depth=D+(lastD[i]-D)*k,hh=hv+(lastH[i]-hv)*k;
     let v=(j+.5-h*.5)/f,vd=sp+v*cp,vz=cp-v*sp;
     let vx=xx*cy+vz*sy,vy=vz*cy-xx*sy;
     let rlen=1/Math.sqrt(1+v*v+xx*xx);
     x=vx*(depth-sp*hh);y=vy*(depth-sp*hh);
     vx*=rlen;vy*=rlen;vd*=rlen;
     gx=0;gz=0;
     let far=Math.max(0,Math.min(1,(depth-9)/63));far*=far*(3-2*far);
     let coarse=1-.65*far;
     slope(large.norm,x*large.scale,y*large.scale,coarse);
     let ripple=Math.min(1,10/depth)*(1-far);
     slope(fine.norm,x*fine.scale,y*fine.scale,ripple);
     if(depth<14)slope(fine.norm,x*142.7+31,y*142.7+t*3.4,.31*(1-depth/14));
     let nl=1/Math.sqrt(1+gx*gx+gz*gz);
     let incidence=Math.max(.002,(vd-vx*gx-vy*gz)*nl);
     let tw=2*incidence*nl,rx=vx+tw*gx,rz=vy+tw*gz,ry=tw-vd;
     let ang=az(rx,rz),alt=Math.max(.012+.038*far,ry)+.025*far;
     let u=(512+ang*162.975)|0;
     let q=Math.min(255,(alt*(163+alt*alt*(17+alt*alt*48)))|0);
     let rgb=env[(q<<10)+(u&1023)];
     let a=1-incidence,fr=.024+.976*a*a*a*a*a;
     let refl=Math.sqrt(fr)*power;
     if(ry<.035)refl*=1-(1-far*.76)*.65*Math.min(1,(.035-ry)*7.5);
     refl*=1-.14*far;
     let deep=(1-refl*.78),sss=Math.max(.03,.49+hh*1.9+gz*1.55);
     let r=(rgb&255)*refl+(br+sr*sss)*deep;
     let g=(rgb>>8&255)*refl+(bg+sg*sss)*deep;
     let b=(rgb>>16&255)*refl+(bb+sb*sss)*deep;
     // The sun's angular diameter and unresolved small waves broaden the specular lobe.
     let da=(ry-ss)*(ry-ss)+(rz-cs)*(rz-cs)+rx*rx;
     let width=.00132+Math.min(.018,depth*depth*.0000045);
     let spec=width/(width+da);
     let intensity=(spec*spec*spec*3.5+spec*.14)*(.25+refl)*sunPower*(1-far*.91);
     let haze=Math.min(.36,depth*.0017);
     let air=env[(u&1023)+2048];
     let ix=(j*span+i)*4;
     let retain=steady&&px[ix+3]?(.23+.43*Math.min(1,depth/32)):0;
     px[ix]=px[ix]*retain+(1-retain)*Math.min(255,r*(1-haze)+(air&255)*haze+lr*intensity);
     px[ix+1]=px[ix+1]*retain+(1-retain)*Math.min(255,g*(1-haze)+(air>>8&255)*haze+lg*intensity);
     px[ix+2]=px[ix+2]*retain+(1-retain)*Math.min(255,b*(1-haze)+(air>>16&255)*haze+lb*intensity);
     px[ix+3]=255;
    }
    edge[i]=top;
   }
   prev[i]=pr;lastD[i]=D;lastH[i]=hv;
  }
 }
 for(let i=0;i<span;i++)for(let j=edge[i]-1;j>=0;j--)px[(j*span+i)*4+3]=0;
 return px.buffer;
}
onmessage=({data})=>{
 if(data.map){maps[data.id]=new Uint32Array(data.map);return}
 let block=render(data);
 postMessage({block},[block]);
}
