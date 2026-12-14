// Importar plano de estudos: linhas "DATA | DISCIPLINA | TAREFA | TEMPO" viram tarefas no kanban.
// Plano em outro formato (PDF de cursinho, planilha, anotação)? A instrução gerada aqui faz o ChatGPT
// (ou outra IA) devolver o texto nesse formato.
import * as S from '../store.js';
import { html, $, uid, hoje, addDias, toISO, diffDias, inicioSemana, diaDaSemana, fmtData, fmtDataLonga, fmtMin, parseDuracao, norm, soma, DIAS_CURTOS } from '../util.js';
import { icon, tag, abrirModal, confirmar, toast } from '../ui.js';
import { disciplinas, tarefasDaSemana } from '../dominio.js';

/* ---------- Leitura do texto ---------- */

const APELIDOS = {
  constitucional: ['cf', 'const', 'constituicao'],
  previdenciario: ['prev', 'previdencia'],
  penal: ['cp', 'codigo penal'],
  'processual-penal': ['dpp', 'cpp', 'processo penal', 'proc penal'],
  'economico-consumidor': ['cdc', 'consumidor', 'economico', 'direito do consumidor'],
  civil: ['cc', 'codigo civil'],
  'processual-civil': ['dpc', 'cpc', 'processo civil', 'proc civil'],
  empresarial: ['comercial'],
  'financeiro-tributario': ['tributario', 'financeiro', 'trib', 'ctn'],
  administrativo: ['adm'],
  ambiental: ['amb'],
  internacional: ['dip', 'internacional publico', 'internacional privado'],
  'nocoes-gerais': ['humanistica', 'nocoes gerais', 'formacao humanistica', 'sociologia', 'filosofia', 'etica'],
  'direitos-humanos': ['dh', 'humanos'],
};
const GERAL = new Set(['geral', 'nenhuma', 'outros', 'outra', 'simulado', 'revisao', 'revisoes']);
const chave = s => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();

// Pares [chave, id] das disciplinas, da chave mais longa para a mais curta ("processual civil" antes de "civil").
function indiceDisciplinas() {
  const pares = [];
  for (const d of disciplinas()) {
    for (const k of [d.nome, d.nomeCompleto, d.id.replace(/-/g, ' '), ...(APELIDOS[d.id] || [])]) pares.push([chave(k), d.id]);
  }
  return pares.sort((a, b) => b[0].length - a[0].length);
}

function acharDisciplina(txt, indice) {
  const k = chave(txt);
  if (!k || GERAL.has(k)) return { id: null, ok: true };
  const semPrefixo = k.replace(/^direito (do |da |de )?/, '');
  for (const [c, id] of indice) if (k === c || semPrefixo === c) return { id, ok: true };
  for (const [c, id] of indice) if (c.length >= 4 && ` ${k} `.includes(` ${c} `)) return { id, ok: true };
  return { id: null, ok: false };
}

const DIAS_TEXTO = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

function dataValida(ano, mes, dia) {
  const d = new Date(ano, mes - 1, dia);
  return d.getFullYear() === ano && d.getMonth() === mes - 1 && d.getDate() === dia ? { data: toISO(d) } : { erro: 'data inválida' };
}

// dd/mm/aaaa, dd/mm (ano mais provável), aaaa-mm-dd ou dia da semana (próximo a partir do início).
function lerData(txt, inicio) {
  const s = norm(txt).trim();
  if (!s || /^(-+|—|sem data|qualquer dia)$/.test(s)) return { data: null };
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return dataValida(+m[1], +m[2], +m[3]);
  m = s.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (m) {
    let ano = m[3] ? +m[3] : +inicio.slice(0, 4);
    if (ano < 100) ano += 2000;
    if (!m[3] && diffDias(inicio, toISO(new Date(ano, m[2] - 1, m[1]))) < -180) ano++;
    return dataValida(ano, +m[2], +m[1]);
  }
  const dia = DIAS_TEXTO.findIndex(p => s.startsWith(p));
  if (dia >= 0) return { data: addDias(inicio, (dia - diaDaSemana(inicio) + 7) % 7) };
  return { erro: 'data não reconhecida' };
}

// "2h", "1h30", "45min", "1:30", "1,5h", "2 horas", "1 hora e 30 minutos"
function lerTempo(txt) {
  const s = norm(txt).replace(/\s+e\s+/g, '').replace(/horas?|hrs?|hs/g, 'h').replace(/minutos?|mins?/g, 'min').replace(/\s+/g, '');
  if (!s || /^-+$/.test(s)) return 0;
  const dec = s.match(/^(\d+)[,.](\d+)h$/);
  if (dec) return Math.round(parseFloat(`${dec[1]}.${dec[2]}`) * 60);
  return parseDuracao(s);
}

export function lerPlano(texto, { inicio = hoje(), repetir = 1 } = {}) {
  const indice = indiceDisciplinas();
  const itens = [], ignoradas = [];
  String(texto || '').replace(/\r/g, '').split('\n').forEach((bruta, i) => {
    const n = i + 1;
    let l = bruta.trim();
    if (!l || l.startsWith('```') || /^\|?\s*:?-{3,}/.test(l)) return;
    l = l.replace(/^[-*•·]\s+/, '');
    if (!l.includes('|')) return ignoradas.push({ n, texto: l, motivo: 'sem colunas separadas por |' });
    let partes = l.split('|').map(p => p.trim());
    // "| a | b | c |" (tabela em markdown) perde as bordas; "| Geral | …" é DATA vazia e fica.
    if (l.startsWith('|') && l.endsWith('|') && partes.length - 2 >= 3) partes = partes.slice(1, -1);
    if (chave(partes[0]) === 'data') return; // cabeçalho
    if (partes.length < 3) return ignoradas.push({ n, texto: l, motivo: 'faltam colunas' });
    const [colData, colDisc, ...resto] = partes;
    const colTempo = resto.length > 1 ? resto.pop() : '';
    let titulo = resto.join(' · ').trim();
    if (!titulo) return ignoradas.push({ n, texto: l, motivo: 'tarefa vazia' });
    const d = lerData(colData, inicio);
    if (d.erro) return ignoradas.push({ n, texto: l, motivo: `${d.erro} ("${colData}")` });
    const disc = acharDisciplina(colDisc, indice);
    const avisos = [];
    let minutos = lerTempo(colTempo);
    if (Number.isNaN(minutos)) { titulo += ` · ${colTempo}`; minutos = 0; avisos.push('tempo não reconhecido'); }
    if (!disc.ok) { titulo = `${colDisc}: ${titulo}`; avisos.push(`disciplina "${colDisc}" não reconhecida`); }
    itens.push({ n, data: d.data, disciplinaId: disc.id, titulo: titulo.slice(0, 200), minutos, avisos });
  });
  const base = itens.filter(it => it.data);
  for (let k = 1; k < repetir; k++) base.forEach(it => itens.push({ ...it, data: addDias(it.data, 7 * k) }));
  itens.sort((a, b) => (a.data ?? '9999').localeCompare(b.data ?? '9999') || a.n - b.n);
  return { itens, ignoradas };
}

/* ---------- Gravação no kanban ---------- */

const dataDaTarefa = t => (t.dia != null ? addDias(t.semana, t.dia) : null);
const assinatura = (data, discId, titulo) => `${data}|${discId || ''}|${chave(titulo)}`;

// Tarefas sem data vão para a semana do início, em "qualquer dia". Itens iguais a uma tarefa já
// concluída (mesmo dia, disciplina e texto) não são recriados ao importar de novo o mesmo plano.
// As substituídas viram lápides com o conteúdo e "substituidaPor", para o desfazer poder trazê-las de volta.
function importar(itens, { inicio, substituir, antes }) {
  const quando = it => it.data ?? inicio;
  const datas = itens.map(quando).sort();
  const ini = datas[0], fim = datas.at(-1);
  const semIni = inicioSemana(ini), semFim = inicioSemana(fim);
  const importacao = uid(), pares = [], removidas = new Set();
  if (substituir) {
    for (const t of S.lista('tarefas')) {
      if (!t.importacao || t.status === 'feito') continue;
      const dt = dataDaTarefa(t);
      if (dt ? dt >= ini && dt <= fim : t.semana >= semIni && t.semana <= semFim) {
        pares.push(['tarefas', { ...t, excluido: true, substituidaPor: importacao }]);
        removidas.add(t.id);
      }
    }
  }
  const feitas = new Set(S.lista('tarefas').filter(t => t.status === 'feito' && t.dia != null).map(t => assinatura(dataDaTarefa(t), t.disciplinaId, t.titulo)));
  const novos = itens.filter(it => !(it.data && feitas.has(assinatura(it.data, it.disciplinaId, it.titulo))));
  const proxima = new Map();
  for (const it of novos) {
    const semana = inicioSemana(quando(it));
    if (!proxima.has(semana)) {
      proxima.set(semana, Math.max(0, ...tarefasDaSemana(semana).filter(t => t.status === 'afazer' && !removidas.has(t.id)).map(t => t.ordem || 0)) + 1);
    }
    const ordem = proxima.get(semana);
    proxima.set(semana, ordem + 1);
    pares.push(['tarefas', {
      titulo: it.titulo, disciplinaId: it.disciplinaId, dia: it.data ? diaDaSemana(it.data) : null,
      minutos: it.minutos, status: 'afazer', semana, ordem, importacao,
    }]);
  }
  antes?.(semIni);
  S.salvarVarios(pares);
  return { importacao, criadas: novos.length, jaFeitas: itens.length - novos.length, substituidas: removidas.size };
}

/* ---------- Desfazer ---------- */

// Remove as tarefas criadas por uma importação (inclusive as concluídas) e devolve as que ela substituiu.
export function desfazerImportacao(importacao) {
  const todas = S.instantaneo().tarefas;
  const criadas = todas.filter(t => !t.excluido && t.importacao === importacao);
  const restaurar = todas.filter(t => t.excluido && t.substituidaPor === importacao);
  // Tarefas desta importação que outra substituiu: sem isso, desfazer a outra depois as traria de volta.
  const orfas = todas.filter(t => t.excluido && t.importacao === importacao && t.substituidaPor);
  S.salvarVarios([
    ...[...criadas, ...orfas].map(t => ['tarefas', { id: t.id, excluido: true }]),
    ...restaurar.map(({ excluido, substituidaPor, ...t }) => ['tarefas', t]),
  ]);
  return { removidas: criadas.length, restauradas: restaurar.length };
}

// Importações que ainda têm tarefas no kanban, da mais recente para a mais antiga.
function importacoes() {
  const grupos = new Map();
  for (const t of S.lista('tarefas')) {
    if (!t.importacao) continue;
    const g = grupos.get(t.importacao) || { id: t.importacao, total: 0, feitas: 0, criadoEm: Infinity, datas: [] };
    g.total++;
    if (t.status === 'feito') g.feitas++;
    g.criadoEm = Math.min(g.criadoEm, t.criadoEm || 0);
    g.datas.push(dataDaTarefa(t) ?? t.semana);
    grupos.set(t.importacao, g);
  }
  return [...grupos.values()].map(g => ({ ...g, datas: g.datas.sort() })).sort((a, b) => b.criadoEm - a.criadoEm);
}

async function confirmarDesfazer(imp) {
  const restaurar = S.instantaneo().tarefas.filter(t => t.excluido && t.substituidaPor === imp.id).length;
  const ok = await confirmar(
    `${imp.total === 1 ? 'A tarefa desse plano será removida' : `As ${imp.total} tarefas desse plano serão removidas`}${imp.feitas ? `, inclusive ${imp.feitas === 1 ? 'a já concluída' : `as ${imp.feitas} já concluídas`}` : ''}.${restaurar ? ` ${restaurar === 1 ? 'A tarefa que ele tinha substituído volta' : `As ${restaurar} tarefas que ele tinha substituído voltam`}.` : ''}`,
    { titulo: 'Desfazer esta importação?', ok: 'Desfazer', perigo: true },
  );
  return ok ? desfazerImportacao(imp.id) : null;
}

const resumoDesfeito = r => `Importação desfeita: ${r.removidas} ${r.removidas === 1 ? 'tarefa removida' : 'tarefas removidas'}${r.restauradas ? `, ${r.restauradas} ${r.restauradas === 1 ? 'restaurada' : 'restauradas'}` : ''}.`;

function blocoImportacoes(msg = '') {
  const lst = importacoes().slice(0, 10);
  if (!lst.length && !msg) return '';
  const quando = ms => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
  return html`<section class="passo">
    <span class="passo-num">${icon('refresh')}</span>
    <div class="passo-corpo">
      <b>Planos já importados</b>
      ${msg ? html`<p class="ok-linha">${icon('check')}${msg}</p>` : ''}
      ${lst.length ? html`<div class="lista importacoes">${lst.map(g => html`
        <div class="item">
          <div class="corpo">
            <div class="titulo">Importado em ${quando(g.criadoEm)}</div>
            <div class="meta"><span>${g.total} ${g.total === 1 ? 'tarefa' : 'tarefas'}${g.feitas ? ` · ${g.feitas} ${g.feitas === 1 ? 'feita' : 'feitas'}` : ''}</span><span>${g.datas[0] === g.datas.at(-1) ? fmtData(g.datas[0]) : `${fmtData(g.datas[0])} a ${fmtData(g.datas.at(-1))}`}</span></div>
          </div>
          <button type="button" class="btn sm ghost" data-desfazer="${g.id}">Desfazer</button>
        </div>`)}</div>` : ''}
    </div>
  </section>`;
}

/* ---------- Instrução para a IA ---------- */

const dmA = iso => iso.split('-').reverse().join('/');

export function instrucao(inicio) {
  const nomes = disciplinas().map(d => d.nome).join(', ');
  return `Converta o meu plano de estudos (no fim desta mensagem) em uma lista para importar num app de estudos.

Formato: uma tarefa por linha, assim:
DATA | DISCIPLINA | TAREFA | TEMPO

Regras:
1. DATA no formato dd/mm/aaaa. O plano começa em ${fmtDataLonga(inicio)} de ${inicio.slice(0, 4)} (${dmA(inicio)}). Se o plano usar dias da semana (segunda, terça…) ou "Dia 1, Dia 2…", converta para as datas reais a partir desse dia. Se uma tarefa não tiver dia definido, escreva - na DATA.
2. DISCIPLINA: use exatamente um destes nomes: ${nomes}. Se a tarefa não for de uma disciplina só (simulado completo, revisão geral, sentença, descanso…), escreva Geral.
3. TAREFA: frase curta dizendo o que fazer, com o assunto e a quantidade de questões ou páginas, se houver. Não use o caractere |.
4. TEMPO: duração como 2h, 1h30 ou 45min. Se o plano não disser, escreva -.
5. Se um dia tiver várias disciplinas ou atividades, faça uma linha para cada uma.
6. Se o plano for uma rotina semanal que se repete, escreva só a primeira semana.
7. Responda só com as linhas, dentro de um único bloco de código, sem cabeçalho e sem comentários.

Exemplo:
${dmA(inicio)} | Constitucional | Direitos fundamentais: teoria + 30 questões FGV | 2h
${dmA(inicio)} | Geral | Revisar as anotações da semana | 30min
${dmA(addDias(inicio, 1))} | Processual Civil | Tutela provisória: lei seca e súmulas | 1h30

MEU PLANO:
`;
}

async function copiar(texto, area) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    area.closest('details').open = true;
    area.select();
    if (!document.execCommand('copy')) throw new Error('copiar');
  }
}

/* ---------- Tela ---------- */

function previa(r, inicio) {
  if (!r.itens.length && !r.ignoradas.length) return '';
  const datas = r.itens.filter(i => i.data).map(i => i.data);
  const semanas = new Set(r.itens.map(i => inicioSemana(i.data ?? inicio))).size;
  const total = soma(r.itens, i => i.minutos);
  const passadas = datas.filter(d => d < hoje()).length;
  return html`<div class="previa-plano">
    ${r.itens.length ? html`
      <p><b>${r.itens.length} ${r.itens.length === 1 ? 'tarefa' : 'tarefas'}</b> em ${semanas} ${semanas === 1 ? 'semana' : 'semanas'}${datas.length ? `, de ${fmtData(datas[0])} a ${fmtData(datas.at(-1))}` : ''}${total ? ` · ${fmtMin(total)} no total` : ''}.</p>
      ${passadas ? html`<p class="aviso-linha">${passadas} com data já passada: vão aparecer como pendências das semanas anteriores.</p>` : ''}
      <div class="previa-tabela"><table>
        ${r.itens.map(it => html`<tr>
          <td class="quando">${it.data ? `${DIAS_CURTOS[diaDaSemana(it.data)]} ${fmtData(it.data)}` : 'sem dia'}</td>
          <td>${it.disciplinaId ? tag(it.disciplinaId) : html`<span class="badge neutro">Geral</span>`}</td>
          <td class="oque">${it.titulo}${it.avisos.length ? html`<small>${it.avisos.join(' · ')}</small>` : ''}</td>
          <td class="tempo">${it.minutos ? fmtMin(it.minutos) : ''}</td>
        </tr>`)}
      </table></div>` : ''}
    ${r.ignoradas.length ? html`<details class="ignoradas" ${r.itens.length ? '' : 'open'}><summary>${r.ignoradas.length} ${r.ignoradas.length === 1 ? 'linha ignorada' : 'linhas ignoradas'}</summary><ul>
      ${r.ignoradas.slice(0, 30).map(x => html`<li><b>Linha ${x.n}:</b> ${x.motivo}. <span class="muted">${x.texto.slice(0, 90)}</span></li>`)}
    </ul></details>` : ''}
  </div>`;
}

// aoImportar(segundaDaPrimeiraSemana) roda antes de gravar, para o kanban já abrir na semana certa.
export function abrirImportarPlano({ aoImportar } = {}) {
  abrirModal({
    titulo: 'Importar plano',
    largo: true,
    corpo: html`<div class="form plano">
      <section class="passo">
        <span class="passo-num">1</span>
        <div class="passo-corpo">
          <b>Deixe o plano no formato do app</b>
          <p class="muted-p">Copie a instrução, cole no ChatGPT (ou em outra IA) e, logo depois dela, cole o seu plano do jeito que estiver. A resposta já sai pronta para o passo 2.</p>
          <label class="field campo-inicio"><span>O plano começa em</span><input type="date" name="inicio" value="${hoje()}"></label>
          <div class="acoes">
            <button type="button" class="btn soft" data-copiar>${icon('copy')}Copiar instrução</button>
            <a class="btn ghost" href="https://chatgpt.com/" target="_blank" rel="noopener">Abrir o ChatGPT</a>
          </div>
          <details class="instrucao"><summary>Ver a instrução</summary><textarea name="instrucao" rows="14" readonly>${instrucao(hoje())}</textarea></details>
        </div>
      </section>
      <section class="passo">
        <span class="passo-num">2</span>
        <div class="passo-corpo">
          <b>Cole a resposta</b>
          <p class="muted-p">Uma tarefa por linha: <code>DATA | DISCIPLINA | TAREFA | TEMPO</code>. Também dá para escrever direto nesse formato.</p>
          <textarea name="texto" rows="7" aria-label="Plano no formato do app" placeholder="${dmA(hoje())} | Constitucional | Direitos fundamentais: teoria + 30 questões | 2h"></textarea>
          <label class="field campo-repetir"><span>Repetir o plano por</span><select name="repetir">${[1, 2, 3, 4, 6, 8, 12, 16].map(k => html`<option value="${k}">${k === 1 ? '1 semana (não repetir)' : `${k} semanas`}</option>`)}</select></label>
          <div data-previa></div>
          <label class="checkline"><input type="checkbox" name="substituir" checked><span>Substituir o que ainda não foi feito de planos importados antes<small>Só nas datas deste plano. Tarefas concluídas e as criadas à mão continuam.</small></span></label>
          <p class="erro-msg" data-erro hidden></p>
        </div>
      </section>
      <div data-importacoes>${blocoImportacoes()}</div>
    </div>`,
    rodape: html`<button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary" data-importar disabled>Importar</button>`,
    aoMontar: d => {
      const f = $('form', d);
      const atualizar = () => {
        const inicio = f.inicio.value || hoje();
        const r = lerPlano(f.texto.value, { inicio, repetir: +f.repetir.value });
        $('[data-previa]', d).innerHTML = previa(r, inicio);
        const b = $('[data-importar]', d);
        b.disabled = !r.itens.length;
        b.textContent = r.itens.length ? `Importar ${r.itens.length} ${r.itens.length === 1 ? 'tarefa' : 'tarefas'}` : 'Importar';
        $('[data-erro]', d).hidden = true;
      };
      f.inicio.addEventListener('change', () => { f.instrucao.value = instrucao(f.inicio.value || hoje()); atualizar(); });
      f.texto.addEventListener('input', atualizar);
      f.repetir.addEventListener('change', atualizar);
      $('[data-importacoes]', d).addEventListener('click', async e => {
        const id = e.target.closest('[data-desfazer]')?.dataset.desfazer;
        const imp = id && importacoes().find(g => g.id === id);
        if (!imp) return;
        const r = await confirmarDesfazer(imp);
        if (r) $('[data-importacoes]', d).innerHTML = blocoImportacoes(resumoDesfeito(r));
      });
      // O modal fica por cima dos avisos (toast), então o retorno da cópia aparece no próprio botão.
      const botaoCopiar = $('[data-copiar]', d);
      botaoCopiar.addEventListener('click', async () => {
        try {
          await copiar(f.instrucao.value, f.instrucao);
          botaoCopiar.innerHTML = html`${icon('check')}Copiada! Agora cole no ChatGPT`;
        } catch {
          botaoCopiar.innerHTML = html`${icon('copy')}Selecione a instrução abaixo e copie`;
        }
        setTimeout(() => { if (botaoCopiar.isConnected) botaoCopiar.innerHTML = html`${icon('copy')}Copiar instrução`; }, 4000);
      });
    },
    aoEnviar: f => {
      const inicio = f.inicio.value || hoje();
      const { itens } = lerPlano(f.texto.value, { inicio, repetir: +f.repetir.value });
      if (!itens.length) {
        const p = $('[data-erro]', f);
        p.textContent = 'Nenhuma linha no formato DATA | DISCIPLINA | TAREFA | TEMPO.';
        p.hidden = false;
        return false;
      }
      const r = importar(itens, { inicio, substituir: f.substituir.checked, antes: aoImportar });
      const extras = [r.substituidas && `${r.substituidas} pendentes antigas substituídas`, r.jaFeitas && `${r.jaFeitas} já ${r.jaFeitas === 1 ? 'estava feita' : 'estavam feitas'}`].filter(Boolean);
      toast(`${r.criadas} ${r.criadas === 1 ? 'tarefa importada' : 'tarefas importadas'}${extras.length ? ` (${extras.join(', ')})` : ''}.`, {
        acao: 'Desfazer',
        aoAcao: () => toast(resumoDesfeito(desfazerImportacao(r.importacao))),
      });
    },
  });
}
