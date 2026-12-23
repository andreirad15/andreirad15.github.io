// The game's own chapter palettes, and every tone the board mixes from them.
import { hex, mix, fade, shade, rgb, BLACK } from './gfx.js';

// background, panel, wire, live, gold, coral, text, muted, glass, ink on coral, filament
const SOURCE = {
  petrol: '052D38 0D4A56 62CFC4 C1FFE3 FFC653 FF795F FFF0D7 78A7AB FFF0D7 FFF0D7 EB7A1F',
  night: '15123A 2A2563 8C7CFF E3DCFF 5CE1E6 FF5C8A F4EEFF 8E87B8 F4EEFF FFF6FA FF8A3D',
  ember: '231710 46301F D9A066 FFE8C6 FFD166 4FBFA0 FFF1E0 B59C83 FFF4E2 10302A E8641F',
  graphite: '1A1C1E 2E3236 8FC9B4 E4FFF3 FFC657 FF7A59 F2F0EA 8C9590 F7F5EF FFF6EE F07D2A',
  grove: '0F2A22 1E4637 7DD3A0 E2FFE9 FFCB5C FF7A59 F1F7EC 86A897 F6FBEF FFF7EE F07A2A',
  slate: '161C2B 283247 9DB4FF EAF0FF FFC44D FF6F61 F0F3FA 8792AD F5F7FF FFF6F2 F3802B',
  plum: '2A1530 45264E E39BD6 FFE6F8 FFC35C 4FD1C5 FBEFF8 A88AA6 FFF6FC 10302C F2852C',
  volt: '101522 1E2738 E8C95A FFF8D6 FFB347 FF5E7A F3F5FA 8590A8 FFFBEF FFF5F7 F5862C',
  asphalt: '14171C 252A33 7FB2E5 E8F3FF FFC24D FF6B5B F1F3F7 87909E FAFBFD FFF5F3 F3802B',
  copper: '1E1410 3A2A22 E0A47A FFE9D6 FFC857 5EC8E5 F7EFE9 A08B7E FFF8F2 0E2A33 F3802B',
  neon: '0E1020 1F2340 6EE7F2 D8FDFF FFD45E FF4FA3 F4F2FF 8B8FB5 FBF9FF FFF4FA FF8A3D',
  aurora: '0B1426 1A2B45 7DF2C4 E6FFF5 FFD36B FF6B9A F2F6FF 8A9BB5 F8FBFF FFF5F9 FF8A3D',
  garage: '222320 3A3B36 F0A04B FFE6C4 FFD050 4FA3E0 F6F1E7 A39C8E FFF8EC 0D1F2E F07D2A',
  lobby: '2E1218 4E2430 E3B867 FFF0CF FFD36B 46C2B4 FBEFEA B8939C FFF6EC 0E2B27 F07D2A',
  site: '1B1E22 30353B B8C4CF EAF6FF FFB547 F5C518 F3F5F7 8C96A0 FFF8EC 1E1A0A F07D2A',
  concrete: '2A2A28 43433F E0D7C6 FFF6E6 FFC653 FF7A2F F7F4EE A19C92 FFF8EC 2A1206 F07D2A',
  floodlit: '0D1420 1C2738 9FD3FF F2FAFF FFD24A FFB020 EEF4FB 7F8FA6 F6FAFF 241600 FF8A3D',
  sunset: '3A2418 5A3A28 F4C79A FFF0E0 FFD166 E8513A FFF3E8 C09C84 FFF6EC FFF3E8 F07D2A',
  crossing: '1E1A24 352E3D C7C2CF F4F0FA FFC653 E84A3C F6F2F8 958BA2 FFF6EC FFF3EE F07D2A',
};

const cache = new Map();
export function theme(name) {
  if (cache.has(name)) return cache.get(name);
  const [bg, panel, wire, live, gold, coral, text, muted, glass, onAccent, filament] = SOURCE[name].split(' ').map(hex);
  const T = {
    name, bg, panel, wire, live, gold, coral, text, muted, glass, onAccent, filament, cream: glass,
    star: rgb(1, .8, .3),
    bgTop: mix(bg, panel, .3), bgBottom: mix(bg, BLACK, .4), ambient: fade(mix(panel, wire, .45), .16),
    raised: mix(panel, wire, .2), sunken: mix(bg, BLACK, .35), plate: mix(panel, bg, .45),
    coralDark: mix(coral, BLACK, .3), goldDark: mix(gold, BLACK, .22), filamentOff: mix(bg, muted, .25),
    mat: mix(bg, panel, .32), slab: 0, deck: 0,
  };
  T.slab = mix(T.panel, T.raised, .5); T.slabSide = shade(T.panel, .95); T.deck = mix(T.panel, T.bg, .4);
  cache.set(name, T);
  return T;
}

/** The same palette as page colours, for the buttons and panels round a board. */
export function pageColours(name) {
  const h = SOURCE[name].split(' ').map(v => '#' + v);
  return { '--bg': h[0], '--panel': h[1], '--wire': h[2], '--live': h[3], '--gold': h[4], '--accent': h[5], '--text': h[6], '--muted': h[7], '--on-accent': h[9] };
}
