// Same steering, spine and painting code as the New Koi Pond desktop frontend.
type PondAgent = { id: string; active: boolean; provider: string };

// Coordinates follow the spine from nose to caudal fin. The increasing lateral
// displacement towards the tail lets the head stay steady through a stroke.
type Brush = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const patterns = [
  ["#fff2d9", "#ef5a32", "#281f26"],
  ["#ffe8a4", "#de8b32", "#aa5c26"],
  ["#dce8ec", "#496d87", "#253448"],
  ["#ffeaf2", "#ca4385", "#4b2943"],
  ["#ffffff", "#c1c5c9", "#65686d"],
] as const;

function providerPattern(provider: string, model: string | null) {
  if (/opencode/i.test(provider)) return 3;
  if (/gemini|antigravity/i.test(provider)) return 2;
  if (/claude|anthropic/i.test(provider)) return 0;
  if (/codex|openai/i.test(provider)) return 4;
  if (/gemini/i.test(model ?? "")) return 2;
  if (/claude/i.test(model ?? "")) return 0;
  return 4;
}

// Pass the turn down the body by distance swum. A tight feeding pivot also
// moves the bend along the spine so the head cannot fold back onto the tail.
const linkLength = 4;
const bodyLength = 72;
const jointCount = bodyLength / linkLength + 1;

function followHead(headings: Float64Array, angle: number, distance: number) {
  const steps = Math.ceil(distance / linkLength);
  for (let step = 0; step < steps; step++) {
    const fraction = distance / (steps * linkLength);
    for (let j = headings.length - 1; j > 0; j--) {
      headings[j] = headings[j]! + (headings[j - 1]! - headings[j]!) * fraction;
    }
    headings[0] = angle;
  }
}

function createSpine() {
  return Array.from({ length: bodyLength + 1 }, (_, x) => ({
    x: 0,
    y: 0,
    cos: 1,
    sin: 0,
    angle: 0,
    width:
      11.6 * Math.sqrt(1 - Math.exp(-x * 0.22)) * Math.exp(-(((x - 20) / 33) ** 2)) +
      (1.8 * x) / bodyLength,
  }));
}

type Spine = ReturnType<typeof createSpine>;

function bendSpine(spine: Spine, fish: Fish) {
  const { headings, beat, angle } = fish;
  for (let x = 1; x <= bodyLength; x++) {
    const joint = Math.floor((x - 1) / linkLength);
    const t = (x - joint * linkLength) / linkLength;
    const bearing = headings[joint]! * (1 - t) + headings[joint + 1]! * t;
    const wave = (0.48 * (x / bodyLength) ** 2 - 0.02) * Math.sin(beat - x * 0.069);
    const prev = spine[x - 1]!;
    const node = spine[x]!;
    node.angle = bearing - angle + wave;
    node.cos = Math.cos(node.angle);
    node.sin = Math.sin(node.angle);
    node.x = prev.x - (prev.cos + node.cos) / 2;
    node.y = prev.y - (prev.sin + node.sin) / 2;
  }
}

function paintKoi(c: Brush, index: number, beat: number, spine: Spine) {
  const [base, red, black] = patterns[index % patterns.length]!;
  function oval(x: number, y: number, rx: number, ry: number, color: string, angle = 0) {
    const node = spine[Math.round(x)]!;
    c.beginPath();
    c.ellipse(node.x - y * node.sin, node.y + y * node.cos, rx, ry, node.angle + angle, 0, tau);
    c.fillStyle = color;
    c.fill();
  }
  function fin(x: number, y: number, angle: number, length: number, width: number) {
    const node = spine[x]!;
    c.save();
    c.translate(node.x - y * node.sin, node.y + y * node.cos);
    c.rotate(node.angle + angle);
    c.scale(length, width);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-0.23, -0.63, -0.88, -0.5, -1, -0.28);
    c.bezierCurveTo(-0.95, 0.28, -0.35, 0.82, 0, 0);
    c.fillStyle = base;
    c.globalAlpha *= 0.68;
    c.fill();
    c.lineWidth = 0.048;
    c.strokeStyle = "#ffffffa8";
    c.stroke();
    c.strokeStyle = "#37475760";
    for (let i = -2; i < 3; i++) {
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(-0.42, i * 0.08, -0.75, i * 0.14);
      c.stroke();
    }
    c.restore();
  }
  for (const side of [-1, 1]) {
    fin(70, side, side * 0.4, 25, 12);
    fin(47, side * 4, -side * 0.54, 13, 7);
    fin(22, side * 7, -side * (0.95 + 0.18 * Math.sin(beat + 0.7)), 18, 13);
  }
  c.save();
  const body = new Path2D();
  body.moveTo(0, 0);
  for (const side of [1, -1]) {
    // Sample both edges in opposite directions to close the silhouette.
    for (let j = 0; j <= bodyLength; j++) {
      const node = spine[side === 1 ? j : bodyLength - j]!;
      const offset = node.width * side;
      body.lineTo(node.x - offset * node.sin, node.y + offset * node.cos);
    }
  }
  body.closePath();
  c.fillStyle = base;
  c.fill(body);
  c.clip(body);
  oval(11, -1, 7.5, 6.8, red, 0.5);
  oval(22, 8, 6, 5, black);
  oval(29, -5, 9, 8, red, -0.2);
  oval(35, 1, 7, 7, red, 0.5);
  oval(43, -6, 5, 5, black);
  oval(50, 3, 8, 6, red, -0.35);
  oval(59, -3, 4.5, 3, index === 1 ? red : black);
  oval(68, 0, 3, 3, red);
  for (let x = 20; x < 60; x += 4) {
    for (let y = -9; y <= 9; y += 4) {
      c.beginPath();
      const node = spine[x - (y % 8 === -1 ? 2 : 0)]!;
      c.arc(
        node.x - y * node.sin,
        node.y + y * node.cos,
        2.5,
        2.12 + node.angle,
        4.16 + node.angle,
      );
      c.lineWidth = 0.65;
      c.strokeStyle = "#fffcdf60";
      c.stroke();
    }
  }
  const wash = c.createLinearGradient(0, -11, 0, 11);
  wash.addColorStop(0, "#27394444");
  wash.addColorStop(0.38, "#ffffff27");
  wash.addColorStop(0.6, "#fff9df00");
  wash.addColorStop(1, "#10202a66");
  c.fillStyle = wash;
  c.fill(body);
  c.restore();
  for (const side of [-1, 1]) {
    oval(9, 8.2 * side, 2.3, 1.55, "#f5cc92", -0.4 * side);
    oval(9, 8.2 * side, 1.6, 1.26, "#111c26");
    oval(8.55, 8.2 * side, 0.55, 0.45, "white");
    c.beginPath();
    c.moveTo(-2, side * 4);
    c.quadraticCurveTo(2, side * 6, -1, side * 8);
    c.strokeStyle = "#ffebccbb";
    c.lineWidth = 0.8;
    c.stroke();
  }
  c.beginPath();
  c.moveTo(spine[23]!.x, spine[23]!.y);
  for (let x = 24; x <= 54; x++) c.lineTo(spine[x]!.x, spine[x]!.y);
  c.lineWidth = 1.4;
  c.strokeStyle = "#fffbe7b0";
  c.stroke();
}

type Point = { x: number; y: number };
type Ripple = Point & { age: number; power: number };
type Fish = Point &
  PondAgent & {
    pattern: number;
    angle: number;
    headings: Float64Array;
    beat: number;
    size: number;
    goal: Point;
    speed: number;
    turn: number;
    wake: number;
  };

// Look far enough ahead to complete a turn before reaching the bank.
// Choose the roomier turning circle at corners, keeping the current turn on ties.
function steer(f: Fish, dx: number, dy: number, radius: number, width: number, height: number) {
  const error = Math.atan2(dy, dx) - f.angle;
  const desired = Math.atan2(Math.sin(error), Math.cos(error));
  const cos = Math.cos(f.angle),
    sin = Math.sin(f.angle);
  const margin = (x: number, y: number) => Math.min(x, y, width - x, height - y);
  const aheadX = cos > 0 ? width - f.x : f.x;
  const aheadY = sin > 0 ? height - f.y : f.y;
  const corner = Math.max(0, 1 - Math.max(aheadX, aheadY) / (radius * 4));
  const lead = (1.3 + corner) * radius + f.speed * 0.38;
  const clearance = margin(f.x + lead * cos, f.y + lead * sin);
  const turn = Math.max(-1, Math.min(1, desired * 1.4));
  if (clearance > 0.6 * radius) return turn;
  const x = f.x + cos * lead * 0.45,
    y = f.y + sin * lead * 0.45;
  const left = margin(x + radius * sin, y - radius * cos);
  const right = margin(x - radius * sin, y + radius * cos);
  const side = Math.sign(right - left + radius * (0.32 * f.turn + 0.1 * turn)) || 1;
  const weight = Math.min(1, (0.6 * radius - clearance) / (0.5 * radius));
  return turn + weight * (side - turn);
}

const separationRadius = 76;
const exactCellLimit = 32;

export function pondSeparation(fish: readonly Point[], width: number): Point[] {
  const stride = Math.ceil(width / separationRadius) + 2;
  const cell = (f: Point) =>
    Math.floor(f.x / separationRadius) + Math.floor(f.y / separationRadius) * stride;
  const neighbors = new Map<number, Point[]>();
  for (const f of fish) {
    const key = cell(f);
    const bucket = neighbors.get(key);
    if (bucket) bucket.push(f);
    else neighbors.set(key, [f]);
  }
  // At a crowded feeding spot steer away from the group's center instead of comparing all pairs.
  for (const [key, bucket] of neighbors) {
    if (bucket.length <= exactCellLimit) continue;
    let x = 0,
      y = 0;
    for (const other of bucket) {
      x += other.x;
      y += other.y;
    }
    neighbors.set(key, [{ x: x / bucket.length, y: y / bucket.length }]);
  }

  return fish.map((f, index) => {
    let dx = 0,
      dy = 0;
    let overlapping = false;
    const home = cell(f);
    for (let row = -1; row <= 1; row++) {
      for (let col = -1; col <= 1; col++) {
        const bucket = neighbors.get(home + row * stride + col);
        if (!bucket) continue;
        for (const other of bucket) {
          if (other === f) continue;
          const x = f.x - other.x,
            y = f.y - other.y;
          const d = Math.hypot(x, y);
          if (d >= separationRadius) continue;
          if (d < 1e-6) {
            overlapping = true;
            continue;
          }
          const k = (1 - d / separationRadius) / d;
          dx += x * k;
          dy += y * k;
        }
      }
    }
    if (overlapping) {
      // A coincident neighbor or rounded centroid has no bearing. Fan out once per fish.
      const angle = index * Math.PI * (3 - Math.sqrt(5));
      dx += Math.cos(angle);
      dy += Math.sin(angle);
    }
    return { x: dx, y: dy };
  });
}

export function startPond(canvas: HTMLCanvasElement, area: HTMLElement, brush: Brush) {
  const doc = area.ownerDocument;
  // The preview frame deliberately disallows scripts. Schedule its canvas from
  // the host window and keep all input and drawing inside the frame.
  const view = window;
  const motion = view.matchMedia("(prefers-reduced-motion: reduce)");
  let fish: Fish[] = [];
  let spawn = 0;
  const spine = createSpine();
  const rings: Ripple[] = [];
  let width = 0,
    height = 0,
    frame = 0,
    last = 0,
    trail = 0;
  let visible = true;
  let food: (Point & { age: number }) | null = null;
  const target = () => ({
    x: width * (Math.random() < 0.5 ? 0.09 : 0.91),
    y: height * (0.12 + 0.76 * Math.random()),
  });
  function resize() {
    const w = area.clientWidth,
      h = area.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(1.5, view.devicePixelRatio);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    brush.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const f of fish) {
      f.x *= w / (width || 1);
      f.y *= h / (height || 1);
      if (!width || !height) f.goal = { x: 0.88 * w, y: 0.55 * h };
      else {
        f.goal.x *= w / width;
        f.goal.y *= h / height;
      }
    }
    width = w;
    height = h;
    restart();
  }
  function update(provider: string, model: string | null, agents: readonly PondAgent[]) {
    const pattern = providerPattern(provider, model);
    if (
      fish[0]?.pattern === pattern &&
      fish.length === agents.length + 1 &&
      agents.every((a, i) => fish[i + 1]?.id === a.id && fish[i + 1]?.active === a.active)
    )
      return;
    if (!width || !height) resize();
    const old = new Map(fish.map((f) => [f.id, f]));
    fish = [{ id: "main", active: true, provider }, ...agents].map(({ id, active, provider }) => {
      const previous = old.get(id);
      if (previous) {
        previous.active = active;
        if (id === "main") previous.pattern = pattern;
        return previous;
      }
      const i = spawn++;
      const angle = i === 0 ? 0.88 : i * 2.4;
      // Low-discrepancy spacing works for any number of helpers, even before they start moving.
      const x = i === 0 ? 0.14 : 0.14 + 0.72 * ((i * 0.754877666) % 1);
      const y = i === 0 ? 0.29 : 0.16 + 0.68 * ((i * 0.569840296) % 1);
      return {
        id,
        provider,
        active,
        pattern: i === 0 ? pattern : providerPattern(provider, null),
        x: x * (width || 1),
        y: y * (height || 1),
        angle,
        headings: new Float64Array(jointCount).fill(angle),
        beat: i * 2,
        size: i === 0 ? 1.12 : 0.72,
        goal: target(),
        turn: 0,
        speed: 24,
        wake: 0,
      };
    });
    if (motion.matches) restart();
  }
  function pointer(e: PointerEvent) {
    if (motion.matches || (e.type === "pointerdown" && e.button !== 0)) return;
    const pressed = e.type === "pointerdown";
    if (!pressed && e.timeStamp - trail < 150) return;
    const el = e.target as Element;
    if (
      el.closest(
        "button,a,select,input,textarea,pre,[contenteditable],[data-thread-details-card],[data-message-role],[data-chat-composer-form],[role=button]",
      )
    )
      return;
    const rect = area.getBoundingClientRect();
    const x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    if (pressed) food = { x, y, age: 0 };
    trail = e.timeStamp;
    rings.push({ x, y, age: 0, power: pressed ? 1 : 0.23 });
  }
  function draw(time: number) {
    if (!motion.matches) frame = view.requestAnimationFrame(draw);
    if (last && time - last < 1000 / 30 - 1) return;
    const dt = motion.matches || !last ? 0 : Math.min(0.075, (time - last) / 1000);
    last = time;
    brush.clearRect(0, 0, width, height);
    const dark = doc.documentElement.classList.contains("dark");
    if (food && (food.age += dt) > 7) food = null;
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]!;
      r.age += dt;
      if (r.age >= 1.9) {
        rings.splice(i, 1);
        continue;
      }
      for (const offset of [0, 0.34]) {
        const f = (r.age - offset) / 1.9;
        if (f <= 0) continue;
        const radius = 2 + (1 - (1 - f) ** 2) * 86 * r.power;
        brush.beginPath();
        brush.ellipse(r.x, r.y, radius, radius * 0.84, -0.12, 0, tau);
        brush.lineWidth = 0.95;
        brush.strokeStyle = dark ? "#dddddd" : "#555555";
        brush.globalAlpha = (1 - f) ** 1.6 * (0.16 + 0.4 * r.power);
        brush.stroke();
      }
    }
    if (food) {
      brush.fillStyle = dark ? "#ffce82" : "#aa6121";
      brush.globalAlpha = 0.95;
      for (let i = 0; i < 5; i++) {
        const theta = i * 2.4 + food.age * 0.1;
        const r = (3 + i * 1.5) * (1 + 0.2 * food.age);
        brush.beginPath();
        brush.arc(food.x + r * Math.cos(theta), food.y + r * Math.sin(theta), 1.75, 0, tau);
        brush.fill();
      }
    }
    const separation = pondSeparation(fish, width);
    for (const [i, f] of fish.entries()) {
      const size = f.size * Math.min(1.12, Math.max(0.63, width / 910));
      if (f.active && !motion.matches) {
        const aim = food ?? f.goal;
        const dx = aim.x - f.x,
          dy = aim.y - f.y;
        const dist = Math.hypot(dx, dy);
        // Allow a bite alongside the bank, leaving space to bend back into the pond.
        if (food) {
          const inset = Math.min(food.x, width - food.x, food.y, height - food.y);
          if (dist < 13 + Math.max(0, 34 * size - inset)) food = null;
        }
        const neighbor = separation[i]!;
        const bank = Math.min(f.x, width - f.x, f.y, height - f.y);
        let turnAngle: number;
        let distance: number;
        if (food) {
          // Aim for the crumb. Limit avoidance so a nearby helper cannot push
          // the target behind us, and taper it away on the final approach.
          const avoid =
            (Math.min(0.4, dist / 350) * dist) / Math.max(1, Math.hypot(neighbor.x, neighbor.y));
          const bearing = Math.atan2(dy + neighbor.y * avoid, dx + neighbor.x * avoid) - f.angle;
          const error = Math.atan2(Math.sin(bearing), Math.cos(bearing));
          // When reversing beside a wall, bend into open water.
          const desired =
            Math.abs(error) > 1.9 && bank < 53 * size
              ? steer(f, dx, dy, size * 21, width, height)
              : Math.max(-1, Math.min(1, error * 2));
          f.turn += (desired - f.turn) * (1 - Math.exp(-dt * 14));

          // Brake into a pivot and accelerate only as the nose lines up.
          const burst = Math.min(
            Math.max(245 * size, Math.hypot(width, height) * 0.28),
            45 + dist * 1.9,
          );
          const aligned = Math.max(0, Math.cos(error));
          const pivot = Math.min(108 * size, dist * 1.55);
          const speed = Math.min(pivot + (burst - pivot) * aligned ** 3, 22 + bank * 2.4);
          f.speed += (speed - f.speed) * (1 - Math.exp(-dt * (speed < f.speed ? 23 : 7)));
          distance = f.speed * dt;
          // A fixed turning circle can trap a nearby crumb inside it.
          const radius = Math.min(size * 21, dist * 0.34);
          turnAngle = f.turn * Math.min(5.2 * dt, distance / radius);
        } else {
          if (dist < 65) f.goal = target();
          const strength = Math.max(dist, 70) * 1.75;
          // Finish a bank-side feeding turn before resuming a wide glide.
          const urgency = Math.min(1, Math.max(0, (64 * size - bank) / (28 * size)));
          const radius = Math.min(
            size * 58,
            size * 37 + bank * 0.35,
            Math.min(width, height) * 0.21,
          );
          const turn = steer(
            f,
            dx + neighbor.x * strength,
            dy + neighbor.y * strength,
            radius,
            width,
            height,
          );
          f.turn += (turn - f.turn) * (1 - Math.exp(-dt * (5 + 15 * urgency)));
          const cruise =
            Math.min(32, 50 * size) +
            6 * Math.sin(time * 0.0013 + i * 3) +
            26 * size * urgency * Math.abs(turn);
          f.speed += (cruise - f.speed) * (1 - Math.exp(-dt * (f.speed > 48 ? 8 : 2.3)));
          // Two small thrusts per beat, with a glide between them.
          distance = f.speed * dt * (1 + 0.055 * Math.cos(2 * f.beat));
          turnAngle = (f.turn * distance) / (radius * (1 - urgency) + 16 * size * urgency);
        }
        const direction = f.angle + turnAngle / 2;
        f.angle += turnAngle;
        f.beat += dt * (1.8 + 0.078 * Math.min(f.speed, 135) + 1.8 * Math.abs(f.turn));
        f.x = Math.max(4, Math.min(width - 4, f.x + Math.cos(direction) * distance));
        f.y = Math.max(4, Math.min(height - 4, f.y + Math.sin(direction) * distance));
        // Let a tight pivot propagate to the tail before the body folds onto itself.
        followHead(
          f.headings,
          f.angle,
          Math.max(distance / size, Math.abs(turnAngle) * (food ? 20 : 16)),
        );
        f.wake += dt;
      }
      bendSpine(spine, f);
      if (f.active && !motion.matches && f.wake > 1.8 && Math.abs(Math.sin(f.beat)) < 0.3) {
        f.wake = 0;
        const tail = spine[69]!;
        const cos = Math.cos(f.angle),
          sin = Math.sin(f.angle);
        rings.push({
          x: f.x + size * (tail.x * cos - tail.y * sin),
          y: f.y + size * (tail.x * sin + tail.y * cos),
          age: 0,
          power: 0.29,
        });
      }
      brush.save();
      brush.translate(f.x, f.y);
      brush.rotate(f.angle);
      brush.scale(size, size);
      brush.globalAlpha = f.active ? (dark ? 0.83 : 0.8) : 0.14;
      paintKoi(brush, f.pattern, f.beat, spine);
      brush.restore();
    }
    brush.globalAlpha = 1;
  }
  function restart() {
    view.cancelAnimationFrame(frame);
    last = 0;
    if (visible && !doc.hidden && width && height) draw(view.performance.now());
  }
  const resizeObserver = new ResizeObserver(resize);
  const observer = new IntersectionObserver(([entry]) => {
    visible = Boolean(entry?.isIntersecting);
    restart();
  });
  observer.observe(area);
  resizeObserver.observe(area);
  area.addEventListener("pointerdown", pointer, { passive: true });
  area.addEventListener("pointermove", pointer, { passive: true });
  doc.addEventListener("visibilitychange", restart);
  motion.addEventListener("change", restart);
  return {
    update,
    restart,
    stop() {
      view.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      observer.disconnect();
      area.removeEventListener("pointerdown", pointer);
      area.removeEventListener("pointermove", pointer);
      doc.removeEventListener("visibilitychange", restart);
      motion.removeEventListener("change", restart);
    },
  };
}
