/**
 * POST /api/pesquisa: leitura de site e de fontes (parte 3).
 * Ações:
 * - "ler-site": { url } lê uma página pública e devolve a estrutura
 *   (título, descrição, títulos internos, amostra de texto, links e
 *   imagens), para a auditoria de site e de texto apontar problemas.
 * - "fontes": { urls } lê até 3 páginas e devolve trechos com a fonte
 *   citada (endereço e data da leitura), para a pesquisa verificável.
 * - "cnpj": { cnpj } consulta o cadastro público da empresa na BrasilAPI
 *   (dado público da Receita Federal, sem chave) e devolve nome, cidade,
 *   atividade e situação, com a fonte e a data da consulta.
 * - "cep": { cep } consulta o endereço público do CEP na BrasilAPI.
 * Só endereços públicos http/https: endereços internos, locais e de
 * metadados são recusados, cada redirecionamento é conferido de novo e
 * a leitura tem teto de tamanho e de tempo. Nada é raspado de buscador:
 * só a página que o usuário informou. Nada é publicado aqui.
 */
import { usuarioDaSessao } from "../auth";
import { cors, type Req, type Res } from "../http";

const LIMITE_HTML = 600000;
const TEMPO_LIMITE_MS = 12000;

/** Pura, testável: o endereço pode ser lido? Recusa interno/local/metadados. */
export function urlSegura(url: unknown): { ok: boolean; erro: string; url: string } {
  const bruto = String(url || "").trim();
  if (!bruto) return { ok: false, erro: "informe o endereço do site", url: "" };
  let u: URL;
  try {
    u = new URL(bruto);
  } catch {
    return { ok: false, erro: "endereço inválido: confira o link", url: "" };
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return { ok: false, erro: "use um endereço http ou https", url: "" };
  if (u.username || u.password) return { ok: false, erro: "endereço com senha embutida não é aceito", url: "" };
  const host = u.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host === "metadata.google.internal") {
    return { ok: false, erro: "endereço interno não pode ser lido", url: "" };
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]), b = Number(ipv4[2]);
    const privado = a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224;
    if (privado) return { ok: false, erro: "endereço interno não pode ser lido", url: "" };
  }
  if (host.includes(":") || host.startsWith("[")) return { ok: false, erro: "endereço interno não pode ser lido", url: "" };
  if (!host.includes(".")) return { ok: false, erro: "endereço incompleto: use o domínio completo", url: "" };
  return { ok: true, erro: "", url: u.toString() };
}

function limparTexto(s: string): string {
  return String(s || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function semTags(html: string): string {
  return limparTexto(String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "));
}

export interface EstruturaSite {
  titulo: string;
  descricao: string;
  idioma: string;
  temViewport: boolean;
  h1: string[];
  titulosInternos: { nivel: number; texto: string }[];
  paragrafos: string[];
  palavras: number;
  links: { texto: string; href: string }[];
  imagens: { alt: string; temAlt: boolean }[];
  botoes: string[];
  temFormulario: boolean;
  camposFormulario: number;
  temDadosEstruturados: boolean;
}

/** Pura, testável: extrai a estrutura de uma página a partir do HTML. */
export function extrairEstruturaHTML(html: string): EstruturaSite {
  const h = String(html || "").slice(0, LIMITE_HTML);
  const titulo = limparTexto((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
  const descricao = limparTexto((h.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) || h.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i) || [])[1] || "");
  const idioma = String((h.match(/<html[^>]+lang=["']([^"']+)["']/i) || [])[1] || "").trim();
  const temViewport = /<meta[^>]+name=["']viewport["']/i.test(h);
  const h1: string[] = [];
  const titulosInternos: { nivel: number; texto: string }[] = [];
  const reTitulo = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = reTitulo.exec(h)) && titulosInternos.length < 40) {
    const texto = semTags(m[2]).slice(0, 160);
    if (!texto) continue;
    const nivel = Number(m[1]);
    titulosInternos.push({ nivel, texto });
    if (nivel === 1) h1.push(texto);
  }
  const paragrafos: string[] = [];
  const rePar = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  while ((m = rePar.exec(h)) && paragrafos.length < 12) {
    const texto = semTags(m[1]).slice(0, 400);
    if (texto.length >= 20) paragrafos.push(texto);
  }
  const textoTodo = semTags(h);
  const palavras = textoTodo ? textoTodo.split(/\s+/).filter(Boolean).length : 0;
  const links: { texto: string; href: string }[] = [];
  const reLink = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  while ((m = reLink.exec(h)) && links.length < 30) {
    const href = String(m[1] || "").trim();
    if (!href || href.startsWith("#") || href.toLowerCase().startsWith("javascript:")) continue;
    links.push({ texto: semTags(m[2]).slice(0, 80), href: href.slice(0, 300) });
  }
  const imagens: { alt: string; temAlt: boolean }[] = [];
  const reImg = /<img([^>]*)>/gi;
  while ((m = reImg.exec(h)) && imagens.length < 30) {
    const attrs = String(m[1] || "");
    const alt = limparTexto((attrs.match(/alt=["']([^"']*)["']/i) || [])[1] || "");
    imagens.push({ alt: alt.slice(0, 160), temAlt: alt.length > 0 });
  }
  const botoes: string[] = [];
  const reBotao = /<(?:button|a)[^>]*>([\s\S]*?)<\/(?:button|a)>/gi;
  while ((m = reBotao.exec(h)) && botoes.length < 20) {
    const texto = semTags(m[1]).slice(0, 60);
    if (texto && /agend|cham|fale|whats|compr|pedir|orçamento|orcamento|começar|comecar|quero|garant|reserv/i.test(texto)) botoes.push(texto);
  }
  const camposFormulario = (h.match(/<(?:input|select|textarea)\b/gi) || []).length;
  return {
    titulo,
    descricao,
    idioma,
    temViewport,
    h1,
    titulosInternos,
    paragrafos,
    palavras,
    links,
    imagens,
    botoes,
    temFormulario: /<form\b/i.test(h),
    camposFormulario,
    temDadosEstruturados: /application\/ld\+json/i.test(h),
  };
}

async function lerPagina(url: string): Promise<{ ok: boolean; erro: string; urlFinal: string; html: string }> {
  let atual = url;
  for (let salto = 0; salto <= 3; salto++) {
    const segura = urlSegura(atual);
    if (!segura.ok) return { ok: false, erro: segura.erro, urlFinal: atual, html: "" };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TEMPO_LIMITE_MS);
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

/** Pura, testável: só os dígitos do CNPJ informado. */
export function normalizarCNPJ(v: unknown): string {
  return String(v || "").replace(/\D/g, "");
}

/** Pura, testável: confere os dois dígitos verificadores do CNPJ. */
export function cnpjValido(v: unknown): boolean {
  const c = normalizarCNPJ(v);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const digito = (base: string, pesos: number[]): number => {
    const soma = base.split("").reduce((acc, ch, i) => acc + Number(ch) * pesos[i], 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(c.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(c[12])) return false;
  const d2 = digito(c.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d2 === Number(c[13]);
}

/** Pura, testável: só os dígitos do CEP informado. */
export function normalizarCEP(v: unknown): string {
  return String(v || "").replace(/\D/g, "");
}

/** Pura, testável: o CEP tem 8 dígitos e não é uma sequência repetida. */
export function cepValido(v: unknown): boolean {
  const c = normalizarCEP(v);
  return c.length === 8 && !/^(\d)\1+$/.test(c);
}

async function consultarBrasilAPI(caminho: string): Promise<{ ok: boolean; dados: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TEMPO_LIMITE_MS);
  try {
    const r = await fetch("https://brasilapi.com.br/api/" + caminho, { signal: ctrl.signal, headers: { "User-Agent": "Elite360SystemAI/1.0 (consulta solicitada pelo dono da conta)", Accept: "application/json" } });
    if (!r.ok) return { ok: false, dados: null };
    return { ok: true, dados: await r.json().catch(() => null) };
  } catch {
    return { ok: false, dados: null };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const action = String(req.body?.action || "");
    const hoje = new Date().toISOString().slice(0, 10);

    if (action === "ler-site") {
      const lida = await lerPagina(String(req.body?.url || ""));
      if (!lida.ok) return res.status(400).json({ error: lida.erro });
      const estrutura = extrairEstruturaHTML(lida.html);
      return res.status(200).json({ ok: true, url: lida.urlFinal, lidoEm: hoje, estrutura });
    }

    if (action === "fontes") {
      const urls = (Array.isArray(req.body?.urls) ? req.body.urls : []).map((x: unknown) => String(x || "").trim()).filter(Boolean).slice(0, 3);
      if (!urls.length) return res.status(400).json({ error: "informe ao menos um endereço de fonte" });
      const fontes: { url: string; titulo: string; trecho: string; lidoEm: string; erro: string }[] = [];
      for (const url of urls) {
        const lida = await lerPagina(url);
        if (!lida.ok) {
          fontes.push({ url, titulo: "", trecho: "", lidoEm: hoje, erro: lida.erro });
          continue;
        }
        const e = extrairEstruturaHTML(lida.html);
        fontes.push({ url: lida.urlFinal, titulo: e.titulo, trecho: (e.descricao || e.paragrafos[0] || "").slice(0, 500), lidoEm: hoje, erro: "" });
      }
      return res.status(200).json({ ok: true, fontes });
    }

    if (action === "cnpj") {
      const cnpj = normalizarCNPJ(req.body?.cnpj);
      if (!cnpjValido(cnpj)) return res.status(400).json({ error: "CNPJ inválido: confira os números e tente de novo." });
      const consulta = await consultarBrasilAPI("cnpj/v1/" + cnpj);
      if (!consulta.ok || !consulta.dados) return res.status(400).json({ error: "a consulta pública não respondeu agora: tente de novo em instantes." });
      const j = consulta.dados;
      return res.status(200).json({
        ok: true,
        fonte: "BrasilAPI (cadastro público da Receita Federal)",
        consultadoEm: hoje,
        empresa: {
          cnpj,
          razaoSocial: String(j.razao_social || ""),
          nomeFantasia: String(j.nome_fantasia || ""),
          situacao: String(j.descricao_situacao_cadastral || ""),
          atividade: String(j.cnae_fiscal_descricao || ""),
          cidade: String(j.municipio || ""),
          uf: String(j.uf || ""),
          bairro: String(j.bairro || ""),
          cep: String(j.cep || ""),
          abertura: String(j.data_inicio_atividade || ""),
        },
      });
    }

    if (action === "cep") {
      const cep = normalizarCEP(req.body?.cep);
      if (!cepValido(cep)) return res.status(400).json({ error: "CEP inválido: confira os números e tente de novo." });
      const consulta = await consultarBrasilAPI("cep/v2/" + cep);
      if (!consulta.ok || !consulta.dados) return res.status(400).json({ error: "a consulta pública não respondeu agora: tente de novo em instantes." });
      const j = consulta.dados;
      return res.status(200).json({
        ok: true,
        fonte: "BrasilAPI (base pública de CEPs)",
        consultadoEm: hoje,
        endereco: {
          cep,
          logradouro: String(j.street || ""),
          bairro: String(j.neighborhood || ""),
          cidade: String(j.city || ""),
          uf: String(j.state || ""),
        },
      });
    }

    return res.status(400).json({ error: "ação inválida" });
  } catch {
    return res.status(500).json({ error: "falha ao ler a página" });
  }
}
