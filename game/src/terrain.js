// Sunspill Valley: the terrain the plane flies over. Everything here is a pure
// function of (x, z) plus a seeded scatter of trees, town buildings and clouds,
// so the same seed always builds the same valley. The valley floor is gentle
// rolling ground with a winding river; beyond the floor the canyon walls rise
// steeply; the ground flattens out around each airstrip so a landing is fair.
import { STRIPS, WORLD } from './config.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** The river's centre line: it winds down the valley floor. */
export function riverX(z) {
  return 26 * Math.sin(z * 0.0016 + 0.5) + 10 * Math.sin(z * 0.004);
}

/** Rolling height of the valley floor, before the walls and the strips. */
function floorHeight(x, z) {
  return (
    6 * Math.sin(z * 0.004) +
    4 * Math.sin(z * 0.011 + 1.7) +
    2 * Math.sin(z * 0.023 + 0.4) +
    3 * Math.sin(x * 0.05 + z * 0.003)
  );
}

function stripBaseHeight(strip) {
  return floorHeight(0, (strip.z0 + strip.z1) / 2);
}

/**
 * Ground height in metres at (x, z). Near a strip the ground blends to the
 * strip's flat base height so the runway sits on level ground.
 */
export function terrainHeight(x, z) {
  const zz = Math.min(Math.max(z, 0), WORLD.length);
  let h = floorHeight(x, zz);
  const ax = Math.abs(x);
  if (ax > WORLD.wallStart) {
    const w = (ax - WORLD.wallStart) / 60;
    // The walls top out around 95 m above the floor, with a wavy ridge line:
    // a canyon to fly in, not a pit the sky never reaches.
    const cap = 95 + 20 * Math.sin(x * 0.045 + 1.3);
    h += Math.min(cap, w * w * 40 + w * 10);
  }
  for (const strip of STRIPS) {
    const centre = (strip.z0 + strip.z1) / 2;
    const dz = Math.abs(zz - centre);
    if (dz < 220 && ax < 80) {
      const blend = smoothstep(220, 90, dz) * smoothstep(80, 45, ax);
      h = h * (1 - blend) + stripBaseHeight(strip) * blend;
    }
  }
  return h;
}

/** True when (x, z) is on a runway's paved strip. */
export function onRunway(x, z) {
  for (const strip of STRIPS) {
    if (Math.abs(x) <= 16 && z >= strip.z0 && z <= strip.z1) return strip;
  }
  return null;
}

function scatter(random, count, z0, z1, xMax, minGap) {
  const points = [];
  let guard = 0;
  while (points.length < count && guard < count * 40) {
    guard += 1;
    const x = (random() * 2 - 1) * xMax;
    const z = z0 + random() * (z1 - z0);
    if (Math.abs(x - riverX(z)) < 16) continue;
    if (onRunway(x, z)) continue;
    let ok = true;
    for (const p of points) {
      if (Math.abs(p.x - x) < minGap && Math.abs(p.z - z) < minGap) {
        ok = false;
        break;
      }
    }
    if (ok) points.push({ x, z });
  }
  return points;
}

/**
 * The valley's fixed dressing: trees on the floor, town buildings beside the
 * first two strips, and soft clouds hanging over the valley. Built once.
 */
export function createTerrain(random) {
  const trees = [];
  for (let band = 0; band < 9; band += 1) {
    const z0 = band * 600;
    for (const p of scatter(random, 26, z0, z0 + 600, 88, 26)) {
      trees.push({ x: p.x, z: p.z, size: 5 + random() * 7, shade: random() });
    }
  }
  const buildings = [];
  for (const strip of STRIPS) {
    if (!strip.town) continue;
    const centre = (strip.z0 + strip.z1) / 2;
    for (let i = 0; i < 7; i += 1) {
      const side = i % 2 === 0 ? 1 : -1;
      buildings.push({
        x: side * (34 + random() * 26),
        z: centre - 70 + i * 22 + random() * 8,
        w: 12 + random() * 10,
        d: 10 + random() * 8,
        h: 8 + random() * 9,
        roof: random() < 0.6,
      });
    }
  }
  const clouds = [];
  for (let i = 0; i < 14; i += 1) {
    clouds.push({
      x: (random() * 2 - 1) * 220,
      y: 150 + random() * 90,
      z: random() * WORLD.length,
      s: 26 + random() * 34,
    });
  }
  return { trees, buildings, clouds };
}
