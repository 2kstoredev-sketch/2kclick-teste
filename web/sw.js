// 2Kclick — service worker mínimo: permite instalar o painel como app no celular.
// Não guarda nada em cache: pedidos e cardápio sempre vêm do servidor.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
