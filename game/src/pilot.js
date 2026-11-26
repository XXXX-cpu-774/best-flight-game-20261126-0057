// The autopilot: a simple controller that flies the plane toward its next
// objective (a ring, then the runway). The title screen flies on it as an
// attract mode, the screenshot scenes are staged with it, and the play-test
// drives the real game through it. It steers bank toward the heading error,
// pitch toward the altitude error, and flies a shallow glide slope onto the
// runway, easing the throttle off on final.
import { LEGS, PLANE, STRIPS } from './config.js';
import { terrainHeight } from './terrain.js';
import { windAt } from './world.js';

const DEG = Math.PI / 180;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createAutopilot(world) {
  let throttle = 0.6;

  /** One step of control for the world's step(): {bank, pitch, throttle, brake}. */
  function control(dt) {
    const { plane } = world;
    const target = world.objective();
    let tx;
    let tz;
    let approach = false;
    let cruiseAlt = 0;
    if (target.kind === 'ring') {
      tx = target.x;
      tz = target.z;
      cruiseAlt = target.y;
      // Lookahead: as the plane nears its ring, start steering toward the
      // next objective, so it arrives already turning for the next ring
      // instead of zig-zagging and arriving a second late at each one.
      const following = world.objectiveAfter();
      const dzToRing = target.z - plane.z;
      if (dzToRing > 0 && dzToRing < 100) {
        const blend = (1 - dzToRing / 100) * 0.5;
        const nx = following.kind === 'ring' ? following.x : 0;
        const ny = following.kind === 'ring' ? following.y : 45;
        tx += (nx - tx) * blend;
        cruiseAlt += (ny - cruiseAlt) * blend;
      }
    } else {
      const strip = STRIPS.find((s) => s.name === target.strip);
      tx = 0;
      tz = strip.z0 + 80;
      approach = true;
    }
    // Aim upwind of the target: the wind pushes the plane sideways, so the
    // heading has to point into it by the drift over the time to get there.
    // windAt returns the crosswind in m/s, positive pushing the plane +x.
    const wind = windAt(plane.z, world.state.totalTime);
    const distToTarget = Math.hypot(tx - plane.x, tz - plane.z);
    const timeToTarget = distToTarget / Math.max(10, plane.speed);
    const aimX = tx - wind * timeToTarget;
    const dx = aimX - plane.x;
    const dz = Math.max(20, tz - plane.z);
    const desiredHeading = Math.atan2(dx, dz);
    let headingError = desiredHeading - plane.heading;
    while (headingError > Math.PI) headingError -= Math.PI * 2;
    while (headingError < -Math.PI) headingError += Math.PI * 2;
    // A damped bank: proportional to the heading error, minus a term for
    // the bank already held, so the plane settles on the target instead of
    // weaving past it ring after ring.
    const bankFraction = plane.bank / (PLANE.maxBankDeg * DEG);
    const bank = clamp(headingError * 1.3 - bankFraction * 0.4, -0.8, 0.8);

    const dist = Math.sqrt(dx * dx + dz * dz);
    let desiredAlt;
    if (approach) {
      const ground = terrainHeight(0, plane.z + 60);
      // A 9% glide slope, so the plane is on the ground by the runway
      // instead of floating past it.
      desiredAlt = dist > 400 ? ground + 40 : ground + Math.max(1.2, dist * 0.09);
    } else {
      desiredAlt = cruiseAlt;
    }
    const altError = desiredAlt - plane.y;
    // On final the pitch is the glide-slope angle plus a correction for
    // being off the slope: the feedforward keeps the plane descending at
    // the slope's rate, so a small height error actually closes instead of
    // floating parallel to the runway.
    const slopePitch = -Math.atan(0.09) / (PLANE.maxPitchDeg * DEG);
    const pitch = approach
      ? clamp(slopePitch + altError * 0.05, -0.55, 0.25)
      : clamp(altError * 0.03, -1, 1);

    const targetThrottle = approach ? (dist > 400 ? 0.55 : 0.3) : 0.45;
    throttle += clamp(targetThrottle - throttle, -dt * 0.5, dt * 0.5);
    const brake = approach && dist < 120 && plane.speed > 26;

    return { bank, pitch, throttle, brake };
  }

  return { control };
}

/** The leg the plane is flying, for the HUD and the banners. */
export function legName(world) {
  return LEGS[world.state.leg].name;
}

export { PLANE, DEG };
