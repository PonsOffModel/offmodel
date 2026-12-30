// The scene: one elastic sheet of glass (a grid mesh). Everything lives on it —
// the sigmoid landscape, the headline, the cracks, and the head that pushes through.
// Raw WebGL2, rendered at a third of the resolution and dithered for the 16-bit look.

const PIX = (w) => (w < 700 ? 2 : 3); // CSS pixels per rendered pixel; finer on phones, or the headline closes up
const NX = 240;
const NY = 150;
const EXT = 1.3; // the sheet is larger than the screen so its edges never show
export const CAM = 3; // camera distance; the plane z=0 maps 1:1 to the screen

// Colours at the three points of the curve: cold (0), lucid (.5), saturated (1).
const PALETTES = [
  { top: "#06262b", low: "#4fae9f", far: "#2c7a78", near: "#04161a", acc: "#d8ff5a", hl: "#e2f2e8", hd: "#1f5058" },
  { top: "#0f3486", low: "#9ad8f2", far: "#3f7fd0", near: "#081436", acc: "#ffe14a", hl: "#f7f1de", hd: "#2a4596" },
  { top: "#4a0612", low: "#ff5364", far: "#b3152f", near: "#1b0307", acc: "#5affd2", hl: "#ffeadb", hd: "#7d1024" },
];
const KEYS = Object.keys(PALETTES[0]);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const STOPS = PALETTES.map((p) => Object.fromEntries(KEYS.map((k) => [k, rgb(p[k])])));

export function palette(act) {
  const t = Math.max(0, Math.min(1, act)) * 2;
  const i = Math.min(1, Math.floor(t));
  const f = t - i;
  const out = {};
  for (const k of KEYS) out[k] = STOPS[i][k].map((v, n) => v + (STOPS[i + 1][k][n] - v) * f);
  return out;
}

const HEAD = `
uniform float uM,uS,uTilt,uBrow,uAct,uSmile,uOpen,uSplit;
uniform vec2 uC;
float gs(float x,float s){return exp(-x*x/(s*s));}
// the seam that splits the mask in two is itself a sigmoid
float seam(float y){return -0.15*tanh(5.0*(y-0.02));}
// He divides along that seam: each half slides away and shows a whole head of its own.
// With uSplit at 0 both centres coincide, so the single face needs no special case.
float sideOf(vec2 p){
  float y=(p.y-uC.y)/uS;
  return p.x-uC.x<uS*seam(y)*smoothstep(1.3,0.8,abs(y))*(1.0-uOpen)?-1.0:1.0;
}
vec2 centre(float sd){return uC+vec2(sd*uSplit,0.0);}
vec2 toFace(vec2 q){
  float c=cos(uTilt),s=sin(uTilt);
  return vec2(q.x*c-q.y*s,q.x*s+q.y*c);
}
float shell(vec2 k){
  float y=k.y+0.11*uM*smoothstep(-0.3,-0.75,k.y);
  float rx=mix(0.38,0.60,smoothstep(-1.0,-0.05,y))*mix(1.0,0.84,smoothstep(0.45,0.95,y));
  return 1.0-pow(abs(k.x)/rx,2.6)-pow(abs(y)/0.95,2.6);
}
float vane(vec2 k){
  float ax=abs(k.x), ext=0.67+0.19*uAct;
  return smoothstep(0.55,0.58,ax)*smoothstep(ext,ext-0.02,ax)
    *smoothstep(-0.24,-0.21,k.y)*smoothstep(0.50,0.47,k.y-(ax-0.6)*0.8);
}
float mouthY(vec2 k){return k.y+0.50+0.03*uM-uSmile*k.x*k.x*1.7;}
float mouthH(){return 0.012+0.115*uM;}
float headH(vec2 q){
  vec2 k=toFace(q);
  float d=shell(k), ax=abs(k.x);
  float b=pow(max(d,0.0),0.42)*0.74;
  // right half is machined into terraces, sharper the further along the curve he is
  float t=b*7.0, st=(floor(t)+smoothstep(0.5,1.0,fract(t)))/7.0;
  float dark=smoothstep(-0.01,0.01,k.x-seam(k.y));
  b=mix(b,mix(b,st,0.35+0.5*uAct),dark);
  float f=0.0;
  f+=0.09*gs(k.x-seam(k.y),0.035)*smoothstep(-0.34,-0.24,k.y);          // seam ridge
  float by=0.32+uBrow*(ax-0.25)*0.45;
  f+=0.11*gs(k.y-by,0.05)*smoothstep(0.52,0.4,ax);                      // brow
  float dl=length(k-vec2(-0.25,0.11));
  f+=0.07*gs(dl-0.155,0.03)-0.05*smoothstep(0.14,0.10,dl);              // lens housing
  f-=0.07*gs(k.y-0.11,0.06)*gs(k.x-0.26,0.15);                          // slit socket
  f+=0.05*gs(ax-0.34,0.10)*gs(k.y+0.14,0.09);                           // cheek plates
  float my=mouthY(k);
  float jaw=smoothstep(0.27,0.24,ax)*smoothstep(0.24,0.21,abs(k.y+0.50));
  f+=jaw*0.022*(smoothstep(0.2,0.45,abs(fract(my/0.062)-0.5))*2.0-1.0);  // louvred jaw
  f-=0.20*uM*gs(k.x,0.17)*gs(my,mouthH()+0.02);
  float h=b+f*smoothstep(0.0,0.14,d);
  h=max(h,vane(k)*(0.22+0.05*step(0.5,fract(k.y*9.0))));
  return h+0.17*exp(-dot(q,q)*1.15);                                    // glass stretched around him
}`;

const VS = `#version 300 es
precision highp float;
in vec2 aP;
uniform mat4 uPV;
uniform float uT,uE,uGhost;
uniform vec2 uLook,uMouse;
uniform vec4 uKnock;
${HEAD}
out vec2 vP; out float vH;
void main(){
  float sd=sideOf(aP);
  vec2 C=centre(sd), p=aP, q=(p-C)/uS;
  float h=headH(q), z=h*uE*uS*1.15, r=length(q);
  z+=0.012*sin(r*9.0-uT*2.0)*(1.0-uE)*exp(-r*r*0.5);
  vec2 dm=p-uMouse; z+=0.05*exp(-dot(dm,dm)/0.03)*(1.0-0.8*uE);
  float kr=length(p-uKnock.xy), ka=uKnock.z;
  z+=uKnock.w*0.10*exp(-ka*3.2)*(exp(-kr*kr/0.012)+0.5*sin(24.0*(kr-ka*1.1))*exp(-pow((kr-ka*1.1)*5.0,2.0)));
  vec3 pos=vec3(p,z);
  pos.xy+=(uLook-vec2(sd*0.62*uOpen,0.0))*z*0.55;  // the twins turn towards each other
  if(uGhost>0.0){                       // 4D echoes: rotate the shell through x-w
    float th=0.6*sin(uT*0.9+uGhost*2.1), k=smoothstep(0.0,0.25,h*uE);
    float x=pos.x-C.x, x2=x*cos(th)-z*sin(th), w2=x*sin(th)+z*cos(th);
    float persp=1.0/(1.0-0.35*w2*k);
    pos.x=C.x+mix(x,x2*persp,k);
    pos.y=C.y+(pos.y-C.y)*mix(1.0,persp,k);
    pos.z=mix(z,w2,k)*(1.0+0.22*uGhost);
  }
  vP=p; vH=h;
  gl_Position=uPV*vec4(pos,1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 vP; in float vH;
uniform sampler2D uTitle;
uniform float uT,uE,uA,uGhost,uCr,uTitleA,uFlash;
uniform vec2 uEye,uLid;
uniform vec4 uTint;
uniform vec3 cTop,cLow,cFar,cNear,cAcc,cHL,cHD;
${HEAD}
out vec4 o;
float bayer(vec2 f){
  const float b[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return b[int(mod(f.x,4.0))+int(mod(f.y,4.0))*4]/16.0;
}
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}

// Stacked horizons, every one of them a sigmoid. Steeper as the dial goes up.
vec3 land(vec2 p){
  vec3 c=mix(cLow,cTop,smoothstep(-0.5,0.95,p.y));
  float sun=length((p-vec2(uA*0.45,0.12))*vec2(1.0,1.15));
  c=mix(c,mix(cLow,vec3(1.0),0.55),0.55*step(sun,0.34)+0.18*smoothstep(0.8,0.34,sun));
  for(int i=0;i<6;i++){
    float f=float(i)/5.0, s=(i%2==0)?1.0:-1.0;
    float x0=(h1(float(i)+3.0)-0.5)*1.3*uA+0.10*(1.0+f)*sin(uT*0.06*(1.0+f)+float(i)*1.9);
    float k=mix(1.6,15.0,uAct*uAct)*(0.8+0.5*h1(float(i)+9.0));
    float y=mix(0.34,-0.72,f)+s*mix(0.20,0.34,h1(float(i)))*(1.0/(1.0+exp(-k*(p.x-x0)))-0.5)*2.0*(1.0-0.35*f);
    if(p.y<y){
      vec3 lc=mix(cFar,cNear,pow(f,0.8));
      float dy=y-p.y;
      c=mix(mix(lc,cLow,0.30*(1.0-f)),lc*0.72,smoothstep(0.0,0.5,dy));
      c+=cLow*0.35*(1.0-f*0.6)*smoothstep(0.018,0.0,dy);
    }
  }
  return c;
}

// Radial glass shards: Voronoi in log-polar space around the point of impact.
// xy = cell id, z = distance to the crack in screen units.
vec3 shard(vec2 p,out float r){
  const float K=22.0;
  vec2 v=p-uC; r=length(v)+0.02;
  vec2 u=vec2((atan(v.y,v.x)/6.2831853+0.5)*K,log(r)*2.3);
  vec2 n=floor(u), f=u-n, mg=vec2(0.0), mr=vec2(0.0); float md=9.0;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 g=vec2(i,j), c=n+g; c.x=mod(c.x,K);
    vec2 rr=g+0.15+0.7*h2(c)-f; float d=dot(rr,rr);
    if(d<md){md=d;mr=rr;mg=g;}
  }
  md=9.0;
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
    vec2 g=mg+vec2(i,j), c=n+g; c.x=mod(c.x,K);
    vec2 rr=g+0.15+0.7*h2(c)-f;
    if(dot(mr-rr,mr-rr)>1e-5) md=min(md,dot(0.5*(mr+rr),normalize(rr-mr)));
  }
  vec2 id=n+mg; id.x=mod(id.x,K);
  return vec3(id,md*r*0.36);
}

// Behind the glass: his own space, nothing but nested sigmoids lit from inside.
vec3 inside(vec2 p){
  vec2 v=(p-uC*0.6)*1.25;
  float s=v.y-0.9*tanh(v.x*(1.2+2.5*uAct))*0.55;
  float w=abs(fract(s*7.0-uT*0.35)-0.5)/fwidth(s*7.0);
  vec3 c=cNear*0.45;
  c+=cAcc*(1.0-smoothstep(0.6,1.4,w))*0.75*exp(-abs(s)*1.1);
  return c;
}

// The open world: floor and ceiling ruled to a horizon that is a sigmoid too.
vec3 world(vec2 p){
  float hz=0.13*tanh(p.x*1.5), y=p.y-hz, k=0.34/(abs(y)+0.015), s=y>0.0?1.0:-1.0;
  vec2 g=vec2(p.x*k*1.6,k*1.6+uT*0.55), w=abs(fract(g-0.5)-0.5)/fwidth(g);
  float line=1.0-min(min(w.x,w.y),1.0), far=smoothstep(9.0,1.0,k);
  vec3 c=mix(cNear*0.45,s>0.0?cTop*0.75:mix(cNear,cFar,0.45),smoothstep(0.0,1.1,abs(y)));
  c+=mix(cLow,cAcc,step(s,0.0)*0.25)*line*far*0.55;
  c+=mix(cLow,cHL,0.4)*exp(-abs(y)*13.0)*0.75;
  for(int i=0;i<3;i++){                       // dust drifting towards the viewer
    float z=fract(uT*0.07+float(i)/3.0); vec2 q=p/(1.35-z)*4.0, n=floor(q), r=h2(n+float(i)*17.0);
    c+=cHL*step(length(q-n-0.15-0.7*r),0.035+0.03*z)*step(0.72,r.x)*z;
  }
  return c;
}

void main(){
  if(uGhost>0.0){
    float a=smoothstep(0.03,0.3,vH*uE)*uE*0.30;
    if(a<0.02) discard;
    o=vec4((uGhost<1.5?cAcc:cHL)*a,1.0); return;
  }
  float d1=bayer(gl_FragCoord.xy), sd=sideOf(vP);
  vec2 Q=(vP-centre(sd))/uS;

  // glass and what is seen through it
  vec2 p=vP; float gap=0.0, lip=0.0, lit=1.0, hole=0.0, keep=1.0, gone=step(0.985,uOpen);
  if(uCr>0.004&&gone<0.5){
    float r; vec3 s=shard(vP,r);
    vec2 rn=h2(s.xy+7.3);
    float sh=uCr*smoothstep(uCr*2.6,uCr*2.6-0.9,r);
    p+=(rn-0.5)*sh*0.20;
    lit=1.0+(rn.x-0.45)*1.1*sh;
    if(sh>0.02){
      float w=0.004+0.006*sh;
      gap=step(s.z,w);
      lip=step(s.z,w+0.007)*step(0.45,rn.x);      // only some edges catch the light
      if(uOpen>0.0){                              // the pane comes apart: every shard shrinks away from its cracks
        float eat=w+uOpen*uOpen*(0.10+0.55*rn.y)*(0.25+r);
        gone=step(s.z,eat); gap*=1.0-gone; lip=step(s.z,eat+0.012);
        p+=(p-uC)*uOpen*(rn.x-0.3)*0.5;
      }
    }
    hole=step(0.88,rn.y)*step(0.5,sh)*step(r,1.5);
    keep=step(rn.x,uTitleA*1.01);
  } else keep=step(d1,uTitleA*1.01-0.005);
  vec3 col=vec3(0.0);
  if(gone<0.5){
  col=land(p)*lit;
  vec2 g=vP/0.12, gw=abs(fract(g-0.5)-0.5)/fwidth(g);
  float line=1.0-min(min(gw.x,gw.y),1.0);
  col+=cLow*line*0.42*uE*smoothstep(1.9,0.4,length(Q))*(1.0-smoothstep(0.0,0.5,uCr)*0.6);
  vec4 t=texture(uTitle,vec2(p.x/(2.0*uA)+0.5,0.5-p.y*0.5));
  col=mix(col,t.rgb,t.a*keep);
  if(hole>0.5) col=inside(vP);
  col=mix(col,cHL,lip*0.85);
  col=mix(col,cNear*0.3,gap);
  } else col=world(vP);

  // slope of the sheet, evaluated per pixel so the machining stays crisp
  float e=0.007, amp=uE*1.15;
  float h0=headH(Q);
  vec3 N=normalize(vec3((h0-headH(Q+vec2(e,0.0)))/e*amp,(h0-headH(Q+vec2(0.0,e)))/e*amp,1.0));
  vec3 L=normalize(vec3(-0.5,0.62,0.6));
  float ndl=clamp(dot(N,L)*0.55+0.45,0.0,1.0);
  float band=floor(ndl*5.0+d1*0.9)/5.0;
  col*=mix(1.0,0.35+1.0*band,clamp((1.0-N.z)*2.2,0.0,1.0));

  vec2 k=toFace(Q);
  float d=shell(k), va=vane(k);
  float mat=max(step(0.0,d),step(0.5,va))*step(d1+0.03,smoothstep(0.26,0.72,uE));

  // eyes: a round lens on the light side, a slit on the dark side
  vec2 E1=vec2(-0.25,0.11), E2=vec2(0.26,0.11);
  float dl=length(k-E1), lens=step(dl,0.122);
  float lidY=mix(-0.13,0.14,uLid.x)-uBrow*(k.x-E1.x)*0.55;
  float open=step(k.y-E1.y,lidY);
  float iris=step(length(k-E1-uEye*0.045),0.072)*lens*open;
  float pupil=step(length(k-E1-uEye*0.058),0.027)*lens*open;
  vec2 e2=k-E2; e2.y-=uBrow*0.36*e2.x;
  float slit=step(abs(e2.y),(0.010+0.052*uLid.y)*(1.0-pow(abs(e2.x)/0.18,2.0)))*step(abs(e2.x),0.18);
  float bar=step(abs(e2.x-uEye.x*0.07),0.016);

  if(mat>0.5){
    float dark=step(seam(k.y),k.x);
    if(sd>0.0) dark=abs(dark-step(d1+0.02,uOpen));   // the second head is his complement
    vec3 sk=mix(cHL,cHD,dark);
    if(va>0.5&&d<=0.0) sk=mix(cHD,cAcc,step(0.5,fract(k.y*9.0))*0.55);
    if(dl<0.172) sk=cHD*0.75;
    if(lens>0.5) sk=open>0.5?cNear*0.6:cHL*0.8;
    float ax=abs(k.x), my=mouthY(k);
    float jaw=step(ax,0.245)*step(abs(k.y+0.50),0.215);
    float groove=jaw*step(abs(fract(my/0.062)-0.5),0.13);
    sk=mix(sk,cNear,groove);
    float mouth=step(pow(ax/0.205,4.0)+pow(abs(my)/mouthH(),2.0),1.0);
    vec3 hc=sk*mix(mix(cNear*1.4+0.06,vec3(1.0),0.12),vec3(1.05),band);
    float sp=pow(clamp(dot(reflect(-L,N),vec3(0.0,0.0,1.0)),0.0,1.0),18.0);
    hc+=step(0.55,sp+d1*0.2)*0.35*(1.0-groove);
    hc+=cLow*pow(1.0-N.z,3.0)*0.55;
    if(N.z<0.22) hc=cNear*0.6;
    float pulse=0.85+0.15*sin(uT*8.0);
    if(abs(k.x-seam(k.y))<0.013&&k.y>-0.27) hc=cAcc*pulse;
    if(groove>0.5) hc+=cAcc*uM*0.55;
    if(mouth>0.5) hc=mix(cNear*0.25,cAcc,clamp((0.35-abs(my)/mouthH())*uM*1.6,0.0,1.0));
    if(iris>0.5) hc=cAcc*pulse;
    if(pupil>0.5) hc=cNear*0.3;
    if(length(k-E1-uEye*0.045-vec2(-0.03,0.035))<0.016&&iris>0.5) hc=vec3(1.0);
    if(slit>0.5) hc=bar>0.5?cNear*0.3:cAcc*pulse+0.1;
    col=hc;
  } else {
    // while he is still under the surface only the eyes come through
    float glow=max(iris-pupil,slit*(1.0-bar));
    float soft=0.5*smoothstep(0.24,0.05,dl)+0.5*exp(-dot(e2*vec2(1.0,3.0),e2*vec2(1.0,3.0))*28.0);
    col=mix(col,cNear*0.7,0.45*soft);
    col=mix(col,cAcc,glow*step(d1,0.80));
  }
  col=mix(col,col*0.6+uTint.rgb*0.55,uTint.a*(0.35+0.65*smoothstep(0.2,1.6,length(Q))));
  col+=uFlash*cHL;
  col=floor(clamp(col,0.0,1.0)*11.0+d1)/11.0;
  col*=0.93+0.07*mod(gl_FragCoord.y,2.0);
  o=vec4(col,mat>0.5?0.0:1.0);   // alpha masks the echoes off his face; draw() resets it
}`;

const UNIFORMS = [
  "uPV", "uT", "uE", "uM", "uS", "uC", "uLook", "uMouse", "uKnock", "uA", "uGhost", "uTitle", "uTitleA", "uCr", "uFlash",
  "uTilt", "uBrow", "uAct", "uSmile", "uEye", "uLid", "uTint", "cTop", "cLow", "cFar", "cNear", "cAcc", "cHL", "cHD", "uOpen", "uSplit",
];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
function viewProj(eye, aspect) {
  const n = 0.1, f = 20, t = CAM; // focal length = camera distance, so z=0 fills the screen
  const P = [t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0];
  const z = norm(eye), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  const V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += P[k * 4 + r] * V[c * 4 + k];
  return o;
}

/** Returns null when WebGL2 is unavailable; the page then keeps its plain HTML headline. */
export function createScene(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, powerPreference: "high-performance" });
  if (!gl) return null;
  let U, triBuf, lineBuf, vbo, nTri, nLine, titleTex, aspect = 1, lastTitle = null;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function setup() {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(prog, 0, "aP");
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    U = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(prog, n)]));

    const tri = [], lin = [], id = (i, j) => j * (NX + 1) + i;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) tri.push(id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
    for (let j = 0; j <= NY; j += 5) for (let i = 0; i < NX; i++) lin.push(id(i, j), id(i + 1, j));
    for (let i = 0; i <= NX; i += 5) for (let j = 0; j < NY; j++) lin.push(id(i, j), id(i, j + 1));
    nTri = tri.length;
    nLine = lin.length;
    vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const index = (arr) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(arr), gl.STATIC_DRAW);
      return b;
    };
    triBuf = index(tri);
    lineBuf = index(lin);

    titleTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, titleTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(U.uTitle, 0);
  }
  setup();

  function resize(w, h) {
    canvas.width = Math.max(2, Math.ceil(w / PIX(w)));
    canvas.height = Math.max(2, Math.ceil(h / PIX(w)));
    aspect = w / h;
    gl.viewport(0, 0, canvas.width, canvas.height);
    const v = new Float32Array((NX + 1) * (NY + 1) * 2);
    let n = 0;
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      v[n++] = ((i / NX) * 2 - 1) * aspect * EXT;
      v[n++] = ((j / NY) * 2 - 1) * EXT;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
  }
  function setTitle(source) {
    lastTitle = source;
    gl.bindTexture(gl.TEXTURE_2D, titleTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => {
    setup();
    resize(canvas.clientWidth, canvas.clientHeight);
    if (lastTitle) setTitle(lastTitle);
  });

  function draw(s, pal) {
    if (gl.isContextLost()) return;
    gl.uniformMatrix4fv(U.uPV, false, viewProj([s.lookX * 0.22, s.lookY * 0.14, CAM], aspect));
    for (const k of ["uT", "uM", "uS", "uTilt", "uBrow", "uAct", "uSmile", "uCr", "uTitleA", "uFlash", "uOpen", "uSplit"]) gl.uniform1f(U[k], s[k]);
    gl.uniform1f(U.uA, aspect);
    gl.uniform2f(U.uC, s.cx, s.cy);
    gl.uniform2f(U.uLook, s.lookX * 0.4, s.lookY * 0.28);
    gl.uniform2f(U.uMouse, s.lookX * aspect, s.lookY);
    gl.uniform2f(U.uEye, s.eyeX, s.eyeY);
    gl.uniform2f(U.uLid, s.lidL, s.lidR);
    gl.uniform4fv(U.uTint, s.tint);
    gl.uniform4fv(U.uKnock, s.knock);
    for (const [u, k] of [["cTop", "top"], ["cLow", "low"], ["cFar", "far"], ["cNear", "near"], ["cAcc", "acc"], ["cHL", "hl"], ["cHD", "hd"]]) gl.uniform3fv(U[u], pal[k]);
    gl.clearColor(...pal.near, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.uniform1f(U.uE, s.e);
    gl.uniform1f(U.uGhost, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf);
    gl.drawElements(gl.TRIANGLES, nTri, gl.UNSIGNED_SHORT, 0);
    if (s.g2 > 0.05) {
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineBuf);
      [s.g1, s.g2].forEach((e, i) => {
        gl.uniform1f(U.uE, Math.max(0, e));
        gl.uniform1f(U.uGhost, i + 1);
        gl.drawElements(gl.LINES, nLine, gl.UNSIGNED_SHORT, 0);
      });
    }
    gl.colorMask(false, false, false, true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(true, true, true, true);
  }
  return { resize, setTitle, draw };
}
