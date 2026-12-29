const menu = document.querySelector("nav button");
const links = document.querySelector("#links");
function toggle(open) {
  links.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
menu.onclick = () => {
  toggle(!links.classList.contains("open"));
  if (links.classList.contains("open")) links.querySelector("a").focus();
};
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) toggle(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && links.classList.contains("open")) {
    toggle(false);
    menu.focus();
  }
});
const anchors = [...links.querySelectorAll("a")];
function highlight() {
  let current = anchors
    .filter(
      (a) => document.querySelector(a.hash).getBoundingClientRect().top <= 140,
    )
    .pop();
  anchors.forEach((a) =>
    a === current
      ? a.setAttribute("aria-current", "location")
      : a.removeAttribute("aria-current"),
  );
}
window.addEventListener("scroll", highlight, { passive: true });
highlight();

// A slanted, geometric monogram. Separate contours make the two counters in B
// available both for the face mask and for the illuminated sides of the letters.
const contours = [
  "M 202 0 L 178 48 H 79 C 49 48 48 88 78 88 H 128 C 218 88 217 230 124 230 H 0 L 24 182 H 122 C 150 182 151 140 123 140 H 75 C -18 140 -15 0 77 0 Z",
  "M 220 0 H 338 C 407 0 420 78 380 111 C 426 143 408 230 336 230 H 200 L 210 182 V 48 Z",
  "M 264 48 H 327 C 357 48 355 91 327 91 H 264 Z",
  "M 264 137 H 331 C 362 137 360 182 331 182 H 264 Z",
];

function makeParticles() {
  const mask = document.createElement("canvas");
  mask.width = 410;
  mask.height = 232;
  const ctx = mask.getContext("2d");
  ctx.fill(new Path2D(contours.join(" ")), "evenodd");
  const pixels = ctx.getImageData(0, 0, mask.width, mask.height).data;
  const points = [];
  // Coordinates are normalized to the square canvas, with positive y pointing up.
  function letter(x, y, depth, kind) {
    points.push(
      (x - 202 + (115 - y) * 0.17) / 265,
      (115 - y) / 265,
      depth,
      kind,
    );
  }
  for (let y = 1; y < 230; y += 2.7) {
    for (let x = 1; x < 410; x += 2.7) {
      if (pixels[(Math.floor(y) * mask.width + Math.floor(x)) * 4 + 3] > 128)
        letter(x, y, 0, 0);
    }
  }
  const edge = document.createElementNS("http://www.w3.org/2000/svg", "path");
  for (const contour of contours) {
    edge.setAttribute("d", contour);
    const length = edge.getTotalLength();
    for (let i = 0; i < length; i += 2.5) {
      const { x, y } = edge.getPointAtLength(i);
      letter(x, y, 0, 1);
      for (let layer = 1; layer <= 9; layer++) letter(x, y, layer / 9, 2);
    }
  }
  // A loose halo of dust beyond the letterforms.
  for (let i = 0; i < 1450; i++) {
    const angle = i * 2.39996,
      radius = Math.sqrt((i + 0.5) / 1450);
    points.push(radius * Math.cos(angle), radius * Math.sin(angle), radius, 3);
  }
  return new Float32Array(points);
}

const art = document.querySelector(".art");
const canvas = art.querySelector("canvas");
const pause = art.querySelector(".pause");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const gl = canvas.getContext("webgl2", { antialias: false, depth: true });

// One path drives the fabric and the particles departing from its surface.
const ribbonPath = `
  uniform vec3 pointer;
  uniform float time, formation;
  mat2 turn(float a){ return mat2(cos(a),sin(a),-sin(a),cos(a)); }
  vec3 ribbon(float t,float v){
    float beat=time*.83;
    float a=mix(.735+.025*sin(beat),.885,formation);
    float b=.345+.026*sin(beat*1.3);
    float c=.644+.035*sin(beat);
    float y=mix(b*sin(2.*t),-c*cos(t)+.054*sin(3.*t+beat),formation);
    // At the fold the projected tangent reverses. Blend the endpoint frames
    // instead of normalizing the intermediate tangent at the cusp.
    vec3 tangentA=normalize(vec3(a*cos(t),2.*b*cos(2.*t),-.35*sin(t)));
    vec3 tangentB=normalize(vec3(a*cos(t),c*sin(t)+.162*cos(3.*t+beat),-.35*sin(t)));
    vec3 sideA=normalize(vec3(-tangentA.y,tangentA.x,0.));
    vec3 sideB=normalize(vec3(-tangentB.y,tangentB.x,0.));
    vec3 center=vec3(a*sin(t),y,.35*cos(t));
    vec3 across=mix(sideA,sideB,formation);
    vec3 up=mix(cross(tangentA,sideA),cross(tangentB,sideB),formation);
    float twist=.92*sin(2.*t-beat*.52)+.3*cos(t+beat)+.24;
    float width=mix(.172+.028*sin(t*4.-beat),.079+.03*cos(4.*t-beat),formation);
    vec2 section=turn(twist)*vec2(v*width,(.071*v*v+.014*sin(v*4.+t*3.-beat))*(1.-.57*formation));
    vec3 p=center+section.x*across+section.y*up;
    p.yz=turn((.14*sin(beat*.8)-.28*pointer.y*pointer.z)*(1.-.62*formation))*p.yz;
    p.xz=turn((.095*cos(beat)+.24*pointer.x*pointer.z)*(1.-.48*formation))*p.xz;
    p.xy=turn(.42+.075*sin(beat*.65)-formation*.18)*p.xy;
    p.xy*=.96+.07*p.z;
    float d=distance(pointer.xy,p.xy);
    p.xy+=.12*(p.xy-pointer.xy)*pointer.z*exp(-10.*d*d);
    return p;
  }
`;

function createPass(vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, ribbonPath + vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const stage = gl.createShader(type);
    gl.shaderSource(
      stage,
      "#version 300 es\nprecision highp float;\n" + source,
    );
    gl.compileShader(stage);
    if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(stage));
    gl.attachShader(program, stage);
    gl.deleteShader(stage);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const uniform = (name) => gl.getUniformLocation(program, name);
  return {
    program,
    vao,
    pointer: uniform("pointer"),
    time: uniform("time"),
    formation: uniform("formation"),
  };
}
function upload(data, width) {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, width, gl.FLOAT, false, 0, 0);
}

function startArtwork() {
  const silk = createPass(
    `
    layout(location=0) in vec2 uv;
    out vec3 pos;
    out vec2 st;
    void main(){
      st=vec2(uv.x*6.2831853,uv.y);
      pos=ribbon(st.x,st.y);
      gl_Position=vec4(pos.xy,-pos.z,1.);
    }
  `,
    `
  uniform float time, formation;
  uniform vec3 pointer;
  in vec3 pos;
  in vec2 st;
  out vec4 color;
  void main(){
    float t=st.x, v=st.y, w=abs(v);
    vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
    float rim=pow(1.-abs(normal.z),2.);
    float phase=3.*t-time*1.65+v*.85;
    float gleam=pow(.5+.5*cos(phase),7.);
    float shine=pow(.5+.5*cos(10.*v+3.*sin(2.*t+v-time*.8)),4.);
    float hue=smoothstep(-.79,.74,pos.x+.17*sin(phase)+.22*v);
    vec3 cyan=vec3(.055,.82,1.);
    vec3 blue=vec3(.115,.32,1.);
    vec3 violet=vec3(.65,.23,1.);
    vec3 ink=mix(mix(cyan,blue,smoothstep(.0,.51,hue)),violet,smoothstep(.45,1.,hue));
    float u=v*mix(22.,11.,formation)+.22*sin(t*4.+v*6.-time);
    float aa=max(fwidth(u),.001);
    float line=1.-smoothstep(.01,.02+aa*.65,abs(fract(u+.5)-.5));
    line=mix(line,.21,smoothstep(.42,.93,aa));
    float edge=exp(-40.*abs(w-1.));
    float fall=1.-smoothstep(1.,1.5,w);
    float outer=smoothstep(1.,1.045,w);
    float spec=.26*gleam+.15*shine+.65*edge+.42*rim;
    spec+=.36*pointer.z*exp(-13.*dot(pos.xy-pointer.xy,pos.xy-pointer.xy));
    vec3 tone=mix(ink,vec3(.92,.98,1.),min(.93,spec*1.16));
    float depth=smoothstep(-.58,.4,pos.z);
    float fiber=.74+.26*sin(v*61.+.9*sin(phase));
    float light=(.18+.38*gleam+.23*shine+1.28*line*fiber+.45*spec+.9*edge)*(.43+.69*depth);
    float alpha=mix(.93,0.,outer);
    vec3 rgb=tone*light*fall*(1.-.16*formation)*mix(1.,.45,outer);
    color=vec4(rgb,max(alpha,max(rgb.r,max(rgb.g,rgb.b))));
  }`,
  );
  const points = [],
    indices = [],
    rows = 320,
    cols = 36;
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      points.push(i / rows, (3 * j) / cols - 1.5);
      if (i < rows && j < cols) {
        const a = i * (cols + 1) + j,
          b = a + cols + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  upload(new Float32Array(points), 2);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint16Array(indices),
    gl.STATIC_DRAW,
  );
  const dust = createPass(
    `
 layout(location=0) in vec4 particle;

 uniform float size;
 out vec3 light;
 float hash(float x){return fract(sin(x*12.9898)*43758.5453);}

 void main(){
   float id=float(gl_VertexID)+1.;
   vec3 seed=vec3(hash(id),hash(id+.7),hash(id+3.5));
   vec2 p=particle.xy;
   float depth=particle.z;
   float kind=particle.w;
   float pulse=sin(time*1.4+p.x*4.+p.y*3.);
   float sparkle=pow(.5+.5*sin(seed.y*60.+time*2.),8.);
   float intensity=.38+seed.z*.48+.14*pulse;
   float diameter=3.1+seed.x*1.45;
   if(kind==3.){
     // Dust follows small independent orbits.
     p+=.036*vec2(cos(time*.45+seed.y*20.),sin(time*.54+seed.z*20.));
     intensity=(.065+.55*sparkle)*(1.-smoothstep(.78,1.,depth));
     diameter=1.2+3.4*seed.x;
   }else{
     // Rotate the extruded mark in two axes, keeping the front face legible.
     vec3 v=vec3(p,.12-depth*.24);
     v.xz=turn(-.27+.09*sin(time*.72)-pointer.x*.19*pointer.z)*v.xz;
     v.yz=turn(-.32+.08*cos(time*.56)-pointer.y*.19*pointer.z)*v.yz;
     p=.785*v.xy*(1.+.09*v.z);
     p.y+=.018*sin(time*.94);
     if(kind==1.) intensity=1.08;
     if(kind==0.) intensity*=1.32;
     if(kind==2.) intensity=.12+.18*(1.-depth);
     p+=.004*(seed.xy-.5);
     if(seed.x>.963){
       p+=.15*pow(seed.z,3.)*vec2(cos(seed.y*48.+time*.45),sin(seed.y*48.+time*.45));
       intensity*=.75;
     }
   }


   float settle=smoothstep(seed.x*.38,.59+.41*seed.x,formation);
   if(kind<3. && settle<1.){
     float t=6.2831853*seed.y+time*.38;
     vec2 origin=ribbon(t,seed.z*2.-1.).xy;
     vec2 drift=vec2(cos(t*4.),sin(t*4.))*.16*sin(3.14159*settle);
     p=mix(origin,p,settle)+drift;
     intensity*=.045+.955*settle;
   }
   vec2 delta=p-pointer.xy;
   float dist=length(delta);
   float push=(1.-smoothstep(.0,.24,dist))*pointer.z*settle;
   p+=turn((seed.y-.5)*1.9)*delta/max(.001,dist)*push*(.07+.17*seed.z);
   vec3 hue=mix(vec3(.05,.66,1.),vec3(.55,.22,1.),smoothstep(-.8,.85,p.x-p.y*.6));
   hue+=vec3(.28,.2,.05)*sparkle;
   if(kind==2.)hue*=vec3(.45,.52,1.);
   if(kind==1.)hue+=vec3(.26,.28,.12);
   light=hue*intensity*(1.+.55*push);
   gl_Position=vec4(p,0.,1.);
   gl_PointSize=max(1.6,diameter*size/649.);
 }`,

    `
 in vec3 light;
 out vec4 color;
 void main(){
   vec2 v=gl_PointCoord*2.-1.;
   float r=dot(v,v);
   float strength=exp(-5.*r)+.12*(1.-smoothstep(.0,1.,r));
   color=vec4(light*strength,max(light.r,max(light.g,light.b))*strength);
 }`,
  );

  const particles = makeParticles();
  upload(particles, 4);
  const size = gl.getUniformLocation(dust.program, "size");
  gl.enable(gl.BLEND);
  let x = 0,
    y = 0,
    tx = 0,
    ty = 0,
    strength = 0,
    hover = false;
  let seconds = motion.matches ? 4 : 0,
    scroll = 0,
    last = 0,
    frame,
    visible = false,
    paused = false;

  let replay = 0;
  function bind(pass, formation) {
    gl.useProgram(pass.program);
    gl.bindVertexArray(pass.vao);
    gl.uniform3f(pass.pointer, x, y, strength);
    gl.uniform1f(pass.time, seconds);
    gl.uniform1f(pass.formation, formation);
  }
  function smooth(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }
  function draw() {
    const intro = smooth((seconds - 0.86) / 1.74);
    const elapsed = seconds - replay;
    const cycle = replay
      ? smooth(elapsed / 1.15) * (1 - smooth((elapsed - 2) / 1.65))
      : 0;
    const formation = motion.matches ? 1 : intro * (1 - cycle) * (1 - scroll);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    bind(silk, formation);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    bind(dust, formation);
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform1f(size, canvas.width);
    gl.drawArrays(gl.POINTS, 0, particles.length / 4);
  }
  function tick(now) {
    if (now - last >= 1000 / 45) {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      seconds += dt;
      const ease = 1 - Math.exp(-dt * 11);
      x += (tx - x) * ease;
      y += (ty - y) * ease;
      strength += (Number(hover) - strength) * ease;
      // Use the artwork's own position: on phones it follows the introduction.
      const box = canvas.getBoundingClientRect();
      const target = Math.min(
        1,
        Math.max(0, (70 - box.top) / (box.width * 0.32)),
      );
      scroll += (target - scroll) * ease;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (gl.isContextLost()) return;
    if (motion.matches) {
      seconds = 4;
      replay = 0;
      strength = scroll = 0;
    }
    draw();
    last = performance.now();
    if (visible && !paused && !motion.matches && !document.hidden)
      frame = requestAnimationFrame(tick);
  }
  new ResizeObserver(() => {
    if (gl.isContextLost()) return;
    canvas.width = canvas.height = Math.min(
      1024,
      Math.round(canvas.clientWidth * Math.max(1.6, devicePixelRatio)),
    );
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw();
    art.classList.add("ready");
  }).observe(canvas);
  new IntersectionObserver(
    ([entry]) => {
      visible =
        entry.isIntersecting && (seconds > 0 || entry.intersectionRatio >= 0.4);
      sync();
    },
    { threshold: [0, 0.4] },
  ).observe(art);
  document.addEventListener("visibilitychange", sync);
  motion.addEventListener("change", sync);
  function track(event) {
    const box = canvas.getBoundingClientRect();
    tx = ((event.clientX - box.left) * 2) / box.width - 1;
    ty = 1 - ((event.clientY - box.top) * 2) / box.height;
    if (!hover) {
      x = tx;
      y = ty;
    }
    hover = true;
  }
  canvas.addEventListener("pointermove", track);
  canvas.addEventListener("pointerdown", track);
  for (const name of ["pointerleave", "pointercancel", "pointerup"]) {
    canvas.addEventListener(name, (event) => {
      if (name !== "pointerup" || event.pointerType !== "mouse") hover = false;
    });
  }
  const replayButton = art.querySelector(".replay");
  function restart() {
    if (motion.matches || paused) return;
    if (seconds < 2.6 || (replay && seconds - replay < 3.65)) {
      seconds = replay = 0;
      return;
    }
    replay = seconds;
  }
  replayButton.onclick = restart;
  canvas.onclick = restart;
  pause.onclick = () => {
    paused = !paused;
    replayButton.disabled = paused;

    pause.setAttribute(
      "aria-label",
      paused ? "Play animation" : "Pause animation",
    );
    pause.classList.toggle("paused", paused);
    sync();
  };
  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    art.classList.remove("ready");
  });
}
if (gl) startArtwork();
