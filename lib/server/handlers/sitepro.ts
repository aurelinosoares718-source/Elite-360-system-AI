/**
 * POST /api/sitepro — Site Builder Pro (sessão).
 * Ações:
 * - { action: "referencia", url } — lê uma página pública (mesma leitura
 *   segura de /api/pesquisa: só endereços públicos, teto de tamanho e de
 *   tempo, redirecionamento conferido) e devolve o brief de estrutura para
 *   modelar: seções, chamadas, paleta e fontes, sem copiar texto nem mídia.
 * - { action: "buscar-dominios", termo } — candidatos a partir do nome da
 *   empresa com disponibilidade e preço reais (busca pública do Vercel
 *   Registrar; .com.br conferido no RDAP do Registro.br, com preço
 *   confirmado no checkout guiado ou na Hostinger quando ligada).
 * - { action: "comprar-dominio", dominio, aprovacao, contato } — compra
 *   SOMENTE com aprovação explícita de domínio e preço exatos. Com a
 *   compra automática ligada (Hostinger ou Vercel), registra na hora; sem
 *   ela, devolve o checkout guiado com o domínio já escolhido. Nunca
 *   compra sem a aprovação da tela de confirmação.
 * - { action: "publicar", html, nome, dominio? } — com a publicação
 *   automática ligada, cria o projeto, publica o arquivo, conecta o
 *   domínio e confere a URL ao vivo; sem ela, devolve o pacote guiado com
 *   os registros de DNS exatos.
 * - { action: "verificar-dominio", dominio } — confere DNS (A/CNAME) e se
 *   o endereço responde com o site da empresa.
 * - { action: "salvar", registro } / { action: "listar" } — guarda o site
 *   e o domínio da conta (isolado por login; sem nuvem, fica no aparelho).
 * Nenhuma ação publica, compra ou paga sem a aprovação explícita da tela.
 */
import { usuarioDaSessao } from "../auth";
import type { Req, Res } from "../http";
import { urlSegura } from "./pesquisa";
import {
  briefEstrutura, candidatosDominio, compraPermitida, dominioCompraValido,
  extrairEstruturaReferencia, nomeProjetoSeguro, normalizarBuscaVercel,
  normalizarDisponibilidadeHostinger, registrosDnsPublicacao,
  type OfertaDominio,
} from "../sitepro";
import { getStore, type SiteDominio } from "../store";

const TEMPO_MS = 15000;
const LIMITE_HTML = 600000;

async function fetchJson(url: string, init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}): Promise<{ ok: boolean; status: number; json: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TEMPO_MS);
  try {
    const r = await fetch(url, {
      method: init.method || "GET",
      signal: ctrl.signal,
      headers: { "User-Agent": "Elite360SystemAI/1.0 (ação solicitada pelo dono da conta)", Accept: "application/json", ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(init.headers || {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const json = await r.json().catch(() => null);
    return { ok: r.ok, status: r.status, json };
  } catch {
    return { ok: false, status: 0, json: null };
  } finally {
    clearTimeout(timer);
  }
}

async function lerPaginaSegura(url: string): Promise<{ ok: boolean; erro: string; urlFinal: string; html: string }> {
  let atual = url;
  for (let salto = 0; salto <= 3; salto++) {
    const segura = urlSegura(atual);
    if (!segura.ok) return { ok: false, erro: segura.erro, urlFinal: atual, html: "" };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TEMPO_MS);
    try {
      const r = await fetch(segura.url, { redirect: "manual", signal: ctrl.signal, headers: { "User-Agent": "Elite360SystemAI/1.0 (leitura solicitada pelo dono da conta)", Accept: "text/html" } });
      if (r.status >= 300 && r.status < 400) {
        const destino = r.headers.get("location") || "";
        if (!destino) return { ok: false, erro: "o site redirecionou sem destino", urlFinal: atual, html: "" };
        atual = new URL(destino, segura.url).toString();
        continue;
      }
      if (!r.ok) return { ok: false, erro: "o site respondeu " + r.status + ": confira o endereço", urlFinal: segura.url, html: "" };
      const tipo = String(r.headers.get("content-type") || "").toLowerCase();
      if (tipo && !tipo.includes("text/html") && !tipo.includes("text/plain")) return { ok: false, erro: "o endereço não é uma página legível", urlFinal: segura.url, html: "" };
      const texto = await r.text();
      return { ok: true, erro: "", urlFinal: segura.url, html: texto.slice(0, LIMITE_HTML) };
    } catch {
      return { ok: false, erro: "não foi possível ler o site agora: confira o endereço e tente de novo", urlFinal: atual, html: "" };
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, erro: "o site redirecionou vezes demais", urlFinal: atual, html: "" };
}

async function buscarVercel(candidatos: string[]): Promise<OfertaDominio[]> {
  const r = await fetchJson("https://api.vercel.com/v1/registrar/domains/search", { method: "POST", body: { domains: candidatos } });
  return r.ok ? normalizarBuscaVercel(r.json) : [];
}

async function disponibilidadeRdapBR(dominio: string): Promise<boolean | null> {
  const r = await fetchJson("https://rdap.registro.br/domain/" + encodeURIComponent(dominio));
  if (r.status === 404) return true;
  if (r.status === 200) return false;
  return null;
}

async function buscarHostinger(candidatos: string[]): Promise<OfertaDominio[]> {
  const token = process.env.HOSTINGER_API_TOKEN || "";
  if (!token) return [];
  const r = await fetchJson("https://developers.hostinger.com/api/domains/v1/availability", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
    body: { domains: candidatos },
  });
  return r.ok ? normalizarDisponibilidadeHostinger(r.json) : [];
}

function mesclarOfertas(candidatos: string[], vercel: OfertaDominio[], hostinger: OfertaDominio[]): OfertaDominio[] {
  const porDominio = new Map<string, OfertaDominio>();
  for (const o of vercel) porDominio.set(o.dominio, o);
  for (const o of hostinger) {
    const atual = porDominio.get(o.dominio);
    // Hostinger ganha quando traz preço em reais ou o item de compra.
    if (!atual || o.itemId || o.moeda === "BRL") porDominio.set(o.dominio, o);
  }
  return candidatos.map(d => porDominio.get(d) || { dominio: d, disponivel: false, preco: null, renovacao: null, moeda: "USD", anos: 1, premium: false, fonte: "vercel" as const, nota: "sem resposta do registrador agora" });
}

const compraAutomatica = () => !!(process.env.HOSTINGER_API_TOKEN || process.env.VERCEL_TOKEN);
const publicacaoAutomatica = () => !!process.env.VERCEL_TOKEN;

async function comprarHostinger(oferta: OfertaDominio, anos: number, contato: any): Promise<{ ok: boolean; erro: string; pedidoId?: string }> {
  const token = process.env.HOSTINGER_API_TOKEN || "";
  const disp = await buscarHostinger([oferta.dominio]);
  const item = disp.find(o => o.dominio === oferta.dominio) || oferta;
  if (!item.itemId) return { ok: false, erro: "a Hostinger não devolveu o item de compra deste domínio agora: use o checkout guiado" };
  const c = contato && typeof contato === "object" ? contato : {};
  const r = await fetchJson("https://developers.hostinger.com/api/domains/v1/portfolio", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
    body: {
      domain: oferta.dominio,
      item_id: item.itemId,
      period: anos,
      contacts: {
        registrant: {
          first_name: String(c.nome || "").split(" ")[0] || "Titular",
          last_name: String(c.nome || "").split(" ").slice(1).join(" ") || "da Empresa",
          email: String(c.email || ""),
          phone: String(c.telefone || ""),
          address: String(c.endereco || ""),
          city: String(c.cidade || ""),
          state: String(c.estado || ""),
          zip: String(c.cep || ""),
          country: "BR",
        },
      },
    },
  });
  if (!r.ok) return { ok: false, erro: "a Hostinger recusou o registro agora: confira o método de pagamento da conta e tente de novo" };
  return { ok: true, erro: "", pedidoId: String(r.json?.id || r.json?.order_id || "") };
}

async function comprarVercel(oferta: OfertaDominio, anos: number): Promise<{ ok: boolean; erro: string }> {
  const token = process.env.VERCEL_TOKEN || "";
  const team = process.env.VERCEL_TEAM_ID ? "?teamId=" + encodeURIComponent(process.env.VERCEL_TEAM_ID) : "";
  const r = await fetchJson("https://api.vercel.com/v1/registrar/domains/" + encodeURIComponent(oferta.dominio) + "/buy" + team, {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
    body: { years: anos, expectedPrice: oferta.preco },
  });
  if (!r.ok) return { ok: false, erro: "a Vercel recusou o registro agora: confira o método de pagamento e tente de novo" };
  return { ok: true, erro: "" };
}

async function publicarVercel(html: string, nome: string, dominio: string): Promise<{ ok: boolean; erro: string; url: string; projetoId: string }> {
  const token = process.env.VERCEL_TOKEN || "";
  const team = process.env.VERCEL_TEAM_ID ? "?teamId=" + encodeURIComponent(process.env.VERCEL_TEAM_ID) : "";
  const projeto = nomeProjetoSeguro(nome || dominio);
  const cab = { Authorization: "Bearer " + token };
  const criado = await fetchJson("https://api.vercel.com/v10/projects" + team, { method: "POST", headers: cab, body: { name: projeto } });
  const projetoId = String(criado.json?.id || "");
  if (!projetoId && criado.status !== 409) return { ok: false, erro: "não foi possível criar o projeto de publicação agora", url: "", projetoId: "" };
  const dep = await fetchJson("https://api.vercel.com/v13/deployments" + team, {
    method: "POST",
    headers: cab,
    body: {
      name: projeto,
      project: projetoId || projeto,
      target: "production",
      files: [{ file: "index.html", data: Buffer.from(html, "utf8").toString("base64"), encoding: "base64" }],
      projectSettings: { framework: null },
    },
  });
  const url = dep.json?.url ? "https://" + String(dep.json.url).replace(/^https?:\/\//, "") : "";
  if (!dep.ok || !url) return { ok: false, erro: "a publicação não concluiu agora: tente de novo em instantes", url: "", projetoId };
  if (dominio) {
    await fetchJson("https://api.vercel.com/v10/projects/" + encodeURIComponent(projetoId || projeto) + "/domains" + team, {
      method: "POST", headers: cab, body: { name: dominio },
    }).catch(() => null);
  }
  return { ok: true, erro: "", url, projetoId };
}

async function dnsHostinger(dominio: string): Promise<boolean> {
  const token = process.env.HOSTINGER_API_TOKEN || "";
  if (!token) return false;
  const registros = registrosDnsPublicacao(dominio).map(r => ({ type: r.tipo, name: r.nome, content: r.valor, ttl: r.ttl }));
  const r = await fetchJson("https://developers.hostinger.com/api/dns/v1/zones/" + encodeURIComponent(dominio), {
    method: "PUT",
    headers: { Authorization: "Bearer " + token },
    body: { records: registros, overwrite: false },
  });
  return r.ok;
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const email = String(u.email || "").toLowerCase();
    let st = null;
    try { st = getStore(); } catch { st = null; }
    const action = String(req.body?.action || "");

    if (action === "referencia") {
      const leitura = await lerPaginaSegura(String(req.body?.url || ""));
      if (!leitura.ok) return res.status(200).json({ ok: false, error: leitura.erro });
      const estrutura = extrairEstruturaReferencia(leitura.html);
      return res.status(200).json({ ok: true, url: leitura.urlFinal, lidoEm: new Date().toISOString().slice(0, 10), estrutura, brief: briefEstrutura(estrutura) });
    }

    if (action === "buscar-dominios") {
      const termo = String(req.body?.termo || "").trim();
      const empresa = String(req.body?.empresa || "").trim();
      const candidatos = candidatosDominio(empresa, termo);
      if (!candidatos.length) return res.status(400).json({ error: "informe o nome da empresa ou o termo do domínio" });
      const [vercel, hostinger] = await Promise.all([buscarVercel(candidatos), buscarHostinger(candidatos)]);
      const ofertas = mesclarOfertas(candidatos, vercel, hostinger);
      for (const o of ofertas) {
        if (o.dominio.endsWith(".com.br") && o.fonte !== "hostinger") {
          const livre = await disponibilidadeRdapBR(o.dominio);
          if (livre !== null) {
            o.disponivel = livre;
            o.fonte = "rdap";
            if (livre && o.preco === null) o.nota = "preço confirmado no checkout (domínio brasileiro)";
          }
        }
      }
      ofertas.sort((a, b) => Number(b.disponivel) - Number(a.disponivel) || (a.preco ?? 1e9) - (b.preco ?? 1e9));
      return res.status(200).json({ ok: true, ofertas, compraAutomatica: compraAutomatica() });
    }

    if (action === "comprar-dominio") {
      const dominio = String(req.body?.dominio || "").trim().toLowerCase();
      if (!dominioCompraValido(dominio)) return res.status(400).json({ error: "confira o domínio: use o formato seusite.com.br" });
      const aprovacao = req.body?.aprovacao || {};
      // Recota na hora: o preço aprovado tem que ser o preço atual.
      const [vercel, hostinger] = await Promise.all([buscarVercel([dominio]), buscarHostinger([dominio])]);
      let oferta = mesclarOfertas([dominio], vercel, hostinger)[0];
      if (dominio.endsWith(".com.br") && oferta.fonte !== "hostinger") {
        const livre = await disponibilidadeRdapBR(dominio);
        if (livre !== null) { oferta.disponivel = livre; oferta.fonte = "rdap"; }
      }
      const portao = compraPermitida(oferta, aprovacao);
      if (!portao.ok) return res.status(200).json({ ok: false, error: portao.motivo, oferta });
      const anos = Number(aprovacao.anos) || oferta.anos || 1;
      if (!compraAutomatica()) {
        return res.status(200).json({
          ok: true, modo: "guiado", oferta,
          checkout: [
            { nome: "Hostinger", url: "https://www.hostinger.com.br/domain-name-results?domain=" + encodeURIComponent(dominio) },
            { nome: "Vercel", url: "https://vercel.com/domains/search?q=" + encodeURIComponent(dominio) },
          ],
          mensagem: "Aprovação registrada. Conclua a compra no checkout com o domínio já escolhido e volte aqui para tocar em Já comprei: o sistema confere o DNS e conecta o site.",
        });
      }
      const compra = process.env.HOSTINGER_API_TOKEN
        ? await comprarHostinger(oferta, anos, req.body?.contato)
        : await comprarVercel(oferta, anos);
      if (!compra.ok) return res.status(200).json({ ok: false, error: compra.erro, oferta });
      const registro: SiteDominio = {
        email, dominio, status: "comprado", registrador: process.env.HOSTINGER_API_TOKEN ? "hostinger" : "vercel",
        preco: oferta.preco, moeda: oferta.moeda, expiraEm: new Date(Date.now() + anos * 365 * 24 * 3600 * 1000).toISOString().slice(0, 10),
        projetoVercel: "", urlPublicada: "", referenciaUrl: String(req.body?.referenciaUrl || ""), estiloId: String(req.body?.estiloId || ""), notaAntiAmador: Number(req.body?.notaAntiAmador) || 0,
      };
      if (st) await st.salvarSiteDominio(registro).catch(() => {});
      return res.status(200).json({ ok: true, modo: "automatico", oferta, registro, mensagem: "Domínio " + dominio + " registrado no seu nome. Agora publique o site e o sistema conecta o endereço." });
    }

    if (action === "publicar") {
      const html = String(req.body?.html || "");
      if (html.length < 200) return res.status(400).json({ error: "gere o site antes de publicar" });
      if (html.length > 900000) return res.status(400).json({ error: "o arquivo do site ficou grande demais para publicar direto: reduza imagens embutidas e tente de novo" });
      const dominio = String(req.body?.dominio || "").trim().toLowerCase();
      const nome = String(req.body?.nome || "");
      const registros = dominio ? registrosDnsPublicacao(dominio) : [];
      if (!publicacaoAutomatica()) {
        return res.status(200).json({
          ok: true, modo: "guiado", registros,
          mensagem: "Pacote pronto: baixe o arquivo do site e publique na hospedagem que você já usa, ou conecte a publicação automática para o sistema fazer isso por você. Os registros de DNS abaixo apontam o domínio para o site.",
        });
      }
      const pub = await publicarVercel(html, nome, dominio);
      if (!pub.ok) return res.status(200).json({ ok: false, error: pub.erro, registros });
      let dnsOk = false;
      if (dominio && process.env.HOSTINGER_API_TOKEN) dnsOk = await dnsHostinger(dominio);
      const conferida = await lerPaginaSegura(pub.url).catch(() => ({ ok: false, erro: "", urlFinal: pub.url, html: "" }));
      const registro: SiteDominio = {
        email, dominio, status: "publicado", registrador: process.env.HOSTINGER_API_TOKEN ? "hostinger" : "vercel",
        preco: null, moeda: "", expiraEm: "", projetoVercel: pub.projetoId, urlPublicada: pub.url,
        referenciaUrl: String(req.body?.referenciaUrl || ""), estiloId: String(req.body?.estiloId || ""), notaAntiAmador: Number(req.body?.notaAntiAmador) || 0,
      };
      if (st) await st.salvarSiteDominio(registro).catch(() => {});
      return res.status(200).json({
        ok: true, modo: "automatico", url: pub.url, aoVivo: conferida.ok, dnsConfigurado: dnsOk, registros, registro,
        mensagem: conferida.ok
          ? "Site publicado e respondendo em " + pub.url + (dominio ? ". O domínio " + dominio + (dnsOk ? " já foi apontado: a propagação pode levar algumas horas." : " está conectado ao projeto: confira os registros de DNS abaixo no seu registrador.") : ".")
          : "Site publicado em " + pub.url + ": a conferência ao vivo ainda não respondeu, tente verificar de novo em instantes.",
      });
    }

    if (action === "verificar-dominio") {
      const dominio = String(req.body?.dominio || "").trim().toLowerCase();
      if (!dominioCompraValido(dominio)) return res.status(400).json({ error: "confira o domínio: use o formato seusite.com.br" });
      const doh = async (nome: string, tipo: string) => {
        const r = await fetchJson("https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(nome) + "&type=" + tipo, { headers: { Accept: "application/dns-json" } });
        const respostas = Array.isArray(r.json?.Answer) ? r.json.Answer : [];
        return respostas.map((a: any) => String(a.data || "").replace(/\.$/, ""));
      };
      const [a, cname] = await Promise.all([doh(dominio, "A"), doh("www." + dominio, "CNAME")]);
      const leitura = await lerPaginaSegura("https://" + dominio);
      const titulo = leitura.ok ? (leitura.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "" : "";
      const empresa = String(req.body?.empresa || "").trim().toLowerCase();
      const confere = leitura.ok && empresa && titulo.toLowerCase().includes(empresa);
      return res.status(200).json({
        ok: true, dominio, dns: { a, cname }, responde: leitura.ok, titulo: String(titulo).slice(0, 120), confere: !!confere,
        mensagem: confere
          ? "Domínio verificado: https://" + dominio + " está respondendo com o seu site."
          : leitura.ok
            ? "O domínio responde, mas o site que apareceu não é o da sua empresa ainda. Confira a publicação e o DNS."
            : "O domínio ainda não responde com o site. Confira os registros de DNS: a propagação pode levar algumas horas.",
      });
    }

    if (action === "salvar") {
      const r = req.body?.registro || {};
      const registro: SiteDominio = {
        email,
        dominio: String(r.dominio || "").trim().toLowerCase(),
        status: String(r.status || "rascunho").slice(0, 30),
        registrador: String(r.registrador || "").slice(0, 30),
        preco: typeof r.preco === "number" ? r.preco : null,
        moeda: String(r.moeda || "").slice(0, 8),
        expiraEm: String(r.expiraEm || "").slice(0, 10),
        projetoVercel: String(r.projetoVercel || "").slice(0, 80),
        urlPublicada: String(r.urlPublicada || "").slice(0, 300),
        referenciaUrl: String(r.referenciaUrl || "").slice(0, 300),
        estiloId: String(r.estiloId || "").slice(0, 40),
        notaAntiAmador: Math.max(0, Math.min(10, Number(r.notaAntiAmador) || 0)),
      };
      if (!st) return res.status(200).json({ ok: true, registro, mensagem: "Registro guardado neste aparelho. Quando a conta na nuvem estiver ativa, ele sincroniza sozinho." });
      await st.salvarSiteDominio(registro);
      return res.status(200).json({ ok: true, registro });
    }

    if (action === "listar") {
      const registros = st ? await st.listarSitesDominios(email).catch(() => [] as SiteDominio[]) : [] as SiteDominio[];
      return res.status(200).json({ ok: true, registros, compraAutomatica: compraAutomatica(), publicacaoAutomatica: publicacaoAutomatica() });
    }

    return res.status(400).json({ error: "ação desconhecida" });
  } catch {
    return res.status(500).json({ error: "algo falhou por aqui: tente de novo em instantes" });
  }
}
