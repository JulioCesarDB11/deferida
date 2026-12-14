// Dados iniciais: XVI Concurso para Juiz Federal Substituto do TRF5 (FGV), Edital nº 01/2026.
// Ids fixos para que dois aparelhos criem exatamente os mesmos registros.
import * as S from './store.js';
import { EDITAL_TRF5 } from './data/edital-trf5.js';
import { calcularCiclo } from './dominio.js';

export const PROVA = {
  id: 'prova',
  nome: 'TRF5 · Juiz Federal Substituto',
  sigla: 'TRF5',
  banca: 'FGV',
  etapas: [
    { id: 'objetiva', nome: 'Prova objetiva', data: '2026-12-20', hora: '13:00' },
    { id: 'escrita', nome: 'Provas escritas', data: '2027-04-04', hora: '08:00' },
  ],
  blocos: [
    { id: 'I', nome: 'Bloco I', questoes: 40, minimo: 12 },
    { id: 'II', nome: 'Bloco II', questoes: 30, minimo: 9 },
    { id: 'III', nome: 'Bloco III', questoes: 30, minimo: 9 },
  ],
  minimoTotal: 60,
  valorQuestao: 0.1,
  classificados: 300,
  escritas: [
    { id: 'discursiva', nome: 'Discursiva', minimo: 6 },
    { id: 'sentenca-civil', nome: 'Sentença civil', minimo: 6 },
    { id: 'sentenca-criminal', nome: 'Sentença criminal', minimo: 6 },
  ],
};

export const DISCIPLINAS = [
  ['constitucional', 'Constitucional', 'Direito Constitucional', 'I', '#EC4899'],
  ['previdenciario', 'Previdenciário', 'Direito Previdenciário', 'I', '#F59E0B'],
  ['penal', 'Penal', 'Direito Penal', 'I', '#EF4444'],
  ['processual-penal', 'Processual Penal', 'Direito Processual Penal', 'I', '#F97316'],
  ['economico-consumidor', 'Econômico e Consumidor', 'Direito Econômico e de Proteção ao Consumidor', 'I', '#EAB308'],
  ['civil', 'Civil', 'Direito Civil', 'II', '#8B5CF6'],
  ['processual-civil', 'Processual Civil', 'Direito Processual Civil', 'II', '#6366F1'],
  ['empresarial', 'Empresarial', 'Direito Empresarial', 'II', '#3B82F6'],
  ['financeiro-tributario', 'Financeiro e Tributário', 'Direito Financeiro e Tributário', 'II', '#0EA5E9'],
  ['administrativo', 'Administrativo', 'Direito Administrativo', 'III', '#10B981'],
  ['ambiental', 'Ambiental', 'Direito Ambiental', 'III', '#22C55E'],
  ['internacional', 'Internacional', 'Direito Internacional Público e Privado', 'III', '#14B8A6'],
  ['nocoes-gerais', 'Noções Gerais e Humanística', 'Noções Gerais de Direito e Formação Humanística', 'III', '#A855F7'],
  ['direitos-humanos', 'Direitos Humanos', 'Direitos Humanos', 'III', '#D946EF'],
].map(([id, nome, nomeCompleto, bloco, cor], i) => ({ id, nome, nomeCompleto, bloco, cor, ordem: i + 1 }));

export const PREFS = {
  id: 'prefs',
  nome: 'Julia',
  metaHorasSemana: 30,
  intervalosRevisao: [1, 7, 30],
  pomodoroFoco: 25,
  pomodoroPausa: 5,
};

export function semearTudo() {
  const pares = [
    ['config', PROVA],
    ['config', PREFS],
    ...DISCIPLINAS.map(d => ['disciplinas', d]),
  ];
  for (const [disc, itens] of Object.entries(EDITAL_TRF5)) {
    itens.forEach((t, i) => pares.push(['topicos', {
      id: `${disc}:${t.codigo}`, disciplinaId: disc, codigo: t.codigo, titulo: t.titulo,
      detalhe: t.detalhe, grupo: t.grupo || null, ordem: i + 1, teoria: false,
    }]));
  }
  S.semear(pares);
  // O ciclo depende das disciplinas já carregadas
  const itens = DISCIPLINAS.map(d => ({ disciplinaId: d.id, dificuldade: 3, incluido: true }));
  S.semear([['config', { id: 'ciclo', volta: 1, inicioVolta: 0, cursor: 0, totalMin: 30 * 60, itens: calcularCiclo(itens, 30 * 60) }]]);
}
