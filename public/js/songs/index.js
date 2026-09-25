// Overzicht van de ingebouwde demo-songs. Alleen namen en kanalen, zodat de worker
// dit ook kan importeren. De klank zelf staat in ./<id>.js (functie render()).
export const SONGS = {
  popsong: {
    name: 'Popsong (ingebouwd)',
    info: 'Pop, 100 bpm, 13 sporen. Te hete kick, te zachte shaker, brom op de gitaar, gerommel op de zang, tom met overspraak, zanger met veel dynamiek.',
    channels: ['Kick', 'Snare', 'Hi-hat', 'Shaker', 'Percussie', 'Bas', 'Toetsen', 'Gitaar', 'Synth lead', 'Zang', 'Achtergrondzang', 'Tom', 'Zang live'],
  },
  rock: {
    name: 'Rockband live (ingebouwd)',
    info: 'Rock, 130 bpm, 13 sporen. Rondzingen (feedback) op de zang, doosklank op de snare, toms met overspraak, schelle overheads, dubbele gitaren.',
    channels: ['Kick', 'Snare', 'Hi-hat', 'Tom 1', 'Tom 2', 'Overheads', 'Bas', 'Gitaar L', 'Gitaar R', 'Gitaar solo', 'Zang', 'Backing', 'Publiek'],
  },
  hiphop: {
    name: 'Hiphop beat (ingebouwd)',
    info: 'Hiphop, 88 bpm, 12 sporen. Veel te harde 808, scherpe sisklanken in de rap, felle hi-hats, rap met wisselend volume.',
    channels: ['808', 'Kick', 'Clap', 'Hi-hats', 'Open hat', 'Perc', 'E-piano', 'Strings', 'Rap', 'Ad-libs', 'Hook zang', 'FX riser'],
  },
  akoestisch: {
    name: 'Akoestisch (ingebouwd)',
    info: 'Singer-songwriter, 76 bpm, 9 sporen. Dreunende gitaar, plofklanken en veel dynamiek in de zang, te zachte cajon, te harde shaker.',
    channels: ['Akoestische gitaar', 'Gitaar picking', 'Piano', 'Strijkers', 'Cajon', 'Shaker', 'Zang', 'Tweede stem', 'Ruimtemicrofoon'],
  },
};

export const DEFAULT_SONG = 'popsong';
export const songName = id => (SONGS[id] || SONGS[DEFAULT_SONG]).name;
export const songChannels = id => (SONGS[id] || SONGS[DEFAULT_SONG]).channels;
