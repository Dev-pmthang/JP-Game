// Painted battle effects.
import * as T from 'three'
import {pi,sin,cos,sat,smooth} from './mesh.js'
const ease=x=>smooth(0,1,x),pop=(t,a,b,c)=>smooth(a,b,t)*(1-smooth(b,c,t))
export const NOISE=`float h1(float n){return fract(sin(n*127.1)*43758.5453);}float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}float h2(vec2 v){vec3 q=fract(vec3(v.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float n2(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y);}`
const plane=new T.PlaneGeometry(2,2)
// Negative order sits behind the fighters. A full quad covers the whole picture whatever the camera does.
export function quad(scene,frag,order=6,full=false){
 const m=new T.ShaderMaterial({transparent:true,depthTest:order<0,depthWrite:false,side:T.DoubleSide,uniforms:{k:{value:0},a:{value:1},seed:{value:0},c1:{value:new T.Color()},c2:{value:new T.Color()}},
 vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=${full?'vec4(position.xy,0.,1.)':'projectionMatrix*modelViewMatrix*vec4(position,1.)'};${order<0?'gl_Position.z=gl_Position.w*.99999;':''}}`,
 fragmentShader:`varying vec2 p;uniform float k,a,seed;uniform vec3 c1,c2;${NOISE}void main(){float r=length(p),g=atan(p.y,p.x);vec4 o=vec4(0.);${frag}
 gl_FragColor=vec4(o.rgb,clamp(o.a,0.,1.)*a);
 #include <colorspace_fragment>
 }`}),o=new T.Mesh(plane,m);o.visible=false;o.renderOrder=order;o.frustumCulled=false;o.userData.fx=true;scene.add(o)
 return (on,x,y,s,{k=0,a=1,rot=0,sx=1,sy=1,z=3,seed=0,c1,c2}={})=>{o.visible=!!on&&a>.003;if(!o.visible)return;o.position.set(x,y,z);o.rotation.z=rot;o.scale.set(s*sx,s*sy,1);const u=m.uniforms;u.k.value=k;u.a.value=a;u.seed.value=seed;if(c1!=null)u.c1.value.set(c1);if(c2!=null)u.c2.value.set(c2)}}
const CRESCENT=`float d1=length(p-vec2(-.18,0.)),d2=length(p-vec2(-.52,0.));float body=smoothstep(.98,.95,d1)*smoothstep(.93,.99,d2);float t=clamp((d2-.93)/.36,0.,1.);
 float br=n1(g*26.+seed)*.5+n1(g*61.+seed*3.)*.5;float tail=smoothstep(.25+.55*br,.75,t+.35*(1.-abs(g)*.75));vec3 c=mix(c1,c2,smoothstep(.25,.75,t));c=mix(c,vec3(1.),smoothstep(.72,.86,t));
 float glow=exp(-abs(d1-.93)*9.)*smoothstep(1.7,.4,abs(g))*.55;o=vec4(mix(c1,c,body),max(body*tail,glow));`
export const BURST=`float s=pow(abs(cos(g*4.+seed)),10.)*.62+pow(abs(cos(g*7.+seed*2.3)),18.)*.38;float R=(.26+.74*s)*(.35+.65*k);float b=smoothstep(R,R*.72,r);float core=smoothstep(R*.72,R*.35,r);o=vec4(mix(mix(c1,c2,smoothstep(R,R*.6,r)),vec3(1.),core),b+exp(-r*5.)*.7);`
export const RING=`float R=.2+.76*k,w=.11*(1.-k)+.008;float b=smoothstep(w,w*.45,abs(r-R));float br=.55+.45*n1(g*18.+seed);o=vec4(mix(c1,vec3(1.),smoothstep(w*.6,0.,abs(r-R))),b*br);`
export const SIGIL=`float q=g+k*2.2,l=0.;
#define L(x,w) l=max(l,smoothstep(w,w*.4,abs(x)));
 L(r-.95,.018) L(r-.88,.008) L(r-.60,.012)
 float cell=abs(fract(q*24./6.28318)-.5);if(r>.89&&r<.945)l=max(l,smoothstep(.16,.10,cell));
 float qq=g-k*3.1,w=6.28318/3.;for(int i=0;i<2;i++){float e=mod(qq+float(i)*w*.5,w)-w*.5;L(r*cos(e)-.44,.012)}
 float m1=length(p-.0),m2=length(p-vec2(.13,.05));float moon=smoothstep(.31,.295,m1)*smoothstep(.245,.26,m2);l=max(l,moon);
 float gem=mod(g+k*2.2,w*.5)-w*.25;vec2 z=vec2(r*cos(gem)-.74,r*sin(gem));l=max(l,smoothstep(.055,.045,abs(z.x)+abs(z.y)*1.0));
 float glow=exp(-abs(r-.92)*13.)*.5+exp(-abs(r-.6)*16.)*.3+smoothstep(.95,.2,r)*.16;o=vec4(mix(c1,c2,l),max(l,glow)*step(r,1.));`
export const STAR=`float s=max(0.,1.-(sqrt(abs(p.x))+sqrt(abs(p.y))));float b=smoothstep(.0,.07,s);float glow=exp(-r*4.2)*.85;vec3 c=mix(c1,c2,smoothstep(.0,.16,s));c=mix(c,vec3(1.),smoothstep(.14,.34,s));o=vec4(c,max(b,glow));`
const LINES=`float e=floor((g+3.1416)*38.),h=h1(e+floor(seed)),f=abs(fract((g+3.1416)*38.)-.5);float q=length(p*vec2(1.,.8));float l=step(.52,h)*smoothstep(.5,.1,f+.45*(1.-smoothstep(.45+.4*h,1.15,q)));o=vec4(mix(c1,vec3(1.),h*.7),l*smoothstep(.42,.95,q));`
const SHADE=`float d=length(p);o=vec4(c1,smoothstep(1.,.2,d));`
export function ribbon(scene){
 const N=40,geo=new T.BufferGeometry(),arr=new Float32Array((N+1)*6),uv=[],idx=[]
 for(let j=0;j<=N;j++){uv.push(j/N,0,j/N,1);const a=2*j;if(j<N)idx.push(a,a+1,a+2,a+2,a+1,a+3)}
 geo.setAttribute('position',new T.BufferAttribute(arr,3).setUsage(T.DynamicDrawUsage));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx)
 const m=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,depthTest:false,uniforms:{fade:{value:1},tone:{value:new T.Color()},edge:{value:new T.Color()}},
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 v;uniform float fade;uniform vec3 tone,edge;${NOISE}void main(){float u=v.x,y=v.y;float br=n1(y*34.)*.6+n1(y*83.)*.4;
 float body=smoothstep(br*.75,br*.75+.22,u)*smoothstep(.02+.75*(1.-u),.16+.75*(1.-u),y);vec3 c=mix(tone,edge,smoothstep(.35,.8,y));c=mix(c,vec3(1.),smoothstep(.86,.95,y)*smoothstep(.2,.7,u));
 gl_FragColor=vec4(c,body*fade*(.35+.65*y));
 #include <colorspace_fragment>
 }`}),o=new T.Mesh(geo,m);o.frustumCulled=false;o.renderOrder=5;o.visible=false;o.userData.trail=true;scene.add(o)
 return (on,fade,fn,c,e)=>{o.visible=!!on&&fade>.004;if(!o.visible)return;m.uniforms.fade.value=fade;m.uniforms.tone.value.set(c);m.uniforms.edge.value.set(e);for(let j=0;j<=N;j++)fn(j/N,arr,j*6);geo.attributes.position.needsUpdate=true}}
export function swarm(scene,pts,n){
 const o=new T.InstancedMesh(new T.ShapeGeometry(new T.Shape(pts.map(p=>new T.Vector2(...p)))),new T.MeshBasicMaterial({side:T.DoubleSide,depthTest:false,transparent:true}),n)
 o.renderOrder=7;o.frustumCulled=false;o.setColorAt(0,new T.Color());scene.add(o)
 const q=new T.Object3D(),c=new T.Color();let count=0
 return {o,put(x,y,z,s,a,tilt,color){if(count>=n)return;q.position.set(x,y,z);q.scale.set(s,s*Math.max(.12,Math.abs(cos(tilt))),1);q.rotation.z=a;q.updateMatrix();o.setMatrixAt(count,q.matrix);o.setColorAt(count++,c.set(color))},flush(){o.count=count;count=0;o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true}}}
export const PETAL=[[0,-1],[.55,-.35],[.62,.35],[.24,.95],[0,.66],[-.24,.95],[-.62,.35],[-.55,-.35]],GLINT=Array.from({length:8},(_,i)=>[sin(i*pi/4)*(i%2?.2:1),cos(i*pi/4)*(i%2?.2:1)])
export function effects(scene){
 const shade=[0,1].map(()=>quad(scene,SHADE,-5)),sigil=quad(scene,SIGIL,-3),front=quad(scene,SIGIL,5),wave=quad(scene,CRESCENT),wave2=quad(scene,CRESCENT),burst=[0,1].map(()=>quad(scene,BURST)),ring=[0,1].map(()=>quad(scene,RING)),stars=Array.from({length:6},()=>quad(scene,STAR,7)),charge=quad(scene,STAR,7),lines=quad(scene,LINES,8,true),dust=[0,1].map(()=>quad(scene,RING,-4))
 const beams=Array.from({length:6},()=>ribbon(scene)),cuts=[ribbon(scene),ribbon(scene)]
 const petal=swarm(scene,PETAL,150),glint=swarm(scene,GLINT,110)
 const PINK=0xff3f86,ROSE=0xffb3cf,VIO=0x7b3dff,SKY=0x8fdcff,GOLD=0xffd36b
 return function draw({time,width,zoom:z,x:X,lite,art,show,dt,hit,tier,names,slot,places,end,winner,gem,centre}){
 const kill=f=>f(false,0,0,1)
 for(let i=0;i<2;i++)art||centre!=null&&centre!==i?kill(shade[i]):shade[i](true,places[i].x,.03*z,.98*z,{sy:.15,z:-3,a:.46*places[i].ground,c1:0x3a1440})
 const crit=[tier[0]>1,tier[1]>1],mid=2.35*z,T0=.565
 // Momo
 const ma=show&&hit[0],mx=art?-X*.62:places[0].x+.9*z,tx=art?X*.86:places[1].x
 const wt=(dt-.46)/(T0-.46);wave(ma&&wt>0&&dt<.80,mx+(tx-mx)*Math.min(1.12,wt*1.0)*ease(sat(wt+.2)),mid+(names[0]==='Attack2'?.05:.12)*z,(crit[0]?2.15:1.65)*z*(.7+.3*sat(wt)),{a:1-sat((dt-.62)/.18),rot:names[0]==='Attack2'?.05:-.32,sy:names[0]==='Attack2'?.62:1,seed:3,c1:PINK,c2:ROSE})
 const wt2=(dt-.70)/.12;wave2(ma&&crit[0]&&wt2>0&&dt<1.02,mx+(tx-mx)*sat(wt2),mid+.2*z,2.1*z,{a:1-sat((dt-.86)/.16),rot:.62,seed:9,c1:0xff7a2f,c2:0xffe2a6})
 cuts.forEach((cut,i)=>{const f=dt-T0-i*.20;cut(ma&&(!i||crit[0])&&f>0&&f<.42,1-sat((f-.12)/.30),(u,out,n)=>{const l=(u-.5)*4.6*ease(f/.07),s=i?1:-1;for(let j=0;j<2;j++){const b=(j-.62)*.50*sin(pi*u)*(1-.4*sat(f/.4));out[n+j*3]=tx+z*(l*.78+b*.6);out[n+j*3+1]=mid+z*(l*.62*s-b*.8*s);out[n+j*3+2]=2.8}},i?0xff7a2f:PINK,i?0xffe2a6:0xffe3ee)})
 // Yuki
 const ya=show&&hit[1],yx=art?X*.62:gem.x,yy=art?mid+.5*z:gem.y,px=art?-X*.86:places[0].x,on=pop(dt,.10,.36,crit[1]?1.15:.86)
 front(ya&&on>0,art?yx-.1*z:places[1].x-1.05*z*(centre!=null?.7:1),mid+.1*z,(crit[1]?1.75:1.25)*z*(.55+.45*smooth(.10,.34,dt)),{k:dt*1.1,a:on*.95,sx:.46,c1:VIO,c2:0xf1e3ff,z:2.2})
 sigil((ya&&crit[1]||end&&winner===1&&!lite)&&dt>.08,art?X*.80:places[1].x,ya?mid+1.0*z:.06*z,(ya?2.0:1.55)*z*smooth(.08,.4,dt),{k:dt*.7,a:ya?pop(dt,.08,.36,1.2)*.8:.85*places[1].ground,sy:ya?1:.16,c1:VIO,c2:GOLD,z:-2})
 charge(ya&&dt>.12&&dt<.60,yx,yy,(crit[1]?1.15:.75)*z*smooth(.12,.40,dt)*(1+.12*sin(dt*60)),{a:1-smooth(.46,.60,dt),rot:dt*5,c1:0x3f6dff,c2:SKY})
 const n=ya?crit[1]?6:names[1]==='Attack2'?5:3:0
 stars.forEach((s,i)=>{const q=i-(n-1)/2,t0=.415+i*.012+(crit[1]?.03:0),u=(dt-t0)/(T0+.01-t0+i*.012),ok=i<n&&u>0&&u<1
 const P=u=>{u=sat(u);const e=u*u*(1.6-.6*u);return [yx+(px-yx)*e,yy+(mid-yy)*e+q*sin(pi*u)*(names[1]==='Attack2'?1.0:.62)*z*(crit[1]?1.15:1),2.9]}
 const [x,y]=P(u);s(ok,x,y,(crit[1]?.86:.66)*z*(1-.10*Math.abs(q)),{rot:dt*13+i,c1:0x3f6dff,c2:SKY,z:3})
 beams[i](i<n&&u>0&&u<1.7,1-sat(u-.95)*1.3,(v,out,m)=>{const a=P(u-(1-v)*.55),b=P(u-(1-v)*.55+.02),dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,h=.24*z*v*(1-.2*Math.abs(q));for(let j=0;j<2;j++){const o=(j-.5)*h;out[m+j*3]=a[0]-dy/l*o;out[m+j*3+1]=a[1]+dx/l*o;out[m+j*3+2]=2.7}},VIO,SKY)})
 // Impacts
 for(let i=0;i<2;i++){const h=show&&hit[1-i],f=dt-T0,c=i?PINK:0x5b46ff,e=i?0xffd9e6:0xbfeaff,x=i?tx:px,top=crit[1-i],big=top?1.35:1
 burst[i](h&&f>0&&f<.26,x,mid,2.0*z*big,{k:ease(f/.07),a:1-sat((f-.08)/.18),seed:i*2+1.3+Math.floor(f/.05),c1:c,c2:e,z:3.2});ring[i](h&&f>.02&&f<.52,x,mid,2.5*z*big,{k:1-Math.pow(1-sat(f/.5),3),a:1-sat((f-.25)/.27),seed:i*5,c1:c,z:3.1})
 dust[i](!lite&&!art&&show&&hit[i]&&dt>.34&&dt<.9,places[i].x,.05*z,1.7*z,{k:ease((dt-.34)/.5),a:.7*(1-sat((dt-.5)/.4)),sy:.17,c1:i?0xc9b2ff:0xffd0df,z:-1})
 if(h&&!lite&&f>0&&f<1.1)for(let n=0;n<(top?34:22);n++){const a=n*2.4,k=f/1.1,v=(1.0+(n%5)*.34)*big,g=Math.pow(k,.55),q=i?petal:glint;q.put(x+z*cos(a)*v*g*1.5,mid+z*(sin(a)*v*g*1.2+.5*k-1.6*k*k),3.4,z*(.075+.03*(n%3))*(1-k*k)*(i?1:1.5),a+f*(4+n%3),f*7+n,i?[0xff8fb6,0xffd3e1,0xffffff,0xff5b93][n%4]:[0x8fdcff,0xd9c2ff,0xffffff,GOLD][n%4])}}
 // Charging motes spiral into the staff crystal.
 if(ya&&!lite&&dt>.06&&dt<.46)for(let n=0;n<18;n++){const k=((dt*2.6+n*.091)%1),a=n*2.1+dt*6,r=(1-k)*1.5*z;glint.put(yx+cos(a)*r,yy+sin(a)*r,3.1,.10*z*k*smooth(.06,.16,dt),a,0,n%2?SKY:0xe3ccff)}
 const c=show&&(crit[0]||crit[1])&&!lite;lines(c&&dt>.30&&dt<.92,0,2.55,width*.62,{sy:Math.max(.3,3.6/(width*.62)),a:pop(dt,.30,.56,.92)*.75,seed:Math.floor(dt*18),c1:crit[0]?0xff9cc0:0xb79bff,z:3.6})
 if(end&&winner>=0&&!lite)for(let n=0;n<34;n++){const k=(dt*.33+n*.137)%1,x=places[winner].x+z*(sin(n*4.1)*1.9+.25*sin(dt*2+n)),y=z*(4.9-4.7*k);(winner?glint:petal).put(x,y,3,z*(.07+.03*(n%3))*sin(pi*k),n+dt*2,dt*3+n,winner?[SKY,0xe3ccff,GOLD][n%3]:[0xffa3c3,0xffe1ea,0xff6f9f][n%3])}
 if(!lite){const W=width/2+1;for(let n=0;n<(centre!=null?14:26);n++){const v=.30+(n%5)*.075,k=(time*v*.16+n*.618)%1,x=((n*.381+time*.012*(1+n%3))%1)*2*W-W+.35*sin(time*.9+n*2);petal.put(-x,6-6.8*k,n%4?-4:3.3,.085+.035*(n%3),time*(.7+n%3*.3)+n,time*1.7+n,[0xffb4cd,0xffd7e4,0xff97b9,0xfff1f5][n%4])}}
 petal.flush();glint.flush()
 // Camera kick at contact.
 const f=dt-T0,s=show&&(hit[0]||hit[1])&&f>0&&f<.34&&!lite?(1-f/.34)**2*(c?.20:.10):0;return [s*sin(f*95),s*cos(f*78)]}}
