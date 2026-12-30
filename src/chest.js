// The chest: his own head as a strongbox. The lid has his eyes, the front has his louvres, and he bites the light
// back until he opens. One small fragment shader, drawn in large pixels like every other scene here.
const VS = "#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}";
const FS = `#version 300 es
precision highp float;
uniform vec2 uRes,uLook; uniform float uT,uOpen,uShake,uCharge,uBurst,uDrop,uRich; uniform vec3 uGlow;
out vec4 o;
const vec3 NAVY=vec3(0.02,0.035,0.10),BLUE=vec3(0.15,0.32,0.80),DEEP=vec3(0.07,0.13,0.40),IVORY=vec3(0.97,0.94,0.87),GOLD=vec3(1.0,0.80,0.16);
float bayer(vec2 f){const float b[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);return (b[int(mod(f.x,4.0))+int(mod(f.y,4.0))*4]+0.5)/16.0;}
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.0))+min(max(q.x,max(q.y,q.z)),0.0)-r;}
vec2 near2(vec2 a,vec2 b){return a.x<b.x?a:b;}
const float L=1.42,R=0.92;                                   // half its length, and the depth of box and lid
vec3 place(vec3 p){p.y-=uDrop; p.xz=rot(0.42*uLook.x+0.10*sin(uT*0.6)+0.02*uShake*sin(uT*61.0))*p.xz; p.xy=rot(uShake*0.05*sin(uT*47.0))*p.xy; p.y-=0.05*uShake*abs(sin(uT*39.0)); return p;}
vec3 lid(vec3 p){vec3 q=p-vec3(0.0,0.10,-R); q.yz=rot(-uOpen*1.95)*q.yz; q.z-=R; return q;}
float barrel(vec3 q,float r){ float d=max(dot(abs(q.yz),vec2(0.7071)),max(abs(q.y),abs(q.z))); d=max(d,max(dot(abs(q.yz),vec2(0.924,0.383)),dot(abs(q.yz),vec2(0.383,0.924)))); return d*0.98-r; }
vec2 map(vec3 p){
  p=place(p); vec2 r; float ax=abs(p.x);
  // the box
  vec3 b=p-vec3(0.0,-0.52,0.0);
  float tub=max(box(b,vec3(L,0.62,R),0.07),-box(b-vec3(0.0,0.30,0.0),vec3(L-0.13,0.62,R-0.13),0.03));
  r=vec2(tub,1.0);
  float strap=max(abs(ax-1.02)-0.11,box(b,vec3(L+0.2,0.66,R+0.045),0.07)); strap=max(strap,-box(b-vec3(0.0,0.34,0.0),vec3(L,0.60,R-0.10),0.0));
  r=near2(r,vec2(strap,3.0));
  r=near2(r,vec2(box(b-vec3(0.0,0.53,0.0),vec3(L+0.05,0.09,R+0.05),0.03),3.0)); if(r.y==3.0) r.x=max(r.x,-box(b-vec3(0.0,0.53,0.0),vec3(L-0.12,0.4,R-0.12),0.0));
  r=near2(r,vec2(box(vec3(p.x,b.y+0.02,p.z-R),vec3(0.72,0.36,0.05),0.02),4.0));            // his mouth, behind bars
  r=near2(r,vec2(box(vec3(p.x,b.y+0.02-round(clamp((b.y+0.02)/0.17,-1.6,1.6))*0.17,p.z-R-0.05),vec3(0.66,0.045,0.05),0.02),2.0));
  r=near2(r,vec2(box(vec3(ax-L+0.05,b.y+0.55,abs(p.z)-R+0.08),vec3(0.17,0.13,0.17),0.03),3.0));
  // the lid
  vec3 q=lid(p); float lx=abs(q.x);
  float shell=max(max(barrel(q,R),-q.y),lx-L); shell=max(shell,-max(max(barrel(q,R-0.13),-q.y-0.2),lx-L+0.13));
  r=near2(r,vec2(shell,5.0));
  float hoop=max(max(max(barrel(q,R+0.05),-barrel(q,R-0.06)),-q.y),min(abs(lx-1.02)-0.11,abs(lx-L+0.02)-0.05)); hoop=max(hoop,lx-L-0.05);
  r=near2(r,vec2(hoop,3.0));
  r=near2(r,vec2(max(max(max(max(barrel(q,R+0.05),-barrel(q,R-0.10)),-q.y),q.y-0.13),lx-L-0.05),3.0));
  // two eyes, each its own kind
  vec3 n=vec3(0.0,0.5,0.866), w=q-vec3(-0.46,0.0,0.0); float dep=dot(w,n)-R; vec3 f=w-n*dot(w,n); float rad=length(f);
  r=near2(r,vec2(max(rad-0.33,abs(dep-0.02)-0.09),6.0));
  w=q-vec3(0.46,0.0,0.0); dep=dot(w,n)-R; f=w-n*dot(w,n); float v=dot(f,vec3(0.0,0.866,-0.5));
  r=near2(r,vec2(max(max(abs(f.x)-0.36,abs(v+0.10*f.x)-0.15),abs(dep-0.02)-0.07),7.0));
  // a hand that holds it shut
  r=near2(r,vec2(box(q-vec3(0.0,0.03,R+0.06),vec3(0.13,0.20,0.07),0.03),3.0));
  return r;
}
void main(){
  float d1=bayer(gl_FragCoord.xy); vec2 p=(gl_FragCoord.xy*2.0-uRes)/uRes.y; float wide=uRes.x/uRes.y; if(wide<1.15) p*=1.15/wide;
  vec2 kick=uShake*0.012*vec2(sin(uT*53.0),cos(uT*41.0)); p+=kick; p.y+=0.30;
  vec3 ro=vec3(uLook.x*0.25,1.55+uLook.y*0.25,6.4), to=vec3(0.0,0.20,0.0), w=normalize(to-ro), u=normalize(cross(w,vec3(0,1,0))), v=cross(u,w), rd=normalize(w*2.25+u*p.x+v*p.y);
  vec4 c=vec4(0.0); float t=3.6; vec2 h=vec2(1.0,0.0); bool hit=false; float edge=9.0;
  for(int i=0;i<78;i++){ h=map(ro+rd*t); edge=min(edge,h.x/t); if(h.x<0.0016*t){hit=true;break;} t+=h.x*0.82; if(t>10.0) break; }
  float heat=max(uCharge*0.55,uOpen), beat=0.8+0.2*sin(uT*(3.0+uCharge*22.0)); vec3 lamp=mix(GOLD,uGlow,clamp(uCharge*1.6+uOpen,0.0,1.0));
  // the light that comes out of him: rays, in hard steps
  vec2 a=p-vec2(uLook.x*0.02,-0.02+uDrop*0.33); float ang=atan(a.x,a.y+0.35), len=length(a+vec2(0.0,0.35));
  float ray=0.55+0.45*sin(ang*17.0+uT*0.9+3.0*sin(ang*5.0-uT*0.5)); float cone=smoothstep(1.05+0.35*uRich,0.10,abs(ang)*(1.5-0.55*uRich));
  float beam=heat*uOpen*cone*ray*smoothstep(2.9+uRich,0.2,len)*step(-0.05,a.y);
  float ring=uCharge*(1.0-uOpen)*smoothstep(1.5,0.35,length(a*vec2(0.75,1.0)))*0.55*beat;
  float lum=floor(clamp(beam*1.25+ring,0.0,1.0)*5.0+d1)/5.0;
  if(lum>0.0) c=vec4(mix(lamp*0.55,mix(lamp,vec3(1.0),0.35),lum),step(d1,lum*1.15));
  // the floor it stands on
  float tf=(-1.16-ro.y)/rd.y; if(tf>0.0&&!hit){ vec3 g=ro+rd*tf; float rr=length(g.xz*vec2(0.62,0.95)); if(rr<1.62){ vec2 k=g.xz*1.7, z=abs(fract(k-0.5)-0.5)/fwidth(k); float line=1.0-min(min(z.x,z.y),1.0), sh=smoothstep(1.35,0.85,rr/max(1.0-uDrop*0.35,0.3)); vec3 fl=mix(DEEP*0.75,BLUE,line*0.55)*(1.0-0.75*sh)+lamp*heat*0.45*smoothstep(1.6,0.2,rr); fl=floor(fl*8.0+d1)/8.0; if(rr>1.54) fl=GOLD*0.85; c=vec4(fl,1.0); } }
  if(hit){
    vec3 s=ro+rd*t; vec2 e=vec2(0.004,0.0);
    vec3 n=normalize(vec3(map(s+e.xyy).x-map(s-e.xyy).x,map(s+e.yxy).x-map(s-e.yxy).x,map(s+e.yyx).x-map(s-e.yyx).x));
    vec3 q=place(s), k=lid(q); vec3 sun=normalize(vec3(-0.5,0.75,0.65));
    float ao=clamp(map(s+n*0.16).x/0.16,0.0,1.0), lit=clamp(dot(n,sun)*0.55+0.45,0.0,1.0)*mix(0.4,1.0,ao), sp=pow(max(dot(reflect(rd,n),sun),0.0),18.0);
    float side=step(0.10*tanh(6.0*(h.y>=5.0?k.y-0.35:q.y+0.5)),q.x); vec3 m=mix(IVORY,BLUE,side); float glow=0.0;
    if(h.y==3.0) m=GOLD; if(h.y==4.0) m=NAVY; if(h.y==2.0) m=mix(IVORY*0.8,GOLD,0.35);
    if((h.y==1.0||h.y==5.0)&&abs(q.x-0.10*tanh(6.0*(h.y>=5.0?k.y-0.35:q.y+0.5)))<0.035) glow=1.0;     // the seam between his halves
    vec3 inb=q-vec3(0.0,-0.52,0.0); bool in1=(h.y==1.0&&(abs(inb.x)<L-0.10&&abs(inb.z)<R-0.10))||(h.y==5.0&&dot(k.yz,k.yz)<(R-0.08)*(R-0.08)&&abs(k.x)<L-0.1);
    if(in1){ m=DEEP; }
    vec3 nn=vec3(0.0,0.5,0.866);
    if(h.y==6.0){ vec3 f=k-vec3(-0.46,0.0,0.0); f-=nn*dot(f,nn); vec2 g=vec2(f.x,dot(f,vec3(0.0,0.866,-0.5))); float rr=length(g); m=rr>0.27?GOLD:NAVY; vec2 eye=uLook*0.07; if(rr<0.25&&length(g-eye)<0.155+0.05*uCharge*beat) glow=1.0; if(length(g-eye*1.3)<0.055*(1.0-uCharge)) {glow=0.0;m=NAVY;} }
    if(h.y==7.0){ vec3 f=k-vec3(0.46,0.0,0.0); f-=nn*dot(f,nn); vec2 g=vec2(f.x,dot(f,vec3(0.0,0.866,-0.5))+0.10*f.x); m=NAVY; if(abs(g.x)<0.30&&abs(g.y)<0.075+0.03*uCharge) glow=1.0; if(abs(g.x-uLook.x*0.12)<0.025&&uCharge<0.4) {glow=0.0;m=NAVY;} }
    if(h.y==4.0&&heat>0.02) { m=mix(NAVY,lamp,heat*0.9); lit=max(lit,heat); }
    float band=floor(lit*5.0+d1*0.95)/5.0; vec3 r=m*mix(vec3(0.16,0.18,0.34),vec3(1.06),band)+step(0.55,sp+d1*0.2)*0.35;
    if(in1) r=mix(r,mix(lamp,vec3(1.0),0.45),uOpen*0.92);
    r+=lamp*uOpen*0.40*max(dot(n,normalize(vec3(0.0,0.35,0.2)-q)),0.0)*step(0.2,q.y+0.6);
    if(glow>0.5) r=mix(lamp,vec3(1.0),0.25*uCharge)*beat;
    if(-dot(n,rd)<0.16&&!in1) r=NAVY;
    c=vec4(r,1.0);
  }else if(edge<0.0045&&c.a<0.5) c=vec4(NAVY,1.0);
  // sparks, thrown once
  if(uBurst<1.9){ float N=18.0+26.0*uRich; for(float i=0.0;i<44.0;i++){ if(i>=N) break; float a1=(h1(i+3.0)-0.5)*2.5, sp=1.5+1.9*h1(i*1.7), g=uBurst*(0.8+0.4*h1(i+9.0)); vec2 q=vec2(sin(a1),cos(a1))*sp*g-vec2(0.0,1.9*g*g)+vec2((h1(i*3.1)-0.5)*1.2,-0.02); vec2 z=abs(p-q); float sz=0.024*(1.0-uBurst/1.9)+0.006; if(max(z.x,z.y)<sz||(uRich>0.5&&min(z.x,z.y)<0.006&&max(z.x,z.y)<sz*2.6)) c=vec4(mix(lamp,vec3(1.0),step(0.6,h1(i*5.0+floor(uT*12.0)))),1.0); } }
  if(uBurst<0.12) c=vec4(mix(vec3(1.0),uGlow,uBurst*6.0),step(d1,1.0-uBurst*7.0)+c.a);
  c.rgb=floor(clamp(c.rgb,0.0,1.0)*11.0+d1)/11.0; float al=step(0.5,c.a); o=vec4(c.rgb*al,al);
}`;
const NAMES = ["uRes", "uLook", "uT", "uOpen", "uShake", "uCharge", "uBurst", "uDrop", "uRich", "uGlow"];
export const LIGHT = [[0.80, 0.86, 0.94], [0.38, 0.72, 0.96], [0.35, 0.55, 1.0], [1.0, 0.72, 0.10], [1.0, 0.86, 0.30]]; // by tier
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The chest on a canvas. Without WebGL 2 the calls still work and simply show nothing. */
export function chest(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true, depth: false, powerPreference: "low-power" });
  const now = { open: 0, shake: 0, charge: 0, drop: 0, rich: 0 }, goal = { ...now }, speed = { open: 9, shake: 10, charge: 5, drop: 7, rich: 9 };
  let glow = LIGHT[0], burst = -99, U = null, timer = 0, last = 0, look = [0, 0], want = [0, 0], shown = true;
  const start = () => {
    const prog = gl.createProgram(), parts = [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); return s; });
    gl.linkProgram(prog);
    const ext = gl.getExtension("KHR_parallel_shader_compile"), check = () => {
      if (gl.isContextLost()) return;
      if (ext && !gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR)) { setTimeout(check, 30); return; }
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn("Chest failed", parts.map((s) => gl.getShaderInfoLog(s)).join("\n"), gl.getProgramInfoLog(prog)); return; }
      gl.useProgram(prog);
      U = Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(prog, n)]));
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, "a");
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      size();
      canvas.dataset.ready = "1";
      wake();
    };
    check();
  };
  const size = () => { const k = Math.max(2, Math.round(canvas.clientWidth / 300)); canvas.width = Math.max(2, Math.round(canvas.clientWidth / k)); canvas.height = Math.max(2, Math.round(canvas.clientHeight / k)); gl.viewport(0, 0, canvas.width, canvas.height); };
  const tick = (t) => {
    timer = 0;
    if (!U || document.hidden || !shown) return;
    const gap = t - last;
    if (gap >= 30) {
      const dt = Math.min(0.1, gap / 1000); last = t;
      for (const k in now) now[k] += (goal[k] - now[k]) * Math.min(1, dt * speed[k]);
      look = look.map((v, i) => v + (want[i] - v) * 0.14);
      const s = calm.matches ? 4 : (t / 1000) % 1000;
      gl.uniform2f(U.uRes, canvas.width, canvas.height); gl.uniform2f(U.uLook, ...look); gl.uniform1f(U.uT, s);
      gl.uniform1f(U.uOpen, now.open); gl.uniform1f(U.uShake, calm.matches ? 0 : now.shake); gl.uniform1f(U.uCharge, now.charge); gl.uniform1f(U.uDrop, now.drop); gl.uniform1f(U.uRich, now.rich);
      gl.uniform1f(U.uBurst, calm.matches ? 99 : t / 1000 - burst); gl.uniform3fv(U.uGlow, glow);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    timer = requestAnimationFrame(tick);
  };
  const wake = () => { if (!timer && U) timer = requestAnimationFrame(tick); };
  if (gl) {
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); U = null; });
    canvas.addEventListener("webglcontextrestored", start);
    new ResizeObserver(() => { if (U) size(); }).observe(canvas);
    new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (shown) wake(); }).observe(canvas);
    document.addEventListener("visibilitychange", wake);
    addEventListener("pointermove", (e) => { const b = canvas.getBoundingClientRect(); want = [Math.max(-1, Math.min(1, (e.clientX - b.left - b.width / 2) / b.width)), Math.max(-1, Math.min(1, (b.top + b.height / 2 - e.clientY) / b.height))]; }, { passive: true });
    start();
  }
  return {
    /** He holds it in: the better the card, the longer. */
    async charge(tier) { glow = LIGHT[tier]; goal.rich = tier / 4; goal.charge = 1; goal.shake = 0.35 + tier * 0.2; await sleep(calm.matches ? 200 : [620, 720, 950, 1500, 2300][tier]); },
    /** The lid flies open. */
    async burst() { burst = performance.now() / 1000; goal.open = 1; goal.shake = 0; speed.open = 16; await sleep(calm.matches ? 100 : 260); },
    async shut() { speed.open = 9; goal.open = 0; goal.charge = 0; goal.rich = 0; await sleep(calm.matches ? 60 : 300); },
    /** A new one falls from above. */
    async fall() { now.open = goal.open = 0; now.charge = goal.charge = 0; now.shake = goal.shake = 0; now.drop = calm.matches ? 0 : 3.4; goal.drop = 0; await sleep(calm.matches ? 60 : 420); if (!calm.matches) { now.shake = 0.8; } },
    nudge() { now.shake = 0.7; },
  };
}
