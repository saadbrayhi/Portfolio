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
  // Two faint particle trails circulate on tilted orbits.
  for (let i = 0; i < 1500; i++) points.push(i / 1500, 0, 0, 4);
  return new Float32Array(points);
}

const art = document.querySelector(".art");
const canvas = art.querySelector("canvas");
const pause = art.querySelector(".pause");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const gl = canvas.getContext("webgl2", { antialias: false, depth: false });
if (gl) startMonogram();

function startMonogram() {
  const program = gl.createProgram();
  function shader(type, source) {
    const stage = gl.createShader(type);
    gl.shaderSource(
      stage,
      "#version 300 es\nprecision highp float;\n" + source,
    );
    gl.compileShader(stage);
    if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(stage));
    gl.attachShader(program, stage);
  }
  shader(
    gl.VERTEX_SHADER,
    `
 layout(location=0) in vec4 particle;
 uniform vec3 pointer;
 uniform float size, time, wave;
 out vec3 light;
 float hash(float x){return fract(sin(x*12.9898)*43758.5453);}
 mat2 rotate(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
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
   if(kind==4.){
     float a=particle.x*6.2831853+time*.25;
     float width=seed.x>.65?.045:.006;
     p=rotate(.48)*vec2(.99*cos(a),(.48+width)*sin(a));
     intensity=(.06+.42*pow(.5+.5*cos(2.*a-time*.95),12.))*smoothstep(.38,.58,abs(p.y)+.15*abs(p.x));
     diameter=1.6+seed.z;
   }else if(kind==3.){
     // Dust follows small independent orbits.
     p+=.036*vec2(cos(time*.45+seed.y*20.),sin(time*.54+seed.z*20.));
     intensity=(.065+.55*sparkle)*(1.-smoothstep(.78,1.,depth));
     diameter=1.2+3.4*seed.x;
   }else{
     // Rotate the extruded mark in two axes, keeping the front face legible.
     vec3 v=vec3(p,.12-depth*.24);
     v.xz=rotate(-.27+.09*sin(time*.72)-pointer.x*.19*pointer.z)*v.xz;
     v.yz=rotate(-.32+.08*cos(time*.56)-pointer.y*.19*pointer.z)*v.yz;
     p=v.xy*(1.+.09*v.z);
     p.y+=.018*sin(time*.94);
     if(kind==1.) intensity=1.08;
     if(kind==0.) intensity*=1.19;
     if(kind==2.) intensity=.12+.18*(1.-depth);
     p+=.004*(seed.xy-.5);
     if(seed.x>.963){
       p+=.15*pow(seed.z,3.)*vec2(cos(seed.y*48.+time*.45),sin(seed.y*48.+time*.45));
       intensity*=.75;
     }
   }

   // Each point converges from a spiral, then can unwind into a travelling wave.
   float spread=1.-smoothstep(.0,1.16+seed.x*.8,time);
   vec2 start=rotate(6.283*seed.y+spread*2.)*vec2(.22+seed.z*.86,0.);
   p=mix(p,start,spread);
   float u=seed.x*2.-1.;
   float phase=u*4.5-time*1.6+seed.y*2.7;
   vec2 ribbon=vec2(u,-.24+.18*sin(phase)+.13*cos(u*3.+seed.y*5.+time)+.063*(seed.z-.5));
   p=mix(p,ribbon,wave);

   vec2 delta=p-pointer.xy;
   float dist=length(delta);
   float push=(1.-smoothstep(.0,.29,dist))*pointer.z;
   p+=rotate((seed.y-.5)*1.9)*delta/max(.001,dist)*push*(.10+.24*seed.z);
   vec3 hue=mix(vec3(.05,.66,1.),vec3(.55,.22,1.),smoothstep(-.8,.85,p.x-p.y*.6));
   hue+=vec3(.28,.2,.05)*sparkle;
   if(kind==2.)hue*=vec3(.45,.52,1.);
   if(kind==1.)hue+=vec3(.26,.28,.12);
   light=hue*intensity*(1.+.55*push)*(1.-.62*wave)*(1.-.45*spread);
   gl_Position=vec4(p,0.,1.);
   gl_PointSize=max(1.6,diameter*size/560.);
 }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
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
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const points = makeParticles();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  const uniform = (name) => gl.getUniformLocation(program, name);
  const pointer = uniform("pointer"),
    time = uniform("time"),
    wave = uniform("wave"),
    size = uniform("size");
  let x = 0,
    y = 0,
    tx = 0,
    ty = 0,
    strength = 0,
    hover = false;
  let seconds = motion.matches ? 2 : 0,
    scroll = 0,
    last = 0,
    frame,
    visible = false,
    paused = false;
  function draw() {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3f(pointer, x, y, strength);
    gl.uniform1f(time, seconds);
    gl.uniform1f(wave, scroll);
    gl.uniform1f(size, canvas.width);
    gl.drawArrays(gl.POINTS, 0, points.length / 4);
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
        Math.max(0, (82 - box.top) / (box.width * 0.27)),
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
      seconds = Math.max(2, seconds);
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
      1200,
      Math.round(canvas.clientWidth * Math.max(1.6, devicePixelRatio)),
    );
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw();
    art.classList.add("ready");
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(art);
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
  pause.onclick = () => {
    paused = !paused;
    if (paused) seconds = Math.max(seconds, 2);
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
