// The game's rules and state, with no drawing and no browser in it: the mail
// plane, its throttle, bank and pitch, the valley it flies through, fuel and
// damage, the rings it threads, the runways it lands on, and the score.
// step() advances one fixed step and returns what happened as bit flags, so the
// caller can react (sounds, screens) without the world knowing about them.
import { DAMAGE, FUEL, LANDING, LEGS, PLANE, RING, STORMS, STRIPS, WIND, WORLD } from './config.js';
import { onRunway, terrainHeight } from './terrain.js';

export const EVENT_RING = 1;
export const EVENT_RING_CENTRE = 2;
export const EVENT_LANDED = 4;
export const EVENT_SCRAPE = 8;
export const EVENT_CRASH = 16;
export const EVENT_STORM = 32;
export const EVENT_FUEL_LOW = 64;
export const EVENT_ENGINE_OUT = 128;
export const EVENT_LEG_DONE = 256;
export const EVENT_MISSION_DONE = 512;
export const EVENT_GO_AROUND = 1024;

const DEG = Math.PI / 180;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Crosswind at this point in the valley, in m/s, pushing the plane sideways. */
export function windAt(z, time) {
  return WIND.amplitude * Math.sin(time / WIND.period + z * 0.002);
}

export function createWorld() {
  const plane = {
    x: 0,
    y: 70,
    z: 0,
    speed: 30,
    throttle: 0.6,
    heading: 0,
    bank: 0,
    pitch: 0,
    fuel: FUEL.start,
    damage: 0,
    shake: 0,
  };
  const state = {
    plane,
    leg: 0,
    rings: [],
    ringsDone: 0,
    score: 0,
    legTime: 0,
    totalTime: 0,
    landings: 0,
    crashed: false,
    crashReason: '',
    engineOut: false,
    fuelWarned: false,
    stormHit: {},
    missionDone: false,
    landed: false,
    lastLanding: null,
  };

  function loadLeg(index) {
    state.leg = index;
    state.rings = LEGS[index].rings.map((ring) => ({ ...ring, done: false, missed: false }));
    state.ringsDone = 0;
    state.legTime = 0;
    state.stormHit = {};
  }

  function reset() {
    plane.x = 0;
    plane.y = 70;
    plane.z = 0;
    plane.speed = 30;
    plane.throttle = 0.6;
    plane.heading = 0;
    plane.bank = 0;
    plane.pitch = 0;
    plane.fuel = FUEL.start;
    plane.damage = 0;
    plane.shake = 0;
    state.score = 0;
    state.totalTime = 0;
    state.landings = 0;
    state.crashed = false;
    state.crashReason = '';
    state.engineOut = false;
    state.fuelWarned = false;
    state.missionDone = false;
    state.landed = false;
    state.lastLanding = null;
    loadLeg(0);
  }

  /** Put the plane airborne just past a strip, ready for the next leg. */
  function depart() {
    const z = state.leg === 0 ? 0 : state.leg === 1 ? 1830 : 3530;
    const ground = terrainHeight(0, z);
    plane.x = 0;
    plane.y = ground + 28;
    plane.z = z;
    plane.speed = 26;
    plane.throttle = 0.55;
    plane.heading = 0;
    plane.bank = 0;
    plane.pitch = 0;
    plane.fuel = FUEL.start;
    plane.engineOut = false;
    plane.fuelWarned = false;
    plane.shake = 0;
    state.landed = false;
  }

  function crash(reason) {
    if (state.crashed) return EVENT_CRASH;
    state.crashed = true;
    state.crashReason = reason;
    plane.damage = DAMAGE.max;
    return EVENT_CRASH;
  }

  /**
   * One fixed step. `control` is {bank, pitch, throttle, brake} with bank and
   * pitch in -1..1 and throttle in 0..1. Returns event flags.
   */
  function step(dt, control) {
    if (state.crashed || state.missionDone) return 0;
    // A landed plane just rolls out on the runway: no more scoring, no
    // re-landing, no crash from rolling past the strip.
    if (state.landed) {
      plane.speed = Math.max(0, plane.speed - 25 * dt);
      plane.y = terrainHeight(plane.x, plane.z) + 0.5;
      return 0;
    }
    let events = 0;
    state.legTime += dt;
    state.totalTime += dt;
    const time = state.totalTime;

    // Throttle and speed. An empty tank means the engine is out: the plane
    // glides at its slowest and sinks.
    plane.throttle = control.throttle;
    if (plane.fuel <= 0 && !state.engineOut) {
      state.engineOut = true;
      events |= EVENT_ENGINE_OUT;
    }
    const targetSpeed = state.engineOut
      ? PLANE.minSpeed
      : PLANE.minSpeed + (PLANE.maxSpeed - PLANE.minSpeed) * control.throttle;
    let dv = (targetSpeed - plane.speed) * PLANE.accel * dt;
    if (control.brake) dv -= PLANE.brakeDecel * dt;
    if (plane.pitch > 0) dv -= Math.sin(plane.pitch) * PLANE.climbDrag * dt;
    plane.speed = Math.max(8, plane.speed + dv);

    // Bank into a turn, pitch into a climb or descent.
    const bankTarget = control.bank * PLANE.maxBankDeg * DEG;
    const bankRate = PLANE.bankRateDeg * DEG * dt;
    plane.bank += clamp(bankTarget - plane.bank, -bankRate, bankRate);
    const pitchTarget = control.pitch * PLANE.maxPitchDeg * DEG;
    const pitchRate = PLANE.pitchRateDeg * DEG * dt;
    plane.pitch += clamp(pitchTarget - plane.pitch, -pitchRate, pitchRate);

    // Heading follows the bank, like a coordinated turn.
    plane.heading += (9.8 * Math.tan(plane.bank) / Math.max(plane.speed, 12)) * dt;
    plane.heading = Math.max(-0.9, Math.min(0.9, plane.heading));

    // Move, with the crosswind pushing sideways and a stall sink at low speed.
    const sink = plane.speed < PLANE.stallSpeed ? (PLANE.stallSpeed - plane.speed) * PLANE.stallSink : 0;
    const verticalSpeed = plane.speed * Math.sin(plane.pitch) - sink;
    plane.x += plane.speed * Math.sin(plane.heading) * dt + windAt(plane.z, time) * dt;
    plane.z += plane.speed * Math.cos(plane.heading) * dt;
    plane.y += verticalSpeed * dt;
    if (plane.shake > 0) plane.shake = Math.max(0, plane.shake - dt * 1.4);

    // Stay inside the valley; the walls are not a way out.
    if (plane.x < -WORLD.halfWidth) plane.x = -WORLD.halfWidth;
    if (plane.x > WORLD.halfWidth) plane.x = WORLD.halfWidth;
    if (plane.z < 0) {
      plane.z = 0;
      plane.heading = 0;
    }
    if (plane.z > WORLD.length) plane.z = WORLD.length;

    // Fuel drains with the throttle; a ring tops it up a little.
    if (!state.engineOut) {
      plane.fuel = Math.max(0, plane.fuel - (FUEL.drainBase + FUEL.drainThrottle * control.throttle) * dt);
      if (plane.fuel < FUEL.lowWarn && !state.fuelWarned) {
        state.fuelWarned = true;
        events |= EVENT_FUEL_LOW;
      }
    }

    // Rings: threading one pays, threading it dead-centre pays more.
    for (const ring of state.rings) {
      if (ring.done || ring.missed) continue;
      if (plane.z > ring.z + RING.passZ) {
        ring.missed = true;
        continue;
      }
      if (Math.abs(plane.z - ring.z) <= RING.passZ) {
        const dx = plane.x - ring.x;
        const dy = plane.y - ring.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= RING.radius) {
          ring.done = true;
          state.ringsDone += 1;
          const centred = dist <= RING.radius * 0.45;
          state.score += RING.points + (centred ? RING.centreBonus : 0);
          plane.fuel = Math.min(FUEL.start, plane.fuel + FUEL.ringBonus);
          // A ring's fuel can restart a dead engine: gliding through one is
          // a save, so the tank coming back brings the engine with it.
          if (state.engineOut && plane.fuel > 0) state.engineOut = false;
          events |= EVENT_RING | (centred ? EVENT_RING_CENTRE : 0);
        }
      }
    }

    // Storm cells: flying through one hurts and shakes the plane.
    for (let i = 0; i < STORMS.length; i += 1) {
      const storm = STORMS[i];
      if (state.stormHit[i]) continue;
      const dx = plane.x - storm.x;
      const dy = plane.y - storm.y;
      const dz = plane.z - storm.z;
      if (dx * dx + dy * dy + dz * dz < storm.r * storm.r) {
        state.stormHit[i] = true;
        plane.damage = Math.min(DAMAGE.max, plane.damage + DAMAGE.storm);
        plane.shake = 1;
        events |= EVENT_STORM;
        if (plane.damage >= DAMAGE.max) return events | crash('Caught in the storm');
      }
    }

    // Missed approach: the plane flew past its strip without landing. Put it
    // back on a downwind leg with a time penalty, instead of stranding it.
    const goal = objective();
    if (goal.kind === 'land') {
      const strip = STRIPS.find((s) => s.name === goal.strip);
      if (plane.z > strip.z1 + 150) {
        const ground = terrainHeight(0, strip.z0 - 600);
        plane.x = 0;
        plane.y = ground + 60;
        plane.z = strip.z0 - 600;
        plane.speed = 30;
        plane.throttle = 0.55;
        plane.heading = 0;
        plane.bank = 0;
        plane.pitch = 0;
        state.legTime += 15;
        events |= EVENT_GO_AROUND;
      }
    }

    // Ground. A gentle touchdown on a runway lands the leg; anything else
    // bounces, scrapes, or ends the flight.
    const ground = terrainHeight(plane.x, plane.z);
    if (plane.y <= ground + 0.5) {
      const strip = onRunway(plane.x, plane.z);
      const sinkAtTouch = Math.abs(verticalSpeed);
      if (
        strip &&
        sinkAtTouch <= LANDING.maxSink &&
        plane.speed <= LANDING.maxSpeed &&
        Math.abs(plane.bank) <= LANDING.maxBankDeg * DEG
      ) {
        plane.y = ground + 0.5;
        state.landed = true;
        const soft = Math.max(0, LANDING.softBonus * (1 - sinkAtTouch / LANDING.maxSink));
        const centre = Math.max(0, LANDING.centreBonus * (1 - Math.abs(plane.x) / LANDING.halfWidth));
        const par = LEGS[state.leg].parSeconds;
        const timeBonus = Math.max(0, Math.round((par - state.legTime) * 5));
        const points = Math.round(LANDING.basePoints + soft + centre) + timeBonus;
        state.score += points;
        state.landings += 1;
        state.lastLanding = { strip: strip.name, points, soft: Math.round(soft), centre: Math.round(centre), timeBonus };
        events |= EVENT_LANDED;
        if (state.leg >= LEGS.length - 1) {
          state.missionDone = true;
          state.score += Math.round(plane.fuel) * 2;
          events |= EVENT_MISSION_DONE;
        } else {
          // The ground crew refuels the plane for the next leg.
          plane.fuel = FUEL.start;
          events |= EVENT_LEG_DONE;
        }
        return events;
      }
      if (sinkAtTouch <= 3.5 && plane.speed < 30) {
        plane.damage = Math.min(DAMAGE.max, plane.damage + DAMAGE.rough);
        plane.y = ground + 1;
        plane.speed *= 0.7;
        plane.pitch = 0.12;
        events |= EVENT_SCRAPE;
      } else if (sinkAtTouch <= 6) {
        plane.damage = Math.min(DAMAGE.max, plane.damage + DAMAGE.hardScrape);
        plane.y = ground + 1;
        plane.speed *= 0.6;
        plane.pitch = 0.15;
        plane.shake = 0.6;
        events |= EVENT_SCRAPE;
      } else {
        return events | crash('Hit the ground too hard');
      }
      if (plane.damage >= DAMAGE.max) return events | crash('The plane came apart');
    }
    return events;
  }

  /** The next objective: the nearest unflown ring, else the strip to land on. */
  function objective() {
    for (const ring of state.rings) {
      if (!ring.done && !ring.missed) return { kind: 'ring', ...ring };
    }
    return { kind: 'land', strip: LEGS[state.leg].strip };
  }

  /** The objective after the current one, for lookahead steering. */
  function objectiveAfter() {
    const idx = state.rings.findIndex((r) => !r.done && !r.missed);
    if (idx >= 0 && idx + 1 < state.rings.length) {
      return { kind: 'ring', ...state.rings[idx + 1] };
    }
    return { kind: 'land', strip: LEGS[state.leg].strip };
  }

  reset();
  return { state, plane, reset, depart, loadLeg, step, objective, objectiveAfter };
}
