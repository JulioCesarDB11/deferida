// Regras do app: estatísticas, revisões, simulados, ciclo e semana.
import * as S from './store.js';
import { hoje, addDias, diffDias, inicioSemana, soma, pct } from './util.js';

/* ---------- Leitura básica ---------- */
export const prova = () => S.obter('config', 'prova');
export const prefs = () => S.obter('config', 'prefs');
export const ciclo = () => S.obter('config', 'ciclo');
export const disciplinas = () => S.lista('disciplinas').sort((a, b) => a.ordem - b.ordem);
export const disc = id => S.obter('disciplinas', id);
export const corDisc = id => disc(id)?.cor || '#A1A1AA';
export const nomeDisc = id => disc(id)?.nome || 'Geral';
export const topico = id => (id ? S.obter('topicos', id) : null);
export const topicosDe = discId => S.lista('topicos').filter(t => t.disciplinaId === discId).sort((a, b) => a.ordem - b.ordem);
export const estudos = () => S.lista('estudos');

export function disciplinasPorBloco() {
  const p = prova();
  const ds = disciplinas();
  const blocos = (p?.blocos || []).map(b => ({ ...b, disciplinas: ds.filter(d => d.bloco === b.id) }));
  const soltas = ds.filter(d => !blocos.some(b => b.id === d.bloco));
  if (soltas.length) blocos.push({ id: '', nome: 'Outras', disciplinas: soltas });
  return blocos;
}

/* ---------- Contagem regressiva ---------- */
export function etapasOrdenadas() {
  return (prova()?.etapas || [])
    .map(e => ({ ...e, quando: new Date(`${e.data}T${e.hora || '00:00'}:00`) }))
    .sort((a, b) => a.quando - b.quando);
}
// Próxima etapa (a do dia continua valendo até o fim do dia)
export function proximaEtapa(agora = new Date()) {
  const e = etapasOrdenadas().find(x => x.data >= hoje()) || null;
  if (!e) return null;
  return { ...e, ms: e.quando - agora, dias: diffDias(hoje(), e.data) };
}

/* ---------- Estudos ---------- */
export function minutosPorDia() {
  const m = new Map();
  for (const e of estudos()) m.set(e.data, (m.get(e.data) || 0) + (e.minutos || 0));
  return m;
}

export function sequencia() {
  const m = minutosPorDia();
  let d = hoje();
  if (!m.get(d)) d = addDias(d, -1);
  let n = 0;
  while (m.get(d) > 0) { n++; d = addDias(d, -1); }
  return n;
}

export function recordeSequencia() {
  const dias = [...minutosPorDia().entries()].filter(([, v]) => v > 0).map(([d]) => d).sort();
  let best = 0, run = 0, prev = null;
  for (const d of dias) {
    run = prev && diffDias(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function resumo(ini, fim, filtro = () => true) {
  const es = estudos().filter(e => e.data >= ini && e.data <= fim && filtro(e));
  return {
    n: es.length,
    minutos: soma(es, e => e.minutos),
    questoes: soma(es, e => e.questoes),
    acertos: soma(es, e => e.acertos),
  };
}

export function resumoSemana(seg = inicioSemana(hoje())) {
  return resumo(seg, addDias(seg, 6));
}

export function acertoPorDisciplina(dias = 30) {
  const ini = addDias(hoje(), -(dias - 1));
  const out = new Map();
  for (const e of estudos()) {
    if (e.data < ini || !e.questoes) continue;
    const o = out.get(e.disciplinaId) || { disciplinaId: e.disciplinaId, questoes: 0, acertos: 0 };
    o.questoes += e.questoes || 0;
    o.acertos += e.acertos || 0;
    out.set(e.disciplinaId, o);
  }
  return [...out.values()].map(o => ({ ...o, pct: pct(o.acertos, o.questoes) })).sort((a, b) => b.pct - a.pct);
}

export function statsTopicos() {
  const m = new Map();
  for (const e of estudos()) {
    if (!e.topicoId) continue;
    const o = m.get(e.topicoId) || { minutos: 0, questoes: 0, acertos: 0, n: 0, ultimo: null };
    o.minutos += e.minutos || 0;
    o.questoes += e.questoes || 0;
    o.acertos += e.acertos || 0;
    o.n++;
    if (!o.ultimo || e.data > o.ultimo) o.ultimo = e.data;
    m.set(e.topicoId, o);
  }
  return m;
}

export const topicoFraco = st => !!st && st.questoes >= 10 && pct(st.acertos, st.questoes) < 60;

export function tituloEstudo(e) {
  const t = topico(e.topicoId);
  return t ? `${t.codigo}. ${t.titulo}` : e.assunto || nomeDisc(e.disciplinaId);
}

/* ---------- Revisões espaçadas ---------- */
export const revisoes = () => S.lista('revisoes');
export const revisoesDoEstudo = estudoId => revisoes().filter(r => r.estudoId === estudoId).sort((a, b) => a.numero - b.numero);
// Vencidas ou de hoje, ainda não feitas
export const revisoesPendentes = () => revisoes().filter(r => !r.feitaEm && r.dataPrevista <= hoje()).sort((a, b) => (a.dataPrevista < b.dataPrevista ? -1 : 1));

function novasRevisoes(estudo) {
  const iv = prefs()?.intervalosRevisao || [1, 7, 30];
  return iv.map((dias, i) => ['revisoes', {
    estudoId: estudo.id,
    disciplinaId: estudo.disciplinaId,
    topicoId: estudo.topicoId || null,
    assunto: estudo.assunto || '',
    numero: i + 1,
    total: iv.length,
    dias,
    dataPrevista: addDias(estudo.data, dias),
    feitaEm: null,
  }]);
}

// dados: campos do estudo. opcoes: { agendar, marcarTeoria }
export function salvarEstudo(dados, { agendar = false, marcarTeoria = false } = {}) {
  const e = S.salvar('estudos', dados);
  const pares = [];
  if (agendar && !revisoesDoEstudo(e.id).length) pares.push(...novasRevisoes(e));
  // Revisões pendentes acompanham disciplina/tópico editados
  for (const r of revisoesDoEstudo(e.id)) {
    if (r.disciplinaId !== e.disciplinaId || (r.topicoId || null) !== (e.topicoId || null) || r.assunto !== (e.assunto || '')) {
      pares.push(['revisoes', { ...r, disciplinaId: e.disciplinaId, topicoId: e.topicoId || null, assunto: e.assunto || '' }]);
    }
  }
  if (marcarTeoria && e.topicoId) {
    const t = topico(e.topicoId);
    if (t && !t.teoria) pares.push(['topicos', { ...t, teoria: true }]);
  }
  S.salvarVarios(pares);
  return e;
}

export function excluirEstudo(id) {
  S.excluirVarios([['estudos', id], ...revisoesDoEstudo(id).map(r => ['revisoes', r.id])]);
}

// Ao concluir uma revisão, as seguintes passam a contar da data em que ela foi feita.
export function concluirRevisao(id, feita = true) {
  const r = S.obter('revisoes', id);
  if (!r) return;
  const pares = [['revisoes', { ...r, feitaEm: feita ? hoje() : null }]];
  if (feita) {
    let base = { data: hoje(), dias: r.dias };
    for (const prox of revisoesDoEstudo(r.estudoId).filter(x => x.numero > r.numero && !x.feitaEm)) {
      const data = addDias(base.data, prox.dias - base.dias);
      pares.push(['revisoes', { ...prox, dataPrevista: data }]);
      base = { data, dias: prox.dias };
    }
  }
  S.salvarVarios(pares);
}

export function adiarRevisao(id, dias = 1) {
  const r = S.obter('revisoes', id);
  if (!r) return;
  const base = r.dataPrevista < hoje() ? hoje() : r.dataPrevista;
  S.salvar('revisoes', { ...r, dataPrevista: addDias(base, dias) });
}

export const tituloRevisao = r => {
  const t = topico(r.topicoId);
  return t ? `${t.codigo}. ${t.titulo}` : r.assunto || nomeDisc(r.disciplinaId);
};

/* ---------- Simulados ---------- */
export const simulados = () => S.lista('simulados').sort((a, b) => (a.data === b.data ? (a.criadoEm || 0) - (b.criadoEm || 0) : a.data < b.data ? -1 : 1));

// Mínimos proporcionais ao tamanho do simulado (num simulado completo, iguais aos do edital).
export function resultadoObjetiva(sim) {
  const p = prova();
  const totalProva = soma(p.blocos, b => b.questoes);
  const blocos = p.blocos.map(b => {
    const linhas = (sim.linhas || []).filter(l => l.blocoId === b.id);
    const questoes = soma(linhas, l => l.questoes);
    const acertos = soma(linhas, l => l.acertos);
    const minimo = questoes ? Math.ceil((b.minimo * questoes) / b.questoes) : 0;
    return { ...b, questoesSim: questoes, acertos, minimoSim: minimo, ok: questoes ? acertos >= minimo : null, falta: Math.max(0, minimo - acertos) };
  });
  const questoes = soma(blocos, b => b.questoesSim);
  const acertos = soma(blocos, b => b.acertos);
  const minimoTotal = questoes ? Math.ceil((p.minimoTotal * questoes) / totalProva) : 0;
  const falhas = blocos.filter(b => b.ok === false);
  const okTotal = acertos >= minimoTotal;
  const completo = questoes === totalProva;
  let motivo = '';
  if (!questoes) motivo = 'Sem questões lançadas';
  else if (falhas.length) motivo = falhas.map(b => `${b.nome}: faltou ${b.falta} ${b.falta === 1 ? 'acerto' : 'acertos'}`).join(' · ');
  else if (!okTotal) motivo = `Total: faltaram ${minimoTotal - acertos} acertos`;
  return {
    blocos, questoes, acertos, minimoTotal, completo,
    pct: pct(acertos, questoes),
    nota: questoes ? (acertos / questoes) * 10 : 0, // em 0–10 (no simulado completo = acertos × 0,1)
    habilitada: !!questoes && !falhas.length && okTotal,
    motivo,
  };
}

export function resultadoEscrita(sim) {
  const p = prova();
  const provas = p.escritas.map(e => {
    const nota = sim.notas?.[e.id];
    return { ...e, nota: nota == null || nota === '' ? null : Number(nota), ok: nota == null || nota === '' ? null : Number(nota) >= e.minimo };
  });
  const lancadas = provas.filter(x => x.nota != null);
  return {
    provas,
    media: lancadas.length ? soma(lancadas, x => x.nota) / lancadas.length : null,
    habilitada: lancadas.length ? lancadas.every(x => x.ok) : null,
  };
}

/* ---------- Ciclo de estudos ---------- */
// Peso de cada disciplina = questões do bloco ÷ disciplinas do bloco; multiplicado pela dificuldade (1–5).
export function pesoDisciplina(id) {
  const d = disc(id);
  const b = prova()?.blocos.find(x => x.id === d?.bloco);
  if (!b) return 1;
  return b.questoes / disciplinas().filter(x => x.bloco === b.id).length;
}

// Distribui o total em blocos de 30 min pelo maior resto, para a soma bater com o total escolhido.
export function calcularCiclo(itens, totalMin) {
  const ativos = itens.filter(i => i.incluido !== false);
  if (!ativos.length) return itens.map(i => ({ ...i, minutos: 0 }));
  const pesos = ativos.map(i => pesoDisciplina(i.disciplinaId) * (i.dificuldade || 3));
  const somaPesos = soma(pesos) || 1;
  const unidades = Math.max(ativos.length, Math.round(totalMin / 30));
  const brutos = pesos.map(w => (unidades * w) / somaPesos);
  const partes = brutos.map(b => Math.max(1, Math.floor(b)));
  let resto = unidades - soma(partes);
  const ordem = brutos.map((b, k) => [b - Math.floor(b), k]).sort((a, b) => b[0] - a[0]);
  for (let n = 0; resto > 0; n = (n + 1) % ordem.length, resto--) partes[ordem[n][1]]++;
  return itens.map(i => (i.incluido === false ? { ...i, minutos: 0 } : { ...i, minutos: partes[ativos.indexOf(i)] * 30 }));
}

export function progressoCiclo() {
  const c = ciclo();
  if (!c) return null;
  const desde = c.inicioVolta || 0;
  const feitoPor = new Map();
  for (const e of estudos()) {
    if ((e.criadoEm || 0) < desde) continue;
    feitoPor.set(e.disciplinaId, (feitoPor.get(e.disciplinaId) || 0) + (e.minutos || 0));
  }
  const itens = c.itens
    .filter(i => i.incluido !== false && i.minutos > 0 && disc(i.disciplinaId))
    .map(i => ({ ...i, feito: Math.min(i.minutos, feitoPor.get(i.disciplinaId) || 0) }));
  const n = itens.length;
  let atual = -1;
  for (let k = 0; k < n; k++) {
    const idx = ((c.cursor || 0) + k) % n;
    if (itens[idx].feito < itens[idx].minutos) { atual = idx; break; }
  }
  const total = soma(itens, i => i.minutos), feito = soma(itens, i => i.feito);
  return { volta: c.volta, itens, total, feito, atual, item: itens[atual] || null, completo: n > 0 && atual === -1 };
}

export function pularNoCiclo() {
  const c = ciclo(), p = progressoCiclo();
  if (!p || p.atual < 0) return;
  S.salvar('config', { ...c, cursor: (p.atual + 1) % p.itens.length });
}

export function fecharVolta() {
  const c = ciclo();
  S.salvar('config', { ...c, volta: (c.volta || 1) + 1, inicioVolta: Date.now(), cursor: 0 });
}

/* ---------- Semana (kanban) ---------- */
export const tarefasDaSemana = seg => S.lista('tarefas').filter(t => t.semana === seg).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
export const pendenciasAntes = seg => S.lista('tarefas').filter(t => t.semana < seg && t.status !== 'feito');

export function trazerPendencias(seg) {
  const base = Math.max(0, ...tarefasDaSemana(seg).map(t => t.ordem || 0));
  S.salvarVarios(pendenciasAntes(seg).map((t, i) => ['tarefas', { ...t, semana: seg, dia: null, ordem: base + i + 1 }]));
}

export function minutosHoje() {
  return minutosPorDia().get(hoje()) || 0;
}
