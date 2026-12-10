'use strict';
// Cores dos botões pelo que eles fazem (padrão K'INFOR, nos temas K'INFOR Claro e Espacial):
// verde = concluir/receber · vermelho = cancelar/excluir · laranja = atenção (mexe em valor, pendência, saída de dinheiro) · azul = consultar.
// O botão principal da tela fica cheio; os demais ficam com o contorno e o texto na cor. Mesmo arquivo da 2kStore/2Kcloud (painéis do 2Kclick).
(() => {
 const REGRAS = [
  ['perigo', /^(✕\s*)?(excluir|apagar|remover|recusar|inutilizar|desativar|bloquear|cancelar\s+(a\s+)?(venda|item|produto|nota|nfc|nf-?e|pedido|conta|cupom|documento|lançamento|t[ií]tulo))/i],
  ['ok', /^(✓\s*)?(salvar|gravar|confirmar|finalizar|receber|concluir|aceitar|aprovar|abrir (o )?caixa|baixar|liquidar|emitir|enviar nota|registrar|atender|pronto|saiu|entregue|marcar como|aplicar|aceito)/i],
  ['atencao', /^(estornar|desconto|sangria|suprimento|pausar|fechar (o )?caixa|reabrir|ajustar|devolu|trocar|transferir)/i],
  ['consulta', /^(consultar|pesquisar|buscar|filtrar|ver |visualizar|conferir)/i]
 ];
 const classificar = b => {
  if (b.dataset.sem !== undefined || b.closest('#pdv, body.loja, body.ag')) return;
  const t = (b.textContent || '').replace(/\s+/g, ' ').trim();
  const r = t && t.length <= 40 && REGRAS.find(([, re]) => re.test(t));
  b.dataset.sem = r ? r[0] : '';
 };
 const varrer = raiz => { if (raiz.matches?.('button')) classificar(raiz); raiz.querySelectorAll?.('button').forEach(classificar); };
 const iniciar = () => {
  varrer(document.body);
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) varrer(n); }).observe(document.body, {childList:true, subtree:true});
 };
 if (document.body) iniciar(); else document.addEventListener('DOMContentLoaded', iniciar);
})();
