/**
 * Site Builder Pro — funções puras (PR 27).
 * Modelar Referência: extrai a ESTRUTURA de uma página pública (ordem e
 * tipos de seções, hierarquia de títulos, posição das chamadas, paleta e
 * fontes do CSS) sem copiar texto, imagens ou layout protegido: o brief
 * guarda só tipos de seção e contagens, nunca as frases da referência.
 * Domínios: candidatos a partir do nome da empresa, leitura das respostas
 * dos registradores (Vercel Registrar e Hostinger) e o portão de compra
 * (nunca compra sem aprovação explícita de domínio e preço exatos).
 * Publicação: registros de DNS padrão e nome de projeto seguro.
 * Tudo aqui é puro e testável; rede e sessão ficam no handler.
 */

export interface SecaoReferencia { tipo: string; nivel: number; ctas: number }
export interface EstruturaReferencia {
  secoes: SecaoReferencia[];
  hierarquia: { h1: number; h2: number; h3: number };
  ctas: { topo: boolean; meio: boolean; final: boolean; total: number };
  paleta: string[];
  fontes: string[];
  sinais: { temVideo: boolean; temFormulario: boolean; temPrecos: boolean; temFaq: boolean; temDepoimentos: boolean; imagens: number; menuFixo: boolean };
}

const LIMITE = 600000;

function textoLimpo(s: string): string {
  return String(s || "")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " ").trim();
}
function semTags(s: string): string {
  return textoLimpo(String(s || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "));
}

/** Pura: classifica uma seção pelo texto do título e das classes (só o tipo, nunca o texto). */
export function tipoDeSecao(titulo: string, classes: string): string {
  const t = (textoLimpo(titulo) + " " + String(classes || "")).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (/preco|price|planos|investimento|pricing/.test(t)) return "precos";
  if (/depoimento|testimonial|avaliac|review|clientes dizem|o que dizem/.test(t)) return "depoimentos";
  if (/perguntas|faq|duvidas/.test(t)) return "faq";
  if (/servico|service|o que fazemos|solucoes|produtos/.test(t)) return "servicos";
  if (/como funciona|processo|passo|etapas|how it works/.test(t)) return "processo";
  if (/beneficio|vantagen|por que|diferencia/.test(t)) return "beneficios";
  if (/sobre|quem somos|about|nossa historia|equipe|team/.test(t)) return "sobre";
  if (/contato|contact|fale|orcamento|agende/.test(t)) return "contato";
  if (/portfolio|projetos|trabalhos|galeria|cases|resultados/.test(t)) return "prova";
  if (/hero|banner|topo|header/.test(t)) return "topo";
  return "conteudo";
}

const RE_CTA = /agend|cham|fale|whats|compr|pedir|orcamento|comecar|quero|garant|reserv|assinar|contratar|get started|book|buy|contact/i;

function posicoesCtas(html: string): number[] {
  const pos: number[] = [];
  const re = /<(?:button|a)\b[^>]*>([\s\S]*?)<\/(?:button|a)>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const texto = semTags(m[1]).slice(0, 80);
    if (texto && RE_CTA.test(texto.normalize("NFD").replace(/[̀-ͯ]/g, ""))) pos.push(m.index);
  }
  return pos;
}

function contarCtas(html: string): number {
  return posicoesCtas(html).length;
}

/** Pura: paleta de cores do CSS por frequência, sem neutros óbvios. */
export function paletaDoCSS(html: string): string[] {
  const css = (String(html || "").match(/<style[\s\S]*?<\/style>/gi) || []).join(" ") + " " + (String(html || "").match(/style="[^"]*"/gi) || []).join(" ");
  const cont = new Map<string, number>();
  const re = /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    let hex = m[1].toLowerCase();
    if (hex.length === 3) hex = hex.split("").map(c => c + c).join("");
    const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    const neutro = (r === g && g === b) || (r > 245 && g > 245 && b > 245) || (r < 12 && g < 12 && b < 12);
    if (neutro) continue;
    const chave = "#" + hex;
    cont.set(chave, (cont.get(chave) || 0) + 1);
  }
  return [...cont.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => x[0]);
}

/** Pura: famílias de fonte declaradas no CSS (nomes genéricos de família, sem copiar arquivos). */
export function fontesDoCSS(html: string): string[] {
  const css = (String(html || "").match(/<style[\s\S]*?<\/style>/gi) || []).join(" ");
  const achadas: string[] = [];
  const re = /font-family\s*:\s*([^;}]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css)) && achadas.length < 4) {
    const primeira = textoLimpo(m[1].split(",")[0]).replace(/['"]/g, "").slice(0, 40);
    if (primeira && !achadas.includes(primeira)) achadas.push(primeira);
  }
  return achadas;
}

/** Pura, testável: extrai a estrutura de referência de um HTML público. */
export function extrairEstruturaReferencia(htmlBruto: string): EstruturaReferencia {
  const h = String(htmlBruto || "").slice(0, LIMITE);
  const hierarquia = { h1: 0, h2: 0, h3: 0 };
  const reTit = /<h([1-6])\b/gi;
  let m: RegExpExecArray | null;
  while ((m = reTit.exec(h))) {
    const n = Number(m[1]);
    if (n === 1) hierarquia.h1++; else if (n === 2) hierarquia.h2++; else if (n === 3) hierarquia.h3++;
  }
  // Seções: blocos <section>, <header>, <footer>, <main> e divs com título.
  const secoes: SecaoReferencia[] = [];
  const reSecao = /<(section|header|footer|main|article)\b([^>]*)>([\s\S]*?)(?=<\/(?:section|header|footer|main|article)>|<(?:section|header|footer|main|article)\b|$)/gi;
  while ((m = reSecao.exec(h)) && secoes.length < 14) {
    const tag = m[1].toLowerCase();
    const attrs = m[2] || "";
    const corpo = m[3] || "";
    const classes = (attrs.match(/class="([^"]*)"/i) || [])[1] || "";
    const titulo = semTags((corpo.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i) || [])[1] || "");
    let tipo = tipoDeSecao(titulo, classes + " " + tag);
    if (tag === "header" && secoes.length === 0) tipo = "topo";
    if (tag === "footer") tipo = "rodape";
    if (tipo === "conteudo" && !titulo && corpo.length < 200) continue;
    secoes.push({ tipo, nivel: tag === "header" ? 1 : 2, ctas: contarCtas(corpo) });
  }
  if (!secoes.length || secoes[0].tipo !== "topo") secoes.unshift({ tipo: "topo", nivel: 1, ctas: contarCtas(h.slice(0, Math.floor(h.length / 4))) });
  const corpoInicio = Math.max(0, h.toLowerCase().indexOf("<body"));
  const posCtas = posicoesCtas(h.slice(corpoInicio));
  const terco = Math.floor((h.length - corpoInicio) / 3) || 1;
  const ctas = {
    topo: posCtas.some(p => p < terco),
    meio: posCtas.some(p => p >= terco && p < terco * 2),
    final: posCtas.some(p => p >= terco * 2),
    total: posCtas.length,
  };
  const textoTodo = semTags(h).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return {
    secoes,
    hierarquia,
    ctas,
    paleta: paletaDoCSS(h),
    fontes: fontesDoCSS(h),
    sinais: {
      temVideo: /<video\b|youtube\.com\/embed|vimeo\.com/i.test(h),
      temFormulario: /<form\b/i.test(h),
      temPrecos: secoes.some(s => s.tipo === "precos") || /R\$\s?\d/.test(textoTodo),
      temFaq: secoes.some(s => s.tipo === "faq") || /<details\b/i.test(h),
      temDepoimentos: secoes.some(s => s.tipo === "depoimentos"),
      imagens: (h.match(/<img\b/gi) || []).length,
      menuFixo: /position\s*:\s*(fixed|sticky)/i.test(h),
    },
  };
}

const ROTULOS_SECAO: Record<string, string> = {
  topo: "Topo com promessa e chamada", servicos: "Serviços", beneficios: "Benefícios", processo: "Como funciona",
  prova: "Prova e bastidores", depoimentos: "Depoimentos de clientes", precos: "Planos e investimento",
  faq: "Perguntas frequentes", sobre: "Sobre a empresa", contato: "Contato e chamada final", conteudo: "Bloco de conteúdo", rodape: "Rodapé",
};

/** Pura: brief de estrutura para modelar (receita de seções, sem texto da referência). */
export function briefEstrutura(ref: EstruturaReferencia): { receita: string[]; rotulos: string[]; resumo: string; ctas: EstruturaReferencia["ctas"]; paleta: string[]; fontes: string[] } {
  const receita: string[] = [];
  for (const s of ref.secoes) {
    if (s.tipo === "rodape" || s.tipo === "conteudo") continue;
    if (!receita.includes(s.tipo)) receita.push(s.tipo);
  }
  if (!receita.length || receita[0] !== "topo") receita.unshift("topo");
  if (!receita.includes("contato")) receita.push("contato");
  const rotulos = receita.map(t => ROTULOS_SECAO[t] || t);
  const resumo = "Estrutura modelada: " + rotulos.join(" → ") + ". Chamadas de ação no " +
    [ref.ctas.topo ? "topo" : "", ref.ctas.meio ? "meio" : "", ref.ctas.final ? "final" : ""].filter(Boolean).join(", ") +
    " (" + ref.ctas.total + " no total). O conteúdo nasce original, com a sua marca e a linguagem do seu nicho: a referência empresta só a estrutura.";
  return { receita, rotulos, resumo, ctas: ref.ctas, paleta: ref.paleta, fontes: ref.fontes };
}

// ---------- Domínios ----------

export const TLDS_DOMINIO = ["com.br", "com", "net", "store", "online"];

export function slugDominio(texto: string): string {
  return String(texto || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "").slice(0, 40);
}

/** Pura: candidatos de domínio a partir do nome da empresa ou do termo digitado. */
export function candidatosDominio(nome: string, termo?: string): string[] {
  const base = slugDominio(termo || nome);
  if (!base) return [];
  const bases = [base];
  const semSufixo = base.replace(/(ltda|me|eireli|sa)$/, "");
  if (semSufixo && semSufixo !== base) bases.push(semSufixo);
  const comHifen = String(termo || nome || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  if (comHifen && comHifen !== base) bases.push(comHifen);
  const saida: string[] = [];
  for (const b of bases) for (const tld of TLDS_DOMINIO) {
    const d = b + "." + tld;
    if (!saida.includes(d)) saida.push(d);
  }
  return saida.slice(0, 15);
}

export interface OfertaDominio {
  dominio: string;
  disponivel: boolean;
  preco: number | null;
  renovacao: number | null;
  moeda: string;
  anos: number;
  premium: boolean;
  fonte: "vercel" | "hostinger" | "rdap";
  itemId?: string;
  nota?: string;
}

/** Pura: lê a resposta da busca do Vercel Registrar (formato verificado ao vivo). */
export function normalizarBuscaVercel(json: unknown): OfertaDominio[] {
  const resultados = Array.isArray((json as any)?.results) ? (json as any).results : Array.isArray(json) ? json : [];
  return resultados.map((r: any) => ({
    dominio: String(r.domain || "").toLowerCase(),
    disponivel: r.available === true,
    preco: typeof r.price === "number" ? r.price : null,
    renovacao: typeof r.renewalPrice === "number" ? r.renewalPrice : null,
    moeda: "USD",
    anos: typeof r.years === "number" ? r.years : 1,
    premium: r.premium === true,
    fonte: "vercel" as const,
  })).filter((o: OfertaDominio) => o.dominio.includes("."));
}

/** Pura: lê a resposta de disponibilidade da Hostinger (itens com preço e item_id). */
export function normalizarDisponibilidadeHostinger(json: unknown): OfertaDominio[] {
  const itens = Array.isArray(json) ? json : Array.isArray((json as any)?.data) ? (json as any).data : [];
  return itens.map((r: any) => {
    const precoBruto = r?.price?.price ?? r?.price ?? r?.firstPeriodPrice ?? null;
    const renovBruto = r?.price?.renewalPrice ?? r?.renewalPrice ?? null;
    const paraNumero = (v: unknown) => {
      if (typeof v === "number") return v > 1000 ? Math.round(v) / 100 : v;
      const n = Number(String(v || "").replace(/[^0-9.,]/g, "").replace(",", "."));
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    return {
      dominio: String(r?.domain || r?.name || "").toLowerCase(),
      disponivel: r?.available !== false && r?.isAvailable !== false,
      preco: paraNumero(precoBruto),
      renovacao: paraNumero(renovBruto),
      moeda: String(r?.price?.currency || r?.currency || "BRL").toUpperCase(),
      anos: 1,
      premium: r?.isPremium === true || r?.premium === true,
      fonte: "hostinger" as const,
      itemId: r?.item_id ? String(r.item_id) : r?.itemId ? String(r.itemId) : undefined,
    };
  }).filter((o: OfertaDominio) => o.dominio.includes("."));
}

export interface AprovacaoCompra { explicita?: boolean; dominio?: string; preco?: number | null; moeda?: string; anos?: number }

/**
 * Pura, portão de compra: só passa com aprovação explícita do domínio e do
 * preço exatos mostrados na tela. Preço divergente do cotado bloqueia.
 */
export function compraPermitida(oferta: OfertaDominio, aprovacao: AprovacaoCompra): { ok: boolean; motivo: string } {
  if (!oferta || !oferta.dominio) return { ok: false, motivo: "escolha um domínio da lista para continuar" };
  if (!oferta.disponivel) return { ok: false, motivo: "esse domínio não está disponível: escolha outro da lista" };
  if (!aprovacao || aprovacao.explicita !== true) return { ok: false, motivo: "a compra só acontece com a sua aprovação explícita na tela de confirmação" };
  if (String(aprovacao.dominio || "").toLowerCase() !== oferta.dominio.toLowerCase()) return { ok: false, motivo: "o domínio aprovado não é o mesmo da oferta: confira a tela de confirmação" };
  if (oferta.preco !== null && oferta.preco !== undefined) {
    const aprovado = typeof aprovacao.preco === "number" ? aprovacao.preco : null;
    if (aprovado === null || Math.abs(aprovado - oferta.preco) > 0.01) return { ok: false, motivo: "o preço mudou desde a cotação: revise o valor atual e aprove de novo" };
  }
  const anos = Number(aprovacao.anos) || oferta.anos || 1;
  if (anos < 1 || anos > 10) return { ok: false, motivo: "período de registro inválido: escolha de 1 a 10 anos" };
  return { ok: true, motivo: "" };
}

/** Pura: registros de DNS para apontar o domínio à publicação. */
export function registrosDnsPublicacao(dominio: string): { tipo: string; nome: string; valor: string; ttl: number }[] {
  const d = String(dominio || "").trim().toLowerCase();
  if (!d.includes(".")) return [];
  return [
    { tipo: "A", nome: "@", valor: "76.76.21.21", ttl: 3600 },
    { tipo: "CNAME", nome: "www", valor: "cname.vercel-dns.com", ttl: 3600 },
  ];
}

/** Pura: nome de projeto seguro a partir da empresa ou do domínio. */
export function nomeProjetoSeguro(base: string): string {
  const s = String(base || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return s || "site-empresa";
}

/** Pura: o domínio tem formato válido para compra/publicação? */
export function dominioCompraValido(dominio: string): boolean {
  const d = String(dominio || "").trim().toLowerCase();
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d) && d.length >= 4 && d.length <= 80;
}
