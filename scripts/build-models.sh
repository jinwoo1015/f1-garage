#!/bin/sh
# Compress every Sketchfab glTF download in models-src/<name>/ into a GLB the app loads.
# The car goes to public/models/ (loaded by URL); landmarks go to src/assets/landmarks/ (picked up by name).
set -e
cd "$(dirname "$0")/.."
for d in models-src/*/; do
  n=$(basename "$d")
  if [ "$n" = sf26 ]; then out=public/models/sf26.glb; size=2048; else out=src/assets/landmarks/$n.glb; size=1024; fi
  [ "$out" -nt "$d/scene.gltf" ] && continue # already built
  # Very dense downloads get simplified; everything else keeps every triangle.
  case "$n" in pagoda) simplify="--simplify true --simplify-ratio 0.12 --simplify-error 0.004"; size=512;; *) simplify="--simplify false";; esac
  echo "== $n -> $out"
  npx -y @gltf-transform/cli@4 optimize "$d/scene.gltf" "$out" --compress meshopt --texture-compress webp --texture-size $size $simplify
done
