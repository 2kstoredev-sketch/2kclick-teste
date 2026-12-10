// 2Kclick — banco de dados (SQLite embutido no Node.js, sem pacotes externos).
// Catálogo, áreas, cupons e grupos ficam em colunas JSON nesta fase; os pedidos têm tabela própria.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

const MIGRACOES = [
  `CREATE TABLE planos (id TEXT PRIMARY KEY, nome TEXT NOT NULL, mensal INTEGER NOT NULL);
   INSERT INTO planos VALUES ('vitrine','Vitrine',5990),('delivery','Delivery',12990),('completo','Completo',18990);
   CREATE TABLE lojas (
     id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, segmento TEXT NOT NULL,
     cor1 TEXT NOT NULL, cor2 TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'implantacao', plano TEXT NOT NULL REFERENCES planos(id),
     vencimento TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '', cidade TEXT NOT NULL DEFAULT '', aberta INTEGER NOT NULL DEFAULT 1,
     horario TEXT NOT NULL DEFAULT '', pedido_minimo INTEGER NOT NULL DEFAULT 0,
     areas TEXT NOT NULL DEFAULT '[]', cupons TEXT NOT NULL DEFAULT '[]', grupos TEXT NOT NULL DEFAULT '{}', categorias TEXT NOT NULL DEFAULT '[]',
     criado TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
   CREATE TABLE usuarios (
     id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, senha TEXT NOT NULL,
     papel TEXT NOT NULL CHECK (papel IN ('revenda','lojista')), loja_id INTEGER REFERENCES lojas(id) ON DELETE CASCADE,
     ativo INTEGER NOT NULL DEFAULT 1, criado TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
   CREATE TABLE sessoes (token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, expira TEXT NOT NULL);
   CREATE TABLE pedidos (
     id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE, numero INTEGER NOT NULL,
     token TEXT NOT NULL UNIQUE, criado TEXT NOT NULL, status TEXT NOT NULL, cliente TEXT NOT NULL, whatsapp TEXT NOT NULL,
     tipo TEXT NOT NULL, bairro TEXT NOT NULL DEFAULT '', endereco TEXT NOT NULL DEFAULT '', pagamento TEXT NOT NULL,
     itens TEXT NOT NULL, subtotal INTEGER NOT NULL, taxa INTEGER NOT NULL, desconto INTEGER NOT NULL, cupom TEXT, total INTEGER NOT NULL,
     UNIQUE (loja_id, numero));
   CREATE INDEX pedidos_loja ON pedidos (loja_id, criado);`,
  // Registro de erros: "sistema" é falha do programa (para corrigir); "uso" é engano de quem usa (com a orientação mostrada).
  `CREATE TABLE erros (
     id INTEGER PRIMARY KEY AUTOINCREMENT, nivel TEXT NOT NULL CHECK (nivel IN ('sistema','uso','tela')), origem TEXT NOT NULL,
     mensagem TEXT NOT NULL, detalhe TEXT NOT NULL DEFAULT '', usuario TEXT NOT NULL DEFAULT '', loja_id INTEGER,
     vezes INTEGER NOT NULL DEFAULT 1, primeiro TEXT NOT NULL, ultimo TEXT NOT NULL, resolvido INTEGER NOT NULL DEFAULT 0);
   CREATE INDEX erros_ultimo ON erros (ultimo);`,
  // WhatsApp: motoboys da loja, aceite do cliente para receber avisos e fila de mensagens.
  `CREATE TABLE entregadores (
     id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
     nome TEXT NOT NULL, whatsapp TEXT NOT NULL, ativo INTEGER NOT NULL DEFAULT 1,
     criado TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
   ALTER TABLE pedidos ADD COLUMN entregador_id INTEGER REFERENCES entregadores(id) ON DELETE SET NULL;
   ALTER TABLE pedidos ADD COLUMN aviso_whatsapp INTEGER NOT NULL DEFAULT 1;
   CREATE TABLE notificacoes (
     id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
     pedido_id INTEGER REFERENCES pedidos(id) ON DELETE CASCADE, para TEXT NOT NULL CHECK (para IN ('cliente','entregador')),
     numero TEXT NOT NULL, modelo TEXT NOT NULL, parametros TEXT NOT NULL, texto TEXT NOT NULL,
     situacao TEXT NOT NULL CHECK (situacao IN ('pendente','enviado','falhou','manual')), tentativas INTEGER NOT NULL DEFAULT 0,
     proxima TEXT NOT NULL, erro TEXT NOT NULL DEFAULT '', id_externo TEXT NOT NULL DEFAULT '', criado TEXT NOT NULL, enviado TEXT);
   CREATE INDEX notificacoes_fila ON notificacoes (situacao, proxima);
   CREATE INDEX notificacoes_pedido ON notificacoes (pedido_id);`,
  // Logo e capa da loja (fotos enviadas pelo painel).
  `ALTER TABLE lojas ADD COLUMN logo TEXT NOT NULL DEFAULT '';
   ALTER TABLE lojas ADD COLUMN capa TEXT NOT NULL DEFAULT '';`,
  // Caixa: quanto a loja paga ao motoboy por entrega (vazio = a taxa de entrega do pedido) e acerto do pedido com o motoboy.
  `ALTER TABLE entregadores ADD COLUMN valor_entrega INTEGER;
   ALTER TABLE pedidos ADD COLUMN acerto TEXT;`,
  // Funcionamento da loja (aceite automático, tempos, formas de pagamento, horário por dia) e previsão/motivo no pedido.
  `ALTER TABLE lojas ADD COLUMN config TEXT NOT NULL DEFAULT '{}';
   ALTER TABLE pedidos ADD COLUMN previsao TEXT;
   ALTER TABLE pedidos ADD COLUMN motivo TEXT NOT NULL DEFAULT '';
   CREATE INDEX pedidos_cliente ON pedidos (loja_id, whatsapp);`,
  // Agendamento, observação geral, CPF na nota, fidelidade e avaliação do cliente.
  `ALTER TABLE pedidos ADD COLUMN agendado TEXT;
   ALTER TABLE pedidos ADD COLUMN obs TEXT NOT NULL DEFAULT '';
   ALTER TABLE pedidos ADD COLUMN cpf TEXT NOT NULL DEFAULT '';
   ALTER TABLE pedidos ADD COLUMN fidelidade INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE pedidos ADD COLUMN nota INTEGER;
   ALTER TABLE pedidos ADD COLUMN comentario TEXT NOT NULL DEFAULT '';
   ALTER TABLE pedidos ADD COLUMN avaliado TEXT;`,
  // Sessões passam a ser guardadas só como hash: as antigas deixam de valer (é só entrar de novo).
  `DELETE FROM sessoes;`,
  // Reajuste de preços em massa: guarda o cardápio de antes para poder desfazer.
  `CREATE TABLE reajustes (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
     criado TEXT NOT NULL, descricao TEXT NOT NULL, qtd INTEGER NOT NULL, antes TEXT NOT NULL, desfeito TEXT, usuario TEXT NOT NULL DEFAULT '');
   CREATE INDEX reajustes_loja ON reajustes (loja_id, criado);`,
  // Histórico do cardápio: cópia guardada antes de cada mudança grande (e quando o lojista pede), para voltar atrás.
  `CREATE TABLE versoes (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
     criado TEXT NOT NULL, motivo TEXT NOT NULL, usuario TEXT NOT NULL DEFAULT '', itens INTEGER NOT NULL, cardapio TEXT NOT NULL);
   CREATE INDEX versoes_loja ON versoes (loja_id, id);`,
  // API de integração: chaves (só o hash), webhooks, fila de entregas e sequência de mudanças dos pedidos (cursor dos eventos).
  `CREATE TABLE chaves_api (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
     nome TEXT NOT NULL, prefixo TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, escopos TEXT NOT NULL, ips TEXT NOT NULL DEFAULT '',
     criado TEXT NOT NULL, ultimo_uso TEXT, usos INTEGER NOT NULL DEFAULT 0, revogada TEXT);
   CREATE TABLE webhooks (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
     url TEXT NOT NULL, segredo TEXT NOT NULL, eventos TEXT NOT NULL, ativo INTEGER NOT NULL DEFAULT 1, criado TEXT NOT NULL);
   CREATE TABLE entregas (id INTEGER PRIMARY KEY AUTOINCREMENT, webhook_id INTEGER NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
     loja_id INTEGER NOT NULL, evento TEXT NOT NULL, corpo TEXT NOT NULL, situacao TEXT NOT NULL CHECK (situacao IN ('pendente','enviado','falhou')),
     tentativas INTEGER NOT NULL DEFAULT 0, proxima TEXT NOT NULL, codigo INTEGER, erro TEXT NOT NULL DEFAULT '', criado TEXT NOT NULL, enviado TEXT);
   CREATE INDEX entregas_fila ON entregas (situacao, proxima);
   CREATE INDEX entregas_loja ON entregas (loja_id, id);
   ALTER TABLE pedidos ADD COLUMN seq INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE pedidos ADD COLUMN codigo_externo TEXT NOT NULL DEFAULT '';
   ALTER TABLE pedidos ADD COLUMN integrado TEXT;
   UPDATE pedidos SET seq = id;
   CREATE INDEX pedidos_seq ON pedidos (loja_id, seq);`,
  // PDV online: de onde veio o pedido (cardápio digital, balcão, WhatsApp, telefone) e quem lançou.
  `ALTER TABLE pedidos ADD COLUMN origem TEXT NOT NULL DEFAULT 'cardapio';
   ALTER TABLE pedidos ADD COLUMN usuario TEXT NOT NULL DEFAULT '';`,
  // Autoatendimento: QR Code em cada mesa/comanda. O token do QR é a única chave do cliente (dá para trocar se vazar).
  `CREATE TABLE mesas (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
     tipo TEXT NOT NULL CHECK (tipo IN ('mesa','comanda')), numero TEXT NOT NULL, token TEXT NOT NULL UNIQUE, ativa INTEGER NOT NULL DEFAULT 1,
     criado TEXT NOT NULL, UNIQUE (loja_id, tipo, numero));
   ALTER TABLE pedidos ADD COLUMN mesa_tipo TEXT NOT NULL DEFAULT '';
   ALTER TABLE pedidos ADD COLUMN mesa_numero TEXT NOT NULL DEFAULT '';`,
  // Caixa da loja (para quem usa o 2Kclick sem a 2kStore): abertura com fundo, sangrias/reforços e fechamento com o que foi contado.
  `CREATE TABLE caixas (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE, numero INTEGER NOT NULL,
     aberto_em TEXT NOT NULL, aberto_por TEXT NOT NULL DEFAULT '', fundo INTEGER NOT NULL DEFAULT 0, fechado_em TEXT, fechado_por TEXT NOT NULL DEFAULT '',
     declarado TEXT NOT NULL DEFAULT '{}', obs TEXT NOT NULL DEFAULT '', UNIQUE (loja_id, numero));
   CREATE TABLE caixa_movs (id INTEGER PRIMARY KEY AUTOINCREMENT, caixa_id INTEGER NOT NULL REFERENCES caixas(id) ON DELETE CASCADE, tipo TEXT NOT NULL CHECK (tipo IN ('sangria','reforco')),
     valor INTEGER NOT NULL, forma TEXT NOT NULL DEFAULT 'Dinheiro', motivo TEXT NOT NULL DEFAULT '', usuario TEXT NOT NULL DEFAULT '', em TEXT NOT NULL);`,
  // Social na vitrine: curtidas e salvos por aparelho, comentários (com moderação e resposta da loja) e contagem diária de vistos e compartilhados.
  `CREATE TABLE reacoes (loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE, item_id TEXT NOT NULL, cliente TEXT NOT NULL,
     tipo TEXT NOT NULL CHECK (tipo IN ('curtida','salvo')), criado TEXT NOT NULL, PRIMARY KEY (loja_id, item_id, cliente, tipo));
   CREATE INDEX reacoes_cliente ON reacoes (loja_id, cliente);
   CREATE TABLE comentarios (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE, item_id TEXT NOT NULL,
     cliente TEXT NOT NULL, nome TEXT NOT NULL, texto TEXT NOT NULL, situacao TEXT NOT NULL CHECK (situacao IN ('publicado','oculto','pendente')),
     resposta TEXT NOT NULL DEFAULT '', respondido TEXT, criado TEXT NOT NULL);
   CREATE INDEX comentarios_item ON comentarios (loja_id, item_id, situacao);
   CREATE TABLE item_eventos (loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE, item_id TEXT NOT NULL,
     tipo TEXT NOT NULL CHECK (tipo IN ('visto','compartilhado','enviado')), canal TEXT NOT NULL DEFAULT '', dia TEXT NOT NULL, qtd INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (loja_id, item_id, tipo, canal, dia));`,
  // Rastreio ao vivo: link do motoboy (token próprio), destino marcado pelo cliente e posição do motoboy.
  `ALTER TABLE pedidos ADD COLUMN entrega_token TEXT;
   ALTER TABLE pedidos ADD COLUMN destino TEXT;
   ALTER TABLE pedidos ADD COLUMN rastreio TEXT;
   CREATE UNIQUE INDEX pedidos_entrega_token ON pedidos (entrega_token) WHERE entrega_token IS NOT NULL;`,
  // 2Kagenda: profissionais, serviços com duração, agendamentos (com sinal, lembretes e avaliação) e bloqueios de horário.
  `CREATE TABLE profissionais (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE, nome TEXT NOT NULL,
     foto TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', especialidades TEXT NOT NULL DEFAULT '[]', whatsapp TEXT NOT NULL DEFAULT '', comissao INTEGER NOT NULL DEFAULT 0,
     jornada TEXT NOT NULL DEFAULT '[]', portfolio TEXT NOT NULL DEFAULT '[]', ativo INTEGER NOT NULL DEFAULT 1, ordem INTEGER NOT NULL DEFAULT 0, criado TEXT NOT NULL);
   CREATE TABLE servicos (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE, nome TEXT NOT NULL, descricao TEXT NOT NULL DEFAULT '',
     preco INTEGER NOT NULL, duracao INTEGER NOT NULL, icone TEXT NOT NULL DEFAULT '', foto TEXT NOT NULL DEFAULT '', categoria TEXT NOT NULL DEFAULT '', profissionais TEXT NOT NULL DEFAULT '[]',
     retorno_dias INTEGER NOT NULL DEFAULT 0, sinal INTEGER NOT NULL DEFAULT 0, ativo INTEGER NOT NULL DEFAULT 1, ordem INTEGER NOT NULL DEFAULT 0, criado TEXT NOT NULL);
   CREATE TABLE agendamentos (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE, numero INTEGER NOT NULL, token TEXT NOT NULL UNIQUE,
     profissional_id INTEGER REFERENCES profissionais(id) ON DELETE SET NULL, cliente TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '', servicos TEXT NOT NULL, inicio TEXT NOT NULL, fim TEXT NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('aguardando_sinal','confirmado','concluido','cancelado','faltou')), total INTEGER NOT NULL, sinal INTEGER NOT NULL DEFAULT 0, sinal_pago TEXT,
     expira TEXT, obs TEXT NOT NULL DEFAULT '', origem TEXT NOT NULL DEFAULT 'link', usuario TEXT NOT NULL DEFAULT '', criado TEXT NOT NULL, lembrete24 TEXT, lembrete2 TEXT,
     nota INTEGER, comentario TEXT NOT NULL DEFAULT '', avaliado TEXT, motivo TEXT NOT NULL DEFAULT '', UNIQUE (loja_id, numero));
   CREATE INDEX agendamentos_prof ON agendamentos (loja_id, profissional_id, inicio);
   CREATE INDEX agendamentos_status ON agendamentos (status, inicio);
   CREATE TABLE bloqueios_agenda (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE, profissional_id INTEGER REFERENCES profissionais(id) ON DELETE CASCADE,
     inicio TEXT NOT NULL, fim TEXT NOT NULL, motivo TEXT NOT NULL DEFAULT '', criado TEXT NOT NULL);`,
  // Avaliação com nota da entrega separada e resposta pública da loja.
  `ALTER TABLE pedidos ADD COLUMN nota_entrega INTEGER;
   ALTER TABLE pedidos ADD COLUMN resposta TEXT NOT NULL DEFAULT '';
   ALTER TABLE pedidos ADD COLUMN respondido TEXT;`,
  // Chamados da mesa pelo QR Code: chamar o garçom e pedir a conta (com a forma de pagamento e em quantas pessoas dividir).
  `CREATE TABLE chamados (id INTEGER PRIMARY KEY AUTOINCREMENT, loja_id INTEGER NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
     mesa_id INTEGER NOT NULL REFERENCES mesas(id) ON DELETE CASCADE, tipo TEXT NOT NULL CHECK (tipo IN ('garcom','conta')), obs TEXT NOT NULL DEFAULT '',
     pagamento TEXT NOT NULL DEFAULT '', pessoas INTEGER NOT NULL DEFAULT 1, criado TEXT NOT NULL, atendido TEXT, atendido_por TEXT NOT NULL DEFAULT '');
   CREATE INDEX chamados_loja ON chamados (loja_id, atendido);`,
  // Cashback: o que o cliente ganhou (ao concluir) e usou em cada pedido; o saldo é a diferença.
  `ALTER TABLE pedidos ADD COLUMN cashback_usado INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE pedidos ADD COLUMN cashback_ganho INTEGER NOT NULL DEFAULT 0;`
];

const JSON_LOJA = ['areas', 'cupons', 'grupos', 'categorias', 'config'];

function abrir(arquivo) {
  if (arquivo !== ':memory:') fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec('CREATE TABLE IF NOT EXISTS migracoes (versao INTEGER PRIMARY KEY)');
  const feita = db.prepare('SELECT COALESCE(MAX(versao), 0) v FROM migracoes').get().v;
  MIGRACOES.slice(feita).forEach((sql, i) => {
    db.exec('BEGIN');
    try { db.exec(sql); db.prepare('INSERT INTO migracoes VALUES (?)').run(feita + i + 1); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
  });
  return db;
}

// Converte a linha do banco no objeto usado pelas telas.
function lojaDeLinha(r) {
  if (!r) return null;
  const l = { id: r.id, slug: r.slug, nome: r.nome, segmento: r.segmento, cor1: r.cor1, cor2: r.cor2, status: r.status, plano: r.plano,
    vencimento: r.vencimento, whatsapp: r.whatsapp, cidade: r.cidade, aberta: !!r.aberta, horario: r.horario, pedidoMinimo: r.pedido_minimo, logo: r.logo || '', capa: r.capa || '' };
  JSON_LOJA.forEach(k => { l[k] = JSON.parse(r[k]); });
  return l;
}

function pedidoDeLinha(r) {
  if (!r) return null;
  return { numero: r.numero, token: r.token, criado: r.criado, status: r.status, cliente: r.cliente, whatsapp: r.whatsapp, tipo: r.tipo,
    bairro: r.bairro, endereco: r.endereco, pagamento: r.pagamento, itens: JSON.parse(r.itens), subtotal: r.subtotal, taxa: r.taxa,
    desconto: r.desconto, cupom: r.cupom, total: r.total, entregadorId: r.entregador_id ?? null, avisoWhatsapp: r.aviso_whatsapp !== 0, acerto: r.acerto || null, previsao: r.previsao || null, motivo: r.motivo || '',
    agendado: r.agendado || null, origem: r.origem || 'cardapio', mesa: r.mesa_tipo ? { tipo: r.mesa_tipo, numero: r.mesa_numero } : null, obs: r.obs || '', cpf: r.cpf || '', entregaToken: r.entrega_token || null, destino: r.destino ? JSON.parse(r.destino) : null, fidelidade: !!r.fidelidade, nota: r.nota ?? null, notaEntrega: r.nota_entrega ?? null, comentario: r.comentario || '', resposta: r.resposta || '', avaliado: r.avaliado || null };
}

// Executa fn dentro de uma transação.
function transacao(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

function inserirLoja(db, l) {
  const r = db.prepare(`INSERT INTO lojas (slug,nome,segmento,cor1,cor2,status,plano,vencimento,whatsapp,cidade,aberta,horario,pedido_minimo,areas,cupons,grupos,categorias)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(l.slug, l.nome, l.segmento, l.cor1, l.cor2, l.status, l.plano, l.vencimento, l.whatsapp || '',
    l.cidade || '', l.aberta === false ? 0 : 1, l.horario || '', l.pedidoMinimo || 0, JSON.stringify(l.areas || []), JSON.stringify(l.cupons || []),
    JSON.stringify(l.grupos || {}), JSON.stringify(l.categorias || []));
  const id = Number(r.lastInsertRowid);
  // Logo, capa e configuração (ex.: modelo de vitrine) quando a loja já nasce com eles.
  const extra = Object.fromEntries(['logo', 'capa', 'config'].filter(k => l[k]).map(k => [k, l[k]]));
  if (Object.keys(extra).length) atualizarLoja(db, id, extra);
  return id;
}

// Grava só os campos informados da loja.
const CAMPOS = { nome: 'nome', segmento: 'segmento', cor1: 'cor1', cor2: 'cor2', status: 'status', plano: 'plano', vencimento: 'vencimento',
  whatsapp: 'whatsapp', cidade: 'cidade', aberta: 'aberta', horario: 'horario', pedidoMinimo: 'pedido_minimo',
  areas: 'areas', cupons: 'cupons', grupos: 'grupos', categorias: 'categorias', logo: 'logo', capa: 'capa', config: 'config' };
function atualizarLoja(db, id, campos) {
  const chaves = Object.keys(campos).filter(k => CAMPOS[k]);
  if (!chaves.length) return;
  const valores = chaves.map(k => JSON_LOJA.includes(k) ? JSON.stringify(campos[k]) : k === 'aberta' ? (campos[k] ? 1 : 0) : campos[k]);
  db.prepare(`UPDATE lojas SET ${chaves.map(k => CAMPOS[k] + ' = ?').join(', ')} WHERE id = ?`).run(...valores, id);
}

module.exports = { abrir, lojaDeLinha, pedidoDeLinha, transacao, inserirLoja, atualizarLoja };
