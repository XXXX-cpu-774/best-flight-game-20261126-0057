// Canyon Courier: every tuning number, colour and mission fact in one place.
// The valley runs along +z from 0 to WORLD_LENGTH; x is lateral, y is altitude
// in metres. Speeds are m/s, angles are radians unless a name says degrees.
export const WORLD = { length: 5400, halfWidth: 280, wallStart: 95, wallTop: 150 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLANE = {
  minSpeed: 14,
  cruiseSpeed: 40,
  maxSpeed: 62,
  accel: 0.55,
  brakeDecel: 14,
  maxBankDeg: 52,
  bankRateDeg: 150,
  maxPitchDeg: 24,
  pitchRateDeg: 95,
  stallSpeed: 20,
  stallSink: 1.0,
  climbDrag: 2.0,
  throttleRate: 0.7,
};

export const FUEL = {
  start: 100,
  drainBase: 0.25,
  drainThrottle: 1.1,
  ringBonus: 6,
  lowWarn: 25,
};

export const DAMAGE = {
  scrape: 15,
  rough: 18,
  hardScrape: 25,
  storm: 12,
  max: 100,
};

export const RING = { radius: 16, centreBonus: 50, points: 100, passZ: 8 };

export const LANDING = {
  maxSink: 4.5,
  maxSpeed: 34,
  maxBankDeg: 18,
  halfWidth: 16,
  basePoints: 150,
  softBonus: 150,
  centreBonus: 100,
};

// One leg: fly its rings, then land on its strip. parSeconds sets the time bonus.
export const LEGS = [
  {
    name: 'Leg 1 — Sunspill Rings',
    goal: 'Fly the 5 rings, then land at Pine Hollow',
    strip: 'Pine Hollow',
    parSeconds: 75,
    rings: [
      { x: -20, y: 55, z: 350 },
      { x: 20, y: 70, z: 600 },
      { x: -20, y: 60, z: 850 },
      { x: 25, y: 80, z: 1100 },
      { x: 12, y: 50, z: 1350 },
    ],
  },
  {
    name: 'Leg 2 — Ridge Crossing',
    goal: 'Thread the 4 rings past the storm, land at Gull Lake',
    strip: 'Gull Lake',
    parSeconds: 85,
    rings: [
      { x: 20, y: 90, z: 2050 },
      { x: -30, y: 70, z: 2350 },
      { x: 15, y: 100, z: 2650 },
      { x: -10, y: 80, z: 2950 },
    ],
  },
  {
    name: 'Leg 3 — Sunset Mail',
    goal: 'Fly the high 4 rings, land at High Meadow',
    strip: 'High Meadow',
    parSeconds: 85,
    rings: [
      { x: -20, y: 110, z: 3850 },
      { x: 30, y: 95, z: 4050 },
      { x: -15, y: 120, z: 4350 },
      { x: -5, y: 90, z: 4650 },
    ],
  },
];

// Airstrips: flat ground, a runway strip, a windsock and a few sheds.
export const STRIPS = [
  { name: 'Pine Hollow', z0: 1600, z1: 1800, town: true },
  { name: 'Gull Lake', z0: 3300, z1: 3500, town: true },
  { name: 'High Meadow', z0: 5050, z1: 5250, town: false },
];

// Storm cells: dark puffs that hurt to fly through. {x, y, z, r} in metres.
// Each sits just off the racing line between two rings: a hazard to steer
// around, not a wall across the route.
export const STORMS = [
  { x: 25, y: 105, z: 2300, r: 30 },
  { x: -40, y: 110, z: 4200, r: 30 },
];

export const WIND = { amplitude: 3.2, period: 9 };

export const PALETTE = {
  skyTop: '#1d3a6e',
  skyMid: '#5d8fc4',
  skyHorizon: '#f7b267',
  sun: '#ffd97a',
  sunCore: '#fff3c4',
  cloud: '#ffffff',
  storm: '#3a4152',
  stormDark: '#232936',
  floor: '#7fae62',
  floorDry: '#b3a05f',
  slope: '#5d8a4a',
  rock: '#8a7f74',
  snow: '#e8eef2',
  river: '#3f7fb8',
  riverLight: '#7db8e0',
  road: '#6b5d4f',
  runway: '#3c3f45',
  runwayLine: '#f5f2e8',
  townRoof: '#b0563c',
  townWall: '#e8dcc0',
  tree: '#2f6b34',
  treeDark: '#245628',
  ring: '#ffc93c',
  ringCore: '#fff3c4',
  ringDone: '#7ddc7d',
  fuelRing: '#5fd68a',
  planeCream: '#f4ead2',
  planeRed: '#c0392b',
  planeDark: '#2b2f36',
  planeGlass: '#9fd8ef',
  hudText: '#eef3f7',
  hudDim: '#aebfd0',
  hudAmber: '#ffb347',
  hudRed: '#ff5a4e',
  hudGreen: '#7ddc7d',
  panel: 'rgba(16, 24, 38, 0.82)',
  panelEdge: '#4a6b8a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = '"SF Mono", "Cascadia Mono", Consolas, monospace';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'canyon-courier.best';
