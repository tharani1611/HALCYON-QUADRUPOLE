const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const timerEl = document.getElementById("timer");
const levelProgressEl = document.getElementById("level-progress");
const highScoreEl = document.getElementById("high-score");
const roomBtn = document.getElementById("room-btn");
const muteBtn = document.getElementById("mute-btn");
const startOverlay = document.getElementById("start-overlay");
const startBtn = document.getElementById("start-btn");
const endOverlay = document.getElementById("end-overlay");
const endTitle = document.getElementById("end-title");
const endMessage = document.getElementById("end-message");
const restartBtn = document.getElementById("restart-btn");
const menuBtn = document.getElementById("menu-btn");

const gameState = {
  running: false,
  score: 0,
  highScore: Number(localStorage.getItem("gameHighScore") || 0),
  lastTime: 0,
  timeLeft: 90,
  targetScore: 200,
  room: "high", // "high" = High-Friction Room, "zero" = Zero-Friction Room
  tideLevel: 0.5, // 0 = Low Tide, 1 = High Tide
  tideReceding: false,
  level: 1, // 1 = Easy Tutorial, 2 = Advanced Multi-Node
  muted: false,
};

// Web Audio API: ambient background music + button sound effects
let audioCtx = null;
let bgmTimer = null;

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playButtonSound(freq = 520) {
  if (gameState.muted) return;
  ensureAudio();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.4, audioCtx.currentTime + 0.08);
  gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.1);
}

function startBackgroundMusic() {
  if (bgmTimer || gameState.muted) return;
  ensureAudio();
  const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63];
  let step = 0;
  bgmTimer = setInterval(() => {
    if (gameState.muted || !gameState.running) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(notes[step % notes.length], audioCtx.currentTime);
    gain.gain.setValueAtTime(0.03, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.65);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.65);
    step++;
  }, 700);
}

function toggleMute() {
  gameState.muted = !gameState.muted;
  muteBtn.textContent = gameState.muted ? "Sound: Off" : "Sound: On";
  muteBtn.classList.toggle("muted", gameState.muted);
  if (!gameState.muted) {
    playButtonSound(600);
    if (gameState.running) startBackgroundMusic();
  }
}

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
  fieldPulse: 0,
};

const level1Units = [
  { x: 205, y: 270, radius: 14, poles: [1, -1, 1, -1], fieldPulse: 0 },
  { x: 395, y: 365, radius: 14, poles: [-1, 1, -1, 1], fieldPulse: 0 },
  { x: 565, y: 265, radius: 14, poles: [1, 1, -1, -1], fieldPulse: 0 },
];

const level2Units = [
  { x: 180, y: 230, radius: 14, poles: [1, -1, 1, -1], fieldPulse: 0 },
  { x: 260, y: 340, radius: 14, poles: [-1, 1, -1, 1], fieldPulse: 0 },
  { x: 400, y: 375, radius: 14, poles: [1, 1, -1, -1], fieldPulse: 0 },
  { x: 520, y: 270, radius: 14, poles: [-1, -1, 1, 1], fieldPulse: 0 },
];

function getActiveUnits() {
  return gameState.level === 2 ? level2Units : level1Units;
}

const tubePaths = [
  [
    { x: 45, y: 240 },
    { x: 180, y: 215 },
    { x: 260, y: 325 },
    { x: 400, y: 360 },
    { x: 520, y: 255 },
    { x: 645, y: 280 },
    { x: 745, y: 225 },
  ],
  [
    { x: 45, y: 330 },
    { x: 165, y: 365 },
    { x: 310, y: 285 },
    { x: 445, y: 315 },
    { x: 585, y: 225 },
    { x: 745, y: 225 },
  ],
];
const tubeWaypoints = tubePaths[0];

const tubeRadius = 22;
let destinationPulse = 0;
const deliveryPopups = [];

const ions = Array.from({ length: 14 }, (_, i) => {
  const pathIndex = i % tubePaths.length;
  const start = tubePaths[pathIndex][0];
  return {
    x: start.x,
    y: start.y + (Math.random() - 0.5) * 14,
    pathIndex,
    waypointIndex: 1,
    speed: 75 + Math.random() * 25,
    radius: 4 + Math.random() * 2,
    charge: i % 2 === 0 ? 1 : -1,
    phase: Math.random() * Math.PI * 2,
    delay: i * 0.55,
    trail: [],
  };
});

highScoreEl.textContent = gameState.highScore;

function updateLevelProgress() {
  if (gameState.level === 1) {
    levelProgressEl.textContent = `Lv 1 (${Math.min(gameState.score, 100)}/100)`;
  } else {
    levelProgressEl.textContent = "Lv 2 (MAX)";
  }
}

function updateScore(points) {
  gameState.score += points;
  scoreEl.textContent = gameState.score;

  if (gameState.score >= 100 && gameState.level === 1) {
    gameState.level = 2;
  }
  updateLevelProgress();

  if (gameState.score > gameState.highScore) {
    gameState.highScore = gameState.score;
    highScoreEl.textContent = gameState.highScore;
    localStorage.setItem("gameHighScore", String(gameState.highScore));
  }

  if (gameState.score >= gameState.targetScore && gameState.running) {
    endGame(true);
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

  // Warm sun & recurring Moon-Tide orb
  const sunGrad = ctx.createRadialGradient(680, 75, 10, 680, 75, 70);
  sunGrad.addColorStop(0, "rgba(254, 249, 195, 0.95)");
  sunGrad.addColorStop(0.4, "rgba(253, 224, 71, 0.45)");
  sunGrad.addColorStop(1, "rgba(253, 224, 71, 0)");
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(680, 75, 70, 0, Math.PI * 2);
  ctx.fill();

  // Moon-tide indicator in the sky (glows brighter at high tide)
  const moonGlow = 0.25 + gameState.tideLevel * 0.55;
  ctx.save();
  ctx.fillStyle = `rgba(224, 242, 254, ${moonGlow})`;
  ctx.beginPath();
  ctx.arc(585, 58, 18 + gameState.tideLevel * 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.arc(585, 58, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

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

  // Animated ocean waves & seafoam (rises and falls with the moon tide)
  const tideOffset = (gameState.tideLevel - 0.5) * 28;
  for (let layer = 0; layer < 3; layer++) {
    const baseY = 245 + layer * 34 + tideOffset * (0.4 + layer * 0.25);
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= canvas.width; x += 20) {
      const y = baseY + Math.sin(x * 0.02 + timeSec * (1.4 + layer * 0.35) + layer) * (5 + layer);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(canvas.width, 385);
    ctx.lineTo(0, 385);
    ctx.closePath();
    ctx.fillStyle = layer === 2 ? "rgba(224, 242, 254, 0.42)" : "rgba(14, 165, 233, 0.48)";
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

  const isZeroFriction = gameState.room === "zero";
  const targetVx = inputX * player.speed;
  const targetVy = inputY * player.speed;

  if (isZeroFriction) {
    // Zero-friction room: low acceleration, almost no damping (glides with momentum)
    if (inputX !== 0) player.vx += (targetVx - player.vx) * (1 - Math.exp(-2.2 * deltaTime));
    if (inputY !== 0) player.vy += (targetVy - player.vy) * (1 - Math.exp(-2.2 * deltaTime));
    player.vx *= 0.996;
    player.vy *= 0.996;
  } else {
    // High-friction room: snappy response and quick stopping
    const blend = 1 - Math.exp(-16 * deltaTime);
    player.vx += (targetVx - player.vx) * blend;
    player.vy += (targetVy - player.vy) * blend;
  }

  player.x += player.vx * deltaTime;
  player.y += player.vy * deltaTime;

  // Active receding moon-tide hazard in Level 2
  if (gameState.level === 2 && gameState.tideReceding) {
    player.y -= 38 * deltaTime;
    player.x += Math.sin(performance.now() * 0.004) * 28 * deltaTime;
  }

  // Keep player inside the game screen (bounce softly in zero-friction)
  if (player.x < player.radius || player.x > canvas.width - player.radius) {
    player.x = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x));
    player.vx = isZeroFriction ? -player.vx * 0.7 : 0;
  }
  if (player.y < player.radius + 10 || player.y > canvas.height - player.radius) {
    player.y = Math.max(player.radius + 10, Math.min(canvas.height - player.radius, player.y));
    player.vy = isZeroFriction ? -player.vy * 0.7 : 0;
  }

  resolveObstacleCollisions(isZeroFriction);

  if (player.interactTimer > 0) {
    player.interactTimer = Math.max(0, player.interactTimer - deltaTime);
  }
  if (player.fieldPulse > 0) {
    player.fieldPulse = Math.max(0, player.fieldPulse - deltaTime * 2.2);
  }
  for (const unit of getActiveUnits()) {
    if (unit.fieldPulse > 0) {
      unit.fieldPulse = Math.max(0, unit.fieldPulse - deltaTime * 2.2);
    }
  }
}

function pushOutOfEllipse(cx, cy, rx, ry, isZeroFriction) {
  const ex = rx + player.radius;
  const ey = ry + player.radius;
  const dx = player.x - cx;
  const dy = player.y - cy;
  const normDist = Math.hypot(dx / ex, dy / ey);

  if (normDist < 1 && normDist > 0.0001) {
    const scale = 1 / normDist;
    player.x = cx + dx * scale;
    player.y = cy + dy * scale;

    // Cancel or softly bounce velocity into the obstacle
    const nx = dx / ex;
    const ny = dy / ey;
    const len = Math.hypot(nx, ny) || 1;
    const ux = nx / len;
    const uy = ny / len;
    const dot = player.vx * ux + player.vy * uy;
    if (dot < 0) {
      const bounce = isZeroFriction ? 1.5 : 1;
      player.vx -= bounce * dot * ux;
      player.vy -= bounce * dot * uy;
    }
  }
}

function resolveObstacleCollisions(isZeroFriction) {
  // Coastal rock obstacles
  for (const r of rocks) {
    pushOutOfEllipse(r.x, r.y - r.ry * 0.25, r.rx * 0.9, r.ry * 0.75, isZeroFriction);
  }

  // Tidepool barriers
  for (const pool of tidepools) {
    pushOutOfEllipse(pool.x, pool.y, pool.rx + 4, pool.ry + 3, isZeroFriction);
  }
}

function interact() {
  if (!gameState.running) return;
  player.interactTimer = 0.35;
  player.fieldPulse = 1;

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
  const pulse = unit.fieldPulse || 0;
  const fieldRadius = unit.radius + 36 + pulse * 14;

  // Outer glowing magnetic aura
  ctx.save();
  const auraGrad = ctx.createRadialGradient(
    unit.x,
    unit.y,
    unit.radius * 0.5,
    unit.x,
    unit.y,
    fieldRadius + 16
  );
  auraGrad.addColorStop(0, `rgba(56, 189, 248, ${0.18 + pulse * 0.22})`);
  auraGrad.addColorStop(0.6, `rgba(45, 212, 191, ${0.1 + pulse * 0.14})`);
  auraGrad.addColorStop(1, "rgba(14, 165, 233, 0)");
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(unit.x, unit.y, fieldRadius + 16, 0, Math.PI * 2);
  ctx.fill();

  // Glowing flux lines between adjacent poles (changes shape with polarity)
  ctx.shadowBlur = 12 + pulse * 10;
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    const p1 = positions[i];
    const p2 = positions[next];
    const opposite = unit.poles[i] !== unit.poles[next];

    ctx.strokeStyle = opposite
      ? `rgba(56, 189, 248, ${0.65 + pulse * 0.3})`
      : `rgba(244, 114, 182, ${0.6 + pulse * 0.3})`;
    ctx.shadowColor = opposite ? "#38bdf8" : "#f472b6";
    ctx.lineWidth = 2 + pulse * 1.2;

    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    const bend = opposite ? 0.55 : 1.35 + Math.sin(timeSec * 4 + i) * 0.08;
    const ctrlX = unit.x + (midX - unit.x) * bend;
    const ctrlY = unit.y + (midY - unit.y) * bend;

    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(ctrlX, ctrlY, p2.x, p2.y);
    ctx.stroke();
  }

  // Animated dashed field ring
  ctx.shadowBlur = 8;
  ctx.shadowColor = "#7dd3fc";
  ctx.strokeStyle = `rgba(186, 230, 253, ${0.35 + pulse * 0.35})`;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 6]);
  ctx.lineDashOffset = -timeSec * 22;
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
  unit.fieldPulse = 1;
}

function rotatePoles(unit, clockwise = true) {
  if (clockwise) {
    unit.poles.unshift(unit.poles.pop());
  } else {
    unit.poles.push(unit.poles.shift());
  }
  unit.fieldPulse = 1;
}

function drawTube(timeSec) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Draw all winding tube paths
  for (const path of tubePaths) {
    // Outer tube casing
    ctx.strokeStyle = "rgba(14, 116, 144, 0.5)";
    ctx.lineWidth = tubeRadius * 2 + 6;
    ctx.beginPath();
    ctx.moveTo(path[0].x, path[0].y);
    for (let i = 1; i < path.length; i++) {
      ctx.lineTo(path[i].x, path[i].y);
    }
    ctx.stroke();

    // Inner translucent glass channel
    ctx.strokeStyle = "rgba(186, 230, 253, 0.22)";
    ctx.lineWidth = tubeRadius * 2;
    ctx.stroke();

    // Animated flow guide line inside the tube
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([12, 14]);
    ctx.lineDashOffset = -timeSec * 48;
    ctx.stroke();
    ctx.setLineDash([]);

    // Entrance ring
    const start = path[0];
    ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
    ctx.strokeStyle = "#7dd3fc";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(start.x, start.y, tubeRadius * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Destination portal at the end of the tube
  const dest = tubeWaypoints[tubeWaypoints.length - 1];
  const pulseScale = 1 + Math.sin(timeSec * 4) * 0.08 + destinationPulse * 0.35;
  ctx.fillStyle = destinationPulse > 0 ? "rgba(45, 212, 191, 0.65)" : "rgba(45, 212, 191, 0.35)";
  ctx.strokeStyle = "#2dd4bf";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(dest.x, dest.y, tubeRadius * 0.95 * pulseScale, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f0fdfa";
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("GOAL", dest.x, dest.y + 4);

  ctx.restore();
}

function updateIons(deltaTime, timeSec) {
  if (destinationPulse > 0) {
    destinationPulse = Math.max(0, destinationPulse - deltaTime * 2.5);
  }

  for (const ion of ions) {
    if (ion.delay > 0) {
      ion.delay -= deltaTime;
      continue;
    }

    // Save recent positions for a smooth glowing trail
    ion.trail.push({ x: ion.x, y: ion.y });
    if (ion.trail.length > 8) ion.trail.shift();

    const path = tubePaths[ion.pathIndex];
    const target = path[ion.waypointIndex];
    const dx = target.x - ion.x;
    const dy = target.y - ion.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 10) {
      ion.waypointIndex += 1;

      // Detect when ion reaches the destination
      if (ion.waypointIndex >= path.length) {
        updateScore(25);
        destinationPulse = 1;
        const dest = path[path.length - 1];
        deliveryPopups.push({ x: dest.x, y: dest.y - 18, life: 0.9 });
        ion.waypointIndex = 1;
        ion.x = path[0].x;
        ion.y = path[0].y + (Math.random() - 0.5) * 14;
        ion.trail = [];
        continue;
      }
    } else {
      const isZeroFriction = gameState.room === "zero";
      const tideSpeedMult = 0.85 + gameState.tideLevel * 0.4;
      const levelSpeedMult = gameState.level === 2 ? 1.5 : 1.0;
      const speedMult = (isZeroFriction ? 1.45 : 0.9) * tideSpeedMult * levelSpeedMult;
      const wobbleAmp = isZeroFriction ? 18 : 6;
      const step = ion.speed * speedMult * deltaTime;
      const wobble = Math.sin(timeSec * 5 + ion.phase) * wobbleAmp * deltaTime;
      const nx = dx / dist;
      const ny = dy / dist;
      // Move along tube direction with subtle perpendicular oscillation
      ion.x += nx * step - ny * wobble;
      ion.y += ny * step + nx * wobble;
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

  // Draw floating "+25" delivery popups at GOAL
  for (let i = deliveryPopups.length - 1; i >= 0; i--) {
    const p = deliveryPopups[i];
    p.y -= 28 * 0.016;
    p.life -= 0.016;
    if (p.life <= 0) {
      deliveryPopups.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.fillStyle = `rgba(94, 234, 212, ${p.life})`;
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("+25", p.x, p.y);
    ctx.restore();
  }
}

function drawRoomIndicator() {
  const isZero = gameState.room === "zero";
  const label = isZero ? "ZERO-FRICTION ROOM" : "HIGH-FRICTION ROOM";

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.strokeStyle = isZero ? "#38bdf8" : "#fbbf24";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(14, 14, 190, 30, 15);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isZero ? "#7dd3fc" : "#fde68a";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, 109, 33);

  // Tide state badge
  const isHighTide = gameState.tideLevel >= 0.5;
  const isHazard = gameState.level === 2 && gameState.tideReceding;
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.strokeStyle = isHazard ? "#f43f5e" : isHighTide ? "#2dd4bf" : "#94a3b8";
  ctx.beginPath();
  ctx.roundRect(14, 50, 175, 26, 13);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isHazard ? "#fda4af" : isHighTide ? "#5eead4" : "#cbd5e1";
  ctx.fillText(
    isHazard ? "RECEDING TIDE HAZARD" : isHighTide ? "HIGH TIDE" : "LOW TIDE",
    101,
    67
  );
  ctx.restore();
}

function drawTutorialHint() {
  const hint =
    gameState.level === 2
      ? "Level 2 (Multi-Node): Fast ions & receding tide hazards! (Press L to switch level)"
      : "Medium Mode: Coordinate 3 quadrupole units across both winding tubes to GOAL!";

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.beginPath();
  ctx.roundRect(canvas.width / 2 - 235, canvas.height - 38, 470, 26, 13);
  ctx.fill();

  ctx.fillStyle = "#e0f2fe";
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(hint, canvas.width / 2, canvas.height - 21);
  ctx.restore();
}

function render(deltaTime, timestamp = 0) {
  const timeSec = timestamp / 1000;
  drawSeasideBackground(deltaTime, timeSec);
  drawTube(timeSec);
  drawIons(timeSec);

  for (const unit of getActiveUnits()) {
    drawQuadrupoleField(unit, timeSec);
  }

  drawQuadrupoleField(player, timeSec);
  drawPlayer(timeSec);
  drawRoomIndicator();
  drawTutorialHint();
}

function gameLoop(timestamp) {
  const deltaTime = Math.min((timestamp - gameState.lastTime) / 1000, 0.05);
  gameState.lastTime = timestamp;

  // Recurring moon-tide cycle
  const prevTide = gameState.tideLevel;
  gameState.tideLevel = 0.5 + 0.5 * Math.sin((timestamp / 1000) * 0.35);
  gameState.tideReceding = gameState.tideLevel < prevTide;

  if (gameState.running) {
    gameState.timeLeft = Math.max(0, gameState.timeLeft - deltaTime);
    const totalSec = Math.ceil(gameState.timeLeft);
    const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const secs = String(totalSec % 60).padStart(2, "0");
    timerEl.textContent = `${mins}:${secs}`;

    if (gameState.timeLeft <= 0) {
      endGame(false);
    } else {
      updatePlayer(deltaTime);
      updateIons(deltaTime, timestamp / 1000);
    }
  }
  render(deltaTime, timestamp);

  if (gameState.running) {
    requestAnimationFrame(gameLoop);
  }
}

function endGame(victory) {
  gameState.running = false;
  endTitle.textContent = victory ? "Victory!" : "Game Over";
  endMessage.textContent = victory
    ? `Objective completed! Final Score: ${gameState.score}`
    : `Time ran out! Final Score: ${gameState.score}`;
  endOverlay.classList.remove("hidden");
  playButtonSound(victory ? 780 : 280);
}

function startGame() {
  if (gameState.running) return;
  gameState.running = true;
  gameState.score = 0;
  gameState.level = 1;
  gameState.timeLeft = 90;
  scoreEl.textContent = "0";
  timerEl.textContent = "01:30";
  updateLevelProgress();
  startOverlay.classList.add("hidden");
  endOverlay.classList.add("hidden");
  playButtonSound(660);
  startBackgroundMusic();
  gameState.lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function goToMainMenu() {
  gameState.running = false;
  endOverlay.classList.add("hidden");
  startOverlay.classList.remove("hidden");
  playButtonSound(440);
}

function toggleRoom() {
  gameState.room = gameState.room === "high" ? "zero" : "high";
  const isZero = gameState.room === "zero";
  roomBtn.textContent = isZero ? "Zero-Friction" : "High-Friction";
  roomBtn.classList.toggle("zero-friction", isZero);
  playButtonSound(480);
}

roomBtn.addEventListener("click", toggleRoom);
muteBtn.addEventListener("click", toggleMute);
startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);
menuBtn.addEventListener("click", goToMainMenu);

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
  if (event.code === "KeyR") toggleRoom();
  if (event.code === "KeyL") {
    gameState.level = gameState.level === 1 ? 2 : 1;
    updateLevelProgress();
  }
});

canvas.addEventListener("click", (event) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const clickX = (event.clientX - rect.left) * scaleX;
  const clickY = (event.clientY - rect.top) * scaleY;

  const allUnits = [player, ...getActiveUnits()];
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
