const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const ui = {
  title: document.getElementById("titleScreen"),
  result: document.getElementById("resultScreen"),
  hearts: document.getElementById("hearts"),
  coins: document.getElementById("coinCount"),
  score: document.getElementById("score"),
  finalScore: document.getElementById("finalScore"),
  finalCoins: document.getElementById("finalCoins"),
  finalDistance: document.getElementById("finalDistance")
};

const W = canvas.width;
const H = canvas.height;
const road = { x: 65, width: 290 };
const keys = { up: false, down: false, left: false, right: false };

let state = "title";
let player, coins, obstacles, boosts;
let coinCount = 0;
let distance = 0;
let health = 3;
let roadOffset = 0;
let spawnClock = 0;
let boostTimer = 0;
let invincibleTimer = 0;
let lastTime = 0;

function resetGame() {
  player = { x: W / 2, y: H - 130, w: 38, h: 62, speed: 270 };
  coins = [];
  obstacles = [];
  boosts = [];
  coinCount = 0;
  distance = 0;
  health = 3;
  roadOffset = 0;
  spawnClock = 0;
  boostTimer = 0;
  invincibleTimer = 0;
  updateHud();
}

function updateHud() {
  ui.hearts.textContent = "♥ ".repeat(health).trim() + (health < 3 ? " ♡".repeat(3 - health) : "");
  ui.coins.textContent = coinCount;
  ui.score.textContent = getScore();
}

function getScore() {
  return coinCount * 100 + Math.floor(distance);
}

function startGame() {
  resetGame();
  state = "playing";
  ui.title.classList.add("hidden");
  ui.result.classList.add("hidden");
  lastTime = performance.now();
  requestAnimationFrame(loop);
}

function endGame() {
  state = "result";
  ui.finalScore.textContent = getScore().toLocaleString();
  ui.finalCoins.textContent = coinCount;
  ui.finalDistance.textContent = Math.floor(distance);
  ui.result.classList.remove("hidden");
}

function drawRoad(dt) {
  // 道路の外側と芝生
  ctx.fillStyle = "#287448";
  ctx.fillRect(0, 0, W, H);
  for (let y = -30; y < H; y += 70) {
    const yy = (y + roadOffset * 0.45) % (H + 70);
    ctx.fillStyle = "#318653";
    ctx.fillRect(0, yy, road.x - 8, 34);
    ctx.fillRect(road.x + road.width + 8, yy, W, 34);
  }

  ctx.fillStyle = "#414950";
  ctx.fillRect(road.x, 0, road.width, H);
  ctx.fillStyle = "#f3f0d7";
  ctx.fillRect(road.x + 7, 0, 4, H);
  ctx.fillRect(road.x + road.width - 11, 0, 4, H);

  // 中央の破線
  ctx.fillStyle = "#f6e9a8";
  const dashOffset = roadOffset % 90;
  for (let y = -90; y < H + 90; y += 90) {
    ctx.fillRect(W / 2 - 3, y + dashOffset, 6, 48);
  }
}

function drawCar(x, y, color = "#e94b52", isPlayer = false) {
  ctx.save();
  ctx.translate(x, y);
  // タイヤ
  ctx.fillStyle = "#171b20";
  ctx.fillRect(-22, -19, 7, 19);
  ctx.fillRect(15, -19, 7, 19);
  ctx.fillRect(-22, 14, 7, 19);
  ctx.fillRect(15, 14, 7, 19);
  // 車体
  ctx.fillStyle = color;
  roundRect(-16, -30, 32, 60, 9);
  ctx.fill();
  // 窓
  ctx.fillStyle = "#aee5f5";
  roundRect(-11, -18, 22, 17, 5);
  ctx.fill();
  ctx.fillStyle = "#25465a";
  roundRect(-11, 7, 22, 12, 4);
  ctx.fill();
  // ライト
  ctx.fillStyle = "#fff1a6";
  ctx.fillRect(-12, -29, 7, 4);
  ctx.fillRect(5, -29, 7, 4);
  if (isPlayer) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.strokeRect(-19, -33, 38, 66);
  }
  ctx.restore();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawCoin(item) {
  ctx.beginPath();
  ctx.fillStyle = "#ffc928";
  ctx.strokeStyle = "#fff0a1";
  ctx.lineWidth = 3;
  ctx.arc(item.x, item.y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#9d6511";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("$", item.x, item.y + 1);
}

function drawBoost(item) {
  ctx.fillStyle = "#53d8ff";
  ctx.beginPath();
  ctx.moveTo(item.x, item.y - 15);
  ctx.lineTo(item.x + 14, item.y);
  ctx.lineTo(item.x, item.y + 15);
  ctx.lineTo(item.x - 14, item.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#123c62";
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("S", item.x, item.y);
}

function spawnObjects(dt) {
  spawnClock += dt;
  if (spawnClock > 0.85) {
    spawnClock = 0;
    const lane = [125, 210, 295][Math.floor(Math.random() * 3)];
    const roll = Math.random();
    if (roll < 0.55) {
      coins.push({ x: lane, y: -20, r: 12 });
    } else if (roll < 0.88) {
      obstacles.push({ x: lane, y: -40, w: 42, h: 58, color: ["#7e8da0", "#d47b3c", "#7e68c9"][Math.floor(Math.random() * 3)] });
    } else {
      boosts.push({ x: lane, y: -20 });
    }
  }
}

function hit(a, b, padding = 0) {
  return Math.abs(a.x - b.x) < (a.w / 2 + (b.r || b.w / 2) - padding) &&
         Math.abs(a.y - b.y) < (a.h / 2 + (b.r || b.h / 2) - padding);
}

function update(dt) {
  if (state !== "playing") return;

  const moveSpeed = boostTimer > 0 ? player.speed * 1.45 : player.speed;
  let dx = 0, dy = 0;
  if (keys.left) dx--;
  if (keys.right) dx++;
  if (keys.up) dy--;
  if (keys.down) dy++;
  if (dx && dy) {
    dx *= Math.SQRT1_2;
    dy *= Math.SQRT1_2;
  }

  player.x += dx * moveSpeed * dt;
  player.y += dy * moveSpeed * dt;
  player.x = Math.max(road.x + 30, Math.min(road.x + road.width - 30, player.x));
  player.y = Math.max(95, Math.min(H - 45, player.y));

  const worldSpeed = boostTimer > 0 ? 330 : 245;
  roadOffset += worldSpeed * dt;
  distance += worldSpeed * dt / 20;
  if (boostTimer > 0) boostTimer -= dt;
  if (invincibleTimer > 0) invincibleTimer -= dt;

  spawnObjects(dt);

  for (const item of coins) item.y += worldSpeed * dt;
  for (const item of obstacles) item.y += worldSpeed * dt;
  for (const item of boosts) item.y += worldSpeed * dt;

  coins = coins.filter(item => item.y < H + 30);
  obstacles = obstacles.filter(item => item.y < H + 50);
  boosts = boosts.filter(item => item.y < H + 30);

  coins = coins.filter(item => {
    if (hit(player, { ...item, w: 24, h: 24 })) {
      coinCount++;
      return false;
    }
    return true;
  });

  boosts = boosts.filter(item => {
    if (hit(player, { ...item, w: 28, h: 28 })) {
      boostTimer = 4;
      return false;
    }
    return true;
  });

  obstacles.forEach(item => {
    if (!item.hit && invincibleTimer <= 0 && hit(player, item, 5)) {
      item.hit = true;
      health--;
      invincibleTimer = 1.3;
      if (health <= 0) endGame();
    }
  });

  updateHud();
}

function draw() {
  drawRoad(0);
  coins.forEach(drawCoin);
  boosts.forEach(drawBoost);

  obstacles.forEach(item => {
    ctx.fillStyle = item.color;
    roundRect(item.x - item.w / 2, item.y - item.h / 2, item.w, item.h, 8);
    ctx.fill();
    ctx.fillStyle = "#ffffffaa";
    ctx.fillRect(item.x - 10, item.y - 12, 20, 7);
  });

  if (player && (invincibleTimer <= 0 || Math.floor(invincibleTimer * 12) % 2 === 0)) {
    drawCar(player.x, player.y, boostTimer > 0 ? "#29b9e8" : "#e94b52", true);
  }

  if (boostTimer > 0) {
    ctx.fillStyle = "#d8f7ff";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SPEED UP!", W / 2, 92);
  }
}

function loop(now) {
  if (state !== "playing") return;
  const dt = Math.min((now - lastTime) / 1000, 0.04);
  lastTime = now;
  update(dt);
  draw();
  if (state === "playing") requestAnimationFrame(loop);
}

function setKey(key, value) {
  if (key in keys) keys[key] = value;
}

window.addEventListener("keydown", event => {
  const map = {
    ArrowUp: "up", w: "up", W: "up",
    ArrowDown: "down", s: "down", S: "down",
    ArrowLeft: "left", a: "left", A: "left",
    ArrowRight: "right", d: "right", D: "right"
  };
  const key = map[event.key];
  if (key) {
    event.preventDefault();
    setKey(key, true);
  }
});
window.addEventListener("keyup", event => {
  const map = {
    ArrowUp: "up", w: "up", W: "up",
    ArrowDown: "down", s: "down", S: "down",
    ArrowLeft: "left", a: "left", A: "left",
    ArrowRight: "right", d: "right", D: "right"
  };
  if (map[event.key]) setKey(map[event.key], false);
});
window.addEventListener("blur", () => Object.keys(keys).forEach(k => setKey(k, false)));

document.querySelectorAll(".pad").forEach(button => {
  const key = button.dataset.key;
  const press = event => {
    event.preventDefault();
    setKey(key, true);
    button.classList.add("pressed");
  };
  const release = event => {
    event.preventDefault();
    setKey(key, false);
    button.classList.remove("pressed");
  };
  button.addEventListener("pointerdown", press);
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("pointerleave", release);
});

document.getElementById("startButton").addEventListener("click", startGame);
document.getElementById("retryButton").addEventListener("click", startGame);
document.getElementById("titleButton").addEventListener("click", () => {
  state = "title";
  ui.result.classList.add("hidden");
  ui.title.classList.remove("hidden");
  drawRoad(0);
});

// 初期画面
resetGame();
drawRoad(0);
drawCar(W / 2, H - 130, "#e94b52", true);
