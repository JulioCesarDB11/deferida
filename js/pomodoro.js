// Pomodoro global: continua contando ao trocar de tela (estado salvo no aparelho).
import { html } from './util.js';
import { prefs, nomeDisc } from './dominio.js';
import { icon, toast } from './ui.js';

const K = 'deferida:pomodoro';
let st = ler() || { fase: 'foco', fimEm: null, restanteMs: null, disciplinaId: null };
let aoTerminarFoco = () => {};
let audio = null;

function ler() { try { return JSON.parse(localStorage.getItem(K)); } catch { return null; } }
function gravar() { try { localStorage.setItem(K, JSON.stringify(st)); } catch {} }

const duracao = fase => ((fase === 'foco' ? prefs()?.pomodoroFoco : prefs()?.pomodoroPausa) || (fase === 'foco' ? 25 : 5)) * 60000;
export const restante = () => (st.fimEm ? Math.max(0, st.fimEm - Date.now()) : st.restanteMs ?? duracao(st.fase));
export const rodando = () => !!st.fimEm;
export const estado = () => ({ ...st });

const mmss = ms => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

function destravarAudio() {
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch {}
}
function bip() {
  try {
    if (!audio) return;
    [0, 0.25, 0.5].forEach(t => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.0001, audio.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + t + 0.2);
      o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.22);
    });
  } catch {}
  navigator.vibrate?.([200, 100, 200]);
}

export function iniciar(disciplinaId) {
  destravarAudio();
  if (disciplinaId !== undefined && st.fase === 'foco' && !st.fimEm && st.restanteMs == null) st.disciplinaId = disciplinaId || null;
  st.fimEm = Date.now() + restante();
  st.restanteMs = null;
  gravar(); atualizar();
}
export function pausar() { st.restanteMs = restante(); st.fimEm = null; gravar(); atualizar(); }
export function zerar() { st = { fase: 'foco', fimEm: null, restanteMs: null, disciplinaId: st.disciplinaId }; gravar(); atualizar(); }
function trocarFase(auto) {
  st.fase = st.fase === 'foco' ? 'pausa' : 'foco';
  st.restanteMs = null;
  st.fimEm = auto && st.fase === 'pausa' ? Date.now() + duracao('pausa') : null;
  gravar(); atualizar();
}

function tick() {
  if (st.fimEm && Date.now() >= st.fimEm) {
    bip();
    if (st.fase === 'foco') {
      const min = prefs()?.pomodoroFoco || 25, disc = st.disciplinaId;
      trocarFase(true);
      aoTerminarFoco(disc, min);
    } else {
      trocarFase(false);
      toast('Pausa encerrada. Bora para o próximo foco!');
    }
  }
  if (st.fimEm) atualizar();
}

export function atualizar() {
  const t = mmss(restante());
  document.querySelectorAll('[data-pomo-tempo]').forEach(el => { el.textContent = t; });
  document.querySelectorAll('[data-pomo-fase]').forEach(el => { el.textContent = st.fase === 'foco' ? 'foco' : 'pausa'; el.dataset.fase = st.fase; });
  document.querySelectorAll('[data-pomo="alternar"]').forEach(b => {
    b.innerHTML = rodando() ? `${icon('pause')}<span>Pausar</span>` : `${icon('play')}<span>${st.restanteMs != null ? 'Continuar' : 'Iniciar'}</span>`;
  });
  document.title = rodando() ? `${t} · ${st.fase === 'foco' ? 'foco' : 'pausa'} · deferida.` : 'deferida.';
}

export function widget(disciplinaId) {
  return html`
    <div class="pomo">
      <div class="pomo-tempo"><span class="timer" data-pomo-tempo>${mmss(restante())}</span><span class="pomo-fase" data-pomo-fase data-fase="${st.fase}">${st.fase}</span></div>
      <div class="pomo-acoes">
        <button type="button" class="btn sm primary" data-pomo="alternar" data-disc="${disciplinaId || ''}">${rodando() ? html`${icon('pause')}<span>Pausar</span>` : html`${icon('play')}<span>${st.restanteMs != null ? 'Continuar' : 'Iniciar'}</span>`}</button>
        <button type="button" class="icon-btn" data-pomo="zerar" aria-label="Zerar pomodoro" title="Zerar">${icon('refresh')}</button>
      </div>
    </div>`;
}

export function init({ terminouFoco }) {
  aoTerminarFoco = terminouFoco;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pomo]');
    if (!b) return;
    if (b.dataset.pomo === 'alternar') rodando() ? pausar() : iniciar(b.dataset.disc);
    else if (b.dataset.pomo === 'zerar') zerar();
  });
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  atualizar();
}

export const disciplinaAtual = () => (st.disciplinaId ? nomeDisc(st.disciplinaId) : null);
