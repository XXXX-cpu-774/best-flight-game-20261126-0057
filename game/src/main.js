// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. The game moves between
// six screens: title, play, paused, leg complete, mission complete and game
// over. The title screen flies itself on the autopilot as an attract mode.
//
// ?seed=N fixes the valley and the flight. ?shot=title|flight|rings|landing|
// storm (with &seed=N) stages that scene instead of running the loop, paints
// it twice and sets window.__shotReady for a screenshot.
//
// window.__game exposes the live state for testing: {screen, state, world,
// autopilot, debug}. debug.warpToRing(i), debug.warpToRunway() and
// debug.setFuel(x) move the plane for play-tests; they are part of the game
// object and change nothing about how it plays.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTerrain } from './terrain.js';
import {
  EVENT_CRASH,
  EVENT_ENGINE_OUT,
  EVENT_FUEL_LOW,
  EVENT_GO_AROUND,
  EVENT_LANDED,
  EVENT_LEG_DONE,
  EVENT_MISSION_DONE,
  EVENT_RING,
  EVENT_RING_CENTRE,
  EVENT_SCRAPE,
  EVENT_STORM,
  createWorld,
} from './world.js';
import { createAutopilot } from './pilot.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createSound } from './audio.js';
import {
  SCREEN_LEG,
  SCREEN_MISSION,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const terrain = createTerrain(random);
const world = createWorld();
const renderer = createRenderer(canvas, terrain);
const sound = createSound();
const autopilot = createAutopilot(world);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { time: 0, muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let elapsed = 0;
  let autopilotOn = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    input.setThrottle(0.6);
    accumulator = 0;
    autopilotOn = false;
    screen = SCREEN_PLAY;
    sound.unlock();
    sound.click();
    announce('Flying. Leg 1: Sunspill Rings. W and S work the throttle.');
  }

  function nextLeg() {
    world.loadLeg(world.state.leg + 1);
    world.depart();
    input.setThrottle(0.55);
    screen = SCREEN_PLAY;
    sound.click();
    announce(`Leg ${world.state.leg + 1}. ${world.objective().kind === 'ring' ? 'Fly the rings.' : 'Land on the runway.'}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    sound.crash();
    announce(`Crashed: ${world.state.crashReason}. Score ${world.state.score}. Best ${best}.`);
  }

  function missionComplete() {
    screen = SCREEN_MISSION;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Mission complete. Score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_RING) sound.ring(!!(events & EVENT_RING_CENTRE));
    if (events & EVENT_SCRAPE) sound.scrape();
    if (events & EVENT_STORM) sound.storm();
    if (events & EVENT_FUEL_LOW) announce('Low fuel. Find a ring or land soon.');
    if (events & EVENT_ENGINE_OUT) announce('Engine out. Glide to a runway.');
    if (events & EVENT_GO_AROUND) announce('Missed approach. Back to the pattern, fifteen seconds added.');
    if (events & EVENT_LANDED) sound.land();
    if (events & EVENT_CRASH) endGame();
    else if (events & EVENT_MISSION_DONE) missionComplete();
    else if (events & EVENT_LEG_DONE) {
      screen = SCREEN_LEG;
      announce(`Leg complete. Landed at ${world.state.lastLanding.strip}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      sound.setMuted(!sound.isMuted());
    }
    if (actions & ACTION_CONFIRM) {
      sound.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_MISSION) startGame();
      else if (screen === SCREEN_LEG) nextLeg();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Flying.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Flying.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      const control = autopilot.control(STEP);
      const events = world.step(STEP, control);
      // The attract mode restarts when the autopilot lands or crashes, so it
      // never sits on a runway scraping itself apart.
      if (events & (EVENT_LANDED | EVENT_CRASH)) world.reset();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const control = autopilotOn
      ? autopilot.control(STEP)
      : {
          bank: input.bank(),
          pitch: input.pitch(),
          throttle: input.throttle(STEP),
          brake: input.brake(),
        };
    const events = world.step(STEP, control);
    sound.update(world.plane.throttle, world.plane.speed, true);
    if (world.plane.fuel < 25 && !world.state.engineOut) sound.fuelWarning(elapsed);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    elapsed += dt;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      sound.update(0, 0, false);
    }
    renderer.draw(world.state, screen, best, { time: elapsed, muted: sound.isMuted() });
  }

  // Leaving the tab pauses a running game rather than letting it fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // The play-test handle: live state plus a few ways to move the plane.
  window.__game = {
    get screen() {
      return screen;
    },
    get state() {
      return world.state;
    },
    world,
    autopilot,
    debug: {
      setAutopilot(value) {
        autopilotOn = !!value;
      },
      warpToRing(index) {
        const ring = world.state.rings[index];
        if (!ring) return false;
        world.plane.x = ring.x;
        world.plane.y = ring.y;
        world.plane.z = ring.z - 120;
        world.plane.heading = 0;
        world.plane.speed = 40;
        return true;
      },
      warpToRunway() {
        const stripStarts = [1600, 3300, 5050];
        const z0 = stripStarts[world.state.leg] ?? 1450;
        world.plane.x = 0;
        world.plane.y = 30;
        world.plane.z = z0 - 400;
        world.plane.heading = 0;
        world.plane.speed = 28;
        world.plane.throttle = 0.3;
        input.setThrottle(0.3);
        return true;
      },
      setFuel(value) {
        world.plane.fuel = value;
        if (value > 0) world.state.engineOut = false;
        return true;
      },
      setDamage(value) {
        world.plane.damage = value;
        return true;
      },
    },
  };

  announce('Canyon Courier. Press Space or click to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
