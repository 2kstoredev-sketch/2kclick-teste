// 2Kclick — página inicial.
'use strict';
(() => {
  KC.aparencia();
  KC.$('#marca').innerHTML = KC.marca();
  KC.$('#propaganda').innerHTML = KC.propaganda();
  KC.$('#rodape').innerHTML = KC.rodape();
  KC.mascote(['Oi! Eu sou o robô da K\'INFOR. Quer ver como funciona? Abra a demonstração.']);
})();
