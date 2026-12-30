// The worlds behind the pages. One fragment shader each, ray marched at a third of the resolution and
// dithered like the glass on the first page, so every menu looks like another place in the same machine.
//   body    the sigma body itself, from the chest up        (Dashboard)
//   spine   the same body from behind, with its ports open   (Developers)
//   legion  ranks of them, standing to the horizon           (Agents)
//   peaks   a mountain range made of sigmoids                (Docs)
//   furnace the mountain that burns coins                    (Economy)
//   pad     a rocket with his head for a nose, New Year's Eve (Launch)
//   hoard   his head in a heap of gold, with a crown on      (Model NFT)
//   arcade  a hall of cards without an end                   (MODEL Marketplace)
// Colours come from the page's CSS variables. Scrolling moves the camera.

const HEAD = `#version 300 es
precision highp float;
uniform vec2 uRes,uLook,uAim;
uniform float uT,uIn,uScroll,uZoom;
uniform vec3 cTop,cLow,cFar,cNear,cAcc,cHL,cHD;
out vec4 o;
float bayer(vec2 f){
  const float b[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return b[int(mod(f.x,4.0))+int(mod(f.y,4.0))*4]/16.0;
}
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
float gs(float x,float s){return exp(-x*x/(s*s));}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.0)/k;return min(a,b)-h*h*k*0.25;}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.0)/max(b,1e-4);}
float cap(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 q=p-a,l=b-a;float h=clamp(dot(q,l)/dot(l,l),0.0,1.0);return length(q-l*h)-mix(ra,rb,h);}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.0))+min(max(q.x,max(q.y,q.z)),0.0)-r;}
const vec3 SUN=normalize(vec3(-0.5,0.62,0.6));

// open sky: the ruled ceiling of the terminal, and dust drifting towards the viewer
vec3 sky(vec2 p,float hz){
  float y=p.y-hz;
  vec3 c=mix(cLow,cTop,smoothstep(-0.05,1.0,y));
  float k=0.34/(abs(y)+0.015);
  vec2 g=vec2(p.x*k*1.6,k*1.6+uT*0.35), w=abs(fract(g-0.5)-0.5)/fwidth(g);
  c+=cLow*(1.0-min(min(w.x,w.y),1.0))*smoothstep(7.0,0.6,k)*0.22;
  return c;
}
vec3 dust(vec2 p){
  vec3 c=vec3(0.0);
  for(int i=0;i<3;i++){
    float z=fract(uT*0.05+float(i)/3.0); vec2 q=p/(1.35-z)*4.0, n=floor(q), r=h2(n+float(i)*17.0);
    c+=cHL*step(max(abs(q.x-n.x-0.15-0.7*r.x),abs(q.y-n.y-0.15-0.7*r.y)),0.03+0.03*z)*step(0.76,r.x)*z;
  }
  return c;
}
`;

// He has a body. The face is the one from src/scene.js: same seam, same lens, same slit, same louvres.
const BODY = `
float seam(float y){return -0.15*tanh(5.0*(y-0.02));}
float cut(float y){return y>-1.0?seam(y):0.26*tanh(1.5*(y+1.74));}   // it runs on down the chest, through the core
float headD(vec3 p){
  float y=p.y, ax=abs(p.x), rx=mix(0.38,0.60,smoothstep(-1.0,-0.05,y))*mix(1.0,0.84,smoothstep(0.45,0.95,y));
  vec3 q=abs(p)/vec3(rx,0.95,0.72);
  float d=(pow(pow(q.x,2.6)+pow(q.y,2.6)+pow(q.z,2.4),0.4)-1.0)*0.44;
  if(d<0.2&&p.z>0.0){
    float dl=length(p.xy-vec2(-0.25,0.11)), jaw=smoothstep(0.27,0.24,ax)*smoothstep(0.24,0.21,abs(y+0.50));
    float f=0.09*gs(p.x-seam(y),0.035)*smoothstep(-0.34,-0.24,y)*smoothstep(0.86,0.6,y)+0.11*gs(y-0.32,0.05)*smoothstep(0.52,0.4,ax)
      +0.07*gs(dl-0.155,0.03)-0.05*smoothstep(0.14,0.10,dl)-0.07*gs(y-0.11,0.06)*gs(p.x-0.26,0.15)
      +0.05*gs(ax-0.34,0.10)*gs(y+0.14,0.09)+jaw*0.022*(smoothstep(0.2,0.45,abs(fract((y+0.5)/0.062)-0.5))*2.0-1.0);
    d-=f*0.55*smoothstep(0.0,0.3,p.z);
  }
  return d;
}
uniform float uTurn;                       // the whole body
uniform vec2 uHead;                        // the head on top of it
vec2 near2(vec2 a,vec2 b){return a.x<b.x?a:b;}
vec3 inHead(vec3 p){p.y+=0.0; p.xz=rot(uHead.x)*p.xz; p.yz=rot(uHead.y)*p.yz; return p;}
// x: distance, y: which part
vec2 body(vec3 p,bool whole){
  vec3 m=vec3(abs(p.x),p.yz);
  vec3 h=inHead(p);
  vec2 r=vec2(headD(h),1.0);
  r=near2(r,vec2(box(vec3(abs(h.x)-0.68,h.y-0.12-(abs(h.x)-0.6)*0.5,h.z+0.02),vec3(0.13,0.34,0.20),0.02),2.0));
  float neck=cap(p,vec3(0.0,-0.55,-0.12),vec3(0.0,-1.45,-0.18),0.36,0.46);
  neck-=0.02*step(0.5,fract(p.y*6.0));
  r=near2(r,vec2(neck,3.0));
  float trap=cap(m,vec3(0.25,-1.05,-0.28),vec3(1.65,-1.60,-0.18),0.30,0.30);
  // the trunk is one slab, wide at the shoulders and narrow at the belt
  float k=smoothstep(0.0,1.0,(p.y+4.35)/2.3);
  vec3 q=abs(vec3(p.x,p.y+2.92,p.z+0.10))-vec3(mix(0.80,1.62,k),1.40,mix(0.52,0.80,k))+0.34;
  float torso=(length(max(q,0.0))+min(max(q.x,max(q.y,q.z)),0.0)-0.34)*0.86;
  r=near2(r,vec2(sm(torso,trap,0.30),4.0));
  // breastplates, cut at an angle
  vec3 b=m-vec3(0.80,-2.22,0.66); b.xy=rot(0.13)*b.xy; b.yz=rot(-0.16)*b.yz;
  b.z+=0.34*b.x*b.x+0.30*b.y*b.y;                                    // they bulge
  float pec=box(b,vec3(0.76,0.54,0.30),0.13)*0.86;
  pec=max(pec,dot(b.xy,vec2(0.62,-0.785))-0.60);
  r=near2(r,vec2(pec,5.0));
  // six plates under them, on a ribbed belly
  float belly=ell(p-vec3(0.0,-4.05,-0.02),vec3(0.86,1.35,0.62));
  belly-=0.03*step(0.42,fract(p.y*3.1+0.3));
  r=near2(r,vec2(belly,6.0));
  float row=clamp(round((p.y+3.72)/-0.50),-1.0,2.0);
  r=near2(r,vec2(box(m-vec3(0.36-0.03*row,-3.72-0.50*row,0.66-0.05*max(row,0.0)),vec3(0.31-0.03*row,0.215,0.13),0.07),15.0));
  // shoulder shells in two layers, blades on the back
  vec3 z=m-vec3(2.16,-1.94,-0.05); z.xy=rot(-0.30)*z.xy;
  float sho=max(box(z,vec3(0.74,0.66,0.80),0.56),-(z.y+0.40));
  sho=min(sho,box(z+vec3(0.03,0.40,0.0),vec3(0.62,0.36,0.68),0.34));
  r=near2(r,vec2(sho,7.0));
  r=near2(r,vec2(box(z-vec3(0.16,0.72,0.0),vec3(0.10,0.30,0.50),0.04),2.0));
  vec3 g=m-vec3(0.92,-2.35,-0.92); g.xy=rot(-0.28)*g.xy;
  r=near2(r,vec2(box(g,vec3(0.50,0.72,0.12),0.08),16.0));
  float arm=sm(cap(m,vec3(2.22,-2.35,-0.05),vec3(2.42,-3.75,0.0),0.40,0.34),ell(m-vec3(2.28,-3.0,0.14),vec3(0.42,0.62,0.40)),0.15);
  r=near2(r,vec2(arm,8.0));
  float fore=cap(m,vec3(2.46,-4.05,0.06),vec3(2.40,-5.35,0.42),0.50,0.40);
  fore=min(fore,max(cap(m,vec3(2.42,-5.05,0.33),vec3(2.40,-5.32,0.41),0.54,0.54),-1.0));
  r=near2(r,vec2(fore,9.0));
  r=near2(r,vec2(box(m-vec3(2.38,-5.95,0.55),vec3(0.36,0.38,0.40),0.16),10.0));
  r=near2(r,vec2(ell(p-vec3(0.0,-5.45,0.0),vec3(1.12,0.62,0.72)),11.0));
  if(whole){
    r=near2(r,vec2(cap(m,vec3(0.62,-5.9,0.0),vec3(0.80,-8.5,0.08),0.62,0.44),8.0));
    r=near2(r,vec2(cap(m,vec3(0.80,-8.7,0.06),vec3(0.86,-11.2,-0.05),0.52,0.42),9.0));
    r=near2(r,vec2(box(m-vec3(0.88,-11.6,0.22),vec3(0.46,0.32,0.78),0.12),10.0));
  }else r=near2(r,vec2(cap(m,vec3(0.62,-5.9,0.0),vec3(1.10,-16.0,0.08),0.62,0.5),8.0));   // long enough to leave any screen
  return r;
}
vec3 skin(vec3 p,vec3 n,float id,float d1,float lit,vec3 rd){
  float band=floor(lit*5.0+d1*0.9)/5.0, pulse=0.85+0.15*sin(uT*3.0);
  float dark=step(cut(p.y),p.x);
  if(id==7.0||id==8.0||id==9.0||id==10.0) dark=step(0.0,p.x);
  vec3 c=mix(cHL,cHD,dark); float glow=0.0;
  if(id==2.0) c=mix(cHD,cAcc,step(0.5,fract(p.y*9.0))*0.75);
  if(id==3.0) c=mix(cNear*0.8,cHD*0.7,step(0.5,fract(p.y*6.0)));
  if(id==6.0) c=mix(cNear*0.7,cHD*0.75,step(0.42,fract(p.y*3.1+0.3)));
  if(id==8.0) c=mix(c,cHD*0.75,0.55);
  if(id==10.0) c=mix(c,cNear*1.4,0.35);
  if(id==9.0&&abs(fract(p.y*1.45+0.1)-0.5)<0.05) glow=1.0;
  if((id==4.0||id==5.0||id==15.0)&&abs(p.x-cut(p.y))<0.035&&n.z>0.1) glow=1.0;
  if(id==4.0&&length(vec2(p.x,p.y+1.74))<0.27&&p.z>0.0) c=cNear*0.8;
  if(id==4.0&&length(vec2(p.x,p.y+1.74))<0.19&&p.z>0.0) glow=1.0;
  if(id==1.0){
    vec3 k=inHead(p); float ax=abs(k.x), y=k.y;
    dark=step(seam(y),k.x); c=mix(cHL,cHD,dark);
    if(k.z>0.08){
      vec2 e1=k.xy-vec2(-0.25,0.11), e2=k.xy-vec2(0.26,0.11); float dl=length(e1);
      if(dl<0.172) c=cHD*0.75;
      if(dl<0.122) c=cNear*0.6;
      vec2 eye=uLook*0.045;
      if(length(e1-eye)<0.072&&dl<0.122) glow=1.0;
      if(length(e1-eye*1.3)<0.027) {glow=0.0;c=cNear*0.3;}
      if(abs(e2.y)<0.062*(1.0-pow(min(abs(e2.x)/0.20,1.0),2.0))) {glow=1.0; if(abs(e2.x-uLook.x*0.07)<0.013){glow=0.0;c=cNear*0.3;}}
      if(ax<0.245&&abs(y+0.50)<0.215&&abs(fract((y+0.5)/0.062)-0.5)<0.13) c=cNear;
      if(abs(k.x-seam(y))<0.016&&y>-0.27) glow=1.0;
    }
  }
  if(glow>0.5) return cAcc*pulse;
  vec3 r=c*mix(mix(cNear*1.4+0.06,vec3(1.0),0.12),vec3(1.05),band);
  r+=step(0.62,pow(max(dot(reflect(rd,n),SUN),0.0),14.0)+d1*0.2)*0.30;
  r+=cLow*pow(1.0-abs(dot(n,rd)),3.0)*0.55;
  return r;
}`;

const WORLDS = {
  body: {
    code: `${BODY}
vec2 map(vec3 p){p.xz=rot(uTurn)*p.xz;return body(p,false);}
// ranges of sigmoids in front of him, so he rises out of them
vec3 ranges(vec2 p,vec3 c,float from){
  for(int i=0;i<4;i++){
    float f=float(i)/3.0, x0=(h1(float(i)+from)-0.5)*3.4, s=(i%2==0)?1.0:-1.0;
    float y=-0.80-0.10*f+s*0.16*(1.0/(1.0+exp(-3.6*(p.x-x0-0.06*uLook.x*(1.0+f)))) -0.5)*2.0+0.05*sin(p.x*5.0+f*9.0)*(1.0-f)-0.25*uScroll*f;
    if(p.y<y){ float d=y-p.y; vec3 l=mix(cFar,cNear,pow(f,0.7)); c=mix(mix(l,cLow,0.30*(1.0-f)),l*0.7,smoothstep(0.0,0.5,d))+cLow*0.35*(1.0-f*0.6)*smoothstep(0.018,0.0,d); }
  }
  return c;
}
vec3 scene(vec2 p,float d1){
  vec3 c=sky(p,-0.35);
  float sun=length(p-uAim-vec2(0.0,0.10));
  c=mix(c,mix(cLow,vec3(1.0),0.5),0.42*step(sun,0.80)+0.16*smoothstep(1.5,0.8,sun));
  c+=dust(p)*0.7;
  vec2 q=(p-uAim)*uZoom;
  float down=uScroll*2.4;
  vec3 ro=vec3(uLook.x*0.7,-2.0-down+uLook.y*0.25,10.0), to=vec3(0.0,-1.95-down,0.0);
  vec3 w=normalize(to-ro), u=normalize(cross(w,vec3(0,1,0))), v=cross(u,w), rd=normalize(w*2.55+u*q.x+v*q.y);
  float t=6.6, near=9.0; vec2 h=vec2(1.0,0.0); bool hit=false;
  for(int i=0;i<64;i++){ h=map(ro+rd*t); near=min(near,h.x/t); if(h.x<0.0022*t){hit=true;break;} t+=h.x*0.86; if(t>13.0) break; }
  if(hit){
    vec3 s=ro+rd*t; vec2 e=vec2(0.012,0.0);
    vec3 n=normalize(vec3(map(s+e.xyy).x-map(s-e.xyy).x,map(s+e.yxy).x-map(s-e.yxy).x,map(s+e.yyx).x-map(s-e.yyx).x));
    float ao=clamp(map(s+n*0.22).x/0.22,0.0,1.0);
    vec3 b=s; b.xz=rot(uTurn)*b.xz; vec3 nb=n; nb.xz=rot(uTurn)*nb.xz;
    float lit=clamp(dot(n,SUN)*0.55+0.45,0.0,1.0)*mix(0.45,1.0,ao);
    c=skin(b,nb,h.y,d1,lit,rd);
    if(-dot(n,rd)<0.20) c=cNear*0.6;
  }else if(near<0.0050) c=cNear*0.6;     // the drawn outline
  return ranges(p,c,2.0);
}`,
  },
  spine: {
    code: `${BODY}
// ports down his back, and the cables that come out of them
vec2 map(vec3 p){
  p.xz=rot(uTurn)*p.xz;
  vec2 r=body(p,false);
  float y=clamp(round((p.y+1.55)/-0.62),0.0,5.0), cy=-1.55-0.62*y, z=-0.98+0.085*max(y-2.0,0.0);
  vec3 q=p-vec3(0.0,cy,z);
  r=near2(r,vec2(box(q,vec3(0.30-0.015*y,0.23,0.20),0.05),12.0));
  float ring=max(length(q.xy)-0.15,abs(q.z+0.22)-0.06);
  r=near2(r,vec2(ring,13.0));
  for(int i=0;i<5;i++){
    float n=float(i), s=mod(n,2.0)<0.5?1.0:-1.0, x=p.x*s, k=clamp(x/11.0,0.0,1.0), py=-1.55-0.62*n;
    float out1=1.0-exp(-max(x,0.0)*2.2), yy=py-(0.75+0.22*n)*sin(k*3.1416)+(3.4-0.5*n)*k*k*k+0.05*sin(uT*1.1+n*2.0+x), zz=-1.28-0.10*n*0.0-1.0*out1;
    float cab=length(vec3(min(x,0.0),p.y-yy,p.z-zz))-0.095;
    r=near2(r,vec2(cab*0.60,14.0));
  }
  return r;
}
vec3 scene(vec2 p,float d1){
  vec3 c=mix(cNear*0.55,cTop,smoothstep(-0.9,1.1,p.y));
  // racks of light on the far wall
  vec2 g=p*vec2(7.0,16.0)+vec2(uLook.x*0.25,uScroll*5.0), n=floor(g), f=fract(g);
  float on=step(0.62,h2(n).x)*step(0.35,fract(h2(n).y*7.0+uT*(0.10+0.25*h2(n+3.0).x)));
  c+=mix(cLow,cAcc,step(0.93,h2(n+9.0).x))*on*step(0.18,f.x)*step(f.x,0.82)*step(0.36,f.y)*step(f.y,0.64)*0.42*smoothstep(1.6,0.1,abs(p.x-uAim.x));
  c+=cFar*step(0.96,fract(g.x*0.25))*0.35;
  vec2 q=(p-uAim)*uZoom;
  float down=uScroll*2.6;
  vec3 ro=vec3(uLook.x*0.9,-1.9-down+uLook.y*0.3,10.0), to=vec3(0.0,-2.0-down,0.0);
  vec3 w=normalize(to-ro), u=normalize(cross(w,vec3(0,1,0))), v=cross(u,w), rd=normalize(w*2.6+u*q.x+v*q.y);
  float t=5.6, near=9.0; vec2 h=vec2(1.0,0.0); bool hit=false;
  for(int i=0;i<72;i++){ h=map(ro+rd*t); near=min(near,h.x/t); if(h.x<0.0022*t){hit=true;break;} t+=h.x*0.82; if(t>13.0) break; }
  if(hit){
    vec3 s=ro+rd*t; vec2 e=vec2(0.012,0.0);
    vec3 nn=normalize(vec3(map(s+e.xyy).x-map(s-e.xyy).x,map(s+e.yxy).x-map(s-e.yxy).x,map(s+e.yyx).x-map(s-e.yyx).x));
    float ao=clamp(map(s+nn*0.22).x/0.22,0.0,1.0);
    vec3 b=s; b.xz=rot(uTurn)*b.xz; vec3 nb=nn; nb.xz=rot(uTurn)*nb.xz;
    float lit=clamp(dot(nn,SUN)*0.55+0.45,0.0,1.0)*mix(0.4,1.0,ao);
    if(h.y==13.0) c=cAcc*(0.8+0.2*sin(uT*4.0+floor(b.y*1.6)));
    else if(h.y==14.0){ float x=abs(b.x); c=mix(cHD,cHL,step(0.5,fract(x*1.6)))*(0.35+0.8*floor(lit*5.0+d1)/5.0); if(fract(x*0.22-uT*0.35)<0.06) c=cAcc; }
    else if(h.y==12.0) c=cHD*(0.45+0.9*floor(lit*5.0+d1*0.9)/5.0)+cLow*pow(1.0-abs(dot(nn,rd)),3.0)*0.5;
    else c=skin(b,nb,h.y,d1,lit,rd);
    if(-dot(nn,rd)<0.18&&h.y<12.5) c=cNear*0.6;
  }else if(near<0.0050) c=cNear*0.5;
  return c;
}`,
  },
  legion: {
    code: `${BODY}
const vec2 GAP=vec2(8.6,11.0);
vec2 cell(vec2 q){return vec2(floor(q.x/GAP.x)+0.5,floor(q.y/GAP.y)+0.5);}
vec2 map(vec3 p){
  vec2 c=cell(p.xz); vec3 q=p; q.xz-=c*GAP;
  float edge=0.35+min(GAP.x*0.5-abs(q.x),GAP.y*0.5-abs(q.z));       // the next one may be closer than this one
  vec2 r=vec2(1e3,0.0);
  float far=length(vec3(abs(q.x)-1.2,max(abs(q.y+5.6)-6.4,0.0),q.z))-2.6;
  if(far>0.8) r=vec2(far,1.0); else r=body(q,true);
  if(r.x>edge) r.x=max(edge,0.12);
  float ground=p.y+11.92;
  return ground<r.x?vec2(ground,20.0):r;
}
vec3 scene(vec2 p,float d1){
  vec2 q=(p-vec2(0.0,uAim.y))*uZoom;
  float go=uT*0.42+uScroll*26.0+6.2;
  vec3 ro=vec3(uLook.x*0.9,-5.4+uLook.y*0.6,-go), to=ro+vec3(uLook.x*0.5,0.9,-10.0);
  vec3 w=normalize(to-ro), u=normalize(cross(w,vec3(0,1,0))), v=cross(u,w), rd=normalize(w*1.25+u*q.x+v*q.y);
  vec3 c=mix(cLow,cTop,smoothstep(-0.02,0.75,rd.y));
  float sun=length(q-vec2(0.0,-0.13)); c=mix(c,mix(cLow,vec3(1.0),0.6),0.55*step(sun,0.36)+0.2*smoothstep(0.9,0.36,sun));
  vec3 haze=mix(cLow,vec3(1.0),0.12)*0.92;
  c+=dust(p)*0.6;
  float t=0.4, near=9.0; vec2 h=vec2(1.0,0.0); bool hit=false;
  for(int i=0;i<88;i++){ h=map(ro+rd*t); near=min(near,h.x/t); if(h.x<0.0024*t){hit=true;break;} t+=h.x*0.88; if(t>78.0) break; }
  if(hit){
    vec3 s=ro+rd*t; float fog=1.0-exp(-pow(t/36.0,1.7));
    if(h.y==20.0){
      vec2 g=s.xz/vec2(GAP.x*0.25,2.75), a=abs(fract(g-0.5)-0.5)/fwidth(g);
      c=mix(cNear*0.7,cFar,0.35)+cLow*(1.0-min(min(a.x,a.y),1.0))*0.5;
      vec2 k=cell(s.xz)*GAP; float sh=length((s.xz-k-vec2(0.9,-0.8))*vec2(1.0,0.8)); c*=mix(0.45,1.0,smoothstep(1.4,2.6,sh+d1*0.5));
    }else{
      vec2 e=vec2(0.010+0.0008*t,0.0);
      vec3 n=normalize(vec3(map(s+e.xyy).x-map(s-e.xyy).x,map(s+e.yxy).x-map(s-e.yxy).x,map(s+e.yyx).x-map(s-e.yyx).x));
      vec3 b=s; b.xz-=cell(s.xz)*GAP;
      float lit=clamp(dot(n,SUN)*0.55+0.45,0.0,1.0)*mix(0.45,1.0,clamp(map(s+n*0.3).x/0.3,0.0,1.0));
      c=skin(b,n,h.y,d1,lit,rd);
      if(-dot(n,rd)<0.18) c=cNear*0.6;
    }
    c=mix(c,haze,floor(fog*8.0+d1)/8.0);
  }else if(near<0.0035) c=mix(cNear*0.6,haze,0.25);
  return c;
}`,
  },
  peaks: {
    code: `
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1,1)).x,f.x),f.y);}
const mat2 M=mat2(0.8,-0.6,0.6,0.8);
const float LAKE=0.62;
// folded noise pushed through a sigmoid: flat shores, steep shoulders, sharp tops
float ground(vec2 p,int n){
  float a=0.0,w=0.56,o1=1.0; vec2 q=p*0.105+vec2(3.7,1.3);
  for(int i=0;i<n;i++){float r=1.0-abs(2.0*ns(q)-1.0);r*=r;a+=w*r*o1;o1=clamp(r*1.5,0.0,1.0);w*=0.46;q=M*q*2.13;}
  float wide=smoothstep(0.8,7.5,abs(p.x-2.2*sin(p.y*0.09)));
  float s=1.0/(1.0+exp(-9.0*(a-0.50)));
  return (s*5.4+a*3.2)*mix(0.02,1.0,wide);
}
vec3 air(vec3 rd,float d1){
  vec3 c=mix(cLow,cTop,smoothstep(-0.02,0.60,rd.y));
  vec2 sp=vec2(atan(rd.x,-rd.z)-0.10,rd.y-0.155); float sun=length(sp);
  c+=cAcc*0.22*smoothstep(0.60,0.12,sun);
  float bars=step(0.5,fract(rd.y*46.0))*step(sp.y,0.02);
  c=mix(c,mix(cAcc,vec3(1.0),0.55),step(sun,0.150)*(1.0-bars));
  float y=max(rd.y+0.05,0.04), cl=ns(vec2(rd.x/y*0.9+uT*0.03,1.6/y));
  return mix(c,mix(cLow,vec3(1.0),0.55),0.55*step(0.66+d1*0.08,cl)*smoothstep(0.03,0.10,rd.y)*smoothstep(0.55,0.28,rd.y));
}
bool march(vec3 ro,vec3 rd,int n,out float t){
  t=0.5; float last=0.0; bool hit=false;
  for(int i=0;i<76;i++){ if(i>=n) break; vec3 s=ro+rd*t; if((s.y>8.4&&rd.y>0.0)||t>60.0) break; float y=s.y-ground(s.xz,4); if(y<0.003*t){hit=true;break;} last=t; t+=max(0.06,y*0.44); }
  if(hit){ float a=last,b=t; for(int i=0;i<5;i++){float m=(a+b)*0.5; vec3 s=ro+rd*m; if(s.y<ground(s.xz,4)) b=m; else a=m;} t=b; }
  return hit;
}
vec3 land(vec3 s,float t,float d1){
  float e=0.03+0.004*t, h0=ground(s.xz,5); vec3 n=normalize(vec3(h0-ground(s.xz+vec2(e,0.0),5),e,h0-ground(s.xz+vec2(0.0,e),5)));
  float lit=clamp(dot(n,normalize(vec3(0.55,0.50,-0.25)))*0.70+0.30,0.0,1.0), band=floor(lit*4.0+d1*0.8)/4.0;
  float line=2.6+1.1*ns(s.xz*0.9);
  vec3 m=mix(mix(cHD,cFar,0.35),cHL,step(line+d1*0.2,s.y)*step(0.42,n.y+0.10*(s.y-line)));
  m=mix(m,cHD*0.75,step(s.y,LAKE+0.10));
  vec3 c=m*mix(cNear*1.9+0.09,vec3(1.08,1.03,0.98),band);
  return c+mix(cAcc,cLow,0.5)*0.30*step(0.86,lit+d1*0.08);
}
vec3 scene(vec2 p,float d1){
  vec2 q=(p-vec2(0.0,uAim.y*0.6))*uZoom;
  float go=uT*0.20+uScroll*22.0;
  vec3 ro=vec3(2.2*sin(-go*0.09)+uLook.x*0.4,1.75+uLook.y*0.25+uScroll*2.6,-go);
  vec3 to=ro+vec3(uLook.x*0.8,0.55+uLook.y*0.3-uScroll*1.5,-6.0);
  vec3 w=normalize(to-ro), u=normalize(cross(w,vec3(0,1,0))), v=cross(u,w), rd=normalize(w*1.35+u*(q.x-uAim.x*0.45)+v*q.y);
  vec3 c=air(rd,d1); float t; bool hit=march(ro,rd,76,t);
  float tw=rd.y<0.0?(LAKE-ro.y)/rd.y:1e3;
  if(tw<(hit?t:1e3)){
    vec3 s=ro+rd*tw, r=reflect(rd,vec3(0.0,1.0,0.0)); r.x+=0.03*sin(s.z*7.0+uT*1.6); r=normalize(r);
    float t2; vec3 b=march(s+vec3(0.0,0.03,0.0),r,26,t2)?mix(land(s+r*t2,tw+t2,d1),cHD,0.35):air(r,d1);
    c=mix(b*0.82,cHD,0.22)+cHL*0.22*step(0.80,ns(vec2(s.x*0.9,s.z*5.0+uT*0.9)))*step(d1,0.6);
    t=tw; hit=true;
  }else if(hit) c=land(ro+rd*t,t,d1);
  if(hit){ float fog=1.0-exp(-pow(t/34.0,1.7)); c=mix(c,mix(cLow,cAcc,0.15),floor(fog*9.0+d1)/9.0); }
  return c+dust(p)*0.35;
}`,
  },
  furnace: {
    code: `
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1,1)).x,f.x),f.y);}
float fb(vec2 p){return 0.55*ns(p)+0.29*ns(p*2.1+7.0)+0.16*ns(p*4.3+3.0);}
// one mountain: a sigmoid turned around its own axis, with the top bitten off
float cone(vec2 p,out float r){
  r=length(p); float a=atan(p.y,p.x);
  float rib=0.16*sin(a*9.0+2.0*fb(p*0.8))*smoothstep(0.5,2.0,r)*smoothstep(7.0,2.5,r);
  float h=6.0/(1.0+exp(1.55*(r-2.7+rib)));
  h-=2.6*smoothstep(1.25,0.55,r);
  return h+0.35*fb(p*0.7)+0.12*smoothstep(3.0,9.0,r)*fb(p*2.0);
}
float flow(vec2 p){                                                  // three rivers, S-shaped of course
  float r=length(p), a=atan(p.x,p.y), f=1.0;
  for(int i=0;i<3;i++){ float b=(float(i)-1.0)*1.05+0.30*tanh(1.7*(r-2.6))*(i==1?-1.0:1.0); f=min(f,abs(a-b)*r-(0.07+0.035*r)); }
  return max(f,0.9-r);
}
float hgt(vec2 p){float r;return cone(p,r)-0.10*smoothstep(0.10,-0.05,flow(p));}
vec3 scene(vec2 p,float d1){
  vec2 q=(p-uAim)*uZoom;
  float turn=0.16*sin(uT*0.05)+uLook.x*0.16;
  vec3 ro=vec3(12.6*sin(turn),4.0+uLook.y*0.6+uScroll*5.6,12.6*cos(turn)), to=vec3(0.0,3.7-uScroll*1.2,0.0);
  vec3 w=normalize(to-ro), u=normalize(cross(w,vec3(0,1,0))), v=cross(u,w), rd=normalize(w*1.75+u*q.x+v*q.y);
  vec3 c=mix(cLow,cTop,smoothstep(-0.12,0.42,rd.y));
  // smoke: a column that leans, lit from below
  vec3 top=vec3(0.0,3.9,0.0)-ro; vec2 mouth=vec2(dot(top,u),dot(top,v))/dot(top,w)*1.75;
  vec2 s0=q-mouth; float lean=0.32*tanh(1.6*s0.y)*1.2, wid=0.13+0.34*max(s0.y,0.0);
  float sm0=fb(vec2(s0.x-lean,s0.y)*4.2-vec2(0.0,uT*0.22)), body=smoothstep(1.0,0.45,abs(s0.x-lean)/wid+0.55*(1.0-sm0)-0.2)*step(0.0,s0.y);
  vec3 smoke=mix(mix(cNear,cFar,0.55),cLow*1.1,smoothstep(0.42,0.0,s0.y)*0.85)*(0.6+0.7*floor(sm0*5.0+d1)/5.0);
  c=mix(c,smoke,step(d1*0.8+0.10,body));
  float t=4.0; bool hit=false; float last=4.0;
  for(int i=0;i<72;i++){ vec3 s=ro+rd*t; float y=s.y-hgt(s.xz); if(y<0.004*t){hit=true;break;} last=t; t+=max(0.05,y*0.42); if(t>34.0||(s.y>6.6&&rd.y>0.0)) break; }
  if(hit){
    float a=last,b=t; for(int i=0;i<5;i++){float m=(a+b)*0.5; vec3 s=ro+rd*m; if(s.y<hgt(s.xz)) b=m; else a=m;} t=b;
    vec3 s=ro+rd*t; float e=0.03, h0=hgt(s.xz), r=length(s.xz);
    vec3 n=normalize(vec3(h0-hgt(s.xz+vec2(e,0.0)),e,h0-hgt(s.xz+vec2(0.0,e))));
    float lit=clamp(dot(n,normalize(vec3(-0.6,0.5,0.45)))*0.6+0.4,0.0,1.0), band=floor(lit*5.0+d1*0.95)/5.0;
    vec3 rock=mix(cHD*0.8,mix(cHD,cFar,0.55),smoothstep(0.5,5.0,s.y));
    c=rock*mix(cNear*1.5+0.05,vec3(1.1),band)+cLow*0.35*step(0.9,lit+d1*0.1);
    float f=flow(s.xz), run=fb(vec2(atan(s.x,s.z)*5.0,r*1.6-uT*0.55)*1.4);
    if(f<0.02) c=mix(cLow,cAcc,step(0.36+0.2*d1,run+smoothstep(4.0,1.0,r)*0.2)); else c+=cLow*0.55*exp(-f*5.0)*step(d1,0.8);
    if(r<1.15) c=mix(cLow,cAcc,step(0.35+0.25*d1,fb(s.xz*2.2+uT*0.2)));
    float fog=1.0-exp(-pow(max(t-9.0,0.0)/15.0,1.8)); c=mix(c,mix(cLow,cFar,0.35)*0.75,floor(fog*8.0+d1)/8.0);
  }
  // coins on their way in, and what is left of them on the way out
  for(int i=0;i<16;i++){
    float k=float(i), z=fract(uT*(0.10+0.05*h1(k))+h1(k+4.0)); vec2 a;
    if(i<6){ a=mouth+vec2((h1(k+2.0)-0.5)*1.1*(1.0-z)*(1.0-z),1.25*(1.0-z*z)); float wd=abs(cos(uT*3.0+k))*0.034+0.006; vec2 dq=abs(q-a); if(dq.x<wd&&dq.y<0.040) c=dq.x<wd*0.45&&dq.y<0.022?cFar*0.6:cAcc; }
    else { a=mouth+vec2(0.39*tanh(1.5*z)+(h1(k+7.0)-0.5)*(0.15+0.9*z)+0.03*sin(uT*2.0+k*3.0),1.0*z); float sz=0.011*(1.0-z)+0.003; vec2 dq=abs(q-a); if(max(dq.x,dq.y)<sz) c=mix(cAcc,cLow,z); }
  }
  return c;
}`,
  },
  pad: {
    code: `${BODY}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1,1)).x,f.x),f.y);}
float fb(vec2 p){return 0.58*ns(p)+0.28*ns(p*2.1+7.0)+0.14*ns(p*4.3+3.0);}
const float SOIL=-8.0;
float lift(){return 13.0*uScroll*uScroll*(3.0-2.0*uScroll);}
float fire(){return smoothstep(0.0,0.10,uScroll);}
vec2 map(vec3 p){
  vec2 r=vec2(p.y-SOIL,20.0);
  r=near2(r,vec2(box(p-vec3(0.0,SOIL+0.25,0.0),vec3(3.0,0.27,2.2),0.05),21.0));
  // the tower, and three arms that let go of him
  vec3 q=p-vec3(3.35,-3.1,-0.9);
  r=near2(r,vec2(box(q,vec3(0.50,5.2,0.50),0.03),22.0));
  float row=clamp(round((p.y+3.0)/2.2),-1.0,1.0), gone=1.35*fire();
  r=near2(r,vec2(box(p-vec3(2.15+gone*0.7,-3.0+2.2*row,-0.55),vec3(0.95-gone*0.55,0.11,0.16),0.02),23.0));
  p.y-=lift()+0.02*fire()*sin(uT*41.0); p.xz=rot(uTurn)*p.xz;
  vec3 h=inHead(p), m=vec3(abs(p.x),p.yz);
  r=near2(r,vec2(headD(h),1.0));
  r=near2(r,vec2(box(vec3(abs(h.x)-0.68,h.y-0.12-(abs(h.x)-0.6)*0.5,h.z+0.02),vec3(0.13,0.34,0.20),0.02),2.0));
  float neck=cap(p,vec3(0.0,-0.75,-0.05),vec3(0.0,-1.45,-0.05),0.42,0.70); neck-=0.02*step(0.5,fract(p.y*6.0));
  r=near2(r,vec2(neck,3.0));
  float hull=max(length(p.xz)-mix(0.86,1.12,smoothstep(-1.2,-2.3,p.y)),abs(p.y+3.80)-2.35);
  r=near2(r,vec2(hull*0.9,4.0));
  r=near2(r,vec2(max(cap(m,vec3(1.62,-3.55,0.0),vec3(1.62,-6.2,0.0),0.42,0.46),-(p.y+6.35)),9.0));
  vec3 f=m-vec3(2.25,-5.75,0.0); f.xy=rot(0.42)*f.xy;
  r=near2(r,vec2(box(f,vec3(0.26,0.95,0.07),0.04),16.0));
  r=near2(r,vec2(max(cap(m,vec3(0.0,-6.0,0.0),vec3(0.0,-6.75,0.0),0.50,0.80),-(p.y+6.80)),3.0));
  return r;
}
// one burst: every spark is on a spoke, so the nearest spoke is all there is to look at
vec3 burst(vec2 p,float k,float hz){
  float z=uT*(0.16+0.05*h1(k))+h1(k+9.0), n=floor(z), f=fract(z); vec2 r=h2(vec2(k*3.1,n)), c=vec2((r.x-0.5)*3.4,hz+0.75+r.y*0.80);
  float up=smoothstep(0.0,0.16,f); vec3 col=mix(mix(cLow,cAcc,step(0.45,h1(k+n*7.0))),cHL,step(0.80,h1(k*2.0+n)));
  if(f<0.16){ vec2 a=abs(p-vec2(c.x,mix(hz,c.y,up))); return col*step(a.x,0.007)*step(a.y,0.05*(1.0-up)+0.01); }
  float g=(f-0.16)/0.84, R=(0.24+0.20*r.y)*(1.0-exp(-5.0*g)); vec2 q=p-c; q.y+=0.20*g*g;
  vec3 o1=vec3(0.0);
  for(int i=0;i<3;i++){ float rr=R*(1.0-0.30*float(i)), m=20.0-6.0*float(i), a=6.2832/m, s=(floor(atan(q.y,q.x)/a)+0.5)*a; vec2 w=q-rr*vec2(cos(s),sin(s)); float sz=0.013*(1.0-g*0.75);
    if(max(abs(w.x),abs(w.y))<sz) o1=mix(col,cHL,0.5-0.25*float(i)); }
  return o1*step(h1(floor(uT*9.0)+k),1.35-g)*(1.0-smoothstep(0.62,1.0,g));
}
vec3 scene(vec2 p,float d1){
  float L=lift(), hz=-0.50-0.055*L+0.02*uLook.y;
  vec3 c=mix(cLow,cTop,smoothstep(-0.05,0.95,p.y-hz)); c=mix(c,cTop*0.55,smoothstep(0.7,1.9,p.y-hz));
  vec2 st=floor(p*46.0+vec2(uLook.x,L*2.0)), sr=h2(st); c+=cHL*step(0.985,sr.x)*(0.35+0.65*step(0.5,fract(sr.y*9.0+uT*0.3)))*smoothstep(0.15,0.8,p.y-hz);
  for(int i=0;i<6;i++) c+=burst(p-vec2(0.03*uLook.x,0.0),float(i)+1.0,hz);
  // a town that stays up late
  for(int i=0;i<2;i++){ float k=float(i), sc=9.0-3.0*k, x=p.x*sc+k*3.7+uLook.x*(0.15+0.2*k), b=floor(x), hh=hz+(0.10+0.24*h1(b+k*31.0)*h1(b*1.7+k))*(1.0-0.25*k);
    if(p.y<hh){ vec2 w=vec2(fract(x)*4.0,(hh-p.y)*sc*5.0), n=floor(w); float on=step(0.60,h2(n+b*7.0+k).x)*step(0.25,fract(w.x))*step(0.35,fract(w.y))*step(0.6,w.y); c=mix(mix(cFar,cNear,0.35+0.45*k),mix(cAcc,cLow,step(0.6,h1(b+n.x))),on*0.75); } }
  vec2 q=(p-uAim)*uZoom;
  vec3 ro=vec3(uLook.x*1.2,-4.3+L*0.86+uLook.y*0.4,16.5), to=vec3(0.0,-3.30+L*0.90,0.0);
  vec3 w=normalize(to-ro), u=normalize(cross(w,vec3(0,1,0))), v=cross(u,w), rd=normalize(w*2.75+u*q.x+v*q.y);
  float t=9.0, near=9.0; vec2 h=vec2(1.0,0.0); bool hit=false;
  for(int i=0;i<72;i++){ h=map(ro+rd*t); near=min(near,h.x/t); if(h.x<0.0020*t){hit=true;break;} t+=h.x*0.86; if(t>40.0) break; }
  float F=fire(), glowy=F*(0.8+0.2*sin(uT*30.0));
  if(hit){
    vec3 s=ro+rd*t;
    if(h.y==20.0){ vec2 g=s.xz*0.5, a=abs(fract(g-0.5)-0.5)/fwidth(g); c=mix(mix(cNear,cHD,0.25)+cLow*(1.0-min(min(a.x,a.y),1.0))*0.28,mix(cFar,cNear,0.35),floor(smoothstep(16.0,34.0,t)*6.0+d1)/6.0); c+=cAcc*glowy*exp(-length(s.xz)*0.22)*0.7*exp(-L*0.35); }
    else{
      vec2 e=vec2(0.012,0.0);
      vec3 n=normalize(vec3(map(s+e.xyy).x-map(s-e.xyy).x,map(s+e.yxy).x-map(s-e.yxy).x,map(s+e.yyx).x-map(s-e.yyx).x));
      float ao=clamp(map(s+n*0.22).x/0.22,0.0,1.0), lit=clamp(dot(n,SUN)*0.55+0.45,0.0,1.0)*mix(0.45,1.0,ao);
      if(h.y>=21.0){
        c=cHD*(0.35+0.85*floor(lit*5.0+d1*0.9)/5.0);
        if(h.y==22.0){ float yy=fract(s.y*0.9), xx=(s.x-3.35)/0.50; if(n.z>0.5&&min(min(abs(yy-0.5-0.5*xx),abs(yy-0.5+0.5*xx)),min(yy,1.0-yy))>0.10&&abs(xx)<0.82) c=mix(cNear,c,0.30); if(s.y>1.75) c=cAcc*step(0.5,fract(uT*0.8)); }
        if(h.y==21.0&&n.z>0.5) c=mix(cNear,cAcc,step(0.5,fract((s.x+s.y)*1.4)));
      }else{
        vec3 b=s; b.y-=L; b.xz=rot(uTurn)*b.xz; vec3 nb=n; nb.xz=rot(uTurn)*nb.xz;
        c=skin(b,nb,h.y,d1,lit,rd);
        c+=cAcc*glowy*0.55*smoothstep(-3.6,-6.8,b.y)*max(-n.y+0.25,0.0);
        if(-dot(n,rd)<0.20) c=cNear*0.6;
      }
    }
  }else if(near<0.0045) c=cNear*0.6;
  // fire and smoke stand on a sheet through his middle
  float tz=-ro.z/rd.z; vec2 a=(ro+rd*tz).xy; float noz=-6.75+L, dn=noz-a.y;
  if(!hit||tz<t+1.2){
    float base=a.y-SOIL, path=clamp((a.y-SOIL)/max(noz-SOIL,0.1),0.0,1.0), sway=0.55*tanh(2.2*(path-0.5))*min(L*0.16,1.6);
    float puff=fb(a*vec2(0.9,1.1)+vec2(-sign(a.x)*uT*0.35,-uT*0.5)), low1=smoothstep(1.0,0.35,base/(0.55+1.5*F*exp(-pow(a.x/5.2,2.0)))+(1.0-puff)*0.75);
    float tail=(1.0-smoothstep(0.55,1.0,abs(a.x-sway)/(0.75+1.1*(1.0-path)+0.8*puff)))*step(0.6,dn)*F*step(0.0,base);
    float sm1=max(low1*step(0.0,base)*(0.35+0.65*F),tail*0.95);
    if(h.y!=1.0&&!(hit&&h.y<20.0&&dn<0.0)) c=mix(c,mix(mix(cFar,cLow,0.45),cHL,floor(puff*5.0+d1)/6.0)*(0.75+0.25*glowy*exp(-abs(dn)*0.4)),step(d1*0.85+0.08,sm1));
    float len=0.7+4.6*F, wd=0.72*(1.0-0.55*clamp(dn/len,0.0,1.0))+0.10*sin(uT*37.0+dn*7.0), k=dn/len+0.35*(fb(vec2(a.x*3.0,dn*1.6+uT*9.0))-0.5);
    if(dn>-0.05&&k<1.0&&abs(a.x)<wd&&F>0.02) c=mix(cAcc,cHL,step(abs(a.x),wd*0.45*(1.0-k)+0.05*d1)); else if(dn>-0.05&&k<1.15&&abs(a.x)<wd*1.35&&F>0.02) c=mix(c,mix(cLow,cAcc,0.55),step(d1,0.7));
    vec2 z=vec2(abs(a.x)-1.62*cos(uTurn),dn-0.0+0.35); if(z.y>0.3&&z.y<1.2+1.3*F&&abs(z.x)<0.24*(1.6-z.y/(1.2+1.3*F))&&F>0.02) c=mix(cAcc,cHL,step(abs(z.x),0.08));
  }
  return c;
}`,
  },
  hoard: {
    code: `${BODY}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1,1)).x,f.x),f.y);}
// the gold rises while you read, until only his crown looks out
float heap(vec2 q){ float side=smoothstep(0.75,4.2,abs(q.x+0.2*sin(q.y*0.9))); return -0.70+1.05*uScroll+1.25*side+0.20*ns(q*1.25+3.0)+0.05*ns(q*5.0)-0.42*smoothstep(0.5,3.2,q.y)+0.5*smoothstep(-0.8,-4.0,q.y); }
vec2 map(vec3 p){
  vec3 b=p; b.xz=rot(uTurn)*b.xz; vec3 h=inHead(b);
  vec2 r=vec2(headD(h),1.0);
  r=near2(r,vec2(box(vec3(abs(h.x)-0.68,h.y-0.12-(abs(h.x)-0.6)*0.5,h.z+0.02),vec3(0.13,0.34,0.20),0.02),2.0));
  float a=atan(h.x,h.z), tip=0.07+0.17*(1.0-abs(fract(a*1.2732)-0.5)*2.0), ring=length(vec2(h.x*1.04,h.z*0.90))-0.50-0.16*(h.y-0.80);
  r=near2(r,vec2(max(abs(ring)-0.035,max(0.70-h.y,h.y-0.84-tip))*0.7,24.0));
  r=near2(r,vec2((p.y-heap(p.xz))*0.60,20.0));
  return r;
}
vec3 gold(float l,float d1){ l=floor(clamp(l,0.0,1.0)*5.0+d1*0.95)/5.0; return l<0.5?mix(cNear*0.8,cFar,l*2.0):mix(cFar,cLow,l*2.0-1.0); }
vec3 scene(vec2 p,float d1){
  vec3 c=mix(cNear*0.8,cTop,smoothstep(-0.7,0.9,p.y));
  // one shaft of light from the open lid
  vec2 s0=p-vec2(uAim.x+0.35,1.25); float an=s0.x/max(-s0.y,0.05);
  c+=cLow*(0.30*smoothstep(0.62,0.0,abs(an+0.12))+0.12*step(0.5,fract(an*7.0+uT*0.05)))*smoothstep(0.9,0.2,abs(an+0.12))*step(s0.y,0.0)*0.55;
  // towers of coins in the dark
  for(int i=0;i<3;i++){ float k=float(i), sc=4.6-1.0*k, x=p.x*sc+k*5.3+uLook.x*(0.10+0.14*k), n=floor(x), f=fract(x)-0.5, hh=-0.42+0.95*h1(n+k*17.0)*h1(n*1.9+k)-0.12*k+0.02*sin(p.x*9.0);
    if(p.y<hh&&abs(f)<0.40){ float row=(hh-p.y)*sc*5.2, off=(h1(floor(row)+n*3.0)-0.5)*0.10, e=1.0-abs(f+off)/0.44; c=mix(gold(0.10+0.16*k+0.42*e*(0.6+0.4*smoothstep(-0.4,0.3,f)),d1),cNear,step(0.80,fract(row))*0.75); } }
  vec2 q=(p-uAim)*uZoom;
  vec3 ro=vec3(uLook.x*0.8,0.55+uLook.y*0.25+0.75*uScroll,6.4), to=vec3(0.0,0.10+0.80*uScroll,0.0);
  vec3 w=normalize(to-ro), u=normalize(cross(w,vec3(0,1,0))), v=cross(u,w), rd=normalize(w*2.75+u*q.x+v*q.y);
  float t=2.2, near=9.0; vec2 h=vec2(1.0,0.0); bool hit=false;
  for(int i=0;i<80;i++){ h=map(ro+rd*t); near=min(near,h.x/t); if(h.x<0.0020*t){hit=true;break;} t+=h.x*0.86; if(t>15.0) break; }
  if(hit){
    vec3 s=ro+rd*t; vec2 e=vec2(0.012,0.0);
    vec3 n=normalize(vec3(map(s+e.xyy).x-map(s-e.xyy).x,map(s+e.yxy).x-map(s-e.yxy).x,map(s+e.yyx).x-map(s-e.yyx).x));
    float ao=clamp(map(s+n*0.25).x/0.25,0.0,1.0), lit=clamp(dot(n,SUN)*0.55+0.45,0.0,1.0)*mix(0.45,1.0,ao);
    if(h.y==20.0){
      vec2 g=s.xz*vec2(8.0,6.4); g.x+=0.5*mod(floor(g.y),2.0); vec2 k=floor(g), r=h2(k), f=fract(g)-0.5-(r-0.5)*0.26;
      vec3 m=normalize(n+vec3(r.x-0.5,0.0,r.y-0.5)*1.5); float l=clamp(dot(m,SUN)*0.62+0.42,0.0,1.0)*mix(0.35,1.0,ao), z=length(f);
      c=gold(l+0.10*step(z,0.30)-0.30*step(0.45,z),d1);
      c=mix(c,cHL,step(0.955,fract(r.x*13.0+uT*0.22+uLook.x*0.3))*step(z,0.26));
      c=mix(c,cNear*1.2,floor(smoothstep(6.5,12.0,t)*6.0+d1)/6.0);
    }else if(h.y==24.0) c=gold(lit*1.05+0.22,d1)+step(0.70,pow(max(dot(reflect(rd,n),SUN),0.0),9.0)+d1*0.15)*0.45;
    else{ vec3 b=s; b.xz=rot(uTurn)*b.xz; vec3 nb=n; nb.xz=rot(uTurn)*nb.xz; c=skin(b,nb,h.y,d1,lit,rd); c+=cLow*0.22*max(-n.y+0.1,0.0)*step(d1,0.7); if(-dot(n,rd)<0.20) c=cNear*0.6; }
  }else if(near<0.0050) c=cNear*0.5;
  // coins that keep falling in
  for(int i=0;i<3;i++){ float k=float(i); vec2 z=p*(2.4+1.1*k)+vec2(k*3.0+uLook.x*0.1*(3.0-k),uT*(0.62+0.16*k)), n=floor(z), r=h2(n+k*11.0), f=fract(z)-0.5-(r-0.5)*0.55; if(r.x>0.80){ float wd=0.105*abs(cos(uT*(2.2+r.y*2.0)+r.y*20.0))+0.014; if(dot(f/vec2(wd,0.105),f/vec2(wd,0.105))<1.0) c=mix(cLow,cHL,step(f.x,-wd*0.25)); } }
  return c;
}`,
  },
  arcade: {
    code: `
const float GAP=3.3;
float go(){return uT*0.55+uScroll*16.0;}
vec3 near1(vec3 p){ float r=clamp(floor((abs(p.x)-0.75)/3.1),0.0,3.0); return vec3(abs(p.x)-2.3-3.1*r,p.y,mod(p.z,GAP)-GAP*0.5); }
vec2 which(vec3 p){ float r=clamp(floor((abs(p.x)-0.75)/3.1),0.0,3.0); return vec2(floor(p.z/GAP),sign(p.x)*(r+1.0)); }
vec2 map(vec3 p){
  vec2 k=which(p); vec3 q=near1(p); float edge=0.30+GAP*0.5-abs(q.z);
  q.y-=0.05*sin(uT*1.4+k.x*1.9+k.y); q.xz=rot(-0.62)*q.xz;
  vec2 r=vec2(box(q,vec3(0.82,1.15,0.035),0.03),1.0);
  float shelf=box(q+vec3(0.0,1.48,0.0),vec3(0.52,0.10,0.24),0.02); if(shelf<r.x) r=vec2(shelf,2.0);
  if(r.x>edge) r.x=max(edge,0.10);
  float bar=length(vec2(abs(p.x)-0.62,p.y-2.35))-0.045; if(bar<r.x) r=vec2(bar,3.0);
  float g=p.y+1.60; if(g<r.x) r=vec2(g,20.0);
  return r;
}
// a card as it looks from ten steps away: frame, sky, and his face in two halves
vec3 front(vec2 u,float k,float d1){
  float rare=h1(k*1.7+3.0), g=step(0.62,rare), y=u.y*1.2, x=u.x*0.86;
  vec3 frame=g>0.5?mix(cAcc,cHL,step(0.5,fract((u.x+u.y)*1.6-uT*0.35))*0.55):mix(cFar,cLow,step(0.25,rare));
  if(abs(u.x)>0.86||abs(u.y)>0.90) return frame;
  if(u.y<-0.62) return mix(cNear*1.5,frame,step(abs(u.y+0.76),0.045)*step(abs(u.x),0.55));
  vec3 c=mix(cNear*1.6,mix(cFar,cAcc*0.75,g*0.7),floor(clamp(1.0-length(vec2(x,y-0.15)),0.0,1.0)*5.0+d1)/5.0);
  y-=0.14; float s=-0.15*tanh(5.0*(y-0.02)), w=mix(0.40,0.60,smoothstep(-0.85,0.05,y))*mix(1.0,0.80,smoothstep(0.4,0.8,y));
  float d=pow(pow(abs(x)/w,2.6)+pow(abs(y)/0.80,2.6),0.4);
  if(d<1.0){ vec3 a=mix(cHL,cHD,step(s,x)); if(rare>0.90) a=mix(cHL,cAcc,step(x,s)); c=a*(0.72+0.28*step(-0.1,x+y+d1*0.2)); if(d>0.90) c=cNear*0.7;
    if(length(vec2(x+0.25,y-0.11))<0.13) c=cNear*0.6; if(length(vec2(x+0.25,y-0.11))<0.075) c=cAcc; if(abs(y-0.11)<0.045&&abs(x-0.26)<0.15) c=cAcc; if(abs(x)<0.2&&abs(y+0.47)<0.13&&fract(y*13.0)<0.5) c=cNear; if(abs(x-s)<0.022&&y>-0.25) c=cAcc; }
  return c;
}
vec3 scene(vec2 p,float d1){
  vec2 q=(p-vec2(0.0,uAim.y))*uZoom;
  vec3 ro=vec3(uLook.x*0.35,0.10+uLook.y*0.20,-go()), to=ro+vec3(uLook.x*0.9,-0.10,-9.0);
  vec3 w=normalize(to-ro), u=normalize(cross(w,vec3(0,1,0))), v=cross(u,w), rd=normalize(w*1.15+u*q.x+v*q.y);
  float mid=exp(-dot(q,q)*5.0);
  vec3 haze=mix(cTop*0.75,mix(cLow,vec3(1.0),0.35),mid), c=haze; c+=dust(p)*0.5;
  float t=0.3, near=9.0; vec2 h=vec2(1.0,0.0); bool hit=false;
  for(int i=0;i<84;i++){ h=map(ro+rd*t); near=min(near,h.x/t); if(h.x<0.0022*t){hit=true;break;} t+=h.x*0.84; if(t>46.0) break; }
  if(hit){
    vec3 s=ro+rd*t; float fog=1.0-exp(-pow(t/19.0,1.7));
    if(h.y==20.0){
      vec2 g=s.xz/vec2(1.55,GAP*0.5), a=abs(fract(g-0.5)-0.5)/fwidth(g); c=mix(cNear*0.8,cTop,0.55)+cLow*(1.0-min(min(a.x,a.y),1.0))*0.45;
      c+=mix(cLow,cAcc,step(0.5,h1(which(s).x+which(s).y*7.0)))*0.42*smoothstep(1.3,0.2,length((near1(s).xz)*vec2(1.0,0.9))+d1*0.35)+cHL*0.30*smoothstep(0.5,0.0,abs(abs(s.x)-0.62)+d1*0.2);
    }else if(h.y==3.0) c=cHL;
    else{
      vec2 k=which(s); vec3 z=near1(s); z.y-=0.05*sin(uT*1.4+k.x*1.9+k.y); z.xz=rot(-0.62)*z.xz; float id=k.x*3.1+k.y*17.0;
      if(h.y==2.0) c=mix(cHD,cAcc,step(abs(z.y+1.48),0.03))*(0.5+0.5*step(0.0,z.z));
      else if(abs(z.z)<0.030) c=mix(cFar,cHL,0.4);
      else{ vec2 f=vec2(s.x<0.0?-z.x:z.x,z.y)/vec2(0.82,1.15); c=front(f,id,d1); float sw=fract(uT*0.16+h1(id)); c+=0.38*step(abs(f.x*0.7+f.y*0.5-(sw*7.0-3.0)),0.10); }
    }
    c=mix(c,haze,floor(fog*8.0+d1)/8.0);
  }
  return c;
}`,
  },
};

const TAIL = `
void main(){
  float d1=bayer(gl_FragCoord.xy);
  if(d1>=uIn){ o=vec4(0.0); return; }                 // the world dissolves in over the plain sky of the page
  vec2 p=(gl_FragCoord.xy*2.0-uRes)/uRes.y;
  vec3 c=scene(p,d1);
  c=floor(clamp(c,0.0,1.0)*11.0+d1)/11.0;
  c*=0.93+0.07*mod(gl_FragCoord.y,2.0);
  o=vec4(c,1.0);
}`;
const VS = "#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}";
const NAMES = ["uRes", "uLook", "uAim", "uT", "uIn", "uScroll", "uZoom", "uTurn", "uHead", "cTop", "cLow", "cFar", "cNear", "cAcc", "cHL", "cHD"];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FRAME = 1000 / 24; // it is drawn like a cartridge game, and a still page should not keep a laptop warm

/** Where the free part of the screen is: beside the panel when there is room, above it when there is not. */
function framing(world, sheet, w, h) {
  const box = sheet?.getBoundingClientRect(), right = box ? w - box.right : 0, left = box ? box.left : 0, a = w / h;
  const beside = Math.max(left, right) > 230;
  const mid = !beside ? w / 2 : right > left ? box.right + right / 2 : left / 2;
  const x = (mid / w * 2 - 1) * a;
  if (world === "legion") return { x: 0, y: h > w ? 0.2 : 0, zoom: h > w ? 0.8 : 1 };
  if (world === "peaks") return { x: beside ? x : 0, y: h > w ? 0.35 : 0, zoom: 1 };
  if (world === "furnace") return beside ? { x, y: 0, zoom: 1.02 } : { x: a * 0.12, y: h > w ? 0.38 : 0.05, zoom: h > w ? 1.75 : 1.15 };
  if (world === "arcade") return { x: 0, y: h > w ? 0.62 : 0.46, zoom: h > w ? 1.15 : 1 };
  if (world === "hoard") return beside ? { x, y: 0, zoom: 1 } : { x: h > w ? 0 : a * 0.42, y: h > w ? 0.56 : 0.2, zoom: h > w ? 1.75 : 1 };
  if (world === "pad") return beside ? { x, y: 0, zoom: 1.04 } : { x: h > w ? 0 : a * 0.42, y: h > w ? 0.36 : 0, zoom: h > w ? 1.7 : 1.04 };
  return beside ? { x, y: 0, zoom: 1 } : { x: h > w ? 0 : a * 0.42, y: h > w ? 0.42 : 0, zoom: h > w ? 1.75 : 1 };
}

/** Puts the page's world behind it. Without WebGL 2 the page keeps the plain sky from its CSS. */
export function backdrop(name = document.documentElement.dataset.world) {
  const world = WORLDS[name];
  if (!world) return null;
  const canvas = document.createElement("canvas");
  canvas.id = "back";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, depth: false, powerPreference: "low-power" });
  if (!gl) { canvas.remove(); return null; }

  let U = null, prog = null, pix = innerWidth < 700 ? 3 : 3, seen = 0, slow = 0, born = 0, still = false, last = 0, look = [0, 0], want = [0, 0], at = scrollY, timer = 0;
  const sheet = document.querySelector(".sheet"), faces = ["body", "pad", "hoard"].includes(name); // these look at the visitor
  const start = () => {
    prog = gl.createProgram();
    const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); return s; };
    const parts = [add(gl.VERTEX_SHADER, VS), add(gl.FRAGMENT_SHADER, HEAD + world.code + TAIL)];
    gl.linkProgram(prog);
    U = null;
    // ask for the result only once the driver has it, so a slow compiler never freezes the page
    const ext = gl.getExtension("KHR_parallel_shader_compile");
    const check = () => {
      if (gl.isContextLost()) return;
      if (ext && !gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR)) { setTimeout(check, 30); return; }
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn("World failed", parts.map((s) => gl.getShaderInfoLog(s)).join("\n"), gl.getProgramInfoLog(prog)); canvas.remove(); return; }
      gl.useProgram(prog);
      U = Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(prog, n)]));
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, "a");
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      colours();
      size();
      born = performance.now();
      canvas.dataset.ready = "1";
      wake();
    };
    check();
  };
  const colours = () => {
    const css = getComputedStyle(document.body), rgb = (n) => { const h = css.getPropertyValue(n).trim(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
    for (const [u, v] of [["cTop", "--top"], ["cLow", "--low"], ["cFar", "--far"], ["cNear", "--near"], ["cAcc", "--acc"], ["cHL", "--hl"], ["cHD", "--hd"]]) gl.uniform3fv(U[u], rgb(v));
  };
  let frame = { x: 0, y: 0, zoom: 1 };
  const size = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, k = Math.max(pix, Math.ceil(Math.max(w, h) / 900)); // a huge screen gets bigger pixels, not more work
    canvas.width = Math.max(2, Math.ceil(w / k));
    canvas.height = Math.max(2, Math.ceil(h / k));
    gl.viewport(0, 0, canvas.width, canvas.height);
    frame = framing(name, sheet, w, h);
  };
  const paint = (now) => {
    const t = calm ? 8 : now / 1000, depth = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    at += (scrollY - at) * (calm ? 1 : 0.16);
    look = look.map((v, i) => v + (want[i] - v) * 0.10);
    const idle = [Math.sin(t * 0.31) * 0.25, Math.sin(t * 0.23) * 0.15], L = calm ? [0, 0] : look.map((v, i) => Math.max(-1, Math.min(1, v + idle[i])));
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform2f(U.uLook, ...L);
    gl.uniform2f(U.uAim, frame.x, frame.y);
    gl.uniform1f(U.uZoom, frame.zoom);
    gl.uniform1f(U.uT, t);
    gl.uniform1f(U.uIn, calm ? 1.01 : Math.min(1.01, (now - born) / 520));
    gl.uniform1f(U.uScroll, Math.min(1, at / Math.max(depth, innerHeight * 1.2)));
    if (U.uTurn) gl.uniform1f(U.uTurn, name === "spine" ? Math.PI + 0.30 + L[0] * 0.10 : faces ? -0.24 * Math.sign(frame.x || 1) - L[0] * 0.10 : 0);
    if (U.uHead) gl.uniform2f(U.uHead, faces ? 0.1 * Math.sign(frame.x || 1) - L[0] * 0.34 : name === "spine" ? -0.35 : 0, faces ? L[1] * 0.16 : name === "legion" ? 0.10 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const tick = (now) => {
    timer = 0;
    if (!U || document.hidden) return;
    const gap = now - last;
    if (gap >= FRAME - 4) {
      // a machine that cannot keep up gets larger pixels first, and a still picture last
      if (last && gap < 1500 && now - born > 700) { seen++; if (gap > 75) slow++; if (seen === 40) { if (slow > 14) { if (pix < 6) { pix += pix < 4 ? 1 : 2; size(); } else still = true; } seen = slow = 0; } }
      last = now;
      paint(now);
    }
    if ((!calm && !still) || now - born < 700) timer = requestAnimationFrame(tick);
  };
  const wake = () => { if (!timer && U) { last = 0; timer = requestAnimationFrame(tick); } };
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); U = null; });
  canvas.addEventListener("webglcontextrestored", start);
  document.addEventListener("visibilitychange", wake);
  addEventListener("pageshow", wake);
  addEventListener("resize", () => { if (U) { size(); wake(); } });
  addEventListener("scroll", () => { if (calm || still) wake(); }, { passive: true });
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") want = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; }, { passive: true });
  if (sheet) new ResizeObserver(() => { if (U) frame = framing(name, sheet, canvas.clientWidth, canvas.clientHeight); }).observe(sheet);
  start();
  return canvas;
}
backdrop();
