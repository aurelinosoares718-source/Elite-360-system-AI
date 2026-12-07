/**
 * Construtor de UGC (lote 43, itens 532 a 540).
 * UGC = vídeo com cara de pessoa comum gravando no celular: vertical 9:16,
 * selfie do peito para cima, leve tremor, sem cortes, luz natural, fala
 * curta em português (até 18 palavras) e nenhuma marca de anúncio.
 * Este módulo é puro e testável: personas por nicho, gancho falado com
 * evidência, contexto de oferta governado, portão de autenticidade,
 * governança contra depoimento fabricado e a rota de fala honesta.
 * A geração em si mora no handler, atrás das rotas de vídeo existentes.
 */

export interface PersonaUGC { id: string; rotulo: string; pessoa: string; cenario: string; acao: string }
export interface EvidenciaUGC { prova: string; titulo: string }
export interface OfertaUGC { nome?: string; promessa?: string; inclui?: string[]; provas?: string; publico?: string }

export const ESTILOS_UGC = [
  { id: "indicacao", rotulo: "Indicação de amiga", direcao: "tom de quem indica para uma amiga, conversa leve e direta" },
  { id: "reacao", rotulo: "Reação", direcao: "reação espontânea ao ver ou usar, surpresa contida e natural" },
  { id: "mostrando", rotulo: "Mostrando o produto", direcao: "mostra o produto ou o serviço em uso, sem virar apresentação de venda" },
];

/** Personas por tipo de nicho: a mesma pessoa sustenta a campanha inteira. */
export const PERSONAS_UGC: Record<string, PersonaUGC[]> = {
  saude: [
    { id: "saude-1", rotulo: "Cliente no espelho de casa", pessoa: "mulher brasileira, 34 anos, roupa de casa simples, cabelo preso, sem maquiagem pesada", cenario: "banheiro de apartamento com luz natural da janela, objetos do dia a dia na pia", acao: "fala olhando para a câmera enquanto arruma o cabelo" },
    { id: "saude-2", rotulo: "Cliente no carro depois da sessão", pessoa: "mulher brasileira, 41 anos, blusa simples, óculos de grau", cenario: "banco do motorista com o carro parado, luz do dia entrando pela janela", acao: "fala para a câmera com o cinto ainda posto, tom de quem acabou de sair" },
    { id: "saude-3", rotulo: "Cliente na cozinha de manhã", pessoa: "homem brasileiro, 38 anos, camiseta lisa, barba por fazer", cenario: "cozinha de casa pela manhã, xícara na mão, luz natural", acao: "fala entre um gole e outro, olhando para a câmera" },
  ],
  imob: [
    { id: "imob-1", rotulo: "Compradora visitando o imóvel", pessoa: "mulher brasileira, 36 anos, roupa casual de fim de semana", cenario: "sala vazia de apartamento em visita, luz natural das janelas grandes", acao: "anda devagar pela sala falando para a câmera" },
    { id: "imob-2", rotulo: "Comprador na porta do prédio", pessoa: "homem brasileiro, 44 anos, camisa social sem gravata", cenario: "calçada em frente ao prédio, fim de tarde, rua movimentada ao fundo", acao: "fala para a câmera apontando o prédio com a cabeça" },
    { id: "imob-3", rotulo: "Casal decidindo em casa", pessoa: "mulher brasileira, 32 anos, roupa de casa, cabelo solto", cenario: "mesa da cozinha com papéis e uma planta, luz natural", acao: "fala para a câmera como quem conta a novidade para a família" },
  ],
  info: [
    { id: "info-1", rotulo: "Aluna estudando no quarto", pessoa: "mulher brasileira, 27 anos, moletom simples, fone no pescoço", cenario: "quarto com escrivaninha, caderno aberto e luminária acesa", acao: "fala para a câmera pausando a anotação" },
    { id: "info-2", rotulo: "Aluno no intervalo do trabalho", pessoa: "homem brasileiro, 31 anos, camisa polo, crachá no bolso", cenario: "área externa do trabalho, luz do dia, movimento ao fundo", acao: "fala rápido para a câmera no intervalo" },
    { id: "info-3", rotulo: "Aluna no sofá à noite", pessoa: "mulher brasileira, 39 anos, roupa confortável de casa", cenario: "sofá da sala à noite, notebook fechado ao lado, luz quente da sala", acao: "fala para a câmera em tom de conversa" },
  ],
  servicos: [
    { id: "serv-1", rotulo: "Cliente no escritório", pessoa: "homem brasileiro, 45 anos, camisa social, ambiente de trabalho real", cenario: "mesa de escritório com computador e papéis, luz natural da janela", acao: "fala para a câmera entre uma tarefa e outra" },
    { id: "serv-2", rotulo: "Cliente na loja dela", pessoa: "mulher brasileira, 38 anos, uniforme simples do próprio negócio", cenario: "balcão da própria loja, prateleiras ao fundo, luz do dia", acao: "fala para a câmera apoiada no balcão" },
    { id: "serv-3", rotulo: "Cliente no carro entre compromissos", pessoa: "mulher brasileira, 42 anos, blazer leve, maquiagem leve", cenario: "banco do motorista com o carro parado, luz do dia", acao: "fala para a câmera antes de sair para o próximo compromisso" },
  ],
  produto: [
    { id: "prod-1", rotulo: "Cliente em casa com o produto", pessoa: "mulher brasileira, 30 anos, roupa de casa, cabelo preso", cenario: "cozinha de apartamento, bancada com objetos do dia a dia, luz natural", acao: "segura o produto e fala para a câmera" },
    { id: "prod-2", rotulo: "Cliente abrindo a encomenda", pessoa: "homem brasileiro, 29 anos, camiseta estampada simples", cenario: "mesa da sala com a caixa recém-aberta, luz natural", acao: "mostra o produto para a câmera enquanto fala" },
    { id: "prod-3", rotulo: "Cliente na rua depois da compra", pessoa: "mulher brasileira, 47 anos, roupa casual, sacola na mão", cenario: "calçada movimentada em frente à loja, luz do dia", acao: "fala para a câmera andando devagar" },
  ],
  outros: [
    { id: "out-1", rotulo: "Cliente em casa", pessoa: "mulher brasileira, 35 anos, roupa simples do dia a dia", cenario: "sala de casa com luz natural, objetos comuns ao fundo", acao: "fala para a câmera em tom de conversa" },
    { id: "out-2", rotulo: "Cliente no trabalho", pessoa: "homem brasileiro, 40 anos, roupa de trabalho comum", cenario: "ambiente de trabalho real, luz do dia", acao: "fala para a câmera numa pausa rápida" },
    { id: "out-3", rotulo: "Cliente na rua", pessoa: "mulher brasileira, 28 anos, roupa casual", cenario: "rua do bairro, luz do dia, movimento natural ao fundo", acao: "fala para a câmera enquanto anda" },
  ],
};

/** Refinos por subnicho: cenário e pessoa com a cara daquele mercado. */
export const PERSONAS_SUBNICHO_UGC: Record<string, PersonaUGC[]> = {
  restaurante: [
    { id: "rest-1", rotulo: "Cliente esperando o pedido", pessoa: "mulher brasileira, 33 anos, roupa de casa, cabelo preso", cenario: "cozinha de casa à noite, mesa posta simples, luz quente", acao: "fala para a câmera enquanto espera a entrega" },
    { id: "rest-2", rotulo: "Cliente no almoço", pessoa: "homem brasileiro, 36 anos, camiseta lisa", cenario: "mesa de almoço em casa, prato à frente, luz natural", acao: "fala para a câmera entre uma garfada e outra" },
  ],
  dentista: [
    { id: "dent-1", rotulo: "Paciente no espelho", pessoa: "mulher brasileira, 38 anos, roupa simples, sem maquiagem pesada", cenario: "banheiro de casa, luz natural da janela", acao: "fala para a câmera sorrindo de leve, sem exagero" },
    { id: "dent-2", rotulo: "Paciente no carro", pessoa: "homem brasileiro, 47 anos, camisa social", cenario: "banco do motorista com o carro parado, luz do dia", acao: "fala para a câmera em tom tranquilo" },
  ],
  salao: [
    { id: "sal-1", rotulo: "Cliente saindo do salão", pessoa: "mulher brasileira, 31 anos, cabelo recém-arrumado, roupa casual", cenario: "calçada em frente ao salão, luz do dia", acao: "fala para a câmera passando a mão no cabelo" },
    { id: "sal-2", rotulo: "Cliente no espelho de casa", pessoa: "mulher brasileira, 26 anos, roupa de casa", cenario: "quarto com espelho e luz natural", acao: "fala para a câmera mostrando o visual" },
  ],
  academia: [
    { id: "aca-1", rotulo: "Aluno depois do treino", pessoa: "homem brasileiro, 30 anos, roupa de treino, toalha no ombro", cenario: "área externa da academia, luz do dia, garrafa na mão", acao: "fala para a câmera ainda recuperando o fôlego" },
    { id: "aca-2", rotulo: "Aluna em casa", pessoa: "mulher brasileira, 34 anos, roupa de treino simples", cenario: "sala de casa com tapete de exercício, luz natural", acao: "fala para a câmera sentada no tapete" },
  ],
  pet: [
    { id: "pet-1", rotulo: "Tutora com o pet no colo", pessoa: "mulher brasileira, 36 anos, roupa de casa, cachorro pequeno no colo", cenario: "sofá de casa, luz natural, brinquedo do pet ao lado", acao: "fala para a câmera fazendo carinho no pet" },
    { id: "pet-2", rotulo: "Tutor voltando do banho e tosa", pessoa: "homem brasileiro, 39 anos, camiseta simples, guia na mão", cenario: "calçada em frente ao pet shop, luz do dia", acao: "fala para a câmera com o pet ao lado" },
  ],
  advocacia: [
    { id: "adv-1", rotulo: "Cliente no escritório dele", pessoa: "homem brasileiro, 48 anos, camisa social, ambiente de trabalho", cenario: "mesa de trabalho com papéis organizados, luz natural", acao: "fala para a câmera em tom sério e calmo" },
    { id: "adv-2", rotulo: "Cliente em casa", pessoa: "mulher brasileira, 44 anos, roupa simples", cenario: "mesa da cozinha com documentos, luz natural", acao: "fala para a câmera como quem finalmente entendeu o caminho" },
  ],
  escola: [
    { id: "esc-1", rotulo: "Aluna praticando em casa", pessoa: "mulher brasileira, 24 anos, moletom simples, caderno na mão", cenario: "quarto com escrivaninha, luz natural", acao: "fala para a câmera depois de praticar" },
    { id: "esc-2", rotulo: "Aluno no intervalo", pessoa: "homem brasileiro, 28 anos, roupa casual", cenario: "área externa com movimento ao fundo, luz do dia", acao: "fala para a câmera no intervalo do trabalho" },
  ],
  automotiva: [
    { id: "auto-1", rotulo: "Cliente ao lado do carro", pessoa: "homem brasileiro, 41 anos, camiseta lisa, boné", cenario: "garagem de casa com o carro limpo ao fundo, luz do dia", acao: "fala para a câmera passando a mão no capô" },
    { id: "auto-2", rotulo: "Cliente no carro", pessoa: "mulher brasileira, 37 anos, roupa casual", cenario: "banco do motorista com o carro parado, interior limpo, luz do dia", acao: "fala para a câmera mostrando o interior" },
  ],
};

/** Restrições negativas por canal (538): o que entrega o vídeo como anúncio ou IA. */
export const RESTRICOES_CANAL_UGC: Record<string, { rotulo: string; naoIncluir: string[] }> = {
  "reels-organico": { rotulo: "Reels orgânico", naoIncluir: ["legendas queimadas", "textos na tela", "logos", "filtro de beleza", "luz de estúdio", "música por cima da voz", "cortes", "transições"] },
  anuncio: { rotulo: "Anúncio", naoIncluir: ["legendas queimadas", "textos na tela", "logos de terceiros", "filtro de beleza", "luz de estúdio", "música por cima da voz", "cortes", "promessa de resultado na tela"] },
  tiktok: { rotulo: "TikTok", naoIncluir: ["legendas queimadas", "textos na tela", "logos", "filtro de beleza", "luz de estúdio", "música por cima da voz", "cortes", "efeitos de transição"] },
  shorts: { rotulo: "Shorts", naoIncluir: ["legendas queimadas", "textos na tela", "logos", "filtro de beleza", "luz de estúdio", "música por cima da voz", "cortes", "bordas ou molduras"] },
};

export function personasUGC(tipo: string, subnicho?: string): PersonaUGC[] {
  const sub = String(subnicho || "").trim().toLowerCase();
  if (sub && PERSONAS_SUBNICHO_UGC[sub]) return PERSONAS_SUBNICHO_UGC[sub];
  return PERSONAS_UGC[String(tipo || "outros")] || PERSONAS_UGC.outros;
}

export function contarPalavras(frase: string): number {
  return String(frase || "").trim().split(/\s+/).filter(Boolean).length;
}

/** Tempo estimado de fala: conversa em pt-BR gira em torno de 2,2 palavras por segundo. */
export function tempoFalaSeg(frase: string): number {
  return Math.round((contarPalavras(frase) / 2.2) * 10) / 10;
}

function limparFrase(frase: string): string {
  let f = String(frase || "").replace(/\s+/g, " ").trim();
  const palavras = f.split(" ").filter(Boolean);
  if (palavras.length > 18) f = palavras.slice(0, 18).join(" ").replace(/[,;:]$/, "") + ".";
  if (f && !/[.!?]$/.test(f)) f += ".";
  return f;
}

export interface ContextoOfertaUGC { produto: string; entrega: string; publico: string; promessaComProva: string; temProva: boolean }

/**
 * Contexto de oferta injetado (535): só entra no UGC o que a oferta prova.
 * A promessa só vira fala se houver prova registrada; sem prova, a fala
 * fica na experiência e no próximo passo, nunca em resultado inventado.
 */
export function contextoOfertaUGC(oferta: OfertaUGC | null | undefined, perfil: any): ContextoOfertaUGC {
  const o = oferta || {};
  const pf = perfil || {};
  const ng = pf.negocio || {};
  const produto = String(o.nome || ng.oferta || pf.empresa || "o serviço").trim().slice(0, 80);
  const inclui = (Array.isArray(o.inclui) ? o.inclui : []).map((x) => String(x || "").trim()).filter(Boolean).slice(0, 4);
  const entrega = (inclui.length ? inclui.join(", ") : String(o.promessa || "").trim()).slice(0, 160);
  const publico = String(o.publico || ng.publico || "quem precisa disso no dia a dia").trim().slice(0, 80);
  const provas = String(o.provas || (ng.briefing && ng.briefing.provas) || "").trim();
  return {
    produto,
    entrega,
    publico,
    promessaComProva: provas ? String(o.promessa || "").trim().slice(0, 160) : "",
    temProva: !!provas,
  };
}

export interface GanchoUGC { estilo: string; frase: string; palavras: number; tempoSeg: number; evidencia: EvidenciaUGC | null; angulo: string }

/**
 * Gerador de gancho falado (533): três variantes, uma por estilo, cada uma
 * com até 18 palavras, na língua do nicho e ancorada na evidência do radar
 * quando ela existe. Sem evidência, o ângulo vem da oferta governada.
 */
export function gerarGanchosUGC(args: { perfil?: any; vocab?: any; oferta?: OfertaUGC | null; evidencias?: EvidenciaUGC[] }): GanchoUGC[] {
  const pf = args.perfil || {};
  const v = args.vocab || {};
  const ctx = contextoOfertaUGC(args.oferta, pf);
  const evs = (Array.isArray(args.evidencias) ? args.evidencias : []).filter((e) => e && e.prova);
  const ev = evs[0] || null;
  const dor = (Array.isArray(v.dores) && v.dores[0]) || "não saber por onde começar";
  const servico = String(v.servico || "serviço").toLowerCase();
  const agendar = String(v.agendar || "agendar seu horário");
  const produtoCurto = ctx.produto.length > 34 ? servico : ctx.produto.toLowerCase();
  const base: { estilo: string; frase: string; angulo: string }[] = [
    { estilo: "indicacao", frase: "Gente, olha essa ideia pra quem sofre com " + dor + ": " + produtoCurto + ".", angulo: ev ? "dor do nicho com evidência do radar" : "dor do nicho declarada no perfil" },
    { estilo: "reacao", frase: "Eu não esperava, mas foi só " + agendar + " que eu entendi o caminho.", angulo: "reação ao próximo passo, sem promessa de resultado" },
    { estilo: "mostrando", frase: "Olha como funciona: " + (ctx.entrega ? ctx.entrega.split(",")[0].toLowerCase() : "o atendimento") + ", simples assim, sem complicação.", angulo: "mostra a entrega real da oferta" },
  ];
  if (ctx.promessaComProva) {
    base[0] = { estilo: "indicacao", frase: "Gente, " + ctx.promessaComProva.replace(/\.$/, "").toLowerCase() + ". Foi assim comigo.", angulo: "promessa com prova registrada na oferta" };
  }
  return base.map((b) => {
    const frase = limparFrase(b.frase);
    return { estilo: b.estilo, frase, palavras: contarPalavras(frase), tempoSeg: tempoFalaSeg(frase), evidencia: ev, angulo: b.angulo };
  });
}

export interface CamposUGC { persona: PersonaUGC; estilo: string; acao?: string; frase: string; canal?: string; oferta?: OfertaUGC | null; perfil?: any }

/** Monta o prompt final no formato do template (532), com a oferta só como contexto. */
export function montarPromptUGC(c: CamposUGC): { prompt: string; roteiro: string; naoIncluir: string[] } {
  const estilo = ESTILOS_UGC.find((e) => e.id === c.estilo) || ESTILOS_UGC[0];
  const canal = RESTRICOES_CANAL_UGC[String(c.canal || "reels-organico")] || RESTRICOES_CANAL_UGC["reels-organico"];
  const ctx = contextoOfertaUGC(c.oferta, c.perfil);
  const frase = limparFrase(c.frase);
  const acao = String(c.acao || c.persona.acao || "").trim();
  const prompt = [
    "Vídeo vertical 9:16, estilo UGC, caseiro, gravado no celular.",
    "",
    "PESSOA: " + c.persona.pessoa + ".",
    "",
    "CENÁRIO: " + c.persona.cenario + ", com objetos do dia a dia e luz natural.",
    "",
    "CÂMERA: selfie na mão, do peito para cima, leve tremor, sem cortes.",
    "",
    "ESTILO: " + estilo.rotulo.toLowerCase() + " (" + estilo.direcao + ").",
    "",
    "OFERTA (só contexto): " + ctx.produto + (ctx.entrega ? ", que entrega " + ctx.entrega : "") + ", para " + ctx.publico + ".",
    "",
    "AÇÃO: " + acao + ".",
    "",
    "FALA em português do Brasil, tom de conversa:",
    '"' + frase + '"',
    "",
    "ÁUDIO: voz clara, som ambiente baixo, sem música.",
    "",
    "NÃO INCLUIR: " + canal.naoIncluir.join(", ") + ".",
  ].join("\n");
  const roteiro = [
    "UGC " + estilo.rotulo + " · " + c.persona.rotulo,
    "Fala (" + contarPalavras(frase) + " palavras, cerca de " + tempoFalaSeg(frase) + "s): " + frase,
    "Ação: " + acao,
    "Cenário: " + c.persona.cenario,
    "Destino: " + canal.rotulo + ". Sem legenda queimada, sem texto na tela, sem logo, sem filtro.",
  ].join("\n");
  return { prompt, roteiro, naoIncluir: canal.naoIncluir };
}

export interface ItemPortaoUGC { id: string; rotulo: string; ok: boolean; critico: boolean; correcao: string }

/**
 * Portão de autenticidade (534): confere o prompt montado contra os sinais
 * que entregam vídeo como anúncio ou IA. Item crítico reprovado barra a
 * geração e diz o ajuste em palavras simples.
 */
export function portaoAutenticidadeUGC(prompt: string, frase: string): { nota: number; ok: boolean; itens: ItemPortaoUGC[] } {
  const p = String(prompt || "");
  const f = String(frase || "");
  const tem = (re: RegExp) => re.test(p);
  const itens: ItemPortaoUGC[] = [
    { id: "formato", rotulo: "Vertical 9:16 caseiro", ok: tem(/9:16/) && tem(/caseiro/i), critico: true, correcao: "declare o formato vertical 9:16 caseiro, gravado no celular" },
    { id: "camera", rotulo: "Selfie na mão, peito para cima, leve tremor", ok: tem(/selfie/i) && tem(/peito para cima/i) && tem(/tremor/i), critico: true, correcao: "câmera selfie na mão, do peito para cima, com leve tremor" },
    { id: "sem-cortes", rotulo: "Tomada única, sem cortes", ok: tem(/sem cortes/i), critico: true, correcao: "peça tomada única, sem cortes" },
    { id: "luz", rotulo: "Luz natural, nada de estúdio", ok: tem(/luz natural/i), critico: true, correcao: "troque a luz de estúdio por luz natural do ambiente" },
    { id: "cenario", rotulo: "Cenário do dia a dia", ok: tem(/dia a dia/i), critico: false, correcao: "coloque objetos do dia a dia no cenário" },
    { id: "audio", rotulo: "Voz clara, ambiente baixo, sem música", ok: tem(/sem m[úu]sica/i) && tem(/ambiente/i), critico: true, correcao: "áudio com voz clara, ambiente baixo e sem música" },
    { id: "nao-incluir", rotulo: "Sem legenda, texto, logo e filtro", ok: tem(/N[ÃA]O INCLUIR/i) && tem(/legenda/i) && tem(/logo/i) && tem(/filtro/i), critico: true, correcao: "inclua a lista do que não pode aparecer: legenda, texto, logo e filtro de beleza" },
    { id: "frase", rotulo: "Fala curta de conversa (até 18 palavras)", ok: contarPalavras(f) > 0 && contarPalavras(f) <= 18, critico: true, correcao: "encurte a fala para até 18 palavras, em tom de conversa" },
    { id: "oferta-contexto", rotulo: "Oferta só como contexto", ok: tem(/OFERTA \(só contexto\)/i), critico: false, correcao: "mantenha a oferta no fundo: a fala é conversa, não roteiro de venda" },
    { id: "sem-anuncio", rotulo: "Sem linguagem de anúncio", ok: !tem(/compre agora|oferta imperd[íi]vel|promo[çc][ãa]o rel[âa]mpago|clique no link/i), critico: true, correcao: "tire a linguagem de anúncio da fala e da ação" },
  ];
  const criticosOk = itens.filter((i) => i.critico).every((i) => i.ok);
  const nota = Math.round((itens.filter((i) => i.ok).length / itens.length) * 100);
  return { nota, ok: criticosOk && nota >= 70, itens };
}

const RE_RESULTADO_FABRICADO = [
  /perdi\s+\d+\s*(kg|quilos)/i, /emagreci/i, /ganhei\s+R\$/i, /faturei/i, /curei/i, /sarou/i,
  /resultado garantido/i, /100%\s*(garantido|eficaz|comprovado)/i, /milhares de clientes/i,
  /todo mundo (está|ta) (comprando|usando)/i, /depoimento/i, /antes e depois/i,
];

/**
 * Governança UGC (539): a fala só afirma o que o cliente prova. Resultado
 * sem prova registrada bloqueia; a divulgação de conteúdo gerado por IA
 * acompanha a exportação.
 */
export function governancaUGC(frase: string, oferta: OfertaUGC | null | undefined, perfil: any): { ok: boolean; bloqueios: string[]; divulgacao: string } {
  const ctx = contextoOfertaUGC(oferta, perfil);
  const bloqueios: string[] = [];
  const f = String(frase || "");
  if (RE_RESULTADO_FABRICADO.some((re) => re.test(f)) && !ctx.temProva) {
    bloqueios.push("a fala afirma um resultado que a sua oferta ainda não prova: registre a prova real na oferta ou troque a fala pela experiência e pelo próximo passo");
  }
  if (/garantido|garantia de resultado/i.test(f)) {
    bloqueios.push("garantia de resultado não entra em UGC: fale da experiência e do próximo passo");
  }
  return {
    ok: bloqueios.length === 0,
    bloqueios,
    divulgacao: "Conteúdo gerado com IA a partir do roteiro aprovado por você. Ao publicar, use a marcação de conteúdo de IA que a plataforma pede e mantenha a fala fiel ao que a sua oferta prova.",
  };
}

export interface RotaFalaUGC { rota: "fal-nativo" | "runway-voz" | "guiado"; nome: string; custoUSD: number; limite: string; prontoParaPublicar: boolean }

/**
 * Rota de fala honesta (540): declara o caminho, o custo estimado e o
 * limite. A fala em pt-BR com sincronia labial ainda não foi provada ao
 * vivo nas rotas atuais, então nenhum vídeo nasce "pronto para publicar"
 * sem passar pela conferência do dono.
 */
export function rotaFalaUGC(env: Record<string, string | undefined>, duracaoSeg?: number): RotaFalaUGC {
  const dur = Math.min(10, Math.max(5, Number(duracaoSeg) || 8));
  if (String(env.FAL_KEY || "").trim()) {
    return { rota: "fal-nativo", nome: "Vídeo com áudio nativo (MiniMax H3)", custoUSD: Math.round(0.08 * dur * 100) / 100, limite: "a fala em português com sincronia labial ainda está em conferência: assista ao resultado e aprove antes de publicar", prontoParaPublicar: false };
  }
  if (String(env.RUNWAY_API_KEY || "").trim()) {
    return { rota: "runway-voz", nome: "Vídeo Runway + voz do sistema", custoUSD: Math.round(0.05 * dur * 100) / 100, limite: "o vídeo nasce sem fala: a voz entra pelo Estúdio e a sincronia da boca pode não acompanhar; confira antes de publicar", prontoParaPublicar: false };
  }
  return { rota: "guiado", nome: "Pacote pronto para gerar", custoUSD: 0, limite: "o prompt, a fala e o roteiro saem prontos para gerar no seu gerador e trazer o vídeo de volta para conferir", prontoParaPublicar: false };
}

export interface ProjetoUGC {
  id: string; email: string; titulo: string; personaId: string; estilo: string; canal: string;
  frase: string; prompt: string; roteiro: string; evidencia: string; notaPortao: number;
  rota: string; estado: string; videoUrl: string; consulta: string; atualizadoEm?: string;
}

/** Pura, testável: limpa e limita o projeto UGC recebido (recibo 539). */
export function limparProjetoUGC(p: any, email: string): ProjetoUGC | null {
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const txt = (v: unknown, max: number) => String(v || "").slice(0, max);
  const id = txt(p.id, 60).trim();
  if (!id) return null;
  return {
    id,
    email: String(email || "").toLowerCase(),
    titulo: txt(p.titulo, 160) || "UGC sem título",
    personaId: txt(p.personaId, 40),
    estilo: ESTILOS_UGC.some((e) => e.id === p.estilo) ? String(p.estilo) : "indicacao",
    canal: RESTRICOES_CANAL_UGC[String(p.canal || "")] ? String(p.canal) : "reels-organico",
    frase: txt(p.frase, 300),
    prompt: txt(p.prompt, 4000),
    roteiro: txt(p.roteiro, 2000),
    evidencia: txt(p.evidencia, 300),
    notaPortao: Math.min(100, Math.max(0, Number(p.notaPortao) || 0)),
    rota: txt(p.rota, 30),
    estado: ["rascunho", "gerando", "pronto", "guiado", "aprovado"].includes(String(p.estado || "")) ? String(p.estado) : "rascunho",
    videoUrl: /^https:\/\//.test(String(p.videoUrl || "")) ? txt(p.videoUrl, 600) : "",
    consulta: txt(p.consulta, 300),
    atualizadoEm: new Date().toISOString(),
  };
}
