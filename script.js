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

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const art = document.querySelector(".art");
const canvas = art.querySelector("canvas");
const pause = document.querySelector(".pause");
const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
if (gl) startSculpture();

function startSculpture() {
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
  // Sweep a tube around a trefoil, keeping the cross section normal to its tangent.
  shader(
    gl.VERTEX_SHADER,
    `
 layout(location=0) in vec2 uv;
 uniform vec3 angles;
 out vec3 N;
 out vec3 P;
 out vec2 coord;
 mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 vec3 curve(float t){
   float r=2.+.88*cos(3.*t);
   return vec3(r*cos(2.*t-.5),r*sin(2.*t-.5),1.35*sin(3.*t));
 }
 vec3 turn(vec3 v){
   v.yz=rot(angles.x)*v.yz;
   v.xz=rot(angles.y)*v.xz;
   v.xy=rot(angles.z)*v.xy;
   return v;
 }
 void main(){
   coord=uv;
   vec2 a=uv*6.2831853;
   vec3 tangent=normalize(curve(a.x+.001)-curve(a.x-.001));
   vec3 side=normalize(cross(tangent,vec3(0,0,1)));
   vec3 normal=side*cos(a.y)+cross(side,tangent)*sin(a.y);
   N=turn(normal);
   P=turn(curve(a.x)+.72*normal);
   gl_Position=vec4((P.x-.19)/3.96,-P.y/3.96,-P.z*.19,1.);
 }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `
 in vec3 N;
 in vec3 P;
 in vec2 coord;
 out vec4 color;
 uniform float time;
 void main(){
   vec3 n=normalize(N);
   vec3 r=reflect(vec3(0,0,-1),n);
   float rim=pow(1.-abs(n.z),2.);
   float band=dot(r,normalize(vec3(-.4,-.8,.45)));
   float sheen=pow(max(0.,1.-abs(band-.48)),10.);
   float edge=pow(max(0.,1.-abs(band+.68)),14.);
   float wave=cos(6.2831853*coord.x*3.-time);
   vec3 base=mix(vec3(.05,.14,.76),vec3(.22,.075,.68),.5+.5*sin(P.x+P.y));
   vec3 c=base*(.65+.48*band+.24*wave)+vec3(.28,.75,1.)*sheen+vec3(.49,.24,1.)*edge;
   vec2 grid=coord*vec2(210.,36.);
   vec2 line=abs(fract(grid-.5)-.5)/max(fwidth(grid),vec2(.001));
   vec2 wire=1.-smoothstep(vec2(.0),vec2(1.15),line);
   c+=vec3(.25,.56,.98)*(wire.x*.48+wire.y*.85)*(.65+.35*wave);
   c+=vec3(.4,.74,1.)*rim;
   c*=smoothstep(-3.6,1.2,P.z)*.78+.27;
   color=vec4(c,1.);
 }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const rows = 256,
    cols = 64,
    vertices = [],
    indices = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      vertices.push(i / rows, j / cols);
      if (i < rows && j < cols) {
        const a = i * (cols + 1) + j,
          b = a + cols + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  function upload(target, data) {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, data, gl.STATIC_DRAW);
  }
  upload(gl.ARRAY_BUFFER, new Float32Array(vertices));
  upload(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices));
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.DEPTH_TEST);
  const angles = gl.getUniformLocation(program, "angles"),
    time = gl.getUniformLocation(program, "time");
  let x = 0,
    y = 0,
    tx = 0,
    ty = 0,
    t = 0,
    last = 0,
    frame,
    visible = false,
    paused = false;
  function draw() {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(
      angles,
      0.15 * Math.sin(t * 0.6) + y,
      0.18 * Math.sin(t * 0.48) + x,
      0.14 * Math.sin(t * 0.36),
    );
    gl.uniform1f(time, t);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  }
  function tick(now) {
    if (now - last >= 32) {
      t += Math.min(now - last, 60) / 1000;
      last = now;
      x += (tx - x) * 0.11;
      y += (ty - y) * 0.11;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (motion.matches) {
      t = x = y = 0;
    }
    draw();
    if (visible && !paused && !motion.matches && !document.hidden)
      frame = requestAnimationFrame(tick);
  }
  new ResizeObserver(() => {
    const size = Math.min(
      1024,
      Math.round(canvas.clientWidth * devicePixelRatio),
    );
    canvas.width = canvas.height = size;
    gl.viewport(0, 0, size, size);
    draw();
    art.classList.add("ready");
  }).observe(canvas);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    sync();
  }).observe(art);
  document.addEventListener("visibilitychange", sync);
  motion.addEventListener("change", sync);
  const hero = document.querySelector(".hero");
  hero.onpointermove = (e) => {
    if (e.pointerType === "touch") return;
    const box = hero.getBoundingClientRect();
    tx = ((e.clientX - box.left) / box.width - 0.5) * 0.8;
    ty = ((e.clientY - box.top) / box.height - 0.5) * 0.65;
  };
  hero.onpointerleave = () => {
    tx = ty = 0;
  };
  pause.onclick = () => {
    paused = !paused;
    pause.setAttribute(
      "aria-label",
      paused ? "Play animation" : "Pause animation",
    );
    pause.textContent = paused ? "▶" : "Ⅱ";
    sync();
  };
  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    art.classList.remove("ready");
  });
}
