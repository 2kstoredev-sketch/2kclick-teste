// 2Kclick — cria (ou renova a senha de) um usuário da revenda K'INFOR.
// Uso: node servidor/admin.js email@kinfor.com.br "Nome" [senha]
// Sem senha, o sistema gera uma provisória e mostra na tela uma única vez.
'use strict';
const path = require('node:path');
const bd = require('./bd');
const seg = require('./seguranca');

const [email, nome, senhaInformada] = process.argv.slice(2);
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.log('Uso: node servidor/admin.js email@kinfor.com.br "Nome" [senha]');
  process.exit(1);
}
if (senhaInformada && senhaInformada.length < 8) { console.log('A senha precisa ter pelo menos 8 caracteres.'); process.exit(1); }
const db = bd.abrir(process.env.BANCO || path.join(__dirname, '..', 'dados', '2kclick.db'));
const senha = senhaInformada || seg.senhaProvisoria();
const existente = db.prepare('SELECT id, papel FROM usuarios WHERE email = ?').get(email.toLowerCase());
if (existente && existente.papel !== 'revenda') { console.log('Esse e-mail já é de um lojista. Use outro.'); process.exit(1); }
if (existente) db.prepare('UPDATE usuarios SET senha = ?, ativo = 1 WHERE id = ?').run(seg.gerarHash(senha), existente.id);
else db.prepare("INSERT INTO usuarios (nome,email,senha,papel) VALUES (?,?,?,'revenda')").run(nome || 'Revenda K\'INFOR', email.toLowerCase(), seg.gerarHash(senha));
console.log(`${existente ? 'Senha renovada' : 'Usuário da revenda criado'}: ${email.toLowerCase()}`);
if (!senhaInformada) console.log(`Senha provisória: ${senha}  (troque depois de entrar)`);
db.close();
