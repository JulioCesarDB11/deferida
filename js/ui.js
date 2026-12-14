// Componentes de interface: ícones, modal (dialog nativo), confirmação, toast e confete.
import { html, raw, $ } from './util.js';
import { disciplinasPorBloco, topicosDe, corDisc, nomeDisc } from './dominio.js';

export const icon = (nome, cls = '') => raw(`<svg class="i ${cls}" aria-hidden="true"><use href="#i-${nome}"/></svg>`);

export const tag = discId => html`<span class="tag" style="--dot:${corDisc(discId)}">${nomeDisc(discId)}</span>`;

export function opcoesDisciplinas(selecionada, { vazio = null } = {}) {
  return html`${vazio != null ? html`<option value="">${vazio}</option>` : ''}${disciplinasPorBloco().map(b => html`
    <optgroup label="${b.nome}">${b.disciplinas.map(d => html`<option value="${d.id}" ${d.id === selecionada ? 'selected' : ''}>${d.nome}</option>`)}</optgroup>`)}`;
}

export function opcoesTopicos(discId, selecionado) {
  const ts = discId ? topicosDe(discId) : [];
  return html`<option value="">${ts.length ? 'Sem tópico específico' : 'Nenhum tópico cadastrado'}</option>${ts.map(t => html`
    <option value="${t.id}" ${t.id === selecionado ? 'selected' : ''}>${t.codigo}. ${t.titulo}</option>`)}`;
}

/* ---------- Modal ---------- */
// aoEnviar(form, fechar): retorne false para manter aberto.
export function abrirModal({ titulo, corpo, rodape = '', largo = false, aoMontar, aoEnviar, aoFechar }) {
  const d = document.createElement('dialog');
  d.className = 'modal' + (largo ? ' largo' : '');
  d.innerHTML = html`
    <form class="modal-form" novalidate>
      <header class="modal-head">
        <h2>${titulo}</h2>
        <button type="button" class="icon-btn" data-fechar aria-label="Fechar">${icon('x')}</button>
      </header>
      <div class="modal-body">${corpo}</div>
      ${rodape ? html`<footer class="modal-foot">${rodape}</footer>` : ''}
    </form>`;
  document.body.append(d);
  const fechar = () => { if (d.open) d.close(); };
  d.addEventListener('close', () => { d.remove(); aoFechar?.(); });
  d.addEventListener('mousedown', e => { d._fora = e.target === d; });
  d.addEventListener('click', e => {
    if (e.target === d && d._fora) fechar();
    if (e.target.closest('[data-fechar]')) fechar();
  });
  const form = $('form', d);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!aoEnviar) return fechar();
    if ((await aoEnviar(form, fechar)) !== false) fechar();
  });
  d.showModal();
  aoMontar?.(d, fechar);
  return { el: d, fechar };
}

export function confirmar(mensagem, { titulo = 'Tem certeza?', ok = 'Confirmar', perigo = false } = {}) {
  return new Promise(resolve => {
    let resposta = false;
    abrirModal({
      titulo,
      corpo: html`<p class="muted-p">${mensagem}</p>`,
      rodape: html`<button type="button" class="btn" data-fechar>Cancelar</button><button class="btn ${perigo ? 'danger' : 'primary'}">${ok}</button>`,
      aoEnviar: () => { resposta = true; },
      aoFechar: () => resolve(resposta),
    });
  });
}

/* ---------- Toast ---------- */
export function toast(msg, { acao, aoAcao, tempo = 4000, erro = false } = {}) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.append(box); }
  const t = document.createElement('div');
  t.className = 'toast' + (erro ? ' erro' : '');
  t.setAttribute('role', 'status');
  t.innerHTML = html`<span>${msg}</span>${acao ? html`<button type="button">${acao}</button>` : ''}`;
  const sair = () => { t.classList.add('saindo'); setTimeout(() => t.remove(), 250); };
  t.querySelector('button')?.addEventListener('click', () => { aoAcao?.(); sair(); });
  box.append(t);
  setTimeout(sair, acao ? Math.max(tempo, 7000) : tempo);
}

/* ---------- Confete ---------- */
export function confete(x = innerWidth / 2, y = innerHeight / 2) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const css = getComputedStyle(document.documentElement);
  const cores = ['--accent', '--heat-2', '--heat-4', '--ink', '--accent-hover'].map(v => css.getPropertyValue(v).trim());
  for (let i = 0; i < 32; i++) {
    const p = document.createElement('i');
    const a = Math.random() * Math.PI * 2, dist = 50 + Math.random() * 110;
    p.className = 'confete';
    p.style.cssText = `left:${x}px;top:${y}px;background:${cores[i % cores.length]};--dx:${Math.cos(a) * dist}px;--dy:${Math.sin(a) * dist - 60}px;--r:${Math.random() * 720}deg`;
    p.addEventListener('animationend', () => p.remove());
    document.body.append(p);
  }
}

// Coordenadas de um evento (ou do centro de um elemento) para o confete
export function pontoDe(e, el) {
  if (e?.clientX) return [e.clientX, e.clientY];
  const r = el?.getBoundingClientRect();
  return r ? [r.left + r.width / 2, r.top + r.height / 2] : [innerWidth / 2, innerHeight / 2];
}

export const vazio = (titulo, texto, acao = '') => html`
  <div class="vazio"><strong>${titulo}</strong><p>${texto}</p>${acao}</div>`;
