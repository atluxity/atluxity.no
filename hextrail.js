(() => {
  const canvas = document.querySelector("#hextrail");
  const toggle = document.querySelector("#motion-toggle");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const darkMode = window.matchMedia("(prefers-color-scheme: dark)");
  const saveData = navigator.connection?.saveData === true;

  if (!canvas || reduceMotion.matches || saveData) {
    if (toggle) {
      toggle.hidden = true;
    }
    return;
  }

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    return;
  }

  const EMPTY = 0;
  const IN = 1;
  const WAIT = 2;
  const OUT = 3;
  const DONE = 4;
  const FIRST = 0;
  const DRAW = 1;
  const FADE = 2;

  const directions = [
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, 0],
    [-1, 1],
    [0, 1],
  ];

  const opposite = (index) => (index + 3) % 6;
  const randomOf = (items) => items[Math.floor(Math.random() * items.length)];
  const bellRandom = () => (Math.random() + Math.random() + Math.random()) / 3;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let size = 40;
  let cells = new Map();
  let liveCount = 0;
  let phase = FIRST;
  let fadeRatio = 1;
  let running = true;
  let userPaused = false;
  let raf = 0;
  let lastFrame = 0;
  let runAge = 0;
  let activePalette = makeSmoothPalette();
  const maxRunAge = 75;

  function wrapHue(hue) {
    return ((hue % 360) + 360) % 360;
  }

  function hueDistance(a, b) {
    const diff = Math.abs(wrapHue(a) - wrapHue(b));
    return Math.min(diff, 360 - diff) / 360;
  }

  function hsvToRgb(hue, saturation, value) {
    const chroma = value * saturation;
    const h = wrapHue(hue) / 60;
    const x = chroma * (1 - Math.abs((h % 2) - 1));
    const match = value - chroma;
    let r = 0;
    let g = 0;
    let b = 0;

    if (h < 1) {
      r = chroma;
      g = x;
    } else if (h < 2) {
      r = x;
      g = chroma;
    } else if (h < 3) {
      g = chroma;
      b = x;
    } else if (h < 4) {
      g = x;
      b = chroma;
    } else if (h < 5) {
      r = x;
      b = chroma;
    } else {
      r = chroma;
      b = x;
    }

    return [r + match, g + match, b + match].map((channel) => Math.round(channel * 255));
  }

  function toRgb([r, g, b]) {
    return `rgb(${r} ${g} ${b})`;
  }

  function interpolateHue(from, to, ratio) {
    let diff = wrapHue(to) - wrapHue(from);
    if (diff > 180) {
      diff -= 360;
    } else if (diff < -180) {
      diff += 360;
    }
    return wrapHue(from + diff * ratio);
  }

  function randomControlPoint() {
    const dark = darkMode.matches;
    return {
      h: Math.floor(Math.random() * 360),
      s: dark ? 0.42 + Math.random() * 0.52 : 0.48 + Math.random() * 0.42,
      v: dark ? 0.68 + Math.random() * 0.28 : 0.34 + Math.random() * 0.34,
    };
  }

  function colorDistance(a, b) {
    return Math.sqrt(
      hueDistance(a.h, b.h) ** 2 +
      (a.s - b.s) ** 2 +
      (a.v - b.v) ** 2,
    );
  }

  function pickControlPoints() {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const roll = Math.random();
      const count = roll < 0.3 ? 2 : roll < 0.8 ? 3 : roll < 0.95 ? 4 : 5;
      const points = [];
      let totalS = 0;
      let totalV = 0;

      for (let i = 0; i < count; i += 1) {
        let point = randomControlPoint();
        for (let tries = 0; tries < 60 && i > 0 && colorDistance(point, points[i - 1]) < 0.24; tries += 1) {
          point = randomControlPoint();
        }
        points.push(point);
        totalS += point.s;
        totalV += point.v;
      }

      if (totalS / count >= 0.42 && totalV / count >= (darkMode.matches ? 0.68 : 0.34)) {
        return points;
      }
    }

    return darkMode.matches
      ? [{ h: 172, s: 0.55, v: 0.78 }, { h: 222, s: 0.45, v: 0.95 }, { h: 34, s: 0.66, v: 0.95 }]
      : [{ h: 174, s: 0.78, v: 0.42 }, { h: 212, s: 0.70, v: 0.54 }, { h: 24, s: 0.82, v: 0.62 }];
  }

  function makeSmoothPalette() {
    const points = pickControlPoints();
    const arms = [];
    const count = 8;

    for (let i = 0; i < count; i += 1) {
      const position = (i / count) * points.length;
      const index = Math.floor(position) % points.length;
      const nextIndex = (index + 1) % points.length;
      const ratio = position - Math.floor(position);
      const from = points[index];
      const to = points[nextIndex];
      const hue = interpolateHue(from.h, to.h, ratio);
      const saturation = from.s + (to.s - from.s) * ratio;
      const value = from.v + (to.v - from.v) * ratio;
      arms.push(toRgb(hsvToRgb(hue, saturation, value)));
    }

    return {
      arms,
      border: arms[0],
    };
  }

  function palette() {
    return activePalette;
  }

  function key(q, r) {
    return `${q},${r}`;
  }

  function makeArm() {
    return { state: EMPTY, ratio: 0, speed: 0 };
  }

  function makeCell(q, r, colorIndex) {
    return {
      q,
      r,
      colorIndex,
      borderState: EMPTY,
      borderRatio: 0,
      arms: Array.from({ length: 6 }, makeArm),
    };
  }

  function axialToPixel(q, r) {
    return {
      x: width / 2 + size * Math.sqrt(3) * (q + r / 2),
      y: height / 2 + size * 1.5 * r,
    };
  }

  function neighbor(cell, index) {
    const [dq, dr] = directions[index];
    return cells.get(key(cell.q + dq, cell.r + dr));
  }

  function emptyCell(cell) {
    return cell.arms.every((arm) => arm.state === EMPTY);
  }

  function shuffledDirections() {
    const indexes = [0, 1, 2, 3, 4, 5];
    for (let i = indexes.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
    }
    return indexes;
  }

  function branchTarget(force) {
    if (!force && Math.random() < 0.16) {
      return 0;
    }

    const roll = bellRandom();
    if (roll < 0.53) {
      return 1;
    }
    if (roll < 0.82) {
      return 2;
    }
    return Math.random() < 0.85 ? 3 : 4;
  }

  function addArms(cell, force = false) {
    const target = branchTarget(force);
    let added = 0;

    if (target <= 0) {
      return 0;
    }

    for (const index of shuffledDirections()) {
      const next = neighbor(cell, index);
      const arm = cell.arms[index];
      if (!next || !emptyCell(next) || arm.state !== EMPTY) {
        continue;
      }

      const nextArm = next.arms[opposite(index)];
      if (nextArm.state !== EMPTY) {
        continue;
      }

      const speed = 0.010 + bellRandom() * 0.022;
      arm.state = OUT;
      arm.ratio = 0;
      arm.speed = speed;
      nextArm.state = WAIT;
      nextArm.ratio = 0;
      nextArm.speed = speed;

      if (next.borderState === EMPTY) {
        next.borderState = IN;
        next.borderRatio = 0;
        next.colorIndex = Math.random() < 0.78 ? cell.colorIndex : (cell.colorIndex + 1 + Math.floor(Math.random() * 2)) % palette().arms.length;
      }

      liveCount += 1;
      added += 1;
      if (added >= target) {
        break;
      }
    }

    return added;
  }

  function resetGrid() {
    cells = new Map();
    liveCount = 0;
    phase = FIRST;
    fadeRatio = 1;
    runAge = 0;
    activePalette = makeSmoothPalette();
    const colors = palette().arms;
    const columns = Math.ceil(width / (Math.sqrt(3) * size)) + 8;
    const rows = Math.ceil(height / (1.5 * size)) + 8;
    const qMin = -Math.ceil(columns / 2) - Math.ceil(rows / 4);
    const qMax = Math.ceil(columns / 2) + Math.ceil(rows / 4);
    const rMin = -Math.ceil(rows / 2);
    const rMax = Math.ceil(rows / 2);

    for (let r = rMin; r <= rMax; r += 1) {
      for (let q = qMin; q <= qMax; q += 1) {
        cells.set(key(q, r), makeCell(q, r, Math.floor(Math.random() * colors.length)));
      }
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    size = Math.max(30, Math.min(54, Math.min(width, height) * 0.055));
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    resetGrid();
  }

  function seedTrail() {
    let start = phase === FIRST ? cells.get(key(0, 0)) : randomOf([...cells.values()]);
    phase = DRAW;
    fadeRatio = 1;

    for (let attempts = 0; attempts < 80; attempts += 1) {
      if (start && emptyCell(start) && addArms(start, true)) {
        start.borderState = WAIT;
        start.borderRatio = 1;
        return;
      }
      start = randomOf([...cells.values()]);
    }
  }

  function tickArm(cell, index, arm, rate) {
    if (arm.state === OUT) {
      arm.ratio = Math.min(1, arm.ratio + arm.speed * rate);
      if (arm.ratio >= 1) {
        const next = neighbor(cell, index);
        if (next) {
          const incoming = next.arms[opposite(index)];
          arm.state = DONE;
          incoming.state = IN;
          incoming.ratio = 0;
          incoming.speed = arm.speed;
        }
      }
    } else if (arm.state === IN) {
      arm.ratio = Math.min(1, arm.ratio + arm.speed * rate);
      if (arm.ratio >= 1) {
        arm.state = DONE;
        liveCount = Math.max(0, liveCount - 1);
        addArms(cell);
      }
    }
  }

  function tickCell(cell, rate) {
    cell.arms.forEach((arm, index) => tickArm(cell, index, arm, rate));

    if (cell.borderState === IN) {
      cell.borderRatio = Math.min(1, cell.borderRatio + 0.025 * rate);
      if (cell.borderRatio >= 1) {
        cell.borderState = WAIT;
      }
    } else if (cell.borderState === WAIT && Math.random() < 0.004 * rate) {
      cell.borderState = OUT;
    } else if (cell.borderState === OUT) {
      cell.borderRatio = Math.max(0, cell.borderRatio - 0.018 * rate);
      if (cell.borderRatio <= 0) {
        cell.borderState = EMPTY;
      }
    }
  }

  function startFade() {
    phase = FADE;
    fadeRatio = 1;
    for (const cell of cells.values()) {
      if (cell.borderState === IN || cell.borderState === WAIT) {
        cell.borderState = OUT;
      }
    }
  }

  function tick(rate) {
    runAge += rate / 60;

    for (const cell of cells.values()) {
      tickCell(cell, rate);
    }

    if (phase !== FADE && runAge >= maxRunAge) {
      startFade();
    } else if (liveCount <= 0 && phase !== FADE) {
      if (phase === FIRST) {
        seedTrail();
      } else {
        startFade();
      }
    } else if (phase === FADE) {
      fadeRatio = Math.max(0, fadeRatio - 0.008 * rate);
      if (fadeRatio <= 0) {
        resetGrid();
      }
    }
  }

  function drawHexBorder(cell, colors) {
    if (cell.borderState === EMPTY || cell.borderRatio <= 0) {
      return;
    }

    const center = axialToPixel(cell.q, cell.r);
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      const x = center.x + size * 0.86 * Math.cos(angle);
      const y = center.y + size * 0.86 * Math.sin(angle);
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
    ctx.strokeStyle = colors.border;
    ctx.globalAlpha = 0.28 * fadeRatio * cell.borderRatio;
    ctx.lineWidth = Math.max(1.5, size * 0.055);
    ctx.stroke();
  }

  function sidePoint(center, index) {
    const [dq, dr] = directions[index];
    const dx = size * Math.sqrt(3) * (dq + dr / 2);
    const dy = size * 1.5 * dr;
    const length = Math.hypot(dx, dy) || 1;
    return {
      x: center.x + (dx / length) * size * 0.82,
      y: center.y + (dy / length) * size * 0.82,
    };
  }

  function drawArm(cell, index, arm, colors) {
    if (![IN, OUT, DONE].includes(arm.state)) {
      return;
    }

    const center = axialToPixel(cell.q, cell.r);
    const edge = sidePoint(center, index);
    const color = colors.arms[cell.colorIndex % colors.arms.length];
    const ratio = arm.state === DONE ? 1 : arm.ratio;
    const start = arm.state === IN ? 1 : 0;
    const end = arm.state === IN ? 1 - ratio : ratio;
    const x1 = center.x + (edge.x - center.x) * start;
    const y1 = center.y + (edge.y - center.y) * start;
    const x2 = center.x + (edge.x - center.x) * end;
    const y2 = center.y + (edge.y - center.y) * end;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.42 * fadeRatio;
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(2, size * 0.11);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(center.x, center.y, Math.max(1.5, size * 0.08), 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.28 * fadeRatio;
    ctx.fill();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const colors = palette();

    for (const cell of cells.values()) {
      drawHexBorder(cell, colors);
    }

    for (const cell of cells.values()) {
      cell.arms.forEach((arm, index) => drawArm(cell, index, arm, colors));
    }

    ctx.globalAlpha = 1;
  }

  function frame(now) {
    if (!running) {
      return;
    }

    const elapsed = Math.min(48, now - (lastFrame || now));
    lastFrame = now;
    const rate = elapsed / 16.67 || 1;
    tick(rate);
    draw();
    raf = window.requestAnimationFrame(frame);
  }

  function setRunning(nextRunning, userAction = false) {
    if (userAction) {
      userPaused = !nextRunning;
    }

    if (running === nextRunning) {
      return;
    }

    running = nextRunning;
    if (toggle) {
      toggle.textContent = running ? "Pause" : "Play";
      toggle.setAttribute("aria-label", running ? "Pause background animation" : "Play background animation");
    }

    if (running) {
      lastFrame = 0;
      raf = window.requestAnimationFrame(frame);
    } else {
      window.cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, width, height);
    }
  }

  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", () => {
    setRunning(!document.hidden && !userPaused);
  });
  reduceMotion.addEventListener("change", (event) => {
    canvas.hidden = event.matches;
    setRunning(!event.matches && !document.hidden && !userPaused);
    if (toggle) {
      toggle.hidden = event.matches;
    }
  });
  darkMode.addEventListener("change", () => {
    activePalette = makeSmoothPalette();
    draw();
  });

  if (toggle) {
    toggle.setAttribute("aria-label", "Pause background animation");
    toggle.addEventListener("click", () => {
      setRunning(!running, true);
    });
  }

  resize();
  raf = window.requestAnimationFrame(frame);
})();
