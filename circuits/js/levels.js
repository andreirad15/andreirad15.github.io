// The boards on this site. All of them are real Circuits levels (or a real level with a few wires already laid).
// Map alphabet: ─│┌┐└┘├┤┬┴ fixed wires, heavy ones ━┃┏┓┗┛┣┫┳┻╋ are the sockets and their answer, @ % batteries,
// O o bulbs, ↑↓←→ garage motors, ⇑⇓ lifts, ⬇ barrier motors, letters switches, . empty board.
import { parseLevel, key } from './rules.js';

const site = { theme: 'site', kit: 'site', beacon: key(2, 2) };

const source = {
  // The four-wire puzzle: level 134 with its outer ring and the right-hand lift already wired.
  challenge: { id: 134, name: 'Up and down', chapter: 14, theme: 'lobby', kit: 'lobby',
    map: ['┌─┬──┐', '│.┃┌┐│', '@.┃⇑│⇩', '│.┗┛││', '└───┴┘'],
    title: 'Four wires. Two lifts.', ask: 'One lift goes up, the other down. Give the left one its own branch.' },
  crossed: { id: 124, name: 'Wrong way round', chapter: 13, theme: 'garage', kit: 'road',
    map: ['┌─┐┌┐', '│.│┃│', '@─╋┛↑', '└┛┃.│', '  └─┘'],
    title: 'The door runs backwards.', ask: 'The current has to climb through the motor. Cross the wires.' },
  still: { id: 133, name: 'Hold still', chapter: 14, theme: 'lobby', kit: 'lobby',
    map: ['┌─┳─┐', '│.O.O', '@.┣=┫', '│.O.O', '└─┻─┘'],
    title: 'This lift must not move.', ask: 'Two bulbs on each side, so nothing flows through the lift.' },
  hook: { id: 143, name: 'Beacon and hook', chapter: 15, ...site, crane: { '4,2': 'hoist' },
    map: ['┌─┳─┐', '│.┃.│', '@.O.⇓', '│.┃.│', '└─┻─┘'],
    title: 'Wake up the crane.', ask: 'The hook goes up only when the beacon is on.' },
  train: { id: 151, name: 'Here comes the train', chapter: 16, theme: 'crossing', kit: 'rail',
    switchSpecs: { T: { controlled: true, closed: true } },
    rows: [
      { name: 'Train on the track', train: true, closed: { T: true }, bulbs: { '3,2': true }, barriers: { '4,2': true } },
      { name: 'Track clear', closed: { T: false }, bulbs: { '3,2': false }, barriers: { '4,2': false } },
    ],
    map: ['┌─T┳┐', '│..┃│', '@..O⬇', '│..┃│', '└──┻┘'],
    title: 'A train is coming.', ask: 'Light on and barrier down with a train, both off without one.' },

  // The home page. One wire is missing from each.
  lift: { id: 131, name: 'Going up', chapter: 14, theme: 'lobby', kit: 'lobby',
    map: ['┌─━─┐', '│...│', '@...⇓', '│...│', '└───┘'],
    title: 'This lift is one wire short.', ask: 'Tap the gap to finish the circuit.' },
  door: { id: 125, name: 'Light or lift', chapter: 13, theme: 'garage', kit: 'road',
    map: ['┌─┬─┐', '│.┃.│', '@.O.↓', '│.│.│', '└─┴─┘'], placed: [],
    title: 'The garage opens, but in the dark.', ask: 'Tap the gap to light the lamp.' },
  crane: { id: 141, name: 'First lift', chapter: 15, ...site, crane: { '4,2': 'hoist', '6,2': 'trolley' },
    map: ['┌─┬━┬─┐', '│.│.│.│', '@.O.⇓.⇓', '│.│.│.│', '└─┴─┴─┘'],
    title: 'The beacon is on. The crane is not.', ask: 'Tap the gap to start the site.' },
  crossing: { id: 151, name: 'Here comes the train', chapter: 16, theme: 'crossing', kit: 'rail',
    switchSpecs: { T: { controlled: true, closed: true } },
    rows: [
      { name: 'Train on the track', train: true, closed: { T: true }, bulbs: { '3,2': true }, barriers: { '4,2': true } },
      { name: 'Track clear', closed: { T: false }, bulbs: { '3,2': false }, barriers: { '4,2': false } },
    ],
    map: ['┌─T┬┐', '│..││', '@..O⬇', '│..││', '└━─┴┘'],
    title: 'A train is coming and the barrier is up.', ask: 'Tap the gap before it gets here.' },
};

export const LEVELS = Object.fromEntries(Object.keys(source).map(id => [id, { slug: id, ...source[id] }]));
export const LADDER = ['challenge', 'crossed', 'still', 'hook', 'train'];
export const MACHINES = ['lift', 'door', 'crane', 'crossing'];

export function build(slug) {
  const { map, title, ask, chapter, slug: id, id: seed, ...options } = LEVELS[slug];
  return Object.assign(parseLevel(map, { ...options, id: seed, seed }), { slug: id, number: seed, title, ask, chapter });
}

export const CHAPTERS = [
  ['Workbench', 'Wires, loops and branches', 'petrol'], ['Switchboard', 'Switches decide where power goes', 'night'],
  ['Long lines', 'Lay out whole schematics yourself', 'ember'], ['Resistance', 'Bright, dim and in between', 'graphite'],
  ['Crossroads', 'Bridges let wires cross', 'grove'], ['One way', 'Diodes pass current one way only', 'slate'],
  ['Relays', 'Coils that flip other switches', 'plum'], ['Overload', 'More batteries, more push', 'volt'],
  ['Long haul', 'Big boards, one section at a time', 'asphalt'], ['Fuse box', 'Every amp has a budget', 'copper'],
  ['Remix', 'Everything you know, mixed together', 'neon'], ['Night shift', 'One right way to wire each board', 'aurora'],
  ['Garage', 'Motors that lift the door', 'garage'], ['Lift', 'Up a floor, down a floor, or hold still', 'lobby'],
  ['Building site', 'A crane: the hook, the trolley and the beacon', 'site'], ['Level crossing', 'Barriers and lights that answer the train', 'crossing'],
];
