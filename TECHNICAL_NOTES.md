# Technical notes

Implementation and asset reference for Motocross 2026. For playing the game, see the [README](README.md).

## Runtime and checks

A full-screen, client-side motocross game. Open `public/index.html` directly in a browser. All runtime code and artwork are bundled with the game.

Optional maintenance tests use Node's built-in runner directly: `node --test tests/*.test.mjs`. They verify all eight courses, missing gap collision surfaces, automatic recovery, score countdown and composition, stunts, keyboard controls, menus, render arguments, and saved records. UI tests use a simulated DOM and do not replace visual browser QA. These tools are independent of playing the game.

## Repository layout

`public/` is the complete playable site: `index.html`, `game.js`, `style.css`, the physics and rider scripts, the favicon, and `assets/`. Open `public/index.html` directly to play. Tests, source art prompts, maintenance scripts, and these notes live outside that folder.

The root `wrangler.jsonc` points to `./public` using Cloudflare's [static assets configuration](https://developers.cloudflare.com/workers/static-assets/). Its application name and custom domain are configured there. `.openai/hosting.json` also points to `public/` for the connected site preview.

## Production image inventory

`public/assets/` contains only the 33 image files requested by the game: 24 background panels (three per terrain), seven Neon Rooftops materials and props, one Desert Run ground texture, and one shooting-star sprite. The four rider PNGs are embedded separately in `public/rider-art.js`; standalone copies are unnecessary. The SVG favicon is in `public/favicon.svg`.

Superseded single-image backgrounds, the previous Space and Portals HD panels, and development preview sheets have been removed. Historical generation prompts remain in `art/`; their output paths record the original generation destinations and may refer to superseded files. Current production art retains its original image bytes and resolution. The UI tests visit every terrain and compare actual image requests with the asset directory, catching missing files and unused additions. The rider tests verify the embedded PNGs against their original source hashes.

## Courses and terrain geometry

Eight individually designed worlds, roughly 24,000–31,000 world units long (about 50 seconds of clean riding). Each course mixes 20 or more obstacle sections, including short kickers, whoops, doubles, tabletop jumps, step-ups, drops, and larger climbs:

- **Desert Run:** sandstone mesas, long run-ups, and canyon jumps.
- **Greenfield:** flower meadows, rolling hills, a tall plateau, and a river gap.
- **Stunt Park:** timber and steel launch ramps, container-supported tabletops, open trusses, tire retaining walls, dirt rhythm bumps, grandstands, and floodlights.
- **Alpine Pass:** snowy mountain ascents, two steep cliff climbs with curved transitions, glacial crevasses, and six blue glowing ice boost strips.
- **Lava Lands:** basalt shelves, ten bubbling lava chasms including five short, low hops, drifting embers, and rounded ramps.
- **Neon Rooftops:** flat building roofs, generated masonry and glass façades, wet roofing, HVAC units, water tanks, launch ramps, and open gaps between buildings.
- **Rainbow Orbit:** floating multicolor ribbons, planets, stars, and lower gravity.
- **Portals:** an abandoned gravity laboratory with seven paired portals, suspended test decks without colored road stripes, floor flings, ceiling drop-ins, catch ramps, and a repeating fall loop.

The ground uses continuous, shape-preserving cubic curves. Ramp entrances, landings, and platform edges are rounded while preserving each obstacle's height, flat tops, and gap positions. Rendering and wheel collisions use the same curved surface.

At natural chasms the road curves over each rim and continues down cliff walls past the bottom of the view, with no visible floor. Rainbow Orbit uses rounded, floating ribbon ends instead. The gaps remain open for collision and falling still costs a life.

The road material and its bold rim continue around the natural chasm lips and down the full cliff faces, with consistent color and thickness on the top and sides. Cached, world-anchored material tiles add grain, mineral chips, and sediment seams underneath the road.

Each terrain has a distinct foreground road material with both a 4-unit light lip and a dark outline. All road materials are 50% thicker, including a 42-unit rainbow ribbon with six saturated filled color bands. Greenfield uses staggered gray cobblestones over green earth with grass blades below the road; Stunt Park uses deep rust dirt with tread marks. The other tracks use dark desert dirt, outlined snow, basalt, concrete, or the rainbow ribbon. These are visual materials; the physical riding surface remains smooth.

## Stunt Park: structures and rockets

Stunt Park has 39 constructed ramp sections and 26 tire banks. Timber planks, steel traction decks, corrugated container supports, braces, and concrete footings replace the solid earth beneath selected jumps. Decks follow the actual collision curves, while tire stacks stay below the wheel-contact line. True gaps remain open through the foundation.

Stunt Park also has five floating rocket pickups spaced before jumps. Ride through a rocket to collect it, then press **Space** (or tap the gray rocket icon and count inside the shared heart-and-speed pill) to fire one. A 1.35-second exhaust flame accompanies strong acceleration on the ground or in the air, with a higher temporary speed limit and gradual slowdown afterward. Each press fires one rocket; holding Space does not spend extras. Boosts pause with the run and end on a crash or finish. Unused rockets and collected pickups persist through recovery, while a fresh run resets all five. Other terrains have no rockets.

## Alpine Pass and Rainbow Orbit: boost strips

Rainbow Orbit has four glowing road boost sections spread from the first big jump through the middle drop, tall ridge, and late jump. Their full-depth rainbow substrate pulses with a golden amber glow and gold forward chevrons. Alpine Pass has six blue glowing frozen strips: two long descent strips and four shorter 105–140-unit patches across its small rollers and whoops, with fine ice cracks and pale cyan chevrons. Two authored cliff climbs rise about 580 units with steep faces and rounded entries, crests, and exits. Both types follow the existing road curvature and leave gaps open. While a tyre touches a section, the rider’s throttle acceleration is multiplied by exactly 2.5, with headroom up to 1,050 world units per second. Releasing Up immediately stops the added acceleration; coasting and braking receive no automatic thrust. On leaving the section, extra momentum decays gradually through the following jump. Flying above a section does not activate it. Glow and chevron animation use the riding clock and freeze when paused.

## Neon Rooftops: buildings and layering

Neon Rooftops uses 65 rectangular building sections rather than a continuous earth fill. Flat roof slabs have generated roofing material; building fronts use generated wall textures; eight widely spaced rear-roof props include exactly two HVAC units, two water tanks, two satellite dishes, and two solar arrays. The opening apartment facade extends well beyond the left edge of the starting view. Equipment is drawn behind all roof slabs, building faces, and ramps. All rectangular facade imagery, roof caps, gutters, and support braces are clipped below the exact curved road underside; one continuous foreground deck is drawn last across flats and ramps. The old raised roof cap has been removed, so building squares cannot protrude above or through the road substrate. Steel launch ramps follow the original wheel-contact curves between roof elevations, and no building or ramp fills the true gaps. The seven OpenAI-generated assets are bundled in `public/assets/city/`, with prompts in `art/neon-rooftops-prompts-v1.json` and `art/neon-rooftops-props-prompts-v2.json`.

## Desert Run: sandstone material

Desert Run replaces the procedural substrate with an OpenAI-generated sandstone material (`public/assets/desert/sandstone-ground-v1.png`). One cached 1,024-unit tile repeats continuously in world space beneath the road and down canyon walls, clipped to the existing terrain so crevices stay open. The image adds soft eroded sandstone strata and natural mineral grain without the procedural chips and flat fill bands. The existing material remains available while the image loads or if it fails. The full built-in image generation prompt is saved in `art/desert-ground-prompts-v1.json`.

## Lava Lands: crevices and pools

Every Lava Lands crevice contains a bright orange molten pool below both rounded rims. The five new 70-unit gaps use low 46-unit ramps and shallower lava, while the five existing larger chasms retain their full jumps. The pool surface ripples, bubbles swell and burst into glowing droplets, and the animation freezes when paused. Touching lava costs a life and shows OOPS for half a second before the one-second drop-in recovery.

## Portals: transfers and the fall loop

Portals is terrain 08. Portals activate automatically when the bike crosses inward through an aperture. Blue and orange gates work in either direction; incoming momentum rotates into the exit direction without changing its magnitude at transfer. The six pairs use compact 76–84-unit apertures with slim blue/orange energy rims, moving filaments and no bulky steel housings. Three angled wall entrances sit high enough to require a jump; narrow pit catches reward a controlled approach. Upward exits lead into subsequent climbs, and two ceiling exits stabilize the bike for drop-ins above later landing sections. Portal animation pauses with the run. Teleporting does not itself award stunt points; normal airtime and landed flips still count. A short cooldown prevents immediate retriggering, and forward transfers establish safe exit checkpoints. The camera snaps to ordinary exits without changing zoom. The course can be completed through all six forward pairs with three lives intact; the seventh pair is an optional loop in the first pit. Its 3512 × 1254 laboratory panorama uses three bundled OpenAI-generated panels.

The first pit also has a horizontal blue portal below an orange ceiling portal at the same X coordinate, 640 units apart. Slow down before the pit (roughly 200 world units per second) to fall into the lower blue opening; a fast approach can still take the existing forward route. The first catch levels the bike and directs it into a repeating fall. Staying level preserves speed at each transfer and gains more from gravity between passes, without an imposed speed cap or a cooldown that breaks fast loops. Lean left to point the bike upward for a long forward launch, or right for a lower, descending launch. Steering accumulates across fast cycles, and the launch keeps the stored momentum rather than hitting the ordinary 620-unit speed limit. The camera frames both portals at the fixed zoom throughout the loop. Pausing freezes the fall; recovery clears the loop and its stored momentum and returns to solid ground before the pit. Help on Portals includes these controls.

## Physics, interpolation, and camera

Physics runs at 120 steps per second. The drawn rider position, rotation, wheels, pedals, and rocket exhaust interpolate between physics poses, and the camera follows that same visual pose. This avoids back-and-forth sprite wobble on high or uneven refresh rates. Pausing preserves the interpolation phase; portal transfers, recovery drops, and finish crossings reset it immediately so they never smear across the scene.

The camera keeps a fixed scale while riding, with the normal rider and foreground terrain enlarged by 20%. Compact landscape viewports (at most 600 CSS pixels tall) use 80% of that scale to show 25% more horizontal terrain. Turning a phone recomputes the fixed view, preserves the rider position within it, and clears held controls so rotation cannot leave throttle or lean stuck on. The opening view already uses the gameplay framing: the rider sits 30% from the left and 25–30% above the bottom, so pressing Ride does not shift the view. Vertical framing follows the real road and upcoming landing bank with a dead zone that absorbs small hills. Ordinary jumps let the rider rise through mid-screen without moving the map. Upward panning begins gently near the top 15%; descent returns the view much faster and brings the landing into view as soon as it fits alongside the rider. Recovery drops and portal exits start with the landing visible when it fits at the fixed zoom. An angle-independent flight envelope prevents flips from bobbing the camera. The finish does not otherwise reframe the ride, and there is no automatic zoom out or zoom in.

## Background images, loading, and mist

Each terrain now uses a 3512 × 1254 panorama (about 2.8 times the original pixel count) assembled in-browser from three native 1254 × 1254 OpenAI-generated detail panels, with blended overlaps. The source PNGs are bundled in `public/assets/backgrounds/*-hd.png`; generation prompts are in `art/background-prompts-hd.json`, `art/rainbow-orbit-prompts-v2.json`, and `art/riftworks-prompts.json`. The image shifts horizontally by 30% of the screen width from start to finish without tiling, mirroring, or changing scale. Rainbow Orbit uses the `space-v2-*-hd.png` panels: near-black space with a detailed blue-black ringed gas giant, a silver cratered moon, a bronze rocky world, and subtle nebulae and star fields, all in the generated artwork so the rainbow road stays visually distinct.

Portals uses three regenerated `rift-v2-*-hd.png` panels with visible laboratory architecture throughout the lower half, rather than an empty foggy void. Its background art is displayed 20% larger at a fixed scale while retaining the same horizontal travel. Generation prompts are saved in `art/portals-background-prompts-v2.json`.

The active terrain loads first at high priority. An idle-work queue then preloads all other terrains, city props and materials, the shooting star, and procedural ground textures while the game keeps running. Images decode before preparation; each background composition runs in its own idle task, with a timed fallback where idle callbacks are unavailable. All eight completed panoramas stay cached for the page session, and source panel references are released after composition to avoid retaining duplicate full-resolution images. The terrain picker draws small, already-prepared canvas thumbnails instead of starting lazy image loads when opened. Center panels produce previews before the side panels finish, and opening the picker prioritizes any center panels still downloading. Selecting an unfinished terrain promotes its in-flight requests and prepared work without duplicating loads. The procedural scenery remains available while images load or if a decode fails.

A dense white atmospheric mist softens the lower background, strongest in Stunt Park, Greenfield, Alpine Pass, Lava Lands, and Neon Rooftops. Its gradient stays fixed to the viewport, fading in from 10% screen height and reaching full strength at 82%, so jumps, hills, and camera movement never make it pulse. The upper sky stays clearer. The road, props, rider, and HUD are drawn in front of the haze and stay crisp. Other terrestrial tracks use a lighter mist; Portals uses only 7% haze to preserve its dark architectural detail, and Rainbow Orbit retains its black space background.

## Rider artwork and customization

Use the Configure button in the bottom-right controls (or Customize in the pause menu) to change your helmet, top, pants, bike, and wheel colors. Choose a bicycle, dirt bike, Vespa-style scooter, or cruiser, with a live preview and a Reset Look option. Ride-choice thumbnails use the same illustrated rider-and-vehicle sprites as the game; paint updates the thumbnails immediately. The panel pauses the run, and changes apply immediately and persist in `dustline-rider-v1` localStorage. Ride styles share the same controls and handling.

Ridden vehicles now use four OpenAI-generated illustrated sprites with believable anatomy, tailored riding gear, full-face helmets, detailed bodywork and vehicle-specific seated poses. The bicycle, dirt bike, scooter and cruiser have distinct silhouettes and mechanical construction. The renderer swaps helmet, jersey, trousers and vehicle paint while preserving material shading and neutral hardware.

Upper vehicle bodies and riders are enlarged while the wheel positions, circular tyre silhouettes, and ground contact points stay fixed. Separate open wheel centres animate the spokes while forks, frame tubes and calipers stay fixed. The bicycle uses separate illustrated thigh and lower-leg layers, articulated through a continuous pedal cycle from crank rotation; knees and feet move while the hip stays on the saddle, and the pose freezes when the crank stops.

All five color choices apply in gameplay, the main customization preview, and selection thumbnails. Wheel paint colors the rims, rotating spokes, and scooter discs while preserving dark tyre tread and fixed metal hardware. Existing saved looks receive the default silver wheel color. All four sprites preload and warm their paint caches at startup. Sprite-only rendering never falls back to the retired vector artwork; a pending selection keeps the previous sprite preview until the new one is ready.

The four original PNG sprites are stored once as data URLs in `public/rider-art.js`, so color editing also works when opening the game directly from the filesystem. Full generation prompts, original filenames, and source SHA-256 hashes are saved in `art/rider-sprites-prompts-v2.json`. The `asset` metadata records each original filename; runtime images use `src`, not that path. Recolored canvases are cached rather than repainted each frame. Original PNGs can be extracted byte-for-byte with `node scripts/extract-rider-art.mjs /tmp/motocross-rider-art`.

## Interface, scoring, recovery, and effects

Up accelerates; down brakes and slows airborne rotation; left/right lean and flip; R retries from the last recovery point using one life; Escape pauses. Touch controls are included. On the opening view, a compact card centered horizontally at the bottom of the screen explains all four arrow keys and offers a shadow-free Ride button. The rider stays low in the opening view, and the score countdown waits until you start. Click the track name to open Choose Your Terrain, with terrain names, artwork, and personal bests. The Configure text button opens customization; the icon buttons open help and pause. Buttons throughout the interface have no drop shadows.

One combined score equals banked stunt points plus the remaining time bonus. The bonus starts at 5,000 and loses 50 points per second while riding, including during automatic respawns. It stops at zero, and freezes on pause, completion, or game over. There is no separate ride-time leaderboard. Personal bests are saved by track in `dustline-records-v3` localStorage, separate from the old scoring format.

The score HUD shows elapsed riding time and a moving clock hand next to the remaining time bonus; both pause and freeze with the score. Stunt announcements and awarded points have a visible 2-pixel outer black outline and no backing panel. The label colors follow each terrain: sand gold, lime, park yellow, bright Alpine cyan, lava orange, neon mint, and space pink. Points remain bright white. Their labels and points are 4 pixels larger on both desktop and mobile; BONK uses the same outlined label style. At the finish the bike keeps coasting and settles onto the road while the score stays frozen. A compact results card appears exactly on the flag crossing, below the rider without dimming or blurring the ride, and its Next Track button has no drop shadow. The pause panel uses the same compact bottom position with a clear, unblurred game behind it. Modal score totals and primary buttons use the same dark forest green on every terrain, with cream button text, independent of terrain accent colors.

Score, elapsed time, and hourglass bonus share a nearly opaque dark panel with full-opacity ivory text and icons on every terrain. The finish keeps the current vertical framing rather than lifting the whole course for the result card. Rainbow Orbit uses a generated transparent shooting-star sprite (`public/assets/effects/shooting-star-v1.png`) for a single 1.6-second flight at about 38% course progress. Its flight pauses with the game, does not repeat after a fall, and resets on a fresh run. The old procedural star dots and circle moon overlays have been removed.

Head and body impacts show BONK; falling too far into a crevice or into lava shows OOPS. Side-wall contact below a crevice lip also counts as a fall, while a helmet landing on either rim still shows BONK. Both use the same outlined style and half-second pause while the bike stays at the crash position, then start the one-second recovery drop if lives remain. The final crash shows its matching label before opening Game Over, with the final score frozen at the crash. Manual retries still start the drop immediately.

Land stunts to bank them: a flip earns 500, a double earns 1,300, and a wheelie earns 150, with airtime and clean-landing bonuses. Each run starts with three lives, shown in a single bottom-left pill with the live km/h readout to the right of the heart and lives count. Missed jumps and rider impacts cost one life. With lives remaining, the bike respawns above a safe recovery point with a one-second drop. The third fall ends the run and freezes the combined score; the game-over screen shows that total and a Play Again button. Playing again resets the track, score, time, and all three lives. Banked stunts remain; unlanded stunts are discarded. Recovery points are invisible. A waving checkered flag and painted stripe mark the finish; the rest of the course has no text signs.
