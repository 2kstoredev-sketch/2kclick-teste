// 2Kclick — validação do editor do cardápio (item, tamanhos, grupos de adicionais) e gravação de fotos.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const R = require('./regras');

const videoValido = (url, lojaId) => new RegExp(`^/fotos/${lojaId}/[A-Za-z0-9_-]+\\.(mp4|webm)$`).test(String(url));
const SELOS = ['novidade', 'recomendado', 'promocao', 'gelada', 'picante', 'vegano'];
const ICONES = ['pizza', 'copo', 'burger', 'bebida', 'camisa', 'vestido', 'tenis', 'prato', 'doce'];
// Foto enviada pela loja ou uma das fotos ilustradas que vêm com os modelos de cardápio (/assets/demo/).
const fotoValida = (url, lojaId) => url === '' || new RegExp(`^/fotos/${lojaId}/[A-Za-z0-9_-]+\\.(jpg|png|webp)$`).test(String(url)) || /^\/assets\/demo\/[a-z0-9-]+\.jpg$/.test(String(url));

// Item completo vindo do editor. Mantém id, destaque, disponibilidade e variações (roupas) do item atual.
function validarItem(loja, atual, b) {
  const nome = R.texto(b.nome, 60);
  if (nome.length < 2) R.falha('O nome do item precisa ter pelo menos 2 letras.');
  const it = { ...atual, nome, desc: R.texto(b.desc, 200) };
  if ('icone' in b) it.icone = ICONES.includes(b.icone) ? b.icone : 'prato';
  // Código do produto no sistema do lojista (PDV, ERP): vai junto em cada item do pedido para a integração.
  if ('codigo' in b) { const c = R.texto(b.codigo, 40); if (c) it.codigo = c; else delete it.codigo; }
  // Várias fotos (até 10): a primeira é a capa, usada na lista e nos destaques.
  if ('fotos' in b) {
    if (!Array.isArray(b.fotos) || b.fotos.length > 10) R.falha('No máximo 10 fotos por produto.');
    const fotos = [...new Set(b.fotos.map(String))];
    fotos.forEach(f => { if (!f || !fotoValida(f, loja.id)) R.falha('Uma das fotos é inválida. Envie de novo.'); });
    if (fotos.length) { it.fotos = fotos; it.foto = fotos[0]; } else { delete it.fotos; delete it.foto; }
  } else if ('foto' in b) {
    if (!fotoValida(b.foto, loja.id)) R.falha('Foto inválida. Envie a foto de novo.');
    if (b.foto) { it.foto = b.foto; it.fotos = [b.foto, ...(atual.fotos || []).filter(f => f !== b.foto)].slice(0, 10); } else { delete it.foto; delete it.fotos; }
  }
  // Grade de cor e tamanho com estoque (roupas, calçados). null tira a grade.
  if ('grade' in b) {
    if (b.grade) it.variacoes = validarGrade(b.grade, it.fotos || []);
    else delete it.variacoes;
  }
  if (it.variacoes) delete b.tamanhos; // produto com grade usa preço único
  const tamanhos = Array.isArray(b.tamanhos) ? b.tamanhos : [];
  if (tamanhos.length > 12) R.falha('No máximo 12 tamanhos por item.');
  if (tamanhos.length) {
    it.tamanhos = tamanhos.map((t, n) => {
      const tn = R.texto(t.nome, 40), tp = R.inteiro(t.preco, 1, 10000000);
      if (!tn) R.falha(`Dê um nome ao tamanho ${n + 1} (ex.: Média, 500 ml).`);
      if (tp === null) R.falha(`Informe o preço do tamanho "${tn}".`);
      return { nome: tn, preco: tp };
    });
    it.preco = Math.min(...it.tamanhos.map(t => t.preco));
  } else {
    delete it.tamanhos;
    if (!it.variacoes) {
      it.preco = R.inteiro(b.preco, 1, 10000000);
      if (it.preco === null) R.falha('Informe o preço do item (ou cadastre tamanhos com preço).');
    } else if ('preco' in b) {
      it.preco = R.inteiro(b.preco, 1, 10000000) ?? R.falha('Informe o preço do item.');
    }
  }
  const grupos = Array.isArray(b.grupos) ? [...new Set(b.grupos.map(String))] : [];
  grupos.forEach(g => { if (!loja.grupos[g]) R.falha('Um grupo de adicionais escolhido não existe mais. Atualize a tela.'); });
  if (grupos.length) it.grupos = grupos; else delete it.grupos;
  // Preço "De" (riscado na vitrine, com a % de desconto): precisa ser maior que o preço de agora.
  if ('precoDe' in b) {
    const de = b.precoDe === '' || b.precoDe === null || b.precoDe === 0 ? 0 : R.inteiro(b.precoDe, 1, 10000000);
    if (de === null) R.falha('Preço "De" inválido. Deixe em branco para não mostrar.');
    if (de && de <= it.preco) R.falha(`O preço "De" (riscado) precisa ser maior que o preço de agora (${R.reais(it.preco)}).`);
    if (de) it.precoDe = de; else delete it.precoDe;
  } else if (it.precoDe && it.precoDe <= it.preco) delete it.precoDe;
  // Vídeo curto do produto (enviado pela loja). '' tira o vídeo.
  if ('video' in b) { const v = String(b.video || ''); if (v && !videoValido(v, loja.id)) R.falha('Vídeo inválido. Envie o vídeo de novo.'); if (v) it.video = v; else delete it.video; }
  // Selos do produto (Novidade, Recomendado…) e "Serve N pessoas".
  if ('selos' in b) { const s = (Array.isArray(b.selos) ? b.selos : []).filter(x => SELOS.includes(x)); if (s.length) it.selos = [...new Set(s)]; else delete it.selos; }
  if ('serve' in b) { const n = b.serve === '' || b.serve === null || b.serve === 0 ? 0 : R.inteiro(b.serve, 1, 30); if (n === null) R.falha('"Serve quantas pessoas" vai de 1 a 30.'); if (n) it.serve = n; else delete it.serve; }
  return it;
}

function validarGrupo(b) {
  const nome = R.texto(b.nome, 50);
  if (nome.length < 2) R.falha('Dê um nome ao grupo (ex.: Escolha os sabores, Adicionais).');
  const opcoes = Array.isArray(b.opcoes) ? b.opcoes : [];
  if (!opcoes.length) R.falha('O grupo precisa de pelo menos uma opção.');
  if (opcoes.length > 80) R.falha('No máximo 80 opções por grupo.');
  const ops = opcoes.map((o, n) => {
    const on = R.texto(o.nome, 50), op = R.inteiro(o.preco ?? 0, 0, 10000000);
    if (!on) R.falha(`Dê um nome à opção ${n + 1}.`);
    if (op === null) R.falha(`Preço inválido na opção "${on}". Use 0 para grátis.`);
    const od = R.texto(o.desc, 120);
    return od ? { nome: on, preco: op, desc: od } : { nome: on, preco: op };
  });
  const min = R.inteiro(b.min, 0, 50), max = R.inteiro(b.max, 1, 80);
  if (min === null || max === null) R.falha('Informe o mínimo (0 = opcional) e o máximo de escolhas.');
  if (min > max) R.falha('O mínimo não pode ser maior que o máximo.');
  if (min > ops.length) R.falha('O mínimo é maior que a quantidade de opções do grupo.');
  const g = { nome, min, max: Math.min(max, ops.length), opcoes: ops };
  // Sabores de pizza (meio a meio): mostra ½ / ⅓ / ¼ e escolhe como cobra (soma, sabor mais caro ou média).
  if (b.fracao) { g.fracao = true; g.cobranca = ['maior', 'media'].includes(b.cobranca) ? b.cobranca : 'soma'; }
  return g;
}

function validarGrade(g, fotos) {
  const lista = (v, max, nome) => {
    const l = [...new Set((Array.isArray(v) ? v : []).map(x => R.texto(x, 30)).filter(Boolean))];
    if (!l.length) R.falha(`Informe pelo menos ${nome === 'cores' ? 'uma cor' : 'um tamanho'} da grade.`);
    if (l.length > max) R.falha(`No máximo ${max} ${nome} na grade.`);
    if (l.some(x => x.includes('|'))) R.falha('Não use o caractere | no nome da cor ou do tamanho.');
    return l;
  };
  const cores = lista(g.cores, 20, 'cores'), tamanhos = lista(g.tamanhos, 30, 'tamanhos');
  const estoque = {};
  for (const c of cores) for (const t of tamanhos) {
    const q = R.inteiro((g.estoque || {})[c + '|' + t] ?? 0, 0, 99999);
    if (q === null) R.falha(`Estoque inválido em ${c} ${t}. Use números inteiros (0 = esgotado).`);
    estoque[c + '|' + t] = q;
  }
  const fotoDaCor = {};
  for (const [c, f] of Object.entries(g.fotoDaCor || {})) {
    if (!cores.includes(c) || !f) continue;
    if (!fotos.includes(f)) R.falha(`A foto escolhida para a cor ${c} não está nas fotos do produto.`);
    fotoDaCor[c] = f;
  }
  return { cores, tamanhos, estoque, fotoDaCor };
}

// Move um elemento de uma lista para cima (-1) ou para baixo (+1).
function mover(lista, i, direcao) {
  const j = i + (direcao < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= lista.length) return false;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  return true;
}

// Foto enviada pelo navegador (já reduzida lá). Confere o tipo pelo conteúdo, não pelo nome.
function salvarFoto(pasta, lojaId, dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) R.falha('Envie uma foto em JPG, PNG ou WebP.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 1500 * 1024) R.falha('A foto ficou grande demais (máximo 1,5 MB). Tente outra foto.');
  const jpg = buf[0] === 0xff && buf[1] === 0xd8, png = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP';
  if (!jpg && !png && !webp) R.falha('O arquivo enviado não é uma imagem válida.');
  const ext = jpg ? 'jpg' : png ? 'png' : 'webp';
  const dir = path.join(pasta, String(lojaId));
  fs.mkdirSync(dir, { recursive: true });
  const nome = crypto.randomBytes(9).toString('base64url') + '.' + ext;
  fs.writeFileSync(path.join(dir, nome), buf);
  return `/fotos/${lojaId}/${nome}`;
}

// Vídeo enviado pelo painel (corpo binário). Confere o tipo pelo conteúdo: MP4/MOV (ftyp) ou WebM.
function salvarVideo(pasta, lojaId, buf) {
  if (!buf || buf.length < 1000) R.falha('Envie um vídeo em MP4, MOV ou WebM.');
  const mp4 = buf.slice(4, 8).toString() === 'ftyp', webm = buf.slice(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (!mp4 && !webm) R.falha('O arquivo enviado não é um vídeo MP4, MOV ou WebM.');
  const dir = path.join(pasta, String(lojaId));
  fs.mkdirSync(dir, { recursive: true });
  const nome = crypto.randomBytes(9).toString('base64url') + (webm ? '.webm' : '.mp4');
  fs.writeFileSync(path.join(dir, nome), buf);
  return `/fotos/${lojaId}/${nome}`;
}

module.exports = { SELOS, videoValido, salvarVideo, validarItem, validarGrupo, validarGrade, mover, salvarFoto, fotoValida, ICONES };
