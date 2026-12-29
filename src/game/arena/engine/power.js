// Moves of the stage fighters. Every one has four: a plain hit, a skill, an ultimate and a finisher, drawn from its own colours,
// drifting bits and shape. Works for either side. Times are clip seconds, contact at `at`.
import * as T from 'three'
import {pi,sin,cos,sat,smooth} from './mesh.js'
import {quad,swarm,ribbon,PETAL,GLINT,BURST,RING,STAR,SIGIL} from './fx.js'
const ease=x=>smooth(0,1,x),pop=(t,a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t))
// The fighter's own world: a slow sky in two colours with a ring of light behind the action.
const REALM=`vec2 q=vec2(p.x*seed,p.y);float l=length(q-vec2(0.,.08));vec3 c=mix(c2*.55,c1*.30,smoothstep(-.9,.8,p.y));float f=n2(q*1.6+vec2(k*.10,-k*.05))*.55+n2(q*3.7-vec2(k*.14,0.))*.30+n2(q*8.)*.15;
 c+=c1*.55*smoothstep(.42,.82,f);float ray=smoothstep(.35,.65,n1((atan(q.y-.08,q.x)+k*.08)*7.));c+=c2*.12*ray*smoothstep(2.2,.4,l);c+=c2*.85*exp(-abs(l-.64)*12.)*(.7+.3*n1(atan(q.y,q.x)*8.+k*2.));c=mix(c,c1*.22,smoothstep(.63,.60,l)*.65);o=vec4(c,smoothstep(k*5.,k*5.-.5,l));`
const SPIKE=`float w=.55*pow(clamp(1.-(p.y*.5+.5),0.,1.),.75)*(1.+.18*n1(p.y*9.+seed*7.));float x=abs(p.x),b=smoothstep(w,w*.86,x),edge=smoothstep(w*.55,w*.95,x);vec3 c=mix(c2,c1,smoothstep(-.4,.9,-p.y)*.8);c=mix(c,vec3(1.),step(p.x,-w*.12)*.28+edge*.35);o=vec4(c,b*smoothstep(-1.,-.86,p.y));`
const CLAW=`float a=0.;vec3 c=c1;for(int i=0;i<3;i++){float y=p.y+(float(i)-1.)*.34+.30*p.x*p.x-.12,w=.10*pow(max(0.,1.-p.x*p.x),.7);float b=smoothstep(w,w*.6,abs(y));a=max(a,b);c=mix(c,vec3(1.),smoothstep(w*.55,w*.2,abs(y)));}o=vec4(mix(c,c2,.25),a*step(p.x*.5+.5,k));`
const BOLTQ=`float x=abs(p.x+.30*(n1(p.y*5.+seed*13.+floor(k*18.))-.5)+.16*(n1(p.y*15.+seed*5.+floor(k*18.))-.5));float b=smoothstep(.085,.035,x),halo=exp(-x*11.);o=vec4(mix(c1,mix(c2,vec3(1.),b),.4+.6*b),max(b,halo*.65)*smoothstep(1.,.9,abs(p.y)));`
const SHAPE={petal:PETAL,leaf:[[0,-1],[.34,-.45],[.42,.05],[.26,.6],[0,1],[-.26,.6],[-.42,.05],[-.34,-.45]],feather:[[0,-1],[.13,-.5],[.24,.1],[.2,.65],[0,1],[-.12,.6],[-.16,.1],[-.08,-.5]],drop:[[0,1],[.22,.35],[.42,-.2],[.3,-.68],[0,-.9],[-.3,-.68],[-.42,-.2],[-.22,.35]],
 ember:[[0,1],[.3,.2],[.2,-.2],[.38,-.5],[0,-1],[-.38,-.5],[-.2,-.2],[-.3,.2]],shard:[[0,1],[.26,.3],[.2,-.6],[0,-1],[-.2,-.6],[-.26,.3]],bolt:[[.1,1],[.42,1],[.12,.2],[.42,.2],[-.22,-1],[-.02,-.1],[-.34,-.1]],glow:GLINT,spark:GLINT,star:GLINT,ink:[[0,.9],[.5,.6],[.8,0],[.42,-.62],[-.1,-.8],[-.7,-.42],[-.62,.2],[-.4,.7]],flame:null}
SHAPE.flame=SHAPE.ember
export function powers(scene){
 const Q=(f,o,full)=>quad(scene,f,o,full),many=(n,f)=>Array.from({length:n},f),off=f=>f(false,0,0,1)
 const realm=Q(REALM,-20,true),ground=Q(SIGIL,-4),halo=Q(SIGIL,-2),aura=Q(STAR,-2),charge=Q(STAR,8),claws=many(3,()=>Q(CLAW,8)),spikes=many(9,()=>Q(SPIKE,4)),bolts=many(4,()=>Q(BOLTQ,8)),rings=many(5,()=>Q(RING,8)),bursts=many(3,()=>Q(BURST,8)),shots=many(9,()=>Q(STAR,8)),tails=many(9,()=>ribbon(scene)),cut=Q(`float w=pow(max(0.,1.-abs(p.x)),.55),y=abs(p.y)/max(w,.001);float b=smoothstep(1.,.75,y),core=smoothstep(.60,.38,y);o=vec4(mix(c1,vec3(1.),core),b*step(p.x*.5+.5,k));`,8),flash=Q(`o=vec4(c1,1.);`,20,true)
 const bits=Object.fromEntries(Object.entries(SHAPE).filter(([k])=>!['spark','star','flame'].includes(k)).map(([k,s])=>[k,swarm(scene,s,190)]));bits.spark=bits.star=bits.glow;bits.flame=bits.ember
 const all=[ground,halo,aura,charge,...claws,...spikes,...bolts,...rings,...bursts,...shots,cut,flash],C=new T.Color()
 return function({hero,on,tier,side,t,T:real,z,width,aspect,places,home,gem}){
 const big=tier>1,fin=tier>2,at=fin?1.3:.565,f=t-at,s=side?-1:1
 for(const k of new Set(Object.values(bits)))k.o.count=0
 if(!on||!hero){all.forEach(off);off(realm);tails.forEach(o=>o(false,0));for(const k of new Set(Object.values(bits)))k.flush();return [0,0]}
 const {c1,c2,way,skill,bit}=hero,me=places[side].x,foe=places[1-side].x,mid=2.3*z,B=bits[bit],tone=[c1,c2,0xffffff,c2],slash=way==='slash',world=big?pop(real,.10,.35,fin?3.35:2.45,fin?3.9:2.95):0
 const put=(x,y,size,a,tilt,n)=>B.put(x,y,3.4,size,a,tilt,tone[n%4]),storm=(bit==='bolt')
 realm(big,0,0,1,{k:real,a:world,seed:aspect,c1,c2});const calm=big?1:.0
 // Gathering power.
 const lead=big&&t<.42;aura(lead,me,2.4*z,3.4*z*smooth(.1,.9,real),{a:.55*(1-smooth(.25,.42,t)),rot:real*.7*s,c1,c2})
 ground(tier>0&&t>(big?-.6:.06)&&t<(big?1.6:1.2),slash&&!big?foe:me,.06*z,(big?2.7:1.9)*z*smooth(big?-.6:.06,big?0:.34,t),{k:real*.8*s,sy:.17,a:pop(t,big?-.6:.06,big?-.2:.3,big?1.1:.9,big?1.6:1.2),c1,c2})
 if(lead)for(let n=0;n<52;n++){const k=(real*.75+n*.0618)%1,a=n*2.4+real*4.2*s,r=(1.75-.9*k)*z*(.75+.25*(n%4)/3);put(me+cos(a)*r,4.9*z*k,z*(.07+.035*(n%3))*sin(pi*k)*(1-smooth(.2,.42,t)),a,real*5+n,n)}
 charge(!slash&&t>(big?-.4:.08)&&t<.50,gem.x,gem.y,(big?1.3:.75)*z*smooth(big?-.4:.08,.38,t),{rot:t*4*s,a:1-smooth(.42,.50,t),c1,c2,z:3.5})
 halo(big&&t<.95,me,2.6*z,2.6*z*smooth(.2,.9,real),{k:-real*.5*s,a:.55*(1-smooth(.6,.95,t)),c1,c2})
 // The blow itself: claws of light for those who close in, flying shots for those who stay back.
 const beats=big&&!fin&&slash?[.565,.715,.85]:[at]
 claws.forEach((o,i)=>{const q=t-(beats[i]??9)+.03;o(slash&&!fin&&q>0&&q<.36,foe,mid,(big?2.3:tier?2.0:1.75)*z,{k:sat(q/.07),a:1-sat((q-.14)/.22),rot:[-.5,.75,-1.3][i]*s,sx:s,c1,c2,z:3.5})})
 const n=slash?0:fin?9:big?9:tier&&skill==='fan'?7:tier&&skill==='rain'?9:tier?5:3,rain=!slash&&(skill==='rain'&&tier>0||fin)
 shots.forEach((o,i)=>{const q=i-(n-1)/2,t0=(rain?.34+((i*4)%9)*.05:.415+i*.012)+(fin?.55:big?.03:0),u=(t-t0)/(rain?.20:Math.max(.08,at-t0)),live=i<n&&u>0,P=u=>{u=sat(u);if(rain)return [foe+q*.36*z-s*2.6*z*(1-u),(1.1+((i*5)%9)*.27)*z+5.2*z*(1-u)];const e=u*u*(1.6-.6*u);return [gem.x+(foe-gem.x)*e,gem.y+(mid-gem.y)*e+q*sin(pi*u)*(tier?.85:.42)*z]}
 const [x,y]=P(u);o(live&&u<1,x,y,(big?.82:.62)*z,{rot:t*12*s+i,c1,c2,z:3.4})
 tails[i](live&&u<1.8,1-sat(u-1)*1.25,(v,out,m)=>{const a=P(u-(1-v)*.5),b=P(u-(1-v)*.5+.02),dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,h=.24*z*v;for(let j=0;j<2;j++){const w=(j-.5)*h;out[m+j*3]=a[0]-dy/l*w;out[m+j*3+1]=a[1]+dx/l*w;out[m+j*3+2]=3.2}},c1,c2)})
 // The skill's own shape. Ultimates and finishers build on it at full size.
 const k0=tier===1?t-.36:fin?t-.95:t-.40,span=tier===1?1.0:1.15,sk=tier>0&&k0>0&&k0<span
 if(sk&&skill==='cyclone'){const go=ease(k0/.26),x=(slash?me:gem.x)+(foe-(slash?me:gem.x))*go,a0=pop(k0,0,.12,span*.6,span);for(let i=0;i<(big?170:130);i++){const h=(i*.0077+t*.28)%1,a=(i*2.4+t*14)*s,r=(.30+(big?1.55:1.1)*h)*z;put(x+cos(a)*r,.1*z+(big?5:4.2)*z*h,z*(.09+.04*(i%3))*a0,a+pi/2,t*9+i,i)}}
 spikes.forEach((o,i)=>{const d=Math.abs(i-4),q=k0-.12-d*.035,h=(1.7-d*.22)*(big?1.55:1)*z*ease(q/.09);o(sk&&skill==='rise'&&q>0,foe+(i-4)*.40*z,h*.92,Math.max(.01,h),{sx:.24*(big?1:1.15),a:1-smooth(span*.62,span*.95,k0),rot:(4-i)*.085,seed:i,c1,c2,z:2.7+.05*d})})
 rings.forEach((o,i)=>{const q=k0-.10-i*.085;o(sk&&skill==='rings'&&q>0&&q<.62,foe,i%2?mid:.12*z,(big?3.4:2.4)*z,{k:sat(q/.6),a:1-sat((q-.25)/.37),sy:i%2?1:.2,seed:i*3,c1:i%2?c1:c2,c2,z:3.3})})
 if(sk&&skill==='rings')for(let i=0;i<40;i++){const a=i*pi/20+t*5*s,r=(1.9-.9*ease(k0/.3))*z*(big?1.35:1);put(foe+cos(a)*r,mid+sin(a)*r*.55,z*.15*pop(k0,0,.1,span*.55,span*.9),a,0,i)}
 if(sk&&skill==='fan')for(let i=0;i<(big?84:54);i++){const a=(i%9-4)*.15+((i*.618)%1-.5)*.16,u=sat((k0+.06-(i/9|0)*.040-Math.abs(a)*.07-((i*.37)%1)*.05)/.30),x0=slash?foe-s*2.2*z:gem.x,y0=slash?mid:gem.y;if(u>0&&u<1)put(x0+(foe+s*1.2*z-x0)*u,y0+(mid-y0)*u+sin(a)*2.6*z*u,z*(big?.30:.25)*(.8+.4*((i*.73)%1)),a*s-pi/2*s,0,i)}
 if(sk&&skill==='rain')for(let i=0;i<70;i++){const u=(k0*2.6+i*.137)%1;put(foe+((i*.618)%1-.5)*3.6*z-s*1.3*z*(1-u),5.4*z*(1-u),z*.16*pop(k0,0,.1,span*.55,span*.85),.35*s+pi,0,i)}
 bolts.forEach((o,i)=>{const q=k0-.10-i*.09;o(sk&&storm&&q>0&&q<.20,foe+(i-1.5)*.75*z,3.1*z,3.2*z,{sx:.42,k:t,seed:i+1,a:1-sat((q-.08)/.12),c1,c2,z:3.6})})
 // Finisher: one cut across the whole arena, silence, then everything lands at once.
 cut(fin&&t>.50&&t<at+.5,(home[0]+home[1])/2,mid,Math.abs(home[1]-home[0])*.62+2.4*z,{k:sat((t-.50)/.10),a:t<at?.9:1-sat(f/.5),rot:-.10*s,sx:s,sy:t<at?.010+.05*(1-sat((t-.52)/.22)):.13*(1-sat(f/.5))+.004,c1,z:3.6})
 // Impact.
 beats.concat([9,9]).slice(0,3).forEach((b,i)=>{const q=t-b,last=i===beats.length-1;bursts[i](q>0&&q<.34,foe,mid,(fin?4.2:last&&big?3.0:tier?2.3:1.9)*z,{k:ease(q/.08),a:1-sat((q-.10)/.24),seed:2.1+i+Math.floor(q/.06),c1,c2,z:3.6})})
 const last=t-beats.at(-1);if(skill!=='rings'||!tier)rings.forEach((o,i)=>{const q=last-i*.10;o(i<(big?3:1)&&q>.02&&q<.70,foe,i===1?.1*z:mid,(fin?5.2:big?3.8:2.6)*z*(1-.12*i),{k:1-Math.pow(1-sat(q/.66),3),a:1-sat((q-.3)/.4),sy:i===1?.18:1,seed:i*4,c1:i===2?c2:c1,z:3.5})})
 if(last>0&&last<1.3){const k=last/1.3;for(let i=0;i<(fin?110:big?70:tier?30:22);i++){const a=i*2.4,v=(1.0+(i%7)*.40)*(fin?1.3:big?1.1:.85),g=Math.pow(k,.45);put(foe+z*cos(a+k*1.1)*v*g*1.4,mid+z*(sin(a+k*1.1)*v*g+.5*k-1.8*k*k),z*(.10+.045*(i%3))*(1-k*k),a+last*4,last*7+i,i)}}
 flash(fin&&f>-.02&&f<.07,0,0,1,{a:.55*(1-sat(f/.07)),c1:C.set(c2).lerp(new T.Color(1,1,1),.6).getHex()})
 for(const k of new Set(Object.values(bits)))k.flush()
 const kick=(a,l,p)=>a>0&&a<l?(1-a/l)**2*p:0,sh=beats.reduce((x,b,i)=>x+kick(t-b,fin?.7:.36,fin?.34:big?.18:tier?.13:.09),0);return [sh*sin(t*91),sh*cos(t*77)]}}
