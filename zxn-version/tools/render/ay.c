/* three AYs from 50 Hz register frames -> 44.1 kHz stereo; argv: frames.bin nframes clockHz ymmask out.raw (48 bytes a frame) */
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
static const int YM[16]={0,2,3,4,7,10,14,19,27,37,53,71,102,136,192,255},AY[16]={0,3,4,6,10,15,21,34,40,65,91,114,144,181,215,255};
int main(int c,char**v){int n=atoi(v[2]);double clk=atof(v[3])/8;int ym=atoi(v[4]);FILE*f=fopen(v[1],"rb"),*o=fopen(v[5],"wb");
 unsigned char*r=malloc(n*48);fread(r,48,n,f);int cnt[9]={0},op[9]={0},nc[3]={0};unsigned lf[3]={1,1,1};
 double t=0,L=0,R=0,l1=0,l2=0,r1=0,r2=0,hl=0,hr=0,pl=0,pr=0;double fs=44100;long steps=(long)(n*0.019968*clk);double acc=0;double a=1-exp(-2*M_PI*15000/clk);
 for(long s=0;s<steps;s++){int fr=(int)(s/clk/0.019968);if(fr>=n)fr=n-1;unsigned char*q=r+fr*48;double x=0,y=0;
  for(int k=0;k<3;k++){unsigned char*g=q+k*16;int np=(g[6]&31);if(!np)np=1;if(++nc[k]>=np*2){nc[k]=0;lf[k]=(lf[k]>>1)^((lf[k]&1)?0x12000:0);}
   for(int h=0;h<3;h++){int i=k*3+h,p=g[h*2]|(g[h*2+1]&15)<<8;if(!p)p=1;if(++cnt[i]>=p){cnt[i]=0;op[i]^=1;}
    int on=(((g[7]>>h)&1)||op[i])&&(((g[7]>>(h+3))&1)||(lf[k]&1));double z=on?((ym>>k&1)?YM:AY)[g[8+h]&15]:0;
    if(h==0)x+=z;else if(h==2)y+=z;else{x+=z;y+=z;}}}
  l1+=a*(x-l1);l2+=a*(l1-l2);r1+=a*(y-r1);r2+=a*(r1-r2);acc+=fs/clk;
  if(acc>=1){acc-=1;hl=0.9995*(hl+l2-pl);pl=l2;hr=0.9995*(hr+r2-pr);pr=r2;float w[2]={hl*.8+hr*.2,hr*.8+hl*.2};fwrite(w,4,2,o);}}
 return 0;}
