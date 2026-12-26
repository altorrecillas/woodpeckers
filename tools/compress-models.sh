#!/bin/sh
# Comprime los jugadores de Woodpetankers después de regenerarlos con Blender (tools/mkchars.py).
# Reduce texturas secundarias (dientes, ojos, zapatos, estampado del patrocinador) y comprime la geometría con meshopt:
# ~2,5 MB → ~1 MB por jugador. El juego ya trae el descompresor (js/vendor/addons/libs/meshopt_decoder.module.js).
# Uso: sh tools/compress-models.sh [juan german ...]   (sin argumentos, los nueve)
# Requiere Node.js; la primera vez descarga @gltf-transform/cli y sharp con npx.
set -e
cd "$(dirname "$0")/.."
GT="npx -y -p @gltf-transform/cli@4 -p sharp gltf-transform"
TMP="$(mktemp -d)"
for m in ${@:-juan german jose pilar ramon elio rafa juanma miguel animador}; do
  $GT resize "models/$m.glb" "$TMP/$m-1.glb" --pattern "teeth*" --width 256 --height 256
  $GT resize "$TMP/$m-1.glb" "$TMP/$m-2.glb" --pattern "*eye*" --width 512 --height 512
  $GT resize "$TMP/$m-2.glb" "$TMP/$m-3.glb" --pattern "shoes*" --width 512 --height 512
  $GT resize "$TMP/$m-3.glb" "$TMP/$m-4.glb" --pattern "patrocinador*" --width 1024 --height 1024
  $GT meshopt "$TMP/$m-4.glb" "models/$m.glb" --level high --quantization-volume scene --quantize-position 16 --quantize-texcoord 14
done
rm -rf "$TMP"
