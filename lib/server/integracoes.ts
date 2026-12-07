/**
 * Central de Integrações Inteligente (PR 27).
 * Catálogo governado + máquina de estados do fluxo de conexão + watchdog.
 * Regra de ouro: senha NUNCA é pedida no chat nem guardada no cliente.
 * O login acontece só na página do provedor (OAuth); o token mora no
 * servidor, por conta, e nunca aparece em resposta. Sem a configuração
 * central do provedor, o fluxo falha fechado com mensagem honesta.
 * Tudo aqui é puro e testável; os handlers fazem o I/O.
 */

export type EstadoIntegracao = "nao-ligado" | "aguardando-autorizacao" | "testando" | "ligado" | "expirado" | "erro";

export interface DefinicaoIntegracao {
  id: string;
  nome: string;
  beneficio: string; // uma linha: o que destrava
  categoria: "google" | "meta" | "mensagem" | "design" | "site" | "pagamento" | "agenda" | "comunicacao";
  tipo: "oauth" | "oauth-central" | "token-guiado" | "central";
  provedor: string; // nome exibido na página de login do provedor
  escopos: string[];
  envCentral: string[]; // variáveis do servidor que precisam existir
  teste: string; // o que o teste ao vivo confere
  passosGuiados?: string[]; // para token-guiado: passos no painel do provedor
}

export const CATALOGO_INTEGRACOES: DefinicaoIntegracao[] = [
  { id: "google", nome: "Google (perfil, avaliações e agenda)", beneficio: "avaliações com resposta em um clique, números do perfil e agenda sincronizada", categoria: "google", tipo: "oauth", provedor: "Google", escopos: ["business.manage", "calendar"], envCentral: ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"], teste: "ler o perfil da empresa e o próximo evento da agenda" },
  { id: "meta", nome: "Meta (Instagram, Facebook e anúncios)", beneficio: "leads de anúncio e Instagram na caixa, leitura da conta de anúncios e Biblioteca ao vivo", categoria: "meta", tipo: "oauth-central", provedor: "Meta", escopos: ["ads_read", "leads_retrieval", "instagram_basic", "pages_manage_metadata"], envCentral: ["META_ADS_APP_ID", "META_ADS_APP_SECRET"], teste: "listar as páginas e contas de anúncio autorizadas" },
  { id: "whatsapp", nome: "WhatsApp", beneficio: "mensagens caindo na caixa de leads e respostas preparadas para aprovar", categoria: "mensagem", tipo: "central", provedor: "WhatsApp", escopos: [], envCentral: ["EVOLUTION_API_URL", "EVOLUTION_API_KEY"], teste: "conferir o estado da conexão do número" },
  { id: "canva", nome: "Canva", beneficio: "artes e designs da sua marca direto do sistema", categoria: "design", tipo: "oauth", provedor: "Canva", escopos: ["design:content:read", "design:content:write", "asset:read"], envCentral: ["CANVA_CLIENT_ID", "CANVA_CLIENT_SECRET"], teste: "listar os designs recentes da conta" },
  { id: "adobe", nome: "Photoshop (Adobe)", beneficio: "edição profissional de foto: fundo removido, recorte inteligente e exportação em lote", categoria: "design", tipo: "central", provedor: "Adobe", escopos: [], envCentral: ["ADOBE_CLIENT_ID", "ADOBE_CLIENT_SECRET", "ADOBE_ORG_ID"], teste: "conferir o acesso ao serviço de imagem" },
  { id: "hostinger", nome: "Hostinger (domínios)", beneficio: "buscar, comprar e apontar o domínio do seu site sem sair do sistema", categoria: "site", tipo: "token-guiado", provedor: "Hostinger", escopos: [], envCentral: [], teste: "listar os domínios da conta", passosGuiados: ["Entre no painel da Hostinger (hPanel)", "Abra Conta, depois API", "Crie um token chamado Elite 360 e copie", "Cole o token aqui: ele fica guardado só no servidor"] },
  { id: "vercel", nome: "Vercel (publicação)", beneficio: "site publicado e domínio conectado automaticamente", categoria: "site", tipo: "token-guiado", provedor: "Vercel", escopos: [], envCentral: [], teste: "listar os projetos da conta", passosGuiados: ["Entre na Vercel e abra as configurações da conta", "Abra Tokens e crie um token chamado Elite 360", "Cole o token aqui: ele fica guardado só no servidor"] },
  { id: "cakto", nome: "Cakto (vendas e assinaturas)", beneficio: "venda aprovada entra no CRM e assinatura cancelada trava o acesso sozinha", categoria: "pagamento", tipo: "central", provedor: "Cakto", escopos: [], envCentral: ["CAKTO_WEBHOOK_SECRET"], teste: "conferir o recebimento de eventos de venda" },
  { id: "stripe", nome: "Stripe (cartão e Pix)", beneficio: "cobrança recorrente e pagamento direto com recibo automático", categoria: "pagamento", tipo: "oauth", provedor: "Stripe", escopos: ["read_write"], envCentral: ["STRIPE_CLIENT_ID", "STRIPE_SECRET_KEY"], teste: "ler o saldo e o estado da conta conectada" },
  { id: "calendly", nome: "Calendly (agendamento externo)", beneficio: "reservas do Calendly caindo na agenda e no CRM", categoria: "agenda", tipo: "oauth", provedor: "Calendly", escopos: ["default"], envCentral: ["CALENDLY_CLIENT_ID", "CALENDLY_CLIENT_SECRET"], teste: "listar os tipos de evento da conta" },
  { id: "email", nome: "E-mail de envio", beneficio: "confirmações, lembretes e novidades saindo do seu domínio", categoria: "comunicacao", tipo: "central", provedor: "E-mail", escopos: [], envCentral: ["RESEND_API_KEY"], teste: "conferir o domínio de envio verificado" },
  { id: "sms", nome: "SMS de alerta", beneficio: "lead quente e agendamento avisando também por SMS, com custo declarado", categoria: "comunicacao", tipo: "central", provedor: "SMS", escopos: [], envCentral: ["SMS_API_URL", "SMS_API_KEY"], teste: "conferir o saldo e o remetente configurado" },
];

export function integracaoPorId(id: string): DefinicaoIntegracao | null {
  return CATALOGO_INTEGRACOES.find(i => i.id === String(id || "").trim()) || null;
}

/** Pura: a configuração central do provedor existe no servidor? */
export function centralPronta(def: DefinicaoIntegracao, env: Record<string, string | undefined>): boolean {
  return def.envCentral.every(k => !!String(env[k] || "").trim());
}

export interface EstadoContaIntegracao {
  id: string;
  estado: EstadoIntegracao;
  escopos: string[];
  expiraEm: string; // ISO ou ""
  ligadoEm: string;
  ultimoTesteEm: string;
  ultimoTesteOk: boolean;
  detalhe: string; // resumo honesto do último teste (sem token)
}

/** Pura: estado inicial de uma integração nunca conectada. */
export function estadoInicial(id: string): EstadoContaIntegracao {
  return { id, estado: "nao-ligado", escopos: [], expiraEm: "", ligadoEm: "", ultimoTesteEm: "", ultimoTesteOk: false, detalhe: "" };
}

/** Pura: transições válidas da máquina de estados. */
export function transicaoValida(de: EstadoIntegracao, para: EstadoIntegracao): boolean {
  const mapa: Record<EstadoIntegracao, EstadoIntegracao[]> = {
    "nao-ligado": ["aguardando-autorizacao", "testando", "erro"],
    "aguardando-autorizacao": ["testando", "erro", "nao-ligado"],
    "testando": ["ligado", "erro", "expirado"],
    "ligado": ["testando", "expirado", "erro", "nao-ligado"],
    "expirado": ["aguardando-autorizacao", "testando", "nao-ligado"],
    "erro": ["aguardando-autorizacao", "testando", "nao-ligado"],
  };
  return (mapa[de] || []).includes(para);
}

/** Pura: aplica uma transição devolvendo o novo estado (inválida devolve o atual). */
export function aplicarTransicao(atual: EstadoContaIntegracao, para: EstadoIntegracao, extra: Partial<EstadoContaIntegracao> = {}): EstadoContaIntegracao {
  if (!transicaoValida(atual.estado, para)) return atual;
  return { ...atual, ...extra, estado: para };
}

/** Pura: watchdog. Token vencido ou teste velho demais vira ação clara. */
export function watchdogIntegracao(estado: EstadoContaIntegracao, agoraISO: string): { estado: EstadoIntegracao; acao: "nenhuma" | "reconectar" | "testar" | "ligar"; motivo: string } {
  const agora = Date.parse(agoraISO);
  if (estado.estado === "ligado") {
    const exp = Date.parse(estado.expiraEm || "");
    if (Number.isFinite(exp) && exp <= agora) return { estado: "expirado", acao: "reconectar", motivo: "a autorização venceu: reconecte em um toque, sem perder nada" };
    const teste = Date.parse(estado.ultimoTesteEm || "");
    if (!Number.isFinite(teste) || agora - teste > 24 * 3600 * 1000) return { estado: "ligado", acao: "testar", motivo: "teste de conexão vencido: conferir se continua respondendo" };
    return { estado: "ligado", acao: "nenhuma", motivo: "conectado e testado" };
  }
  if (estado.estado === "expirado") return { estado: "expirado", acao: "reconectar", motivo: "autorização vencida: reconecte em um toque" };
  if (estado.estado === "erro") return { estado: "erro", acao: "reconectar", motivo: "a última tentativa não passou: tente conectar de novo" };
  if (estado.estado === "nao-ligado") return { estado: "nao-ligado", acao: "ligar", motivo: "ainda não conectado" };
  return { estado: estado.estado, acao: "nenhuma", motivo: "fluxo em andamento" };
}

/** Pura: guarda anti-senha. Pedido de senha fora da página do provedor é recusado. */
export function pedidoDeSenhaRecusado(texto: string): { recusado: boolean; resposta: string } {
  const t = String(texto || "").toLowerCase();
  const pedeSenha = /(minha senha|senha do|senha da|passa a senha|digita a senha|informa a senha)/.test(t) && !/(esqueci|recuperar|redefinir|trocar)/.test(t);
  if (!pedeSenha) return { recusado: false, resposta: "" };
  return { recusado: true, resposta: "Sua senha nunca é pedida aqui no chat. A conexão acontece só na página oficial da ferramenta: você entra lá, autoriza, e o sistema recebe apenas a permissão, sem ver a sua senha." };
}

/** Pura: URL de autorização OAuth por provedor (sem segredo na URL). */
export function urlAutorizacao(def: DefinicaoIntegracao, clientId: string, redirectUri: string, state: string): string {
  const cid = encodeURIComponent(clientId), ru = encodeURIComponent(redirectUri), st = encodeURIComponent(state);
  switch (def.id) {
    case "google":
      return "https://accounts.google.com/o/oauth2/v2/auth?client_id=" + cid + "&redirect_uri=" + ru + "&response_type=code&scope=" + encodeURIComponent("https://www.googleapis.com/auth/business.manage https://www.googleapis.com/auth/calendar") + "&access_type=offline&prompt=consent&include_granted_scopes=true&state=" + st;
    case "meta":
      return "https://www.facebook.com/v21.0/dialog/oauth?client_id=" + cid + "&redirect_uri=" + ru + "&response_type=code&scope=" + encodeURIComponent(def.escopos.join(",")) + "&state=" + st;
    case "canva":
      return "https://www.canva.com/api/oauth/authorize?client_id=" + cid + "&redirect_uri=" + ru + "&response_type=code&scope=" + encodeURIComponent(def.escopos.join(" ")) + "&state=" + st;
    case "stripe":
      return "https://connect.stripe.com/oauth/authorize?client_id=" + cid + "&redirect_uri=" + ru + "&response_type=code&scope=read_write&state=" + st;
    case "calendly":
      return "https://auth.calendly.com/oauth/authorize?client_id=" + cid + "&redirect_uri=" + ru + "&response_type=code&state=" + st;
    default:
      return "";
  }
}

/** Pura: lê o retorno do provedor (code/state ou erro) sem confiar em nada além do formato. */
export function lerCallback(params: Record<string, string | undefined>): { ok: boolean; code: string; state: string; erro: string } {
  const erro = String(params.error || params.error_description || "").trim();
  if (erro) return { ok: false, code: "", state: String(params.state || ""), erro: "o provedor não autorizou: " + erro.slice(0, 120) };
  const code = String(params.code || "").trim();
  if (!code) return { ok: false, code: "", state: String(params.state || ""), erro: "retorno sem código de autorização" };
  return { ok: true, code, state: String(params.state || ""), erro: "" };
}

/** Pura: expiração a partir de expires_in (segundos) do provedor. */
export function expiracaoDe(expiresInSeg: unknown, agoraISO: string): string {
  const seg = Number(expiresInSeg);
  const agora = Date.parse(agoraISO);
  if (!Number.isFinite(seg) || seg <= 0 || !Number.isFinite(agora)) return "";
  return new Date(agora + seg * 1000).toISOString();
}

/** Pura: resumo público de uma integração (nunca inclui token). */
export function resumoPublico(def: DefinicaoIntegracao, estado: EstadoContaIntegracao, env: Record<string, string | undefined>): { id: string; nome: string; beneficio: string; categoria: string; tipo: string; provedor: string; estado: EstadoIntegracao; centralPronta: boolean; podeLigar: boolean; acaoWatchdog: string; motivo: string; ultimoTesteOk: boolean; detalhe: string } {
  const pronta = centralPronta(def, env);
  const wd = watchdogIntegracao(estado, new Date().toISOString());
  return {
    id: def.id, nome: def.nome, beneficio: def.beneficio, categoria: def.categoria, tipo: def.tipo, provedor: def.provedor,
    estado: wd.estado, centralPronta: pronta,
    podeLigar: def.tipo === "token-guiado" ? true : pronta,
    acaoWatchdog: wd.acao, motivo: wd.motivo, ultimoTesteOk: estado.ultimoTesteOk, detalhe: estado.detalhe,
  };
}
