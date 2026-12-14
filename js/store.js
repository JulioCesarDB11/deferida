// Dados em memória (espelho do IndexedDB). Leituras são síncronas; gravações atualizam a memória
// na hora e vão para o disco em fila.
import * as db from './db.js';
import { uid } from './util.js';

export const COLECOES = db.COLECOES;
const cache = Object.fromEntries(COLECOES.map(c => [c, new Map()]));
const ouvintes = new Set();
let mudadas = null;
let fila = Promise.resolve();
let aoAlterarLocal = () => {};
let aoErro = err => console.error(err);

export async function carregar() {
  const dados = await db.lerTudo();
  for (const c of COLECOES) cache[c] = new Map((dados[c] || []).map(r => [r.id, r]));
}

export const lista = col => [...cache[col].values()].filter(r => !r.excluido);
export const obter = (col, id) => { const r = cache[col].get(id); return r && !r.excluido ? r : null; };

export function aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
export function configurar({ alterouLocal, erro }) {
  if (alterouLocal) aoAlterarLocal = alterouLocal;
  if (erro) aoErro = erro;
}

function notificar(cols) {
  if (!mudadas) {
    mudadas = new Set();
    queueMicrotask(() => { const c = mudadas; mudadas = null; ouvintes.forEach(fn => fn(c)); });
  }
  cols.forEach(c => mudadas.add(c));
}

function persistir(itens) {
  fila = fila.then(() => db.gravar(itens)).catch(err => aoErro(new Error('Não consegui salvar no aparelho: ' + (err?.message || err))));
  return fila;
}
export const aguardarGravacao = () => fila;

// pares: [[colecao, registro], ...]  → registros salvos (com id e carimbos)
export function salvarVarios(pares) {
  if (!pares.length) return [];
  const agora = Date.now();
  const itens = pares.map(([col, rec]) => {
    const ant = rec.id ? cache[col].get(rec.id) : null;
    const novo = {
      ...rec,
      id: rec.id || uid(),
      criadoEm: rec.excluido ? undefined : rec.criadoEm ?? (ant && !ant.excluido ? ant.criadoEm : null) ?? agora,
      atualizadoEm: Math.max(agora, (ant?.atualizadoEm || 0) + 1),
    };
    if (novo.excluido) delete novo.criadoEm;
    cache[col].set(novo.id, novo);
    return { col, rec: novo };
  });
  notificar(itens.map(i => i.col));
  persistir(itens);
  aoAlterarLocal();
  return itens.map(i => i.rec);
}

export const salvar = (col, rec) => salvarVarios([[col, rec]])[0];
export const alterar = (col, id, mudancas) => salvar(col, { ...obter(col, id), ...mudancas, id });
export const excluir = (col, id) => salvar(col, { id, excluido: true });
export const excluirVarios = pares => salvarVarios(pares.map(([col, id]) => [col, { id, excluido: true }]));

// Registros iniciais (ids fixos, carimbo 1): só entram se ainda não existirem.
export function semear(pares) {
  const itens = [];
  for (const [col, rec] of pares) {
    if (cache[col].has(rec.id)) continue;
    const r = { criadoEm: 1, atualizadoEm: 1, ...rec };
    cache[col].set(r.id, r);
    itens.push({ col, rec: r });
  }
  if (itens.length) { notificar(itens.map(i => i.col)); persistir(itens); }
  return itens.length;
}

/* ---------- Mesclagem (sincronização e importação de backup) ---------- */
// Para cada registro vence o mais recente (atualizadoEm). Exclusões também são registros.
export function mesclar(remoto = {}) {
  const paraLocal = [];
  const final = {};
  let remotoDesatualizado = false;
  for (const col of COLECOES) {
    const r = new Map((remoto[col] || []).map(x => [x.id, x]));
    const l = cache[col];
    const out = [];
    for (const id of new Set([...l.keys(), ...r.keys()])) {
      const a = l.get(id), b = r.get(id);
      const vence = !a ? b : !b ? a : (b.atualizadoEm || 0) > (a.atualizadoEm || 0) ? b : a;
      out.push(vence);
      if (vence !== a) paraLocal.push({ col, rec: vence });
      if (!b || (vence !== b && (vence.atualizadoEm || 0) !== (b.atualizadoEm || 0))) remotoDesatualizado = true;
    }
    final[col] = out;
  }
  return { final, paraLocal, remotoDesatualizado };
}

// Grava registros vindos de fora sem mexer no carimbo e sem disparar nova sincronização.
export function aplicarExternos(itens) {
  if (!itens.length) return;
  for (const { col, rec } of itens) cache[col].set(rec.id, rec);
  notificar(itens.map(i => i.col));
  persistir(itens);
}

export const instantaneo = () => Object.fromEntries(COLECOES.map(c => [c, [...cache[c].values()]]));

export async function apagarTudo() {
  await fila;
  await db.limparTudo();
  for (const c of COLECOES) cache[c].clear();
}
