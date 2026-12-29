// Set pieces for skills, ultimates and finishers. Times are in clip seconds, so negative t is the cut-in.
import * as T from 'three'
import {pi,sin,cos,sat,smooth} from './mesh.js'
import {quad,swarm,ribbon,PETAL,GLINT,BURST,RING,STAR,SIGIL} from './fx.js'
const ease=x=>smooth(0,1,x),pop=(t,a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t))
const REALM_MOMO=`vec2 q=vec2(p.x*seed,p.y);float l=length(q-vec2(0.,.05));vec3 c=mix(c2*.75,c1,smoothstep(-.9,.75,p.y));
 float ray=step(.5,fract((atan(q.y-.05,q.x)+k*.10)*2.5465));c+=c2*.16*ray*smoothstep(2.4,.5,l);c=mix(c,mix(c2,vec3(1.,.91,.80),.74),smoothstep(.70,.685,l)*.92);c+=c2*.7*exp(-abs(l-.70)*7.);
 float cl=n2(vec2(q.x*1.4+k*.12,q.y*5.))*.6+n2(vec2(q.x*3.+k*.2,q.y*11.))*.4;c=mix(c,c1*1.3,smoothstep(.52,.60,cl)*smoothstep(.35,-.75,p.y)*.8);
 o=vec4(c,smoothstep(k*5.,k*5.-.5,l));`
const REALM_YUKI=`vec2 q=vec2(p.x*seed,p.y);float l=length(q-vec2(0.,.12));vec3 c=mix(c2*.55,c1,smoothstep(-1.,.7,p.y));
 float f=n2(q*1.7+vec2(k*.10,0.))*.55+n2(q*4.1-vec2(k*.12,0.))*.30+n2(q*9.)*.15;c+=c2*.9*smoothstep(.46,.80,f);c+=vec3(.30,.34,.62)*smoothstep(.55,.95,n2(q*2.3+7.))*.45;
 vec2 cell=floor(q*13.),fr=fract(q*13.)-.5;float h=h1(cell.x*3.7+cell.y*17.3);vec2 off=vec2(h1(h*91.),h1(h*37.))*.6-.3;float st=max(0.,1.-(sqrt(abs(fr.x-off.x))+sqrt(abs(fr.y-off.y)))*1.25);c+=step(.62,h)*st*2.2*(.6+.4*sin(k*6.+h*40.));
 float A=atan(q.y-.12,q.x);c+=vec3(.75,.62,1.)*exp(-abs(l-.62)*13.)*(.7+.6*n1(A*9.+k*2.));c=mix(c,c1*.35,smoothstep(.62,.605,l)*.92);
 o=vec4(c,smoothstep(k*5.,k*5.-.5,l));`
const FLOWER=`float w=1.256637,a1=mod(g+w*.5-1.5708+k*.35,w)-w*.5,tip=1.-abs(a1)/(w*.5);float R=.97*(.30+.70*pow(clamp(tip,0.,1.),.42))-.13*exp(-a1*a1*70.);float u=r/R,b=smoothstep(1.,.985,u);
 vec3 c=mix(c1,c2,smoothstep(.12,.62,u));c=mix(c,vec3(1.),smoothstep(.80,.95,u)*.85);c=mix(c,c1,smoothstep(.10,.02,abs(sin(a1*22.)))*smoothstep(.75,.2,u)*.55);c=mix(c,vec3(1.,.86,.42),smoothstep(.13,.115,r));
 float gap=smoothstep(.0,.10,tip);o=vec4(c,max(b*gap*.95,exp(-max(0.,r-R)*9.)*.5*step(r,1.)*smoothstep(1.,.8,r)));`
const MOON=`float d=smoothstep(.80,.788,r);float cr=n2(p*3.2+4.)*.6+n2(p*7.5)*.4;vec3 c=mix(c2,vec3(1.),smoothstep(.25,-.2,length(p-vec2(-.25,.28))-.35)*.75);c=mix(c,mix(c1,c2,.45),smoothstep(.56,.60,cr)*.75);c=mix(c,c1,smoothstep(.72,.98,length(p-vec2(-.32,.34)))*.85);
 float cut=smoothstep(.735,.75,length(p-vec2(k,k*.35)));d*=cut;float halo=exp(-max(0.,r-.78)*8.)*smoothstep(1.,.86,r)*.75*mix(.5,1.,cut);o=vec4(mix(c2,c,d),max(d,halo));`
const PILLAR=`float x=abs(p.x),s=n1(p.x*14.+floor(k*22.)*.0+seed)*.5+n1(p.x*37.+k*9.)*.5,w=.42+.16*n1(p.y*3.-k*16.);float b=smoothstep(w+.2,w,x+.12*s),core=smoothstep(w*.75,w*.35,x);o=vec4(mix(mix(c1,c2,b),vec3(1.),core),max(b*.92,exp(-x*3.4)*.6)*smoothstep(1.,.8,x));`
const LINE=`float w=pow(max(0.,1.-abs(p.x)),.55),y=abs(p.y)/max(w,.001);float b=smoothstep(1.,.75,y),core=smoothstep(.60,.38,y);o=vec4(mix(c1,vec3(1.),core),b*step(p.x*.5+.5,k));`
const FULL=`o=vec4(c1,1.);`
export function cinema(scene){
 const Q=(f,o,full)=>quad(scene,f,o,full)
 const realm=[Q(REALM_MOMO,-20,true),Q(REALM_YUKI,-20,true)],flash=Q(FULL,20,true)
 const bloom=Q(FLOWER,-2),front=Q(FLOWER,6),moon=Q(MOON,-3),fall=Q(MOON,6),ground=Q(SIGIL,-4),over=Q(SIGIL,-2),pillar=Q(PILLAR,7),line=Q(LINE,8),burst=Q(BURST,8),rings=[0,1,2].map(()=>Q(RING,8)),cuts=Array.from({length:7},()=>Q(LINE,8)),rain=Array.from({length:9},()=>Q(STAR,8)),tails=rain.map(()=>ribbon(scene)),aura=Q(STAR,-2),charge=Q(STAR,8)
 const petal=swarm(scene,PETAL,200),glint=swarm(scene,GLINT,170),P=[0xff8fb6,0xffd3e1,0xffffff,0xff5b93],G=[0x8fdcff,0xd9c2ff,0xffffff,0xffd36b]
 const off=f=>f(false,0,0,1)
 return function({z,width,aspect,tier,side,t,T:real,places,home,gem,art}){
 const on=tier>0,m=on&&!side,y=on&&side,s=side?-1:1,me=places[side].x,foe=places[1-side].x,mid=2.3*z,big=tier>1,fin=tier>2,at=fin?1.3:.565,f=t-at
 // The arena gives way to the fighter's own world for the length of the set piece.
 const world=big&&!art?pop(real,.10,.35,fin?3.35:2.45,fin?3.9:2.95):0
 realm[0](m&&big,0,0,1,{k:real,a:world,seed:aspect,c1:fin?0x190a20:0x2a1036,c2:fin?0xb02c58:0xdd5587});realm[1](y&&big,0,0,1,{k:real,a:world,seed:aspect,c1:fin?0x100a28:0x1b1140,c2:fin?0x5638ae:0x6b4bcb})
 const lead=big&&t<.42,back=art?.35:1
 aura(lead,me,2.4*z,3.6*z*smooth(.1,.9,real),{k:0,a:back*.55*(1-smooth(.25,.42,t)),rot:real*.7,c1:side?0x5b34ff:0xff2f77,c2:side?0xb8a2ff:0xffb3cf})
 if(lead)for(let n=0;n<56;n++){const k=(real*.75+n*.0618)%1,a=n*2.4+real*4.2,r=(1.75-.9*k)*z*(.75+.25*(n%4)/3);(side?glint:petal).put(me+cos(a)*r,4.9*z*k,sin(a)>0?3:-3,z*(.07+.035*(n%3))*sin(pi*k)*(1-smooth(.2,.42,t)),a,real*5+n,(side?G:P)[n%4])}
 // Skill, Momo: a petal cyclone that travels to the target and tightens around it.
 const sk=tier===1
 if(sk&&m&&t>.30&&t<1.35){const go=ease((t-.32)/.28),x=me+(foe-me)*go,a0=pop(t,.30,.42,1.0,1.35);for(let n=0;n<130;n++){const h=(n*.0077+t*.28)%1,a=n*2.4+t*15,r=(.35+1.15*h)*z*(1-.25*smooth(.9,1.3,t));petal.put(x+cos(a)*r,.1*z+4.3*z*h,sin(a)*3,z*(.10+.04*(n%3))*a0,a+pi/2,t*9+n,P[n%4])}}
 // Skill, Yuki: stars rain down on the target.
 rain.forEach((o,i)=>{const n=i-4,t0=.38+((i*4)%9)*.062,u=(t-t0)/.19,live=y&&(sk||tier===2)&&u>0&&u<1,x1=foe+n*.36*z,y1=(1.1+((i*5)%9)*.27)*z,x0=x1+2.6*z,y0=y1+5.2*z,X=u=>x0+(x1-x0)*u,Y=u=>y0+(y1-y0)*u
 o(live,X(u),Y(u),.60*z,{rot:t*11+i,c1:0x3f6dff,c2:i%3?0x8fdcff:0xffd36b,z:3.4});tails[i](y&&(sk||tier===2)&&u>0&&u<1.8,1-sat(u-1)*1.25,(v,out,m)=>{const q=Math.min(1,u-(1-v)*.6),h=.20*z*v;for(let j=0;j<2;j++){const w=(j-.5)*h;out[m+j*3]=X(q)+w*.9;out[m+j*3+1]=Y(q)-w*.45;out[m+j*3+2]=3.2}},0x7b3dff,i%3?0x8fdcff:0xffd36b)
 const hit=t-t0-.19;if(y&&(sk||tier===2)&&hit>0&&hit<.4)for(let k=0;k<7;k++){const a=k*.9+i,r=1.1*z*Math.pow(hit/.4,.5);glint.put(x1+cos(a)*r,y1+sin(a)*r,3.4,z*.13*(1-hit/.4),a,0,G[(k+i)%4])}})
 ground(y&&t>.12,foe,.06*z,(big?2.9:2.1)*z*smooth(.12,.42,t),{k:t*.9,sy:.17,a:pop(t,.12,.36,fin?2.0:1.15,fin?2.6:1.5),c1:0x7b3dff,c2:0xffd36b})
 // Ultimate, Momo: five cuts, then one blossom as large as the sky.
 const uf=t-.85
 bloom(m&&big&&(fin?f>0:uf>0),foe,(fin?2.6:2.7)*z,(fin?4.6:4.0)*z*Math.pow(ease((fin?f:uf)/.42),.6),{k:t,a:(art?.6:1)-(art?.6:1)*smooth(fin?1.0:.45,fin?1.7:.85,fin?f:uf),rot:.2+t*.25,c1:fin?0xd1003f:0xff3f86,c2:fin?0xff6f91:0xffb3cf})
 front(m&&!art&&tier===2&&t>.10&&t<.62,me+.3*z,2.5*z,1.9*z*smooth(.10,.34,t),{k:t*2,a:.45*pop(t,.10,.24,.40,.60),rot:t*2.4,c1:0xff3f86,c2:0xffd3e1})
 cuts.forEach((o,i)=>{const n=fin?7:5,t0=fin?.86+i*.055:[.565,.715,.85,.862,.874][i],q=t-t0,len=(fin?4.4:3.1)*z;o(m&&big&&i<n&&q>0&&q<(fin?at+.34-t0:.36),foe+z*.35*sin(i*2.7),mid+z*.45*cos(i*1.9),len,{k:sat(q/.05),a:fin?t<at?.85:1-sat(f/.34):1-sat((q-.10)/.26),rot:[.5,-.62,1.25,-.12,-1.2,.85,.1][i],sy:(fin?t<at?.007:.05*(1+f*2):.055),c1:i%2?0xff7a2f:0xff2f77,z:3.5})})
 // Finisher, Momo: one line across the whole arena, silence, then everything lands at once.
 line(m&&fin&&t>.50&&t<at+.5,(home[0]+places[0].x)/2,mid,(Math.abs(home[1]-home[0])*.62+2.2*z),{k:sat((t-.50)/.10),a:t<at?1-.45*smooth(.7,1.1,t):1-sat(f/.5),sy:t<at?.010+.05*(1-sat((t-.52)/.22)):.13*(1-sat(f/.5))+.004,c1:0xff2f6e,z:3.6})
 // Ultimate, Yuki: an eclipse behind her and a column of moonlight. Finisher: the moon itself comes down.
 const open=.9-.75*smooth(.2,1.2,real);moon(y&&!art&&tier===2&&real>.1&&t<1.6,me,3.1*z,2.7*z*smooth(.1,.8,real),{k:open,a:1-smooth(1.0,1.5,t),c1:0x6a45d6,c2:0xffe3a1})
 over(y&&big&&t<(fin?1.25:.95),me,2.6*z,(fin?3.2:2.7)*z*smooth(.2,.9,real),{k:real*.6,a:.8*(1-smooth(fin?1.0:.6,fin?1.25:.95,t)),c1:0x7b3dff,c2:0xf1e3ff})
 const drop=Math.pow(sat((t-1.0)/.30),2.2),grow=smooth(-.5,.7,t);fall(y&&fin&&t<at+.16,foe+(1.5-1.5*drop)*z,(5.0-3.3*drop)*z,(1.1+1.5*grow)*z,{k:3,a:smooth(-.6,-.1,t)*(1-sat(f/.16)),rot:.2-drop*.6,c1:0x4a2bb8,c2:0xffe9b8,z:3.3})
 if(y&&fin&&t>1.0&&f<0)for(let n=0;n<26;n++){const k=(t*6+n*.31)%1;glint.put(foe+(1.5-1.5*drop+(n%7-3)*.4)*z,(5-3.3*drop+1.2+k*2.4)*z,3.4,z*.12*(1-k),n,0,G[n%4])}
 const pf=fin?f:t-.72;pillar(y&&big&&pf>0&&pf<(fin?1.0:.62),foe,3.4*z,3.6*z,{k:t*1.0,sx:(fin?.62:.40)*(ease(pf/.08))*(1-.65*smooth(fin?.5:.3,fin?1.0:.62,pf)),a:1-smooth(fin?.55:.34,fin?1.0:.62,pf),c1:0x6d3bff,c2:0xbfe6ff,z:3.3,seed:3})
 charge(y&&big&&t>-.4&&t<(fin?1.05:.5),gem.x,gem.y,(fin?1.7:1.3)*z*smooth(-.4,.3,t),{rot:t*4,a:1-smooth(fin?.9:.4,fin?1.05:.5,t),c1:0x3f6dff,c2:0x8fdcff,z:3.5})
 // Shared impact for the finisher and the last beat of an ultimate.
 const bf=fin?f:t-(side?.72:.85),c=side?0x7b3dff:0xff2f6e
 burst(big&&bf>0&&bf<.36,foe,mid,(fin?4.2:2.9)*z,{k:ease(bf/.08),a:1-sat((bf-.10)/.26),seed:2.1+Math.floor(bf/.06),c1:c,c2:side?0xbfeaff:0xffd9e6,z:3.6})
 rings.forEach((o,i)=>{const q=bf-i*.10;o(big&&q>0&&q<.75,foe,i===1?.1*z:mid,(fin?5.2:3.8)*z*(1-.12*i),{k:1-Math.pow(1-sat(q/.7),3),a:1-sat((q-.3)/.45),sy:i===1?.18:1,seed:i*4,c1:i===2?0xffd36b:c,z:3.5})})
 if(big&&bf>0&&bf<1.7){const sw=side?glint:petal,k=bf/1.7;for(let n=0;n<(fin?110:80);n++){const a=n*2.4,v=(1.2+(n%7)*.42)*(fin?1.25:1),g=Math.pow(k,.45);sw.put(foe+z*cos(a+k*1.2)*v*g*1.5,mid+z*(sin(a+k*1.2)*v*g+.5*k-1.9*k*k),3.4,z*(.09+.045*(n%3))*(1-k*k)*(side?1.35:1),a+bf*4,bf*7+n,(side?G:P)[n%4])}}
 flash(fin&&f>-.02&&f<.07,0,0,1,{a:.6*(1-sat(f/.07)),c1:side?0xe9e2ff:0xfff0f4})
 petal.flush();glint.flush()
 const kick=(a,l,p)=>a>0&&a<l?(1-a/l)**2*p:0,q=art?.6:1,sh=big?q*(kick(bf,fin?.7:.45,fin?.34:.24)+(tier===2&&!side?kick(t-.565,.14,.10)+kick(t-.715,.12,.08):0)):0;return [sh*sin(t*91),sh*cos(t*77)]}}
