'use strict';

/* живые фоны: шейдеры, красятся двумя цветами темы */
const Live = (() => {
  const HEAD = `precision highp float;
uniform vec2 R; uniform float T; uniform vec3 A; uniform vec3 B;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
mat2 rot(float a){ float s=sin(a),c=cos(a); return mat2(c,-s,s,c); }
vec3 ink(float v){ v=clamp(v,0.,1.2); vec3 c=mix(A,B,min(v,1.)); c+=max(v-.92,0.)*(1.-c)*1.6; return c+(hash(gl_FragCoord.xy+.5)-.5)/170.; }
`;
  const KINDS = {
    silk: {
      name: 'шёлк', scale: .7, src: `
float fold(vec2 p){ float t=T*.06;
  p*=rot(-.62); p*=1.22; p+=vec2(.7,.2);
  for(int i=1;i<5;i++){ float f=float(i);
    p.x+=.62/f*sin(f*1.45*p.y+t*1.1+f*1.9);
    p.y+=.40/f*cos(f*1.65*p.x-t*.8+f*.7); }
  return .5+.5*sin(p.x*2.1+p.y*.9); }
void main(){ vec2 p=(gl_FragCoord.xy-.5*R)/R.y; vec2 uv=gl_FragCoord.xy/R; vec2 e=vec2(.006,0.);
  float a=fold(p),dx=fold(p+e.xy)-a,dy=fold(p+e.yx)-a;
  vec3 n=normalize(vec3(-dx,-dy,.0105)); vec3 l=normalize(vec3(.55,.62,.42));
  float dif=max(dot(n,l),0.); float sp=pow(max(dot(reflect(-l,n),vec3(0,0,1)),0.),14.);
  float fade=smoothstep(.05,1.,uv.x*.78+uv.y*.34);
  float v=(.045+.46*dif*dif+.74*sp)*mix(.10,1.,fade);
  gl_FragColor=vec4(ink(v),1.); }` },
    glass: {
      name: 'рёбра', scale: .8, src: `
float glow(vec2 p){ float t=T*.07;
  vec2 a=p-vec2(.55+.22*sin(t),.12+.16*cos(t*.8)); vec2 b=p-vec2(-.35+.3*cos(t*.6),-.42+.1*sin(t*.9));
  float ring=abs(length(a*vec2(1.,.86))-.46);
  return .95*exp(-ring*ring*26.)+.26*exp(-dot(a,a)*3.2)+.34*exp(-dot(b,b)*5.); }
void main(){ vec2 p=(gl_FragCoord.xy-.5*R)/R.y; float n=15.;
  float x=p.x*n; float c=floor(x)+.5; float k=x-c;
  vec2 q=vec2(c/n+k*.62*(1.+abs(k)*1.1),p.y+k*k*.05);
  float v=glow(q);
  float side=smoothstep(.5,.30,abs(k));
  v*=mix(.55,1.,side); v+=.05*smoothstep(.40,.5,k)*(.3+v*4.); v+=.012;
  v*=mix(.30,1.,smoothstep(1.02,.42,length((p-vec2(.52,-.08))*vec2(.86,1.12))));
  gl_FragColor=vec4(ink(v*.86),1.); }` },
    map: {
      name: 'рельеф', scale: 1, ext: true, src: `
float land(vec2 p){ float t=T*.018; float s=0.,a=.58; p+=vec2(3.1,1.7);
  for(int i=0;i<4;i++){ s+=a*noise(p+t*float(i+1)*.6); p=rot(.6)*p*1.92+vec2(1.7,9.2); a*=.42; } return s; }
void main(){ vec2 p=(gl_FragCoord.xy-.5*R)/R.y; vec2 uv=gl_FragCoord.xy/R; vec2 e=vec2(1.2/R.y,0.);
  float a=land(p*1.5); float g=length(vec2(land((p+e.xy)*1.5)-a,land((p+e.yx)*1.5)-a))/1.2;
  float n=22.; float w=max(g*n,1e-5); float f=a*n;
  float d=abs(fract(f+.5)-.5)/w; float big=step(abs(mod(floor(f+.5),5.)),.5);
  float line=smoothstep(mix(.95,1.35,big),mix(.15,.45,big),d);
  float fade=mix(.18,1.,smoothstep(-.1,1.,uv.x*.7+uv.y*.4));
  float v=line*mix(.20,.62,big)*fade+smoothstep(.35,.95,a)*.07*fade;
  gl_FragColor=vec4(ink(v),1.); }` },
    range: {
      name: 'хребты', scale: 1, src: `
void main(){ vec2 uv=gl_FragCoord.xy/R; float asp=R.x/R.y; float px=1./R.y; float t=T*.05; float v=0.;
  float x=(uv.x-.5)*asp; float shut=0.;
  for(int i=0;i<34;i++){ float f=float(i); float y0=.06+f*.0215;
    float env=exp(-pow((x-.34)*1.35,2.)*2.4);
    float hgt=(pow(noise(vec2(x*3.2+f*.31,f*.42+t)),1.6)*.15+noise(vec2(x*11.+f*1.7,f*.9-t*1.4))*.030*(.4+env))*env+noise(vec2(x*26.+f*5.,f))*.0035;
    float y=y0+hgt; float d=uv.y-y;
    float ln=smoothstep(1.5*px,.2*px,abs(d));
    v+=ln*(1.-shut)*(.20+.80*env)*mix(.95,.42,f/34.);
    shut=max(shut,step(d,0.)); }
  gl_FragColor=vec4(ink(v*.92),1.); }` }
  };

  function engine(canvas) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
    if (!gl) return null;
    const progs = {};
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    function prog(kind) {
      if (progs[kind]) return progs[kind];
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }'));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, HEAD + KINDS[kind].src));
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
      return progs[kind] = { p, u: Object.fromEntries(['R', 'T', 'A', 'B'].map(n => [n, gl.getUniformLocation(p, n)])) };
    }
    return (kind, w, hh, t, a, b) => {
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
      const { p, u } = prog(kind);
      gl.viewport(0, 0, w, hh); gl.useProgram(p); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(u.R, w, hh); gl.uniform1f(u.T, t);
      gl.uniform3fv(u.A, hex2rgb(a).map(v => v / 255)); gl.uniform3fv(u.B, hex2rgb(b).map(v => v / 255));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  let draw, canvas, raf = 0, last = 0, T0 = 40 + Math.random() * 400, cur = null;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 31) return;
    T0 += Math.min(.1, (now - last) / 1000) * cur.speed; last = now;
    paint();
  }
  function paint() {
    if (!cur || !draw) return;
    const k = KINDS[cur.kind].scale * Math.min(devicePixelRatio || 1, 1.5);
    draw(cur.kind, Math.max(2, Math.round(innerWidth * k)), Math.max(2, Math.round(innerHeight * k)), T0, cur.a, cur.b);
  }
  function start(cv, kind, a, b, speed) {
    if (canvas !== cv) { canvas = cv; draw = engine(cv); }
    if (!draw) return false;
    cur = { kind: KINDS[kind] ? kind : 'silk', a, b, speed };
    cancelAnimationFrame(raf); paint();
    if (speed > 0 && !calm() && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
    return true;
  }
  function stop() { cancelAnimationFrame(raf); cur = null; }
  addEventListener('resize', () => cur && paint());
  document.addEventListener('visibilitychange', () => {
    if (!cur) return;
    cancelAnimationFrame(raf);
    if (!document.hidden && cur.speed > 0 && !calm()) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });

  let small;
  function thumb(kind, a, b, t = 64, w = 320, hh = 200) {
    small ||= (() => { const c = h('canvas'); return { c, d: engine(c) }; })();
    if (!small.d) return '';
    small.d(kind, w, hh, t, a, b);
    return small.c.toDataURL('image/jpeg', .85);
  }
  return { KINDS, start, stop, thumb };
})();
