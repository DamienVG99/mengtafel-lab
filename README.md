# Mengtafel Lab

Een gesimuleerde 32-kanaals mengtafel in de browser, voor praktijkopdrachten geluidstechniek (VMBO).
Draait als Cloudflare Worker met D1 (klassen, leerlingen, voortgang) en R2 (audiosporen).

Live: https://mengtafel.d-v-gageldonk-99.workers.dev

## Hoe het werkt

- **Docent** logt in met het docentwachtwoord en:
  - maakt klassen aan (elke klas krijgt een eigen klascode),
  - uploadt multitracks (max. 32 sporen, één audiobestand per kanaal),
  - maakt opdrachten met automatische controles (fader, gain, pan, low cut, EQ, compressor, sends, gemeten piekniveau, clipping …),
  - koppelt opdrachten aan klassen en volgt de voortgang per klas (ververst elke 15 s), geeft feedback + cijfer, exporteert naar CSV.
- **Leerling** logt in met klascode + naam + zelfgekozen pincode van 4 cijfers en werkt aan de opdrachten.
  De mix wordt automatisch opgeslagen; de leerling levert in als hij/zij klaar is.
- **Lessen**: opdrachten zijn gegroepeerd in lessen met een vaste volgorde. Je koppelt hele lessen of losse opdrachten aan een klas.
- **Ingebouwde demo-songs** (in de browser gegenereerd, geen upload nodig), elk met bewuste fouten om te oefenen:
  - *Popsong*: te hete kick, te zachte shaker, brom, gerommel, tom met overspraak, dynamische zang
  - *Rockband live*: rondzingen (feedback) op de zang, doosklank op de snare, schelle overheads, toms met overspraak, dubbele gitaren
  - *Hiphop*: veel te harde 808, sisklanken in de rap, felle hi-hats, brom in de strings-sample
  - *Akoestisch*: dreunende gitaar, plofklanken, veel dynamiek in de zang, ruimtemicrofoon in omgekeerde fase
- **Lessenreeks** (24 opdrachten): 1 De basis · 2 EQ · 3 Dynamiek · 4 Stereobeeld, fase en effecten · 5 Live geluid · 6 Eindopdrachten

Per kanaal: gain, fase, low cut, gate, 3-bands EQ (met curve + spectrum), compressor, sends naar galm en delay, pan, mute, solo, fader en meter.
Signaalweg: gain → low cut → gate → EQ → compressor → fader → pan.

## R2 inschakelen (nodig voor eigen multitracks)

1. Cloudflare-dashboard → **R2 Object Storage** → inschakelen (eenmalig, gratis tot 10 GB).
2. Daarna:
   ```bash
   npx wrangler r2 bucket create mengtafel-stems
   ```
3. Zet in `wrangler.jsonc` het blok `r2_buckets` weer aan (commentaar weghalen) en deploy:
   ```bash
   npx wrangler deploy
   ```

## Een demo-song toevoegen

Maak `public/js/songs/<id>.js` met een functie `render(onProgress)` (zie de bestaande songs en `synth.js`) en voeg de song met zijn kanaalnamen toe aan `public/js/songs/index.js`.

## Beheer

```bash
npm run dev                  # lokaal draaien op http://localhost:8787 (wachtwoord in .dev.vars)
npx wrangler deploy          # nieuwe versie online zetten
npx wrangler secret put TEACHER_PASSWORD   # docentwachtwoord wijzigen
npm run db:migrate:remote    # nieuwe database-migraties toepassen
```

## Tips voor multitracks

- Gebruik fragmenten van 1–2 minuten en mp3/ogg: alle sporen worden in het geheugen van de browser geladen.
  32 sporen × 2 minuten is ongeveer 700 MB werkgeheugen; op eenvoudige Chromebooks liever minder sporen of kortere stukken.
- Gratis multitracks voor het onderwijs: https://cambridge-mt.com/ms3/mtk/
