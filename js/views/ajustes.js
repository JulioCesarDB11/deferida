// Ajustes: perfil, datas da prova, revisões, pomodoro, sincronização e backup.
import * as S from '../store.js';
import * as Sync from '../sync.js';
import { html, raw, $, hoje, fmtData } from '../util.js';
import { icon, confirmar, toast } from '../ui.js';
import { prova, prefs } from '../dominio.js';
import * as Tema from '../tema.js';

const OPCOES_APARENCIA = [
  ['cor', 'Cor', [['rosa', 'Rosa'], ['azul', 'Azul']]],
  ['modo', 'Tema', [['claro', 'Claro'], ['escuro', 'Escuro']]],
];

function blocoAparencia() {
  const a = Tema.aparencia();
  return html`<div class="aparencia">${OPCOES_APARENCIA.map(([campo, rotulo, opcoes]) => html`
    <div class="field"><span class="field-label">${rotulo}</span>
      <div class="seg" role="radiogroup" aria-label="${rotulo}">${opcoes.map(([v, nome]) => html`
        <label><input type="radio" name="ap-${campo}" value="${v}" data-aparencia="${campo}" ${a[campo] === v ? raw('checked') : ''}><span>${nome}</span></label>`)}
      </div>
    </div>`)}</div>`;
}

function blocoSync() {
  const st = Sync.status();
  if (!st.configurado) {
    return html`<p class="muted-p">A sincronização com o Google Drive ainda não foi ativada neste app (falta o ID do cliente do Google em <code>js/config.js</code>). Enquanto isso, tudo fica salvo neste aparelho; use o backup abaixo para levar os dados para outro.</p>`;
  }
  const ultima = st.ultima ? new Date(st.ultima).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';
  if (!st.conectado) {
    return html`<p class="muted-p">Conecte sua conta Google para ter os mesmos dados no celular e no computador. O app usa uma pasta oculta só dele no seu Drive e não enxerga seus outros arquivos.</p>
      <div class="acoes" style="margin-top:12px"><button type="button" class="btn primary" data-conectar>${icon('cloud')}Conectar Google Drive</button></div>
      ${st.erro ? html`<p class="erro-msg" style="margin-top:10px">${st.erro}</p>` : ''}`;
  }
  return html`<dl class="kv">
      <dt>Conta</dt><dd>${st.usuario?.email || 'conectada'}</dd>
      <dt>Situação</dt><dd>${{ ok: 'sincronizado', sincronizando: 'sincronizando…', 'precisa-login': 'login expirado: toque em Sincronizar', erro: 'erro', desligado: 'desligado' }[st.status] || st.status}</dd>
      <dt>Última vez</dt><dd>${ultima}</dd>
    </dl>
    ${st.erro ? html`<p class="erro-msg" style="margin-top:10px">${st.erro}</p>` : ''}
    <div class="acoes" style="margin-top:14px">
      <button type="button" class="btn primary" data-conectar>${icon('refresh')}Sincronizar agora</button>
      <button type="button" class="btn" data-trocar>Trocar conta</button>
      <button type="button" class="btn ghost" data-desconectar>Desconectar</button>
    </div>`;
}

export function render() {
  const p = prova(), pr = prefs();
  return html`
    <header class="page-head"><div><small>Preferências</small><h1>Ajustes</h1></div></header>
    <section class="card secao">
      <h2>Aparência</h2>
      <p>Vale só para este aparelho. O botão de lua/sol no menu também troca o tema.</p>
      ${blocoAparencia()}
    </section>
    <form class="card secao" data-form-ajustes>
      <h2>Você</h2>
      <div class="row">
        <label class="field"><span>Nome</span><input name="nome" value="${pr.nome}"></label>
        <label class="field"><span>Meta de horas por semana</span><input type="number" name="meta" min="1" max="100" value="${pr.metaHorasSemana}" inputmode="numeric"></label>
      </div>
      <h2 style="margin-top:22px">${p.nome}</h2>
      <p>${p.banca} · ${p.blocos.map(b => `${b.nome}: ${b.questoes} questões, mínimo ${b.minimo}`).join(' · ')} · mínimo total ${p.minimoTotal} · ${p.classificados} classificados.</p>
      <div>${p.etapas.map((e, i) => html`
        <div class="etapa-row">
          <label class="field"><span>Etapa</span><input name="etapa-nome-${i}" value="${e.nome}"></label>
          <label class="field"><span>Data</span><input type="date" name="etapa-data-${i}" value="${e.data}"></label>
          <label class="field"><span>Horário</span><input type="time" name="etapa-hora-${i}" value="${e.hora}"></label>
        </div>`)}</div>
      <h2 style="margin-top:22px">Revisões e pomodoro</h2>
      <div class="row-3">
        <label class="field"><span>Revisar após (dias)</span><input name="intervalos" value="${pr.intervalosRevisao.join(', ')}"><small>separados por vírgula</small></label>
        <label class="field"><span>Foco (min)</span><input type="number" name="foco" min="5" max="120" value="${pr.pomodoroFoco}"></label>
        <label class="field"><span>Pausa (min)</span><input type="number" name="pausa" min="1" max="60" value="${pr.pomodoroPausa}"></label>
      </div>
      <p class="erro-msg" data-erro hidden></p>
      <div class="acoes" style="margin-top:16px"><button class="btn primary">Salvar ajustes</button></div>
    </form>

    <section class="card secao">
      <h2>Sincronização</h2>
      <div data-sync>${blocoSync()}</div>
    </section>

    <section class="card secao">
      <h2>Backup</h2>
      <p>Um arquivo com todos os seus dados. Bom para guardar uma cópia ou passar para outro aparelho sem o Google Drive.</p>
      <div class="acoes">
        <button type="button" class="btn" data-exportar>${icon('download')}Baixar backup</button>
        <label class="btn">${icon('upload')}Restaurar backup<input type="file" accept="application/json,.json" data-importar hidden></label>
      </div>
      <p class="muted" style="font-size:12.5px;margin-top:10px">Restaurar junta o arquivo com o que já existe: em cada registro vale a versão mais recente.</p>
    </section>

    <section class="card secao">
      <h2>Zona de perigo</h2>
      <p>Apaga todos os dados <b>deste aparelho</b>. Se estiver conectada ao Drive, a cópia de lá continua e volta na próxima sincronização.</p>
      <button type="button" class="btn ghost" style="color:var(--bad)" data-apagar>${icon('trash')}Apagar dados deste aparelho</button>
    </section>`;
}

export function montar(page) {
  const sair = Sync.aoMudarStatus(() => {
    if (!page.isConnected) return sair();
    $('[data-sync]', page).innerHTML = blocoSync();
  });

  page.addEventListener('change', e => {
    const campo = e.target.dataset?.aparencia;
    if (campo) Tema.definir({ [campo]: e.target.value });
  });
  const sincronizarAparencia = ({ detail: a }) => {
    if (!page.isConnected) return document.removeEventListener('aparencia', sincronizarAparencia);
    for (const r of page.querySelectorAll('[data-aparencia]')) r.checked = a[r.dataset.aparencia] === r.value;
  };
  document.addEventListener('aparencia', sincronizarAparencia);

  $('[data-form-ajustes]', page).addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    const erro = msg => { const el = $('[data-erro]', f); el.textContent = msg; el.hidden = false; };
    const iv = f.intervalos.value.split(/[,;\s]+/).filter(Boolean).map(Number);
    if (!iv.length || iv.some(n => !Number.isInteger(n) || n < 1) || iv.some((n, i) => i && n <= iv[i - 1])) return erro('Os intervalos de revisão precisam ser números inteiros crescentes, como 1, 7, 30.');
    const p = prova();
    const etapas = p.etapas.map((et, i) => ({ ...et, nome: f[`etapa-nome-${i}`].value.trim() || et.nome, data: f[`etapa-data-${i}`].value || et.data, hora: f[`etapa-hora-${i}`].value || et.hora }));
    S.salvarVarios([
      ['config', { ...prefs(), nome: f.nome.value.trim() || 'Julia', metaHorasSemana: Math.max(1, +f.meta.value || 30), intervalosRevisao: iv, pomodoroFoco: Math.max(5, +f.foco.value || 25), pomodoroPausa: Math.max(1, +f.pausa.value || 5) }],
      ['config', { ...p, etapas }],
    ]);
    toast('Ajustes salvos.');
  });

  page.addEventListener('click', async e => {
    if (e.target.closest('[data-conectar]')) {
      const ok = await Sync.conectarESincronizar();
      const st = Sync.status();
      if (ok && st.status === 'ok') toast('Sincronizado com o Google Drive.');
      else if (st.erro) toast(st.erro, { erro: true });
    } else if (e.target.closest('[data-trocar]')) {
      await Sync.conectarESincronizar(true);
    } else if (e.target.closest('[data-desconectar]')) {
      if (await confirmar('Os dados continuam neste aparelho e no Drive; só para de sincronizar.', { titulo: 'Desconectar o Google Drive?', ok: 'Desconectar' })) Sync.desconectar();
    } else if (e.target.closest('[data-exportar]')) {
      exportar();
    } else if (e.target.closest('[data-apagar]')) {
      if (await confirmar('Todos os estudos, simulados, tarefas e ajustes deste aparelho serão apagados. Baixe um backup antes, se quiser.', { titulo: 'Apagar tudo deste aparelho?', ok: 'Apagar tudo', perigo: true })) {
        await S.apagarTudo();
        location.reload();
      }
    }
  });

  $('[data-importar]', page).addEventListener('change', async e => {
    const arq = e.target.files[0];
    e.target.value = '';
    if (!arq) return;
    try {
      const dados = JSON.parse(await arq.text());
      if (dados?.app !== 'deferida' || !dados.colecoes) throw new Error('Este arquivo não é um backup do deferida.');
      const r = S.mesclar(dados.colecoes);
      S.aplicarExternos(r.paraLocal);
      Sync.agendar();
      toast(r.paraLocal.length ? `Backup restaurado: ${r.paraLocal.length} registros atualizados.` : 'Nada novo nesse backup.');
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Arquivo inválido.' : err.message, { erro: true });
    }
  });
}

function exportar() {
  const dados = { app: 'deferida', versao: 1, exportadoEm: new Date().toISOString(), colecoes: S.instantaneo() };
  const url = URL.createObjectURL(new Blob([JSON.stringify(dados)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `deferida-backup-${hoje()}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Backup de ${fmtData(hoje())} baixado.`);
}
