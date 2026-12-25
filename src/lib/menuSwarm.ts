/**
 * "Agentic build" for the home page menu: a swarm of tiny cursors flies in and assembles the menu,
 * item by item, top to bottom. Loaded on demand the first time the menu opens, so it adds nothing
 * to the home page's initial load. Drawn on a single canvas that is cleared and stopped when done.
 *
 * The caller adds `mb-building` to the menu panel *before* importing this module (so items are
 * hidden from the first frame); this module reveals each item by adding `mb-done`.
 */

type Piece = { el: HTMLElement; built: boolean; arrived: number; total: number; outline: number; color: string };
type Cursor = {
  piece: Piece;
  sx: number; sy: number;
  fx: number; fy: number;
  ex: number; ey: number;
  t0: number; fly: number; work: number; leave: number;
  color: string; scale: number; arrived: boolean;
};

const COLORS = ['#f4f0e6', '#f4f0e6', '#ffffff', '#c9b8ff', '#9fe3c8'];
// Cursor arrow (tip at 0,0), about 13px tall. Same shape as the download page swarm.
const ARROW = new Path2D('M0 0 L0 12.5 L3.3 9.6 L5.6 14.6 L7.7 13.7 L5.4 8.8 L9.6 8.8 Z');

let canvas: HTMLCanvasElement | null = null;
let raf = 0;
let generation = 0; // bumps on every build/cancel so a stale loop stops itself

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeIn = (t: number) => t * t;

function getCanvas(): HTMLCanvasElement {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:1001;pointer-events:none;';
    document.body.appendChild(canvas);
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  return canvas;
}

/** Stop any running build, clear the canvas and show every item. */
export function cancelMenuBuild(menu: HTMLElement | null) {
  generation++;
  cancelAnimationFrame(raf);
  if (canvas) canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
  if (menu) {
    menu.classList.remove('mb-building');
    menu.querySelectorAll('.mb-done, .mb-r').forEach((el) => el.classList.remove('mb-done', 'mb-r'));
  }
}

export function buildMenu(menu: HTMLElement, trigger?: HTMLElement | null) {
  const gen = ++generation;
  cancelAnimationFrame(raf);
  const cv = getCanvas();
  const ctx = cv.getContext('2d')!;
  const dpr = cv.width / window.innerWidth;
  const mobile = window.innerWidth < 720;

  const items = Array.from(menu.querySelectorAll<HTMLElement>('.menu-label, .menu-link, .divider-small'));
  const pieces: Piece[] = items.map((el) => ({
    el, built: false, arrived: 0, total: 0, outline: 0,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  }));
  const cursors: Cursor[] = [];

  const reveal = (p: Piece) => {
    if (p.built) return;
    p.built = true;
    p.el.classList.add('mb-done', 'mb-r');
    setTimeout(() => p.el.classList.remove('mb-r'), 650);
  };

  // Where cursors come from: mostly the screen edges, some out of the menu button itself.
  const tb = trigger?.getBoundingClientRect();
  const origin = (): [number, number] => {
    const w = window.innerWidth, h = window.innerHeight, m = 24;
    if (tb && Math.random() < 0.3) return [tb.left + tb.width / 2, tb.top + tb.height / 2];
    switch (Math.floor(Math.random() * 3)) {
      case 0: return [rand(w * 0.2, w + m), -m];
      case 1: return [w + m, rand(-m, h + m)];
      default: return [rand(w * 0.2, w + m), h + m];
    }
  };
  const exit = (): [number, number] => {
    const w = window.innerWidth, h = window.innerHeight, m = 24;
    return Math.random() < 0.5 ? [w + m, rand(-m, h + m)] : [rand(0, w), Math.random() < 0.5 ? -m : h + m];
  };

  const now = performance.now();
  pieces.forEach((p, i) => {
    const r = p.el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) { reveal(p); return; }
    const isDivider = p.el.classList.contains('divider-small');
    let n = isDivider ? 2 : Math.round((r.width * Math.max(r.height, 18)) / (mobile ? 2600 : 1600));
    n = Math.max(isDivider ? 2 : 3, Math.min(mobile ? 6 : 10, n));
    p.total = n;
    for (let k = 0; k < n; k++) {
      const [sx, sy] = origin();
      const [ex, ey] = exit();
      cursors.push({
        piece: p, sx, sy, ex, ey,
        fx: Math.random(), fy: Math.random(),
        t0: now + i * 45 + rand(0, 160),
        fly: rand(380, 640), work: rand(160, 360), leave: rand(360, 560),
        color: Math.random() < 0.5 ? p.color : COLORS[Math.floor(Math.random() * COLORS.length)],
        scale: rand(0.8, 1.05), arrived: false,
      });
    }
  });

  const frame = (t: number) => {
    if (gen !== generation) return;
    const w = window.innerWidth, h = window.innerHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Dashed scaffold around each item while it's being built.
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    for (const p of pieces) {
      const target = p.total && !p.built && p.arrived > 0 ? 1 : 0;
      p.outline += (target - p.outline) * 0.2;
      if (p.outline > 0.02) {
        const r = p.el.getBoundingClientRect();
        ctx.globalAlpha = 0.55 * p.outline;
        ctx.strokeStyle = p.color;
        ctx.strokeRect(r.left - 2.5, r.top - 2.5, r.width + 5, r.height + 5);
      }
    }
    ctx.setLineDash([]);

    for (let i = cursors.length - 1; i >= 0; i--) {
      const c = cursors[i];
      const dt = t - c.t0;
      if (dt < 0) continue;
      const r = c.piece.el.getBoundingClientRect();
      const tx = r.left + c.fx * r.width;
      const ty = r.top + c.fy * r.height;
      let x: number, y: number, alpha = 1;

      if (dt < c.fly) {
        const k = easeInOut(dt / c.fly);
        const bend = Math.sin(k * Math.PI) * 30 * (c.fx - 0.5);
        x = c.sx + (tx - c.sx) * k + bend;
        y = c.sy + (ty - c.sy) * k - bend * 0.5;
      } else if (dt < c.fly + c.work) {
        if (!c.arrived) {
          c.arrived = true;
          c.piece.arrived++;
          if (c.piece.arrived >= Math.ceil(c.piece.total * 0.6)) reveal(c.piece);
        }
        const wt = (dt - c.fly) / 80;
        x = tx + Math.sin(wt * 2.3 + c.fx * 9) * 1.8;
        y = ty + Math.cos(wt * 2.9 + c.fy * 9) * 1.3;
      } else if (dt < c.fly + c.work + c.leave) {
        const k = easeIn((dt - c.fly - c.work) / c.leave);
        x = tx + (c.ex - tx) * k;
        y = ty + (c.ey - ty) * k;
        alpha = 1 - k;
      } else {
        cursors.splice(i, 1);
        continue;
      }

      ctx.globalAlpha = alpha;
      ctx.setTransform(dpr * c.scale, 0, 0, dpr * c.scale, x * dpr, y * dpr);
      ctx.fillStyle = c.color;
      ctx.fill(ARROW);
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.stroke(ARROW);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.globalAlpha = 1;

    if (cursors.length || pieces.some((p) => p.outline > 0.02)) {
      raf = requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, w, h);
      pieces.forEach(reveal); // safety: never leave an item hidden
    }
  };
  raf = requestAnimationFrame(frame);
}
