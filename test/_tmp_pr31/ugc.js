// lib/server/ugc.ts
var ESTILOS_UGC = [
  { id: "indicacao", rotulo: "Indica\xE7\xE3o de amiga", direcao: "tom de quem indica para uma amiga, conversa leve e direta" },
  { id: "reacao", rotulo: "Rea\xE7\xE3o", direcao: "rea\xE7\xE3o espont\xE2nea ao ver ou usar, surpresa contida e natural" },
  { id: "mostrando", rotulo: "Mostrando o produto", direcao: "mostra o produto ou o servi\xE7o em uso, sem virar apresenta\xE7\xE3o de venda" }
];
var PERSONAS_UGC = {
  saude: [
    { id: "saude-1", rotulo: "Cliente no espelho de casa", pessoa: "mulher brasileira, 34 anos, roupa de casa simples, cabelo preso, sem maquiagem pesada", cenario: "banheiro de apartamento com luz natural da janela, objetos do dia a dia na pia", acao: "fala olhando para a c\xE2mera enquanto arruma o cabelo" },
    { id: "saude-2", rotulo: "Cliente no carro depois da sess\xE3o", pessoa: "mulher brasileira, 41 anos, blusa simples, \xF3culos de grau", cenario: "banco do motorista com o carro parado, luz do dia entrando pela janela", acao: "fala para a c\xE2mera com o cinto ainda posto, tom de quem acabou de sair" },
    { id: "saude-3", rotulo: "Cliente na cozinha de manh\xE3", pessoa: "homem brasileiro, 38 anos, camiseta lisa, barba por fazer", cenario: "cozinha de casa pela manh\xE3, x\xEDcara na m\xE3o, luz natural", acao: "fala entre um gole e outro, olhando para a c\xE2mera" }
  ],
  imob: [
    { id: "imob-1", rotulo: "Compradora visitando o im\xF3vel", pessoa: "mulher brasileira, 36 anos, roupa casual de fim de semana", cenario: "sala vazia de apartamento em visita, luz natural das janelas grandes", acao: "anda devagar pela sala falando para a c\xE2mera" },
    { id: "imob-2", rotulo: "Comprador na porta do pr\xE9dio", pessoa: "homem brasileiro, 44 anos, camisa social sem gravata", cenario: "cal\xE7ada em frente ao pr\xE9dio, fim de tarde, rua movimentada ao fundo", acao: "fala para a c\xE2mera apontando o pr\xE9dio com a cabe\xE7a" },
    { id: "imob-3", rotulo: "Casal decidindo em casa", pessoa: "mulher brasileira, 32 anos, roupa de casa, cabelo solto", cenario: "mesa da cozinha com pap\xE9is e uma planta, luz natural", acao: "fala para a c\xE2mera como quem conta a novidade para a fam\xEDlia" }
  ],
  info: [
    { id: "info-1", rotulo: "Aluna estudando no quarto", pessoa: "mulher brasileira, 27 anos, moletom simples, fone no pesco\xE7o", cenario: "quarto com escrivaninha, caderno aberto e lumin\xE1ria acesa", acao: "fala para a c\xE2mera pausando a anota\xE7\xE3o" },
    { id: "info-2", rotulo: "Aluno no intervalo do trabalho", pessoa: "homem brasileiro, 31 anos, camisa polo, crach\xE1 no bolso", cenario: "\xE1rea externa do trabalho, luz do dia, movimento ao fundo", acao: "fala r\xE1pido para a c\xE2mera no intervalo" },
    { id: "info-3", rotulo: "Aluna no sof\xE1 \xE0 noite", pessoa: "mulher brasileira, 39 anos, roupa confort\xE1vel de casa", cenario: "sof\xE1 da sala \xE0 noite, notebook fechado ao lado, luz quente da sala", acao: "fala para a c\xE2mera em tom de conversa" }
  ],
  servicos: [
    { id: "serv-1", rotulo: "Cliente no escrit\xF3rio", pessoa: "homem brasileiro, 45 anos, camisa social, ambiente de trabalho real", cenario: "mesa de escrit\xF3rio com computador e pap\xE9is, luz natural da janela", acao: "fala para a c\xE2mera entre uma tarefa e outra" },
    { id: "serv-2", rotulo: "Cliente na loja dela", pessoa: "mulher brasileira, 38 anos, uniforme simples do pr\xF3prio neg\xF3cio", cenario: "balc\xE3o da pr\xF3pria loja, prateleiras ao fundo, luz do dia", acao: "fala para a c\xE2mera apoiada no balc\xE3o" },
    { id: "serv-3", rotulo: "Cliente no carro entre compromissos", pessoa: "mulher brasileira, 42 anos, blazer leve, maquiagem leve", cenario: "banco do motorista com o carro parado, luz do dia", acao: "fala para a c\xE2mera antes de sair para o pr\xF3ximo compromisso" }
  ],
  produto: [
    { id: "prod-1", rotulo: "Cliente em casa com o produto", pessoa: "mulher brasileira, 30 anos, roupa de casa, cabelo preso", cenario: "cozinha de apartamento, bancada com objetos do dia a dia, luz natural", acao: "segura o produto e fala para a c\xE2mera" },
    { id: "prod-2", rotulo: "Cliente abrindo a encomenda", pessoa: "homem brasileiro, 29 anos, camiseta estampada simples", cenario: "mesa da sala com a caixa rec\xE9m-aberta, luz natural", acao: "mostra o produto para a c\xE2mera enquanto fala" },
    { id: "prod-3", rotulo: "Cliente na rua depois da compra", pessoa: "mulher brasileira, 47 anos, roupa casual, sacola na m\xE3o", cenario: "cal\xE7ada movimentada em frente \xE0 loja, luz do dia", acao: "fala para a c\xE2mera andando devagar" }
  ],
  outros: [
    { id: "out-1", rotulo: "Cliente em casa", pessoa: "mulher brasileira, 35 anos, roupa simples do dia a dia", cenario: "sala de casa com luz natural, objetos comuns ao fundo", acao: "fala para a c\xE2mera em tom de conversa" },
    { id: "out-2", rotulo: "Cliente no trabalho", pessoa: "homem brasileiro, 40 anos, roupa de trabalho comum", cenario: "ambiente de trabalho real, luz do dia", acao: "fala para a c\xE2mera numa pausa r\xE1pida" },
    { id: "out-3", rotulo: "Cliente na rua", pessoa: "mulher brasileira, 28 anos, roupa casual", cenario: "rua do bairro, luz do dia, movimento natural ao fundo", acao: "fala para a c\xE2mera enquanto anda" }
  ]
};
var PERSONAS_SUBNICHO_UGC = {
  restaurante: [
    { id: "rest-1", rotulo: "Cliente esperando o pedido", pessoa: "mulher brasileira, 33 anos, roupa de casa, cabelo preso", cenario: "cozinha de casa \xE0 noite, mesa posta simples, luz quente", acao: "fala para a c\xE2mera enquanto espera a entrega" },
    { id: "rest-2", rotulo: "Cliente no almo\xE7o", pessoa: "homem brasileiro, 36 anos, camiseta lisa", cenario: "mesa de almo\xE7o em casa, prato \xE0 frente, luz natural", acao: "fala para a c\xE2mera entre uma garfada e outra" }
  ],
  dentista: [
    { id: "dent-1", rotulo: "Paciente no espelho", pessoa: "mulher brasileira, 38 anos, roupa simples, sem maquiagem pesada", cenario: "banheiro de casa, luz natural da janela", acao: "fala para a c\xE2mera sorrindo de leve, sem exagero" },
    { id: "dent-2", rotulo: "Paciente no carro", pessoa: "homem brasileiro, 47 anos, camisa social", cenario: "banco do motorista com o carro parado, luz do dia", acao: "fala para a c\xE2mera em tom tranquilo" }
  ],
  salao: [
    { id: "sal-1", rotulo: "Cliente saindo do sal\xE3o", pessoa: "mulher brasileira, 31 anos, cabelo rec\xE9m-arrumado, roupa casual", cenario: "cal\xE7ada em frente ao sal\xE3o, luz do dia", acao: "fala para a c\xE2mera passando a m\xE3o no cabelo" },
    { id: "sal-2", rotulo: "Cliente no espelho de casa", pessoa: "mulher brasileira, 26 anos, roupa de casa", cenario: "quarto com espelho e luz natural", acao: "fala para a c\xE2mera mostrando o visual" }
  ],
  academia: [
    { id: "aca-1", rotulo: "Aluno depois do treino", pessoa: "homem brasileiro, 30 anos, roupa de treino, toalha no ombro", cenario: "\xE1rea externa da academia, luz do dia, garrafa na m\xE3o", acao: "fala para a c\xE2mera ainda recuperando o f\xF4lego" },
    { id: "aca-2", rotulo: "Aluna em casa", pessoa: "mulher brasileira, 34 anos, roupa de treino simples", cenario: "sala de casa com tapete de exerc\xEDcio, luz natural", acao: "fala para a c\xE2mera sentada no tapete" }
  ],
  pet: [
    { id: "pet-1", rotulo: "Tutora com o pet no colo", pessoa: "mulher brasileira, 36 anos, roupa de casa, cachorro pequeno no colo", cenario: "sof\xE1 de casa, luz natural, brinquedo do pet ao lado", acao: "fala para a c\xE2mera fazendo carinho no pet" },
    { id: "pet-2", rotulo: "Tutor voltando do banho e tosa", pessoa: "homem brasileiro, 39 anos, camiseta simples, guia na m\xE3o", cenario: "cal\xE7ada em frente ao pet shop, luz do dia", acao: "fala para a c\xE2mera com o pet ao lado" }
  ],
  advocacia: [
    { id: "adv-1", rotulo: "Cliente no escrit\xF3rio dele", pessoa: "homem brasileiro, 48 anos, camisa social, ambiente de trabalho", cenario: "mesa de trabalho com pap\xE9is organizados, luz natural", acao: "fala para a c\xE2mera em tom s\xE9rio e calmo" },
    { id: "adv-2", rotulo: "Cliente em casa", pessoa: "mulher brasileira, 44 anos, roupa simples", cenario: "mesa da cozinha com documentos, luz natural", acao: "fala para a c\xE2mera como quem finalmente entendeu o caminho" }
  ],
  escola: [
    { id: "esc-1", rotulo: "Aluna praticando em casa", pessoa: "mulher brasileira, 24 anos, moletom simples, caderno na m\xE3o", cenario: "quarto com escrivaninha, luz natural", acao: "fala para a c\xE2mera depois de praticar" },
    { id: "esc-2", rotulo: "Aluno no intervalo", pessoa: "homem brasileiro, 28 anos, roupa casual", cenario: "\xE1rea externa com movimento ao fundo, luz do dia", acao: "fala para a c\xE2mera no intervalo do trabalho" }
  ],
  automotiva: [
    { id: "auto-1", rotulo: "Cliente ao lado do carro", pessoa: "homem brasileiro, 41 anos, camiseta lisa, bon\xE9", cenario: "garagem de casa com o carro limpo ao fundo, luz do dia", acao: "fala para a c\xE2mera passando a m\xE3o no cap\xF4" },
    { id: "auto-2", rotulo: "Cliente no carro", pessoa: "mulher brasileira, 37 anos, roupa casual", cenario: "banco do motorista com o carro parado, interior limpo, luz do dia", acao: "fala para a c\xE2mera mostrando o interior" }
  ]
};
var RESTRICOES_CANAL_UGC = {
  "reels-organico": { rotulo: "Reels org\xE2nico", naoIncluir: ["legendas queimadas", "textos na tela", "logos", "filtro de beleza", "luz de est\xFAdio", "m\xFAsica por cima da voz", "cortes", "transi\xE7\xF5es"] },
  anuncio: { rotulo: "An\xFAncio", naoIncluir: ["legendas queimadas", "textos na tela", "logos de terceiros", "filtro de beleza", "luz de est\xFAdio", "m\xFAsica por cima da voz", "cortes", "promessa de resultado na tela"] },
  tiktok: { rotulo: "TikTok", naoIncluir: ["legendas queimadas", "textos na tela", "logos", "filtro de beleza", "luz de est\xFAdio", "m\xFAsica por cima da voz", "cortes", "efeitos de transi\xE7\xE3o"] },
  shorts: { rotulo: "Shorts", naoIncluir: ["legendas queimadas", "textos na tela", "logos", "filtro de beleza", "luz de est\xFAdio", "m\xFAsica por cima da voz", "cortes", "bordas ou molduras"] }
};
function personasUGC(tipo, subnicho) {
  const sub = String(subnicho || "").trim().toLowerCase();
  if (sub && PERSONAS_SUBNICHO_UGC[sub]) return PERSONAS_SUBNICHO_UGC[sub];
  return PERSONAS_UGC[String(tipo || "outros")] || PERSONAS_UGC.outros;
}
function contarPalavras(frase) {
  return String(frase || "").trim().split(/\s+/).filter(Boolean).length;
}
function tempoFalaSeg(frase) {
  return Math.round(contarPalavras(frase) / 2.2 * 10) / 10;
}
function limparFrase(frase) {
  let f = String(frase || "").replace(/\s+/g, " ").trim();
  const palavras = f.split(" ").filter(Boolean);
  if (palavras.length > 18) f = palavras.slice(0, 18).join(" ").replace(/[,;:]$/, "") + ".";
  if (f && !/[.!?]$/.test(f)) f += ".";
  return f;
}
function contextoOfertaUGC(oferta, perfil) {
  const o = oferta || {};
  const pf = perfil || {};
  const ng = pf.negocio || {};
  const produto = String(o.nome || ng.oferta || pf.empresa || "o servi\xE7o").trim().slice(0, 80);
  const inclui = (Array.isArray(o.inclui) ? o.inclui : []).map((x) => String(x || "").trim()).filter(Boolean).slice(0, 4);
  const entrega = (inclui.length ? inclui.join(", ") : String(o.promessa || "").trim()).slice(0, 160);
  const publico = String(o.publico || ng.publico || "quem precisa disso no dia a dia").trim().slice(0, 80);
  const provas = String(o.provas || ng.briefing && ng.briefing.provas || "").trim();
  return {
    produto,
    entrega,
    publico,
    promessaComProva: provas ? String(o.promessa || "").trim().slice(0, 160) : "",
    temProva: !!provas
  };
}
function gerarGanchosUGC(args) {
  const pf = args.perfil || {};
  const v = args.vocab || {};
  const ctx = contextoOfertaUGC(args.oferta, pf);
  const evs = (Array.isArray(args.evidencias) ? args.evidencias : []).filter((e) => e && e.prova);
  const ev = evs[0] || null;
  const dor = Array.isArray(v.dores) && v.dores[0] || "n\xE3o saber por onde come\xE7ar";
  const servico = String(v.servico || "servi\xE7o").toLowerCase();
  const agendar = String(v.agendar || "agendar seu hor\xE1rio");
  const produtoCurto = ctx.produto.length > 34 ? servico : ctx.produto.toLowerCase();
  const base = [
    { estilo: "indicacao", frase: "Gente, olha essa ideia pra quem sofre com " + dor + ": " + produtoCurto + ".", angulo: ev ? "dor do nicho com evid\xEAncia do radar" : "dor do nicho declarada no perfil" },
    { estilo: "reacao", frase: "Eu n\xE3o esperava, mas foi s\xF3 " + agendar + " que eu entendi o caminho.", angulo: "rea\xE7\xE3o ao pr\xF3ximo passo, sem promessa de resultado" },
    { estilo: "mostrando", frase: "Olha como funciona: " + (ctx.entrega ? ctx.entrega.split(",")[0].toLowerCase() : "o atendimento") + ", simples assim, sem complica\xE7\xE3o.", angulo: "mostra a entrega real da oferta" }
  ];
  if (ctx.promessaComProva) {
    base[0] = { estilo: "indicacao", frase: "Gente, " + ctx.promessaComProva.replace(/\.$/, "").toLowerCase() + ". Foi assim comigo.", angulo: "promessa com prova registrada na oferta" };
  }
  return base.map((b) => {
    const frase = limparFrase(b.frase);
    return { estilo: b.estilo, frase, palavras: contarPalavras(frase), tempoSeg: tempoFalaSeg(frase), evidencia: ev, angulo: b.angulo };
  });
}
function montarPromptUGC(c) {
  const estilo = ESTILOS_UGC.find((e) => e.id === c.estilo) || ESTILOS_UGC[0];
  const canal = RESTRICOES_CANAL_UGC[String(c.canal || "reels-organico")] || RESTRICOES_CANAL_UGC["reels-organico"];
  const ctx = contextoOfertaUGC(c.oferta, c.perfil);
  const frase = limparFrase(c.frase);
  const acao = String(c.acao || c.persona.acao || "").trim();
  const prompt = [
    "V\xEDdeo vertical 9:16, estilo UGC, caseiro, gravado no celular.",
    "",
    "PESSOA: " + c.persona.pessoa + ".",
    "",
    "CEN\xC1RIO: " + c.persona.cenario + ", com objetos do dia a dia e luz natural.",
    "",
    "C\xC2MERA: selfie na m\xE3o, do peito para cima, leve tremor, sem cortes.",
    "",
    "ESTILO: " + estilo.rotulo.toLowerCase() + " (" + estilo.direcao + ").",
    "",
    "OFERTA (s\xF3 contexto): " + ctx.produto + (ctx.entrega ? ", que entrega " + ctx.entrega : "") + ", para " + ctx.publico + ".",
    "",
    "A\xC7\xC3O: " + acao + ".",
    "",
    "FALA em portugu\xEAs do Brasil, tom de conversa:",
    '"' + frase + '"',
    "",
    "\xC1UDIO: voz clara, som ambiente baixo, sem m\xFAsica.",
    "",
    "N\xC3O INCLUIR: " + canal.naoIncluir.join(", ") + "."
  ].join("\n");
  const roteiro = [
    "UGC " + estilo.rotulo + " \xB7 " + c.persona.rotulo,
    "Fala (" + contarPalavras(frase) + " palavras, cerca de " + tempoFalaSeg(frase) + "s): " + frase,
    "A\xE7\xE3o: " + acao,
    "Cen\xE1rio: " + c.persona.cenario,
    "Destino: " + canal.rotulo + ". Sem legenda queimada, sem texto na tela, sem logo, sem filtro."
  ].join("\n");
  return { prompt, roteiro, naoIncluir: canal.naoIncluir };
}
function portaoAutenticidadeUGC(prompt, frase) {
  const p = String(prompt || "");
  const f = String(frase || "");
  const tem = (re) => re.test(p);
  const itens = [
    { id: "formato", rotulo: "Vertical 9:16 caseiro", ok: tem(/9:16/) && tem(/caseiro/i), critico: true, correcao: "declare o formato vertical 9:16 caseiro, gravado no celular" },
    { id: "camera", rotulo: "Selfie na m\xE3o, peito para cima, leve tremor", ok: tem(/selfie/i) && tem(/peito para cima/i) && tem(/tremor/i), critico: true, correcao: "c\xE2mera selfie na m\xE3o, do peito para cima, com leve tremor" },
    { id: "sem-cortes", rotulo: "Tomada \xFAnica, sem cortes", ok: tem(/sem cortes/i), critico: true, correcao: "pe\xE7a tomada \xFAnica, sem cortes" },
    { id: "luz", rotulo: "Luz natural, nada de est\xFAdio", ok: tem(/luz natural/i), critico: true, correcao: "troque a luz de est\xFAdio por luz natural do ambiente" },
    { id: "cenario", rotulo: "Cen\xE1rio do dia a dia", ok: tem(/dia a dia/i), critico: false, correcao: "coloque objetos do dia a dia no cen\xE1rio" },
    { id: "audio", rotulo: "Voz clara, ambiente baixo, sem m\xFAsica", ok: tem(/sem m[úu]sica/i) && tem(/ambiente/i), critico: true, correcao: "\xE1udio com voz clara, ambiente baixo e sem m\xFAsica" },
    { id: "nao-incluir", rotulo: "Sem legenda, texto, logo e filtro", ok: tem(/N[ÃA]O INCLUIR/i) && tem(/legenda/i) && tem(/logo/i) && tem(/filtro/i), critico: true, correcao: "inclua a lista do que n\xE3o pode aparecer: legenda, texto, logo e filtro de beleza" },
    { id: "frase", rotulo: "Fala curta de conversa (at\xE9 18 palavras)", ok: contarPalavras(f) > 0 && contarPalavras(f) <= 18, critico: true, correcao: "encurte a fala para at\xE9 18 palavras, em tom de conversa" },
    { id: "oferta-contexto", rotulo: "Oferta s\xF3 como contexto", ok: tem(/OFERTA \(só contexto\)/i), critico: false, correcao: "mantenha a oferta no fundo: a fala \xE9 conversa, n\xE3o roteiro de venda" },
    { id: "sem-anuncio", rotulo: "Sem linguagem de an\xFAncio", ok: !tem(/compre agora|oferta imperd[íi]vel|promo[çc][ãa]o rel[âa]mpago|clique no link/i), critico: true, correcao: "tire a linguagem de an\xFAncio da fala e da a\xE7\xE3o" }
  ];
  const criticosOk = itens.filter((i) => i.critico).every((i) => i.ok);
  const nota = Math.round(itens.filter((i) => i.ok).length / itens.length * 100);
  return { nota, ok: criticosOk && nota >= 70, itens };
}
var RE_RESULTADO_FABRICADO = [
  /perdi\s+\d+\s*(kg|quilos)/i,
  /emagreci/i,
  /ganhei\s+R\$/i,
  /faturei/i,
  /curei/i,
  /sarou/i,
  /resultado garantido/i,
  /100%\s*(garantido|eficaz|comprovado)/i,
  /milhares de clientes/i,
  /todo mundo (está|ta) (comprando|usando)/i,
  /depoimento/i,
  /antes e depois/i
];
function governancaUGC(frase, oferta, perfil) {
  const ctx = contextoOfertaUGC(oferta, perfil);
  const bloqueios = [];
  const f = String(frase || "");
  if (RE_RESULTADO_FABRICADO.some((re) => re.test(f)) && !ctx.temProva) {
    bloqueios.push("a fala afirma um resultado que a sua oferta ainda n\xE3o prova: registre a prova real na oferta ou troque a fala pela experi\xEAncia e pelo pr\xF3ximo passo");
  }
  if (/garantido|garantia de resultado/i.test(f)) {
    bloqueios.push("garantia de resultado n\xE3o entra em UGC: fale da experi\xEAncia e do pr\xF3ximo passo");
  }
  return {
    ok: bloqueios.length === 0,
    bloqueios,
    divulgacao: "Conte\xFAdo gerado com IA a partir do roteiro aprovado por voc\xEA. Ao publicar, use a marca\xE7\xE3o de conte\xFAdo de IA que a plataforma pede e mantenha a fala fiel ao que a sua oferta prova."
  };
}
function rotaFalaUGC(env, duracaoSeg) {
  const dur = Math.min(10, Math.max(5, Number(duracaoSeg) || 8));
  if (String(env.FAL_KEY || "").trim()) {
    return { rota: "fal-nativo", nome: "V\xEDdeo com \xE1udio nativo (MiniMax H3)", custoUSD: Math.round(0.08 * dur * 100) / 100, limite: "a fala em portugu\xEAs com sincronia labial ainda est\xE1 em confer\xEAncia: assista ao resultado e aprove antes de publicar", prontoParaPublicar: false };
  }
  if (String(env.RUNWAY_API_KEY || "").trim()) {
    return { rota: "runway-voz", nome: "V\xEDdeo Runway + voz do sistema", custoUSD: Math.round(0.05 * dur * 100) / 100, limite: "o v\xEDdeo nasce sem fala: a voz entra pelo Est\xFAdio e a sincronia da boca pode n\xE3o acompanhar; confira antes de publicar", prontoParaPublicar: false };
  }
  return { rota: "guiado", nome: "Pacote pronto para gerar", custoUSD: 0, limite: "o prompt, a fala e o roteiro saem prontos para gerar no seu gerador e trazer o v\xEDdeo de volta para conferir", prontoParaPublicar: false };
}
function limparProjetoUGC(p, email) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const txt = (v, max) => String(v || "").slice(0, max);
  const id = txt(p.id, 60).trim();
  if (!id) return null;
  return {
    id,
    email: String(email || "").toLowerCase(),
    titulo: txt(p.titulo, 160) || "UGC sem t\xEDtulo",
    personaId: txt(p.personaId, 40),
    estilo: ESTILOS_UGC.some((e) => e.id === p.estilo) ? String(p.estilo) : "indicacao",
    canal: RESTRICOES_CANAL_UGC[String(p.canal || "")] ? String(p.canal) : "reels-organico",
    frase: txt(p.frase, 300),
    prompt: txt(p.prompt, 4e3),
    roteiro: txt(p.roteiro, 2e3),
    evidencia: txt(p.evidencia, 300),
    notaPortao: Math.min(100, Math.max(0, Number(p.notaPortao) || 0)),
    rota: txt(p.rota, 30),
    estado: ["rascunho", "gerando", "pronto", "guiado", "aprovado"].includes(String(p.estado || "")) ? String(p.estado) : "rascunho",
    videoUrl: /^https:\/\//.test(String(p.videoUrl || "")) ? txt(p.videoUrl, 600) : "",
    consulta: txt(p.consulta, 300),
    atualizadoEm: (/* @__PURE__ */ new Date()).toISOString()
  };
}
export {
  ESTILOS_UGC,
  PERSONAS_SUBNICHO_UGC,
  PERSONAS_UGC,
  RESTRICOES_CANAL_UGC,
  contarPalavras,
  contextoOfertaUGC,
  gerarGanchosUGC,
  governancaUGC,
  limparProjetoUGC,
  montarPromptUGC,
  personasUGC,
  portaoAutenticidadeUGC,
  rotaFalaUGC,
  tempoFalaSeg
};
