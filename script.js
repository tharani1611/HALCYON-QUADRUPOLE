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

const bubbles = Array.from({ length: 28 }, () => ({
  x: Math.random() * canvas.width,
  y: Math.random() * canvas.height,
  radius: 2 + Math.random() * 5,
  speed: 18 + Math.random() * 32,
  drift: (Math.random() - 0.5) * 14,
}));

function clearScreen() {
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  oceanGrad.addColorStop(0, "#0ea5e9");
  oceanGrad.addColorStop(0.35, "#0369a1");
  oceanGrad.addColorStop(1, "#062033");
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawOceanBackground(deltaTime, timeSec) {
  clearScreen();

  // Sunbeams from the surface
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const beamX = 120 + i * 190 + Math.sin(timeSec * 0.4 + i) * 15;
    const beamGrad = ctx.createLinearGradient(beamX, 0, beamX + 60, canvas.height * 0.85);
    beamGrad.addColorStop(0, "rgba(224, 242, 254, 0.16)");
    beamGrad.addColorStop(1, "rgba(224, 242, 254, 0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(beamX - 25, 0);
    ctx.lineTo(beamX + 35, 0);
    ctx.lineTo(beamX + 120, canvas.height * 0.85);
    ctx.lineTo(beamX - 60, canvas.height * 0.85);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Gentle ocean floor silhouette
  ctx.fillStyle = "#041827";
  ctx.beginPath();
  ctx.moveTo(0, canvas.height);
  for (let x = 0; x <= canvas.width; x += 20) {
    const y = canvas.height - 32 + Math.sin(x * 0.015) * 10 + Math.cos(x * 0.03) * 5;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(canvas.width, canvas.height);
  ctx.closePath();
  ctx.fill();

  // Rising bubbles
  ctx.strokeStyle = "rgba(186, 230, 253, 0.55)";
  ctx.fillStyle = "rgba(224, 242, 254, 0.18)";
  ctx.lineWidth = 1.2;

  for (const b of bubbles) {
    b.y -= b.speed * deltaTime;
    b.x += b.drift * deltaTime;
    if (b.y + b.radius < 0) {
      b.y = canvas.height + b.radius;
      b.x = Math.random() * canvas.width;
    }

    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function render(deltaTime, timestamp = 0) {
  drawOceanBackground(deltaTime, timestamp / 1000);

  // Placeholder ready indicator when running
  if (gameState.running) {
    ctx.fillStyle = "#e0f2fe";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Ocean Odyssey — Ready to Play", canvas.width / 2, canvas.height / 2);
  }
}

function gameLoop(timestamp) {
  const deltaTime = (timestamp - gameState.lastTime) / 1000;
  gameState.lastTime = timestamp;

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
  if (event.code === "Space" && !gameState.running) {
    event.preventDefault();
    startGame();
  }
});

// Initial draw of the game screen
clearScreen();
render(0);
