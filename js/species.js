// Espécies do lago. Valores calibrados para que cada peixe exija uma técnica diferente.
// strength: força de puxada (0..1)  stamina: fôlego  window: janela (s) para fisgar
// wariness: desconfiança (0..1)  jump: chance de salto  pref: atração por tipo de isca
export const SPECIES = [
  {
    id: 'lambari', name: 'Lambari', desc: 'Pequeno e ligeiro, vive perto da margem. Belisca bastante antes de morder.',
    min: 8, max: 18, rarity: 30, zone: 'shore', depth: [0.3, 1.5], speed: 2.4, strength: 0.12, stamina: 3,
    window: 0.7, nibbles: [2, 4], wariness: 0.25, aggressive: false, jump: 0.03, motion: { still: 0.2, slow: 0.8, fast: 1.0, twitch: 1.3 }, likes: 'puxões curtos', pref: { surface: 1.0, sink: 0.8 },
    a: 0.012, value: 0.6, shape: { h: 0.26, w: 0.13 },
    colors: { back: '#5d7f86', belly: '#e4ecee', fin: '#e9c84a', mark: '#2b3b40' }, pattern: 'stripe',
  },
  {
    id: 'tilapia', name: 'Tilápia', desc: 'Gosta da sombra das vitórias-régias. Prefere iscas que afundam devagar.',
    min: 15, max: 45, rarity: 24, zone: 'lilies', depth: [0.5, 2.5], speed: 1.6, strength: 0.3, stamina: 6,
    window: 0.6, nibbles: [2, 5], wariness: 0.45, aggressive: false, jump: 0.05, motion: { still: 0.6, slow: 1.2, fast: 0.2, twitch: 0.4 }, likes: 'recolhida lenta', pref: { surface: 0.6, sink: 1.1 },
    a: 0.02, value: 0.8, shape: { h: 0.42, w: 0.16 },
    colors: { back: '#5a6660', belly: '#c9cfc4', fin: '#b0585a', mark: '#3a443e' }, pattern: 'bars',
  },
  {
    id: 'traira', name: 'Traíra', desc: 'Predadora traiçoeira das plantas. Ataca o barulho da isca caindo, mas solta rápido!',
    min: 20, max: 60, rarity: 14, zone: 'lilies', depth: [0.3, 1.6], speed: 3.0, strength: 0.45, stamina: 7,
    window: 0.45, nibbles: [0, 1], wariness: 0.15, aggressive: true, jump: 0.12, motion: { still: 0.1, slow: 0.5, fast: 0.9, twitch: 1.8 }, likes: 'puxões na superfície', pref: { surface: 1.3, sink: 0.7 },
    a: 0.011, value: 1.1, shape: { h: 0.22, w: 0.16 },
    colors: { back: '#3e4a2c', belly: '#a7a582', fin: '#5a5a3a', mark: '#1f2618' }, pattern: 'spots',
  },
  {
    id: 'tucunare', name: 'Tucunaré', desc: 'O valentão das pedras. Salta muito e adora iscas de superfície.',
    min: 25, max: 75, rarity: 10, zone: 'rocks', depth: [0.5, 3], speed: 3.0, strength: 0.6, stamina: 10,
    window: 0.5, nibbles: [0, 2], wariness: 0.35, aggressive: true, jump: 0.35, motion: { still: 0, slow: 0.5, fast: 1.5, twitch: 1.4 }, likes: 'recolhida rápida', pref: { surface: 1.4, sink: 0.8 },
    a: 0.014, value: 1.5, shape: { h: 0.3, w: 0.15 }, ocellus: true,
    colors: { back: '#6c7a2a', belly: '#f1d66a', fin: '#d5642a', mark: '#1d2410' }, pattern: 'bars',
  },
  {
    id: 'bagre', name: 'Bagre', desc: 'Vive no fundo. Só morde iscas afundantes, e gosta delas paradas no fundo.',
    min: 30, max: 90, rarity: 10, zone: 'deep', depth: [3, 9], bottom: true, speed: 1.4, strength: 0.55, stamina: 12,
    window: 0.55, nibbles: [3, 6], wariness: 0.5, aggressive: false, jump: 0, motion: { still: 1.3, slow: 0.6, fast: 0, twitch: 0.2 }, likes: 'isca parada no fundo', pref: { surface: 0.03, sink: 1.5 },
    a: 0.01, value: 1.3, shape: { h: 0.2, w: 0.2 }, whiskers: true,
    colors: { back: '#5b544a', belly: '#cfc6b4', fin: '#4a443c', mark: '#2a2620' }, pattern: 'plain',
  },
  {
    id: 'pintado', name: 'Pintado', desc: 'Gigante pintado das águas profundas. Desconfiado e muito resistente.',
    min: 50, max: 120, rarity: 5, zone: 'deep', depth: [4, 10], bottom: true, speed: 2.0, strength: 0.82, stamina: 16,
    window: 0.45, nibbles: [2, 5], wariness: 0.6, aggressive: false, jump: 0.02, motion: { still: 1.1, slow: 0.8, fast: 0, twitch: 0.4 }, likes: 'isca parada no fundo', pref: { surface: 0, sink: 1.4 },
    a: 0.009, value: 2.4, shape: { h: 0.17, w: 0.17 }, whiskers: true,
    colors: { back: '#6d7378', belly: '#eef0ee', fin: '#5d6266', mark: '#1c1f22' }, pattern: 'spots',
  },
  {
    id: 'dourado', name: 'Dourado', desc: 'O rei do rio. Fortíssimo, acrobático e arrebenta linhas fracas.',
    min: 40, max: 100, rarity: 4, zone: 'rocks', depth: [1, 4], speed: 3.6, strength: 0.85, stamina: 14,
    window: 0.42, nibbles: [1, 3], wariness: 0.55, aggressive: false, jump: 0.6, motion: { still: 0, slow: 0.4, fast: 1.6, twitch: 1.1 }, likes: 'recolhida rápida', pref: { surface: 1.1, sink: 1.0 },
    a: 0.012, value: 3, shape: { h: 0.3, w: 0.14 },
    colors: { back: '#b8861a', belly: '#ffe9a0', fin: '#d0461c', mark: '#7a5208' }, pattern: 'stripe',
  },
  {
    id: 'pirarucu', name: 'Pirarucu Ancião', desc: 'A lenda do lago. Dizem que ninguém jamais conseguiu tirá-lo da água.',
    min: 120, max: 250, rarity: 0, legendary: true, zone: 'deep', depth: [2, 7], speed: 2.4, strength: 1.0, stamina: 35,
    window: 0.38, nibbles: [3, 7], wariness: 0.8, aggressive: false, jump: 0.25, motion: { still: 0.5, slow: 1.1, fast: 0.3, twitch: 0.7 }, likes: 'recolhida lenta', pref: { surface: 0.8, sink: 1.2 },
    a: 0.01, value: 5, shape: { h: 0.2, w: 0.17 },
    colors: { back: '#3a4038', belly: '#b9b29c', fin: '#a82a1e', mark: '#9e2a1c' }, pattern: 'scales',
  },
];

export function pickSpecies() {
  const pool = SPECIES.filter(s => !s.legendary);
  const tot = pool.reduce((a, s) => a + s.rarity, 0);
  let r = Math.random() * tot;
  for (const s of pool) { r -= s.rarity; if (r <= 0) return s; }
  return pool[0];
}

export function fishValue(fish) {
  return Math.round(5 + fish.lenCm * 0.8 * fish.sp.value);
}
