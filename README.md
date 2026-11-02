# F1 Garage (prototype)

A standalone, game-style home screen, separate from the Strategy Simulator in `../dashboard`, so the team can
compare the two approaches. Nothing here imports from the dashboard; the data it needs is copied into `src/data/`.

```bash
npm install
npm run dev      # http://localhost:5180
npm test
```

Editorial direction after kodeimmersive.com: the circuit name in giant serif letters standing behind a still,
studio-lit car; the city behind melts into depth-of-field blur; film grain; bracketed corner labels; one accent
colour per circuit; numbered chapters you scroll through.

- **Gate:** a loading counter, then `[ Enter ]`.
- **001 Circuit:** hold and drag turns the car a little (it eases back). `[ ← ]` / `[ → ]` (or the arrow keys)
  change circuit; the name rises out of the floor. Track temperature and conditions are real OpenF1 race weather.
  The camera never orbits freely, so the empty side of the world stays out of shot.
- **002 Tyres:** scrolling (or clicking a tyre) arcs the camera over to the tyre wall: five copies of the car's own
  front wheel, one per compound. Pick one (list, wheel, or arrow keys) and it slides onto a turntable; **Fit** scrolls
  back to the car on that compound. Pros, cons and ratings are Pirelli's descriptions; lap-time numbers come from a
  demo tyre model.

- **003 Strategy:** a low side profile of the car. Choose 1–3 stops, the tyre for each stint and each pit lap; a
  hairline timeline shows the plan, and the expected finish and podium chance (30 simulated races) update live,
  with notes when a plan breaks the rules or fights the weather.
- **004 Race:** a tall chapter; scrolling scrubs the replay. Overhead, the circuit is drawn on the showroom floor and
  a dot runs your race; the lap counter, your position, tyre and pit events, and a position-by-lap chart follow.
- **005 Result:** the camera arrives at a podium with the replay's top three. Your finish, expected finish, win,
  podium and points chances, the spread of finishing positions across the 30 races, and one line on the weather.
- **006 Options:** seconds lost against the best plans found (yours highlighted), a one-click "Race the best plan",
  and the pit window: race time against the lap of your first stop.

All race numbers are demo models (`src/data/mock-*.ts`, `strategy-options.ts`, `insights.ts`, copied from the
simulator prototype so the two stay independent); swap them for the warehouse tables when they exist. Chart colours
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
