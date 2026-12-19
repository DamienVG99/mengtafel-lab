# Multitracks die bij het opstarten worden geïmporteerd

Zet hier per nummer een map neer met één audiobestand per kanaal (max. 32), bijvoorbeeld:

```
multitracks/
  Mijn nummer/
    01 Kick.wav
    02 Snare.wav
    03 Bas.wav
    multitrack.json   (optioneel)
```

De bestanden worden op volgorde van naam over de kanalen verdeeld. De kanaalnaam wordt de bestandsnaam zonder nummer en extensie
("01 Kick.wav" wordt "Kick"). Elke map wordt één keer geïmporteerd (herkend aan de naam) en krijgt automatisch een
opdracht "Vrije mix: <naam>", die je als docent aan een klas koppelt.

`multitrack.json` (alles optioneel):

```json
{
  "name": "Mijn nummer",
  "artist": "De band",
  "notes": "Opgenomen in lokaal 12",
  "channels": { "01 Kick.wav": "Kick in", "02 Snare.wav": "Snare top" },
  "assignment": true,
  "description": "Opdrachttekst voor de leerling"
}
```

Mappen hier worden mee in het Docker-image gebouwd. Je kunt ook een eigen map koppelen op `/app/multitracks`
(of een andere map via `IMPORT_DIR`). Gebruik bij voorkeur mp3/ogg en fragmenten van 1–2 minuten: alle sporen worden in
het geheugen van de browser geladen.
