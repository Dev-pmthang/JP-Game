// Small maths shared by the arena modules.
export const pi=Math.PI,sin=Math.sin,cos=Math.cos
export const sat=x=>x<0?0:x>1?1:x,smooth=(a,b,x)=>{x=sat((x-a)/(b-a));return x*x*(3-2*x)}
