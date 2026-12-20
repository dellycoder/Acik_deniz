// The grid is projected from the eye to the water plane, then displaced by
// two wave bands. Both passes use the same orientation and light transition.
const skyVertex=`#version 300 es
out vec2 ndc;
void main(){
 ndc=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 gl_Position=vec4(ndc,0,1);
}`;
const common=`
precision highp float;
precision highp sampler2D;
uniform vec4 camera; // sin and cos of yaw, sin and cos of pitch
uniform vec4 lens;   // aspect, vertical focal length, blend, simulation time
uniform sampler2D skyA,skyB,swells,ripples;
uniform vec3 weights;
const float H=2.08;
vec2 rotateView(vec2 p){
 return vec2(p.x*camera.y+p.y*camera.x,p.y*camera.y-p.x*camera.x);
}
vec3 skyLight(vec3 d,float lod){
 vec2 uv=vec2(atan(d.x,d.z)*.15915494309+.5,asin(clamp(d.y,0.,1.))*.63661977236);
 vec3 a=textureLod(skyA,uv,lod).rgb;
 if(lens.z>0.)a=mix(a,textureLod(skyB,uv,lod).rgb,lens.z);
 return a;
}
`;
const skyFragment=`#version 300 es
`+common+`
uniform float screenHeight;
in vec2 ndc;
out vec4 color;
void main(){
 vec2 v=ndc*vec2(lens.x,1.)/(2.*lens.y);
 vec2 flatDir=rotateView(vec2(v.x,camera.w+v.y*camera.z));
 vec3 dir=normalize(vec3(flatDir.x,v.y*camera.w-camera.z,flatDir.y));
 float lod=log2(float(textureSize(skyA,0).x)*.159155/(lens.y*float(screenHeight)));
 color=vec4(skyLight(dir,max(lod,0.)),1.);
}`;
const waterVertex=`#version 300 es
`+common+`
layout(location=0) in vec2 grid;
out vec3 position;
float elevation(sampler2D tex,vec2 uv){
 vec2 code=textureLod(tex,uv+vec2(.5/128.),0.).ba;
 return dot(code,vec2(255./256.,255./65536.))-.5;
}
void main(){
 float low=max(-1.6,-camera.z/max(.01,camera.w)-.00001);
 float y=mix(low,.5/lens.y+.24,grid.y);
 float z=camera.w-y*camera.z;
 float d=H/max(.0004,camera.z+y*camera.w);
 float x=grid.x*lens.x*.61/lens.y;
 vec2 p=rotateView(vec2(x,z))*d;
 float h=elevation(swells,p/37.)*1.6*(1.-smoothstep(36.,160.,d));
 h+=elevation(ripples,p/5.03)*.24*(1.-smoothstep(6.,20.,d));
 position=vec3(p.x,h-H,p.y);
 float depth=d-camera.z*h;
 gl_Position=vec4(2.*lens.y*vec2(x*d/lens.x,-y*d+camera.w*h),depth-.4,depth);
}`;
const waterFragment=`#version 300 es
`+common+`
in vec3 position;
out vec4 color;
vec2 gradientAt(sampler2D tex,vec2 uv,float lod){
 return (textureLod(tex,uv+vec2(.5/128.),lod).rg*255.-128.)/210.;
}
void main(){
 vec3 V=normalize(position);
 vec2 p=position.xz;
 float d=length(position);
 float texel=max(length(dFdx(p)),length(dFdy(p)));
 float m=log2(max(.001,texel*128.));
 float farField=smoothstep(10.,80.,d);
 vec2 slope=gradientAt(swells,p/37.,clamp(m-5.4,0.,4.5));
 slope+=gradientAt(ripples,p/5.03,clamp(m-2.6,0.,6.))*(1.-smoothstep(12.,65.,d));
 slope+=gradientAt(ripples,p/.897+vec2(.28,lens.w*.024),clamp(m+.3,0.,6.))*.32*(1.-smoothstep(3.,13.,d));
 slope*=1.-.49*farField;
 vec3 N=normalize(vec3(slope.x,1.,slope.y));
 float cosI=clamp(-dot(V,N),0.,1.);
 vec3 R=reflect(V,N);
 float f=1.-cosI;
 float fresnel=sqrt(.024+.976*f*f*f*f*f);
 fresnel*=dot(weights,vec3(1.,.93,.78))*(1.-.13*farField);
 fresnel*=mix(.48,1.,smoothstep(-.12,.045,R.y)+farField*(1.-smoothstep(-.12,.045,R.y)));
 vec3 E=R; E.y=max(.014+.038*farField,R.y)+farField*.024;
 vec3 sky=skyLight(normalize(E),3.8+farField*1.8);
 vec3 base=mat3(vec3(3,54,77),vec3(4,24,43),vec3(1,6,15))*weights;
 vec3 scatter=mat3(vec3(10,52,54),vec3(6,31,37),vec3(3,9,16))*weights;
 float light=max(.04,.49+(H+position.y)*1.9+slope.y*1.55);
 vec3 rgb=sky*fresnel+(base+scatter*light)*(1.-fresnel*.78)/255.;
 vec3 source=mat3(vec3(1.,1.,.97),vec3(1.,.64,.28),vec3(.34,.48,.65))*weights;
 float sunAngle=dot(weights,vec3(.299,.1,.184));
 vec3 diff=R-vec3(0,sin(sunAngle),cos(sunAngle));
 float width=.00135+min(.018,d*d*.0000045);
 float glint=width/(width+dot(diff,diff));
 float spec=(glint*glint*glint*3.7+glint*.17)*(.29+fresnel)*(1.-.91*farField);
 vec3 haze=skyLight(normalize(vec3(V.x,.035,V.z)),5.);
 rgb=mix(rgb,haze,min(.47,d*.003));
 color=vec4(rgb+source*spec,1.);
}`;
function gpuRenderer(){
 const surface=document.createElement('canvas');
 const gl=surface.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
 if(!gl||gl.getParameter(gl.MAX_TEXTURE_SIZE)<4096)return null;
 function shader(type,source){
  let sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
  return sh;
 }
 function program(vs,fs){
  const p=gl.createProgram();
  gl.attachShader(p,shader(gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const ids={};
  gl.useProgram(p);
  for(const name of ['camera','lens','weights','screenHeight'])ids[name]=gl.getUniformLocation(p,name);
  ['skyA','skyB','swells','ripples'].forEach((name,i)=>gl.uniform1i(gl.getUniformLocation(p,name),i));
  return {p,...ids}
 }
 const upper=program(skyVertex,skyFragment),lower=program(waterVertex,waterFragment);
 const nx=384,ny=480,points=new Float32Array((nx+1)*(ny+1)*2),tri=new Uint32Array(nx*ny*6);
 for(let y=0,j=0,k=0;y<=ny;y++)for(let x=0;x<=nx;x++){
  points[j++]=2*x/nx-1;points[j++]=y/ny;
  if(y<ny&&x<nx){
   let a=y*(nx+1)+x,b=a+nx+1;
   tri[k++]=a;tri[k++]=a+1;tri[k++]=b;
   tri[k++]=b;tri[k++]=a+1;tri[k++]=b+1;
  }
 }
 for(const [target,array] of [[gl.ARRAY_BUFFER,points],[gl.ELEMENT_ARRAY_BUFFER,tri]]){
  gl.bindBuffer(target,gl.createBuffer());gl.bufferData(target,array,gl.STATIC_DRAW)
 }
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 const target=gl.TEXTURE_2D;
 function bind(tex,i){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(target,tex)}
 function texture(sky){
  const tex=gl.createTexture();bind(tex,0);
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,sky?gl.CLAMP_TO_EDGE:gl.REPEAT);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  return tex;
 }
 const ocean=[texture(false),texture(false)],maps=[],bytes=new Uint8ClampedArray(128*128*4);
 ocean.forEach((tex,i)=>{
  bind(tex,2+i);gl.texStorage2D(target,8,gl.RGBA8,128,128);
 });
 function upload(band,id,range,t){
  band.update(t);
  for(let i=0,k=0;i<16384;i++){
   bytes[k++]=128+210*band.norm[i*2];bytes[k++]=128+210*band.norm[i*2+1];
   let h=Math.max(0,Math.min(65535,32768+band.re[i]*65536/range))|0;
   bytes[k++]=h>>8;bytes[k++]=h&255;
  }
  bind(ocean[id],2+id);
  gl.texSubImage2D(target,0,0,0,128,128,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(bytes.buffer));
  gl.generateMipmap(target);
 }
 const maxSide=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),innerWidth<760?4096:8192);
 function add(id,img){
  let src=img;
  if(src.width>maxSide){
   src=document.createElement('canvas');src.width=maxSide;src.height=maxSide/4;
   src.getContext('2d').drawImage(img,0,0,maxSide,maxSide/4);
  }
  maps[id]=texture(true);
  gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.generateMipmap(target);
  if(gl.getError()!==gl.NO_ERROR)throw Error('Sky texture');
 }
 function draw({width:w,height:h,f,time,angle,pitch,from,to,blend}){
  if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;gl.viewport(0,0,w,h)}
  const camera=[Math.sin(angle),Math.cos(angle),Math.sin(pitch),Math.cos(pitch)];
  const weights=[0,0,0];weights[from]=1-blend;weights[to]+=blend;
  const seaVisible=Math.tan(pitch)>-.5*h/f;
  if(seaVisible){upload(large,0,1.6,time);upload(fine,1,.24,time)}
  bind(maps[from],0);bind(maps[to],1);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  for(const prog of [upper,lower]){
   gl.useProgram(prog.p);
   gl.uniform4fv(prog.camera,camera);gl.uniform3fv(prog.weights,weights);
   gl.uniform4f(prog.lens,w/h,f/h,blend,time);
   if(prog===upper){
    gl.disable(gl.DEPTH_TEST);gl.uniform1f(prog.screenHeight,h);gl.drawArrays(gl.TRIANGLES,0,3);
   }else if(seaVisible){
    gl.enable(gl.DEPTH_TEST);gl.drawElements(gl.TRIANGLES,tri.length,gl.UNSIGNED_INT,0);
   }
  }
 }
 return {surface,draw,add};
}
