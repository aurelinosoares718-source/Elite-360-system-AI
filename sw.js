// Service worker do Elite 360 System AI: app instalável + avisos push.
//
// - Instalação: guarda o pacote da versão arquivo a arquivo (um
//   arquivo que falha não derruba os outros).
// - Ativação: só apaga os caches antigos quando os arquivos
//   principais da versão nova já estão guardados; sem eles, o
//   cache antigo fica como reserva e a abertura não quebra.
// - Navegação: rede primeiro com espera curta; rede lenta cai para
//   a cópia guardada em vez de travar a abertura.
// - Push: mostra o aviso na tela do celular mesmo com o sistema fechado.
//   O conteúdo chega cifrado do servidor (Web Push) e só aparece aqui.
// - Toque no aviso: abre o sistema na tela certa (data.url).
// - Se a inscrição do aparelho mudar, avisa as abas abertas para o
//   sistema registrar de novo; sem aba aberta, o próximo acesso registra.

// Cache versionado pela versao do app: cada versao nova usa um
// cache novo e a ativacao apaga os caches das versoes anteriores
// somente com o pacote novo completo no aparelho.
const CACHE_ATUAL = "elite360-app-8400";

// 8400: precache do pacote pronto (HTML, estilos, React e app
// versionados). Abertura seguinte sai do aparelho, sem rede.
const PRECACHE_8400 = ["/", "/elite-estilos-8400.css", "/elite-react-8400.js", "/elite-react-dom-8400.js", "/elite-app-8400.js", "/manifest.webmanifest", "/icon.svg"];
const PRINCIPAIS_8400 = ["/elite-estilos-8400.css", "/elite-react-8400.js", "/elite-react-dom-8400.js", "/elite-app-8400.js"];

function guardarUm(cache, url) {
  return cache.add(url).catch(() => cache.add(url).catch(() => {}));
}

self.addEventListener("install", (event) => {
  // 8400: guarda em sequencia, pacote do app por ultimo, para a
  // instalacao nao disputar rede e processamento com a abertura
  // que esta acontecendo no aparelho.
  event.waitUntil(
    caches.open(CACHE_ATUAL).then(async (cache) => {
      for (const url of PRECACHE_8400) await guardarUm(cache, url);
    }).catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_ATUAL);
        const presentes = await Promise.all(PRINCIPAIS_8400.map((u) => cache.match(u).then((r) => !!r).catch(() => false)));
        const completo = presentes.every(Boolean);
        if (completo) {
          const chaves = await caches.keys();
          await Promise.all(chaves.filter((c) => c !== CACHE_ATUAL).map((c) => caches.delete(c)));
        }
        // Pacote incompleto: mantem os caches antigos como reserva.
        // A busca por arquivos versionados olha todos os caches.
      } catch (e) {}
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

const VERSIONADOS_8400 = ["/elite-estilos-8400.css", "/elite-react-8400.js", "/elite-react-dom-8400.js", "/elite-app-8400.js"];

function comEsperaCurta(promessa, ms) {
  return Promise.race([
    promessa,
    new Promise((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  // Navegacao: rede primeiro com espera curta (versao nova aparece
  // sem travar a abertura em rede lenta); copia guardada como reserva.
  if (event.request.mode === "navigate") {
    event.respondWith(
      comEsperaCurta(fetch(event.request), 3500).then((r) => {
        if (r) {
          const copia = r.clone();
          caches.open(CACHE_ATUAL).then((cache) => cache.put("/", copia)).catch(() => {});
          return r;
        }
        return caches.match("/").then((guardado) => guardado || fetch(event.request));
      }).catch(() => caches.match("/").then((guardado) => guardado || fetch(event.request)))
    );
    return;
  }
  // Arquivos versionados: copia do aparelho primeiro (imutaveis).
  // A busca olha todos os caches, entao o arquivo da versao anterior
  // continua servindo durante a troca de versao.
  if (VERSIONADOS_8400.includes(url.pathname) || /^\/elite-(app|estilos|react|react-dom)-\d+\.(js|css)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then((guardado) =>
        guardado || fetch(event.request).then((r) => {
          if (r && r.ok) {
            const copia = r.clone();
            caches.open(CACHE_ATUAL).then((cache) => cache.put(event.request, copia)).catch(() => {});
          }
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
          if (r && r.ok) {
            const copia = r.clone();
            caches.open(CACHE_ATUAL).then((cache) => cache.put(event.request, copia)).catch(() => {});
          }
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
