/**
 * POST /api/integracoes — Central de Integrações Inteligente (PR 27).
 * Ações: { action: "catalogo" | "iniciar" | "callback" | "token-guiado" |
 * "testar" | "desconectar" | "watchdog" }.
 * O login acontece só na página do provedor (OAuth). O token mora no
 * servidor, por conta, e nunca aparece em resposta. Senha nunca é pedida
 * aqui: pedidos de senha no texto são recusados com a explicação.
 * Sem a configuração central do provedor, falha fechado e honesto.
 */
import { usuarioDaSessao } from "../auth";
import { getStore } from "../store";
import { cors, type Req, type Res } from "../http";
import {
  CATALOGO_INTEGRACOES, integracaoPorId, centralPronta, estadoInicial, aplicarTransicao,
  watchdogIntegracao, urlAutorizacao, lerCallback, expiracaoDe, resumoPublico, pedidoDeSenhaRecusado,
  type EstadoContaIntegracao, type EstadoIntegracao,
} from "../integracoes";

const TOKEN_URLS: Record<string, string> = {
  google: "https://oauth2.googleapis.com/token",
  meta: "https://graph.facebook.com/v21.0/oauth/access_token",
  canva: "https://api.canva.com/rest/v1/oauth/token",
  stripe: "https://connect.stripe.com/oauth/token",
  calendly: "https://auth.calendly.com/oauth/token",
};
const CLIENT_ENV: Record<string, [string, string]> = {
  google: ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"],
  meta: ["META_ADS_APP_ID", "META_ADS_APP_SECRET"],
  canva: ["CANVA_CLIENT_ID", "CANVA_CLIENT_SECRET"],
  stripe: ["STRIPE_CLIENT_ID", "STRIPE_SECRET_KEY"],
  calendly: ["CALENDLY_CLIENT_ID", "CALENDLY_CLIENT_SECRET"],
};

function paraEstadoConta(row: { integracao: string; estado: string; escopos?: string[]; expiraEm?: string | null; ligadoEm?: string | null; ultimoTesteEm?: string | null; ultimoTesteOk?: boolean; detalhe?: string | null } | null, id: string): EstadoContaIntegracao {
  if (!row) return estadoInicial(id);
  const estados: EstadoIntegracao[] = ["nao-ligado", "aguardando-autorizacao", "testando", "ligado", "expirado", "erro"];
  return {
    id, estado: estados.includes(row.estado as EstadoIntegracao) ? row.estado as EstadoIntegracao : "erro",
    escopos: Array.isArray(row.escopos) ? row.escopos : [], expiraEm: row.expiraEm || "", ligadoEm: row.ligadoEm || "",
    ultimoTesteEm: row.ultimoTesteEm || "", ultimoTesteOk: !!row.ultimoTesteOk, detalhe: row.detalhe || "",
  };
}

async function testarAoVivo(id: string, tokenRef: string): Promise<{ ok: boolean; detalhe: string }> {
  // Teste leve e real por provedor quando há token da conta. Sem token,
  // o teste confere a configuração central (integrações centrais).
  try {
    if (id === "google" && tokenRef) {
      const r = await fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(tokenRef));
      return r.ok ? { ok: true, detalhe: "conta Google respondendo" } : { ok: false, detalhe: "o Google não reconheceu a autorização" };
    }
    if (id === "meta" && tokenRef) {
      const r = await fetch("https://graph.facebook.com/v21.0/me?fields=id,name&access_token=" + encodeURIComponent(tokenRef));
      return r.ok ? { ok: true, detalhe: "conta Meta respondendo" } : { ok: false, detalhe: "a Meta não reconheceu a autorização" };
    }
    if (id === "canva" && tokenRef) {
      const r = await fetch("https://api.canva.com/rest/v1/users/me", { headers: { Authorization: "Bearer " + tokenRef } });
      return r.ok ? { ok: true, detalhe: "conta Canva respondendo" } : { ok: false, detalhe: "o Canva não reconheceu a autorização" };
    }
    if (id === "hostinger" && tokenRef) {
      const r = await fetch("https://developers.hostinger.com/api/domains/v1/portfolio", { headers: { Authorization: "Bearer " + tokenRef } });
      return r.ok ? { ok: true, detalhe: "conta Hostinger respondendo" } : { ok: false, detalhe: "a Hostinger não reconheceu o token" };
    }
    if (id === "vercel" && tokenRef) {
      const r = await fetch("https://api.vercel.com/v2/user", { headers: { Authorization: "Bearer " + tokenRef } });
      return r.ok ? { ok: true, detalhe: "conta Vercel respondendo" } : { ok: false, detalhe: "a Vercel não reconheceu o token" };
    }
    const def = integracaoPorId(id);
    if (def && def.tipo === "central") return centralPronta(def, process.env) ? { ok: true, detalhe: "conexão central ativa" } : { ok: false, detalhe: "conexão central ainda a caminho" };
    return { ok: false, detalhe: "sem autorização para testar" };
  } catch {
    return { ok: false, detalhe: "o provedor não respondeu agora" };
  }
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const email = u.email.toLowerCase();
    const store = getStore();
    const action = String(req.body?.action || "");
    const agora = new Date().toISOString();

    const guard = pedidoDeSenhaRecusado(String(req.body?.texto || ""));
    if (guard.recusado) return res.status(400).json({ error: guard.resposta });

    if (action === "catalogo" || action === "watchdog") {
      const rows = await store.listarIntegracoesConta(email);
      const porId = new Map(rows.map(r => [r.integracao, r]));
      const itens = CATALOGO_INTEGRACOES.map(def => {
        const estado = paraEstadoConta(porId.get(def.id) || null, def.id);
        const wd = watchdogIntegracao(estado, agora);
        if (action === "watchdog" && wd.estado !== estado.estado) {
          store.salvarIntegracaoConta({ email, integracao: def.id, estado: wd.estado, escopos: estado.escopos, expiraEm: estado.expiraEm || null, ligadoEm: estado.ligadoEm || null, ultimoTesteEm: estado.ultimoTesteEm || null, ultimoTesteOk: estado.ultimoTesteOk, detalhe: estado.detalhe || null }).catch(() => {});
        }
        return resumoPublico(def, { ...estado, estado: wd.estado }, process.env);
      });
      return res.status(200).json({ ok: true, itens });
    }

    const def = integracaoPorId(String(req.body?.integracao || ""));
    if (!def) return res.status(400).json({ error: "integração desconhecida" });
    const rows = await store.listarIntegracoesConta(email);
    const atual = paraEstadoConta(rows.find(r => r.integracao === def.id) || null, def.id);
    const tokenAtual = (rows.find(r => r.integracao === def.id)?.tokenRef || "") as string;

    if (action === "iniciar") {
      if (def.tipo === "token-guiado") {
        const novo = aplicarTransicao(atual, "aguardando-autorizacao");
        await store.salvarIntegracaoConta({ email, integracao: def.id, estado: novo.estado, escopos: def.escopos, tokenRef: tokenAtual || null });
        return res.status(200).json({ ok: true, tipo: "token-guiado", passos: def.passosGuiados || [], beneficio: def.beneficio, provedor: def.provedor });
      }
      if (def.tipo === "central") {
        if (!centralPronta(def, process.env)) return res.status(200).json({ ok: true, tipo: "central", ligado: false, beneficio: def.beneficio, aviso: "esta conexão está a caminho: assim que ligar, ela trabalha sozinha, sem você configurar nada" });
        const testando = aplicarTransicao(atual, "testando");
        const t = await testarAoVivo(def.id, "");
        const fim = aplicarTransicao(testando, t.ok ? "ligado" : "erro", { ultimoTesteEm: agora, ultimoTesteOk: t.ok, detalhe: t.detalhe, ligadoEm: t.ok ? agora : atual.ligadoEm });
        await store.salvarIntegracaoConta({ email, integracao: def.id, estado: fim.estado, escopos: def.escopos, ligadoEm: fim.ligadoEm || null, ultimoTesteEm: agora, ultimoTesteOk: t.ok, detalhe: t.detalhe });
        return res.status(200).json({ ok: true, tipo: "central", ligado: t.ok, detalhe: t.detalhe, beneficio: def.beneficio });
      }
      const [cidEnv] = CLIENT_ENV[def.id] || ["", ""];
      const clientId = String(process.env[cidEnv] || "");
      if (!clientId) return res.status(200).json({ ok: true, tipo: "oauth", ligado: false, beneficio: def.beneficio, aviso: "esta conexão está a caminho: assim que ligar, você autoriza em um toque na página do " + def.provedor });
      const redirectUri = String(req.body?.redirectUri || "").trim();
      if (!/^https:\/\//.test(redirectUri)) return res.status(400).json({ error: "informe a URL de retorno segura" });
      const state = def.id + ":" + Math.random().toString(36).slice(2, 12);
      const novo = aplicarTransicao(atual, "aguardando-autorizacao");
      await store.salvarIntegracaoConta({ email, integracao: def.id, estado: novo.estado, escopos: def.escopos, tokenRef: tokenAtual || null, detalhe: "state:" + state });
      return res.status(200).json({ ok: true, tipo: "oauth", url: urlAutorizacao(def, clientId, redirectUri, state), beneficio: def.beneficio, provedor: def.provedor, aviso: "você entra na página oficial do " + def.provedor + ", autoriza, e volta: sua senha nunca passa por aqui" });
    }

    if (action === "callback") {
      const cb = lerCallback({ code: String(req.body?.code || ""), state: String(req.body?.state || ""), error: String(req.body?.error || "") });
      if (!cb.ok) {
        const erro = aplicarTransicao(atual, "erro", { detalhe: cb.erro });
        await store.salvarIntegracaoConta({ email, integracao: def.id, estado: erro.estado, escopos: def.escopos, detalhe: cb.erro });
        return res.status(400).json({ error: cb.erro });
      }
      const [cidEnv, secEnv] = CLIENT_ENV[def.id] || ["", ""];
      const clientId = String(process.env[cidEnv] || ""), clientSecret = String(process.env[secEnv] || "");
      const tokenUrl = TOKEN_URLS[def.id] || "";
      if (!clientId || !clientSecret || !tokenUrl) return res.status(500).json({ error: "esta conexão está a caminho: tente de novo em instantes" });
      const redirectUri = String(req.body?.redirectUri || "").trim();
      const r = await fetch(tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code: cb.code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
      });
      const j: any = await r.json().catch(() => ({}));
      const token = String(j.refresh_token || j.access_token || "").trim();
      if (!r.ok || !token) {
        const erro = aplicarTransicao(atual, "erro", { detalhe: "o provedor não confirmou a autorização" });
        await store.salvarIntegracaoConta({ email, integracao: def.id, estado: erro.estado, escopos: def.escopos, detalhe: erro.detalhe });
        return res.status(502).json({ error: "o provedor não confirmou a autorização: tente conectar de novo" });
      }
      const testando = aplicarTransicao(atual, "testando");
      const t = await testarAoVivo(def.id, token);
      const fim = aplicarTransicao(testando, t.ok ? "ligado" : "erro", { ultimoTesteEm: agora, ultimoTesteOk: t.ok, detalhe: t.detalhe, ligadoEm: t.ok ? agora : atual.ligadoEm, expiraEm: expiracaoDe(j.expires_in, agora), escopos: def.escopos });
      await store.salvarIntegracaoConta({ email, integracao: def.id, estado: fim.estado, escopos: def.escopos, tokenRef: token, expiraEm: fim.expiraEm || null, ligadoEm: fim.ligadoEm || null, ultimoTesteEm: agora, ultimoTesteOk: t.ok, detalhe: t.detalhe });
      return res.status(200).json({ ok: true, ligado: t.ok, detalhe: t.detalhe, beneficio: def.beneficio, aviso: t.ok ? "ligado e testado: agora " + def.beneficio : "autorização recebida, mas o teste não passou: tente reconectar" });
    }

    if (action === "token-guiado") {
      if (def.tipo !== "token-guiado") return res.status(400).json({ error: "esta integração conecta pela página do provedor" });
      const token = String(req.body?.token || "").trim();
      if (token.length < 10) return res.status(400).json({ error: "cole o token criado no painel do provedor" });
      const testando = aplicarTransicao(atual, "testando");
      const t = await testarAoVivo(def.id, token);
      const fim = aplicarTransicao(testando, t.ok ? "ligado" : "erro", { ultimoTesteEm: agora, ultimoTesteOk: t.ok, detalhe: t.detalhe, ligadoEm: t.ok ? agora : atual.ligadoEm });
      await store.salvarIntegracaoConta({ email, integracao: def.id, estado: fim.estado, escopos: def.escopos, tokenRef: t.ok ? token : null, ligadoEm: fim.ligadoEm || null, ultimoTesteEm: agora, ultimoTesteOk: t.ok, detalhe: t.detalhe });
      return res.status(200).json({ ok: true, ligado: t.ok, detalhe: t.detalhe, beneficio: def.beneficio });
    }

    if (action === "testar") {
      const testando = aplicarTransicao(atual, "testando");
      const t = await testarAoVivo(def.id, tokenAtual);
      const fim = aplicarTransicao(testando, t.ok ? "ligado" : "erro", { ultimoTesteEm: agora, ultimoTesteOk: t.ok, detalhe: t.detalhe });
      await store.salvarIntegracaoConta({ email, integracao: def.id, estado: fim.estado, escopos: atual.escopos, tokenRef: tokenAtual || null, expiraEm: atual.expiraEm || null, ligadoEm: atual.ligadoEm || null, ultimoTesteEm: agora, ultimoTesteOk: t.ok, detalhe: t.detalhe });
      return res.status(200).json({ ok: true, ligado: t.ok, detalhe: t.detalhe });
    }

    if (action === "desconectar") {
      await store.removerIntegracaoConta(email, def.id);
      return res.status(200).json({ ok: true, desligado: true, aviso: "desconectado: a permissão guardada foi apagada do servidor" });
    }

    return res.status(400).json({ error: "ação desconhecida" });
  } catch {
    return res.status(500).json({ error: "não foi possível concluir agora: tente novamente" });
  }
}
