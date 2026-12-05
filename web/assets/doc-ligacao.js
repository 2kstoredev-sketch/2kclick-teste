// 2Kclick — ligação com os modelos de documentos da 2kStore (assets/documentos.js é cópia de 2kstore/js/documentos.js:
// os mesmos cupons, a mesma via da cozinha e a mesma assinatura K'INFOR nos dois sistemas).
'use strict';
const esc = KC.esc, soDigitos = v => String(v ?? '').replace(/\D/g, ''), versao = '2Kclick ' + KC.VERSAO;
