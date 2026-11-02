# F1 Garage (prototype)

A standalone, game-style home screen, separate from the Strategy Simulator in `../dashboard`, so the team can
compare the two approaches. Nothing here imports from the dashboard; the data it needs is copied into `src/data/`.

```bash
npm install
npm run dev      # http://localhost:5180
npm test
```

- **Arena:** the car stands still, like a practice-arena idle. Drag to look around; the camera settles back.
- **Circuits:** the strip at the bottom swaps the backdrop (landmarks for Las Vegas, Monaco, Singapore, Suzuka,
  Silverstone and Monza; a generic skyline elsewhere). Track temperature is real OpenF1 race weather.
- **Tyres:** click a tyre (or its hotspot). The camera turns to the tyre wall: five copies of the car's own front
  wheel, one per compound. Pick one to pull it onto the turntable; **Fit** flies back to the car on that compound.
  Pros, cons and ratings are Pirelli's descriptions; lap-time numbers come from a demo tyre model.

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
