// Adapted from React Bits MetaBalls (https://reactbits.dev/r/MetaBalls-TS-TW.json).
// Use the classic inverse-square field on Lotus' 2D canvas so that the liquid
// responds only to the pointer, time and audio levels.
const fract = (x: number) => x - Math.floor(x);

const hash31 = (p: number) => {
  const r = [p * 0.1031, p * 0.103, p * 0.0973].map(fract);
  const dot = r[0] * (r[1] + 33.33) + r[1] * (r[2] + 33.33) + r[2] * (r[0] + 33.33);
  return r.map((value) => fract(value + dot));
};

const hash33 = (v: number[]) => {
  const p = [v[0] * 0.1031, v[1] * 0.103, v[2] * 0.0973].map(fract);
  const dot = p[0] * (p[1] + 33.33) + p[1] * (p[0] + 33.33) + p[2] * (p[2] + 33.33);
  const q = p.map((value) => fract(value + dot));
  return [fract((q[0] + q[1]) * q[2]), fract((q[0] + q[0]) * q[1]), fract((q[1] + q[0]) * q[0])];
};

const createBall = (index: number) => {
  const h1 = hash31(index + 1);
  const h2 = hash33(h1);
  return {
    start: h1[0] * Math.PI * 2,
    rate: 0.1 * Math.PI + h1[1] * 0.3 * Math.PI,
    reach: 5 + h1[1] * 5,
    toggle: Math.floor(h2[0] * 2),
    radius: 0.5 + h2[2] * 1.5,
    x: 0,
    y: 0,
    size: 0,
  };
};

export function createMetaBalls() {
  const balls = Array.from({ length: 11 }, (_, i) => createBall(i));
  const cursor = balls[balls.length - 1];
  const surface = document.createElement('canvas');
  const scale = 96;
  const w = (surface.width = 3 * scale);
  const h = (surface.height = 216);
  const ctx = surface.getContext('2d', { willReadFrequently: true })!;
  const image = ctx.createImageData(w, h);
  const field = new Float32Array(w * h);
  const dx2 = new Float32Array(w);
  image.data.fill(255);

  function update(time: number, bass: number, x: number, y: number) {
    for (const ball of balls) {
      const t = time * ball.rate,
        angle = ball.start + t;
      ball.x = Math.cos(angle) * ball.reach * 0.12;
      ball.y = Math.sin(angle + t * ball.toggle) * ball.reach * 0.082;
      ball.size = ball.radius * (0.094 + 0.022 * bass);
    }
    cursor.x = x * 1.65 + 0.12 * Math.cos(time);
    cursor.y = y * 1.2 + 0.12 * Math.sin(time);
    cursor.size = 0.24 + 0.055 * bass;
  }

  function paint(
    target: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    unit: number,
  ) {
    field.fill(0);
    for (const ball of balls) {
      const bx = ball.x * scale + w / 2;
      const by = ball.y * scale + h / 2;
      const radius2 = (ball.size * scale) ** 2;
      for (let x = 0; x < w; x++) dx2[x] = (x + 0.5 - bx) ** 2;
      for (let y = 0; y < h; y++) {
        const dy2 = (y + 0.5 - by) ** 2 + 0.001;
        for (let x = 0; x < w; x++) field[y * w + x] += radius2 / (dx2[x] + dy2);
      }
    }
    for (let i = 0; i < field.length; i++) {
      const distance = 14 * (1 / Math.sqrt(Math.max(0.001, field[i])) - 1);
      image.data[4 * i + 3] = 255 * Math.min(1, Math.max(0, 0.5 - distance));
    }
    ctx.putImageData(image, 0, 0);
    const k = unit / scale;
    target.drawImage(surface, cx - w*k/2, cy - h*k/2, w*k, h*k);
  }
  return { update, paint };
}
