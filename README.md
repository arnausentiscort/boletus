# Boletus

App per saber quan anar a buscar ceps (*Boletus aereus*, *B. aestivalis*) i ous de reig (*Amanita caesarea*) a cada lloc, a partir de la pluja i la temperatura.

- S'instal·la al mòbil des del navegador (Compartir → Afegir a la pantalla d'inici).
- Cada cop que s'obre baixa la pluja dels últims dies i la previsió (Open-Meteo).
- Funciona sense cobertura amb les últimes dades guardades.
- És privada: cal la contrasenya de la família, una vegada per mòbil.

## Dades de la família
Llocs, diari, fotos, rutes i cases són a `data/t/`, tancats amb AES-GCM; ni el nom dels fitxers diu què són. La contrasenya no és enlloc.
- `node tools/tanca.mjs obre` deixa a `obert/` una còpia sense tancar (no es puja mai). `tanca` torna a tancar els canvis.
- `node tools/tanca.mjs canvia`: contrasenya nova sense fer sortir ningú. `crea`: clau i canal d'avisos nous, tothom ha de tornar a entrar.
- El robot necessita la contrasenya al secret `BOLETUS_CLAU` del repositori.

## Dades
- Relleu: Terrain Tiles (Terrarium, AWS). Cobertes del sòl i geologia: ICGC.
- Mapa de fons: ICGC (ortofoto i topogràfic gris), en directe.
- Pluja: Open-Meteo (ERA5 fins al 2021, models d'alta resolució des del 2022).

## Fitxers
- `index.html` (estructura), `estil.css` (aspecte), `app.js` (tot el que fa), `sw.js` (sense cobertura).
- `data/rajoles.json`: quines rajoles de mapa existeixen. Si es refan els mapes de `tiles/`, cal passar `node tools/llista_rajoles.mjs`.

## Sense cobertura
- Es guarden l'app, les últimes dades, els mapes propis i els de l'ICGC que ja s'han mirat.
- La foto aèria d'Esri **no es guarda mai**: la llicència no ho permet.
- El diari i les fotos es desen al mòbil per duplicat i es pugen sols quan torna la connexió.

## Provar-la a l'ordinador
Doble clic a `Obre Boletus.cmd`. Proves (fan servir l'Edge, un sol navegador):
`node proves/recorregut.mjs movil` (o `pc`, i `fosc`), `node proves/senseconnexio.mjs`, `python proves/robot.py`, `python proves/regla.py`.

## Avisos
Cada matí GitHub Actions executa `tools/avisos.py` i envia avisos a ntfy (el canal és dins de les dades tancades; l'app l'ensenya a Com funciona) quan ha plogut prou i el dia abans del millor dia.

El robot torna a provar si falla la connexió, recupera fins a 3 dies perduts i no repeteix avisos (`data/avisos.json`).

## Eines
- `tools/build_obsol.py`: refà la capa d'obaga/solana.
