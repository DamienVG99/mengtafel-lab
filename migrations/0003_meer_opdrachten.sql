-- Extra opdrachten (compressie, gate, EQ, panning, effecten, foutzoeker, eindopdracht)

INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader, start_state) VALUES ('Compressie 1: de wisselende zanger', 'Op kanaal 13 (Zang live) zingt iemand die soms fluistert en soms schreeuwt. De zachte stukken verdwijnen in de mix, de harde stukken springen eruit. Een COMPRESSOR lost dat op: hij maakt harde stukken automatisch zachter.

Zo werkt een compressor:
• THRESHOLD = de grens. Alles wat harder is dan de threshold wordt zachter gemaakt.
• RATIO = hoe sterk. Bij 4:1 komt er van elke 4 dB boven de threshold nog maar 1 dB door.
• GAIN REDUCTION = hoeveel dB de compressor op dit moment wegdrukt (oranje balkje).
• MAKE-UP = het hele signaal weer harder maken, want na het comprimeren is alles wat zachter.

Stappen:
1. Klik op de naam "Zang live" en zet hem op SOLO. Luister: hoor je de verschillen?
2. Zet de COMPRESSOR aan. Begin met ratio 4:1.
3. Draai de threshold omlaag tot het oranje balkje bij de harde stukken 4 tot 10 dB aangeeft.
4. Draai de MAKE-UP omhoog tot de zang weer ongeveer even hard klinkt als eerst.
5. Zet SOLO uit en luister in de hele mix: verstaan we nu elk woord?
6. Speel het nummer af, want de gain reduction wordt gemeten tijdens het luisteren.', NULL, '[{"id": "c1", "type": "comp", "channel": 13, "min": -35, "max": -12, "label": "Compressor aan op Zang live, threshold tussen -35 en -12 dB"}, {"id": "c2", "type": "comp_ratio", "channel": 13, "min": 2, "max": 8, "label": "Ratio tussen 2:1 en 8:1"}, {"id": "c3", "type": "comp_gr", "channel": 13, "min": 4, "max": 14, "label": "De compressor werkt: 4 tot 14 dB gain reduction op de harde stukken"}, {"id": "c4", "type": "relative", "channel": 13, "channel2": 7, "min": 0, "max": 15, "label": "Zang live staat minstens even hard als de toetsen (fader)"}, {"id": "c5", "type": "no_clip", "label": "De master clipt niet"}]', 1, 0, NULL);

INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader, start_state) VALUES ('Compressie 2: kick en bas strak', 'Kick en bas vormen samen het fundament van een nummer. Met een compressor klinken ze strakker en gelijkmatiger.

Let op de volgorde, die is belangrijk:
1. EERST GAIN: de kick komt veel te hard binnen. Draai de GAIN van de kick omlaag tot de meter pieken geeft tussen -18 en -6 dBFS.
2. DAN COMPRESSIE: zet de compressor op de kick aan. Kies een ratio van ongeveer 4:1 en zoek een threshold waarbij de gain reduction 2 tot 8 dB is.
3. Doe hetzelfde op de bas (kanaal 6), met een ratio tussen 3:1 en 8:1.
4. Vergelijk: zet de compressor even uit en weer aan (knop AAN). Wat hoor je?

Waarom eerst gain? De compressor kijkt naar hoe hard het signaal binnenkomt. Verander je de gain later nog, dan klopt je threshold niet meer.

Denkvraag: wat gebeurt er als je de threshold heel laag zet en de ratio op 20:1? Probeer het en beschrijf wat je hoort.', NULL, '[{"id": "c1", "type": "peak", "channel": 1, "min": -18, "max": -6, "label": "Eerst gain staging: Kick piekt tussen -18 en -6 dBFS"}, {"id": "c2", "type": "comp_gr", "channel": 1, "min": 2, "max": 8, "label": "Compressor op de kick: 2 tot 8 dB gain reduction"}, {"id": "c3", "type": "comp_ratio", "channel": 6, "min": 3, "max": 8, "label": "Compressor op de bas met een ratio tussen 3:1 en 8:1"}, {"id": "c4", "type": "comp_gr", "channel": 6, "min": 2, "max": 8, "label": "Compressor op de bas: 2 tot 8 dB gain reduction"}, {"id": "c5", "type": "no_clip", "label": "De master clipt niet"}]', 1, 0, NULL);

INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader, start_state) VALUES ('Gate: de tom zonder overspraak', 'Bij een live drumstel staat bij elke tom een eigen microfoon. Maar die microfoon hoort ook de kick, snare en hi-hat. Dat heet OVERSPRAAK (bleed). De toms spelen maar af en toe, dus meestal hoor je op dat kanaal alleen rommel.

Een GATE is een automatische poort:
• Is het geluid harder dan de THRESHOLD? Dan gaat de poort OPEN.
• Is het geluid zachter? Dan gaat de poort DICHT en wordt het kanaal stil.
• RANGE = hoeveel dB zachter het wordt als de poort dicht is.
• RELEASE = hoe snel de poort weer dichtgaat.

Stappen:
1. Selecteer kanaal 12 (Tom) en zet hem op SOLO. Luister: de tom-fills komen aan het eind van elke 4 maten, daartussen hoor je het drumstel zacht op de achtergrond.
2. Laat de GAIN van de tom op 0 dB staan.
3. Zet de GATE aan. Draai de threshold langzaam omhoog. Kijk naar STATUS: OPEN of DICHT.
4. Goed ingesteld = de poort gaat alleen open bij een tom-slag. Staat hij te hoog, dan vallen zachte tom-slagen weg.
5. Probeer de release: bij een te korte release wordt de uitklink van de tom afgeknipt.
6. Zet SOLO uit en luister of de tom-fills nog goed klinken in de mix.', NULL, '[{"id": "c1", "type": "gain", "channel": 12, "min": -2, "max": 2, "label": "Gain van de tom staat (ongeveer) op 0 dB"}, {"id": "c2", "type": "gate", "channel": 12, "min": -30, "max": -12, "label": "Gate aan op de tom, threshold tussen -30 en -12 dB"}, {"id": "c3", "type": "relative", "channel": 12, "channel2": 2, "min": -12, "max": 6, "label": "De tom-fills zijn goed hoorbaar t.o.v. de snare (fader niet te laag)"}, {"id": "c4", "type": "no_clip", "label": "De master clipt niet"}]', 1, 0, NULL);

INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader, start_state) VALUES ('EQ: ruimte maken in de mix', 'Elk instrument heeft zijn eigen plek in het frequentiespectrum: laag (bas, kick), midden (gitaar, toetsen, zang) en hoog (hi-hat, shaker). Als instrumenten dezelfde frequenties gebruiken, klinkt de mix vol en rommelig. Met EQ maak je ruimte.

Tip: kijk naar het blauwe SPECTRUM in het EQ-venster. Dat laat zien waar de energie van een kanaal zit. De gele lijn is jouw EQ-curve.

Stappen:
1. Hi-hat (kanaal 3): zet de LOW CUT aan en schuif hem omhoog tot je de hi-hat hoort veranderen. Zet hem dan iets lager.
2. Toetsen (kanaal 7): klinken dof en ''modderig''. Draai de MID-gain omlaag (-6 dB) en zoek met FREQ M de plek waar het het meest opklaart (ergens tussen 200 en 600 Hz).
3. Zang (kanaal 10): draai HOOG iets omhoog (+3 dB). Wordt de zang duidelijker?
4. Gitaar (kanaal 8): haal de brom weg met de low cut.
5. Vergelijk steeds met EQ uit en aan (knop AAN bij Equalizer).', NULL, '[{"id": "c1", "type": "hpf", "channel": 3, "min": 150, "max": 600, "label": "Low cut op de hi-hat (150 – 600 Hz): een hi-hat heeft geen laag nodig"}, {"id": "c2", "type": "eq_mid", "channel": 7, "min": -9, "max": -3, "label": "Toetsen: mid-band 3 tot 9 dB omlaag"}, {"id": "c3", "type": "eq_mid_freq", "channel": 7, "min": 200, "max": 600, "label": "…en dan rond de 200 – 600 Hz (daar zit de ''modder'')"}, {"id": "c4", "type": "eq_high", "channel": 10, "min": 2, "max": 6, "label": "Zang: 2 tot 6 dB hoog erbij voor meer helderheid"}, {"id": "c5", "type": "hpf", "channel": 8, "min": 60, "max": 250, "label": "Low cut op de gitaar tegen de brom"}]', 1, 0, NULL);

INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader, start_state) VALUES ('Stereobeeld: panning', 'Met de PAN-knop bepaal je waar een instrument staat: links, rechts of in het midden. Zo maak je een breed stereobeeld, alsof de band voor je op het podium staat.

Vuistregels:
• Laag en belangrijk in het MIDDEN: kick, bas, snare en leadzang.
• Instrumenten die op elkaar lijken VERDELEN: gitaar links, toetsen rechts.
• Hi-hat en percussie een beetje naar de zijkant.

Stappen:
1. Zet een koptelefoon op. Anders hoor je het verschil niet goed!
2. Stel de panning in volgens de controlelijst.
3. Luister: klinkt de mix breder dan eerst? Kun je elk instrument aanwijzen?
4. Denkvraag: waarom zetten we de bas en kick altijd in het midden?', NULL, '[{"id": "c1", "type": "pan", "channel": 1, "min": -5, "max": 5, "label": "Kick in het midden"}, {"id": "c2", "type": "pan", "channel": 6, "min": -5, "max": 5, "label": "Bas in het midden"}, {"id": "c3", "type": "pan", "channel": 10, "min": -5, "max": 5, "label": "Leadzang in het midden"}, {"id": "c4", "type": "pan", "channel": 3, "min": 15, "max": 60, "label": "Hi-hat iets naar rechts (R15 – R60)"}, {"id": "c5", "type": "pan", "channel": 8, "min": -100, "max": -30, "label": "Gitaar links"}, {"id": "c6", "type": "pan", "channel": 7, "min": 30, "max": 100, "label": "Toetsen rechts (tegenover de gitaar)"}, {"id": "c7", "type": "pan", "channel": 5, "min": -70, "max": -20, "label": "Percussie links (L20 – L70)"}]', 1, 0, NULL);

INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader, start_state) VALUES ('Effecten: galm en delay', 'Galm (reverb) en delay (echo) geven ruimte en diepte aan een mix. Op een mengtafel stuur je een deel van een kanaal naar het effect met een SEND-knop. Het effect komt terug via de FX RETURNS in het mastergedeelte.

• GALM laat het klinken alsof je in een zaal staat.
• DELAY herhaalt het geluid (echo). Met TIJD stel je de afstand tussen de herhalingen in, met FEEDBACK hoe vaak het herhaalt.

Stappen:
1. Draai bij de zang de send GALM langzaam open tot je de ruimte hoort. Niet te veel: de zang moet dichtbij blijven klinken.
2. Geef de snare een klein beetje galm.
3. Geef de synth lead wat DELAY. Speel met TIJD en FEEDBACK in het mastergedeelte.
4. Probeer ook eens galm op de kick en de bas… en draai het daarna weer dicht. Waarom klinkt dat niet goed?', NULL, '[{"id": "c1", "type": "send_rev", "channel": 10, "min": -25, "max": -5, "label": "Galm op de zang (send GALM tussen -25 en -5 dB)"}, {"id": "c2", "type": "send_rev", "channel": 2, "min": -30, "max": -8, "label": "Een beetje galm op de snare"}, {"id": "c3", "type": "send_dly", "channel": 9, "min": -25, "max": 0, "label": "Delay op de synth lead"}, {"id": "c4", "type": "send_rev", "channel": 1, "max": -40, "label": "Géén (of heel weinig) galm op de kick"}, {"id": "c5", "type": "send_rev", "channel": 6, "max": -40, "label": "Géén (of heel weinig) galm op de bas"}, {"id": "c6", "type": "no_clip", "label": "De master clipt niet"}]', 1, 0, NULL);

INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader, start_state) VALUES ('Foutzoeker: repareer de mix', 'Een collega heeft deze mix verknoeid! Er zitten minstens 7 fouten in. Jij bent de geluidstechnicus en moet ze allemaal vinden en oplossen.

Tips:
• Luister eerst naar het geheel. Wat klinkt raar?
• Gebruik SOLO om kanalen één voor één te beluisteren.
• Kijk naar de lampjes en meters: rood = te hard, M = mute.
• Kijk bij elk kanaal in het detailpaneel (klik op de naam): staat er iets vreemds in de EQ?
• Vergeet de master niet!

Schrijf voor jezelf op welke fouten je hebt gevonden. Je docent kan ernaar vragen.', NULL, '[{"id": "c1", "type": "mute", "channel": 2, "value": false, "label": "De snare is weer hoorbaar"}, {"id": "c2", "type": "fader", "channel": 3, "max": 0, "label": "De hi-hat staat niet meer veel te hard"}, {"id": "c3", "type": "fader", "channel": 6, "min": -15, "max": 5, "label": "De bas is weer goed hoorbaar"}, {"id": "c4", "type": "eq_high", "channel": 7, "min": -3, "max": 4, "label": "De toetsen klinken niet meer schel (EQ hoog)"}, {"id": "c5", "type": "pan", "channel": 10, "min": -10, "max": 10, "label": "De zang staat weer in het midden"}, {"id": "c6", "type": "fader", "channel": 12, "min": -30, "max": 5, "label": "De tom-fills zijn weer hoorbaar"}, {"id": "c7", "type": "no_clip", "label": "De master clipt niet meer"}]', 1, 0, '{"channels": [{}, {"mute": true}, {"fader": 8}, {}, {}, {"fader": -40}, {"highGain": 12}, {}, {}, {"pan": 1}, {}, {"fader": -90}, {}], "master": {"fader": 6}}');

INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader, start_state) VALUES ('Eindopdracht: maak je eigen mix', 'Nu ga je alles wat je geleerd hebt combineren. Alle faders staan dicht: jij bouwt de mix helemaal zelf op.

Werkwijze van een echte geluidstechnicus:
1. GAIN STAGING: stel bij elk kanaal de gain goed in (pieken tussen -18 en -6 dBFS).
2. OPBOUWEN: begin met de drums (kick, snare, hi-hat), dan de bas, dan de akkoorden (gitaar, toetsen) en als laatste de zang.
3. OPRUIMEN: low cut op alles wat geen laag nodig heeft, gate op de tom.
4. DYNAMIEK: compressor op Zang live (en eventueel kick en bas).
5. PLAATSEN: panning en EQ.
6. SFEER: galm en delay.
7. EINDCONTROLE: de master moet lekker vol zijn, maar mag nooit clippen.

Lever je mix in als je tevreden bent. Je docent luistert je mix na en geeft feedback.', NULL, '[{"id": "c1", "type": "peak", "channel": 1, "min": -18, "max": -6, "label": "Gain staging kick"}, {"id": "c2", "type": "hpf", "channel": 10, "min": 60, "max": 250, "label": "Low cut op de zang"}, {"id": "c3", "type": "gate", "channel": 12, "min": -30, "max": -12, "label": "Gate op de tom"}, {"id": "c4", "type": "comp_gr", "channel": 13, "min": 3, "max": 12, "label": "Compressor op Zang live doet zijn werk"}, {"id": "c5", "type": "relative", "channel": 10, "channel2": 7, "min": 3, "max": 20, "label": "De leadzang staat boven de toetsen (fader minstens 3 dB hoger)"}, {"id": "c6", "type": "send_rev", "channel": 10, "min": -25, "max": -5, "label": "Galm op de zang"}, {"id": "c7", "type": "pan", "channel": 8, "min": -100, "max": -30, "label": "Gitaar links"}, {"id": "c8", "type": "master_peak", "min": -10, "max": -1, "label": "Master goed vol: pieken tussen -10 en -1 dBFS"}, {"id": "c9", "type": "no_clip", "label": "De master clipt niet"}]', 1, -90, NULL);
