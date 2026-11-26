# best-flight-game-20261126-0057

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/XXXX-cpu-774/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/XXXX-cpu-774/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Canyon Courier is a mail-plane game that plays offline in a desktop browser. Fly a light plane down Sunspill Valley in three legs: thread a set of glowing rings, then land on a mountain airstrip — Pine Hollow, Gull Lake, High Meadow. W and S work the throttle, arrow keys (or the mouse) bank and pitch, Space is the air brake. Fuel drains and every ring tops it up a little; storm cells and hard touchdowns cost hull; a soft, centred landing pays a bonus, and beating the leg's par time pays more. The HUD carries altitude, speed, heading, a compass, an artificial horizon, fuel and hull gauges, and a wind readout, and the wind pushes the plane sideways the whole way down the valley. All art is canvas vector drawing and all sound is synthesised WebAudio, with zero network requests.

## Play it

Open `game/index.html` in desktop Chrome, or serve it locally:

```sh
node serve.ts
```

then open http://localhost:8080. Mouse steers, W/S throttle, arrow keys bank and pitch, Space brakes, P pauses, M mutes.

## Build the submission output

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
