// 2Kclick — backup do banco. Automático duas vezes por dia (padrão 12h e 23h) e manual pelo painel da revenda.
// Usa "VACUUM INTO", que copia o banco com segurança mesmo com o sistema em uso.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

function criarBackup(db, pasta, motivo = 'manual') {
  fs.mkdirSync(pasta, { recursive: true });
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const nome = `2kclick-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${motivo}.db`;
  const destino = path.join(pasta, nome);
  db.prepare('VACUUM INTO ?').run(destino);
  // Confere se a cópia abre e tem as tabelas principais.
  const { DatabaseSync } = require('node:sqlite');
  const teste = new DatabaseSync(destino, { readOnly: true });
  try { teste.prepare('SELECT COUNT(*) n FROM lojas').get(); } finally { teste.close(); }
  return { nome, tamanho: fs.statSync(destino).size };
}

function listar(pasta) {
  try {
    return fs.readdirSync(pasta).filter(n => /^2kclick-[\w-]+\.db$/.test(n))
      .map(n => { const st = fs.statSync(path.join(pasta, n)); return { nome: n, tamanho: st.size, data: st.mtime.toISOString() }; })
      .sort((a, b) => b.data.localeCompare(a.data));
  } catch { return []; }
}

// Mantém os últimos "manter" backups (padrão 60 = 30 dias com 2 por dia).
function limpar(pasta, manter = 60) {
  listar(pasta).slice(manter).forEach(b => fs.unlinkSync(path.join(pasta, b.nome)));
}

// Agenda os backups nas horas informadas (ex.: [12, 23]). Confere a cada minuto.
function agendar(db, pasta, horas, log, manter) {
  let ultimo = '';
  const t = setInterval(() => {
    const d = new Date(), chave = d.toDateString() + d.getHours();
    if (horas.includes(d.getHours()) && d.getMinutes() === 0 && ultimo !== chave) {
      ultimo = chave;
      try { const b = criarBackup(db, pasta, 'auto'); limpar(pasta, manter); log(`backup automático: ${b.nome}`); }
      catch (e) { log('FALHA NO BACKUP AUTOMÁTICO: ' + e.message); }
    }
  }, 60000);
  t.unref();
  return t;
}

module.exports = { criarBackup, listar, limpar, agendar };
