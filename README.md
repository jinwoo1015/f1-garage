# F1 Garage

An F1 strategy game in the browser, built with React, three.js and React Three Fiber. Pick a team and driver, a
circuit and a real race's weather, compare the tyres, plan the stints, then scrub through the race and read the result.

[![A 20-second tour of F1 Garage](docs/media/f1-garage.gif)](docs/media/f1-garage.mp4)

*A 20-second tour of the app. Click it to watch the video with sound.*

## Run it

```bash
npm install
npm run dev      # http://localhost:5180
npm test
```

## How it works

Editorial direction after kodeimmersive.com: the circuit name in giant serif letters standing behind a still,
studio-lit car; the city behind melts into depth-of-field blur; film grain; bracketed corner labels; one accent
colour per circuit; numbered chapters you scroll through.

- **Gate:** a loading counter, then `[ Enter ]`.
- **001 Team:** pick one of the eleven teams, then one of its two drivers (big cards). The car repaints in the team's
  colours in a studio lit in the team's colour, the team name stands behind it, and every strategy number after this is run for that
  driver; the circuit's world only appears from 002.
  Hold and drag turns the car a little (it eases back).
- **002 Circuit:** `[ ← ]` / `[ → ]` (or the arrow keys) change circuit; the name rises out of the floor. Below it, one
  card per real race at the circuit (2023 onwards): pick one and its OpenF1 weather (track, air, rain, wind) drives the
  tyre and strategy numbers. The camera never orbits freely, so the empty side of the world stays out of shot.
- **003 Tyre overview:** scrolling (or clicking the tyre pin) arcs the camera over to the tyre wall: five copies of the
  car's own front wheel, one per compound. Browse them (list, wheel, or arrow keys) and the picked one slides onto a
  turntable with Pirelli's pros, cons and ratings and the demo tyre model's pace and life here. Nothing is fitted
  here: the tyre for each stint is chosen in 004.

- **004 Strategy:** a low side profile of the car beside a strategy desk: the race's readings and tyre outlook; the
  recommended plan for 1, 2 and 3 stops (expected finish, podium chance, share of past starts with that many stops,
  **Use**); 1–3 stops with the tyre for each stint and each pit lap; a by-lap chart of which tyres the field has run
  here with your plan underneath; expected finish, podium and points chances and seconds against the best plan
  (30 simulated races, live) and rule and weather notes. The history is demo data.
- **005 Race:** a tall chapter; scrolling scrubs the replay. Overhead, the circuit is drawn on the showroom floor and
  every car runs it in its team colour, yours larger and labelled; the lap counter, your position, tyre and pit
  events, and a position-by-lap chart follow.
- **006 Result:** the camera arrives at a podium with the replay's top three. Your finish, expected finish, win,
  podium and points chances, the spread of finishing positions across the 30 races, and one line on the weather.
- **007 Options:** seconds lost against the best plans found (yours highlighted), a one-click "Race the best plan",
  and the pit window: race time against the lap of your first stop.

Race weather is real (OpenF1, summarised in `src/data/weather.json`). Circuit outlines are converted from
[bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT) into `src/data/circuits.json`. All race numbers are demo models
(`src/data/mock-*.ts`, `strategy-options.ts`, `insights.ts`), including the "history" of past strategies; swap them for
real lap and stint data to make the numbers meaningful. Chart colours
are one per circuit, checked with the dataviz palette validator against the dark page.

Fonts: Instrument Serif (SIL OFL 1.1, also in `public/fonts/` for the 3D title), Inter Tight and JetBrains Mono, from
Google Fonts.

## Credits

Car model: "2026 Ferrari SF-26" (https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7)
by Dave Love (https://sketchfab.com/Tyler_Dave), CC BY 4.0. The credit must stay on screen and here
(`public/models/sf26-LICENSE.txt`). Team and sponsor logos on the livery are trademarks the licence does not cover. Picking another team repaints the
body in that team's colours (approximations, `src/data/grid.ts`) and hides the Ferrari logos and the #44.

Las Vegas landmarks, all CC BY 4.0 (licences in `public/models/*-LICENSE.txt`):
"Las Vegas Sign" by sipulitrade (https://sketchfab.com/3d-models/las-vegas-sign-a750f99fd63045ec8d8d7b8a59d0a7af);
"Bellagio, Las Vegas (night lit)" by Dimiter (https://sketchfab.com/Dimitera). The Sphere is drawn in code.

Suzuka landmarks, both CC BY 4.0: "Ferris wheel" by PureUgliness and "Japanese Torii gate Game Asset" by
Bazylonator (links in `src/scene/places.ts`). Mount Fuji is left out on purpose: it isn't visible from Suzuka.

Models are compressed from the Sketchfab glTF downloads in `models-src/<name>/` (not in git) with `npm run models`:
the car to `public/models/`, landmarks to `src/assets/landmarks/<name>.glb`, which the scene picks up by name.
Each circuit keeps two landmark models for frame rate; the script lists the ones it builds.

To rebuild `public/models/sf26.glb` from the Sketchfab glTF download in `models-src/sf26/` (not in git):

```bash
npx @gltf-transform/cli optimize models-src/sf26/scene.gltf public/models/sf26.glb --compress meshopt --texture-compress webp --texture-size 2048 --simplify false
```

## License

The code is under the [MIT License](LICENSE). The 3D models (CC BY 4.0), the OpenF1 weather data (CC BY-NC-SA 4.0),
the circuit outlines (MIT) and the fonts (SIL OFL 1.1) keep their own licences; [LICENSE](LICENSE) lists them.
