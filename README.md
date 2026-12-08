# Garabatea (juego de dibujar y adivinar para LG webOS + tablets)

Juego de dibujar y adivinar: la **TV** muestra el dibujo y el marcador; cada **tablet** es un mando (se une escaneando el QR).
Sin base de datos ni servidor propio: las tablets hablan con la TV por WebRTC; solo se usa un broker público (PeerJS) para emparejarlas.

## Piezas
- `tv/` app de la TV (se empaqueta en IPK). `pad/` mando de la tablet (se publica en GitHub Pages).
- `shared/` lógica del juego, red, configuración, `words.json` (palabras).
- `build.sh` genera `docs/` (GitHub Pages) y `webos/` (carpeta a empaquetar).

## Publicar el mando (GitHub Pages)
1. Sube el repo (público) a GitHub como `danjespop/garabatea`.
2. Settings → Pages → Branch `main`, carpeta `/docs`.
3. Si usas otro nombre de repo/usuario, cambia `PAD_BASE_URL` y `WORDS_URL` en `shared/config.js` y ejecuta `./build.sh`.

## Instalar en tu TV LG (modo desarrollador)
1. En la TV: instala **Developer Mode** desde LG Content Store, entra con tu cuenta de LG Developer, activa Developer Mode y Key Server.
2. En el PC: `npm i -g @webos-tools/cli`
3. `ares-setup-device` (añade la TV con su IP, puerto 9922) y `ares-novacom --device tv --getkey`
4. `./build.sh && ares-package webos` → genera el `.ipk`
5. `ares-install --device tv com.danjespop.garabatea_1.0.0_all.ipk` y `ares-launch --device tv com.danjespop.garabatea`
Hay que pulsar "Extend" en la app Developer Mode antes de que caduque la sesión, o la app se borra.

## Palabras
Edita `shared/words.json` (edades → niveles facil/media/dificil). Tras `./build.sh` y subir `docs/`, la TV descarga el fichero al arrancar, sin reinstalar la app.

## Pruebas
`node tests/game.test.js` (lógica) y `python3 tests/e2e.py`, `tests/e2e_ffa.py` (navegador, modo local `?local=1`).
