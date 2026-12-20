const {large,fine}=(()=>{
// Directional ocean spectrum. Each band propagates at its own dispersion speed.
const N=128, count=N*N, tau=Math.PI*2, buf=n=>new Float32Array(n);
let seed=21351;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296}
const rev=new Uint16Array(N),co=buf(N),si=buf(N);
for(let i=0;i<N;i++){
 let j=i;for(let b=1;b<N;b*=2){rev[i]=rev[i]*2+(j&1);j>>=1}
 co[i]=Math.cos(tau*i/N);si[i]=Math.sin(tau*i/N);
}
function fft(r,i,step){
 for(let a=0;a<N;a++){
  let start=step===1?a*N:a;
  for(let k=0;k<N;k++){
   let j=rev[k];if(j<=k)continue;
   let x=start+k*step,y=start+j*step,t=r[x];r[x]=r[y];r[y]=t;t=i[x];i[x]=i[y];i[y]=t;
  }
  for(let k=1;k<N;k*=2){
   const h=k*step,da=N/(2*k);
   for(let p=start;p<start+N*step;p+=2*h){
    for(let x=p,q=0;x<p+h;x+=step,q+=da){
     let y=x+h,xr=r[y]*co[q]-i[y]*si[q],xi=r[y]*si[q]+i[y]*co[q];
     r[y]=r[x]-xr;i[y]=i[x]-xi;r[x]+=xr;i[x]+=xi;
    }
   }
  }
 }
}
function spectrum(size,cutoff,steep,wind){
 const re=buf(count),im=buf(count),freq=buf(count),phase=buf(count),amp=buf(count),norm=buf(count*2);
 let total=0;
 for(let k=1;k<count;k++){
  let x=(k+64&127)-64,z=((k>>7)+64&127)-64;
  let q=Math.sqrt(x*x+z*z),w=q*tau/size;
  let align=(x*Math.sin(wind)-z*Math.cos(wind))/q;
  let spread=.13+.87*align*align;
  let p=spread*Math.exp(-((cutoff/w)**2)-(q/39)**2)*-Math.log(random())/(w*w*w*w);
  total+=p*w*w*.5;
  amp[k]=Math.sqrt(p);
  freq[k]=Math.sqrt(9.81*w)*(align<0?1:-1);
  phase[k]=tau*random();
 }
 const factor=steep/Math.sqrt(total);
 for(let j=0;j<count;j++)amp[j]*=factor;
 return {re,norm,scale:N/size,update(t){
  for(let j=0;j<count;j++){
   let a=phase[j]+freq[j]*t;
   re[j]=amp[j]*Math.cos(a);im[j]=amp[j]*Math.sin(a);
  }
  fft(re,im,1);fft(re,im,N);
  for(let k=0;k<count;k++){
   const row=k&~127,g=.5*N/size*(1+Math.min(.75,Math.max(-.45,1.5*re[k])));
   norm[k*2]=g*(re[row+(k-1&127)]-re[row+(k+1&127)]);
   norm[k*2+1]=g*(re[k-N&16383]-re[k+N&16383]);
  }
 }};
}
const large=spectrum(37,.49,.108,.43),fine=spectrum(5.03,4.4,.056,-.38);
return {large,fine};
})();
