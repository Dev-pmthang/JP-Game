// The original full-body paintings, cut into body, forearms and weapon (layers.py) and moved by joints and cloth waves.
import * as T from 'three'
import {sin,cos,sat,smooth} from './mesh.js'
import {NOISE} from './fx.js'
// Source rectangles in the painting, then their place in the sheet. Kept in step with layers.py.
const SHEET=[{size:[1574,1584],body:[0,0,1024,1536,24,24],tool:[483,151,945,752,1092,20],arm:[428,519,731,686,1092,661]},{size:[1642,1584],body:[0,0,1024,1536,24,24],tool:[14,115,544,903,1092,20],arm:[166,331,451,592,1092,848]}]
export const UNIT=4.35/1490
const RIG=[{face:1,foot:[515,1492],waist:[555,690],neck:[525,330],hand:[565,605],cuffs:[[462,545],[705,620]],tip:[925,180],hairRoot:[450,150],legs:[{hip:[600,880],knee:[688,1095],foot:[775,1440],side:1},{hip:[480,880],knee:[350,1095],foot:[232,1440],side:-1}],hair:(x,y)=>smooth(-50,40,(420-y)*.62+(330-x)*.55),
 cloth:(x,y)=>smooth(0,290,Math.abs(x-545)-215)*smooth(430,1000,y)*(1-smooth(1080,1160,y))},
{face:-1,foot:[400,1498],waist:[396,500],neck:[430,275],hand:[262,455],cuffs:[[228,492],[438,560]],tip:[120,200],hairRoot:[430,120],hair:(x,y)=>smooth(-50,40,(x-560)*.62+(340-y)*.72),
 cloth:(x,y)=>smooth(0,430,Math.abs(x-400)-150)*smooth(480,980,y)*(1-smooth(1210,1290,y)*smooth(830,720,x))}]
// go travel, y height, lean about the feet, tor waist, head, hx hy hips, ar weapon turn, ax ay hands, st stretch, fade dissolve, glow
// fx fy fr front foot forward, up and toe pitch; bx by br the back foot. Knees are solved, so planted feet stay planted
// Angles are positive towards the opponent.
const K=['go','y','lean','tor','head','hx','hy','ar','ax','ay','st','fade','glow','fx','fy','fr','bx','by','br'],Z=Object.fromEntries(K.map(k=>[k,0]))
const at=(t,o={})=>[t,{...Z,...o}]
const HIT={len:1.4,k:[at(0),at(.57),at(.63,{go:-.10,lean:-.26,tor:-.20,head:-.26,hy:-24,ar:-.35,st:-.05}),at(.80,{go:-.13,lean:-.10,tor:.16,head:.14,hy:-46,ar:.18}),at(1.3)]}
const DEFEAT={len:2.0,k:[at(0),at(.16,{go:-.10,lean:-.24,tor:-.16,head:-.24,y:.12,ar:-.4}),at(.55,{go:-.18,lean:-.34,tor:-.10,head:-.20,y:.10,ar:-.1,ay:-20,fade:.12,glow:.6}),at(1.55,{go:-.24,lean:-.44,tor:-.16,head:-.26,y:.42,ar:.2,ay:-30,fade:1,glow:1})]}
export const CLIP=[{
 Attack:{len:1.5,k:[at(0),at(.19,{go:-.04,lean:-.07,tor:-.16,head:.10,hx:-46,hy:-74,ar:-.66,ax:-30,ay:56,bx:-26}),at(.31,{go:.28,y:.10,lean:.10,tor:-.12,head:.04,hy:-30,ar:-.84,ax:-24,ay:74,fx:170,fy:120,fr:-.25,bx:-190,by:16,br:.55}),at(.43,{go:.86,y:.13,lean:.15,tor:-.10,hy:-40,ar:-.80,ax:-6,ay:78,st:.04,fx:190,fy:70,fr:-.30,bx:-170,by:90,br:.65}),at(.54,{go:1,lean:.17,tor:.24,head:-.12,hx:66,hy:-128,ar:1.08,ax:60,ay:-32,fx:180,bx:-120,br:.22}),at(.63,{go:1,lean:.18,tor:.29,head:-.12,hx:70,hy:-140,ar:1.30,ax:58,ay:-42,fx:180,bx:-120,br:.25}),at(.86,{go:1,lean:.16,tor:.25,head:-.10,hx:62,hy:-128,ar:1.24,ax:54,ay:-38,fx:180,bx:-116,br:.22}),at(1.02,{go:.80,lean:-.02,tor:.04,hy:-70,ar:.50,fx:110,bx:-40}),at(1.15,{go:.34,y:.13,lean:-.08,hy:-20,ar:.10,fx:50,fy:70,bx:-10,by:80,br:.3}),at(1.29,{hy:-50,lean:.02,ar:.03,fx:14}),at(1.48)]},
 Attack2:{len:1.5,k:[at(0),at(.20,{go:-.04,lean:-.03,tor:.12,head:.06,hx:-52,hy:-110,ar:1.10,ax:-58,ay:-34,bx:-30}),at(.32,{go:.32,y:.08,lean:.15,tor:.12,hy:-60,ar:1.28,ax:-54,ay:-34,fx:180,fy:100,fr:-.25,bx:-190,by:14,br:.55}),at(.44,{go:.92,y:.06,lean:.18,tor:.14,hx:20,hy:-86,ar:1.15,ax:6,ay:-26,st:.04,fx:190,fy:36,fr:-.25,bx:-160,by:60,br:.6}),at(.55,{go:1,lean:.05,tor:-.08,head:.04,hx:52,hy:-64,ar:-.42,ax:62,ay:60,fx:170,bx:-96,br:.3}),at(.65,{go:1,lean:.01,tor:-.17,head:.08,hx:48,hy:-44,ar:-.80,ax:48,ay:84,fx:166,bx:-90,br:.35}),at(.88,{go:1,lean:.01,tor:-.15,head:.07,hx:44,hy:-48,ar:-.74,ax:46,ay:78,fx:166,bx:-90,br:.3}),at(1.03,{go:.80,lean:-.02,hy:-70,ar:-.30,ay:30,fx:100,bx:-40}),at(1.16,{go:.34,y:.12,lean:-.08,hy:-20,ar:-.08,fx:50,fy:70,bx:-10,by:80,br:.3}),at(1.30,{hy:-50,lean:.02,fx:14}),at(1.48)]},
 // Gather, leap, cut down, cut up, finish with the whole body behind the blade, hold, hop home.
 Critical:{len:2.0,k:[at(0,{glow:.8,hy:-30,ar:-.12}),at(.17,{lean:-.06,tor:-.10,head:.10,hx:-50,hy:-150,ar:-.60,ax:-34,ay:46,glow:1,fx:20,bx:-40}),at(.29,{go:.24,y:.26,lean:.13,tor:-.12,head:.04,hy:-10,ar:-.82,ax:-26,ay:76,glow:1,fx:150,fy:170,fr:-.20,bx:-170,by:-10,br:.80}),at(.42,{go:.78,y:.62,lean:.08,tor:-.24,head:.02,hy:-10,ar:-1.02,ax:-14,ay:94,glow:1,fx:150,fy:210,fr:.10,bx:-120,by:170,br:.85}),at(.50,{go:.97,y:.24,lean:.16,tor:-.02,hy:-40,ar:-.25,ax:30,ay:60,glow:1,fx:180,fy:60,fr:-.1,bx:-130,by:90,br:.6}),at(.555,{go:1,lean:.17,tor:.26,head:-.14,hx:66,hy:-150,ar:1.12,ax:62,ay:-36,glow:1,fx:180,bx:-120,br:.25}),at(.60,{go:1,lean:.18,tor:.30,head:-.14,hx:70,hy:-162,ar:1.32,ax:58,ay:-44,glow:1,fx:180,bx:-120,br:.28}),at(.71,{go:1.02,lean:.04,tor:-.06,head:.02,hx:46,hy:-72,ar:-.40,ax:56,ay:58,glow:1,fx:176,bx:-96,br:.4}),at(.78,{go:1.02,y:.05,lean:-.02,tor:-.22,head:.10,hx:20,hy:-34,ar:-1.02,ax:10,ay:96,glow:1,fx:160,fy:46,fr:-.2,bx:-80,br:.5}),at(.85,{go:1.06,lean:.20,tor:.28,head:-.16,hx:84,hy:-178,ar:1.16,ax:66,ay:-40,glow:1,fx:220,bx:-150,br:.35}),at(.94,{go:1.06,lean:.21,tor:.33,head:-.16,hx:88,hy:-194,ar:1.44,ax:58,ay:-52,glow:.9,fx:220,bx:-150,br:.38}),at(1.30,{go:1.06,lean:.18,tor:.28,head:-.12,hx:80,hy:-180,ar:1.38,ax:54,ay:-48,glow:.3,fx:220,bx:-146,br:.35}),at(1.47,{go:.92,lean:-.02,tor:.03,hy:-84,ar:.50,ax:14,fx:120,bx:-46}),at(1.60,{go:.42,y:.20,lean:-.09,hy:-16,ar:.12,fx:50,fy:90,bx:-10,by:96,br:.35}),at(1.74,{hy:-62,lean:.03,ar:.03,fx:14}),at(1.96)]},
 Finish:{len:2.6,k:[at(0,{glow:.8}),at(.22,{lean:.05,tor:.12,head:.04,hx:-40,hy:-150,ar:1.18,ax:-58,ay:-34,glow:1,fx:90,bx:-90,br:.15}),at(.46,{lean:.06,tor:.15,head:.04,hx:-46,hy:-172,ar:1.28,ax:-62,ay:-38,glow:1,fx:100,bx:-104,br:.2}),at(.53,{go:.45,lean:.26,tor:.10,hx:20,hy:-130,ar:1.0,ax:36,ay:-10,st:.16,glow:1,fx:200,fy:30,fr:-.2,bx:-230,by:40,br:.7}),at(.61,{go:1,lean:.14,tor:.02,head:-.02,hx:64,hy:-140,ar:.30,ax:66,ay:20,glow:.6,fx:190,bx:-150,br:.35}),at(.72,{go:1.02,lean:.12,tor:-.04,head:.02,hx:66,hy:-146,ar:.12,ax:64,ay:28,fx:190,bx:-150,br:.35}),at(1.14,{go:1.02,lean:.11,tor:-.03,head:.02,hx:62,hy:-138,ar:.16,ax:62,ay:26,fx:190,bx:-150,br:.33}),at(1.28,{go:1.02,lean:.05,tor:.08,head:-.02,hx:40,hy:-84,ar:1.42,ax:26,ay:-36,fx:150,bx:-100,br:.15}),at(2.4,{go:1.02,lean:.01,tor:.02,head:.04,hx:14,hy:-30,ar:1.34,ax:14,ay:-30,fx:80,bx:-40})]},
 Hit:{len:1.4,k:[at(0),at(.57),at(.63,{go:-.10,lean:-.15,tor:-.22,head:-.24,hx:-30,hy:-40,ar:-.35,fx:-10,fy:26,fr:-.2,bx:-70}),at(.80,{go:-.14,lean:-.06,tor:.16,head:.14,hx:-20,hy:-96,ar:.18,bx:-96}),at(1.3)]},Defeat:DEFEAT,
 Victory:{len:2.4,k:[at(0),at(.22,{hy:-80,tor:.10,ar:.3}),at(.42,{y:.30,tor:-.10,head:-.06,ar:-.55,ax:10,ay:86,fy:60,fr:.4,by:80,br:.5}),at(.62,{tor:-.09,head:-.05,hy:-16,ar:-.42,ax:12,ay:78}),at(1.0,{tor:-.08,head:-.06,ar:-.46,ax:12,ay:80})]}},{
 Attack:{len:1.4,k:[at(0),at(.20,{go:-.05,lean:-.09,tor:-.14,head:.08,hx:-30,hy:-20,ar:-.42,ax:-26,ay:46,glow:.5}),at(.33,{lean:-.10,tor:-.15,hx:-30,hy:-26,ar:-.50,ax:-28,ay:52,glow:.8}),at(.43,{go:.5,lean:.13,tor:.16,head:-.08,hx:34,hy:-40,ar:.42,ax:62,ay:8,st:.06,glow:1}),at(.80,{go:.46,lean:.11,tor:.14,head:-.06,hx:30,hy:-36,ar:.38,ax:56,ay:8,glow:.4}),at(1.08,{go:.1,hy:-12,ar:.05}),at(1.34)]},
 Attack2:{len:1.4,k:[at(0),at(.20,{y:.10,lean:-.05,tor:-.12,head:-.08,ar:-.62,ax:-10,ay:86,glow:.7}),at(.34,{y:.26,lean:-.07,tor:-.14,head:-.10,ar:-.66,ax:-10,ay:96,glow:1}),at(.44,{go:.4,lean:.10,tor:.14,head:-.06,hy:-46,ar:.55,ax:54,ay:-14,glow:1}),at(.82,{go:.36,lean:.08,tor:.12,hy:-40,ar:.48,ax:48,ay:-12,glow:.5}),at(1.08,{go:.1,ar:.05}),at(1.34)]},
 Critical:{len:1.6,k:[at(0,{glow:.8}),at(.15,{hy:-60,tor:.10,ar:.10,glow:1}),at(.32,{y:.72,lean:-.05,tor:-.12,head:-.10,ar:-.60,ay:92,glow:1}),at(.44,{y:.82,lean:-.07,tor:-.14,head:-.12,ar:-.70,ay:100,glow:1}),at(.54,{go:.35,y:.42,lean:.14,tor:.20,head:-.08,ar:.62,ax:66,ay:-6,glow:1}),at(.95,{go:.35,y:.16,lean:.10,tor:.15,ar:.52,ax:58,ay:-6,glow:.6}),at(1.24,{go:.1,hy:-14,ar:.05}),at(1.5)]},
 Finish:{len:2.6,k:[at(0,{glow:.8}),at(.20,{hy:-66,tor:.10,ar:.10,glow:1}),at(.52,{y:.92,lean:-.05,tor:-.10,head:-.12,ar:-.58,ay:92,glow:1}),at(1.04,{y:1.12,lean:-.08,tor:-.15,head:-.16,ar:-.72,ay:104,glow:1}),at(1.26,{go:.3,y:.44,lean:.16,tor:.24,head:-.06,ar:.80,ax:70,ay:-22,glow:1}),at(1.80,{go:.3,y:.05,lean:.10,tor:.16,ar:.60,ax:58,ay:-14,glow:.5}),at(2.5,{ar:.1})]},
 Hit:HIT,Defeat:DEFEAT,
 Victory:{len:2.4,k:[at(0),at(.24,{hy:-40,tor:.08,ar:.2}),at(.55,{y:.30,tor:-.08,head:-.06,ar:-.55,ax:-10,ay:88,glow:.8}),at(1.0,{y:.12,tor:-.07,head:-.05,ar:-.50,ax:-10,ay:80,glow:.6})]}}]
// Joints do not all move at once: hips start a move, weapon and head arrive last.
const SHIFT={hx:.025,hy:.025,lean:.01,ax:-.006,ay:-.006,ar:-.012,head:-.03},FIRM=new Set(['go','y','st','fade','glow','fy','by'])
function pose(clip,t0,out){const k=clip.k,last=k.length-1,slope=(l,r,firm)=>{const calm=l*r<=0?0:2*l*r/(l+r);return firm||Math.abs(l)<1e-6||Math.abs(r)<1e-6?calm:calm*.6+(l+r)*.5*.4}
 for(const n of K){const t=t0+(SHIFT[n]||0);if(t<=k[0][0]){out[n]=k[0][1][n];continue}if(t>=k[last][0]){out[n]=k[last][1][n];continue}
 let i=0;while(t>k[i+1][0])i++;const h=k[i+1][0]-k[i][0],x=(t-k[i][0])/h,a=k[i][1][n],b=k[i+1][1][n],p=k[i-1],q=k[i+2],f=FIRM.has(n),d=(b-a)/h
 const m0=p?slope((a-p[1][n])/(k[i][0]-p[0]),d,f):0,m1=q?slope(d,(q[1][n]-b)/(q[0]-k[i+1][0]),f):0;out[n]=(2*x*x*x-3*x*x+1)*a+(x*x*x-2*x*x+x)*h*m0+(3*x*x-2*x*x*x)*b+(x*x*x-x*x)*h*m1}
 return out}
const FRAG=`varying vec2 v,p;uniform sampler2D map;uniform vec2 px;uniform vec3 tone,aura;uniform float flash,ghost,fade,glow,time,turn,turnX;uniform sampler2D rel;uniform vec3 rim,hue;uniform vec4 key;${NOISE}
 void main(){vec4 c=texture2D(map,v);float n=n2(p*.018+3.)*.62+n2(p*.06)*.38,cut=fade*1.5-.25+(p.y/1536.-.5)*.45*step(.001,fade);float keep=smoothstep(cut-.02,cut+.02,n);
 // Light: sunset from behind catches the outline, lanterns and spells roll over the relief.
 if(ghost<.01){vec3 q=texture2D(rel,v).xyz;vec2 s=(q.xy-.502)*2.*vec2(turnX,1.);vec3 N=normalize(vec3(s.x+turn,s.y,sqrt(max(.05,1.-dot(s,s)))));
 float up=.5+.5*N.y,side=max(0.,dot(N,normalize(vec3(rim.xy,.25))));c.rgb*=mix(vec3(.80,.76,.90),vec3(1.07,1.04,1.02),up*.55+N.z*.45);
 vec2 e=rim.xy*px*vec2(turnX,1.);float edge=c.a-min(texture2D(map,v+e*9.).a,texture2D(map,v+e*4.).a);c.rgb+=c.a*rim.z*(vec3(1.,.62,.42)*edge*.75+vec3(1.,.66,.50)*side*side*.16);
 vec3 L=normalize(vec3(key.xy,.55));c.rgb+=c.rgb*hue*pow(max(0.,dot(N,L)),1.5)*key.z+c.a*hue*pow(max(0.,dot(N,normalize(L+vec3(0.,0.,1.)))),18.)*key.w;}
 c.rgb=mix(c.rgb,vec3(c.a),flash);c.rgb+=aura*1.3*c.a*smoothstep(cut+.10,cut+.01,n)*step(.001,fade);c*=mix(1.,keep,step(.001,fade));
 if(glow>.01&&ghost<.01&&c.a<.98){float g=0.;for(int i=0;i<10;i++){float a=float(i)*.62832;vec2 d=vec2(cos(a),sin(a))*px;g+=texture2D(map,v+d*7.).a*.6+texture2D(map,v+d*15.).a*.4;}g*=.1*glow*(.8+.2*sin(time*22.+p.y*.02))*(1.-fade);c.rgb+=aura*g*(1.-c.a)*.95;c.a+=g*(1.-c.a)*.35;}
 if(ghost>.0){c.rgb=mix(c.rgb,tone*c.a,.72);c*=ghost;}
 gl_FragColor=c;}`
// Stage fighters are a single cut-out. It is laid into the same 1490-tall space as the originals, facing its opponent.
function onePiece(d,img){const k=1490/(img.height-32),w=img.width*k,h=img.height*k,turn=d.face!==(d.side?-1:1),f=(turn?img.width-d.foot:d.foot)*k,b=16*k,face=d.side?-1:1
 return {S:{size:[w,h],body:[0,0,w,h,0,0],turn},R:{face,foot:[f,h-b],waist:[f,h*.46],neck:[f,h*.19],hand:[f,h*.40],cuffs:[[-9e3,-9e3]],tip:[f+face*w*.30,h*.34],hairRoot:[f,h*.12],solo:{h,f},hair:(x,y)=>smooth(h*.24,h*.17,y),
 cloth:(x,y)=>.95*smooth(0,300,Math.abs(x-f)-120)*smooth(h*.34,h*.62,y)*(1-smooth(h*.84,h*.93,y))}}}
// A painting in one piece has no cut limbs. Whatever stands out to either side of the trunk (arms, weapon, wings) swings from
// the shoulders, the lower half strides, loose ends trail, and the trunk turns in depth. sw swing, fw 1 on the opponent's side, lg leg.
function solo(R,x,y){const {h,f,top=0}=R.solo;y-=top;const d=(x-f)*R.face,a=Math.abs(d),low=smooth(h*.60,h*.78,y)*(1-smooth(h*.16,h*.26,a)),up=Math.max(smooth(h*.10,h*.20,y),smooth(h*.14,h*.22,a))
 return {sw:smooth(h*.07,h*.15,a)*up*(1-low),fw:smooth(-h*.03,h*.03,d),lg:smooth(h*.56,h*.92,y)*(1-smooth(h*.16,h*.26,a)),hs:smooth(h*.06,h*.18,a)*(1-smooth(h*.28,h*.42,y))*(d<0?.9:.4)}}
const STILL={br:0,sw:0,tw:0}
// A fighter drawn frame by frame: every pose is one cell of a sheet, all on the same canvas. The mesh covers one cell and d.frames
// says which cell shows when. Standing still it sways like any painting in one piece; during a move the drawn pose is shown as it is.
function framed(d){const F=d.frames,k=1490/F.height,w=F.size[0]*k,h=F.size[1]*k,face=d.side?-1:1,turn=d.face!==face,f=(turn?F.size[0]-F.origin[0]:F.origin[0])*k,g=F.origin[1]*k,H=1490,top=g-H
 return {S:{size:[w,h],body:[0,0,w,h,0,0],turn},R:{face,foot:[f,g],waist:[f,top+H*.46],neck:[f,top+H*.19],hand:[f,top+H*.40],cuffs:[[-9e3,-9e3]],tip:[f+face*H*.22,top+H*.34],hairRoot:[f,top+H*.12],solo:{h:H,f,top},hair:(x,y)=>smooth(H*.24,H*.17,y-top),
 cloth:(x,y)=>.95*smooth(0,300,Math.abs(x-f)-120)*smooth(H*.34,H*.62,y-top)*(1-smooth(H*.84,H*.93,y-top))}}}
const FLAT=()=>{const t=new T.DataTexture(new Uint8Array([128,128,255,255]),1,1);t.needsUpdate=true;return t}
// Which frame of a run is showing at u, a share of the move from 0 to 1; -1 before the first.
const pick=(run,u)=>{let k=-1;for(let j=0;j<run.at.length;j++)if(u>=run.at[j])k=j;return k<0?-1:run.frames[k]}
export class Fighter{
 // flip: -1 mirrors a painting that was drawn facing the other way, so either fighter can stand on either side.
 constructor(scene,i,map,relief,design,flip=1){this.flip=flip
 const F=design&&design.frames||null,one=design&&(F?framed(design):onePiece(design,map.image));this.fr=F;this.rigid=0;this.cell={value:new T.Vector4(0,0,1,1)};if(F)relief=FLAT();const cell=this.cell,grid=F?[F.columns,Math.ceil(F.count/F.columns)]:[1,1],S=one?one.S:SHEET[i],R=one?one.R:RIG[i];if(one)i=design.way==='slash'?0:1;this.i=i;this.one=!!one;this.ph=one?design.foot*.013+design.side*2.1:0;this.r=R;this.s=R.face;this.p={...Z};this.q={...Z};this.lag=[0,0,0,0];this.trail=[];this.last=null;this.warp=0
 const pos=[],uv=[],idx=[];this.v=[]
 // Bent sleeves first, body behind them, the rigid weapon with both fists on top.
 for(const [part,nx,ny] of one?[['body',30,44]]:[['body',30,44],['arm',14,10],['tool',10,14]]){const [x0,y0,x1,y1,sx,sy]=S[part],o=this.v.length,m=one?0:part==='body'?18:3
 for(let b=0;b<=ny;b++)for(let a=0;a<=nx;a++){const x=x0-m+(x1-x0+2*m)*a/nx,y=y0-m+(y1-y0+2*m)*b/ny;pos.push(0,0,0);uv.push(S.turn?1-(x-x0+sx)/S.size[0]:(x-x0+sx)/S.size[0],1-(y-y0+sy)/S.size[1])
 const near=Math.min(...R.cuffs.map(c=>Math.hypot(x-c[0],y-c[1]))),arm=part==='tool'?1:part==='arm'?smooth(18,92,near):0,hair=part==='body'?R.hair(x,y):0,yy=y+(R.hand[1]-y)*arm
 const head=part==='body'?Math.max(hair,1-smooth(R.neck[1]-45,R.neck[1]+45,y)):0
 this.v.push({x,y,arm,head,tor:Math.max(hair,1-smooth(R.waist[1]-175,R.waist[1]+175,yy)),hip:1-smooth(R.waist[1]+90,R.foot[1]-150,yy),
 hs:part==='body'?head*Math.pow(sat((Math.hypot(x-R.hairRoot[0],y-R.hairRoot[1])-130)/430),1.25)*sat(((R.hairRoot[0]-x)*R.face+40)/160):0,cs:part==='body'?R.cloth(x,y)*(1-hair):0,...(R.legs&&part==='body'?{side:x>515?0:1,leg:smooth(862,965,y)*(1-smooth(20,110,Math.abs(x-515)-(150+Math.max(0,y-900)*.30))*(1-smooth(1130,1210,y))),knee:smooth(1035,1155,y),ankle:smooth(1365,1440,y)}:{}),...(one&&part==='body'?solo(R,x,y):{})})}
 // Volume: the trunk bulges towards the viewer, hair and hems fall back, arms and weapon are carried in front.
 for(let k=o;k<this.v.length;k++){const w=this.v[k],c=R.waist[0]+(R.neck[0]-R.waist[0])*sat((R.waist[1]-w.y)/(R.waist[1]-R.neck[1]));w.z=part==='body'?.34*Math.sqrt(Math.max(0,1-((w.x-c)/330)**2))-.42*w.hs-.34*w.cs-(w.leg?(w.side?.16:-.10)*w.leg:0):part==='arm'?.40:.50}
 for(let b=0;b<ny;b++)for(let a=0;a<nx;a++){const n=o+b*(nx+1)+a;idx.push(n,n+nx+1,n+1,n+1,n+nx+1,n+nx+2)}}
 const uvs=new T.Float32BufferAttribute(uv,2),src=new T.Float32BufferAttribute(this.v.flatMap(v=>[v.x,v.y]),2),make=(order,ghost)=>{const g=new T.BufferGeometry(),b=new T.BufferAttribute(new Float32Array(pos),3);b.setUsage(T.DynamicDrawUsage);g.setAttribute('position',b);g.setAttribute('uv',uvs);g.setAttribute('src',src);g.setIndex(idx)
 const m=new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,premultipliedAlpha:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,uniforms:{map:{value:map},cell,px:{value:new T.Vector2(1/S.size[0]/grid[0],1/S.size[1]/grid[1])},tone:{value:one?new T.Color(design.c1):new T.Color(...(i?[.42,.30,1]:[1,.32,.58]))},aura:{value:one?new T.Color(design.c2):new T.Color(...(i?[.55,.45,1]:[1,.42,.66]))},turnX:{value:(S.turn?-1:1)*flip},rel:{value:relief},rim:{value:new T.Vector3()},key:{value:new T.Vector4(0,0,0,0)},hue:{value:new T.Color(1,.72,.45)},turn:{value:0},flash:{value:0},ghost:{value:ghost},fade:{value:0},glow:{value:0},time:{value:0}},vertexShader:'attribute vec2 src;varying vec2 v,p;uniform vec4 cell;void main(){v=uv*cell.zw+cell.xy;p=src;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:FRAG}),o=new T.Mesh(g,m);o.frustumCulled=false;o.renderOrder=order;return o}
 this.root=new T.Group();scene.add(this.root);this.body=make(2,0);this.ghosts=[.42,.28,.16].map(a=>make(0,a));this.root.add(this.body);
 // A shadow is the same figure laid on the ground, away from the sunset.
 const sm=new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,uniforms:{map:{value:map},cell,px:{value:new T.Vector2(1/S.size[0]/grid[0],1/S.size[1]/grid[1])},a:{value:0},dir:{value:new T.Vector2(.2*flip,.42)}},vertexShader:'varying vec2 v;varying float h;uniform vec2 dir;uniform vec4 cell;void main(){v=uv*cell.zw+cell.xy;h=max(0.,position.y);vec4 w=modelMatrix*vec4(position.x+h*dir.x,0.,h*dir.y,1.);w.y=.012;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'varying vec2 v;varying float h;uniform sampler2D map;uniform vec2 px;uniform float a;void main(){float s=0.,r=3.+h*7.;for(int i=0;i<8;i++){float t=float(i)*.785;s+=texture2D(map,v+vec2(cos(t),sin(t))*px*r*(mod(float(i),2.)*.6+.4)).a;}gl_FragColor=vec4(.13,.04,.20,s*.125*a*smoothstep(5.2,.3,h));}'});this.shadow=new T.Mesh(this.body.geometry,sm);this.shadow.frustumCulled=false;this.shadow.renderOrder=-5;this.root.add(this.shadow);this.ghosts.forEach(g=>{g.visible=false;scene.add(g)})}
 // name: clip, t: its time, hurt: time into a hit laid over it, or null.
 set(name,t,hurt,time,dt){
 const p=this.p,c=CLIP[this.i][name];c?pose(c,t,p):Object.assign(p,Z);const h=this.h??={...Z};if(hurt!=null&&name!=='Defeat'){
 // Repeated blows overlap, so the reaction eases from one to the next.
 pose(CLIP[this.i].Hit,hurt,this.q);const e=1-Math.exp(-dt*55);for(const k of K){h[k]+=(this.q[k]-h[k])*e;p[k]+=h[k]*(c?.6:1)}}else Object.assign(h,Z)
 const L=this.calm=(this.calm??1)+((c?.45:1)-(this.calm??1))*(1-Math.exp(-dt*6));p.tor+=.014*sin(time*2.0+this.i)*L;p.head+=.018*sin(time*1.3+this.i*2)*L;p.hy+=(5*sin(time*2.0+this.i)-5)*L;p.ar+=.022*sin(time*2.0+1.1+this.i)*L;p.ay+=4*sin(time*2.0+.6+this.i)*L;if(this.one){const f=this.ph;p.head+=.04*sin(time*.9+f)*L;p.hy+=(9*sin(time*1.7+f)-9)*L;p.hx+=11*sin(time*.8+f)*L;p.lean+=.012*sin(time*.8+f+.5)*L}
 // Weight drifts from foot to foot, with the shoulders answering.
 const w=sin(time*.95+this.i*1.7)*L;p.hx+=8*w;p.lean-=.006*w;p.tor+=.010*sin(time*.95+this.i*1.7-.7)*L
 // A new clip starts from wherever the body is: the gap closes over a quarter second instead of snapping.
 const o=this.off??={...Z},was=this.was;if(was&&(name!==this.clip||t<this.clock-.2)){for(const k of K)o[k]=k==='go'||k==='fade'||k==='glow'?0:was[k]-p[k];this.age=0;this.fresh=true}this.clip=name;this.clock=t
 this.age=(this.age??1)+dt;const e=1-smooth(0,.28,this.age);if(e>0)for(const k of K)p[k]+=o[k]*e;this.was=Object.assign(was||{},p)
 if(this.one){const g=this.g??={},f=this.ph;g.br=sin(time*1.7+f);g.sw=p.ar*.45+.13*sin(time*1.3+f+1)*L;g.tw=p.ar*.32+p.tor*.5+.30*sin(time*.62+f)*L;p.glow=Math.max(p.glow,(.34+.2*sin(time*2.3+f))*L)}
 if(this.fr){const F=this.fr,run=name==='Attack'?F.attack:name==='Attack2'?F.skill||F.attack:name==='Critical'||name==='Finish'?F.ultimate||F.skill||F.attack:null;let n=-1
 if(run)n=pick(run,t/c.len);else if(name==='Victory')n=t>.3?F.cheer:-1;else if(name==='Defeat')n=t>.1?F.down:-1
 if(F.hit&&hurt!=null&&name!=='Defeat'&&hurt>=.57){const k=pick(F.hit,(hurt-.57)/.73);if(k>=0)n=k}
 // The drawn pose replaces the sway at once; the sway comes back gently when the move is over.
 const on=n>=0&&n!==F.stand?1:0;this.rigid=on?1:this.rigid*Math.exp(-dt*9);if(n<0)n=F.stand
 const cols=F.columns,rows=Math.ceil(F.count/cols);this.cell.value.set((n%cols)/cols,1-(Math.floor(n/cols)+1)/rows,1/cols,1/rows)}
 this.time=time;this.legs=this.r.legs?.map(l=>this.leg(l));this.flash=hurt!=null?.85*sat(1-Math.abs(hurt-.59)/.05):0;return this}
 leg(l){
 const {p,s,r}=this,f=l.side>0,rot=(x,y,a,ox,oy)=>{const c=cos(a*s),d=sin(a*s);return [ox+(x-ox)*c-(y-oy)*d,oy+(x-ox)*d+(y-oy)*c]},air=sat(p.y/.3)*.6
 const H=rot(l.hip[0]+p.hx*s,l.hip[1]-p.hy,p.lean,...r.foot);let F=rot(l.foot[0]+(f?p.fx:p.bx)*s,l.foot[1]-(f?p.fy:p.by),p.lean*air,...r.foot)
 const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),a=dist(l.hip,l.knee),b=dist(l.knee,l.foot),n=dist(H,F),k=Math.max(1,n/((a+b)*.999)),A=a*k,B=b*k,m=Math.max(Math.abs(A-B)+1,n),q=(A*A+m*m-B*B)/(2*A*m),u=[(F[0]-H[0])/n,(F[1]-H[1])/n],w=Math.sqrt(Math.max(0,1-q*q))*(f?1:2*smooth(50,130,p.by)-1)
 // The front knee points at the opponent. The back knee opens outwards as painted and only tucks under when that foot is lifted.
 const N=[H[0]+A*(u[0]*q+u[1]*w*s),H[1]+A*(u[1]*q-u[0]*w*s)]
 const ang=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]),wrap=x=>Math.atan2(sin(x),cos(x));return {H,N,F,kt:dist(H,N)/a,kn:dist(N,F)/b,t:wrap(ang(H,N)-ang(l.hip,l.knee)),n:wrap(ang(N,F)-ang(l.knee,l.foot)),f:(f?p.fr:p.br)*s}}
 // Painting pixels to local units, with x towards the viewer's right and the feet at the origin.
 warpPoint(v,out,n){
 const {p,r,s,time:t,lag:l}=this,g=this.g||STILL,o=r.solo;let x=v.x,y=v.y,X,Y,c,d,zt=0
 const turn=(ox,oy,a)=>{c=cos(a*s);d=sin(a*s);X=x-ox;Y=y-oy;x=ox+X*c-Y*d;y=oy+X*d+Y*c}
 if(v.arm){const w=v.arm;turn(r.hand[0],r.hand[1],p.ar*w);x+=p.ax*s*w;y-=p.ay*w}
 if(v.sw){const near=v.fw>.5;turn(o.f+(near?s:-s)*o.h*.06,(o.top||0)+o.h*.21,g.sw*(near?1:.3)*v.sw)}
 if(v.hs){const w=v.hs,f=t*2.5-w*4.6;y+=w*(30*sin(f)+12*sin(f*1.9+v.y*.012))+w*l[1]*150;x+=w*9*sin(f*.8+1)-w*l[0]*230}
 if(v.cs){const w=v.cs,f=t*2.1-w*3.4+v.x*.004;y+=w*(17*sin(f)+7*sin(f*2.1))+w*l[3]*120;x+=w*(15*sin(f*.9+.7))-w*l[2]*190}
 if(v.head)turn(r.neck[0],r.neck[1],p.head*v.head)
 if(v.tor)turn(r.waist[0],r.waist[1],p.tor*v.tor)
 x+=p.hx*s*v.hip;y-=p.hy*v.hip
 if(o){const b=g.br*v.tor,a=g.tw*v.tor,D=(x-o.f-p.hx*s*v.hip)*s,Z=(v.z||0)/UNIT;y-=13*b;x+=(x-o.f)*.028*b
 if(v.lg){const k=v.lg*.45,w=v.fw;x+=(p.fx*w+p.bx*(1-w))*s*k;y-=(p.fy*w+p.by*(1-w))*k}
 if(a){c=cos(a);d=sin(a);x+=s*(D*(c-1)+Z*d);zt=Z*UNIT*(c-1)-D*d*UNIT}}
 if(p.st){const m=r.waist;x=m[0]+(x-m[0])*(1+p.st);y=r.foot[1]+(y-r.foot[1])*(1-p.st*.45)}
 turn(r.foot[0],r.foot[1],p.lean)
 if(v.leg){const l=this.r.legs[v.side],g=this.legs[v.side],to=(a,b,t,k)=>{const c=cos(t)*k,d=sin(t)*k,x=v.x-a[0],y=v.y-a[1];return [b[0]+x*c-y*d,b[1]+x*d+y*c]},T=to(l.hip,g.H,g.t,g.kt),S=to(l.knee,g.N,g.n,g.kn),B=to(l.foot,g.F,g.f,1),k=v.knee,q=v.ankle,m=v.leg;for(let i=0;i<2;i++)T[i]+=(S[i]-T[i])*k+(B[i]-S[i])*k*q;x+=(T[0]-x)*m;y+=(T[1]-y)*m}
 if(this.fr){const k=this.rigid;x+=(v.x-x)*k;y+=(v.y-y)*k;out[n]=(x-r.foot[0])*UNIT;out[n+1]=(r.foot[1]-y)*UNIT+p.y*(1-k);out[n+2]=(v.z||0)*(1-k)+zt*(1-k);return}
 out[n]=(x-r.foot[0])*UNIT;out[n+1]=(r.foot[1]-y)*UNIT+p.y;out[n+2]=(v.z||0)+zt}
 // x: stage position, z: size, yaw: how far the card turns to face the camera.
 place(x,z,yaw,dt,lite){
 // Cut short mid-dash, the body glides home; a finisher's long run is hidden by a camera cut instead.
 if(this.fresh){const d=(this.spot??x)-x;this.slip=Math.abs(d)<4?d:0;this.fresh=false}x+=(this.slip||0)*(1-smooth(0,.34,this.age));this.spot=x
 const R=this.root,s=this.s,p=this.p,y=p.y,now=[x/z,y+p.lean*1.6,p.tor+p.lean],a=this.last||now,h=Math.max(dt,.008),jump=Math.abs(now[0]-a[0])>2.4&&!p.st,vx=jump?0:this.flip*(now[0]-a[0])/h,vy=(now[1]-a[1])/h;this.last=now
 // Hair and cloth trail the body on two damped springs.
 const goal=[sat(Math.abs(vx)/14)*Math.sign(vx),Math.max(-1,Math.min(1,vy/9))];this.vel??=[0,0,0,0];const n=Math.max(1,Math.ceil(dt/.008)),e=dt/n;for(let q=0;q<n;q++)for(let k=0;k<4;k++){const stiff=k<2?120:190,g=goal[k&1];this.vel[k]+=(stiff*(g-this.lag[k])-(k<2?9:14)*this.vel[k])*e;this.lag[k]+=this.vel[k]*e}
 const arr=this.body.geometry.attributes.position.array;for(let k=0;k<this.v.length;k++)this.warpPoint(this.v[k],arr,k*3);this.body.geometry.attributes.position.needsUpdate=true
 R.position.set(x,0,0);R.rotation.y=yaw;R.scale.set(z*this.flip,z,z);const u=this.body.material.uniforms;u.flash.value=this.flash;u.fade.value=sat(p.fade);u.glow.value=lite?0:sat(p.glow);u.turn.value=-sin(yaw)*.0+(yaw-(this.view||0))*.9;this.shadow.material.uniforms.a.value=.72*(1-sat(p.fade*1.4))*(1-.45*sat(y/1.4));u.time.value=this.time
 // Echoes of the last moments show only during fast moves.
 const speed=Math.hypot(vx,vy)+Math.abs(p.ar-(this.ar??p.ar))/h*.55;this.ar=p.ar;this.swing=(this.swing||0)*.55+(Math.abs(p.ar-(this.arOld??p.ar))/h)*.45;this.arOld=p.ar;this.warp=Math.max(this.warp-dt*5,lite||this.fr||p.fade>.01?0:sat((speed-3.2)/6));this.wait=(this.wait||0)+dt
 if(this.wait>.024){this.wait=0;this.trail.unshift({a:arr.slice(),x});this.trail.length=Math.min(this.trail.length,4)}
 this.ghosts.forEach((g,k)=>{const o=this.trail[k+1];g.visible=R.visible&&!!o&&this.warp>.02;if(!g.visible)return;g.geometry.attributes.position.array.set(o.a);g.geometry.attributes.position.needsUpdate=true;g.position.set(o.x,0,0);g.rotation.y=yaw;g.scale.set(z*this.flip,z,z);g.material.uniforms.ghost.value=[.42,.28,.16][k]*this.warp})
 return {x,ground:(1-.45*sat(y/1.4))*(1-sat(p.fade*1.3))}}
 front(on){this.body.renderOrder=on?3:2}
 // Where the blade was at time t of a clip, for the arc it leaves in the air.
 blade(name,t,out,n,x,travel,z){const keep=this.p,b=this.b2??=new Float32Array(3),q=this.p2??={...Z};pose(CLIP[this.i][name],t,q);this.p=q;const v={arm:1,tor:1-smooth(this.r.waist[1]-175,this.r.waist[1]+175,this.r.hand[1]),hip:1}
 for(let j=0;j<2;j++){v.x=j?938:760;v.y=j?158:410;this.warpPoint(v,b,0);out[n+j*3]=x+q.go*travel+b[0]*z;out[n+j*3+1]=b[1]*z;out[n+j*3+2]=2.6}this.p=keep;return q.ar}
 // World position of the crystal or the blade tip.
 tip(out){const b=this.b??=new Float32Array(3);this.warpPoint({x:this.r.tip[0],y:this.r.tip[1],arm:1,tor:1-smooth(this.r.waist[1]-175,this.r.waist[1]+175,this.r.hand[1]),hip:1},b,0);return out.fromArray(b).multiply(this.root.scale).applyAxisAngle(new T.Vector3(0,1,0),this.root.rotation.y).add(this.root.position)}
}
