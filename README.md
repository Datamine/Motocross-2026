# Motocross Worldwide

A browser motocross game with eight terrains, big jumps, and flips. Reach the finish flag, land your stunts, and keep as many points as you can.

## Play

Open [dist/index.html](dist/index.html) in your browser. Everything runs locally; no account or API key is needed.

Or start a local server from this folder:

```sh
npm run dev
```

Then visit [localhost:5173](http://localhost:5173). This command requires Node.js/npm and Python 3; opening the HTML file directly does not.

Click **Ride** to start. Click the terrain name at the top left to choose another track.

## Controls

| Key | Action |
| --- | --- |
| ↑ | Accelerate |
| ↓ | Brake; slow rotation in the air |
| ← / → | Lean back / forward; hold in the air to flip |
| Space | Fire a collected rocket in Stunt Park |
| R | Return to your recovery point, using one life |
| Esc | Pause or resume |

Touch controls are also available. The bottom-right buttons open Configure and help, toggle sound, and pause the game.

## Terrains

| Terrain | What to expect |
| --- | --- |
| Desert Run | Sandstone mesas and canyon jumps |
| Greenfield | Grassy hills and cobblestone paths |
| Stunt Park | Built ramps, tire stacks, and collectible rockets |
| Alpine Pass | Steep climbs, crevasses, and blue ice boosts |
| Lava Lands | Volcanic jumps over bubbling lava |
| Neon Rooftops | Jumps between city rooftops |
| Rainbow Orbit | Low gravity, rainbow roads, and golden boosts |
| Portals | Portal jumps, ceiling drops, and a repeating fall loop |

Hold ↑ while touching a blue or golden road strip for extra acceleration.

In **Portals**, slow into the first pit to enter the vertical loop. Stay level to build speed, then lean back (←) for a long upward launch.

## Points and lives

You start with **three lives**. A crash costs one life and drops you back at a safe recovery point. Losing your last life ends the run; choose **Play Again** to restart.

Land stunts to bank points: a flip earns 500, a double flip earns 1,300, and a wheelie earns 150. Airtime and clean landings earn bonuses. Tricks you crash before landing do not count.

Your total combines those stunt points with a **5,000-point time bonus** that decreases by 50 points per second. Pausing stops the countdown. Personal bests are saved for each terrain in your browser.

## Make it yours

Open **Configure** to choose a bicycle, dirt bike, scooter, or cruiser and change your helmet, top, pants, bike, and wheel colors. Your choices save automatically in your browser. All vehicles use the same controls and handling.

For implementation details, asset references, physics, and test commands, see [Technical notes](TECHNICAL_NOTES.md).
