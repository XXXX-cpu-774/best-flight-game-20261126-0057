// Drawing only: the plane's state and the current screen in, pixels out.
// A chase view: the camera sits behind and above the mail plane and looks
// down Sunspill Valley. Terrain is drawn as cross-section slices, far to
// near, with the river, the runways, the towns, the trees and the clouds in
// it; the rings hang in the air ahead; the plane is a vector drawing in the
// lower middle of the frame; the HUD carries altitude, speed, heading, fuel
// and damage, a compass and an artificial horizon, all lit.
import { FONT, FONT_MONO, LEGS, PALETTE, RING, STORMS, STRIPS } from './config.js';
import { riverX, terrainHeight } from './terrain.js';
import { windAt } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_LEG = 'leg';
export const SCREEN_MISSION = 'mission';
export const SCREEN_OVER = 'over';

const DEG = Math.PI / 180;
const CAM_BACK = 26;
const CAM_UP = 7;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

// A colour is a hex string ('#7fae62') or an rgb() string from an earlier mix.
// parseColour takes either, so mixes can be chained (the fog mix mixes an
// already-mixed base colour).
function parseColour(colour) {
  if (colour.startsWith('rgb')) return colour.slice(4, -1).split(',').map(Number);
  return hexToRgb(colour);
}

function mixHex(a, b, t) {
  const ca = parseColour(a);
  const cb = parseColour(b);
  return `rgb(${Math.round(lerp(ca[0], cb[0], t))},${Math.round(lerp(ca[1], cb[1], t))},${Math.round(lerp(ca[2], cb[2], t))})`;
}

function terrainColour(h, dist, z) {
  let base;
  if (h < 6) {
    // Patchy fields: the floor colour varies slowly along the valley, so
    // each stretch of ground reads as a different field, not flat paint.
    const patch = 0.5 + 0.5 * Math.sin(z * 0.013) * Math.sin(z * 0.007 + 2);
    base = mixHex(PALETTE.floor, PALETTE.floorDry, patch * 0.55);
  } else if (h < 18) base = mixHex(PALETTE.floor, PALETTE.slope, (h - 6) / 12);
  else if (h < 55) base = mixHex(PALETTE.slope, PALETTE.rock, (h - 18) / 37);
  else base = mixHex(PALETTE.rock, PALETTE.snow, Math.min(1, (h - 55) / 60));
  const fog = clamp((dist - 250) / 500, 0, 0.45);
  return mixHex(base, PALETTE.skyHorizon, fog);
}

export function createRenderer(canvas, terrain) {
  const context = canvas.getContext('2d');
  const view = { width: 1280, height: 800, f: 620, cx: 640, cy: 400 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    view.width = Math.round(window.innerWidth * ratio);
    view.height = Math.round(window.innerHeight * ratio);
    canvas.width = view.width;
    canvas.height = view.height;
    view.cx = view.width / 2;
    view.cy = view.height / 2;
    view.f = view.height * 0.78;
  }

  function font(size, mono) {
    const key = `${size}${mono ? 'm' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${mono ? '600 ' : ''}${size}px ${mono ? FONT_MONO : FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, mono) {
    context.font = font(size, mono);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  // Camera behind the plane, looking down the valley along its heading.
  function cameraFor(plane, time) {
    const shake = plane.shake;
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 6 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 6 : 0;
    return {
      x: plane.x - Math.sin(plane.heading) * CAM_BACK + sx,
      y: plane.y + CAM_UP + sy,
      z: plane.z - Math.cos(plane.heading) * CAM_BACK,
      yaw: plane.heading,
      pitch: clamp(0.06 + plane.pitch * 0.25, 0, 0.3),
    };
  }

  // World point -> screen point, or null when behind the camera.
  function project(cam, px, py, pz) {
    const dx = px - cam.x;
    const dy = py - cam.y;
    const dz = pz - cam.z;
    const cosY = Math.cos(cam.yaw);
    const sinY = Math.sin(cam.yaw);
    const x1 = dx * cosY - dz * sinY;
    const z1 = dx * sinY + dz * cosY;
    const cosP = Math.cos(cam.pitch);
    const sinP = Math.sin(cam.pitch);
    const y2 = dy * cosP + z1 * sinP;
    const z2 = -dy * sinP + z1 * cosP;
    if (z2 < 2) return null;
    return {
      x: view.cx + (x1 / z2) * view.f,
      y: view.cy - (y2 / z2) * view.f,
      d: z2,
    };
  }

  function drawSky(cam) {
    const gradient = context.createLinearGradient(0, 0, 0, view.height);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.45, PALETTE.skyMid);
    gradient.addColorStop(0.72, PALETTE.skyHorizon);
    gradient.addColorStop(1, PALETTE.skyHorizon);
    context.fillStyle = gradient;
    context.fillRect(0, 0, view.width, view.height);
    // The sun hangs low ahead of the valley, its screen spot drifting with
    // the heading so it never sits still.
    const sunAz = 0.6;
    const rel = sunAz - cam.yaw;
    const sunX = view.cx + Math.sin(rel) * view.f * 0.9;
    const sunY = view.cy - 0.28 * view.f;
    const glow = context.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
    glow.addColorStop(0, PALETTE.sunCore);
    glow.addColorStop(0.25, PALETTE.sun);
    glow.addColorStop(1, 'rgba(255, 217, 122, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(sunX, sunY, 130, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.sunCore;
    context.beginPath();
    context.arc(sunX, sunY, 26, 0, Math.PI * 2);
    context.fill();
  }

  function drawTerrain(cam) {
    const zStart = cam.z + 18;
    const zEnd = cam.z + 720;
    // Cross-section slices, far to near. Each slice is one polygon filled
    // with a vertical gradient, so the valley shades smoothly: rock and snow
    // on the wall tops, slope, then patchy farmland on the floor. A gradient
    // per slice keeps the walls smooth instead of a staircase of flat quads.
    for (let z = zEnd; z >= zStart; z -= 18) {
      const points = [];
      for (let x = -280; x <= 280; x += 14) {
        points.push(project(cam, x, terrainHeight(x, z), z));
      }
      if (points.length < 2 || !points[0] || !points[points.length - 1]) continue;
      let topY = Infinity;
      for (const p of points) if (p.y < topY) topY = p.y;
      const midPoint = points[Math.floor(points.length / 2)];
      const floorY = midPoint.y;
      const dist = z - cam.z;
      const floorCol = terrainColour(2, dist, z);
      const slopeCol = terrainColour(25, dist, z);
      const wallCol = terrainColour(85, dist, z);
      const floorStop = clamp((floorY - topY) / (view.height - topY), 0.15, 0.85);
      const grad = context.createLinearGradient(0, topY, 0, view.height);
      grad.addColorStop(0, wallCol);
      grad.addColorStop(floorStop * 0.5, slopeCol);
      grad.addColorStop(floorStop, floorCol);
      grad.addColorStop(1, floorCol);
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i += 1) context.lineTo(points[i].x, points[i].y);
      context.lineTo(points[points.length - 1].x, view.height);
      context.lineTo(points[0].x, view.height);
      context.closePath();
      context.fill();
    }
    drawRiver(cam);
    drawRunways(cam);
    drawBuildings(cam);
    drawTrees(cam);
    drawClouds(cam);
  }

  function drawRiver(cam) {
    const left = [];
    const right = [];
    const centre = [];
    for (let z = cam.z + 700; z >= cam.z + 18; z -= 25) {
      const rx = riverX(z);
      const h = terrainHeight(rx, z) + 0.4;
      const a = project(cam, rx - 7, h, z);
      const b = project(cam, rx + 7, h, z);
      const c = project(cam, rx, h, z);
      if (a && b && c) {
        left.push(a);
        right.push(b);
        centre.push(c);
      }
    }
    if (left.length < 2) return;
    context.fillStyle = PALETTE.river;
    context.beginPath();
    context.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < left.length; i += 1) context.lineTo(left[i].x, left[i].y);
    for (let i = right.length - 1; i >= 0; i -= 1) context.lineTo(right[i].x, right[i].y);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.riverLight;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(centre[0].x, centre[0].y);
    for (let i = 1; i < centre.length; i += 1) context.lineTo(centre[i].x, centre[i].y);
    context.stroke();
  }

  function drawRunways(cam) {
    for (const strip of STRIPS) {
      if (strip.z1 < cam.z - 40 || strip.z0 > cam.z + 720) continue;
      const base = terrainHeight(0, (strip.z0 + strip.z1) / 2) + 0.3;
      const corners = [
        project(cam, -16, base, strip.z0),
        project(cam, 16, base, strip.z0),
        project(cam, 16, base, strip.z1),
        project(cam, -16, base, strip.z1),
      ];
      if (corners.some((p) => p === null)) continue;
      context.fillStyle = PALETTE.runway;
      context.beginPath();
      context.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i += 1) context.lineTo(corners[i].x, corners[i].y);
      context.closePath();
      context.fill();
      // Centreline dashes and threshold bars.
      context.strokeStyle = PALETTE.runwayLine;
      context.lineWidth = 2;
      for (let z = strip.z0 + 30; z < strip.z1 - 20; z += 60) {
        const a = project(cam, 0, base + 0.1, z);
        const b = project(cam, 0, base + 0.1, z + 26);
        if (a && b) {
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.lineTo(b.x, b.y);
          context.stroke();
        }
      }
      // Edge lights.
      context.fillStyle = PALETTE.ring;
      for (let z = strip.z0 + 20; z <= strip.z1; z += 50) {
        for (const x of [-16, 16]) {
          const p = project(cam, x, base + 0.6, z);
          if (p) {
            context.beginPath();
            context.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
            context.fill();
          }
        }
      }
      // The strip's name, painted on the ground at its near end.
      const label = project(cam, 0, base + 1, strip.z0 + 40);
      if (label && label.d < 500) {
        text(strip.name.toUpperCase(), label.x, label.y, 20, PALETTE.hudText, 'center', true);
      }
    }
  }

  function drawBuildings(cam) {
    for (const b of terrain.buildings) {
      if (b.z < cam.z - 20 || b.z > cam.z + 700) continue;
      const ground = terrainHeight(b.x, b.z);
      const front = b.z - b.d / 2;
      const c = [
        project(cam, b.x - b.w / 2, ground, front),
        project(cam, b.x + b.w / 2, ground, front),
        project(cam, b.x + b.w / 2, ground + b.h, front),
        project(cam, b.x - b.w / 2, ground + b.h, front),
      ];
      if (c.some((p) => p === null)) continue;
      context.fillStyle = PALETTE.townWall;
      context.beginPath();
      context.moveTo(c[0].x, c[0].y);
      for (let i = 1; i < 4; i += 1) context.lineTo(c[i].x, c[i].y);
      context.closePath();
      context.fill();
      if (b.roof) {
        const apex = project(cam, b.x, ground + b.h + 5, front);
        if (apex) {
          context.fillStyle = PALETTE.townRoof;
          context.beginPath();
          context.moveTo(c[2].x, c[2].y);
          context.lineTo(apex.x, apex.y);
          context.lineTo(c[3].x, c[3].y);
          context.closePath();
          context.fill();
        }
      }
    }
  }

  function drawTrees(cam) {
    let drawn = 0;
    for (const tree of terrain.trees) {
      if (drawn > 140) break;
      const dz = tree.z - cam.z;
      if (dz < 80 || dz > 480) continue;
      const ground = terrainHeight(tree.x, tree.z);
      const base = project(cam, tree.x, ground, tree.z);
      if (!base) continue;
      const h = Math.min(46, (view.f * tree.size) / base.d);
      if (h < 2) continue;
      context.fillStyle = tree.shade < 0.5 ? PALETTE.tree : PALETTE.treeDark;
      context.beginPath();
      context.moveTo(base.x, base.y - h);
      context.lineTo(base.x - h * 0.45, base.y);
      context.lineTo(base.x + h * 0.45, base.y);
      context.closePath();
      context.fill();
      drawn += 1;
    }
  }

  function drawClouds(cam, time) {
    for (const cloud of terrain.clouds) {
      if (cloud.z < cam.z - 40 || cloud.z > cam.z + 720) continue;
      const p = project(cam, cloud.x, cloud.y, cloud.z);
      if (!p) continue;
      const s = (view.f * cloud.s) / p.d;
      if (s < 4) continue;
      context.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [ox, oy, r] of [[-0.5, 0.1, 0.5], [0, -0.15, 0.65], [0.5, 0.12, 0.45]]) {
        context.beginPath();
        context.ellipse(p.x + ox * s, p.y + oy * s, r * s, r * s * 0.55, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
    for (const storm of STORMS) {
      if (storm.z < cam.z - 40 || storm.z > cam.z + 720) continue;
      const p = project(cam, storm.x, storm.y, storm.z);
      if (!p) continue;
      const s = (view.f * storm.r) / p.d;
      context.fillStyle = 'rgba(58, 65, 82, 0.9)';
      for (const [ox, oy, r] of [[-0.45, 0.1, 0.55], [0, -0.2, 0.7], [0.45, 0.12, 0.5], [0.1, 0.25, 0.6]]) {
        context.beginPath();
        context.ellipse(p.x + ox * s, p.y + oy * s, r * s, r * s * 0.6, 0, 0, Math.PI * 2);
        context.fill();
      }
      // A flicker of lightning now and then, so the cell reads as a hazard.
      if (Math.floor(time * 1.4) % 7 === 0) {
        context.strokeStyle = '#ffe27a';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(p.x, p.y + s * 0.5);
        context.lineTo(p.x - s * 0.12, p.y + s * 0.9);
        context.lineTo(p.x + s * 0.08, p.y + s * 1.25);
        context.stroke();
      }
    }
  }

  function drawRings(cam, state) {
    for (const ring of state.rings) {
      const dz = ring.z - cam.z;
      if (dz < 10 || dz > 800) continue;
      const p = project(cam, ring.x, ring.y, ring.z);
      if (!p) continue;
      const r = (view.f * RING.radius) / p.d;
      if (r < 3) continue;
      if (ring.missed) {
        context.strokeStyle = 'rgba(160, 170, 180, 0.5)';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(p.x, p.y, r, 0, Math.PI * 2);
        context.stroke();
        continue;
      }
      const pulse = 1 + 0.08 * Math.sin(performance.now() / 280);
      context.strokeStyle = 'rgba(255, 201, 60, 0.35)';
      context.lineWidth = 9;
      context.beginPath();
      context.arc(p.x, p.y, r * pulse, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = PALETTE.ring;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(p.x, p.y, r, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = PALETTE.ringCore;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(p.x, p.y, r * 0.82, 0, Math.PI * 2);
      context.stroke();
      if (dz < 320) {
        text(`${Math.round(dz)}m`, p.x, p.y - r - 10, 18, PALETTE.ring, 'center', true);
      }
    }
  }

  function drawPlaneSprite(plane, time) {
    const x = view.cx;
    const y = view.cy + 152;
    context.save();
    context.translate(x, y);
    context.rotate(plane.bank);
    context.lineJoin = 'round';
    // Main wings, red tips, nav lights.
    context.fillStyle = PALETTE.planeCream;
    context.strokeStyle = PALETTE.planeDark;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-88, 4);
    context.lineTo(-80, -8);
    context.lineTo(80, -8);
    context.lineTo(88, 4);
    context.lineTo(80, 12);
    context.lineTo(-80, 12);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = PALETTE.planeRed;
    context.fillRect(-88, 2, 14, 10);
    context.fillRect(74, 2, 14, 10);
    const blink = Math.floor(time * 1.5) % 2 === 0;
    context.fillStyle = '#ff4d4d';
    context.beginPath();
    context.arc(-86, 6, blink ? 4 : 2.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#4dff88';
    context.beginPath();
    context.arc(86, 6, blink ? 4 : 2.5, 0, Math.PI * 2);
    context.fill();
    // Fuselage: wide tail at the bottom, narrow nose at the top.
    context.fillStyle = PALETTE.planeCream;
    context.beginPath();
    context.moveTo(-15, 58);
    context.lineTo(-11, -62);
    context.lineTo(-6, -78);
    context.lineTo(6, -78);
    context.lineTo(11, -62);
    context.lineTo(15, 58);
    context.closePath();
    context.fill();
    context.stroke();
    // Red cheatline down the fuselage.
    context.fillStyle = PALETTE.planeRed;
    context.beginPath();
    context.moveTo(-12, 30);
    context.lineTo(-9, -55);
    context.lineTo(-5, -55);
    context.lineTo(-8, 30);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(12, 30);
    context.lineTo(9, -55);
    context.lineTo(5, -55);
    context.lineTo(8, 30);
    context.closePath();
    context.fill();
    // Canopy glass.
    context.fillStyle = PALETTE.planeGlass;
    context.beginPath();
    context.ellipse(0, -42, 7, 14, 0, 0, Math.PI * 2);
    context.fill();
    // Tailplane and fin.
    context.fillStyle = PALETTE.planeCream;
    context.beginPath();
    context.moveTo(-38, 44);
    context.lineTo(-32, 36);
    context.lineTo(32, 36);
    context.lineTo(38, 44);
    context.lineTo(30, 50);
    context.lineTo(-30, 50);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = PALETTE.planeRed;
    context.beginPath();
    context.moveTo(-8, 52);
    context.lineTo(0, 8);
    context.lineTo(8, 52);
    context.closePath();
    context.fill();
    // Spinner at the nose.
    context.fillStyle = PALETTE.planeDark;
    context.beginPath();
    context.arc(0, -78, 4, 0, Math.PI * 2);
    context.fill();
    // Damage smoke trailing off the tail.
    if (plane.damage > 45) {
      context.fillStyle = 'rgba(90, 90, 90, 0.45)';
      for (let i = 0; i < 3; i += 1) {
        const t = (time * 0.7 + i * 0.33) % 1;
        context.beginPath();
        context.arc(-14 + i * 12 + Math.sin(time * 3 + i) * 4, 66 + t * 34, 5 + t * 9, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.restore();
  }

  function drawWindStreaks(plane) {
    if (plane.speed < 45) return;
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 2;
    const n = Math.floor((plane.speed - 45) / 3);
    for (let i = 0; i < n; i += 1) {
      const y = ((i * 137 + Math.floor(performance.now() / 16) * 3) % 700) + 40;
      const x = (i * 211) % view.width;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x, y + 26);
      context.stroke();
    }
  }

  function headingDeg(heading) {
    return Math.round(((heading / DEG) % 360 + 360) % 360);
  }

  function drawHud(state, ui) {
    const plane = state.plane;
    const altFt = Math.round(plane.y * 3.281);
    const speedKt = Math.round(plane.speed * 1.944);
    const vsi = Math.round(plane.speed * Math.sin(plane.pitch) * 196.85);
    context.textBaseline = 'alphabetic';
    // Top-left: the flight instruments.
    text('ALT', 28, 34, 15, PALETTE.hudDim, 'left', true);
    text(`${altFt}`, 28, 66, 34, PALETTE.hudText, 'left', true);
    text('ft', 132, 66, 16, PALETTE.hudDim, 'left', true);
    text('SPD', 208, 34, 15, PALETTE.hudDim, 'left', true);
    text(`${speedKt}`, 208, 66, 34, PALETTE.hudText, 'left', true);
    text('kt', 288, 66, 16, PALETTE.hudDim, 'left', true);
    text('HDG', 368, 34, 15, PALETTE.hudDim, 'left', true);
    text(String(headingDeg(plane.heading)).padStart(3, '0'), 368, 66, 34, PALETTE.hudText, 'left', true);
    text('°', 442, 66, 16, PALETTE.hudDim, 'left', true);
    text(vsi >= 0 ? `CLIMB +${vsi} ft/min` : `SINK ${vsi} ft/min`, 28, 92, 15, vsi >= 0 ? PALETTE.hudGreen : PALETTE.hudAmber, 'left', true);
    // Top-centre: the mission.
    const leg = LEGS[state.leg];
    text(leg.name.toUpperCase(), view.cx, 34, 17, PALETTE.hudText, 'center', true);
    text(leg.goal, view.cx, 58, 15, PALETTE.hudDim, 'center');
    text(`RINGS ${state.ringsDone}/${state.rings.length}`, view.cx, 84, 16, PALETTE.ring, 'center', true);
    // Top-right: score and time.
    text('SCORE', view.width - 28, 34, 15, PALETTE.hudDim, 'right', true);
    text(`${state.score}`, view.width - 28, 66, 34, PALETTE.hudText, 'right', true);
    const legTime = Math.floor(state.legTime);
    text(`LEG ${Math.floor(legTime / 60)}:${String(legTime % 60).padStart(2, '0')}`, view.width - 28, 92, 15, PALETTE.hudDim, 'right', true);
    // Bottom-left: fuel and damage gauges.
    const fuelX = 28;
    const fuelY = view.height - 72;
    text('FUEL', fuelX, fuelY - 8, 14, PALETTE.hudDim, 'left', true);
    context.fillStyle = 'rgba(10, 16, 28, 0.6)';
    context.fillRect(fuelX, fuelY, 200, 14);
    const fuelColour = plane.fuel < FUEL_LOW ? PALETTE.hudRed : plane.fuel < 50 ? PALETTE.hudAmber : PALETTE.hudGreen;
    context.fillStyle = fuelColour;
    context.fillRect(fuelX, fuelY, 200 * clamp(plane.fuel / 100, 0, 1), 14);
    text(`${Math.round(plane.fuel)}%`, fuelX + 208, fuelY + 12, 14, fuelColour, 'left', true);
    text('HULL', fuelX, fuelY + 28, 14, PALETTE.hudDim, 'left', true);
    context.fillStyle = 'rgba(10, 16, 28, 0.6)';
    context.fillRect(fuelX, fuelY + 34, 200, 14);
    context.fillStyle = plane.damage > 60 ? PALETTE.hudRed : plane.damage > 30 ? PALETTE.hudAmber : PALETTE.hudGreen;
    context.fillRect(fuelX, fuelY + 34, 200 * clamp(1 - plane.damage / 100, 0, 1), 14);
    text(`${Math.round(100 - plane.damage)}%`, fuelX + 208, fuelY + 46, 14, PALETTE.hudText, 'left', true);
    // Bottom-right: the compass strip.
    drawCompass(plane.heading, windAt(plane.z, ui.time));
    // Artificial horizon, bottom centre.
    drawHorizon(plane);
    // Warnings.
    if (state.engineOut) {
      const flash = Math.floor(ui.time * 2) % 2 === 0;
      if (flash) text('ENGINE OUT — GLIDE TO A RUNWAY', view.cx, 130, 22, PALETTE.hudRed, 'center', true);
    } else if (plane.fuel < FUEL_LOW) {
      const flash = Math.floor(ui.time * 2) % 2 === 0;
      if (flash) text('LOW FUEL', view.cx, 130, 22, PALETTE.hudRed, 'center', true);
    }
    if (ui.muted) text('MUTED — M TO UNMUTE', view.cx, view.height - 16, 14, PALETTE.hudDim, 'center', true);
  }

  const FUEL_LOW = 25;

  function drawCompass(heading, wind) {
    const w = 220;
    const h = 30;
    const x = view.width - 28 - w;
    const y = view.height - 58;
    context.fillStyle = 'rgba(10, 16, 28, 0.6)';
    context.fillRect(x, y, w, h);
    const deg = headingDeg(heading);
    const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    context.save();
    context.beginPath();
    context.rect(x, y, w, h);
    context.clip();
    for (let d = -180; d <= 180; d += 15) {
      const hd = (deg + d + 360) % 360;
      const px = x + w / 2 + (d / 180) * (w / 2);
      const major = hd % 45 === 0;
      context.strokeStyle = PALETTE.hudDim;
      context.lineWidth = major ? 2 : 1;
      context.beginPath();
      context.moveTo(px, y + h - (major ? 12 : 7));
      context.lineTo(px, y + h);
      context.stroke();
      if (major) text(labels[hd], px, y + 14, 13, PALETTE.hudText, 'center', true);
    }
    context.restore();
    context.fillStyle = PALETTE.ring;
    context.beginPath();
    context.moveTo(x + w / 2, y - 2);
    context.lineTo(x + w / 2 - 6, y - 10);
    context.lineTo(x + w / 2 + 6, y - 10);
    context.closePath();
    context.fill();
    const windArrow = wind >= 0 ? '→' : '←';
    text(`WIND ${windArrow} ${Math.abs(Math.round(wind * 1.94))} kt`, x + w, y + 48, 13, PALETTE.hudDim, 'right', true);
  }

  function drawHorizon(plane) {
    const cx = view.cx;
    const cy = view.height - 84;
    const r = 42;
    context.save();
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.clip();
    context.translate(cx, cy);
    context.rotate(-plane.bank);
    const pitchPx = clamp(plane.pitch * 60, -r, r);
    context.fillStyle = '#4a90d9';
    context.fillRect(-r, -r + pitchPx - r, r * 2, r * 2);
    context.fillStyle = '#8a6b48';
    context.fillRect(-r, pitchPx, r * 2, r * 2);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-r, pitchPx);
    context.lineTo(r, pitchPx);
    context.stroke();
    context.restore();
    context.strokeStyle = PALETTE.hudText;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.stroke();
    // Fixed aircraft symbol.
    context.fillStyle = PALETTE.ring;
    context.fillRect(cx - 14, cy - 1, 10, 3);
    context.fillRect(cx + 4, cy - 1, 10, 3);
    context.beginPath();
    context.arc(cx, cy, 3, 0, Math.PI * 2);
    context.fill();
    text('ATT', cx, cy + r + 16, 12, PALETTE.hudDim, 'center', true);
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const lineHeight = 30;
    const height = 150 + lines.length * lineHeight + 46;
    const x = (view.width - width) / 2;
    const y = (view.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, view.cx, y + 62, 44, accent || PALETTE.hudText, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], view.cx, y + 116 + i * lineHeight, 20, PALETTE.hudDim, 'center');
    }
    text(prompt, view.cx, y + height - 26, 20, PALETTE.ring, 'center');
  }

  /** Paint one frame: the valley, the rings, the plane, then the HUD or a panel. */
  function draw(state, screen, best, ui) {
    const plane = state.plane;
    const cam = cameraFor(plane, ui.time);
    context.setTransform(1, 0, 0, 1, 0, 0);
    drawSky(cam);
    drawTerrain(cam);
    drawRings(cam, state);
    drawPlaneSprite(plane, ui.time);
    drawWindStreaks(plane);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Fly the mail down Sunspill Valley: rings, then the runway.',
        'W/S throttle · ←/→ bank · ↑/↓ climb & dive · mouse steers · Space brake',
        'Fuel drains, the hull only takes so much. Land soft, land centred.',
        `Best score: ${best}`,
      ];
      drawPanel('CANYON COURIER', lines, 'Press Space or click to fly', PALETTE.ring);
      return;
    }
    drawHud(state, ui);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The valley will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_LEG) {
      const landing = state.lastLanding || { strip: '', points: 0, soft: 0, centre: 0, timeBonus: 0 };
      const next = state.leg + 1 < LEGS.length ? LEGS[state.leg + 1].name : '';
      const lines = [
        `Landed at ${landing.strip} — ${landing.points} points`,
        `Soft touchdown ${landing.soft} · Centreline ${landing.centre} · Time bonus ${landing.timeBonus}`,
        `Score so far: ${state.score}`,
        next,
      ];
      drawPanel('Leg complete', lines, 'Press Space to fly the next leg');
    } else if (screen === SCREEN_MISSION) {
      const minutes = Math.floor(state.totalTime / 60);
      const seconds = Math.floor(state.totalTime % 60);
      const lines = [
        `All three legs flown — the mail is delivered.`,
        `Landings ${state.landings} · Rings ${state.ringsDone} · Time ${minutes}:${String(seconds).padStart(2, '0')}`,
        `Final score: ${state.score}`,
        `Best score: ${Math.max(best, state.score)}`,
      ];
      drawPanel('Mission complete', lines, 'Press Space to fly again', PALETTE.hudGreen);
    } else if (screen === SCREEN_OVER) {
      const lines = [
        state.crashReason || 'The flight ended.',
        `Score: ${state.score}`,
        `Best score: ${Math.max(best, state.score)}`,
      ];
      drawPanel('Crashed', lines, 'Press Space or click to try again', PALETTE.hudRed);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
