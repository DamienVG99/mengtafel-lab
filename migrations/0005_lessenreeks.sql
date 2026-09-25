-- Lessenreeks + opdrachten bij de nieuwe demo-songs (rock, hiphop, akoestisch)

INSERT INTO lessons (title, description, position) VALUES ('De basis: mengtafel en gain staging', 'Leerdoelen: je kent de onderdelen van een kanaal (gain, EQ, fader, pan, mute/solo) en je stelt elk kanaal op het juiste niveau in (gain staging).', 0);

INSERT INTO lessons (title, description, position) VALUES ('EQ: klankkleur', 'Leerdoelen: je herkent laag, midden en hoog. Je gebruikt de low cut en de EQ om problemen weg te halen (brom, dreun, doosklank, sisklanken) en om ruimte te maken in de mix.', 1);

INSERT INTO lessons (title, description, position) VALUES ('Dynamiek: compressie en gate', 'Leerdoelen: je legt uit wat een compressor en een gate doen. Je stelt threshold, ratio, make-up en release zo in dat het beter klinkt.', 2);

INSERT INTO lessons (title, description, position) VALUES ('Stereobeeld, fase en effecten', 'Leerdoelen: je plaatst instrumenten links, rechts en in het midden, je herkent een faseprobleem en je gebruikt galm en delay voor ruimte en diepte.', 3);

INSERT INTO lessons (title, description, position) VALUES ('Live geluid', 'Leerdoelen: je herkent rondzingen (feedback) en haalt het weg met de EQ. Je vindt snel fouten in een mix, zoals een technicus bij een optreden.', 4);

INSERT INTO lessons (title, description, position) VALUES ('Eindopdrachten', 'Laat zien wat je kunt: maak een complete mix van een nummer. Je docent luistert je mix na en geeft feedback.', 5);

UPDATE assignments SET lesson_id = (SELECT id FROM lessons WHERE title = 'De basis: mengtafel en gain staging'), position = 0 WHERE title = 'Kennismaking met de mengtafel' AND multitrack_id IS NULL AND lesson_id IS NULL;

UPDATE assignments SET lesson_id = (SELECT id FROM lessons WHERE title = 'EQ: klankkleur'), position = 0 WHERE title = 'EQ: ruimte maken in de mix' AND multitrack_id IS NULL AND lesson_id IS NULL;

UPDATE assignments SET lesson_id = (SELECT id FROM lessons WHERE title = 'Dynamiek: compressie en gate'), position = 0 WHERE title = 'Compressie 1: de wisselende zanger' AND multitrack_id IS NULL AND lesson_id IS NULL;

UPDATE assignments SET lesson_id = (SELECT id FROM lessons WHERE title = 'Dynamiek: compressie en gate'), position = 1 WHERE title = 'Compressie 2: kick en bas strak' AND multitrack_id IS NULL AND lesson_id IS NULL;

UPDATE assignments SET lesson_id = (SELECT id FROM lessons WHERE title = 'Dynamiek: compressie en gate'), position = 2 WHERE title = 'Gate: de tom zonder overspraak' AND multitrack_id IS NULL AND lesson_id IS NULL;

UPDATE assignments SET lesson_id = (SELECT id FROM lessons WHERE title = 'Stereobeeld, fase en effecten'), position = 0 WHERE title = 'Stereobeeld: panning' AND multitrack_id IS NULL AND lesson_id IS NULL;

UPDATE assignments SET lesson_id = (SELECT id FROM lessons WHERE title = 'Stereobeeld, fase en effecten'), position = 1 WHERE title = 'Effecten: galm en delay' AND multitrack_id IS NULL AND lesson_id IS NULL;

UPDATE assignments SET lesson_id = (SELECT id FROM lessons WHERE title = 'Live geluid'), position = 2 WHERE title = 'Foutzoeker: repareer de mix' AND multitrack_id IS NULL AND lesson_id IS NULL;

UPDATE assignments SET lesson_id = (SELECT id FROM lessons WHERE title = 'Eindopdrachten'), position = 0 WHERE title = 'Eindopdracht: maak je eigen mix' AND multitrack_id IS NULL AND lesson_id IS NULL;

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Gain staging: het akoestische nummer', 'In dit nummer zijn de kanalen heel verschillend opgenomen: de cajon is veel te zacht, de shaker veel te hard.

GAIN STAGING betekent: elk kanaal krijgt met de GAIN-knop een goed, gelijk werkniveau, voordat je aan de faders zit. Kijk naar de meter naast de fader:
• groen = goed, geel = hard (−18 tot −6 dBFS), rood = te hard.
• We willen dat de pieken rond de −18 tot −6 dBFS komen.

Stappen:
1. Speel het nummer af en zet de cajon (kanaal 5) op SOLO. Draai de GAIN omhoog tot de meter pieken geeft tussen −18 en −6.
2. Doe hetzelfde met de shaker (kanaal 6), maar draai de gain juist omlaag.
3. Controleer ook de akoestische gitaar en de zang.
4. Pas daarna de faders aan tot de mix goed klinkt.', NULL, 'akoestisch', '[{"id": "c1", "type": "peak", "channel": 5, "min": -18, "max": -6, "label": "Cajon: piek tussen −18 en −6 dBFS"}, {"id": "c2", "type": "peak", "channel": 6, "min": -18, "max": -6, "label": "Shaker: piek tussen −18 en −6 dBFS"}, {"id": "c3", "type": "peak", "channel": 1, "min": -18, "max": -6, "label": "Akoestische gitaar: piek tussen −18 en −6 dBFS"}, {"id": "c4", "type": "peak", "channel": 7, "min": -18, "max": -6, "label": "Zang: piek tussen −18 en −6 dBFS"}, {"id": "c5", "type": "no_clip", "label": "De master clipt niet"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'De basis: mengtafel en gain staging'), 1);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('De dreunende gitaar', 'De microfoon van de akoestische gitaar stond te dicht bij het klankgat. Daardoor dreunt de gitaar: er zit veel te veel laag in (rond 100 – 200 Hz). Ook de zangeres heeft een probleem: bij woorden met een P of B hoor je een harde plof.

Stappen:
1. Zet de akoestische gitaar (kanaal 1) op SOLO. Kijk naar het blauwe spectrum: waar zit de meeste energie?
2. Draai bij de EQ de knop LAAG omlaag (−6 dB of meer). Probeer met FREQ L te zoeken waar de dreun zit.
3. Zang (kanaal 7): zet de LOW CUT aan op 80 – 150 Hz. Hoor je de plofklanken verdwijnen?
4. Luister in de hele mix: klinkt de gitaar nu helderder?', NULL, 'akoestisch', '[{"id": "c1", "type": "eq_low", "channel": 1, "min": -15, "max": -4, "label": "Gitaar: LAAG minstens 4 dB omlaag tegen de dreun"}, {"id": "c2", "type": "hpf", "channel": 7, "min": 70, "max": 200, "label": "Zang: low cut tussen 70 en 200 Hz tegen de plofklanken"}, {"id": "c3", "type": "eq_high", "channel": 1, "min": 0, "max": 6, "label": "Gitaar: niet doffer gemaakt (HOOG niet omlaag)"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'EQ: klankkleur'), 1);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Sisklanken en felle hi-hats', 'In deze hiphop-beat zijn de S-klanken van de rapper heel scherp. Dat heet SISKLANKEN (sibilance). De hi-hats zijn ook veel te fel. En in de strings-sample zit een laag gebrom.

Stappen:
1. Zet de rap (kanaal 9) op SOLO. Luister naar de s-, z- en t-klanken. Zie je in het spectrum de pieken helemaal rechts?
2. Draai bij de EQ de knop HOOG omlaag (−4 tot −8 dB). Kies met FREQ H een frequentie rond 5 – 8 kHz. Let op: de rap moet wel verstaanbaar blijven!
3. Hi-hats (kanaal 4): ook HOOG omlaag.
4. Strings (kanaal 8): haal de brom weg met de LOW CUT.', NULL, 'hiphop', '[{"id": "c1", "type": "eq_high", "channel": 9, "min": -10, "max": -3, "label": "Rap: HOOG 3 tot 10 dB omlaag tegen sisklanken"}, {"id": "c2", "type": "eq_high", "channel": 4, "min": -12, "max": -3, "label": "Hi-hats: HOOG omlaag, minder fel"}, {"id": "c3", "type": "hpf", "channel": 8, "min": 60, "max": 250, "label": "Strings: low cut tegen de brom (60 – 250 Hz)"}, {"id": "c4", "type": "no_clip", "label": "De master clipt niet"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'EQ: klankkleur'), 2);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Doosklank en schelle bekkens', 'De rock-drums klinken niet lekker: de snare klinkt als een kartonnen doos en de overheads (de microfoons boven het drumstel) zijn veel te schel.

Stappen:
1. Snare (kanaal 2) op SOLO. Zet de MID-knop op +10 dB en draai aan FREQ M. Waar klinkt het het meest als een doos? (tip: tussen 350 en 700 Hz)
2. Heb je het gevonden? Draai de MID-gain dan juist omlaag (−4 tot −10 dB). Dit heet "zoeken en snijden".
3. Overheads (kanaal 6): draai HOOG omlaag tot de bekkens niet meer pijn doen aan je oren.
4. Overheads: zet ook de LOW CUT aan (rond 150 – 300 Hz). De kick en toms hebben al hun eigen microfoon.', NULL, 'rock', '[{"id": "c1", "type": "eq_mid", "channel": 2, "min": -12, "max": -3, "label": "Snare: MID omlaag tegen de doosklank"}, {"id": "c2", "type": "eq_mid_freq", "channel": 2, "min": 350, "max": 750, "label": "…op de juiste plek: tussen 350 en 750 Hz"}, {"id": "c3", "type": "eq_high", "channel": 6, "min": -15, "max": -4, "label": "Overheads: HOOG minstens 4 dB omlaag"}, {"id": "c4", "type": "hpf", "channel": 6, "min": 100, "max": 400, "label": "Overheads: low cut tussen 100 en 400 Hz"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'EQ: klankkleur'), 3);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Rock: gates op beide toms', 'Bij een live rockband hoort elke tom-microfoon ook de rest van het drumstel. Met een GATE houd je de toms stil als ze niet gespeeld worden.

Stappen:
1. Laat de GAIN van de toms op 0 dB staan.
2. Tom 1 (kanaal 4): zet de GATE aan en draai de threshold omhoog tot STATUS alleen OPEN gaat bij een tom-slag (de fills aan het eind van elke 4 maten).
3. Doe hetzelfde met Tom 2 (kanaal 5).
4. Speel met RELEASE: bij een te korte release knip je de uitklink van de tom af.
5. Luister in de hele mix: klinken de drums nu strakker?', NULL, 'rock', '[{"id": "c1", "type": "gain", "channel": 4, "min": -2, "max": 2, "label": "Gain Tom 1 op (ongeveer) 0 dB"}, {"id": "c2", "type": "gain", "channel": 5, "min": -2, "max": 2, "label": "Gain Tom 2 op (ongeveer) 0 dB"}, {"id": "c3", "type": "gate", "channel": 4, "min": -26, "max": -10, "label": "Gate op Tom 1, threshold tussen −26 en −10 dB"}, {"id": "c4", "type": "gate", "channel": 5, "min": -26, "max": -10, "label": "Gate op Tom 2, threshold tussen −26 en −10 dB"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'Dynamiek: compressie en gate'), 3);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Hiphop: de rap strak met compressie', 'Een rapper moet de hele tijd goed verstaanbaar zijn. Deze rapper rapt soms hard en soms zacht. Een compressor trekt dat gelijk.

Maar let op: eerst moet de 808 (de diepe bas) een beter niveau krijgen, want die komt veel te hard binnen.

Stappen:
1. 808 (kanaal 1): draai de GAIN omlaag tot de pieken tussen −14 en −6 dBFS komen.
2. Rap (kanaal 9): zet de COMPRESSOR aan met een ratio tussen 3:1 en 6:1.
3. Draai de threshold omlaag tot de gain reduction 3 tot 10 dB is bij de harde stukken.
4. Maak de rap weer harder met MAKE-UP.', NULL, 'hiphop', '[{"id": "c1", "type": "peak", "channel": 1, "min": -14, "max": -6, "label": "808: piek tussen −14 en −6 dBFS"}, {"id": "c2", "type": "comp_ratio", "channel": 9, "min": 2, "max": 8, "label": "Compressor op de rap, ratio tussen 2:1 en 8:1"}, {"id": "c3", "type": "comp_gr", "channel": 9, "min": 3, "max": 10, "label": "Compressor op de rap: 3 tot 10 dB gain reduction"}, {"id": "c4", "type": "no_clip", "label": "De master clipt niet"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'Dynamiek: compressie en gate'), 4);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Akoestisch: zachte en harde zang', 'De zangeres begint heel zacht en zingt in het refrein (vanaf maat 9) ineens heel hard. In de mix is ze in het begin bijna niet te horen en in het refrein te hard.

Stappen:
1. Zang (kanaal 7): zet de COMPRESSOR aan.
2. Kies een ratio van ongeveer 4:1 en draai de threshold omlaag tot het refrein 4 tot 12 dB gain reduction krijgt.
3. Draai de MAKE-UP omhoog zodat het zachte begin beter te horen is.
4. Zet de zang boven de gitaar in de mix.', NULL, 'akoestisch', '[{"id": "c1", "type": "comp_gr", "channel": 7, "min": 4, "max": 12, "label": "Compressor op de zang: 4 tot 12 dB gain reduction"}, {"id": "c2", "type": "comp_ratio", "channel": 7, "min": 2, "max": 8, "label": "Ratio tussen 2:1 en 8:1"}, {"id": "c3", "type": "relative", "channel": 7, "channel2": 1, "min": 0, "max": 20, "label": "Zang staat minstens even hard als de gitaar (fader)"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'Dynamiek: compressie en gate'), 5);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Brede rockgitaren', 'De gitarist heeft zijn partij twee keer opgenomen: Gitaar L en Gitaar R. Als ze allebei in het midden staan, klinkt het smal. Als je ze helemaal links en rechts zet, wordt de mix ineens heel breed. Dit heet een DUBBELING.

Stappen:
1. Zet een koptelefoon op.
2. Pan Gitaar L (kanaal 8) helemaal naar links en Gitaar R (kanaal 9) helemaal naar rechts.
3. Zet kick, bas en zang in het midden.
4. Vergelijk: zet beide gitaren even terug in het midden. Wat hoor je?', NULL, 'rock', '[{"id": "c1", "type": "pan", "channel": 8, "min": -100, "max": -60, "label": "Gitaar L naar links (L60 – L100)"}, {"id": "c2", "type": "pan", "channel": 9, "min": 60, "max": 100, "label": "Gitaar R naar rechts (R60 – R100)"}, {"id": "c3", "type": "pan", "channel": 1, "min": -5, "max": 5, "label": "Kick in het midden"}, {"id": "c4", "type": "pan", "channel": 7, "min": -5, "max": 5, "label": "Bas in het midden"}, {"id": "c5", "type": "pan", "channel": 11, "min": -5, "max": 5, "label": "Zang in het midden"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'Stereobeeld, fase en effecten'), 2);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Fase: de dunne gitaar', 'Bij dit nummer stonden twee microfoons bij de gitaar: een dichtbij (kanaal 1) en een ruimtemicrofoon (kanaal 9). Apart klinken ze prima, maar samen klinkt de gitaar ineens dun en zacht. Hoe kan dat?

De ruimtemicrofoon staat in OMGEKEERDE FASE: als de ene microfoon het geluid "omhoog" meet, meet de andere "omlaag". Samen heffen ze elkaar (deels) op.

Stappen:
1. Zet kanaal 1 en kanaal 9 allebei op SOLO. Luister.
2. Druk bij de ruimtemicrofoon (kanaal 9) op de knop Ø FASE in het detailpaneel. Hoor je het verschil?
3. Zet de ruimtemicrofoon iets zachter dan de gitaar.', NULL, 'akoestisch', '[{"id": "c1", "type": "phase", "channel": 9, "value": true, "label": "Ruimtemicrofoon: fase omgedraaid (Ø aan)"}, {"id": "c2", "type": "phase", "channel": 1, "value": false, "label": "Gitaar: fase niet omgedraaid (anders heb je hetzelfde probleem)"}, {"id": "c3", "type": "relative", "channel": 1, "channel2": 9, "min": 0, "max": 30, "label": "Ruimtemicrofoon staat zachter dan (of even hard als) de gitaar"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'Stereobeeld, fase en effecten'), 3);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Hiphop: ruimte met delay', 'In hiphop gebruik je effecten vaak als stijlmiddel. Denk aan een echo (delay) op de ad-libs, en galm op de gezongen hook. Maar op de 808 wil je juist géén galm: die moet strak en droog blijven.

Stappen:
1. Ad-libs (kanaal 10): pan ze naar rechts en draai de send DELAY open.
2. Stel in het mastergedeelte de delay-TIJD zo in dat de echo op de maat valt.
3. Hook zang (kanaal 11): een beetje GALM.
4. 808 (kanaal 1): controleer dat de galm-send dicht staat.', NULL, 'hiphop', '[{"id": "c1", "type": "send_dly", "channel": 10, "min": -25, "max": 5, "label": "Delay op de ad-libs"}, {"id": "c2", "type": "pan", "channel": 10, "min": 30, "max": 100, "label": "Ad-libs naar rechts gepand (R30 – R100)"}, {"id": "c3", "type": "send_rev", "channel": 11, "min": -25, "max": -5, "label": "Galm op de hook zang"}, {"id": "c4", "type": "send_rev", "channel": 1, "max": -40, "label": "Géén galm op de 808"}, {"id": "c5", "type": "no_clip", "label": "De master clipt niet"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'Stereobeeld, fase en effecten'), 4);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Rondzingen! (feedback)', 'Tijdens het optreden hoor je af en toe een hoge pieptoon die steeds harder wordt. Dat is RONDZINGEN (feedback): de zangmicrofoon vangt het geluid van de speakers op, dat gaat weer door de speakers, enzovoort.

Een geluidstechnicus haalt die ene toon weg met een smalle EQ-dip (een NOTCH):

Stappen:
1. Zang (kanaal 11) op SOLO. Wacht tot de pieptoon komt (rond maat 6, 10 en 15).
2. Zet MID op +10 dB, zet Q MID hoog (smal, bijv. 5) en draai langzaam aan FREQ M. Waar wordt de piep het hardst? (tip: ergens tussen 2 en 3 kHz)
3. Gevonden? Draai de MID-gain nu ver omlaag (−8 tot −15 dB).
4. Blijft de zang goed klinken? Dan is de Q smal genoeg.', NULL, 'rock', '[{"id": "c1", "type": "eq_mid", "channel": 11, "min": -18, "max": -6, "label": "Zang: MID minstens 6 dB omlaag"}, {"id": "c2", "type": "eq_mid_freq", "channel": 11, "min": 2200, "max": 2800, "label": "…op de frequentie van de piep (2200 – 2800 Hz)"}, {"id": "c3", "type": "eq_mid_q", "channel": 11, "min": 3, "max": 8, "label": "…met een smalle notch (Q 3 of hoger)"}, {"id": "c4", "type": "no_clip", "label": "De master clipt niet"}]', 1, 0, NULL, (SELECT id FROM lessons WHERE title = 'Live geluid'), 0);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Foutzoeker live: de rockband', 'Je komt binnen bij een optreden en de geluidsman is net weggelopen. De mix is een puinhoop! Het concert gaat zo beginnen. Vind alle fouten en los ze op.

Tips:
• Luister eerst naar het geheel. Welke instrumenten hoor je niet? Wat is veel te hard?
• Kijk goed naar de M-knoppen, de pan-knoppen en de sends.
• Er zitten minstens 6 fouten in.', NULL, 'rock', '[{"id": "c1", "type": "fader", "channel": 1, "min": -20, "max": 5, "label": "De kick is weer hoorbaar"}, {"id": "c2", "type": "fader", "channel": 6, "max": 0, "label": "De overheads staan niet meer veel te hard"}, {"id": "c3", "type": "mute", "channel": 7, "value": false, "label": "De bas is weer hoorbaar"}, {"id": "c4", "type": "pan", "channel": 8, "min": -100, "max": -30, "label": "Gitaar L staat weer links"}, {"id": "c5", "type": "send_rev", "channel": 11, "max": -10, "label": "De zang verzuipt niet meer in de galm"}, {"id": "c6", "type": "fader", "channel": 13, "max": -5, "label": "Het publiek-kanaal staat niet meer veel te hard"}, {"id": "c7", "type": "no_clip", "label": "De master clipt niet"}]', 1, 0, '{"channels": [{"fader": -90}, {}, {}, {}, {}, {"fader": 10}, {"mute": true}, {"pan": 1}, {}, {}, {"sendRev": 5}, {}, {"fader": 10}]}', (SELECT id FROM lessons WHERE title = 'Live geluid'), 1);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Eindmix: rockband live', 'Maak een complete live-mix van de rockband. Alle faders staan dicht.

Denk aan alles wat je geleerd hebt:
1. Gain staging
2. Gates op de toms
3. EQ: doosklank op de snare, schelle overheads en het rondzingen op de zang
4. Gitaren breed (links/rechts)
5. Galm en delay met mate
6. Een volle, maar niet clippende master', NULL, 'rock', '[{"id": "c1", "type": "peak", "channel": 1, "min": -18, "max": -6, "label": "Gain staging kick"}, {"id": "c2", "type": "gate", "channel": 4, "min": -26, "max": -10, "label": "Gate op Tom 1"}, {"id": "c3", "type": "gate", "channel": 5, "min": -26, "max": -10, "label": "Gate op Tom 2"}, {"id": "c4", "type": "eq_high", "channel": 6, "max": -3, "label": "Overheads minder schel"}, {"id": "c5", "type": "eq_mid_freq", "channel": 11, "min": 2200, "max": 2800, "label": "Rondzingen op de zang weggewerkt"}, {"id": "c6", "type": "pan", "channel": 8, "min": -100, "max": -50, "label": "Gitaar L links"}, {"id": "c7", "type": "pan", "channel": 9, "min": 50, "max": 100, "label": "Gitaar R rechts"}, {"id": "c8", "type": "master_peak", "min": -10, "max": -1, "label": "Master goed vol: pieken tussen −10 en −1 dBFS"}, {"id": "c9", "type": "no_clip", "label": "De master clipt niet"}]', 1, -90, NULL, (SELECT id FROM lessons WHERE title = 'Eindopdrachten'), 1);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Eindmix: hiphop', 'Maak een complete mix van de hiphop-beat. Alle faders staan dicht.

In hiphop draait alles om de beat (808, kick, clap) en de stem. Die moeten krachtig en duidelijk zijn.
1. Gain staging, vooral de 808!
2. Sisklanken uit de rap
3. Compressie op de rap
4. De brom uit de strings
5. Effecten op de ad-libs en de hook
6. Een volle, maar niet clippende master', NULL, 'hiphop', '[{"id": "c1", "type": "peak", "channel": 1, "min": -14, "max": -6, "label": "Gain staging 808"}, {"id": "c2", "type": "eq_high", "channel": 9, "max": -3, "label": "Sisklanken uit de rap"}, {"id": "c3", "type": "comp_gr", "channel": 9, "min": 3, "max": 10, "label": "Compressie op de rap"}, {"id": "c4", "type": "hpf", "channel": 8, "min": 60, "max": 250, "label": "Brom uit de strings"}, {"id": "c5", "type": "send_dly", "channel": 10, "min": -25, "max": 5, "label": "Delay op de ad-libs"}, {"id": "c6", "type": "relative", "channel": 9, "channel2": 7, "min": 3, "max": 20, "label": "De rap staat boven de e-piano (fader minstens 3 dB hoger)"}, {"id": "c7", "type": "master_peak", "min": -10, "max": -1, "label": "Master goed vol: pieken tussen −10 en −1 dBFS"}, {"id": "c8", "type": "no_clip", "label": "De master clipt niet"}]', 1, -90, NULL, (SELECT id FROM lessons WHERE title = 'Eindopdrachten'), 2);

INSERT INTO assignments (title, description, multitrack_id, demo_song, checks, show_feedback, start_fader, start_state, lesson_id, position) VALUES ('Eindmix: akoestisch', 'Maak een complete mix van het akoestische nummer. Alle faders staan dicht.

Bij akoestische muziek wil je dat alles natuurlijk klinkt. Minder is vaak meer!
1. Gain staging (cajon en shaker!)
2. De fase van de ruimtemicrofoon
3. De dreun uit de gitaar
4. Low cut en compressie op de zang
5. Een beetje galm voor sfeer
6. Een volle, maar niet clippende master', NULL, 'akoestisch', '[{"id": "c1", "type": "peak", "channel": 5, "min": -18, "max": -6, "label": "Gain staging cajon"}, {"id": "c2", "type": "peak", "channel": 6, "min": -18, "max": -6, "label": "Gain staging shaker"}, {"id": "c3", "type": "phase", "channel": 9, "value": true, "label": "Fase van de ruimtemicrofoon omgedraaid"}, {"id": "c4", "type": "eq_low", "channel": 1, "min": -15, "max": -4, "label": "Dreun uit de gitaar"}, {"id": "c5", "type": "hpf", "channel": 7, "min": 70, "max": 200, "label": "Low cut op de zang"}, {"id": "c6", "type": "comp_gr", "channel": 7, "min": 3, "max": 12, "label": "Compressie op de zang"}, {"id": "c7", "type": "send_rev", "channel": 7, "min": -25, "max": -5, "label": "Galm op de zang"}, {"id": "c8", "type": "master_peak", "min": -10, "max": -1, "label": "Master goed vol: pieken tussen −10 en −1 dBFS"}, {"id": "c9", "type": "no_clip", "label": "De master clipt niet"}]', 1, -90, NULL, (SELECT id FROM lessons WHERE title = 'Eindopdrachten'), 3);
