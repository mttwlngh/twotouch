# Two Touch Tabelle

Tabelle für Two-Touch-Spiele bis 3 Tore. Punktespiele wie 11:9 werden getrennt gezählt. `public/` ist die Seite, `api/games.js` speichert die Ergebnisse.

## Auf Vercel

1. Repo importieren (Framework: Other, keine Build-Einstellungen nötig).
2. **Storage → Upstash for Redis** anlegen und mit dem Projekt verbinden.
3. Umgebungsvariable `EINTRAGE_CODE` setzen (mindestens 8 Zeichen). Ohne den Code kann niemand Ergebnisse ändern.
4. Neu deployen, damit die Variablen greifen.
