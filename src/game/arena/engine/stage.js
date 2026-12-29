// The shrine as a real space. The painting is projected from the resting camera onto a floor, walls and cut-outs at their
// own depth (layers from depth.py), so at rest it looks exactly as painted and any camera move gives true parallax.
import * as T from 'three'
import {smooth,sin} from './mesh.js'
import {quad} from './fx.js'
const W=2021,H=778,PL=420,PT=260,FW=2860,FH=1238,ROW=395
const FRAG=`varying vec2 v;uniform sampler2D map;uniform float soft,k,dim;uniform vec3 tint;void main(){vec4 c=texture2D(map,v,soft);if(c.a<.004)discard;c.rgb=mix(c.rgb,tint,k)*dim;gl_FragColor=c;}`
// url: where a layer of the painting is served from, by name.
export function arena(scene,EYE,DIST,url){
 const root=new T.Group(),F=H/2/(3.085/DIST),layers=[],load=n=>new T.TextureLoader().loadAsync(url(n));root.visible=false;scene.add(root)
 // Painting pixel at a given distance from the resting camera, in world units. Row ROW is the horizon.
 const spot=(x,y,d,o,n)=>{o[n]=(x-W/2)*d/F;o[n+1]=EYE-(y-ROW)*d/F;o[n+2]=DIST-d}
 const floor=y=>EYE*F/(y-ROW)
 // Distances behind the floor's far edge: walls close in along the sides, steps climb away, hills and sky lie at the back.
 function depth(x,y){const edge=floor(630),u=Math.abs(x-W/2)/(W/2),wall=edge-3.4*smooth(.50,1.05,u);if(y>=630)return Math.min(floor(y),wall+20*(y>650?1:0)+0*u);
 const steps=u<.12?1:1-smooth(.12,.17,u),near=wall+(edge+5.5-wall)*steps*smooth(630,480,y),top=570-150*smooth(.55,1.0,u);return near+(29-near)*smooth(top,top-190,y)}
 function sheet(map,box,uv,d,nx,ny,order,soft){const g=new T.BufferGeometry(),p=new Float32Array((nx+1)*(ny+1)*3),t=[],ix=[];let n=0
 for(let b=0;b<=ny;b++)for(let a=0;a<=nx;a++,n++){const x=box[0]+(box[2]-box[0])*a/nx,y=box[1]+(box[3]-box[1])*b/ny;spot(x,y,typeof d==='function'?d(x,y):d,p,n*3);t.push(...uv(x,y));if(a<nx&&b<ny)ix.push(n,n+nx+1,n+1,n+1,n+nx+1,n+nx+2)}
 g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(t,2));g.setIndex(ix)
 const m=new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,premultipliedAlpha:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,uniforms:{map:{value:map},soft:{value:0},k:{value:0},dim:{value:1},tint:{value:new T.Color(0,0,0)},wind:{value:0}},vertexShader:'varying vec2 v;uniform float wind;void main(){v=uv;vec3 p=position;if(wind>0.){float w=clamp((p.y-2.4)/4.,0.,1.)*(1.-smoothstep(3.5,8.2,abs(p.x)));p.x+=w*.10*sin(wind*.9+position.x*.5);p.y+=w*.075*sin(wind*1.25+position.x*.8+1.);}gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',fragmentShader:FRAG}),o=new T.Mesh(g,m);o.renderOrder=order;o.frustumCulled=false;root.add(o);layers.push({m,soft,o});return o}
 const glow=[[317,418,floor(671),1.5],[1714,418,floor(671),1.5],[738,506,floor(640),.85],[1279,506,floor(640),.85]],lights=glow.map(()=>quad(root,`float d=1.-min(1.,r);o=vec4(c1,d*d*(.75+.25*k));`,-34)),pool=[0,1].map(()=>quad(root,`float d=1.-min(1.,r);o=vec4(c1,d*d*.8);`,-36)),spell=quad(root,`float d=1.-min(1.,r);o=vec4(c1,d*d);`,-33);let swayer=null
 const ready=Promise.all(['far','gate','trees','lamps'].map(load)).then(([far,gate,trees,lamps])=>{for(const m of [far,gate,trees,lamps]){m.colorSpace=T.NoColorSpace;m.premultiplyAlpha=true;m.anisotropy=4;m.generateMipmaps=true;m.minFilter=T.LinearMipmapLinearFilter}
 const full=h=>(x,y)=>[(x+PL)/FW,1-(y+PT)/h]
 sheet(far,[-PL,-PT,W+419,H+200],full(FH),depth,120,90,-40,1)
 sheet(gate,[640,130,1380,660],(x,y)=>[(x-640)/740,1-(y-130)/530],floor(641),1,1,-38,.55)
 swayer=sheet(trees,[-PL,-PT,W+419,760],full(1020),(x)=>floor(655)-1.2*smooth(.45,1.1,Math.abs(x-W/2)/(W/2)),60,20,-37,.45)
 for(const s of [0,1])sheet(lamps,[s?1593:195,255,s?1833:435,685],(x,y)=>[(x-(s?1593:195)+240*s)/480,1-(y-255)/430],floor(671),1,1,-35,.3)
 root.userData.ready=true})
 const at=new Float32Array(3)
 // blur: 0 at rest, 1 when the lens closes in on a fighter. cast: colour and strength of the current spell.
 return {root,ready,flicker:(i,t)=>.82+.10*sin(t*7.3+i*2.1)+.08*sin(t*12.7+i*4.7),
 draw(on,t,blur,cast,lite){root.visible=on&&!!root.userData.ready;if(!root.visible)return
 for(const l of layers){l.m.uniforms.soft.value=lite?0:blur*3.4*l.soft;l.m.uniforms.dim.value=1-.34*cast.dark}
 // Branches breathe with the wind; the trunk stays put.
 if(!lite)swayer.material.uniforms.wind.value=t
 glow.forEach(([x,y,d,s],i)=>{spot(x,y,d,at,0);const f=lite?1:this.flicker(i,t);lights[i](true,at[0],at[1],s*(1.05+.1*f),{z:at[2],a:.42*f,c1:0xffa04a,k:f})})
 for(const s of [0,1]){spot(s?1680:350,712,floor(712),at,0);pool[s](true,at[0],at[1]+.05,2.1,{z:at[2],sy:.2,a:.24*this.flicker(s,t),c1:0xffa04a})}
 spell(!lite&&cast.k>.01,cast.x,.05,4.2,{z:.2,sy:.24,a:.55*cast.k,c1:cast.c})}}}
