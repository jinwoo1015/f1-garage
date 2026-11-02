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

Fonts: Instrument Serif (SIL OFL 1.1, also in `public/fonts/` for the 3D title), Inter Tight and JetBrains Mono, from
Google Fonts.

## Credits

Car model: "2026 Ferrari SF-26" (https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7)
by Dave Love (https://sketchfab.com/Tyler_Dave), CC BY 4.0. The credit must stay on screen and here
(`public/models/sf26-LICENSE.txt`). Team and sponsor logos on the livery are trademarks the licence does not cover.

Las Vegas landmarks, all CC BY 4.0 (licences in `public/models/*-LICENSE.txt`):
"Las Vegas Sign" by sipulitrade (https://sketchfab.com/3d-models/las-vegas-sign-a750f99fd63045ec8d8d7b8a59d0a7af);
"Bellagio, Las Vegas (night lit)", "Luxor, Las Vegas (night lit)" and "Eiffel Tower (night lit)" by Dimiter
(https://sketchfab.com/Dimitera). The Sphere is drawn in code.

Suzuka landmarks, all CC BY 4.0: "Ferris wheel" by PureUgliness, "Japanese Temple" by galaxxxy,
"Japanese Torii gate Game Asset" by Bazylonator, "Cherry Blossom Trees" by Jagobo and "Japanese stone lanterns"
by patrakeevasveta (links in `src/scene/places.ts`). Mount Fuji is left out on purpose: it isn't visible from Suzuka.

Models are compressed from the Sketchfab glTF downloads in `models-src/<name>/` (not in git) with `npm run models`:
the car to `public/models/`, landmarks to `src/assets/landmarks/<name>.glb`, which the scene picks up by name.

To rebuild `public/models/sf26.glb` from the Sketchfab glTF download in `models-src/sf26/` (not in git):

```bash
npx @gltf-transform/cli optimize models-src/sf26/scene.gltf public/models/sf26.glb --compress meshopt --texture-compress webp --texture-size 2048 --simplify false
```
