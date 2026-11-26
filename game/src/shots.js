// The screenshot scenes behind ?shot=title|flight|rings|landing|storm. Each one
// flies the real rules forward from a fresh world with the autopilot, so the
// frame is what a short game really looks like and the same seed always gives
// the same frame. The title scene is the attract mode, cruising straight down
// the valley; the flight scene is a mid-leg pass with rings ahead; the rings
// scene is a close pass on leg 2; the landing scene is the short final to
// Pine Hollow, the runway ahead; the storm scene is a low-fuel run past the
// first storm cell.
import { EVENT_LANDED } from './world.js';
import { createAutopilot } from './pilot.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;
const TITLE_SECONDS = 14;
const FLIGHT_SECONDS = 22;
const RINGS_SECONDS = 40;
const LANDING_LIMIT_SECONDS = 120;
const STORM_LIMIT_SECONDS = 60;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Straight and level down the valley at 70 m: the title scene's cruise. */
function cruiseControl(world) {
  const plane = world.plane;
  return {
    bank: clamp((0 - plane.heading) * 1.5, -1, 1),
    pitch: clamp((70 - plane.y) * 0.03, -1, 1),
    throttle: 0.6,
    brake: false,
  };
}

function flyFor(world, getControl, seconds, until) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const control = getControl(world, STEP);
    const events = world.step(STEP, control);
    if (until && until(events, world)) return events;
    if (events & EVENT_LANDED) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (title, flight, rings, landing or storm;
 * any other name is title) and return the screen to draw over it and the
 * best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const pilot = createAutopilot(world);
  const pilotControl = (_world, dt) => pilot.control(dt);
  if (name === 'flight') {
    flyFor(world, pilotControl, FLIGHT_SECONDS);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'rings') {
    world.loadLeg(1);
    world.depart();
    flyFor(world, pilotControl, RINGS_SECONDS);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'landing') {
    // Fly leg 1 and freeze on short final: low, aligned, the runway ahead.
    flyFor(world, pilotControl, LANDING_LIMIT_SECONDS, (events, w) => {
      const plane = w.plane;
      return plane.z > 1480 && plane.z < 1600 && plane.y < 40;
    });
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'storm') {
    world.loadLeg(1);
    world.depart();
    world.plane.fuel = 30;
    // Freeze just short of the first storm cell, low on fuel, the dark cell
    // ahead and the next ring past it.
    flyFor(world, pilotControl, STORM_LIMIT_SECONDS, (events, w) => {
      const plane = w.plane;
      return plane.z > 2100 && plane.z < 2280;
    });
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // Title: the attract mode, cruising straight down the valley.
  flyFor(world, cruiseControl, TITLE_SECONDS);
  return { screen: SCREEN_TITLE, best: 0 };
}
