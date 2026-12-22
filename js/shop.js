// Catálogo da loja. Os bônus são propositalmente moderados: o equipamento ajuda,
// mas quem pesca bem ainda é o jogador.
export const RENT_SECONDS = 300; // aluguel dura 5 minutos de jogo

export const RODS = [
  {
    id: 'bambu', name: 'Vara de Bambu', desc: 'Simples e honesta. Linha arrebenta fácil com peixe grande.',
    price: 0, rent: 0, strength: 1.0, reel: 1.0, cast: 0, hold: 1.0, color: 0x9b7b3c,
  },
  {
    id: 'fibra', name: 'Vara de Fibra', desc: 'Linha 10% mais resistente, carretel um pouco mais rápido, +4 m de arremesso.',
    price: 450, rent: 70, strength: 1.1, reel: 1.08, cast: 4, hold: 0.95, color: 0x2b4f7a,
  },
  {
    id: 'carbono', name: 'Vara de Carbono', desc: 'Linha 18% mais resistente, anzol segura um pouco mais, +7 m.',
    price: 1300, rent: 190, strength: 1.18, reel: 1.14, cast: 7, hold: 0.85, color: 0x222428,
  },
  {
    id: 'mestre', name: 'Vara do Mestre', desc: 'A melhor do lago. Linha 25% mais forte. Ainda assim, um Dourado bravo arrebenta.',
    price: 3200, rent: 420, strength: 1.25, reel: 1.2, cast: 10, hold: 0.8, color: 0x8a1d1d,
  },
];

export const LURES = [
  {
    id: 'popper', name: 'Popper Vermelho', type: 'surface', desc: 'Isca de superfície básica.',
    price: 0, rent: 0, attract: 1.0, window: 1.0, sight: 1.0, color: 0xe23b2e,
  },
  {
    id: 'colher', name: 'Colher Prateada', type: 'sink', desc: 'Isca afundante básica. Alcança o fundo.',
    price: 0, rent: 0, attract: 1.0, window: 1.0, sight: 1.0, color: 0xd8dde0,
  },
  {
    id: 'helice', name: 'Hélice Barulhenta', type: 'surface', desc: 'Faz barulho na superfície: atrai predadores (+20%).',
    price: 280, rent: 45, attract: 1.2, window: 1.0, sight: 1.15, color: 0xf2c230,
  },
  {
    id: 'minhoca', name: 'Minhoca de Silicone', type: 'sink', desc: 'Peixes seguram mais tempo: janela de fisgada +15%.',
    price: 350, rent: 55, attract: 1.1, window: 1.15, sight: 1.0, color: 0xc0587a,
  },
  {
    id: 'jig', name: 'Jig de Penas', type: 'sink', desc: 'Visível de longe na água funda (+25% de alcance).',
    price: 600, rent: 90, attract: 1.15, window: 1.05, sight: 1.25, color: 0x3fa0a8,
  },
  {
    id: 'lendaria', name: 'Isca Dourada', type: 'surface', desc: 'Brilho irresistível (+30%) e janela +10%. Cara!',
    price: 2200, rent: 320, attract: 1.3, window: 1.1, sight: 1.2, color: 0xffd34a,
  },
];

export function rodById(id) { return RODS.find(r => r.id === id) || RODS[0]; }
export function lureById(id) { return LURES.find(l => l.id === id) || LURES[0]; }
