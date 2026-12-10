/* Gerador mínimo de PDF (sem dependências): texto em Helvetica, páginas A4, tabelas simples.
   KC.pdf({ titulo, subtitulo, blocos: [{ titulo, linhas: [[col, col, ...]], cabecalho: [..], larguras: [..], alinhaDireita: [idx] }] }) → Blob */
(function () {
  'use strict';
  const W = 595, H = 842, M = 40, TAM = 9, ENT = 13;
  // WinAnsi: acentos do português saem em octal; o que não existe vira "?".
  const cod = s => { let o = ''; for (const ch of String(s ?? '')) { const c = ch.codePointAt(0);
    if (ch === '\\' || ch === '(' || ch === ')') o += '\\' + ch; else if (c >= 32 && c < 127) o += ch;
    else if (c >= 160 && c <= 255) o += '\\' + c.toString(8).padStart(3, '0'); else if (c === 8211 || c === 8212) o += '-'; else if (c === 8226 || c === 183) o += '\\267'; else if (c === 8364) o += '\\200'; else o += '?'; } return o; };
  // Largura aproximada da Helvetica (média por caractere), suficiente para cortar texto longo nas colunas.
  const larg = (s, tam) => String(s ?? '').length * tam * 0.5;
  const corta = (s, max, tam) => { s = String(s ?? ''); while (s.length > 1 && larg(s, tam) > max) s = s.slice(0, -1); return s; };
  function pdf(doc) {
    const paginas = []; let cont = '', y = 0;
    const nova = () => { if (cont) paginas.push(cont); cont = ''; y = H - M; };
    const txt = (x, yy, s, tam, neg) => { cont += `BT /F${neg ? 2 : 1} ${tam} Tf ${x} ${yy} Td (${cod(s)}) Tj ET\n`; };
    const linha = (yy, cinza) => { cont += `${cinza || 0.8} G ${M} ${yy} m ${W - M} ${yy} l S 0 G\n`; };
    nova();
    txt(M, y, doc.titulo || 'Relatório', 16, true); y -= 20;
    if (doc.subtitulo) { txt(M, y, doc.subtitulo, 10); y -= 8; }
    linha(y - 4, 0.5); y -= 22;
    for (const b of doc.blocos || []) {
      if (y < M + 70) nova();
      if (b.titulo) { txt(M, y, b.titulo, 12, true); y -= 17; }
      const n = (b.cabecalho || b.linhas[0] || []).length, total = W - 2 * M;
      const ls = b.larguras || Array(n).fill(1), soma = ls.reduce((a, c) => a + c, 0), px = ls.map(l => l / soma * total);
      const x0 = i => M + px.slice(0, i).reduce((a, c) => a + c, 0);
      const desenha = (cols, neg) => { cols.forEach((c, i) => { const t = corta(c, px[i] - 6, TAM), dir = (b.alinhaDireita || []).includes(i);
        txt(dir ? x0(i) + px[i] - 4 - larg(t, TAM) : x0(i) + 2, y, t, TAM, neg); }); y -= ENT; };
      if (b.cabecalho) { desenha(b.cabecalho, true); linha(y + ENT - 10); }
      for (const l of b.linhas) { if (y < M + 20) { nova(); if (b.cabecalho) { desenha(b.cabecalho, true); linha(y + ENT - 10); } } desenha(l, false); }
      if (!b.linhas.length) { txt(M + 2, y, 'Nada no período.', TAM); y -= ENT; }
      y -= 10;
    }
    paginas.push(cont);
    const rod = (i) => `BT /F1 8 Tf ${M} 22 Td (${cod(`${doc.rodape || ''}   Página ${i + 1} de ${paginas.length}`)}) Tj ET\n`;
    // Objetos: 1 catálogo, 2 páginas, 3 e 4 fontes, depois (página, conteúdo) para cada página.
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>', null,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
    const kids = [];
    paginas.forEach((c, i) => { const flu = c + rod(i), pg = objs.length + 1; kids.push(`${pg} 0 R`);
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pg + 1} 0 R >>`);
      objs.push({ flu }); });
    objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
    let out = '%PDF-1.4\n', pos = [];
    objs.forEach((o, i) => { pos.push(out.length); const corpo = typeof o === 'string' ? o : `<< /Length ${o.flu.length} >>\nstream\n${o.flu}endstream`; out += `${i + 1} 0 obj\n${corpo}\nendobj\n`; });
    const xr = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`;
    // Tudo em ASCII (acentos viram escapes octais), então 1 caractere = 1 byte e os deslocamentos do xref batem.
    const bytes = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
    return new Blob([bytes], { type: 'application/pdf' });
  }
  if (typeof KC !== 'undefined') KC.pdf = pdf;
  if (typeof module !== 'undefined') module.exports = { pdf, cod };
})();
