#!/bin/sh
# Genera docs/ (GitHub Pages: mando + TV para probar en navegador) y webos/ (carpeta lista para empaquetar en IPK)
set -e
cd "$(dirname "$0")"
# words.json -> words.js (se carga como script; la TV además intenta bajar words.json de Pages al arrancar)
{ printf 'window.PICTO_WORDS = '; cat shared/words.json; printf ';\n'; } > shared/words.js
rm -rf docs webos
mkdir -p docs/tv docs/pad webos
cp -r tv/* docs/tv/;  cp -r shared docs/tv/shared
cp -r pad/* docs/pad/; cp -r shared docs/pad/shared
cp shared/words.json docs/words.json
cp -r tv/* webos/;    cp -r shared webos/shared
cp webos-meta/* webos/
touch docs/.nojekyll
cat > docs/index.html <<'H'
<!DOCTYPE html><meta charset="utf-8"><title>Garabatea</title>
<body style="font-family:sans-serif;padding:2em"><h1>Garabatea</h1>
<p>El mando se abre escaneando el QR que muestra la app de la TV.</p>
<p><a href="tv/?local=1">Probar TV en el navegador</a> (modo local, sin internet)</p></body>
H
echo "build OK"
