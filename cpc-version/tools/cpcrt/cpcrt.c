// cpcrt.c - a CPC 6128 for timing: the Z80 (superzazu/z80), the real firmware ROM, 4 MHz with every instruction stretched to whole microseconds, the gate array's
// interrupt every 52 lines (held until taken, one that comes while another waits is LOST), PPI/AY keyboard, a PlayCity and a Speak&SID that answer.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "z80.h"
static uint8_t ram[65536], xr[65536]; static int cfg, noext; static uint8_t  os[16384], bas[16384]; static int lo=1, hi=1, romsel=0; static z80 c; static unsigned long T;
static uint8_t key[16], pa, pc_, ppi=0x92, ay[16]; static int aysel; static int ctc; static FILE*lg; static long nw;
static uint8_t rb(void*u,uint16_t a){ if(a<0x4000&&lo)return os[a]; if(a>=0xC000&&hi)return romsel==0?bas[a-0xC000]:(a==0xC000?0x80:0xFF); return (cfg&4)&&!noext&&(a>>14)==1?xr[(cfg&3)<<14|(a&0x3FFF)]:ram[a];}
static void wb(void*u,uint16_t a,uint8_t v){if((cfg&4)&&!noext&&(a>>14)==1)xr[(cfg&3)<<14|(a&0x3FFF)]=v; else ram[a]=v;}
static void psg(void){ int f=pc_>>6; if(f==3)aysel=pa&15; else if(f==2&&!(ppi&0x10)){ay[aysel]=pa; if(lg){fprintf(lg,"%.5f 0 %d %d\n",T/4e6,aysel,pa);} } }
static uint8_t in(z80*z,uint8_t l){ int p=(z->b<<8)|l; int h=z->b;
  if(!(h&8)&&(h&3)==0){ if((ppi&0x10)&&(pc_>>6)==1&&aysel==14) return key[pc_&15]; return 0xFF; }
  if(!(h&8)&&(h&3)==1){ int ln=(T/256)%312; return 0x5E|(ln<8?1:0); }
  if(p==0xFBDE)return 0; if(p==0xF882)return ctc++; return 0xFF; }
static void out(z80*z,uint8_t l,uint8_t v){ int h=z->b,p=(h<<8)|l;
  if((h&0xC0)==0x40){ if((v&0xC0)==0xC0)cfg=v&7; if((v&0xC0)==0x80){lo=!(v&4);hi=!(v&8);} return; }
  if(!(h&0x20)){ romsel=v; return; }
  if(!(h&8)&&h>=0xF0){ int q=h&3; if(q==0){pa=v;psg();} else if(q==2){pc_=v;psg();} else if(q==3){ if(v&0x80){ppi=v;pa=0;pc_=0;} else {int b=(v>>1)&7; if(v&1)pc_|=1<<b; else pc_&=~(1<<b); psg();} } return; }
  if(lg&&h==0xFA&&l>=0xC0)fprintf(lg,"%.5f 3 %d %d\n",T/4e6,l-0xC0,v);
  static int s1,s2; if(p==0xF984)s1=v; if(p==0xF988)s2=v; if(lg&&p==0xF884)fprintf(lg,"%.5f 1 %d %d\n",T/4e6,s1,v); if(lg&&p==0xF888)fprintf(lg,"%.5f 2 %d %d\n",T/4e6,s2,v); }
static int sy[65536]; static char*nm[8000]; static int na[8000],nn; static char file[256];
static int sym(const char*n){for(int i=0;i<nn;i++)if(!strcmp(nm[i],n))return na[i];return -1;}
static void rd(const char*f,void*b,int o,int n){FILE*x=fopen(f,"rb");if(!x){perror(f);exit(1);}fseek(x,o,0);if(fread(b,1,n,x)){}fclose(x);}
// the disc: DISC=<folder>: the firmware's CAS calls answered from it (as AMSDOS does for files with no header)
static FILE*di,*dO; static char*disc; static long nopen;
static void dname(char*o){ int n=c.b,a=c.h<<8|c.l; char t[20]; int k=0; for(int i=0;i<n&&k<16;i++){char x=rb(0,a+i)&127; t[k++]=x;} t[k]=0; char*q=strchr(t,':'); sprintf(o,"%s/%s",disc,q?q+1:t); }
static int trap(void){ int p=c.pc,cy=1; char fn[300]; if(p<0xBC77||p>0xBCD4)return 0; 
  if(p==0xBC77){dname(fn); di=fopen(fn,"rb"); nopen++; cy=di!=0; c.a=cy?0x16:0x92; printf("--- open %s: %s\n",fn,cy?"ok":"not there");}
  else if(p==0xBC7A){if(di)fclose(di); di=0;}
  else if(p==0xBC80){int x=di?fgetc(di):-1; if(x<0){cy=0;c.a=0x0F;} else {c.a=x; cy=x!=0x1A;} }
  else if(p==0xBC8C){dname(fn); dO=fopen(fn,"wb"); cy=dO!=0; printf("--- write %s\n",fn);}
  else if(p==0xBC95){fputc(c.a,dO);}
  else if(p==0xBC8F){fclose(dO);dO=0;}
  else if(p==0xBCD4){c.h=0xC0;c.l=0x00;c.c=7;}
  else return 0;
  c.cf=cy; c.zf=0; c.pc=ram[c.sp]|ram[(uint16_t)(c.sp+1)]<<8; c.sp+=2; T+=200; return 1; }
// cpcrt rom dir song|- secs keys(T:+n,T:-n;..) [log] [scr]
static long fln,flbad;static unsigned long flsum,flmx;static int TR2; static int inint,inev,esp,ipc,isp; static unsigned long CE,CI,CU;
int main(int ac,char**av){ rd(av[1],os,0,16384);rd(av[1],bas,16384,16384); char p[512],l[512]; memset(key,255,16);
  sprintf(p,"%s/build/CYBSYNTH.sym",av[2]); FILE*f=fopen(p,"r"); while(fgets(l,512,f)){char a[400];unsigned v; if(sscanf(l,"%399[^:]: EQU 0x%x",a,&v)==2&&nn<8000){nm[nn]=strdup(a);na[nn++]=v;}} fclose(f);
  TR2=!!getenv("TR2"); double secs=atof(av[4]); if(ac>6&&strcmp(av[6],"-"))lg=fopen(av[6],"w");
  disc=getenv("DISC"); noext=!!getenv("NOEXT"); z80_init(&c); c.read_byte=rb;c.write_byte=wb;c.port_in=in;c.port_out=out;
  unsigned long nxt=13312,end=1e18; int pend=0; long lost=0,took=0; int started=0; int row=sym("pl_row"),ev=sym("pl_event"),fl=sym("ch_flush"),scan=sym("fn_kbd_scan"); if(scan<0)scan=sym("kb_rd");
  long rows=0,evs=0; unsigned long lastrow=0; double w0=0; long wr=0,we=0,ws=0,wl=0,scans=0; unsigned long mxoff=0,offs=0; unsigned long lastscan=0,mxscan=0; static unsigned long prof[65536]; int vcr=sym("var_ui_currow"),vpr=sym("var_player_row");unsigned long lagT=0,lagmx=0,lagsum=0;long lagn=0;int lagon=0;
  char*k=strdup(av[5]); struct{double t;int n;int d;}ks[400];int nk=0,ik=0; for(char*t=strtok(k,";");t;t=strtok(0,";")){double x;char s;int n;if(sscanf(t,"%lf:%c%d",&x,&s,&n)==3){ks[nk].t=x;ks[nk].n=n;ks[nk++].d=s=='+';}}
  int prok=-1; for(int i=0;i<nn;i++)if(strlen(nm[i])>6&&!strcmp(nm[i]+strlen(nm[i])-6,"_pr_ok"))prok=na[i];
  static uint8_t sbuf[70000]; uint8_t*sb=0; if(getenv("SONGCHK")){FILE*x=fopen(getenv("SONGCHK"),"rb"); if(fread(sbuf,1,70000,x)){} fclose(x); sb=sbuf;}
  int vpo=sym("var_player_pos"),sor=sym("arr_song_ord"),slo=sym("arr_song_slo"),scn=sym("arr_song_cn"),scx=sym("arr_song_cx"); long chk=0,miss=0,wrongc=0,jump=0; int chkp=-1,chkr=0; static char seen[64];
  unsigned long T0=0; double ps=getenv("PROF")?atof(getenv("PROF")):-1;
  while(1){ if(!started&&T>8000000){ started=1; int len; uint8_t hd[128]; sprintf(p,"%s/build/CYBSYNTH.BIN",av[2]); rd(p,hd,0,128); len=hd[24]|hd[25]<<8; int la=hd[21]|hd[22]<<8; rd(p,ram+la,128,len); if(len+la>0x9ff0)fprintf(stderr,"big\n"); lo=hi=0; c.pc=hd[26]|hd[27]<<8; c.sp=0xBFF8; c.iff1=c.iff2=1; c.c_|=0x0C; T0=T; if(disc)ram[0xBC77]=0xDF; end=T+secs*4e6; w0=0; lost=took=0;}
    double t=started?(T-T0)/4e6:-1;
    if(started){ while(ik<nk&&ks[ik].t<=t){int n=ks[ik].n; if(n==999){ uint8_t b[12640]; rd(av[3],b,0,12640); memcpy(ram+sym("arr_song_ord"),b+32,64);memcpy(ram+sym("arr_song_ins"),b+96,256);memcpy(ram+sym("arr_song_cn"),b+352,6144);memcpy(ram+sym("arr_song_cx"),b+6496,6144); ram[sym("var_song_ordlen")]=b[5];ram[sym("var_song_speed")]=b[6]; } else if(ks[ik].d)key[n>>3]&=~(1<<(n&7)); else key[n>>3]|=1<<(n&7); ik++;}
      {static int fa=-2;static unsigned long f0;if(fa==-2)fa=sym("var_ui_filln"); int fn=ram[fa]; static int pf; if(fn!=pf){ if(fn==16)f0=T; if(fn==0&&f0){fln++;flsum+=T-f0;if(T-f0>flmx)flmx=T-f0;f0=0;} if(fn==16&&pf>0&&t>7)flbad++; pf=fn;}}
 if(c.pc==prok&&sb){ int pos=ram[vpo],r=ram[vpr],pt=ram[sor+pos],sl=ram[slo+pt]; chk++; seen[pos]=1; if(sl>=16)miss++; else { uint8_t*cn=sb[4]==1?sb+352+pt*384+r*12:sb+368+pt*768+r*12,*cx=sb[4]==1?cn+6144:cn+384; if(memcmp(ram+scn+sl*384+r*12,cn,12)||memcmp(ram+scx+sl*384+r*12,cx,12)){ if(!wrongc++)printf("--- wrong cells: position %d pattern %d row %d slot %d\n",pos,pt,r,sl);} } if(chkp>=0&&!(pos==chkp&&r==chkr+1)&&!(chkr==31&&r==0&&pos==(chkp+1)%sb[5]))jump++; chkp=pos;chkr=r; }
      if(c.pc==row){rows++;wr++; lagT=T;lagon=1;} else if(c.pc==ev){evs++;we++;} else if(c.pc==scan){ws++; if(lastscan&&T-lastscan>mxscan)mxscan=T-lastscan; lastscan=T;}
      if(lagon&&ram[vcr]==ram[vpr]&&c.pc==scan){lagon=0;lagn++;lagsum+=T-lagT;if(T-lagT>lagmx)lagmx=T-lagT;}
      if(t-w0>=2){printf("%5.1f-%5.1f s: %6.2f rows/s  events %5.1f/s  lost ints %3ld  UI loops %5.1f/s (longest %4.0f ms)  cursor lag avg %3.0f max %3.0f ms\n",w0,t,wr/(t-w0),we/(t-w0),lost-wl,ws/(t-w0),mxscan/4e3,lagn?lagsum/4e3/lagn:0,lagmx/4e3);w0=t;wr=we=ws=0;wl=lost;mxscan=0;lagsum=lagmx=0;lagn=0;}
      if(T>=end)break; }
    if(started&&getenv("TR")){static int ol; if(!(lo&&c.pc<0x4000)&&c.pc<0x9ff0){ if(ol==2)fprintf(stderr,"ret %04x t%.4f\n",c.pc,t); ol=1;} else { if(ol==1)fprintf(stderr,"fw %04x lo%d hi%d iff%d ",c.pc,lo,hi,c.iff1); ol=2;}}
    if(TR2&&started&&t>10&&t<11&&!inint){ static unsigned long lT,lC; for(int i=0;i<nn;i++)if(na[i]==c.pc&&(!strncmp(nm[i],"p_",2)||!strncmp(nm[i],"fn_",3)||!strncmp(nm[i],"asm_",4))&&(!strstr(nm[i],"sf_")&&!strstr(nm[i],"_mt")&&!strstr(nm[i],"_sc_")&&!strstr(nm[i],"gr_")&&!strstr(nm[i],"bl_")&&!strstr(nm[i],"ce_")&&!strstr(nm[i],"id_"))){fprintf(stderr,"+%5.2fms(ui %5.2f) %s\n",(T-lT)/4e3,(CU-lC)/4e3,nm[i]);lT=T;lC=CU;break;} }
    if(disc&&started&&trap())continue;
    int ip0=c.int_pending; unsigned long b=c.cyc; int pc0=c.pc; int was=c.iff1; z80_step(&c); unsigned long d=((c.cyc-b)+3)&~3UL; if(!d)d=4; T+=d; if(ip0&&!c.int_pending&&!inint){inint=1;isp=c.sp+2;ipc=ram[c.sp]|ram[c.sp+1]<<8;} if(started&&t>=ps&&ps>=0){ static unsigned long ce,ci,cu; if(inint){ if(inev)ce+=d; else ci+=d; } else {cu+=d; prof[lo&&pc0<0x4000?0xFFFF:pc0]+=d;} CE=ce;CI=ci;CU=cu; }
    if(inint&&c.pc==ipc&&c.sp==isp)inint=0; if(inint&&pc0==ev&&!inev){inev=1;esp=c.sp+2;} if(inev&&c.sp>=esp)inev=0;
    if(started){ if(!c.iff1)offs+=d; else {if(offs>mxoff)mxoff=offs; offs=0;} }
    if(T>=nxt){nxt+=13312; if(pend)lost++; pend=1; }
    if(pend&&c.iff1&&!c.iff_delay){ z80_gen_int(&c,0xFF); pend=0;   took++; unsigned long b2=c.cyc; (void)b2; }
  }
  if(getenv("DBG")){ printf("pc %04x sp %04x lo%d hi%d im%d iff%d halted%d pend%d\n",c.pc,c.sp,lo,hi,c.interrupt_mode,c.iff1,c.halted,pend); for(int i=0;i<24;i+=2)printf("%04x ",ram[(c.sp+i)&65535]|ram[(c.sp+i+1)&65535]<<8); puts("");}
  printf("%s: rows %ld events %ld lost %ld, longest interrupts-off %.2f ms\n",av[3],rows,evs,lost,mxoff/4e3);
  printf("page redraws finished %ld, never finished %ld, avg %.0f ms, longest %.0f ms\n",fln,flbad,fln?flsum/4e3/fln:0,flmx/4e3);
  if(ps>=0)printf("time: event %.0f%%  other interrupt %.0f%%  UI %.0f%%\n",100.0*CE/(CE+CI+CU),100.0*CI/(CE+CI+CU),100.0*CU/(CE+CI+CU));
  if(ps>=0){ // profile by the symbol before
    static unsigned long sp[8000]; unsigned long tot=0; for(int a=0;a<65536;a++)if(prof[a]){int bi=-1;for(int i=0;i<nn;i++)if(na[i]<=a&&(bi<0||na[i]>na[bi])&&(!strncmp(nm[i],"asm_",4)||!strncmp(nm[i],"fn_",3)||!strncmp(nm[i],"ntc_",4)||!strncmp(nm[i],"kw_",3)||!strncmp(nm[i],"pl_",3)||!strncmp(nm[i],"scr_",4)||!strncmp(nm[i],"ch_",3)))bi=i; tot+=prof[a]; if(a>=0x9ff0)sp[7999]+=prof[a]; else if(bi>=0)sp[bi]+=prof[a];}
    nm[7999]="(firmware)"; for(int j=0;j<28;j++){int m=0;for(int i=0;i<8000;i++)if(sp[i]>sp[m])m=i; if(!sp[m])break; printf("%6.2f%% %s\n",100.0*sp[m]/tot,nm[m]); sp[m]=0;} }
  if(sb){int q=0;for(int i=0;i<64;i++)q+=seen[i]; printf("song check: %ld rows, %d positions, %ld not in memory, %ld wrong, %ld jumps\n",chk,q,miss,wrongc,jump);}
  if(getenv("RAMOUT")){f=fopen(getenv("RAMOUT"),"wb");fwrite(ram,1,65536,f);fclose(f);}
  if(ac>7){f=fopen(av[7],"wb");fwrite(ram+0xC000,1,16384,f);fclose(f);} return 0; }
