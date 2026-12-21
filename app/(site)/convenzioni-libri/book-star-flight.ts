export const FLIGHT_HEIGHT = 192;
const FLOOR = FLIGHT_HEIGHT - 9;
const RADIUS = 10;
const INK = "#21386a";

type Kind = "books" | "bookmark" | "notebook";
type Obstacle = { kind: Kind; x: number; y: number; width: number; height: number; passed: boolean };
const route: Kind[] = ["books", "bookmark", "books", "notebook", "bookmark"];

export type Flight = {
  width: number;
  y: number;
  velocity: number;
  obstacles: Obstacle[];
  next: number;
  score: number;
};

function makeObstacle(index: number, x: number): Obstacle {
  const kind = route[index % route.length];
  if (kind === "bookmark") {
    return { kind, x, y: 0, width: 23, height: 66 + Math.random() * 22, passed: false };
  }
  if (kind === "notebook") {
    return { kind, x, y: 68 + Math.random() * 30, width: 61, height: 20, passed: false };
  }
  const height = 40 + Math.floor(Math.random() * 4) * 10;
  return { kind, x, y: FLOOR - height, width: 54, height, passed: false };
}

function starX(width: number) { return Math.min(115, width * .22); }

// A wider runway reveals more obstacles without increasing the wait for the first one.
function startingWidth(width: number) { return Math.min(width, 800); }

export function newFlight(width: number): Flight {
  const first = Math.max(startingWidth(width) * .55, starX(width) + 145);
  return {
    width, y: FLOOR * .55, velocity: 0, next: 2, score: 0,
    obstacles: [makeObstacle(0, first), makeObstacle(1, first + Math.min(width * .55, 216))],
  };
}

export function boost(flight: Flight) { flight.velocity = -153; }

export function advance(flight: Flight, seconds: number): boolean {
  const { width, obstacles } = flight;
  const x = starX(width);
  const speed = Math.min(146, Math.max(79, width * .27)) + Math.min(flight.score, 15) * 1.25;

  flight.velocity = Math.min(220, flight.velocity + 410 * seconds);
  flight.y += flight.velocity * seconds;
  if (flight.y < RADIUS || flight.y > FLOOR - RADIUS) {
    flight.y = Math.max(RADIUS, Math.min(FLOOR - RADIUS, flight.y));
    flight.velocity = 0;
  }
  for (const obstacle of obstacles) {
    obstacle.x -= speed * seconds;
    // Lascia un piccolo margine attorno al nastro e ai dorsi illustrati.
    const nearestX = Math.max(obstacle.x + 3, Math.min(x, obstacle.x + obstacle.width - 3));
    const nearestY = Math.max(obstacle.y + 3, Math.min(flight.y, obstacle.y + obstacle.height - 4));
    if (Math.hypot(x - nearestX, flight.y - nearestY) < RADIUS * .68) return false;
    if (!obstacle.passed && obstacle.x + obstacle.width < x - RADIUS) {
      obstacle.passed = true;
      flight.score += 1;
    }
  }
  if (obstacles[0].x + obstacles[0].width < 0) obstacles.shift();
  const last = obstacles[obstacles.length - 1];
  if (!last || last.x < width) {
    const entrance = last ? last.x + last.width + speed * 1.45 : width + 8;
    obstacles.push(makeObstacle(flight.next++, entrance));
  }
  return true;
}

export function resizeFlight(flight: Flight, width: number) {
  const ratio = startingWidth(width) / startingWidth(flight.width);
  flight.obstacles.forEach(obstacle => { obstacle.x *= ratio; });
  flight.width = width;
}

function drawObstacle(ctx: CanvasRenderingContext2D, ob: Obstacle) {
  const { x, y, width: w, height: h } = ob;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.25;
  if (ob.kind === "books") {
    const palette = ["#294589", "#b8c5e1", "#ebd4aa", "#8499c3"];
    const volumes = Math.round(h / 10);
    for (let n = 0; n < volumes; n++) {
      const row = h - (n + 1) * 10;
      const left = [0, 4, 2, 6][n % 4];
      const length = w - left - [0, 1, 4][n % 3];
      ctx.fillStyle = palette[n % 4];
      ctx.fillRect(left, row, length, 9.5);
      ctx.strokeRect(left, row, length, 9.5);
      ctx.fillStyle = "#f6f1e7";
      ctx.fillRect(left + 7, row + 2.2, length - 8, 5);
      ctx.fillStyle = "#a9a8a2";
      ctx.fillRect(left + 10, row + 5, length - 15, .7);
    }
  } else if (ob.kind === "bookmark") {
    ctx.fillStyle = "#8097c4";
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h);
    ctx.lineTo(w / 2, h - 9); ctx.lineTo(0, h); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#cdd6e8"; ctx.fillRect(4, 0, 1, h - 8);
  } else {
    ctx.beginPath();
    ctx.moveTo(0, 2); ctx.quadraticCurveTo(w * .23, -2, w * .5, 6);
    ctx.quadraticCurveTo(w * .76, -2, w, 2);
    ctx.lineTo(w - 3, h - 5); ctx.quadraticCurveTo(w * .73, h - 8, w * .5, h);
    ctx.quadraticCurveTo(w * .25, h - 8, 3, h - 5); ctx.closePath();
    ctx.fillStyle = "#f1e4c9"; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * .5, 6); ctx.lineTo(w * .5, h); ctx.stroke();
  }
  ctx.restore();
}

export function drawFlight(ctx: CanvasRenderingContext2D, flight: Flight) {
  ctx.clearRect(0, 0, flight.width, FLIGHT_HEIGHT);
  ctx.fillStyle = "#bdc7da";
  ctx.fillRect(0, FLOOR, flight.width, 1);
  flight.obstacles.forEach(obstacle => drawObstacle(ctx, obstacle));

  ctx.save();
  ctx.translate(starX(flight.width), flight.y);
  ctx.rotate(Math.max(-.2, Math.min(.25, flight.velocity / 680)));
  ctx.fillStyle = "#96a9d2";
  ctx.fillRect(-21, -1.5, 7, 1);
  ctx.fillRect(-17, 2.5, 4, 1);
  // Profilo a quattro punte del marchio ASTRA.
  ctx.fillStyle = "#15399a";
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.quadraticCurveTo(1, -2, 12, 0); ctx.quadraticCurveTo(1, 2, 0, 13);
  ctx.quadraticCurveTo(-1, 2, -12, 0); ctx.quadraticCurveTo(-1, -2, 0, -13);
  ctx.fill();
  ctx.restore();
}
