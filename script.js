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

function clearScreen() {
  ctx.fillStyle = "#020617";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function render(deltaTime) {
  clearScreen();

  // Draw subtle background grid for the game screen
  ctx.strokeStyle = "rgba(51, 65, 85, 0.35)";
  ctx.lineWidth = 1;
  const gridSize = 40;

  for (let x = 0; x <= canvas.width; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }

  for (let y = 0; y <= canvas.height; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Placeholder ready indicator when running
  if (gameState.running) {
    ctx.fillStyle = "#38bdf8";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Game Screen Ready", canvas.width / 2, canvas.height / 2);
  }
}

function gameLoop(timestamp) {
  const deltaTime = (timestamp - gameState.lastTime) / 1000;
  gameState.lastTime = timestamp;

  render(deltaTime);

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
