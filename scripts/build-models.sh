#!/bin/sh
# Compress the Sketchfab glTF downloads in models-src/<name>/ into the GLBs the app loads.
# The car goes to public/models/ (loaded by URL); landmarks go to src/assets/landmarks/ (picked up by name).
# Two landmarks per circuit keep the frame rate up; other folders in models-src/ are left unbuilt.
set -e
cd "$(dirname "$0")/.."
for n in sf26 vegas_sign bellagio ferris_wheel torii; do
  d=models-src/$n
  [ -f "$d/scene.gltf" ] || { echo "skip $n: no $d/scene.gltf"; continue; }
  if [ "$n" = sf26 ]; then out=public/models/sf26.glb; size=2048; else out=src/assets/landmarks/$n.glb; size=1024; fi
  [ "$out" -nt "$d/scene.gltf" ] && [ "$out" -nt "$0" ] && continue # already built with this script
  # The sign download is ~500k triangles for an 8 m prop: simplify it; everything else keeps every triangle.
  case "$n" in vegas_sign) simplify="--simplify true --simplify-ratio 0.1 --simplify-error 0.002";; *) simplify="--simplify false";; esac
  echo "== $n -> $out"
  npx -y @gltf-transform/cli@4 optimize "$d/scene.gltf" "$out" --compress meshopt --texture-compress webp --texture-size $size $simplify
done
