// Service worker do Elite 360 System AI: app instalável + avisos push.
//
// - Instalação: guarda o ícone e o manifesto; a página segue sempre da
//   rede (nunca serve versão velha do painel).
// - Push: mostra o aviso na tela do celular mesmo com o sistema fechado.
//   O conteúdo chega cifrado do servidor (Web Push) e só aparece aqui.
// - Toque no aviso: abre o sistema na tela certa (data.url).
// - Se a inscrição do aparelho mudar, avisa as abas abertas para o
//   sistema registrar de novo; sem aba aberta, o próximo acesso registra.

// Cache versionado pela versao do app: cada versao nova usa um
// cache novo e a ativacao apaga os caches das versoes anteriores.
const CACHE_ATUAL = "elite360-app-5900";

// 5900: precache do pacote pronto (HTML, estilos, React e app
// versionados). Abertura seguinte sai do aparelho, sem rede.
const PRECACHE_5900 = ["/", "/elite-estilos-5900.css", "/elite-react-5900.js", "/elite-react-dom-5900.js", "/elite-app-5900.js", "/manifest.webmanifest", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_ATUAL).then((cache) =>
      cache.addAll(PRECACHE_5900).catch(() => {})
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((chaves) =>
      Promise.all(chaves.filter((c) => c !== CACHE_ATUAL).map((c) => caches.delete(c)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

const VERSIONADOS_5900 = ["/elite-estilos-5900.css", "/elite-react-5900.js", "/elite-react-dom-5900.js", "/elite-app-5900.js"];

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  // Navegacao: rede primeiro (versao nova aparece), copia guardada
  // como reserva para rede lenta ou queda.
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).then((r) => {
        const copia = r.clone();
        caches.open(CACHE_ATUAL).then((cache) => cache.put("/", copia)).catch(() => {});
        return r;
      }).catch(() => caches.match("/"))
    );
    return;
  }
  // Arquivos versionados: copia do aparelho primeiro (imutaveis).
  if (VERSIONADOS_5900.includes(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then((guardado) =>
        guardado || fetch(event.request).then((r) => {
          const copia = r.clone();
          caches.open(CACHE_ATUAL).then((cache) => cache.put(event.request, copia)).catch(() => {});
          return r;
        })
      )
    );
    return;
  }
  if (url.pathname === "/manifest.webmanifest" || url.pathname === "/icon.svg" || url.pathname.startsWith("/api/icone")) {
    event.respondWith(
      caches.match(event.request).then((guardado) =>
        guardado || fetch(event.request).then((r) => {
          const copia = r.clone();
          caches.open(CACHE_ATUAL).then((cache) => cache.put(event.request, copia)).catch(() => {});
          return r;
        })
      )
    );
  }
});

self.addEventListener("push", (event) => {
  let dados = {};
  try { dados = event.data ? event.data.json() : {}; } catch (e) {}
  const titulo = dados.titulo || "Elite 360 System AI";
  const corpo = dados.corpo || dados.body || "Você tem um aviso novo no painel.";
  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: corpo,
      icon: "/api/icone?tamanho=192",
      badge: "/api/icone?tamanho=192",
      tag: dados.tag || "elite-360",
      data: { url: (dados.url || "/") },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((lista) => {
      const alvo = lista && lista[0];
      if (alvo) return alvo.focus();
      return self.clients.openWindow(url);
    })
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((lista) => {
      lista.forEach((c) => c.postMessage({ type: "elite-push-mudou" }));
    })
  );
});
