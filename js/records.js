// Persistência em localStorage: recordes por espécie, ranking dos maiores peixes e perfis (dinheiro/equipamento).
const KEY = 'pescaria-do-lago-v1';

export class Records {
  constructor() {
    try { this.data = JSON.parse(localStorage.getItem(KEY)); } catch { this.data = null; }
    if (!this.data) this.data = {};
    this.data.species ||= {};
    this.data.ranking ||= [];
    this.data.profiles ||= {};
    this.data.total ||= 0;
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* sem espaço */ } }

  profile(name) {
    const key = name.trim().toLowerCase() || 'jogador';
    const p = this.data.profiles[key] ||= { name, money: 0, rods: ['bambu'], lures: ['popper', 'colher'], rod: 'bambu', best: 0, catches: 0 };
    p.name = name;
    p.rods ||= ['bambu']; p.lures ||= ['popper', 'colher'];
    return p;
  }

  // Registra uma captura e devolve informações de recorde
  add(fish, playerName) {
    const id = fish.sp.id;
    const s = this.data.species[id] ||= { best: 0, bestKg: 0, count: 0, holder: '' };
    const prevBest = s.best;
    const speciesRecord = fish.lenCm > s.best;
    s.count++;
    if (speciesRecord) { s.best = fish.lenCm; s.bestKg = fish.weightKg; s.holder = playerName; }
    this.data.total++;
    const top = this.data.ranking[0];
    const lakeRecord = !top || fish.lenCm > top.cm;
    const entry = { name: playerName, species: fish.sp.name, id, cm: fish.lenCm, kg: +fish.weightKg.toFixed(3), date: new Date().toISOString().slice(0, 10) };
    this.data.ranking.push(entry);
    this.data.ranking.sort((a, b) => b.cm - a.cm);
    this.data.ranking = this.data.ranking.slice(0, 20);
    const rankPos = this.data.ranking.indexOf(entry); // -1 se não entrou no top 20
    this.save();
    return { speciesRecord, lakeRecord, prevBest, first: s.count === 1, rankPos };
  }
}

export function fmtWeight(kg) { return kg < 1 ? `${Math.round(kg * 1000)} g` : `${kg.toFixed(2).replace('.', ',')} kg`; }
export function fmtCm(cm) { return `${cm.toFixed(1).replace('.', ',')} cm`; }
