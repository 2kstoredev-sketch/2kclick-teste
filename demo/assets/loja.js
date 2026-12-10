// 2Kclick — loja do cliente final: vitrine, item, sacola, finalização e acompanhamento.
'use strict';
(() => {
  // Fotos ilustradas: no servidor do 2Kclick (/demo/) vêm de /assets/demo/; aberta sozinha (arquivo ou outro servidor),
  // de assets/demo/, que aponta para a mesma pasta de imagens.
  const urlFoto = f => !f.startsWith('/assets/demo/') || location.pathname.startsWith('/demo/') ? f : f.slice(1);
  const fotoOu = i => i.foto ? `<img src="${KC.esc(urlFoto(i.foto))}" alt="" loading="lazy">` : KC.icone(i.icone);
  const { $, $$, brl, esc, icone } = KC;
  let dados = KC.carregar();
  const slug = KC.param('loja') || dados.lojas[0].slug;
  const app = $('#app');
  const loja = () => dados.lojas.find(l => l.slug === slug);

  if (!loja()) { app.innerHTML = '<div class="conteudo"><h1>Loja não encontrada</h1><p><a href="index.html">Voltar</a></p></div>'; return; }

  const L0 = loja();
  document.title = `${L0.nome} · Peça online`;
  document.body.style.setProperty('--cor1', L0.cor1);
  document.body.style.setProperty('--cor2', L0.cor2);
  $('meta[name=theme-color]').content = L0.cor1;
  const varejo = L0.categorias.some(c => c.itens.some(i => i.variacoes));

  // ---------- Sacola (guardada por loja) ----------
  const CH_SACOLA = '2kclick.sacola.' + slug;
  let sacola = [];
  try { sacola = JSON.parse(localStorage.getItem(CH_SACOLA) || '[]'); } catch (e) { sacola = []; }
  const guardarSacola = () => { try { localStorage.setItem(CH_SACOLA, JSON.stringify(sacola)); } catch (e) { /* ignora */ } };
  const totalSacola = () => sacola.reduce((s, i) => s + i.total, 0);
  const qtdSacola = () => sacola.reduce((s, i) => s + i.qtd, 0);

  const bloqueada = l => ['suspensa', 'inadimplente', 'cancelada'].includes(l.status);
  const precoMin = it => it.tamanhos ? Math.min(...it.tamanhos.map(t => t.preco)) : it.preco;
  const temEstoque = it => !it.variacoes || Object.values(it.variacoes.estoque).some(q => q > 0);

  // ---------- Vitrine ----------
  function vitrine() {
    const l = loja();
    if (bloqueada(l)) {
      app.innerHTML = `<div class="capa"></div><div class="cabeca"><div class="cartao-loja"><div class="logo-loja">${esc(KC.iniciais(l.nome))}</div>
        <div><h1>${esc(l.nome)}</h1><div class="info">Esta loja está temporariamente fora do ar. Fale com o estabelecimento pelo WhatsApp.</div></div></div></div>${KC.rodape()}`;
      return;
    }
    const menorTaxa = l.areas.length ? Math.min(...l.areas.map(a => a.taxa)) : 0;
    const cats = l.categorias.map(c => ({ ...c, itens: c.itens.filter(i => !i.oculto) })).filter(c => c.itens.length);
    const destaques = cats.flatMap(c => c.itens).filter(i => i.destaque && !i.indisponivel);
    app.innerHTML = `
      <div class="capa"${l.capa ? ` style="background:url('${esc(urlFoto(l.capa))}') center/cover"` : ''}></div>
      <div class="cabeca"><div class="cartao-loja">
        <div class="logo-loja">${l.logo ? `<img src="${esc(urlFoto(l.logo))}" alt="">` : esc(KC.iniciais(l.nome))}</div>
        <div><h1>${esc(l.nome)}</h1>
          <div class="info"><span class="${l.aberta ? 'aberto' : 'fechado'}">${l.aberta ? 'Aberto agora' : 'Fechado agora'}</span>
          <span>${esc(l.horario)}</span>
          ${varejo ? '<span>Entrega no mesmo dia</span>' : `<span>Entrega a partir de ${brl(menorTaxa)}</span>`}
          ${l.pedidoMinimo ? `<span>Pedido mínimo ${brl(l.pedidoMinimo)}</span>` : ''}</div>
        </div></div></div>
      <nav class="abas" aria-label="Categorias">${cats.map((c, n) => `<a href="#cat-${c.id}" class="${n ? '' : 'ativo'}">${esc(c.nome)}</a>`).join('')}</nav>
      <div class="conteudo">
        ${destaques.length ? `<h2 class="cat">Destaques</h2><div class="destaques">${destaques.map(i => `
          <button class="destaque" data-item="${i.id}"><div class="foto">${fotoOu(i)}</div><div class="t">${esc(i.nome)}<br><span class="preco">${i.tamanhos ? '<small>a partir de</small> ' : ''}${brl(precoMin(i))}</span></div></button>`).join('')}</div>` : ''}
        ${cats.map(c => `<section id="cat-${c.id}"><h2 class="cat">${esc(c.nome)}</h2><div class="itens">${c.itens.map(i => {
          const indisp = i.indisponivel || !temEstoque(i);
          return `<button class="item ${indisp ? 'indisp' : ''}" data-item="${i.id}" ${indisp ? 'aria-disabled="true"' : ''}>
            <div class="foto">${fotoOu(i)}</div>
            <div><h3>${esc(i.nome)}</h3><p>${esc(i.desc || '')}</p>
            <span class="preco">${indisp ? 'Indisponível no momento' : `${i.tamanhos ? '<small>a partir de</small> ' : ''}${brl(precoMin(i))}`}</span></div></button>`;
        }).join('')}</div></section>`).join('')}
      </div>
      ${KC.rodape()}
      <div id="barraSacola"></div>`;
    $$('[data-item]').forEach(b => b.addEventListener('click', () => {
      const it = acharItem(b.dataset.item);
      if (!it || it.indisponivel || !temEstoque(it)) { KC.aviso('Este item está indisponível agora.'); return; }
      abrirItem(it);
    }));
    // Aba ativa conforme a rolagem
    const abas = $$('.abas a');
    const obs = new IntersectionObserver(ents => ents.forEach(e => {
      if (e.isIntersecting) abas.forEach(a => a.classList.toggle('ativo', a.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-40% 0px -55% 0px' });
    $$('section[id^=cat-]').forEach(s => obs.observe(s));
    barraSacola();
    // Link direto de um produto: loja.html?loja=x&item=i1
    const direto = KC.param('item');
    if (direto) { const it = acharItem(direto); if (it && !it.indisponivel) abrirItem(it); }
  }

  const acharItem = id => loja().categorias.flatMap(c => c.itens).find(i => i.id === id);

  function barraSacola() {
    const b = $('#barraSacola');
    if (!b) return;
    if (!sacola.length) { b.innerHTML = ''; return; }
    b.innerHTML = `<button class="btn-loja sacola" id="abrirSacola">${icone('sacola')}<span>Ver sacola · ${qtdSacola()} ${qtdSacola() > 1 ? 'itens' : 'item'}</span><span>${brl(totalSacola())}</span></button>`;
    $('#abrirSacola').onclick = abrirSacola;
  }

  // ---------- Janela do item ----------
  function abrirItem(it) {
    const l = loja();
    const st = { tam: 0, sel: {}, qtd: 1, cor: null, tamV: null };
    (it.grupos || []).forEach(g => { st.sel[g] = []; });
    if (it.variacoes) st.cor = it.variacoes.cores.find(c => it.variacoes.tamanhos.some(t => (it.variacoes.estoque[c + '|' + t] || 0) > 0));

    KC.janela(`<div class="foto foto-g">${fotoOu(it)}</div><div class="corpo"><h2>${esc(it.nome)}</h2><p style="color:#6b6e80;margin:0 0 10px">${esc(it.desc || '')}</p><div id="opcoes"></div>
      <label class="campo-l" style="margin-top:12px">Alguma observação?<textarea id="obs" rows="2" maxlength="140" placeholder="Ex.: sem cebola, bem passado"></textarea></label></div>
      <div class="pe-janela"><div class="qtd"><button type="button" id="menos" aria-label="Diminuir">−</button><span id="qtd">1</span><button type="button" id="mais" aria-label="Aumentar">+</button></div>
      <button class="btn-loja" id="adicionar"><span>Adicionar</span><span id="valor"></span></button></div>`, (j, fechar) => {
      const estoqueDe = () => it.variacoes && st.cor && st.tamV ? (it.variacoes.estoque[st.cor + '|' + st.tamV] || 0) : Infinity;
      const precoUnit = () => {
        const base = it.tamanhos ? it.tamanhos[st.tam].preco : it.preco;
        return base + Object.entries(st.sel).reduce((s, [g, arr]) => s + arr.reduce((x, n) => x + l.grupos[g].opcoes[n].preco, 0), 0);
      };
      const pendencias = () => {
        const p = (it.grupos || []).filter(g => st.sel[g].length < l.grupos[g].min).map(g => l.grupos[g].nome);
        if (it.variacoes && !st.tamV) p.push('Tamanho');
        return p;
      };
      const desenhar = () => {
        let h = '';
        if (it.tamanhos) h += `<div class="grupo"><h4>Tamanho <span class="obrig ok">Obrigatório</span></h4><div class="chips">${it.tamanhos.map((t, n) => `<button type="button" class="chip ${n === st.tam ? 'sel' : ''}" data-tam="${n}">${esc(t.nome)} · ${brl(t.preco)}</button>`).join('')}</div></div>`;
        if (it.variacoes) {
          const v = it.variacoes;
          h += `<div class="grupo"><h4>Cor</h4><div class="chips">${v.cores.map(c => {
            const tem = v.tamanhos.some(t => (v.estoque[c + '|' + t] || 0) > 0);
            return `<button type="button" class="chip ${c === st.cor ? 'sel' : ''}" data-cor="${esc(c)}" ${tem ? '' : 'disabled'}>${esc(c)}</button>`;
          }).join('')}</div></div>`;
          h += `<div class="grupo"><h4>Tamanho <span class="obrig ${st.tamV ? 'ok' : ''}">Obrigatório</span></h4><div class="chips">${v.tamanhos.map(t => {
            const q = v.estoque[st.cor + '|' + t] || 0;
            return `<button type="button" class="chip ${t === st.tamV ? 'sel' : ''}" data-tamv="${esc(t)}" ${q > 0 ? '' : 'disabled'} title="${q > 0 ? q + ' em estoque' : 'Esgotado'}">${esc(t)}</button>`;
          }).join('')}</div>${st.tamV ? `<p style="font-size:13px;color:#6b6e80;margin:8px 0 0">${estoqueDe() <= 2 ? `Só ${estoqueDe()} em estoque` : 'Em estoque'}</p>` : ''}</div>`;
        }
        (it.grupos || []).forEach(g => {
          const G = l.grupos[g], n = st.sel[g].length, ok = n >= G.min;
          h += `<div class="grupo"><h4><span>${esc(G.nome)}${G.min ? `<span class="obrig ${ok ? 'ok' : ''}">Obrigatório</span>` : ''}</span><small>${n}/${G.max}${G.min ? '' : ' · opcional'}</small></h4>
            ${G.opcoes.map((o, k) => {
              const marcado = st.sel[g].includes(k), cheio = !marcado && n >= G.max && G.max > 1;
              return `<label class="opcao"><span>${esc(o.nome)}${o.preco ? ` <b>+ ${brl(o.preco)}</b>` : ''}</span>
                <input type="${G.max === 1 ? 'radio' : 'checkbox'}" name="g-${g}" data-g="${g}" data-k="${k}" ${marcado ? 'checked' : ''} ${cheio ? 'disabled' : ''}></label>`;
            }).join('')}</div>`;
        });
        $('#opcoes', j).innerHTML = h;
        $('#qtd', j).textContent = st.qtd;
        const pend = pendencias();
        $('#valor', j).textContent = brl(precoUnit() * st.qtd);
        $('#adicionar', j).disabled = pend.length > 0 || !l.aberta;
        $('#adicionar span', j).textContent = !l.aberta ? 'Loja fechada' : pend.length ? 'Escolha: ' + pend[0] : 'Adicionar';
      };
      j.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.tam) { st.tam = +b.dataset.tam; desenhar(); }
        if (b.dataset.cor) { st.cor = b.dataset.cor; st.tamV = null; st.qtd = 1; desenhar(); }
        if (b.dataset.tamv) { st.tamV = b.dataset.tamv; st.qtd = Math.min(st.qtd, estoqueDe()); desenhar(); }
      });
      j.addEventListener('change', e => {
        const i = e.target;
        if (!i.dataset.g) return;
        const g = i.dataset.g, k = +i.dataset.k, G = l.grupos[g];
        if (G.max === 1) st.sel[g] = [k];
        else st.sel[g] = i.checked ? [...st.sel[g], k].slice(0, G.max) : st.sel[g].filter(x => x !== k);
        desenhar();
      });
      $('#menos', j).onclick = () => { st.qtd = Math.max(1, st.qtd - 1); desenhar(); };
      $('#mais', j).onclick = () => {
        if (st.qtd + 1 > estoqueDe()) { KC.aviso('Não há mais unidades em estoque.'); return; }
        st.qtd++; desenhar();
      };
      $('#adicionar', j).onclick = () => {
        const partes = [];
        if (it.tamanhos) partes.push(it.tamanhos[st.tam].nome);
        if (it.variacoes) partes.push(st.cor, 'Tam. ' + st.tamV);
        Object.entries(st.sel).forEach(([g, arr]) => { if (arr.length) partes.push(arr.map(n => l.grupos[g].opcoes[n].nome).join(' / ')); });
        const obs = $('#obs', j).value.trim();
        if (obs) partes.push('Obs.: ' + obs);
        sacola.push({ id: it.id, nome: it.nome, qtd: st.qtd, unit: precoUnit(), total: precoUnit() * st.qtd, detalhe: partes.join(' · '), variacao: it.variacoes ? st.cor + '|' + st.tamV : null });
        guardarSacola(); barraSacola(); fechar();
        KC.aviso(`${it.nome} foi para a sacola.`);
      };
      desenhar();
    });
  }

  // ---------- Sacola e finalização ----------
  function abrirSacola() {
    const l = loja();
    const st = { tipo: l.areas.length ? 'entrega' : 'retirada', bairro: '', fora: false, pag: 'Pix', troco: '', cupom: null };
    let cliente = {};
    try { cliente = JSON.parse(localStorage.getItem('2kclick.cliente') || '{}'); } catch (e) { cliente = {}; }
    st.end = cliente.end || '';

    KC.janela(`<div class="corpo"><h2>Sua sacola</h2><div id="lista"></div>
      <div class="seg" role="tablist"><button type="button" data-tipo="entrega">Entrega</button><button type="button" data-tipo="retirada">Retirar na loja</button></div>
      <div id="endereco"></div>
      <label class="campo-l">Seu nome<input id="nome" autocomplete="name" value="${esc(cliente.nome || '')}"></label>
      <label class="campo-l">WhatsApp<input id="zap" inputmode="tel" autocomplete="tel" placeholder="(85) 9 9999-9999" value="${esc(cliente.zap || '')}"></label>
      <label class="campo-l">Pagamento<select id="pag"><option>Pix</option><option>Cartão na entrega</option><option>Dinheiro</option></select></label>
      <label class="campo-l oculto" id="campoTroco">Troco para quanto?<input id="troco" inputmode="decimal" placeholder="Ex.: 100"></label>
      <div class="linha" style="gap:8px;margin-bottom:10px;flex-wrap:nowrap"><input id="cupom" placeholder="Cupom de desconto" style="flex:1;min-width:0;border:1px solid #d6d7e0;border-radius:10px;padding:10px 12px"><button type="button" class="btn-loja btn-sec" id="aplicar">Aplicar</button></div>
      <div id="resumo"></div><div id="alertas"></div></div>
      <div class="pe-janela"><button class="btn-loja" id="finalizar"><span>Fazer pedido</span><span id="totalF"></span></button></div>`, (j, fechar) => {
      const calc = () => {
        const sub = totalSacola();
        let taxa = 0;
        if (st.tipo === 'entrega' && st.bairro) taxa = (l.areas.find(a => a.bairro === st.bairro) || { taxa: 0 }).taxa;
        let desc = 0;
        if (st.cupom && st.cupom.tipo === 'pct') desc = Math.round(sub * st.cupom.valor / 100);
        if (st.cupom && st.cupom.tipo === 'frete') desc = taxa;
        return { sub, taxa, desc, total: sub + taxa - desc };
      };
      const desenhar = () => {
        $('#lista', j).innerHTML = sacola.length ? sacola.map((s, n) => `<div class="resumo" style="align-items:flex-start;border-bottom:1px dashed #ececf2;padding:8px 0">
          <span><b>${s.qtd}× ${esc(s.nome)}</b><br><small style="color:#6b6e80">${esc(s.detalhe)}</small></span>
          <span style="text-align:right;white-space:nowrap">${brl(s.total)}<br><button type="button" data-tirar="${n}" style="border:0;background:none;color:#c0263f;font-size:13px;padding:4px 0">Remover</button></span></div>`).join('') : '<p>Sua sacola está vazia.</p>';
        $$('[data-tipo]', j).forEach(b => b.classList.toggle('sel', b.dataset.tipo === st.tipo));
        $('#endereco', j).innerHTML = st.tipo === 'entrega' ? `
          <label class="campo-l">Bairro<select id="bairro"><option value="">Escolha o bairro</option>${l.areas.map(a => `<option ${a.bairro === st.bairro ? 'selected' : ''} value="${esc(a.bairro)}">${esc(a.bairro)} · ${brl(a.taxa)} · ${esc(a.tempo)}</option>`).join('')}<option value="__fora" ${st.fora ? 'selected' : ''}>Meu bairro não está na lista</option></select></label>
          ${st.fora ? '<div class="alerta">Ainda não entregamos no seu bairro. Você pode escolher <b>Retirar na loja</b>.</div>' : ''}
          <label class="campo-l">Endereço (rua, número e referência)<input id="end" autocomplete="street-address" value="${esc(st.end)}"></label>` :
          `<div class="alerta" style="background:#eef6ff;color:#1d4e89">Retire em ${esc(l.nome)} · ${esc(l.cidade)}. Avisamos no WhatsApp quando estiver pronto.</div>`;
        const c = calc();
        $('#resumo', j).innerHTML = `<div class="resumo"><span>Produtos</span><span>${brl(c.sub)}</span></div>
          <div class="resumo"><span>Taxa de entrega</span><span>${st.tipo === 'retirada' ? 'Grátis' : st.bairro ? brl(c.taxa) : 'escolha o bairro'}</span></div>
          ${c.desc ? `<div class="resumo" style="color:#15803d"><span>Desconto (${esc(st.cupom.codigo)})</span><span>− ${brl(c.desc)}</span></div>` : ''}
          <div class="resumo total"><span>Total</span><span>${brl(c.total)}</span></div>`;
        $('#totalF', j).textContent = brl(c.total);
        const falta = [];
        if (!l.aberta) falta.push(`A loja está fechada agora. Horário: ${l.horario}.`);
        if (l.pedidoMinimo && c.sub < l.pedidoMinimo) falta.push(`Pedido mínimo de ${brl(l.pedidoMinimo)}.`);
        $('#alertas', j).innerHTML = falta.map(f => `<div class="alerta">${esc(f)}</div>`).join('');
        $('#finalizar', j).disabled = !sacola.length || falta.length > 0;
        $('#campoTroco', j).classList.toggle('oculto', st.pag !== 'Dinheiro');
        $('#pag', j).value = st.pag;
        const sel = $('#bairro', j);
        if (sel) sel.onchange = () => { st.fora = sel.value === '__fora'; st.bairro = st.fora ? '' : sel.value; desenhar(); };
      };
      // O endereço é redesenhado ao trocar bairro ou tipo; guardamos o que foi digitado.
      j.addEventListener('input', e => { if (e.target.id === 'end') st.end = e.target.value; });
      j.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.tipo) { st.tipo = b.dataset.tipo; desenhar(); }
        if (b.dataset.tirar) { sacola.splice(+b.dataset.tirar, 1); guardarSacola(); barraSacola(); desenhar(); }
      });
      $('#pag', j).onchange = e => { st.pag = e.target.value; desenhar(); };
      $('#aplicar', j).onclick = () => {
        const cod = $('#cupom', j).value.trim().toUpperCase();
        const c = l.cupons.find(x => x.codigo === cod);
        if (!c) { KC.aviso('Cupom não encontrado.'); return; }
        st.cupom = c; KC.aviso('Cupom aplicado.'); desenhar();
      };
      $('#finalizar', j).onclick = () => {
        const nome = $('#nome', j).value.trim(), zap = $('#zap', j).value.replace(/\D/g, '');
        const end = st.tipo === 'entrega' ? st.end.trim() : '';
        if (st.tipo === 'entrega' && !st.bairro) { KC.aviso('Escolha o bairro da entrega.'); return; }
        if (st.tipo === 'entrega' && end.length < 5) { KC.aviso('Informe o endereço com número.'); $('#end', j).focus(); return; }
        if (nome.length < 2) { KC.aviso('Informe seu nome.'); $('#nome', j).focus(); return; }
        if (zap.length < 10) { KC.aviso('Informe o WhatsApp com DDD.'); $('#zap', j).focus(); return; }
        try { localStorage.setItem('2kclick.cliente', JSON.stringify({ nome, zap, end })); } catch (e) { /* ignora */ }
        dados = KC.carregar();
        const L = loja(), c = calc();
        const numero = Math.max(100, ...L.pedidos.map(p => p.numero)) + 1;
        const troco = st.pag === 'Dinheiro' && $('#troco', j).value ? ` (troco para R$ ${$('#troco', j).value})` : '';
        L.pedidos.push({ numero, criado: KC.agora(), status: 'novo', cliente: nome, whatsapp: zap, tipo: st.tipo, bairro: st.bairro, endereco: end,
          pagamento: st.pag + troco, itens: sacola.map(s => ({ nome: s.nome, qtd: s.qtd, total: s.total, detalhe: s.detalhe })),
          subtotal: c.sub, taxa: c.taxa, desconto: c.desc, cupom: st.cupom ? st.cupom.codigo : null, total: c.total });
        // Baixa o estoque das variações (lojas de roupas e varejo)
        sacola.filter(s => s.variacao).forEach(s => {
          const it = L.categorias.flatMap(x => x.itens).find(i => i.id === s.id);
          if (it) it.variacoes.estoque[s.variacao] = Math.max(0, (it.variacoes.estoque[s.variacao] || 0) - s.qtd);
        });
        KC.salvar(dados);
        sacola = []; guardarSacola(); fechar();
        history.replaceState(null, '', `?loja=${slug}&pedido=${numero}`);
        acompanhar(numero);
      };
      desenhar();
    });
  }

  // ---------- Acompanhamento do pedido ----------
  const ETAPAS = { entrega: [['novo', 'Pedido recebido'], ['preparo', 'Em preparo'], ['saiu', 'Saiu para entrega'], ['entregue', 'Entregue']],
    retirada: [['novo', 'Pedido recebido'], ['preparo', 'Em preparo'], ['pronto', 'Pronto para retirar'], ['entregue', 'Retirado']] };

  function acompanhar(numero) {
    const l = loja(), p = l.pedidos.find(x => x.numero === +numero);
    if (!p) { vitrine(); return; }
    const etapas = ETAPAS[p.tipo] || ETAPAS.entrega;
    const atual = p.status === 'cancelado' ? -1 : Math.max(0, etapas.findIndex(e => e[0] === p.status || (p.status === 'pronto' && e[0] === 'saiu')));
    const texto = `Olá! Fiz o pedido nº ${p.numero} pelo cardápio digital:\n` + p.itens.map(i => `${i.qtd}x ${i.nome}${i.detalhe ? ' (' + i.detalhe + ')' : ''}`).join('\n') + `\nTotal: ${brl(p.total)} · ${p.pagamento}`;
    app.innerHTML = `<div class="capa" style="height:110px"></div><div class="cabeca"><div class="cartao-loja" style="display:block">
      <h1>Pedido nº ${p.numero}</h1>
      <div class="info"><span>${esc(l.nome)}</span><span>feito às ${KC.hora(p.criado)}</span><span>${p.tipo === 'entrega' ? 'Entrega · ' + esc(p.bairro) : 'Retirada na loja'}</span></div>
      ${p.status === 'cancelado' ? '<div class="alerta">Este pedido foi cancelado pela loja. Fale com ela pelo WhatsApp.</div>' :
        `<div class="passos">${etapas.map((e, n) => `<div class="passo ${n < atual ? 'feito' : n === atual ? 'atual feito' : ''}"><i></i><span>${e[1]}</span></div>`).join('')}</div>`}
      ${p.pagamento.startsWith('Pix') && p.status === 'novo' ? `<div class="alerta" style="background:#eefaf3;color:#14532d"><b>Pagamento por Pix.</b> Na versão final aparece aqui o QR Code e o código copia e cola, com baixa automática assim que você paga.</div>` : ''}
      ${p.itens.map(i => `<div class="resumo"><span>${i.qtd}× ${esc(i.nome)}<br><small style="color:#6b6e80">${esc(i.detalhe || '')}</small></span><span>${brl(i.total)}</span></div>`).join('')}
      <div class="resumo"><span>Taxa de entrega</span><span>${brl(p.taxa)}</span></div>
      ${p.desconto ? `<div class="resumo" style="color:#15803d"><span>Desconto</span><span>− ${brl(p.desconto)}</span></div>` : ''}
      <div class="resumo total"><span>Total · ${esc(p.pagamento)}</span><span>${brl(p.total)}</span></div>
      <div class="linha" style="margin-top:14px"><a class="btn-loja" href="https://wa.me/55${esc(l.whatsapp)}?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">${icone('zap')} Falar com a loja</a>
      <a class="btn-loja btn-sec" href="?loja=${slug}">Fazer outro pedido</a></div>
      <p style="font-size:12px;color:#7b7e90;margin:12px 0 0">Esta tela se atualiza sozinha quando a loja muda o status do pedido.</p>
    </div></div>${KC.rodape()}`;
  }

  KC.aoMudar(novos => {
    dados = novos;
    const n = KC.param('pedido');
    if (n) acompanhar(n); else if (!$('.fundo-janela')) vitrine();
  });

  if (KC.param('pedido')) acompanhar(KC.param('pedido')); else vitrine();
})();
