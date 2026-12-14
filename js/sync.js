// Sincronização com o Google Drive da própria usuária (pasta oculta do app, "appDataFolder").
// Cada aparelho guarda tudo localmente; ao sincronizar, vence a versão mais recente de cada registro.
// Baseado na sincronização do Marginália.
import { CONFIG } from './config.js';
import * as S from './store.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const ARQUIVO = 'deferida-sync.json';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const K = { conectado: 'deferida:sync:conectado', ultima: 'deferida:sync:ultima', token: 'deferida:sync:token', usuario: 'deferida:sync:usuario' };

const clientId = () => (CONFIG.googleClientId || '').trim();
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

class PrecisaLogin extends Error {}

// O token do Google vale ~1 hora e fica só nesta aba
let token = null, tokenExp = 0;
try {
  const t = JSON.parse(sessionStorage.getItem(K.token));
  if (t && t.exp > Date.now()) { token = t.token; tokenExp = t.exp; }
} catch {}
const temToken = () => !!token && tokenExp - 60000 > Date.now();
function guardarToken(t, seg) {
  token = t; tokenExp = Date.now() + (seg || 3600) * 1000;
  try { sessionStorage.setItem(K.token, JSON.stringify({ token, exp: tokenExp })); } catch {}
}
function limparToken() { token = null; tokenExp = 0; try { sessionStorage.removeItem(K.token); } catch {} }

// status: 'sem-config' | 'desligado' | 'precisa-login' | 'sincronizando' | 'ok' | 'erro'
const estado = { status: 'desligado', erro: '', ultima: lsGet(K.ultima, 0) };
const ouvintes = new Set();
function mudarStatus(status, erro = '') {
  estado.status = status; estado.erro = erro;
  ouvintes.forEach(fn => fn({ ...estado }));
}
export const status = () => ({ ...estado, configurado: !!clientId(), conectado: lsGet(K.conectado, false), usuario: lsGet(K.usuario, null) });
export const aoMudarStatus = fn => { ouvintes.add(fn); return () => ouvintes.delete(fn); };

/* ---------- Login (Google Identity Services) ---------- */
let gisP = null;
function carregarGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisP ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisP = null; reject(new Error('Não consegui carregar o login do Google. Verifique a internet.')); };
    document.head.append(s);
  });
  return gisP;
}

// Precisa ser chamado direto de um clique, senão o navegador bloqueia a janela de login.
function login(trocarConta = false) {
  if (!clientId()) return Promise.reject(new Error('Sincronização ainda não configurada (falta o ID do cliente em js/config.js).'));
  if (!window.google?.accounts?.oauth2) {
    carregarGis().catch(() => {});
    return Promise.reject(new Error('O login do Google ainda está carregando. Tente de novo em alguns segundos.'));
  }
  return new Promise((resolve, reject) => {
    const conhecido = lsGet(K.usuario, null);
    const tc = google.accounts.oauth2.initTokenClient({
      client_id: clientId(),
      scope: SCOPE,
      hint: !trocarConta && conhecido?.email ? conhecido.email : undefined,
      callback: r => {
        if (r.error) return reject(new Error(r.error_description || r.error));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return reject(new Error('É preciso permitir o acesso à pasta do app no Drive.'));
        guardarToken(r.access_token, r.expires_in);
        lsSet(K.conectado, true);
        resolve();
      },
      error_callback: e => reject(new Error(e?.type === 'popup_closed' ? 'Login cancelado.' : e?.type === 'popup_failed_to_open' ? 'O navegador bloqueou a janela de login. Permita pop-ups para este site.' : e?.message || 'Falha no login.')),
    });
    tc.requestAccessToken({ prompt: trocarConta ? 'select_account' : lsGet(K.conectado, false) ? '' : 'consent' });
  });
}

/* ---------- Google Drive ---------- */
async function api(url, opts = {}) {
  const res = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
  if (res.status === 401) { limparToken(); throw new PrecisaLogin('Login expirado.'); }
  if (!res.ok) {
    let msg = 'erro ' + res.status;
    try { msg = (await res.json()).error.message || msg; } catch {}
    throw new Error('Google Drive: ' + msg);
  }
  return res;
}

async function lerUsuario() {
  try {
    const u = (await (await api(`${API}/about?fields=user(displayName,emailAddress)`)).json()).user || {};
    lsSet(K.usuario, { nome: u.displayName || '', email: u.emailAddress || '' });
  } catch (err) { console.warn('Não consegui ler os dados da conta', err); }
}

async function acharArquivo() {
  const q = encodeURIComponent(`name='${ARQUIVO}' and trashed=false`);
  const r = await api(`${API}/files?spaces=appDataFolder&q=${q}&fields=files(id)&orderBy=modifiedTime%20desc`);
  return (await r.json()).files?.[0]?.id || null;
}

const baixar = async id => (await api(`${API}/files/${id}?alt=media`)).json();

function enviar(id, dados) {
  const body = JSON.stringify(dados);
  if (id) return api(`${UPLOAD}/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
  const b = 'deferida' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name: ARQUIVO, parents: ['appDataFolder'], mimeType: 'application/json' });
  return api(`${UPLOAD}/files?uploadType=multipart`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${b}` },
    body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`,
  });
}

/* ---------- Sincronizar ---------- */
let rodando = null, denovo = false;
export function sincronizar() {
  if (!lsGet(K.conectado, false) || !clientId()) return Promise.resolve();
  if (!temToken()) { mudarStatus('precisa-login'); return Promise.resolve(); }
  if (rodando) { denovo = true; return rodando; }
  rodando = (async () => {
    mudarStatus('sincronizando');
    try {
      await S.aguardarGravacao();
      const id = await acharArquivo();
      const remoto = id ? await baixar(id) : null;
      const r = S.mesclar(remoto?.colecoes || {});
      S.aplicarExternos(r.paraLocal);
      if (!remoto || r.remotoDesatualizado) {
        await enviar(id, { app: 'deferida', versao: 1, salvoEm: new Date().toISOString(), colecoes: r.final });
      }
      estado.ultima = Date.now();
      lsSet(K.ultima, estado.ultima);
      mudarStatus('ok');
    } catch (err) {
      if (err instanceof PrecisaLogin) mudarStatus('precisa-login');
      else { console.error(err); mudarStatus('erro', err.message || String(err)); }
    } finally {
      rodando = null;
    }
    if (denovo) { denovo = false; return sincronizar(); }
  })();
  return rodando;
}

// Chamado direto de um clique: pede login se precisar e sincroniza.
export async function conectarESincronizar(trocarConta = false) {
  if (temToken() && !trocarConta) { await sincronizar(); return true; }
  try {
    await login(trocarConta);
  } catch (err) {
    mudarStatus(lsGet(K.conectado, false) ? 'precisa-login' : 'desligado', err.message);
    return false;
  }
  await lerUsuario();
  await sincronizar();
  return true;
}

let timer = null;
export function agendar() {
  if (!lsGet(K.conectado, false) || !clientId()) return;
  clearTimeout(timer);
  timer = setTimeout(() => { timer = null; sincronizar(); }, 5000);
}

export function desconectar() {
  try { if (token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token, () => {}); } catch {}
  limparToken();
  lsSet(K.conectado, false);
  localStorage.removeItem(K.usuario);
  mudarStatus('desligado');
}

export function init() {
  if (!clientId()) { mudarStatus('sem-config'); return; }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && temToken()) sincronizar(); });
  addEventListener('online', () => { if (temToken()) sincronizar(); });
  carregarGis().catch(() => {});
  if (!lsGet(K.conectado, false)) mudarStatus('desligado');
  else if (temToken()) sincronizar();
  else mudarStatus('precisa-login');
}
