/**
 * Editores Pro (PR 27): foto e vídeo profissionais, tudo grátis.
 * Foto: Photopea (editor profissional no navegador, sem chave, arquivos
 * locais até exportar) como editor principal; Adobe Photoshop API como
 * opção quando as credenciais centrais existirem. Vídeo: edição
 * automática no sistema (silêncios fora, cortes automáticos, efeitos,
 * legendas, música) por comando de voz, com saída polida; CapCut e
 * Edits não têm API pública, então entram como handoff guiado honesto:
 * pacote pronto em um toque, links para abrir e fluxo de importar o
 * vídeo final de volta. Nunca fingir conexão que não existe.
 * Builders puros e testáveis; o I/O fica nos handlers.
 */

export interface OpPhotoshop { id: string; nome: string; beneficio: string; endpoint: string; custoDeclarado: string }

export const OPS_PHOTOSHOP: OpPhotoshop[] = [
  { id: "remover-fundo", nome: "Remover fundo", beneficio: "produto e retrato recortados com borda limpa, prontos para arte e catálogo", endpoint: "https://image.adobe.io/pie/psdService/removeBackground", custoDeclarado: "operação de imagem Adobe" },
  { id: "recorte-inteligente", nome: "Recorte inteligente por formato", beneficio: "a mesma foto nos formatos de feed, story e catálogo sem cortar o assunto", endpoint: "https://image.adobe.io/pie/psdService/renditionCreate", custoDeclarado: "operação de imagem Adobe" },
  { id: "texto-logo", nome: "Texto e logo sobre a foto", beneficio: "headline e logo da sua empresa aplicados com o padrão da marca", endpoint: "https://image.adobe.io/pie/psdService/documentOperations", custoDeclarado: "operação de imagem Adobe" },
  { id: "exportar-lote", nome: "Exportar em lote", beneficio: "todas as fotos tratadas exportadas de uma vez nos tamanhos certos", endpoint: "https://image.adobe.io/pie/psdService/renditionCreate", custoDeclarado: "operação de imagem Adobe" },
];

export function opPhotoshopPorId(id: string): OpPhotoshop | null {
  return OPS_PHOTOSHOP.find(o => o.id === String(id || "").trim()) || null;
}

/** Pura: monta o corpo da chamada Photoshop API (fixture-testável). */
export function montarPedidoPhotoshop(opId: string, entrada: { href: string; formato?: string; largura?: number; altura?: number; texto?: string }): { url: string; corpo: Record<string, unknown> } | null {
  const op = opPhotoshopPorId(opId);
  const href = String(entrada.href || "").trim();
  if (!op || !/^https:\/\//.test(href)) return null;
  if (op.id === "remover-fundo") {
    return { url: op.endpoint, corpo: { input: { href, storage: "external" }, output: { href: "", storage: "external", type: "image/png" } } };
  }
  if (op.id === "recorte-inteligente" || op.id === "exportar-lote") {
    const w = Math.max(64, Math.min(4096, Number(entrada.largura) || 1080));
    const h = Math.max(64, Math.min(4096, Number(entrada.altura) || 1350));
    return { url: op.endpoint, corpo: { input: { href, storage: "external" }, outputs: [{ href: "", storage: "external", type: entrada.formato === "png" ? "image/png" : "image/jpeg", width: w, height: h }] } };
  }
  return { url: op.endpoint, corpo: { inputs: [{ href, storage: "external" }], options: { layers: [{ add: { text: { content: String(entrada.texto || "").slice(0, 120) } } }] }, outputs: [{ href: "", storage: "external", type: "image/png" }] } };
}

/** Pura: token Adobe (client credentials) — corpo da troca, sem segredo vazado. */
export function corpoTokenAdobe(clientId: string, clientSecret: string, orgId: string): Record<string, string> {
  return { grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret, scope: "openid,AdobeID,read_organizations,additional_info.projectedProductContext,additional_info.roles,creative_sdk,openid", org_id: orgId };
}

/** Pura: lê a resposta de job da Adobe (status + saída). */
export function lerJobAdobe(j: any): { status: string; saida: string } {
  const status = String(j?.status || j?.outputs?.[0]?.status || "").toLowerCase();
  const saida = String(j?.output?.href || j?.outputs?.[0]?.href || "").trim();
  return { status: status || "desconhecido", saida };
}

// ---------- Vídeo profissional por templates ----------

export interface TemplateVideoPro { id: string; nome: string; beneficio: string; abertura: string; legenda: string; transicao: string; cor: string; ritmo: string; formatos: string[] }

export const TEMPLATES_VIDEO_PRO: TemplateVideoPro[] = [
  { id: "venda-direta", nome: "Venda direta", beneficio: "abertura forte com a promessa, prova no meio e chamada no fim", abertura: "titulo-grande", legenda: "palavra-a-palavra", transicao: "corte-seco", cor: "viva", ritmo: "rapido", formatos: ["9:16", "4:5", "1:1"] },
  { id: "autoridade", nome: "Autoridade e bastidores", beneficio: "tom de especialista: nome e cargo na tela, legenda limpa e cor de cinema", abertura: "lower-third", legenda: "frase-limpa", transicao: "suave", cor: "cinema", ritmo: "calmo", formatos: ["9:16", "16:9"] },
  { id: "antes-depois", nome: "Antes e depois", beneficio: "comparação lado a lado com o resultado em destaque", abertura: "comparacao", legenda: "destaque-resultado", transicao: "deslize", cor: "natural", ritmo: "medio", formatos: ["9:16", "4:5"] },
  { id: "tour-imovel", nome: "Tour e visita guiada", beneficio: "câmera passeando pelo espaço com chamadas de cada ambiente", abertura: "mapa-ambientes", legenda: "ambiente", transicao: "panoramica", cor: "clara", ritmo: "calmo", formatos: ["9:16", "16:9"] },
  { id: "cardapio-vivo", nome: "Cardápio vivo", beneficio: "pratos em close com preço e chamada de pedido", abertura: "close-prato", legenda: "preco-destaque", transicao: "zoom", cor: "quente", ritmo: "rapido", formatos: ["9:16", "1:1"] },
  { id: "aula-curta", nome: "Aula curta", beneficio: "ensina um ponto em até 60 segundos com passos numerados na tela", abertura: "passos", legenda: "passo-a-passo", transicao: "corte-seco", cor: "natural", ritmo: "medio", formatos: ["9:16", "16:9"] },
];

export function templateVideoPorId(id: string): TemplateVideoPro | null {
  return TEMPLATES_VIDEO_PRO.find(t => t.id === String(id || "").trim()) || null;
}

export interface SpecVideoPro { templateId: string; formato: string; duracaoSeg: number; cenas: { inicio: number; fim: number; texto: string; legenda: string }[]; musica: string; efeitos?: string[]; marca: { empresa: string; corPrimaria: string } }

/** Pura: valida a spec do vídeo profissional antes de renderizar. */
export function validarSpecVideoPro(spec: Partial<SpecVideoPro> | null | undefined): { ok: boolean; erros: string[]; avisos: string[] } {
  const erros: string[] = [], avisos: string[] = [];
  const s = spec || ({} as Partial<SpecVideoPro>);
  const tpl = templateVideoPorId(String(s.templateId || ""));
  if (!tpl) erros.push("escolha um template de vídeo profissional");
  const formato = String(s.formato || "");
  if (tpl && !tpl.formatos.includes(formato)) erros.push("formato fora do template: use " + tpl.formatos.join(", "));
  const dur = Number(s.duracaoSeg);
  if (!Number.isFinite(dur) || dur < 3) erros.push("duração mínima de 3 segundos");
  if (Number.isFinite(dur) && dur > 300) erros.push("duração máxima de 5 minutos por vídeo");
  const cenas = Array.isArray(s.cenas) ? s.cenas : [];
  if (!cenas.length) erros.push("adicione pelo menos uma cena");
  let anterior = 0;
  cenas.forEach((c, i) => {
    const ini = Number(c.inicio), fim = Number(c.fim);
    if (!Number.isFinite(ini) || !Number.isFinite(fim) || fim <= ini) erros.push("cena " + (i + 1) + " com tempos inválidos");
    if (Number.isFinite(ini) && ini < anterior) erros.push("cena " + (i + 1) + " começa antes da anterior terminar");
    if (Number.isFinite(fim) && Number.isFinite(dur) && fim > dur + 0.5) erros.push("cena " + (i + 1) + " passa da duração do vídeo");
    if (!String(c.texto || "").trim() && !String(c.legenda || "").trim()) avisos.push("cena " + (i + 1) + " sem texto nem legenda: a tela fica vazia");
    if (Number.isFinite(fim)) anterior = fim;
  });
  const empresa = String(s.marca?.empresa || "").trim();
  if (!empresa) avisos.push("sem o nome da empresa na marca: o rodapé sai sem assinatura");
  const cor = String(s.marca?.corPrimaria || "").trim();
  if (cor && !/^#[0-9a-fA-F]{6}$/.test(cor)) erros.push("cor primária da marca inválida (use o formato #RRGGBB)");
  const efeitos = Array.isArray(s.efeitos) ? s.efeitos.map(String) : [];
  efeitos.forEach(e => { if (!EFEITOS_VIDEO.some(x => x.id === e)) erros.push("efeito desconhecido: " + e.slice(0, 30)); });
  return { ok: erros.length === 0, erros, avisos };
}

/** Pura: plano de renderização honesto (onde roda, o que falta). */
export function planoRenderVideo(spec: SpecVideoPro, diag: { fal: boolean; runway: boolean; webcodecs: boolean }): { caminho: "navegador" | "provedor" | "guiado"; motivo: string; etapas: string[] } {
  const etapas = ["montar as cenas do template", "aplicar legendas no estilo do template", "aplicar a cor e as transições", "mixar a trilha sob a voz", "exportar no formato escolhido"];
  if (diag.webcodecs) return { caminho: "navegador", motivo: "renderização profissional no seu navegador, com progresso visível", etapas };
  if (diag.fal || diag.runway) return { caminho: "provedor", motivo: "renderização pelos provedores de vídeo ligados, com custo declarado antes", etapas };
  return { caminho: "guiado", motivo: "spec pronta e validada: a renderização final entra com o navegador compatível ou o provedor de vídeo ligado", etapas };
}

// ---------- Photopea: editor principal (grátis, no navegador) ----------

/** Pura: URL de abertura do Photopea com a foto já carregada (arquivo fica no aparelho). */
export function urlPhotopea(urlImagem: string): string {
  const u = String(urlImagem || "").trim();
  if (!/^https:\/\//.test(u) && !/^data:image\//.test(u)) return "https://www.photopea.com";
  return "https://www.photopea.com#" + encodeURIComponent(JSON.stringify({ files: [u], environment: { lang: "pt", theme: 2 } }));
}

/** Pura: presets de exportação do editor de foto por destino. */
export const EXPORTS_FOTO: { id: string; nome: string; largura: number; altura: number; formato: string }[] = [
  { id: "feed-4x5", nome: "Feed retrato 4:5", largura: 1080, altura: 1350, formato: "jpg" },
  { id: "feed-1x1", nome: "Feed quadrado 1:1", largura: 1080, altura: 1080, formato: "jpg" },
  { id: "story-9x16", nome: "Story e Reels 9:16", largura: 1080, altura: 1920, formato: "jpg" },
  { id: "catalogo", nome: "Catálogo fundo limpo", largura: 1600, altura: 1600, formato: "png" },
];

// ---------- Edição automática de vídeo (estilo CapCut/Edits, dentro do sistema) ----------

export interface TrechoFala { inicio: number; fim: number; texto: string }

/** Pura: detecta silêncios entre trechos de fala (para tirar pausas mortas). */
export function detectarSilencios(trechos: TrechoFala[], duracaoSeg: number, minimoSeg = 0.7): { inicio: number; fim: number; duracao: number }[] {
  const ordenados = [...(trechos || [])].filter(t => Number.isFinite(t.inicio) && Number.isFinite(t.fim) && t.fim > t.inicio).sort((a, b) => a.inicio - b.inicio);
  const silencios: { inicio: number; fim: number; duracao: number }[] = [];
  let cursor = 0;
  for (const t of ordenados) {
    if (t.inicio - cursor >= minimoSeg) silencios.push({ inicio: Math.round(cursor * 100) / 100, fim: Math.round(t.inicio * 100) / 100, duracao: Math.round((t.inicio - cursor) * 100) / 100 });
    cursor = Math.max(cursor, t.fim);
  }
  const dur = Number(duracaoSeg) || 0;
  if (dur > 0 && dur - cursor >= minimoSeg) silencios.push({ inicio: Math.round(cursor * 100) / 100, fim: Math.round(dur * 100) / 100, duracao: Math.round((dur - cursor) * 100) / 100 });
  return silencios;
}

/** Pura: plano de cortes automáticos (mantém fala com respiro curto, corta o resto). */
export function planoCortesAutomaticos(trechos: TrechoFala[], duracaoSeg: number, respiroSeg = 0.25): { manter: { inicio: number; fim: number }[]; removidoSeg: number; duracaoFinal: number } {
  const ordenados = [...(trechos || [])].filter(t => Number.isFinite(t.inicio) && Number.isFinite(t.fim) && t.fim > t.inicio).sort((a, b) => a.inicio - b.inicio);
  const dur = Math.max(0, Number(duracaoSeg) || 0);
  const manter: { inicio: number; fim: number }[] = [];
  for (const t of ordenados) {
    const ini = Math.max(0, t.inicio - respiroSeg), fim = Math.min(dur || t.fim + respiroSeg, t.fim + respiroSeg);
    const ultimo = manter[manter.length - 1];
    if (ultimo && ini <= ultimo.fim + 0.3) ultimo.fim = Math.max(ultimo.fim, fim);
    else manter.push({ inicio: Math.round(ini * 100) / 100, fim: Math.round(fim * 100) / 100 });
  }
  const final = manter.reduce((s, m) => s + (m.fim - m.inicio), 0);
  return { manter, removidoSeg: Math.round(Math.max(0, dur - final) * 100) / 100, duracaoFinal: Math.round(final * 100) / 100 };
}

/** Efeitos e acabamentos com padrão polido (nada feio: margem segura, cor e transição suaves). */
export const EFEITOS_VIDEO: { id: string; nome: string; beneficio: string }[] = [
  { id: "zoom-suave", nome: "Zoom suave de aproximação", beneficio: "aproxima devagar para prender a atenção sem enjoar" },
  { id: "destaque-palavra", nome: "Destaque da palavra falada", beneficio: "a palavra do momento acende na legenda, estilo vídeo que prende" },
  { id: "barra-progresso", nome: "Barra de progresso", beneficio: "mostra quanto falta e segura quem assiste até o fim" },
  { id: "nome-na-tela", nome: "Nome e cargo na tela", beneficio: "quem fala aparece identificado com o padrão da marca" },
  { id: "cor-cinema", nome: "Cor de cinema", beneficio: "contraste e pele naturais, sem filtro exagerado" },
  { id: "transicao-suave", nome: "Transições suaves", beneficio: "cortes limpos entre cenas, sem piscar nem tremer" },
  { id: "musica-sob-voz", nome: "Música sob a voz", beneficio: "trilha abaixa sozinha quando você fala e sobe nas pausas" },
];

/** Pura: comando de voz/texto de edição vira ação estruturada. */
export function interpretarComandoEdicao(texto: string): { acao: string; detalhe: string; reconhecido: boolean } {
  const t = String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const regras: [RegExp, string, string][] = [
    [/tira(r)? (os )?silencio|remove(r)? (os )?silencio|sem pausa morta/, "tirar-silencios", "remover as pausas mortas e deixar o ritmo ágil"],
    [/corta(r)? (aqui|nesse ponto|neste ponto)|corte aqui/, "cortar-aqui", "cortar no ponto indicado"],
    [/cortes automaticos|edita(r)? automatico|monta(r)? o video/, "cortes-automaticos", "montar os cortes automaticamente a partir da fala"],
    [/coloca(r)? (um )?efeito|efeito de zoom|zoom/, "efeito-zoom-suave", "aplicar o zoom suave de aproximação"],
    [/legenda|legendar|coloca(r)? texto na tela/, "legendas", "gerar as legendas no estilo do template"],
    [/musica|trilha|som de fundo/, "musica", "colocar trilha de fundo com volume sob a voz"],
    [/cor|filtro|cinema|mais bonito|polir|acabamento/, "cor-cinema", "aplicar o acabamento de cor polido"],
    [/abertura|intro|comeco bonito/, "abertura", "aplicar a abertura do template"],
    [/exporta(r)?|baixa(r)?|finaliza(r)?|pronto pra postar/, "exportar", "exportar o vídeo final no formato escolhido"],
    [/capcut|edits/, "handoff-capcut", "preparar o pacote para terminar no CapCut ou no Edits"],
  ];
  for (const [re, acao, detalhe] of regras) if (re.test(t)) return { acao, detalhe, reconhecido: true };
  return { acao: "", detalhe: "não reconheci o comando: tente \"tira os silêncios\", \"coloca legenda\", \"coloca música\" ou \"exporta\"", reconhecido: false };
}

// ---------- Handoff honesto CapCut / Edits (sem API pública) ----------

/** Pura: pacote de handoff em um toque (o que vai junto e os links oficiais). */
export function pacoteHandoffEditor(spec: SpecVideoPro, trechos: TrechoFala[]): { arquivos: string[]; legendaSrt: string; links: { nome: string; url: string }[]; passos: string[]; aviso: string } {
  const srt = (trechos || []).map((t, i) => {
    const fmt = (seg: number) => { const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = Math.floor(seg % 60), ms = Math.round((seg % 1) * 1000); const p = (n: number, l = 2) => String(n).padStart(l, "0"); return p(h) + ":" + p(m) + ":" + p(s) + "," + p(ms, 3); };
    return (i + 1) + "\n" + fmt(t.inicio) + " --> " + fmt(t.fim) + "\n" + String(t.texto || "").trim();
  }).join("\n\n");
  return {
    arquivos: ["video-original.mp4", "legendas.srt", "roteiro-de-cortes.txt", "trilha-sugerida.mp3"],
    legendaSrt: srt,
    links: [
      { nome: "Abrir o CapCut na web", url: "https://www.capcut.com/editor" },
      { nome: "Abrir o Edits (Instagram)", url: "https://www.instagram.com" },
    ],
    passos: [
      "Baixe o pacote: vídeo, legendas prontas, roteiro de cortes e trilha sugerida",
      "Abra o CapCut ou o Edits e importe o vídeo e o arquivo de legendas",
      "Aplique os cortes do roteiro (os tempos já vêm marcados) e a trilha",
      "Exporte e traga o vídeo final de volta aqui: o sistema confere legenda, formato e marca antes de você postar",
    ],
    aviso: "CapCut e Edits não oferecem conexão automática com outros sistemas: por isso o caminho é o pacote pronto em um toque, sem você montar nada do zero. A edição automática completa também roda aqui dentro, se preferir não sair.",
  };
}

/** Pura: conferência do vídeo que voltou do editor externo. */
export function conferirVideoImportado(meta: { duracaoSeg: number; largura: number; altura: number; temLegenda: boolean }): { ok: boolean; problemas: string[]; avisos: string[] } {
  const problemas: string[] = [], avisos: string[] = [];
  const dur = Number(meta.duracaoSeg) || 0, w = Number(meta.largura) || 0, h = Number(meta.altura) || 0;
  if (dur < 3) problemas.push("vídeo curto demais para postar");
  if (dur > 300) problemas.push("vídeo passa de 5 minutos: corte ou divida em partes");
  if (w < 720 || h < 720) avisos.push("resolução abaixo do ideal: prefira 1080 de largura para não borrar no feed");
  const vertical = h > w;
  if (!vertical) avisos.push("formato não vertical: Reels, TikTok e Shorts rendem melhor em 9:16");
  if (!meta.temLegenda) avisos.push("sem legenda detectada: a maioria assiste sem som, vale legendar aqui em um toque");
  return { ok: problemas.length === 0, problemas, avisos };
}
