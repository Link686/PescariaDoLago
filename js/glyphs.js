// Ícones de botões de acordo com o tipo de controle (Switch, PlayStation, Xbox) ou teclado.
const PAD = {
  // índice padrão -> rótulo exibido (pela posição física)
  switch: { 0: 'B', 1: 'A', 2: 'Y', 3: 'X', 4: 'L', 5: 'R', 6: 'ZL', 7: 'ZR', 8: '−', 9: '+', L: 'L', R: 'R' },
  ps: { 0: '✕', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 8: 'Create', 9: 'Options', L: 'L', R: 'R' },
  xbox: { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'View', 9: 'Menu', L: 'L', R: 'R' },
};
// ação -> botão do controle / tecla
const ACTIONS = {
  cast: { pad: 7, kb: 'Espaço' },
  reel: { pad: 7, kb: 'Espaço' },
  pull: { pad: 2, kb: 'F' },
  cancel: { pad: 1, kb: 'Q' },
  swap: { pad: 3, kb: 'Tab' },
  interact: { pad: 0, kb: 'E' },
  confirm: { pad: 0, kb: 'Espaço' },
  alt: { pad: 2, kb: 'F' },
  back: { pad: 1, kb: 'E' },
  pause: { pad: 9, kb: 'Esc' },
  book: { pad: 8, kb: 'R' },
  move: { pad: 'L', kb: 'WASD' },
  camera: { pad: 'R', kb: 'Mouse' },
  rod: { pad: 'L', kb: 'WASD' },
  run: { pad: 1, kb: 'Shift' },
};

// rótulos dos botões da tela de toque
const TOUCH = { cast: '🎣', reel: '🎣', pull: 'Fisgar', cancel: '✕', swap: 'Isca', interact: '🎣', confirm: '🎣', alt: 'Fisgar', back: '✕',
  pause: '⏸', book: '📖', move: 'Analógico', camera: 'Arrastar', rod: 'Analógico', run: 'Correr' };

export function key(type, action, big = false) {
  const a = ACTIONS[action];
  if (type === 'touch') return `<span class="key kb touch${big ? ' big' : ''}">${TOUCH[action] || a.kb}</span>`;
  if (type === 'kb') return `<span class="key kb${big ? ' big' : ''}">${a.kb}</span>`;
  const t = PAD[type] ? type : 'xbox';
  const lbl = PAD[t][a.pad];
  const stick = a.pad === 'L' || a.pad === 'R';
  return `<span class="key ${t} b${a.pad}${stick ? ' stick' : ''}${big ? ' big' : ''}">${lbl}</span>`;
}

// Linha de ajuda curta: [[ação, texto], ...]
export function helpLine(type, items) {
  return items.map(([a, t]) => `<span class="hi">${key(type, a)} ${t}</span>`).join('');
}
