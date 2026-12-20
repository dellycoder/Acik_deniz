// Offline hemisphere light cache. x is azimuth, y is elevation.
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <algorithm>
using namespace std;
struct C {
 float r,g,b;
 C operator+(C a)const{return {r+a.r,g+a.g,b+a.b};}
 C operator*(float x)const{return {r*x,g*x,b*x};}
};
template<class T>T mix(T a,T b,float t){return a*(1-t)+b*t;}
float sat(float x){return max(0.f,min(x,1.f));}
float sq(float x){return x*x;}
float s(float a,float b,float x){float t=sat((x-a)/(b-a));return t*t*(3-2*t);}
float table[65536];
float n(float x,float y,float z=0){
 int i=floorf(x),j=floorf(y),k=floorf(z);
 int l=i+313*j+15731*k;
 x=s(0,1,x-i);y=s(0,1,y-j);z=s(0,1,z-k);
 auto a=[&](int h){
 return mix(mix(table[h&65535],table[(h+1)&65535],x),mix(table[(h+313)&65535],table[(h+314)&65535],x),y);};
 return mix(a(l),a(l+15731),z);
}
float fb(float x,float y,float z,int cnt,float gain=.52){
 float a=.54f,v=0;
 for(int i=0;i<cnt;++i){v+=a*(n(x,y,z)-.5f);a*=gain;
 float h=1.68*x+1.16*y;y=1.68*y-1.16*x;x=h;z=z*2.03f+67.2f;}
 return v;
}
float density(float x,float y,float z,int count){
 float h=(z-1.25f)*3.6f;
 float base=.55f*(n(x*.73f+83.1f,y*.83f+46.8f)-.5f)-.158f-.19f*h*h;
 if(base<-.37f)return 0;
 return sat(6*(base+fb(x*3.4f,y*4.1f,z*4.8f,count,.55f)));
}
float land(float t,int j){
 float x=sin(t),y=cos(t),m=0;
 auto peak=[&](float dir,float w,float h){m+=h*exp(-2*(1-cos(t-dir))/(w*w));};
 if(j==0){peak(-.74,.26,.064);peak(.79,.21,.051);peak(1.87,.5,.12);peak(-2.7,.64,.065);}
 if(j==1){peak(-.9,.31,.086);peak(.93,.18,.041);peak(1.7,.34,.066);peak(-2.42,.27,.037);}
 if(j==2){peak(-.85,.18,.046);peak(1.04,.21,.025);peak(2.1,.21,.052);peak(-1.46,.1,.039);}
 float f=fb(16*x+30*j,16*y,5*j,9,.59);
 return m*(1+f*1.21f)-.006f+f*.009f;
}
C shade(float A,float e,int mode,float trans,float il,float hi,float dist,float terrain[],float star){
 bool day=mode==0,night=mode==2;
 float elev=day?.299f:night?.184f:.100f;
 float d=sqrtf(max(0.f,2*(1-cos(e-elev)+cos(e)*cos(elev)*(1-cos(A)))));
 float sun=exp(-d*2.6f),h=sin(e);
 C sky,top,rim,shadow;
 if(day){
 sky=mix(C{221,238,244},C{27,117,183},1-exp(-h*4.3f));
 sky=mix(sky,C{6,59,123},s(.21f,1.f,h));
 sky=sky+C{41,34,25}*exp(-d*d*3);
 top={255,255,255};rim={255,255,255};shadow={114,149,177};
 }else if(!night){
 sky=mix(C{255,161,105},C{255,167,132},s(0,.17,h));
 sky=mix(sky,C{79,128,172},1-exp(-sq(h*4.05f)));
 sky=mix(sky,C{24,61,111},s(.27,1,h));
 sky=mix(sky,mix(C{233,166,151},C{47,92,150},1-exp(-h*5)),s(.48,2.9,abs(A))*.84f);
 sky=sky+C{76,17,-37}*sun+C{45,42,18}*exp(-d*8);
 top=mix(C{255,166,119},C{255,219,143},sun);
 rim={255,227,163};shadow=mix(C{80,81,116},C{229,122,76},sun);
 }else{
 sky=mix(C{60,94,132},C{10,25,55},1-exp(-h*6.8f));
 sky=mix(sky,C{3,7,23},s(.25,.95,h));
 sky=sky+C{27,50,77}*exp(-d*6)+C{189,209,232}*star;
 shadow={12,22,41};top={49,71,105};rim={88,120,152};
 }
 sky=mix(sky,mix(top,rim,sun),hi*(night?.26f:.51f));
 float glow=powf(il,.62f);
 C cloud=mix(shadow,top,glow);
 cloud=mix(cloud,rim,sun*.83f*sqrtf(il));
 cloud=cloud+(day?C{25,26,29}:night?C{39,53,64}:C{90,71,34})*(il*sun);
 float fog=exp(-dist*(night?.042f:.069f));
 sky=mix(sky,cloud,(1-trans)*fog*s(.012,.06,h));
 if(night){
 sky=sky+C{50,66,98}*(.0011f/(.00085f+d*d));
 if(d<.016){
 float u=sin(A)*145,v=(e-elev)*145;
 float a=sat(.89+fb(u,v,1,6)*.75f-.23f*sq(d/.016f));
 sky=mix(sky,C{258,268,273}*a,s(.016,.015,d));
 }
 }else{
 float r=day?.017f:.0235f;
 sky=sky+(day?C{90,99,110}:C{129,88,40})*(.0032f/(d*d+.00165f));
 sky=mix(sky,C{255,255,253},s(r+.001,r-.001,d));
 }
 for(int i=0;i<3;i++)if(terrain[i]>e){
 C hill=day?C{25,71,99}:night?C{5,12,25}:C{37,45,68};
 float depth=(day?.41f:.44f)+.175f*i-.13f*exp(-e*100);
 sky=mix(sky,hill,depth);
 }
 return sky;
}
int main(int argc,char**argv){
 int W=atoi(argv[1]),H=W/4;
 srand(3601);for(auto &x:table)x=rand()/(float)RAND_MAX;
 unsigned char *buf=new unsigned char[W*H*9];
 #pragma omp parallel for schedule(dynamic,8)
 for(int j=0;j<H;j++){
 float e=(j+.5f)*M_PI*.5/H,h=sin(e);
 for(int i=0;i<W;i++){
 float A=((i+.5f)/W-.5f)*M_PI*2,x=sin(A)*cos(e),y=cos(A)*cos(e);
 float heights[]={-1,-1,-1};
 if(e<.24)for(int k=0;k<3;k++)heights[k]=land(A,k);
 float v=1/(h+.036),cx=x*v,cy=y*v;
 float curl=fb(cx*.75,cy*1.6,44,5);
 float hi=sat((fb(cx*1.3+curl,cy*4.5+curl*2,31,8,.6)+.09f+curl)*1.65f)*s(0,.18,h);
 float T=1,L=0;
 float rh=sqrtf(h*h+.0012f);
 float step=1/(49*sqrtf(rh)),off=.33f+.34f*n(i*3.59,j*2.53);
 float mask=s(.054,.21,hypot(A,e-.1))*s(.042,.161,hypot(A,e-.299))*s(.035,.145,hypot(A,e-.184));
 for(float t=.88f/rh+off*step;t<1.66f/rh&&T>.006f&&h>.012f;t+=step){
 float X=x*t,Y=y*t,Z=rh*t;
 float den=density(X,Y,Z,7)*mask;
 if(den>.001f){
 float optical=0,ds=.028f;
 for(float f=.014;f<1.2;f+=ds){
 optical+=density(X,Y+f,Z+.33f*f,4)*ds;ds*=1.7f;
 }
 float tr=exp(-den*step*12);
 float light=.08f+.8f*exp(-optical*9)+.17f*(Z-1.2f);
 L+=T*(1-tr)*light;T*=tr;
 }
 }
 float il=sat(L/(1.0001f-T));
 float star=s(.9991,1,table[(i*69+j*4867)&65535])*s(.08,.32,h);
 if(n(i*2.41f,j*7.2f)<.6f)star=0;
 for(int k=0;k<3;k++){
 C color=shade(A,e,k,T,il,hi,v,heights,star);
 int ix=((k*H+j)*W+i)*3;
 float noise=(off-.5f)*1.6f;
 for(float val:{color.r,color.g,color.b})buf[ix++]=clamp(val+noise+.5f,0.f,255.f);
 }
 }
 }
 fwrite(buf,1,W*H*9,stdout);
}
