// 破關的金屏風：燭光下一座真的折起來的六曲屏風。金箔會隨燭火閃，倒影落在漆木地板上，大名坐在自己的天下前面
// 長度單位是公尺；x 往右、y 往上、z 朝觀眾。一塊自己的 WebGL2 畫布，離開畫面就整個還回去
window.makeByobu = (calm, clock = () => performance.now()) => {
  const W = .62, H = 1.66, FOLD = .36, N = 6, PHONE = !matchMedia('(pointer:fine)').matches;
  const HALF = N * W * Math.cos(FOLD) / 2, DEEP = W * Math.sin(FOLD), CAND = [[-HALF - .40, .78], [HALF + .27, .70]], FY = 1.005;
  // ---------- 4×4 矩陣（直行排列） ----------
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  const look = (e, t) => { const z = unit(sub(e, t)), x = unit(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); };
  const lens = (f, a, n = .05, r = 40) => { const k = 1 / Math.tan(f / 2); return new Float32Array([k / a, 0, 0, 0, 0, k, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); };

  const NOISE = `float h1(vec2 q){q=fract(q*vec2(.1031,.1137)+.17);q+=dot(q,q.yx+33.33);return fract((q.x+q.y)*q.x*7.31);}
float vn(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fb(vec2 q){return vn(q)*.5+vn(q*2.03+7.)*.25+vn(q*4.1+3.)*.125+vn(q*8.3+1.)*.0625;}`;
  const VS = `#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 u;uniform mat4 vp;uniform float flip;uniform vec4 move;out vec3 P,Nn,U;
void main(){P=p*vec3(move.w,move.w,move.w)+move.xyz;Nn=n;U=u;vec3 q=P;q.y*=flip;gl_Position=vp*vec4(q,1.);}`;
  const FS = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;in vec3 P,Nn,U;out vec4 o;
uniform int kind;uniform sampler2D art,man,mir;uniform vec3 eye,tint;uniform vec2 px,artPx;uniform float time,show,house,fl0,fl1,warm,sweep,flip,bodyK,seed,haze;uniform vec3 c0,c1;
${NOISE}
const vec3 FIRE=vec3(1.,.60,.27),GLOW=vec3(1.,.74,.47);
// 兩支燭火加上低低的環境光；回傳漫射，sp 收鏡面
vec3 lit(vec3 n,vec3 v,vec3 f0,float rough,out vec3 sp){vec3 d=vec3(0.);sp=vec3(0.);float a=rough*rough,a2=a*a,nv=max(dot(n,v),.02);
 for(int i=0;i<3;i++){vec3 L=(i==0?c0:i==1?c1:vec3(sweep,1.25,1.5))-P;float dd=dot(L,L);L=normalize(L);float nl=max(dot(n,L),0.);vec3 e=(i==0?fl0:i==1?fl1:warm)*(i==2?vec3(1.,.88,.72)*1.15:GLOW*1.5)/(.62+dd);
  vec3 h=normalize(L+v);float nh=max(dot(n,h),0.),q=nh*nh*(a2-1.)+1.,D=a2/(3.1416*q*q),k=a*.5,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);vec3 F=f0+(1.-f0)*pow(1.-max(dot(h,v),0.),5.);d+=e*nl;sp+=e*nl*min(D*G,4.2)*F;}
 return d;}
vec3 hsv(vec3 c){float M=max(c.r,max(c.g,c.b)),m=min(c.r,min(c.g,c.b)),d=M-m+1e-5;float h=M==c.r?(c.g-c.b)/d:M==c.g?2.+(c.b-c.r)/d:4.+(c.r-c.g)/d;return vec3(h*60.,d/(M+1e-5),M);}
void main(){vec3 n=normalize(Nn),v=normalize(eye-P),sp,c;float al=1.;
 if(kind==0){                                     // 屏風的一扇：U.xy 在整幅畫裡的位置，U.z 第幾扇
  vec2 m=vec2(U.x*${(N * W).toFixed(3)},U.y*${H.toFixed(3)});vec2 ed=min(m,vec2(${(N * W).toFixed(3)},${H.toFixed(3)})-m);float out_=min(ed.x,ed.y);
  vec2 a=(m-.052)/vec2(${(N * W - .104).toFixed(3)},${(H - .104).toFixed(3)});vec2 uv=vec2(a.x,1.-a.y);vec3 pic=texture(art,uv).rgb;pic=pow(pic,vec3(2.2));vec3 z=hsv(pow(pic,vec3(1./2.2)));
  // 金箔：一張一張約十一公分見方，張張反光不同，接縫疊出一道淺線
  vec2 g=m/.109+vec2(.3,.1),id=floor(g),f=fract(g);float r=h1(id+3.),r2=h1(id+91.);vec2 sl=min(f,1.-f);float seam=1.-smoothstep(0.,.05,min(sl.x,sl.y));
  float gold=smoothstep(22.,32.,z.x)*(1.-smoothstep(56.,66.,z.x))*smoothstep(.22,.42,z.y)*smoothstep(.34,.62,z.z);
  float ink=fb(m*vec2(3.2,2.6)+4.)+.25*fb(m*19.);float front=(1.-U.x)*.62+ink*.55;float w=show*1.32;float on=smoothstep(front,front+.10,w),rim=on*(1.-on)*4.;
  float leafv=.86+.22*r+.10*fb(m*9.);vec3 leaf=vec3(.66,.43,.13)*leafv;gold=mix(1.,gold,on);vec3 base=mix(leaf,pic*1.12,on);base=mix(base,base*vec3(1.25,1.02,.7),rim*.5);
  float grain=fb(m*260.)-.47,crk=vn(m*vec2(70.,55.));vec2 bump=(vec2(r,r2)-.5)*.13*gold+vec2(vn(m*31.),vn(m*31.+9.))*.10*gold-.05*gold+grain*.16;
  vec3 tx=normalize(cross(vec3(0.,1.,0.),n));n=normalize(n+tx*bump.x+vec3(0.,1.,0.)*bump.y);
  vec3 f0=mix(vec3(.028),base*vec3(1.5,1.28,1.05),gold);float ro=mix(.72,.40+.14*r2+.10*crk,gold);vec3 d=lit(n,v,f0,ro,sp);
  c=base*(d*mix(1.05,.62,gold)+vec3(.33,.30,.27)*house)+sp*mix(.5,1.05,gold);c*=1.+seam*.13*gold*(1.-on*.55);
  float hx=abs(fract(U.x*${N}.)-.5),hinge=smoothstep(.4935,.4985,hx)*step(.02,U.x)*step(U.x,.98);c*=1.-.72*hinge;
  if(out_<.052){                                  // 錦緞鑲邊，外面一圈黑漆框與金具
   vec2 k=m/.026;float di=abs(fract(k.x+k.y)-.5)+abs(fract(k.x-k.y)-.5),pt=smoothstep(.30,.36,di)*(1.-smoothstep(.62,.68,di));vec3 br=mix(tint*.16+.006,vec3(.50,.34,.12),pt*.62);float metal=pt*.6;
   if(out_<.021){br=vec3(.010,.007,.006);metal=0.;vec2 cr=min(ed,vec2(9.));float cor=step(max(ed.x,ed.y),.16);float hp=abs(fract(U.x*${N}.+.5)-.5)*${W};float kn=step(hp,.05)*step(ed.y,.021);if(cor+kn>0.){float et=.75+.5*smoothstep(.4,.6,vn(m*120.));br=vec3(.60,.40,.15)*et;metal=1.;}}
   n=normalize(Nn);d=lit(n,v,mix(vec3(.045),br*1.4,metal),mix(.28,.36,metal),sp);c=br*(d*.8+.05*house)+sp*mix(.7,1.,metal);c*=.55+.45*smoothstep(0.,.006,abs(out_-.021));}
  c*=mix(.55,1.,smoothstep(0.,.30,P.y));         // 貼近地板的地方暗一點
 }else if(kind==1){                               // 漆木地板：倒影越遠離腳邊越糊
  vec2 b=vec2(P.x/.30,P.z/2.6);float row=floor(b.x),off=h1(vec2(row,2.)),bd=floor(b.y+off);float r=h1(vec2(row,bd));vec2 q=vec2(P.x*9.,P.z*.7+r*40.);float gr=fb(q*vec2(5.,2.5))+.4*fb(q*vec2(26.,3.));float gap=smoothstep(.0,.018,min(fract(b.x),1.-fract(b.x)));
  vec3 wood=mix(vec3(.030,.0125,.0065),vec3(.085,.036,.016),gr)*(.75+.5*r);vec2 wob=vec2(fb(P.xz*vec2(26.,5.))-.47,fb(P.xz*vec2(7.,3.)+5.)-.47);n=normalize(vec3((r-.5)*.010+wob.x*.016,1.,wob.y*.012));
  vec3 d=lit(n,v,vec3(.035),.34,sp);float dist=max(0.,P.z);vec2 s=gl_FragCoord.xy*px+vec2(n.x,n.z*.7)*1.1;float lod=1.3+min(dist,2.4)*.9+gr*.5;vec3 mi=textureLod(mir,s,lod).rgb*.55+textureLod(mir,s,lod+1.6).rgb*.45;
  float fr=.055+.62*pow(1.-max(dot(n,v),0.),3.6);c=wood*(d*1.1+vec3(.05,.036,.03)*house)+sp*.5+mi*fr*(.75+.5*gr);c*=mix(.35,1.,gap);
  float sx_=max(0.,abs(P.x-tint.x)-.26);float sh=1.-(.90*exp(-pow(sx_/.10,2.)-pow((P.z-tint.y-.01)/.13,2.))+.45*exp(-pow(sx_/.34,2.)-pow((P.z-tint.y)/.36,2.)))*tint.z;sh=max(sh,.04);c*=sh;c*=1.-.55*smoothstep(.42,.05,P.z)*step(abs(P.x),${(HALF + .02).toFixed(3)});
 }else if(kind==2){                               // 後牆：月光透進來的明障子，兩側與上方是深色木作
  vec2 k=vec2(P.x/1.02+.5,P.y);float id=floor(k.x),fx=fract(k.x);float post=smoothstep(.47,.462,abs(fx-.5));vec2 g=vec2(fract(fx*4.),fract(P.y*5.2));float bar=smoothstep(.0,.05,min(g.x,1.-g.x))*smoothstep(.0,.045,min(g.y,1.-g.y));float band=step(.62,P.y)*step(P.y,2.35);
  float moon=exp(-dot((P.xy-vec2(1.25,1.75))*vec2(.52,.75),(P.xy-vec2(1.25,1.75))*vec2(.52,.75)));
  float tr=0.;{vec2 t=P.xy*1.15+vec2(sin(time*.35)*.03+sin(time*.8+P.y*2.)*.012,0.);float br=fb(t*vec2(1.5,2.4)+seed);tr=smoothstep(.43,.60,br+.10*fb(t*15.));}          // 庭樹的影子
  vec3 pap=vec3(.15,.20,.31)*(.10+1.0*moon)*(1.-.72*tr)*(.85+.3*fb(P.xy*40.));c=mix(vec3(.0045,.0035,.003),pap*mix(.12,1.,bar),band*post);vec3 d=lit(n,v,vec3(.03),.6,sp);c+=mix(vec3(.030,.015,.008),vec3(.11,.095,.075)*bar,band*post)*d*.55;c*=haze;
 }else if(kind==3){                               // 燭台：黑漆、金環、和蠟燭
  float m=U.x;vec3 al_=m<.5?vec3(.012,.008,.007):m<1.5?vec3(.62,.42,.16):vec3(.80,.70,.55);vec3 d=lit(n,v,m<.5?vec3(.05):m<1.5?al_*1.3:vec3(.03),m<.5?.22:.34,sp);c=al_*(d*.5+.04*house)+sp;if(m>1.5){float h=U.y;c+=FIRE*vec3(1.,.86,.7)*(.12+1.6*h*h*h)*(P.x<0.?fl0:fl1);}
 }else if(kind==4){                               // 大名：畫好的立繪，補上現場的燭光
  vec4 t=texture(man,U.xy);if(t.a<.004)discard;vec2 w_=vec2(.0032,.0021);vec4 in_=vec4(0.);float lo=t.a;for(int i=0;i<8;i++){float g_=float(i)*.7854;vec4 s_=texture(man,U.xy+vec2(cos(g_),sin(g_))*w_);lo=min(lo,s_.a);vec4 i_=texture(man,U.xy+vec2(cos(g_),sin(g_))*w_*2.2);in_+=i_*i_.a*i_.a;}al=smoothstep(mix(.25,.62,smoothstep(.5,.75,U.y)),.97,lo);if(al<.004)discard;t=mix(in_/max(in_.a,1e-3),t/max(t.a,1e-3),smoothstep(.55,1.,lo));t.a=1.;vec3 a=pow(t.rgb,vec3(2.2));float sx=U.x-.5;float L=.5+.5*smoothstep(.55,-.55,sx)*fl0,R=.5+.5*smoothstep(-.55,.55,sx)*fl1;
  vec2 e=vec2(1.6)/vec2(textureSize(man,0))*4.;float ex=texture(man,U.xy+vec2(e.x*2.,0.)).a-texture(man,U.xy-vec2(e.x*2.,0.)).a,ey=texture(man,U.xy+vec2(0.,e.y*2.)).a-t.a;float rim=clamp(abs(ex)*1.2+max(ey,0.)*1.3,0.,1.)*smoothstep(.80,1.,lo)*smoothstep(.02,.10,min(U.x,1.-U.x));
  c=a*(vec3(1.06,.93,.78)*(.20+.66*(L+R)*.5+.30*house))*mix(.62,1.05,smoothstep(.98,.45,U.y))+rim*FIRE*(.06+.34*bodyK)*(.3+a);float side=min(U.x,1.-U.x);c*=mix(1.,smoothstep(0.,.16,side),smoothstep(.45,.75,U.y)*.8);c*=mix(.30,1.,smoothstep(.945,.84,U.y));al*=smoothstep(.955,.905,U.y+.012*sin(U.x*31.)*sin(U.x*13.))*mix(1.,smoothstep(.01,.07,side),smoothstep(.35,.6,U.y))*show;
 }else if(kind==5){                               // 火焰與光暈
  vec2 q=U.xy*2.-1.;float f=P.x<0.?fl0:fl1;if(U.z<.5){q.x+=sin(time*7.+seed*9.)*.07*(q.y+1.)*.5+sin(time*3.1+seed)*.05*(q.y+1.);float w=.36*sqrt(max(0.,1.-q.y*q.y))*(1.-.42*q.y)*(q.y<0.?1.:1.-q.y*.55);float b=smoothstep(w,w*.25,abs(q.x))*step(abs(q.y),1.);float core=smoothstep(w*.7,0.,abs(q.x))*smoothstep(1.,-.3,q.y);c=mix(vec3(1.,.42,.10),vec3(1.,.86,.52),core)*b*(5.+5.*core)*f;c=mix(c,vec3(.15,.25,.8)*b,smoothstep(-.55,-1.,q.y)*.8);}
  else{float r=length(q);c=FIRE*f*(.34*exp(-r*r*9.)+.10*exp(-r*r*2.6))*smoothstep(1.,.6,r);}o=vec4(c,0.);return;
 }else{vec3 d=lit(n,v,vec3(.03),.5,sp);c=d*.1;}
 o=vec4(c*al,al);}`;
  // 花瓣、雪、螢火、金粉：從畫裡飄出來
  const PV = `#version 300 es
layout(location=0)in vec2 q;layout(location=3)in vec4 a;layout(location=4)in vec4 b;uniform mat4 vp;uniform vec3 eye;uniform float time,amt,flip;uniform vec2 who;uniform int sort;out vec2 uv;out float lum,id,ang;out vec3 P;
void main(){float life=mix(7.,13.,b.x),t=time/life+a.w,cyc=floor(t),s=fract(t);float r=fract(a.w*7.13+cyc*.377);vec3 p=vec3((fract(a.x+cyc*.618)-.5)*4.4,0.,0.);float fall=sort==2?-.9:sort==3?.25:1.;
 if(sort==2){p.y=.15+1.5*fract(a.y+cyc*.3)+.16*sin(time*.5*(.5+b.y)+a.x*40.);p.x+=.35*sin(time*.23+a.y*30.);p.z=.1+1.5*a.z+.2*sin(time*.31+b.y*20.);}
 else if(sort==3){p.y=mix(.1,2.,fract(a.y+s*.18));p.z=.1+1.7*a.z;p.x+=.18*sin(time*.2+a.y*20.);}
 else{p.y=mix(2.25,-.02,min(1.,s*1.25));p.z=mix(.05,.3+1.6*a.z,smoothstep(0.,.8,s));p.x+=(sort==1?.25:.55)*s*(.4+b.y)+.10*sin(time*1.3*(.6+b.y)+a.y*30.)*(1.-smoothstep(.75,.8,s));p.y=max(p.y,.004);}
 float sz=(sort==0?.019:sort==1?.0095:sort==2?.030:sort==4?.027:.0055)*(.65+.7*b.z);ang=b.w*6.28+(s<.8?time*(b.y-.5)*3.:0.);float tip=sort==0||sort==4?.35+.65*abs(cos(time*(1.+b.y*1.6)+a.x*50.)):1.;vec2 k=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*(q*vec2(1.,tip));
 vec3 z=normalize(eye-p),x=normalize(cross(vec3(0.,1.,0.),z)),y=cross(z,x);if(p.y<.01&&sort!=2&&sort!=3){x=vec3(1.,0.,0.);y=vec3(0.,0.,1.);}P=p+(x*k.x+y*k.y)*sz;uv=q;id=b.z;
 lum=step(r,amt)*smoothstep(0.,.08,s)*smoothstep(1.,.9,s);if(sort==2)lum*=pow(max(0.,sin(time*(.7+b.y)+a.x*60.)),2.);if(sort==3)lum*=.35+.65*pow(max(0.,sin(time*(1.2+b.y*2.)+a.x*80.)),6.);vec3 w=P;w.y*=flip;lum*=1.-who.y*smoothstep(.42,.26,abs(p.x-who.x))*smoothstep(.35,.6,p.y);gl_Position=vp*vec4(w,1.);}`;
  const PF = `#version 300 es
precision highp float;precision highp int;in vec2 uv;in float lum,id,ang;in vec3 P;uniform int sort;uniform vec3 c0,c1,hue,eye;uniform float fl0,fl1,warm;out vec4 o;
void main(){if(lum<.004)discard;vec3 a=c0-P,b=c1-P;vec3 L=vec3(1.,.66,.36)*(fl0*1.9/(.2+dot(a,a))+fl1*1.9/(.2+dot(b,b)))+vec3(.20,.19,.20)+warm*vec3(.5,.42,.32);float r=length(uv);
 if(sort==2){float near=smoothstep(.9,2.,length(eye-P));float g=near*exp(-r*r*22.)*2.6+exp(-r*r*3.5)*.26*smoothstep(1.,.5,r);o=vec4(vec3(.72,1.,.30)*g*lum,0.);return;}
 if(sort==3){float g=exp(-r*r*5.)*smoothstep(1.,.6,r);o=vec4(vec3(1.,.74,.34)*g*lum*2.2,0.);return;}
 float m;vec3 c;if(sort==1){m=smoothstep(1.,.25,r);c=vec3(.86,.90,1.)*.75;}
 else if(sort==4){vec2 q=uv*1.02+vec2(0.,.12);float t=atan(q.x,q.y),k=t/.72,i=clamp(floor(k+.5),-3.,3.),a_=abs(t-i*.72),L_=i==0.?.98:abs(i)<1.5?.88:abs(i)<2.5?.66:.38,w_=a_/.36,R_=length(q);m=smoothstep(.05,-.05,R_-mix(L_,.30,pow(min(w_,1.),.62)));m=max(m,step(abs(q.x),.035)*step(q.y,0.)*step(-.72,q.y));c=mix(vec3(.78,.16,.03),vec3(.86,.44,.05),id);c*=.8+.2*smoothstep(.0,.1,abs(uv.x*.3));}
 else{vec2 q=uv*vec2(1.25,1.);q.x*=1.+.35*q.y;float notch=smoothstep(.0,.10,length(q-vec2(0.,1.02))-.20);m=smoothstep(1.,.62,length(q))*notch;c=mix(hue,hue*vec3(1.,.72,.78),smoothstep(-.3,-1.,uv.y));c*=.86+.14*smoothstep(0.,.14,abs(uv.x));}
 float near=smoothstep(.55,1.3,length(eye-P)),al=m*lum*.96*near;if(al<.01)discard;o=vec4(c*L*al,al);}`;
  const QV = `#version 300 es
layout(location=0)in vec2 q;out vec2 uv;void main(){uv=q*.5+.5;gl_Position=vec4(q,0.,1.);}`;
  const DOWN = `#version 300 es
precision highp float;in vec2 uv;uniform sampler2D s;uniform vec2 px;uniform float cut;out vec4 o;void main(){vec3 c=vec3(0.);c+=texture(s,uv).rgb*4.;for(int i=0;i<4;i++){vec2 d=vec2(i<2?-1.:1.,i%2==0?-1.:1.);c+=texture(s,uv+d*px).rgb;}c/=8.;if(cut>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(cut,cut*2.2,l);}o=vec4(min(c,vec3(24.)),1.);}`;
  const UP = `#version 300 es
precision highp float;in vec2 uv;uniform sampler2D s;uniform vec2 px;uniform float k;out vec4 o;void main(){vec3 c=vec3(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)c+=texture(s,uv+vec2(x,y)*px).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(c/16.*k,1.);}`;
  const LAST = `#version 300 es
precision highp float;in vec2 uv;uniform sampler2D s,bl;uniform float time,ev,asp,dark;out vec4 o;${NOISE}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture(s,uv).rgb+texture(bl,uv).rgb*.085;vec2 q=(uv-.5)*vec2(min(asp,1.25),1./max(asp,.8)*1.1);c*=1.-.50*smoothstep(.30,1.,length(q)*1.25);float hi=max(c.r,max(c.g,c.b));c=mix(c,hi*vec3(1.,.80,.42),.45*smoothstep(.8,5.,hi));c=aces(c*ev);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(c,c*c*(3.-2.*c),.22);c+=(h1(uv*vec2(913.,717.)+fract(time)*17.)-.5)*.016*(1.-l*.6);o=vec4(c*dark,1.);}`;

  let gl, cv, K = null, raf = 0, dead = false; const SORT = { petal: 0, snow: 1, firefly: 2, dust: 3, maple: 4 };
  const S = { show: 0, house: .55, warm: 0, sweep: 0, amt: 0, sort: 3, hue: [1, .78, .82], tint: [.5, .2, .15], eye: [0, 1, 4.6], at: [0, .8, 0], fov: .62, man: 0, manX: 0, manZ: 1.05, manH: 1.42, dark: 0, ev: 1.0, seed: 3, haze: 1, body: 1 }, tw = new Map;
  const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); gl.deleteShader(o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return { p, u }; };
  const mesh = (v, i) => { const a = gl.createVertexArray(), b = gl.createBuffer(), e = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, k * 12); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(i), gl.STATIC_DRAW); gl.bindVertexArray(null); return { a, n: i.length }; };
  const quad = (p, n, u) => mesh(p.flatMap((q, i) => [...q, ...n, ...u[i]]), [0, 1, 2, 0, 2, 3]), Q01 = z => [[0, 1, z], [1, 1, z], [1, 0, z], [0, 0, z]];
  const build = () => {
    const v = [], ix = []; for (let i = 0; i < N; i++) { const s = i & 1 ? -1 : 1, x0 = -HALF + i * W * Math.cos(FOLD), x1 = x0 + W * Math.cos(FOLD), z0 = s > 0 ? 0 : DEEP, z1 = s > 0 ? DEEP : 0, n = unit([-(z1 - z0), 0, x1 - x0]), b = v.length / 9; for (const [x, y, z, a, c] of [[x0, 0, z0, i / N, 0], [x1, 0, z1, (i + 1) / N, 0], [x1, H, z1, (i + 1) / N, 1], [x0, H, z0, i / N, 1]]) v.push(x, y, z, ...n, a, c, i); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const M = { screen: mesh(v, ix), floor: quad([[-7, 0, -1.1], [7, 0, -1.1], [7, 0, 11], [-7, 0, 11]], [0, 1, 0], Q01(0)), wall: quad([[-7, 0, -1.1], [7, 0, -1.1], [7, 4, -1.1], [-7, 4, -1.1]], [0, 0, 1], Q01(0)), man: quad([[-1 / 3, 0, 0], [1 / 3, 0, 0], [1 / 3, 1, 0], [-1 / 3, 1, 0]], [0, 0, 1], Q01(0)), flame: quad([[-.5, 0, 0], [.5, 0, 0], [.5, 1, 0], [-.5, 1, 0]], [0, 0, 1], [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]), glow: quad([[-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0]], [0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]) };
    { const pr = [[0, .018, 0], [.13, .018, 0], [.135, .010, 1], [.13, 0, 1], [.13, .018, 0], [.085, .032, 0], [.03, .05, 0], [.017, .085, 0], [.014, .30, 0], [.021, .315, 1], [.024, .33, 1], [.021, .345, 1], [.013, .36, 0], [.012, .68, 0], [.02, .70, 1], [.055, .715, 1], [.06, .73, 1], [.055, .732, 1], [.012, .735, 1], [.012, .74, 2], [.0125, .86, 2], [.019, .955, 2], [.016, .962, 2], [0, .958, 2]], R = 28, v = [], ix = []; pr.forEach(([r, y, m], i) => { const a = pr[Math.max(0, i - 1)], b = pr[Math.min(pr.length - 1, i + 1)], n2 = unit([b[1] - a[1], -(b[0] - a[0]), 0]); for (let j = 0; j <= R; j++) { const t = j / R * 6.28318, c = Math.cos(t), s = Math.sin(t); v.push(r * c, y, r * s, n2[0] * c, n2[1], n2[0] * s, m, m === 2 ? Math.max(0, (y - .74) / .22) : 0, 0); if (i && j) { const k = i * (R + 1) + j; ix.push(k, k - 1, k - R - 1, k - 1, k - R - 2, k - R - 1); } } }); M.stand = mesh(v, ix); }
    { const a = gl.createVertexArray(), b = gl.createBuffer(), c = gl.createBuffer(), n = PHONE ? 130 : 240, d = new Float32Array(n * 8).map((_, i) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); }); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, c); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); for (const k of [3, 4]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, (k - 3) * 16); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null); M.bits = { a, n }; }
    { const a = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); M.full = { a }; }
    return M;
  };
  const tex = (src, mip = true) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); if (mip && src) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip && src ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (K?.an && mip) gl.texParameterf(gl.TEXTURE_2D, K.an.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
  const target = (w, h, mip, ms, depth) => { const t = gl.createTexture(), f = gl.createFramebuffer(), o = { t, f, w, h, mip, all: [] }; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, K.fmt, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const rb = (fm, at, fb) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); ms ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, fm, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, fm, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); o.all.push(r); }; if (ms) { o.m = gl.createFramebuffer(); rb(K.fmt, gl.COLOR_ATTACHMENT0, o.m); rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, o.m); } else if (depth) rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, f); return o; };
  const wipe = o => { if (!o) return; gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); o.m && gl.deleteFramebuffer(o.m); o.all.forEach(r => gl.deleteRenderbuffer(r)); };
  const size = () => { const host = cv.parentElement; if (!host || !K) return; const q = Math.min(devicePixelRatio || 1, 2) * K.q, [w, h] = K.force ?? [host.clientWidth, host.clientHeight].map(v => Math.max(8, Math.round(v * q))); if (K.w === w && K.h === h) return; K.w = w; K.h = h; cv.width = w; cv.height = h; [K.main, K.mir, ...(K.bl ?? [])].forEach(wipe); K.main = target(w, h, false, K.ms); K.mir = target(Math.ceil(w / 2), Math.ceil(h / 2), true, 0, true); K.bl = [2, 4, 8, 16, 32].map(d => target(Math.max(2, Math.ceil(w / d)), Math.max(2, Math.ceil(h / d)))); };
  const boot = () => {
    if (K) return true; if (dead) return false; cv = document.createElement('canvas'); cv.className = 'byobu'; gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) { dead = true; return false; }
    const own = cv; cv.addEventListener('webglcontextlost', () => { if (cv !== own) return; dead = true; cancelAnimationFrame(raf); raf = 0; }); const hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); K = { q: 1, fmt: hdr ? gl.RGBA16F : gl.RGBA8, ms: 0, an: gl.getExtension('EXT_texture_filter_anisotropic') }; K.ms = Math.min(4, ...gl.getInternalformatParameter(gl.RENDERBUFFER, K.fmt, gl.SAMPLES) ?? [0]); { const s = [...(gl.getInternalformatParameter(gl.RENDERBUFFER, K.fmt, gl.SAMPLES) ?? [])]; K.ms = s.includes(4) ? 4 : s.includes(2) ? 2 : 0; }
    try { K.s = prog(VS, FS); K.b = prog(PV, PF); K.d = prog(QV, DOWN); K.u = prog(QV, UP); K.l = prog(QV, LAST); } catch (e) { console.warn('屏風改用平面圖', e); dead = true; K = null; return false; } K.m = build(); K.man = tex(null, false); K.art = tex(null, false); return true;
  };
  const flick = (t, k) => calm ? 1 : 1 + .07 * Math.sin(t * 9.1 + k) * Math.sin(t * 2.3 + k * 2) + .05 * Math.sin(t * 17.3 + k * 3) * Math.sin(t * 1.1 + k) - .10 * Math.max(0, Math.sin(t * .9 + k * 5)) ** 12;
  let last = 0, slow = 0, seen = 0;
  function frame(now = clock()) {
    const t = now / 1000, done = []; for (const [k, w] of tw) { const x = Math.min(1, Math.max(0, (now - w.t0) / w.ms)), e = w.ease(x); S[k] = Array.isArray(w.to) ? w.to.map((v, i) => w.from[i] + (v - w.from[i]) * e) : w.from + (w.to - w.from) * e; if (x >= 1) { tw.delete(k); done.push(w.done); } } size(); if (!K?.w) return;
    const wob = calm ? 0 : 1, eye = [S.eye[0] + wob * .010 * Math.sin(t * .31), S.eye[1] + wob * .007 * Math.sin(t * .43 + 1), S.eye[2]], asp = K.w / K.h, vp = mul(lens(S.fov, asp), look(eye, S.at)), f0 = flick(t, 1) * (.25 + .75 * S.body), f1 = flick(t, 4) * (.25 + .75 * S.body), c0 = [CAND[0][0], FY, CAND[0][1]], c1 = [CAND[1][0], FY, CAND[1][1]];
    if (K.src && S.man > .001 && K.src !== K.once) { if (K.src instanceof Image) K.once = K.src; gl.bindTexture(gl.TEXTURE_2D, K.man); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, K.src); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); }
    const { p, u } = K.s, bind = (i, x) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); };
    const draw = (m, kind, mv = [0, 0, 0, 1]) => { gl.uniform1i(u.kind, kind); gl.uniform4f(u.move, ...mv); gl.bindVertexArray(m.a); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); };
    const scene = (flip, w, h) => {
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.useProgram(p); gl.uniformMatrix4fv(u.vp, false, vp); gl.uniform1f(u.flip, flip); bind(0, K.art); bind(1, K.man); bind(2, flip < 0 ? K.art : K.mir.t); gl.uniform1i(u.art, 0); gl.uniform1i(u.man, 1); gl.uniform1i(u.mir, 2);
      gl.uniform3f(u.eye, eye[0], eye[1] * flip, eye[2]); gl.uniform2f(u.px, 1 / w, 1 / h); gl.uniform1f(u.time, t % 1000); gl.uniform1f(u.show, S.show); gl.uniform1f(u.house, S.house); gl.uniform1f(u.fl0, f0); gl.uniform1f(u.fl1, f1); gl.uniform1f(u.warm, S.warm); gl.uniform1f(u.sweep, S.sweep); gl.uniform1f(u.bodyK, S.body); gl.uniform1f(u.seed, S.seed); gl.uniform1f(u.haze, S.haze); gl.uniform3f(u.c0, ...c0); gl.uniform3f(u.c1, ...c1);
      draw(K.m.wall, 2); gl.uniform3f(u.tint, ...S.tint); draw(K.m.screen, 0); for (const c of CAND) draw(K.m.stand, 3, [c[0], 0, c[1], 1]); if (flip > 0) { gl.uniform3f(u.tint, S.manX, S.manZ, S.man); draw(K.m.floor, 1); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); const bits = () => { if (S.amt < .01 || calm) return; gl.useProgram(K.b.p); const q = K.b.u; gl.uniformMatrix4fv(q.vp, false, vp); gl.uniform3f(q.eye, ...eye); gl.uniform1f(q.time, t % 1000); gl.uniform1f(q.amt, S.amt * (S.sort ? 1 : .5)); gl.uniform2f(q.who, S.manX, S.man); gl.uniform1f(q.flip, flip); gl.uniform1i(q.sort, S.sort); gl.uniform3f(q.c0, ...c0); gl.uniform3f(q.c1, ...c1); gl.uniform3f(q.hue, ...S.hue); gl.uniform1f(q.fl0, f0); gl.uniform1f(q.fl1, f1); gl.uniform1f(q.warm, S.warm); gl.bindVertexArray(K.m.bits.a); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, K.m.bits.n); gl.useProgram(p); };
      if (S.man > .001 && K.src) { gl.uniform1f(u.show, S.man); draw(K.m.man, 4, [S.manX, -.072 * S.manH, S.manZ, S.manH]); gl.uniform1f(u.show, S.show); } for (const [i, c] of CAND.entries()) { gl.uniform1f(u.seed, i * 3 + 1); draw(K.m.flame, 5, [c[0], FY - .045, c[1], .075]); draw(K.m.glow, 5, [c[0], FY, c[1], 1.25]); } bits(); gl.depthMask(true); gl.disable(gl.BLEND);
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, K.mir.f); scene(-1, K.mir.w, K.mir.h); gl.bindTexture(gl.TEXTURE_2D, K.mir.t); gl.generateMipmap(gl.TEXTURE_2D);
    if (!K.ms && !K.main.all.length) { const o = target(K.w, K.h, false, 0, true); wipe(K.main); K.main = o; } gl.bindFramebuffer(gl.FRAMEBUFFER, K.main.m ?? K.main.f); scene(1, K.w, K.h); if (K.main.m) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, K.main.m); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, K.main.f); gl.blitFramebuffer(0, 0, K.w, K.h, 0, 0, K.w, K.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(K.m.full.a); gl.activeTexture(gl.TEXTURE0); let s = K.main; gl.useProgram(K.d.p); for (const [i, b] of K.bl.entries()) { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.bindTexture(gl.TEXTURE_2D, s.t); gl.uniform2f(K.d.u.px, 1 / s.w, 1 / s.h); gl.uniform1f(K.d.u.cut, i ? 0 : .55); gl.drawArrays(gl.TRIANGLES, 0, 3); s = b; }
    gl.useProgram(K.u.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = K.bl.length - 1; i; i--) { const a = K.bl[i], b = K.bl[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.bindTexture(gl.TEXTURE_2D, a.t); gl.uniform2f(K.u.u.px, 1 / a.w, 1 / a.h); gl.uniform1f(K.u.u.k, .9); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, K.w, K.h); gl.useProgram(K.l.p); bind(0, K.main.t); bind(1, K.bl[0].t); gl.uniform1i(K.l.u.s, 0); gl.uniform1i(K.l.u.bl, 1); gl.uniform1f(K.l.u.time, calm ? 0 : t % 100); gl.uniform1f(K.l.u.ev, S.ev); gl.uniform1f(K.l.u.asp, asp); gl.uniform1f(K.l.u.dark, S.dark); gl.drawArrays(gl.TRIANGLES, 0, 3); done.forEach(f => f());
  }
  const loop = () => { raf = 0; if (dead || !cv?.isConnected) return; const n = performance.now(); if (last && !document.hidden) { const d = n - last; seen++; slow = slow * .94 + d * .06; if (seen > 50 && slow > 27 && K.q > .5) { K.q *= .82; seen = 0; slow = 16; } } last = n; frame(); raf = requestAnimationFrame(loop); };
  const io = t => t * t * (3 - 2 * t), inOut = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, out = t => 1 - (1 - t) ** 3;
  const snap = (w, h, o, use) => { const keep = { ...S }, k = K.src; Object.assign(S, o); K.force = [w, h]; K.w = 0; frame(); frame(); use(cv); K.force = null; Object.assign(S, keep); K.w = 0; frame(); };
  return { snap, SORT, S, io, inOut, out, get ok() { return !dead; }, get canvas() { return cv; }, get K() { return K; }, HALF, H,
    on(host) { if (!boot()) return false; host.append(cv); last = seen = slow = 0; raf ||= requestAnimationFrame(loop); return true; },
    async art(src) { const i = new Image(); i.src = src; await i.decode(); if (!boot()) return; const b = await createImageBitmap(i).catch(() => i); gl.deleteTexture(K.art); K.art = tex(b); b.close?.(); },
    body(src) { if (K) K.src = src; }, frame,
    to(k, to, ms = 1000, ease = io) { return new Promise(done => { tw.get(k)?.done(); if (!ms || calm) { S[k] = to; tw.delete(k); return done(); } tw.set(k, { from: S[k], to, ms, ease, t0: clock(), done }); }); }, set(o) { for (const k in o) { tw.get(k)?.done(); tw.delete(k); S[k] = o[k]; } },
    off() { cancelAnimationFrame(raf); raf = 0; for (const w of tw.values()) w.done(); tw.clear(); cv?.remove(); if (gl && !dead) gl.getExtension('WEBGL_lose_context')?.loseContext(); K = gl = cv = null; dead = false; } };
};
