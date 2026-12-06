# Vem har nöten?

Den svenska varianten av bägare-och-bönor (eng. *the shell game*, kor. *yabawi*): Kotten lägger en
nöt under en av stockarna, lyfter så att barnet ser var den ligger, och byter sedan plats på två
stockar i taget. Barnet pekar på stocken där nöten är. Fyra omgångar — fler stockar och snabbare
byten för varje — sedan fest.

Live: https://vemharnoten.shipholm.dev/

## Filer

- `index.html` — canvas, manifest, Lgr22-märke, vuxenruta
- `app.js` — hela spelet (layout, stockar, ritning, ljud, testkrok `window.__vn`)
- `kotten.js` — maskoten
- `sma-ljud.js` — tyst pet när ett tryck annars är stumt
- `ljud/` — röst (13 repliker), `lines.js`, `rosten.js`
- `larare.html` — målgrupp, lärandemål, Lgr22, spelguide

## Så fungerar det

- Nöten är alltid kvar: pekar barnet fel lyfts båda stockarna, Kotten säger »Här var den inte« och
  rundan görs om med **ett byte färre**. Ingen timer, inga poäng att förlora, ingen game over.
- Efter en stund i gissa-läget glöder rätt stock en gång och Kotten pekar — så det alltid går att
  lyckas, även för den som tittar bort en sekund.
- Rösterna är inspelade i förväg (mp3) och spelas upp via `Audio`; det finns ingen talsyntes i koden.

## Bra att veta

Innehållet (repliker, lärartext, idébeskrivning) skrevs av en AI när spelet byggdes. Inget skickas
till någon AI när barnet spelar, inget barns data lämnar enheten och barnet kan inte få ett oväntat
svar.
