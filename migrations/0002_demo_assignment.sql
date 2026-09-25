INSERT INTO assignments (title, description, multitrack_id, checks, show_feedback, start_fader) VALUES (
  'Kennismaking met de mengtafel',
  'In deze opdracht leer je de basis van het mixen met de ingebouwde demo-song.

1. Speel de song af en luister naar alle kanalen apart (gebruik SOLO).
2. Stel met de GAIN-knop elk kanaal zo in dat de meter pieken tussen -18 en -6 dBFS geeft (gain staging).
3. Op de gitaar en de zang zit brom en gerommel. Zet de LOW CUT (HPF) aan en kies een goede frequentie.
4. Pan de gitaar naar links.
5. Geef de zang wat galm via de send GALM.
6. Zorg dat de master nergens clipt (rood lampje).',
  NULL,
  '[{"id":"c1","type":"peak","channel":1,"min":-18,"max":-6,"label":"Gain staging Kick: piek tussen -18 en -6 dBFS"},{"id":"c2","type":"peak","channel":4,"min":-20,"max":-6,"label":"Gain staging Shaker: piek tussen -20 en -6 dBFS"},{"id":"c3","type":"hpf","channel":8,"min":60,"max":250,"label":"Low cut op de gitaar (60 – 250 Hz) tegen de brom"},{"id":"c4","type":"hpf","channel":10,"min":60,"max":250,"label":"Low cut op de zang (60 – 250 Hz) tegen het gerommel"},{"id":"c5","type":"pan","channel":8,"min":-100,"max":-30,"label":"Gitaar naar links gepand"},{"id":"c6","type":"send_rev","channel":10,"min":-25,"max":10,"label":"Galm op de zang (send GALM minimaal -25 dB)"},{"id":"c7","type":"no_clip","label":"De master clipt niet (20 seconden luisteren zonder rood lampje)"}]',
  1,
  0
);
