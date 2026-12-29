const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("high-score");
const startOverlay = document.getElementById("start-overlay");
const startBtn = document.getElementById("start-btn");

const gameState = {
  running: false,
  score: 0,
  highScore: Number(localStorage.getItem("gameHighScore") || 0),
  lastTime: 0,
};

const keys = {
  left: false,
  right: false,
  up: false,
  down: false,
};

const player = {
  x: canvas.width / 2,
  y: 390,
  vx: 0,
  vy: 0,
  radius: 18,
  speed: 260,
  accel: 12,
  facing: 1,
  interactTimer: 0,
  // Four poles: Top, Right, Bottom, Left (1 = North/Outward, -1 = South/Inward)
  poles: [1, -1, 1, -1],
};

const magneticUnits = [
  { x: 235, y: 425, radius: 14, poles: [1, -1, 1, -1] },
  { x: 475, y: 438, radius: 14, poles: [-1, 1, -1, 1] },
];

const ions = Array.from({ length: 18 }, (_, i) => ({
  x: 60 + Math.random() * (canvas.width - 120),
  y: 120 + Math.random() * (canvas.height - 160),
  vx: (Math.random() - 0.5) * 55,
  vy: (Math.random() - 0.5) * 40,
  radius: 3.5 + Math.random() * 2.5,
  charge: i % 2 === 0 ? 1 : -1,
  phase: Math.random() * Math.PI * 2,
  trail: [],
}));

highScoreEl.textContent = gameState.highScore;

function updateScore(points) {
  gameState.score += points;
  scoreEl.textContent = gameState.score;

  if (gameState.score > gameState.highScore) {
    gameState.highScore = gameState.score;
    highScoreEl.textContent = gameState.highScore;
    localStorage.setItem("gameHighScore", String(gameState.highScore));
  }
}

const clouds = [
  { x: 110, y: 65, scale: 1.0, speed: 6 },
  { x: 370, y: 45, scale: 0.8, speed: 4.5 },
  { x: 630, y: 78, scale: 1.15, speed: 7 },
];

const gulls = [
  { x: 220, y: 95, phase: 0 },
  { x: 255, y: 82, phase: 1.4 },
  { x: 540, y: 65, phase: 2.6 },
];

const rocks = [
  { x: 75, y: 390, rx: 52, ry: 32, color: "#475569", highlight: "#64748b" },
  { x: 130, y: 410, rx: 34, ry: 22, color: "#334155", highlight: "#475569" },
  { x: 660, y: 375, rx: 64, ry: 38, color: "#475569", highlight: "#64748b" },
  { x: 725, y: 405, rx: 45, ry: 28, color: "#334155", highlight: "#475569" },
  { x: 595, y: 415, rx: 28, ry: 18, color: "#3f4e63", highlight: "#64748b" },
];

const tidepools = [
  { x: 235, y: 425, rx: 58, ry: 18 },
  { x: 475, y: 438, rx: 72, ry: 20 },
];

function clearScreen() {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, canvas.height * 0.55);
  skyGrad.addColorStop(0, "#38bdf8");
  skyGrad.addColorStop(0.6, "#7dd3fc");
  skyGrad.addColorStop(1, "#bae6fd");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawCloud(x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.arc(20, -6, 22, 0, Math.PI * 2);
  ctx.arc(42, 0, 16, 0, Math.PI * 2);
  ctx.arc(20, 8, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSeagull(x, y, flap) {
  ctx.save();
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 10, y + flap);
  ctx.quadraticCurveTo(x - 4, y - 5, x, y);
  ctx.quadraticCurveTo(x + 4, y - 5, x + 10, y + flap);
  ctx.stroke();
  ctx.restore();
}

function drawSeasideBackground(deltaTime, timeSec) {
  clearScreen();

  // Warm sun
  const sunGrad = ctx.createRadialGradient(680, 75, 10, 680, 75, 70);
  sunGrad.addColorStop(0, "rgba(254, 249, 195, 0.95)");
  sunGrad.addColorStop(0.4, "rgba(253, 224, 71, 0.45)");
  sunGrad.addColorStop(1, "rgba(253, 224, 71, 0)");
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(680, 75, 70, 0, Math.PI * 2);
  ctx.fill();

  // Drifting clouds
  for (const c of clouds) {
    c.x += c.speed * deltaTime;
    if (c.x - 60 > canvas.width) c.x = -80;
    drawCloud(c.x, c.y, c.scale);
  }

  // Seagulls
  for (const g of gulls) {
    const flap = Math.sin(timeSec * 4 + g.phase) * 3;
    drawSeagull(g.x, g.y + Math.sin(timeSec + g.phase) * 2, flap);
  }

  // Distant ocean water
  const horizonY = 215;
  const oceanGrad = ctx.createLinearGradient(0, horizonY, 0, 360);
  oceanGrad.addColorStop(0, "#0284c7");
  oceanGrad.addColorStop(0.55, "#0ea5e9");
  oceanGrad.addColorStop(1, "#38bdf8");
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, horizonY, canvas.width, 155);

  // Animated ocean waves & seafoam
  for (let layer = 0; layer < 3; layer++) {
    const baseY = 245 + layer * 34;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= canvas.width; x += 20) {
      const y = baseY + Math.sin(x * 0.02 + timeSec * (1.2 + layer * 0.3) + layer) * (4 + layer);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(canvas.width, 370);
    ctx.lineTo(0, 370);
    ctx.closePath();
    ctx.fillStyle = layer === 2 ? "rgba(224, 242, 254, 0.35)" : "rgba(14, 165, 233, 0.45)";
    ctx.fill();
  }

  // Sandy shoreline
  const sandGrad = ctx.createLinearGradient(0, 330, 0, canvas.height);
  sandGrad.addColorStop(0, "#fde68a");
  sandGrad.addColorStop(0.3, "#fcd34d");
  sandGrad.addColorStop(1, "#d97706");
  ctx.fillStyle = sandGrad;
  ctx.beginPath();
  ctx.moveTo(0, 345);
  for (let x = 0; x <= canvas.width; x += 25) {
    const y = 345 + Math.sin(x * 0.01) * 12;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(canvas.width, canvas.height);
  ctx.lineTo(0, canvas.height);
  ctx.closePath();
  ctx.fill();

  // Tidepools
  for (const pool of tidepools) {
    // Pool rim
    ctx.fillStyle = "#b45309";
    ctx.beginPath();
    ctx.ellipse(pool.x, pool.y + 2, pool.rx + 4, pool.ry + 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shimmering tidepool water
    const poolGrad = ctx.createRadialGradient(pool.x - 10, pool.y - 4, 4, pool.x, pool.y, pool.rx);
    poolGrad.addColorStop(0, "#7dd3fc");
    poolGrad.addColorStop(0.7, "#0284c7");
    poolGrad.addColorStop(1, "#0369a1");
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.ellipse(pool.x, pool.y, pool.rx, pool.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gentle water ripple
    ctx.strokeStyle = "rgba(224, 242, 254, 0.55)";
    ctx.lineWidth = 1.5;
    const rippleOffset = Math.sin(timeSec * 2 + pool.x) * 3;
    ctx.beginPath();
    ctx.ellipse(pool.x + rippleOffset, pool.y - 2, pool.rx * 0.45, pool.ry * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Starfish & seashells in/near tidepools
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.arc(235, 428, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fef3c7";
  ctx.beginPath();
  ctx.arc(355, 412, 4, 0, Math.PI * 2);
  ctx.arc(560, 452, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Coastal rocks
  for (const r of rocks) {
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.rx, r.ry, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(r.x + r.rx, r.y + 8);
    ctx.lineTo(r.x - r.rx, r.y + 8);
    ctx.closePath();
    ctx.fill();

    // Rock highlight
    ctx.fillStyle = r.highlight;
    ctx.beginPath();
    ctx.ellipse(r.x - r.rx * 0.2, r.y - r.ry * 0.35, r.rx * 0.45, r.ry * 0.25, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Swaying coastal grass tufts
  ctx.strokeStyle = "#15803d";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  const grassSpots = [28, 42, 760, 776];
  for (const gx of grassSpots) {
    for (let blade = -1; blade <= 1; blade++) {
      const sway = Math.sin(timeSec * 2 + gx + blade) * 4;
      ctx.beginPath();
      ctx.moveTo(gx + blade * 5, 495);
      ctx.quadraticCurveTo(gx + blade * 7 + sway, 468, gx + blade * 10 + sway, 450);
      ctx.stroke();
    }
  }
}

function updatePlayer(deltaTime) {
  let inputX = 0;
  let inputY = 0;
  if (keys.left) inputX -= 1;
  if (keys.right) inputX += 1;
  if (keys.up) inputY -= 1;
  if (keys.down) inputY += 1;

  // Normalize diagonal movement
  if (inputX !== 0 && inputY !== 0) {
    const inv = 1 / Math.SQRT2;
    inputX *= inv;
    inputY *= inv;
  }

  if (inputX !== 0) {
    player.facing = inputX > 0 ? 1 : -1;
  }

  const targetVx = inputX * player.speed;
  const targetVy = inputY * player.speed;
  const blend = 1 - Math.exp(-player.accel * deltaTime);

  player.vx += (targetVx - player.vx) * blend;
  player.vy += (targetVy - player.vy) * blend;

  player.x += player.vx * deltaTime;
  player.y += player.vy * deltaTime;

  // Keep player inside the game screen
  player.x = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x));
  player.y = Math.max(player.radius + 10, Math.min(canvas.height - player.radius, player.y));

  if (player.interactTimer > 0) {
    player.interactTimer = Math.max(0, player.interactTimer - deltaTime);
  }
}

function interact() {
  if (!gameState.running) return;
  player.interactTimer = 0.35;

  // Check if player is near any tidepool to collect a pearl/shell
  for (const pool of tidepools) {
    const dx = player.x - pool.x;
    const dy = player.y - pool.y;
    if (Math.hypot(dx, dy) <= pool.rx + player.radius) {
      updateScore(10);
      break;
    }
  }
}

function drawPlayer(timeSec) {
  const bob = Math.sin(timeSec * 6) * 2;
  ctx.save();
  ctx.translate(player.x, player.y + bob);

  // Soft shadow on sand/water
  ctx.fillStyle = "rgba(2, 20, 32, 0.25)";
  ctx.beginPath();
  ctx.ellipse(0, player.radius + 2 - bob, player.radius * 0.9, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Interaction ripple ring when Spacebar is pressed
  if (player.interactTimer > 0) {
    const progress = 1 - player.interactTimer / 0.35;
    ctx.strokeStyle = `rgba(224, 242, 254, ${1 - progress})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + progress * 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Crab legs
  ctx.strokeStyle = "#ea580c";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const legY = -2 + i * 5;
      ctx.beginPath();
      ctx.moveTo(side * 12, legY);
      ctx.lineTo(side * 22, legY + 5);
      ctx.stroke();
    }
  }

  // Claws
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.arc(-18, -10, 6, 0, Math.PI * 2);
  ctx.arc(18, -10, 6, 0, Math.PI * 2);
  ctx.fill();

  // Shell body
  ctx.fillStyle = "#fb923c";
  ctx.beginPath();
  ctx.ellipse(0, 0, player.radius, player.radius * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  const eyeOffset = player.facing * 2;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-6 + eyeOffset, -10, 4.5, 0, Math.PI * 2);
  ctx.arc(6 + eyeOffset, -10, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(-6 + eyeOffset * 1.4, -10, 2.2, 0, Math.PI * 2);
  ctx.arc(6 + eyeOffset * 1.4, -10, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function getPolePositions(unit) {
  const dist = unit.radius + 16;
  return [
    { x: unit.x, y: unit.y - dist, angle: -Math.PI / 2, label: "N/S" }, // Top
    { x: unit.x + dist, y: unit.y, angle: 0, label: "N/S" },           // Right
    { x: unit.x, y: unit.y + dist, angle: Math.PI / 2, label: "N/S" },  // Bottom
    { x: unit.x - dist, y: unit.y, angle: Math.PI, label: "N/S" },      // Left
  ];
}

function drawQuadrupoleField(unit, timeSec) {
  const positions = getPolePositions(unit);
  const fieldRadius = unit.radius + 32;

  // Subtle quadrupole field rings/arcs
  ctx.save();
  ctx.strokeStyle = "rgba(186, 230, 253, 0.3)";
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -timeSec * 18;
  ctx.beginPath();
  ctx.arc(unit.x, unit.y, fieldRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Draw the 4 interactive poles
  positions.forEach((pos, idx) => {
    const dir = unit.poles[idx]; // 1 = North (red), -1 = South (blue)
    const isNorth = dir === 1;
    const color = isNorth ? "#ef4444" : "#3b82f6";

    ctx.save();
    ctx.translate(pos.x, pos.y);

    // Pole node
    ctx.fillStyle = color;
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Direction arrow (outward for North, inward for South)
    ctx.rotate(pos.angle);
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (isNorth) {
      ctx.moveTo(9, 0);
      ctx.lineTo(17, 0);
      ctx.lineTo(14, -3);
      ctx.moveTo(17, 0);
      ctx.lineTo(14, 3);
    } else {
      ctx.moveTo(17, 0);
      ctx.lineTo(9, 0);
      ctx.lineTo(12, -3);
      ctx.moveTo(9, 0);
      ctx.lineTo(12, 3);
    }
    ctx.stroke();
    ctx.restore();
  });
}

function flipPole(unit, poleIndex) {
  unit.poles[poleIndex] *= -1;
}

function rotatePoles(unit, clockwise = true) {
  if (clockwise) {
    unit.poles.unshift(unit.poles.pop());
  } else {
    unit.poles.push(unit.poles.shift());
  }
}

function updateIons(deltaTime, timeSec) {
  for (const ion of ions) {
    // Save recent positions for a smooth glowing trail
    ion.trail.push({ x: ion.x, y: ion.y });
    if (ion.trail.length > 8) ion.trail.shift();

    // Gentle automatic drift + wave motion
    ion.x += (ion.vx + Math.sin(timeSec * 1.8 + ion.phase) * 14) * deltaTime;
    ion.y += (ion.vy + Math.cos(timeSec * 1.5 + ion.phase) * 12) * deltaTime;

    // Softly bounce off screen edges
    if (ion.x < 16 || ion.x > canvas.width - 16) {
      ion.vx *= -1;
      ion.x = Math.max(16, Math.min(canvas.width - 16, ion.x));
    }
    if (ion.y < 80 || ion.y > canvas.height - 16) {
      ion.vy *= -1;
      ion.y = Math.max(80, Math.min(canvas.height - 16, ion.y));
    }
  }
}

function drawIons(timeSec) {
  for (const ion of ions) {
    const isPositive = ion.charge === 1;
    const coreColor = isPositive ? "#22d3ee" : "#e879f9";
    const glowColor = isPositive ? "rgba(34, 211, 238, 0.45)" : "rgba(232, 121, 249, 0.45)";
    const pulse = 1 + Math.sin(timeSec * 5 + ion.phase) * 0.22;

    // Fading motion trail
    for (let i = 0; i < ion.trail.length; i++) {
      const t = ion.trail[i];
      const alpha = ((i + 1) / ion.trail.length) * 0.28;
      ctx.fillStyle = isPositive
        ? `rgba(34, 211, 238, ${alpha})`
        : `rgba(232, 121, 249, ${alpha})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, ion.radius * ((i + 1) / ion.trail.length) * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer glow
    ctx.save();
    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.arc(ion.x, ion.y, ion.radius * 2.4 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Bright core
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(ion.x, ion.y, ion.radius * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ion.x, ion.y, ion.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function render(deltaTime, timestamp = 0) {
  const timeSec = timestamp / 1000;
  drawSeasideBackground(deltaTime, timeSec);
  drawIons(timeSec);

  for (const unit of magneticUnits) {
    drawQuadrupoleField(unit, timeSec);
  }

  drawQuadrupoleField(player, timeSec);
  drawPlayer(timeSec);
}

function gameLoop(timestamp) {
  const deltaTime = Math.min((timestamp - gameState.lastTime) / 1000, 0.05);
  gameState.lastTime = timestamp;

  if (gameState.running) {
    updatePlayer(deltaTime);
    updateIons(deltaTime, timestamp / 1000);
  }
  render(deltaTime, timestamp);

  if (gameState.running) {
    requestAnimationFrame(gameLoop);
  }
}

function startGame() {
  if (gameState.running) return;
  gameState.running = true;
  gameState.score = 0;
  scoreEl.textContent = "0";
  startOverlay.classList.add("hidden");
  gameState.lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

startBtn.addEventListener("click", startGame);

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    if (!gameState.running) {
      startGame();
    } else if (!event.repeat) {
      interact();
    }
    return;
  }

  if (event.code === "ArrowLeft" || event.code === "KeyA") keys.left = true;
  if (event.code === "ArrowRight" || event.code === "KeyD") keys.right = true;
  if (event.code === "ArrowUp" || event.code === "KeyW") keys.up = true;
  if (event.code === "ArrowDown" || event.code === "KeyS") keys.down = true;

  // Number keys 1-4 flip the 4 player poles (Top, Right, Bottom, Left); Q/E rotate them
  if (event.code === "Digit1") flipPole(player, 0);
  if (event.code === "Digit2") flipPole(player, 1);
  if (event.code === "Digit3") flipPole(player, 2);
  if (event.code === "Digit4") flipPole(player, 3);
  if (event.code === "KeyQ") rotatePoles(player, false);
  if (event.code === "KeyE") rotatePoles(player, true);
});

canvas.addEventListener("click", (event) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const clickX = (event.clientX - rect.left) * scaleX;
  const clickY = (event.clientY - rect.top) * scaleY;

  const allUnits = [player, ...magneticUnits];
  for (const unit of allUnits) {
    const positions = getPolePositions(unit);
    for (let i = 0; i < positions.length; i++) {
      if (Math.hypot(clickX - positions[i].x, clickY - positions[i].y) <= 14) {
        flipPole(unit, i);
        return;
      }
    }
  }
});

window.addEventListener("keyup", (event) => {
  if (event.code === "ArrowLeft" || event.code === "KeyA") keys.left = false;
  if (event.code === "ArrowRight" || event.code === "KeyD") keys.right = false;
  if (event.code === "ArrowUp" || event.code === "KeyW") keys.up = false;
  if (event.code === "ArrowDown" || event.code === "KeyS") keys.down = false;
});

// Initial draw of the game screen
clearScreen();
render(0);
