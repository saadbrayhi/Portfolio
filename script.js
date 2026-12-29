const menu = document.querySelector("button");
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

// Sweep a circular mesh along a trefoil. Paint from back to front once per resize.
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const { sin, cos, PI, hypot } = Math;
function center(t) {
  const r = 2 + 0.89 * cos(3 * t);
  return [r * cos(2 * t - 0.5), r * sin(2 * t - 0.5), 1.35 * sin(3 * t)];
}
function ring(t) {
  const [x, y, z] = center(t);
  const delta = center(t + 0.001).map((v, i) => v - [x, y, z][i]);
  const [a, b, c] = delta.map((v) => v / hypot(...delta));
  const d = hypot(a, b);
  return Array.from({ length: 49 }, (_, i) => {
    const angle = (2 * PI * i) / 48;
    const u = 0.72 * cos(angle),
      v = 0.72 * sin(angle);
    return [
      x + (b * u + a * c * v) / d,
      y + (b * c * v - a * u) / d,
      z - d * v,
    ];
  });
}
function draw() {
  const size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
  if (!size || (canvas.width === size && canvas.height === size)) return;
  canvas.width = canvas.height = size;
  const scale = size / 7.7;
  ctx.setTransform(scale, 0, 0, scale, size * 0.465, size * 0.485);
  const faces = [];
  let last = ring(0);
  for (let i = 1; i <= 320; i++) {
    const next = ring((i * 2 * PI) / 320);
    for (let j = 0; j < 48; j++) {
      const points = [last[j], next[j], next[j + 1], last[j + 1]];
      faces.push({
        points,
        z: points.reduce((s, p) => s + p[2], 0) / 4,
        light: sin((j * PI) / 24),
      });
    }
    last = next;
  }
  ctx.lineWidth = 0.008;
  for (const { points, z, light } of faces.sort((a, b) => a.z - b.z)) {
    const brightness = Math.round(40 + 14 * z - 14 * light);
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = `hsl(224 89% ${Math.max(6, brightness * 0.32)}%)`;
    ctx.fill();
    ctx.strokeStyle = `hsl(${224 - z * 6} 100% ${brightness}%)`;
    ctx.stroke();
  }
}
new ResizeObserver(draw).observe(canvas);
