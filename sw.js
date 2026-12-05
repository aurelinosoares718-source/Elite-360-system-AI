// Service worker do Elite 360 System AI — preparação para notificações push.
//
// Hoje ele só responde a eventos de push/notificação quando o navegador já tem
// permissão. O push de verdade (aviso no celular com o painel fechado) exige
// backend com VAPID e permissão do usuário — nada é enviado sozinho e nada
// aqui promete que o push já funciona.

self.addEventListener("push", (event) => {
  let dados = {};
  try { dados = event.data ? event.data.json() : {}; } catch (e) {}
  const titulo = dados.titulo || "Elite 360 System AI";
  const corpo = dados.corpo || dados.body || "Você tem um aviso novo no painel.";
  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: corpo,
      icon: "/icon.svg",
      badge: "/icon.svg",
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
