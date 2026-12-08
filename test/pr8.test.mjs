// Testes do PR 8 — skills (Closer, ads, Outliers, Finder), coerência do
// conteúdo e diagnóstico do servidor (mensagens honestas de sessão).
// Roda com: node test/pr8.test.mjs
// Extrai as funções puras do index.html e os resolvedores dos endpoints TS
// (via esbuild) e roda asserções sem tocar em rede, conta ou dado real.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(raiz, "index.html"), "utf8") + "\n" + readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8"); // 5500: fonte do app fora do index

// ---- shim de localStorage para os testes de isolamento/migração ----
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

// ---- extrator de funções puras do index.html (mesmo padrão do PR 7) ----
function extrairFonte(nome) {
  const padroes = [new RegExp("function " + nome + "\\s*\\("), new RegExp("const " + nome + "\\s*=")];
  let idx = -1;
  for (const p of padroes) { const m = p.exec(html); if (m) { idx = m.index; break; } }
  if (idx < 0) throw new Error("função não encontrada no index.html: " + nome);
  let prof = 0, i = idx, aspas = null, regex = false, classe = false, esc = false, comentario = null;
  let prev = "";
  const ultimoSignificativo = (j) => { for (let k = j - 1; k >= idx; k--) { const c = html[k]; if (c !== " " && c !== "\t" && c !== "\n" && c !== "\r") return c; } return ""; };
  for (; i < html.length; i++) {
    const c = html[i], n = html[i + 1] || "";
    if (comentario === "linha") { if (c === "\n") comentario = null; continue; }
    if (comentario === "bloco") { if (c === "*" && n === "/") { comentario = null; i++; } continue; }
    if (aspas) {
      if (esc) { esc = false; continue; }
      if (c === "\\") { esc = true; continue; }
      if (c === aspas) aspas = null;
      continue;
    }
    if (regex) {
      if (esc) { esc = false; continue; }
      if (c === "\\") { esc = true; continue; }
      if (c === "[") classe = true;
      else if (c === "]") classe = false;
      else if (c === "/" && !classe) regex = false;
      continue;
    }
    if (c === "/" && n === "/") { comentario = "linha"; i++; continue; }
    if (c === "/" && n === "*") { comentario = "bloco"; i++; continue; }
    if (c === "'" || c === '"' || c === "`") { aspas = c; continue; }
    if (c === "/") {
      const p = ultimoSignificativo(i);
      if ("=(:,[!&|?{};".includes(p) || p === "") { regex = true; classe = false; continue; }
    }
    if (c === "{" || c === "[" || c === "(") prof++;
    else if (c === "}" || c === "]") {
      prof--;
      if (prof === 0) {
        let fim = i + 1;
        while (html[fim] === " " || html[fim] === "\t" || html[fim] === "\n" || html[fim] === "\r") fim++;
        if (html[fim] === ";") fim++;
        return html.slice(idx, fim);
      }
    } else if (c === ")") prof--;
    else if (c === ";" && prof === 0) {
      return html.slice(idx, i + 1);
    }
  }
  throw new Error("fim de declaração não encontrado: " + nome);
}

const nomes = [
  "fechoCTA", "mensagemErroNuvemSync",
  "tipoDeNicho", "montarBriefing", "PERGUNTAS_BRIEFING",
  "montarProposta", "conferirValorContrato", "montarContrato",
  "diasEntre", "elegivelWinBack", "gerarWinBack",
  "OBJECAOES", "detectarObjecaoVenda", "respostaObjecao", "revisarChamada",
  "REGRAS_FOLLOWUP", "proximoFollowUp",
  "DIAS_SEMANA_PT", "interpretarHorarioCliente",
  "analisarContaAnuncios", "sugerirMudancaVerba", "gerarTresAnuncios", "descreverImagemAnuncio",
  "pontuacaoOutlier", "ehOutlier", "ordenarOutliers", "variantesTituloOutlier",
  "BUCKETS_BUSCA_DOR", "pontuarProspectoDor", "qualificaProspectoDor", "gerarAberturaDor",
  "chaveBriefings", "chavePropostas", "chaveContratos", "chaveWinbacks", "chaveOutliersSalvos", "chaveSinaisDor", "chaveContaAnuncios",
  "OCASIOES_ARTE", "LEGENDAS_MODELO",
  // Cadeia do motor de nicho (6500): LEGENDAS_MODELO delega para
  // legendaDoNicho, então a extração leva as dependências dela.
  "legendaDoNicho", "vocabNicho", "clienteIdealNicho", "ciDe", "clienteIdealDaConta",
  "pacoteComandoNicho", "padroesViraisDaConta", "classificarPadraoViral", "padraoViralPorId",
  "promessaDe", "sementeDia", "normConteudoEvidencias", "hojeISO", "ganchoDoPadrao", "chamadaDoObjetivo", "PADROES_VIRAIS", "CI_CAMPOS", "CLIENTE_IDEAL_TIPO", "PACOTES_COMANDO_TIPO", "VOCAB_TIPO", "ROT", "VOCAB_SUBNICHO",
];
const tmpFront = "/tmp/pr8-extraido.mjs";
writeFileSync(tmpFront, nomes.map(extrairFonte).join("\n") + "\nexport { " + nomes.join(", ") + " };\n");
const F = await import(tmpFront);

// ---- endpoints TS compilados com esbuild ----
function compilar(entrada, saida) {
  execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { cwd: raiz, stdio: "pipe" });
}
compilar("lib/server/handlers/health.ts", "/tmp/pr8-health.mjs");
compilar("lib/server/handlers/outliers.ts", "/tmp/pr8-outliers.mjs");
compilar("lib/server/handlers/finder.ts", "/tmp/pr8-finder.mjs");
compilar("lib/server/handlers/ads-account.ts", "/tmp/pr8-ads-account.mjs");
const saude = await import("/tmp/pr8-health.mjs");
const outliers = await import("/tmp/pr8-outliers.mjs");
const finder = await import("/tmp/pr8-finder.mjs");
const adsAccount = await import("/tmp/pr8-ads-account.mjs");

// ---- harness ----
let passou = 0, falhou = 0;
const falhas = [];
function ok(cond, nome) { if (cond) { passou++; } else { falhou++; falhas.push(nome); console.error("FALHOU: " + nome); } }
function eq(a, b, nome) { ok(JSON.stringify(a) === JSON.stringify(b), nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }
const CIFRAO = "R" + "$";

// ============ 1. Coerência do conteúdo: a chamada segue a intenção ============
{
  eq(F.fechoCTA("converter", "Me chama no direct"), "\n\nMe chama no direct", "fechoCTA: converter devolve a chamada");
  eq(F.fechoCTA("atrair", "Me chama no direct"), "", "fechoCTA: atrair não leva chamada");
  eq(F.fechoCTA("reativar", "Me chama no direct"), "", "fechoCTA: reativar não leva chamada");
  eq(F.fechoCTA("educar", "Me chama no direct"), "", "fechoCTA: educar não leva chamada");
  const c = { tema: "Harmonização facial", pub: "mulheres de 30 a 50 anos", sv: "harmonização", chamada: "CHAMADA-TESTE" };
  const saudacao = F.OCASIOES_ARTE[0].sug[0]; // Agradecimento de fim de ano, obj reativar
  eq(saudacao.obj, "reativar", "ocasião: agradecimento de fim de ano é reativar");
  ok(!saudacao.leg(c, saudacao.obj).includes("CHAMADA-TESTE"), "ocasião: saudação de fim de ano sem chamada de venda");
  const convite = F.OCASIOES_ARTE[0].sug[2]; // Convite para começar 2027, obj converter
  eq(convite.obj, "converter", "ocasião: convite de ano novo é converter");
  ok(convite.leg(c, convite.obj).includes("CHAMADA-TESTE"), "ocasião: convite de oferta mantém a chamada");
  ok(!F.LEGENDAS_MODELO.atrair[0](c, "atrair").includes("CHAMADA-TESTE"), "legenda: atrair sem chamada de venda");
  ok(!F.LEGENDAS_MODELO.educar[0](c, "educar").includes("CHAMADA-TESTE"), "legenda: educar sem chamada de venda");
  ok(!F.LEGENDAS_MODELO.reativar[0](c, "reativar").includes("CHAMADA-TESTE"), "legenda: reativar sem chamada de venda");
  // Motor de nicho (6500): converter fecha com chamada de WhatsApp do
  // nicho; atrair/educar/reativar não levam chamada de venda.
  ok(F.LEGENDAS_MODELO.converter[0](c, "converter").includes("WhatsApp"), "legenda: converter mantém a chamada");
}

// ============ 2. Briefing pré-reunião ============
{
  const b = F.montarBriefing({ empresa: "Clínica Sorriso", site: "clinicasorriso.com.br", descricao: "odontologia com foco em implantes", servicos: ["implante", "clareamento"], anos: "5 anos", gap: "não vi agendamento online no site", nicho: "Dentista / implantes" });
  eq(b.empresa, "Clínica Sorriso", "briefing: empresa");
  eq(b.fontes, ["clinicasorriso.com.br"], "briefing: fonte é o site");
  ok(b.pontos.some(p => p.includes("implante")), "briefing: ponto com os serviços");
  ok(b.pontos.some(p => p.includes("agendamento online")), "briefing: ponto observado marcado como pergunta, não afirmação");
  ok(b.perguntas.length >= 2 && b.perguntas.some(p => p.includes("implante") || p.includes("agendar")), "briefing: perguntas do nicho de dentista");
  ok(!JSON.stringify(b).includes(CIFRAO), "briefing: nenhum preço no briefing");
  const b2 = F.montarBriefing({ empresa: "Escritório Muniz", site: "", servicos: [], nicho: "Advocacia trabalhista" });
  ok(b2.perguntas.some(p => p.toLowerCase().includes("demitido") || p.toLowerCase().includes("caso")), "briefing: advocacia trabalhista tem perguntas próprias");
}

// ============ 3. Proposta comercial ============
{
  const p = F.montarProposta({ empresa: "Elite", cliente: "Clínica Sorriso", problema: "não consegue agendar fora do horário", opcoes: [
    { nome: "Plano mensal", entrada: "sem entrada", mensal: "399 por mês", inclui: "site + anúncios", recomendada: true },
    { nome: "Projeto completo", entrada: "entrada única", mensal: "", inclui: "site", recomendada: false },
  ] });
  eq(p.pronta, true, "proposta: pronta com 2 opções");
  eq(p.validaAteDias, 14, "proposta: validade de 14 dias");
  eq(p.opcoes.filter(o => o.recomendada).length, 1, "proposta: uma recomendada");
  ok(!JSON.stringify(p).includes(CIFRAO), "proposta: valores como o usuário escreveu, sem símbolo de moeda inventado");
  const vazia = F.montarProposta({ cliente: "X", opcoes: [] });
  eq(vazia.pronta, false, "proposta: sem opção, não fica pronta");
  ok(vazia.erros.length > 0, "proposta: sem opção, avisa o erro");
  const muitas = F.montarProposta({ cliente: "X", opcoes: [{ nome: "A" }, { nome: "B" }, { nome: "C" }, { nome: "D" }] });
  eq(muitas.opcoes.length, 3, "proposta: no máximo 3 opções");
  const duasRec = F.montarProposta({ cliente: "X", opcoes: [{ nome: "A", recomendada: true }, { nome: "B", recomendada: true }] });
  eq(duasRec.pronta, false, "proposta: duas recomendadas, não fica pronta");
}

// ============ 4. Contrato e conferência do valor ============
{
  eq(F.conferirValorContrato("399 por mês", "399 por mês").ok, true, "contrato: valor igual ao combinado, ok");
  const dif = F.conferirValorContrato("499 por mês", "399 por mês");
  eq(dif.ok, false, "contrato: valor diferente, trava");
  ok(dif.aviso.includes("CONFERIR"), "contrato: aviso pede para conferir com o cliente");
  eq(F.conferirValorContrato("", "399 por mês").ok, false, "contrato: sem valor, não fica pronto");
  const c = F.montarContrato({ empresa: "Elite", cliente: "Clínica Sorriso", servicos: "site com agendamento", valor: "399 por mês", valorAcordado: "399 por mês", prazo: "mês a mês", inicio: "site no ar em até 14 dias" });
  eq(c.modelo, true, "contrato: marcado como modelo");
  eq(c.check.ok, true, "contrato: valor conferido");
  eq(c.faltando.length, 0, "contrato: nada faltando");
  const c2 = F.montarContrato({ empresa: "Elite", cliente: "X", servicos: "", valor: "399 por mês", valorAcordado: "399 por mês", prazo: "", inicio: "" });
  ok(c2.faltando.includes("Serviços") && c2.faltando.includes("Prazo"), "contrato: lista o que falta preencher");
}

// ============ 5. Retomar negociação (win-back) ============
{
  const hoje = "2026-12-05";
  eq(F.elegivelWinBack({ disseNao: true }, hoje).elegivel, false, "win-back: quem disse não, nunca");
  eq(F.elegivelWinBack({ cancelou: true }, hoje).elegivel, false, "win-back: quem cancelou, nunca");
  eq(F.elegivelWinBack({ naoContatar: true }, hoje).elegivel, false, "win-back: quem pediu para não contatar, nunca");
  eq(F.elegivelWinBack({ winbacks: 1 }, hoje).elegivel, false, "win-back: uma tentativa por negociação");
  eq(F.elegivelWinBack({ motivo: "prazo", perdidoEm: "2026-09-01" }, hoje).elegivel, true, "win-back: perdida há 60 dias ou mais, pronta");
  eq(F.elegivelWinBack({ motivo: "prazo", perdidoEm: "2026-11-20" }, hoje).elegivel, false, "win-back: perdida há menos de 60 dias, esperar");
  eq(F.elegivelWinBack({ motivo: "concorrente", perdidoEm: "2026-05-01" }, hoje).elegivel, true, "win-back: perdeu para outro há 180 dias, só um oi amistoso");
  eq(F.elegivelWinBack({ motivo: "concorrente", perdidoEm: "2026-11-01" }, hoje).elegivel, false, "win-back: perdeu para outro há pouco, esperar 180 dias");
  eq(F.elegivelWinBack({ motivo: "silencio", followups: 2, ultimaAtividade: "2026-10-01" }, hoje).elegivel, false, "win-back: silêncio com follow-up sobrando, usar o follow-up");
  eq(F.elegivelWinBack({ motivo: "silencio", followups: 3, ultimaAtividade: "2026-10-01" }, hoje).elegivel, true, "win-back: silêncio há 30 dias depois dos 3 follow-ups");
  eq(F.elegivelWinBack({ motivo: "prazo", revisitarEm: "2026-12-01" }, hoje).elegivel, true, "win-back: data combinada para voltar, pronta");
  const msg = F.gerarWinBack({ empresa: "Clínica Sorriso", motivo: "orcamento" }, "lançamos um plano novo para clínicas");
  ok(msg.includes("Clínica Sorriso") && msg.includes("lançamos um plano novo"), "win-back: mensagem com a empresa e a novidade");
  ok(msg.includes("Se não, sem problema nenhum"), "win-back: saída honrosa sem pressão");
}

// ============ 6. Coach de objeção ============
{
  eq(F.detectarObjecaoVenda("está caro para mim agora"), "preco", "coach: está caro é preço");
  eq(F.detectarObjecaoVenda("vou pensar e te falo"), "pensar", "coach: vou pensar é pensar");
  eq(F.detectarObjecaoVenda("agora não, depois a gente vê"), "prazo", "coach: agora não é prazo");
  eq(F.detectarObjecaoVenda("preciso falar com meu sócio"), "decidir", "coach: sócio é quem decide");
  eq(F.detectarObjecaoVenda("já tenho uma agência"), "temOutro", "coach: já tem alguém");
  eq(F.detectarObjecaoVenda("isso funciona mesmo?"), "funciona", "coach: funciona mesmo é prova");
  eq(F.detectarObjecaoVenda("me manda as informações"), "info", "coach: manda as informações");
  eq(F.detectarObjecaoVenda("bom dia, tudo bem?"), null, "coach: saudação não é objeção");
  const r = F.respostaObjecao("preco", { linhaValor: "a maioria recupera o valor com 2 clientes novos por mês", planoB: "plano mensal", prova: "clínicas parecidas usam o mesmo fluxo" });
  ok(r.dizer.includes("plano mensal"), "coach: resposta de preço oferece o plano B");
  ok(r.dizer.includes("2 clientes novos"), "coach: resposta usa a linha de valor");
  ok(r.porQue.length > 0, "coach: resposta explica por que funciona");
  const r2 = F.respostaObjecao("preco", {});
  ok(r2.falta.length > 0, "coach: sem linha de valor, avisa o que falta");
  eq(F.respostaObjecao("inexistente", {}), null, "coach: objeção desconhecida não inventa resposta");
  const rev = F.revisarChamada({ falouMin: 20, clienteMin: 10, perguntas: 3, proximoPasso: "enviar a proposta hoje" });
  eq(rev.falouPct, 67, "revisão: quem falou 20 de 30 minutos falou 67%");
  ok(rev.resumo.includes("deixe o cliente falar mais"), "revisão: falou demais, orienta a ouvir");
  const rev2 = F.revisarChamada({ falouMin: 5, clienteMin: 25, perguntas: 6, proximoPasso: "" });
  eq(rev2.falouPct, 17, "revisão: quem falou pouco, proporção boa");
  ok(rev2.proximoPasso === "", "revisão: sem próximo passo, fica vazio para avisar");
}

// ============ 7. Regras de follow-up ============
{
  eq(F.REGRAS_FOLLOWUP.maximo, 3, "follow-up: no máximo 3");
  eq(F.proximoFollowUp("2026-11-30", 0, "2026-12-05").data, "2026-12-02", "follow-up: primeiro em 2 dias");
  eq(F.proximoFollowUp("2026-11-30", 1, "2026-12-05").data, "2026-12-04", "follow-up: segundo em mais 2 dias");
  eq(F.proximoFollowUp("2026-11-30", 2, "2026-12-05").data, "2026-12-08", "follow-up: terceiro em mais 4 dias, último");
  eq(F.proximoFollowUp("2026-11-30", 2, "2026-12-05").ultimo, true, "follow-up: terceiro é o último");
  eq(F.proximoFollowUp("2026-12-03", 0, "2026-12-05").data, "2026-12-07", "follow-up: cai no sábado, vai para segunda");
  eq(F.proximoFollowUp("2026-11-30", 3, "2026-12-05"), null, "follow-up: depois de 3, para");
  eq(F.proximoFollowUp("2026-10-01", 0, "2026-12-05"), null, "follow-up: depois de 30 dias, para");
}

// ============ 8. Agenda: resposta do cliente vira compromisso ============
{
  eq(F.interpretarHorarioCliente("quinta às 14h pode ser", "2026-12-05"), { data: "2026-12-10", hora: "14:00" }, "agenda: quinta às 14h a partir de sábado");
  eq(F.interpretarHorarioCliente("amanhã às 10h", "2026-12-05"), { data: "2026-12-06", hora: "10:00" }, "agenda: amanhã às 10h");
  eq(F.interpretarHorarioCliente("hoje às 9h", "2026-12-05"), { data: "2026-12-05", hora: "09:00" }, "agenda: hoje às 9h");
  eq(F.interpretarHorarioCliente("dia 20 às 15h", "2026-12-05"), { data: "2026-12-20", hora: "15:00" }, "agenda: dia 20 às 15h");
  eq(F.interpretarHorarioCliente("quinta", "2026-12-05"), null, "agenda: sem horário, não marca");
  eq(F.interpretarHorarioCliente("", "2026-12-05"), null, "agenda: sem texto, não marca");
}

// ============ 9. Conta de anúncios: leitura e verba ============
{
  const linhas = [
    { nome: "A", gasto: 500, resultados: 25, custoPorResultado: 20, ctr: 2.0, frequencia: 1.5, orcamentoDiario: 50 },
    { nome: "B", gasto: 300, resultados: 5, custoPorResultado: 60, ctr: 0.5, frequencia: 4.5, orcamentoDiario: 30 },
    { nome: "C", gasto: 100, resultados: 10, custoPorResultado: 10, ctr: 1.8, frequencia: 2.0, orcamentoDiario: 20 },
  ];
  const a = F.analisarContaAnuncios(linhas);
  eq(a.gastoTotal, 900, "conta: gasto total");
  eq(a.resTotal, 40, "conta: resultados totais");
  ok(Math.abs(a.mediaCusto - 22.5) < 0.01, "conta: custo médio por resultado");
  ok(a.funcionando.map(l => l.nome).includes("A") && a.funcionando.map(l => l.nome).includes("C"), "conta: A e C funcionam (custo abaixo da média)");
  ok(a.cansando.map(l => l.nome).includes("B"), "conta: B cansa (frequência alta e CTR abaixo da mediana)");
  ok(a.verbaPresa.map(l => l.nome).includes("B"), "conta: B prende verba (gasto alto e custo bem acima da média)");
  const sug = F.sugerirMudancaVerba(a);
  ok(sug.length <= 3 && sug.length >= 1, "verba: no máximo 3 sugestões");
  ok(sug.every(s => s.de && s.para && s.valorDia > 0 && s.motivo && s.risco && s.passos), "verba: cada sugestão tem de, para, valor por dia, motivo, risco e passo a passo");
  ok(sug[0].de === "B" && sug[0].para === "A", "verba: tira da que prende e manda para a que funciona");
  const ads = F.gerarTresAnuncios({ servico: "harmonização facial", publico: "mulheres de 30 a 50 anos", oferta: "avaliação gratuita nesta semana", origem: "padrão da concorrência", cta: "Saiba mais", destino: "WhatsApp" });
  eq(ads.length, 3, "anúncios: 3 anúncios novos");
  ok(ads.every(x => x.textos.length === 3 && x.titulos.length === 2 && x.cta === "Saiba mais" && x.destino === "WhatsApp"), "anúncios: 3 textos, 2 títulos, CTA e destino em cada um");
  ok(ads.every(x => x.textos.every(t => t.length <= 150)), "anúncios: texto com no máximo 150 caracteres");
  ok(!JSON.stringify(ads).includes(CIFRAO), "anúncios: nenhum preço inventado");
  ok(ads.every(x => x.origem === "padrão da concorrência"), "anúncios: origem informada");
  const img = F.descreverImagemAnuncio(ads[0], "Harmonização facial");
  eq(img.length, 3, "imagem: descrição em 3 linhas");
  ok(img.join(" ").includes("1440 x 1800") && img.join(" ").includes("1440 x 2560"), "imagem: formatos do feed e dos stories");
  ok(!img.join(" ").toLowerCase().includes("concorrente") || img.join(" ").includes("sem logo de concorrente"), "imagem: nunca usa logo de concorrente");
}

// ============ 10. Vídeos que viralizaram (Outliers) ============
{
  eq(F.pontuacaoOutlier(100000, 10000), 10, "outlier: 100 mil views sobre mediana de 10 mil é 10x");
  eq(F.ehOutlier({ views: 10000, mediana: 5000 }), true, "outlier: 10 mil views e 2x, vale");
  eq(F.ehOutlier({ views: 9000, mediana: 1000 }), false, "outlier: menos de 10 mil views, não vale");
  eq(F.ehOutlier({ views: 15000, mediana: 10000 }), false, "outlier: menos de 2x, não vale");
  const lista = F.ordenarOutliers([
    { titulo: "A", views: 20000, mediana: 10000 },
    { titulo: "B", views: 500000, mediana: 10000 },
    { titulo: "C", views: 5000, mediana: 1000 },
    { titulo: "D", views: 30000, mediana: 5000 },
  ], 10);
  eq(lista.map(v => v.titulo), ["B", "D", "A"], "outlier: ordena pela nota e corta quem não é outlier");
  const titulos = F.variantesTituloOutlier({ titulo: "How to grow your business" }, "Harmonização facial");
  eq(titulos.length, 3, "outlier: 3 títulos novos por vídeo");
  ok(titulos.every(t => t.length <= 100 && t.includes("Harmonização facial")), "outlier: títulos em português, adaptados ao nicho");
}

// ============ 11. Busca por dor (First Customer Finder) ============
{
  eq(F.BUCKETS_BUSCA_DOR.length, 5, "dor: 5 frentes de busca");
  const s = F.pontuarProspectoDor({ dor: 80, encaixe: 70, momento: 60, contato: 50, prova: 40 });
  eq(s.nota, 65, "dor: nota ponderada (dor 30%, encaixe 25%, momento 20%, contato 10%, prova 15%)");
  eq(F.qualificaProspectoDor({ dor: 80, encaixe: 70, momento: 60, contato: 50, prova: 40, sinal: "não aguento mais esperar" }).qualificado, true, "dor: nota 65 com sinal, entra na lista");
  eq(F.qualificaProspectoDor({ dor: 30, encaixe: 30, momento: 30, contato: 30, prova: 30, sinal: "x" }).qualificado, false, "dor: abaixo de 50, não entra na lista");
  eq(F.qualificaProspectoDor({ dor: 90, encaixe: 90, momento: 90, contato: 90, prova: 90 }).qualificado, false, "dor: nota alta sem sinal citado, não entra na lista");
  const ab = F.gerarAberturaDor({ nome: "Mariana", contexto: "não consegue agendar cliente fora do horário" });
  ok(ab.split(/\s+/).length < 90, "dor: abordagem com menos de 90 palavras");
  ok(ab.includes("Mariana") && ab.includes("não consegue agendar"), "dor: abordagem cita a pessoa e o problema dela");
  ok(!ab.toLowerCase().includes("compre") && !ab.toLowerCase().includes("promoção"), "dor: abordagem não empurra venda");
}

// ============ 12. Isolamento por login ============
{
  ok(F.chaveBriefings("a@b.com") !== F.chaveBriefings("c@d.com"), "isolamento: briefings de logins diferentes não se misturam");
  ok(F.chavePropostas("a@b.com") !== F.chavePropostas("c@d.com"), "isolamento: propostas de logins diferentes não se misturam");
  ok(F.chaveContratos("a@b.com") !== F.chaveContratos("c@d.com"), "isolamento: contratos de logins diferentes não se misturam");
  ok(F.chaveWinbacks("a@b.com") !== F.chaveWinbacks("c@d.com"), "isolamento: retomadas de logins diferentes não se misturam");
  ok(F.chaveOutliersSalvos("a@b.com") !== F.chaveOutliersSalvos("c@d.com"), "isolamento: vídeos salvos de logins diferentes não se misturam");
  ok(F.chaveSinaisDor("a@b.com") !== F.chaveSinaisDor("c@d.com"), "isolamento: sinais de dor de logins diferentes não se misturam");
  ok(F.chaveContaAnuncios("a@b.com") !== F.chaveContaAnuncios("c@d.com"), "isolamento: conta de anúncios de logins diferentes não se mistura");
  ok(F.chaveBriefings("A@B.com").includes("a@b.com"), "isolamento: a chave usa o e-mail em minúsculas");
}

// ============ 13. Mensagem honesta de erro da nuvem ============
{
  const srv = "Não consegui confirmar a sua conta na nuvem agora. Entre de novo com a conta da nuvem ou siga pelo modo manual, que continua funcionando.";
  const relogin = "Não consegui confirmar a sua conta. Entre de novo com a conta da nuvem.";
  eq(F.mensagemErroNuvemSync(401, "sessão inválida", { supabase: false }), srv, "erro: 401 com servidor sem configuração, mensagem do servidor");
  eq(F.mensagemErroNuvemSync(401, "sessão inválida", { supabase: true }), relogin, "erro: 401 com servidor configurado, pedir para entrar de novo");
  eq(F.mensagemErroNuvemSync(401, "sessão inválida", null), relogin, "erro: 401 com diagnóstico desconhecido, pedir para entrar de novo");
  eq(F.mensagemErroNuvemSync(400, "a busca ao vivo está a caminho: enquanto isso, use o modo manual para modelar os anúncios que você encontrar.", { supabase: true }), "a busca ao vivo está a caminho: enquanto isso, use o modo manual para modelar os anúncios que você encontrar.", "erro: 400 com a busca ao vivo a caminho, mensagem atual");
  eq(F.mensagemErroNuvemSync(400, "a Meta recusou a busca", { supabase: true }, "O Google recusou: "), "O Google recusou: a Meta recusou a busca", "erro: 400 com prefixo, mantém o prefixo");
  eq(F.mensagemErroNuvemSync(500, "", { supabase: true }), "Não foi possível falar com o servidor agora. Tente novamente.", "erro: sem texto do servidor, mensagem genérica");
}

// ============ 14. Endpoint de diagnóstico (só booleans) ============
{
  function mockReq() { return { method: "GET", headers: {}, query: {} }; }
  function mockRes() {
    const r = { statusCode: 0, body: null, headers: {}, status(n) { this.statusCode = n; return this; }, json(o) { this.body = o; }, setHeader(k, v) { this.headers[k] = v; }, send(b) { this.body = b; }, end() {} };
    return r;
  }
  const chaves = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "META_AD_LIBRARY_TOKEN", "YOUTUBE_API_KEY", "META_ADS_APP_ID", "META_ADS_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"];
  const guardadas = {};
  for (const k of chaves) guardadas[k] = process.env[k];
  process.env.SUPABASE_URL = "https://exemplo.supabase.co";
  process.env.SUPABASE_ANON_KEY = "anon-secreto-123";
  process.env.META_AD_LIBRARY_TOKEN = "token-secreto-456";
  process.env.YOUTUBE_API_KEY = "yt-secreto-789";
  process.env.META_ADS_APP_ID = "app-123";
  process.env.META_ADS_APP_SECRET = "segredo-456";
  process.env.GOOGLE_OAUTH_CLIENT_ID = "cid-789";
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = "csecret-012";
  const res1 = mockRes();
  await saude.default(mockReq(), res1);
  eq(res1.statusCode, 200, "health: GET responde 200");
  eq(res1.body, { ok: true, supabase: true, nuvemServidor: false, metaToken: true, youtube: true, metaAds: true, googleOAuth: true, llm: false, gemini: false, claude: false, groq: false, transcricao: false, fal: false, runway: false, stock: false, canva: false, voz: true, whatsapp: false, push: false, sms: false, metaLeads: false, evolution: false, googlePerformance: true, melhoria: true, melhoriaNuvem: false, avisosAutomaticos: false, dominios: true, compraDominio: false, publicacao: false, vozIA: true, estudioVoz: false, midiaProjetos: true, integracoes: true, skills: true, photoshop: false, photopea: true, editoresPro: true, vozNatural: false, elevenlabs: false, ugc: true, ugcGeracao: false, transcricaoReserva: false, llmMotivo: "", llmStatus: 0, provedoresIA: { gemini: { ligado: false, status: 0, motivo: "" }, openai: { ligado: false, status: 0, motivo: "" }, claude: { ligado: false, status: 0, motivo: "" }, groq: { ligado: false, status: 0, motivo: "" } }, llmMotivoQuando: "", modelosGemini: {}, llmUltimoErro: { modelo: "", versao: "", status: 0, codigo: "", mensagem: "", quando: "" }, geminiComboVerificado: null, geminiDiagnostico: null, vozOrcamento: "ok" }, "health: com tudo configurado, todos os booleans verdadeiros");
  eq(res1.body, { ok: true, supabase: true, nuvemServidor: false, metaToken: true, youtube: true, metaAds: true, googleOAuth: true, llm: false, gemini: false, claude: false, groq: false, transcricao: false, fal: false, runway: false, stock: false, canva: false, voz: true, whatsapp: false, push: false, sms: false, metaLeads: false, evolution: false, googlePerformance: true, melhoria: true, melhoriaNuvem: false, avisosAutomaticos: false, dominios: true, compraDominio: false, publicacao: false, vozIA: true, estudioVoz: false, midiaProjetos: true, integracoes: true, skills: true, photoshop: false, photopea: true, editoresPro: true, vozNatural: false, elevenlabs: false, ugc: true, ugcGeracao: false, transcricaoReserva: false, llmMotivo: "", llmStatus: 0, provedoresIA: { gemini: { ligado: false, status: 0, motivo: "" }, openai: { ligado: false, status: 0, motivo: "" }, claude: { ligado: false, status: 0, motivo: "" }, groq: { ligado: false, status: 0, motivo: "" } }, llmMotivoQuando: "", modelosGemini: {}, llmUltimoErro: { modelo: "", versao: "", status: 0, codigo: "", mensagem: "", quando: "" }, geminiComboVerificado: null, geminiDiagnostico: null, vozOrcamento: "ok" }, "health: com tudo configurado, todos os booleans verdadeiros");
  ok(Object.entries(res1.body).every(([k, v]) => ["llmMotivo", "llmMotivoQuando", "vozOrcamento"].includes(k) ? typeof v === "string" : k === "llmStatus" ? typeof v === "number" : k === "modelosGemini" ? (v && typeof v === "object") : k === "llmUltimoErro" ? (v && typeof v === "object" && typeof v.status === "number" && typeof v.mensagem === "string" && !/AIza|key=/i.test(JSON.stringify(v))) : (k === "geminiComboVerificado" || k === "geminiDiagnostico") ? (v === null || typeof v === "object") : k === "provedoresIA" ? (v && typeof v === "object" && Object.values(v).every(x => typeof x.ligado === "boolean" && typeof x.status === "number" && typeof x.motivo === "string")) : typeof v === "boolean"), "health: booleans e diagnostico sem segredo");
  const txt1 = JSON.stringify(res1.body);
  ok(!txt1.includes("secreto") && !txt1.includes("token-secreto") && !txt1.includes("yt-secreto") && !txt1.includes("segredo") && !txt1.includes("supabase.co") && !txt1.includes("app-123"), "health: nenhum valor de chave aparece na resposta");
  for (const k of chaves) delete process.env[k];
  const res2 = mockRes();
  await saude.default(mockReq(), res2);
  eq(res2.body, { ok: true, supabase: false, nuvemServidor: false, metaToken: false, youtube: false, metaAds: false, googleOAuth: false, llm: false, gemini: false, claude: false, groq: false, transcricao: false, fal: false, runway: false, stock: false, canva: false, voz: true, whatsapp: false, push: false, sms: false, metaLeads: false, evolution: false, googlePerformance: false, melhoria: false, melhoriaNuvem: false, avisosAutomaticos: false, dominios: true, compraDominio: false, publicacao: false, vozIA: true, estudioVoz: false, midiaProjetos: false, integracoes: false, skills: false, photoshop: false, photopea: true, editoresPro: true, vozNatural: false, elevenlabs: false, ugc: true, ugcGeracao: false, transcricaoReserva: false, llmMotivo: "", llmStatus: 0, provedoresIA: { gemini: { ligado: false, status: 0, motivo: "" }, openai: { ligado: false, status: 0, motivo: "" }, claude: { ligado: false, status: 0, motivo: "" }, groq: { ligado: false, status: 0, motivo: "" } }, llmMotivoQuando: "", modelosGemini: {}, llmUltimoErro: { modelo: "", versao: "", status: 0, codigo: "", mensagem: "", quando: "" }, geminiComboVerificado: null, geminiDiagnostico: null, vozOrcamento: "ok" }, "health: sem nada configurado, todos os booleans falsos menos a busca de domínios");
  eq(res2.body, { ok: true, supabase: false, nuvemServidor: false, metaToken: false, youtube: false, metaAds: false, googleOAuth: false, llm: false, gemini: false, claude: false, groq: false, transcricao: false, fal: false, runway: false, stock: false, canva: false, voz: true, whatsapp: false, push: false, sms: false, metaLeads: false, evolution: false, googlePerformance: false, melhoria: false, melhoriaNuvem: false, avisosAutomaticos: false, dominios: true, compraDominio: false, publicacao: false, vozIA: true, estudioVoz: false, midiaProjetos: false, integracoes: false, skills: false, photoshop: false, photopea: true, editoresPro: true, vozNatural: false, elevenlabs: false, ugc: true, ugcGeracao: false, transcricaoReserva: false, llmMotivo: "", llmStatus: 0, provedoresIA: { gemini: { ligado: false, status: 0, motivo: "" }, openai: { ligado: false, status: 0, motivo: "" }, claude: { ligado: false, status: 0, motivo: "" }, groq: { ligado: false, status: 0, motivo: "" } }, llmMotivoQuando: "", modelosGemini: {}, llmUltimoErro: { modelo: "", versao: "", status: 0, codigo: "", mensagem: "", quando: "" }, geminiComboVerificado: null, geminiDiagnostico: null, vozOrcamento: "ok" }, "health: sem nada configurado, todos os booleans falsos menos a busca de domínios");
  const res3 = mockRes();
  await saude.default({ method: "POST", headers: {}, query: {} }, res3);
  eq(res3.statusCode, 405, "health: só aceita GET");
  for (const k of chaves) { if (guardadas[k] !== undefined) process.env[k] = guardadas[k]; }
  eq(saude.diagnosticoServidor({ SUPABASE_URL: "x", SUPABASE_ANON_KEY: "" }).supabase, false, "health: falta uma das duas do Supabase, supabase falso");
  eq(saude.diagnosticoServidor({ META_ADS_APP_ID: "x", META_ADS_APP_SECRET: "" }).metaAds, false, "health: falta o segredo da Meta, metaAds falso");
}

// ============ 15. Endpoints novos: resolvedores puros ============
{
  eq(outliers.resolverChaveYouTube("chave").origem, "centralizada", "outliers: chave centralizada resolve");
  eq(outliers.resolverChaveYouTube("").origem, "nenhuma", "outliers: sem chave, nenhuma");
  const quatroDiasAtras = new Date(Date.now() - 4 * 86500000).toISOString();
  const v = outliers.normalizarVideoOutliers({ id: "abc123", snippet: { title: "Como vender mais", channelTitle: "Canal X", publishedAt: quatroDiasAtras, channelId: "UC1" }, statistics: { viewCount: "120000" } }, 10000);
  eq(v.url, "https://www.youtube.com/watch?v=abc123", "outliers: URL do vídeo");
  eq(v.views, 120000, "outliers: views normalizadas");
  eq(v.mediana, 10000, "outliers: mediana normalizada");
  ok(v.dias >= 3 && v.dias <= 5, "outliers: dias desde a publicação");
  eq(finder.hostPermitido("https://www.reddit.com/r/exemplo"), true, "finder: URL pública, ok");
  eq(finder.hostPermitido("http://localhost:3000/x"), false, "finder: localhost, não");
  eq(finder.hostPermitido("http://127.0.0.1/x"), false, "finder: IP local, não");
  eq(finder.hostPermitido("http://192.168.1.10/x"), false, "finder: rede privada, não");
  eq(finder.hostPermitido("ftp://exemplo.com/x"), false, "finder: só http/https");
  eq(finder.hostPermitido("https://usuario:senha@exemplo.com/x"), false, "finder: com credencial na URL, não");
  eq(finder.hostPermitido("não é url"), false, "finder: texto não é URL");
  eq(finder.tituloDaPagina("<html><head><title>  Minha reclamação  </title></head></html>"), "Minha reclamação", "finder: título da página");
  eq(finder.tituloDaPagina("<html>sem título</html>"), "", "finder: sem título, vazio");
  const urlAuth = adsAccount.montarUrlAuthMeta("app-123", "https://elite-ai-comercial.vercel.app/", "meta-ads");
  ok(urlAuth.includes("client_id=app-123") && urlAuth.includes("ads_read") && urlAuth.includes("state=meta-ads"), "ads: URL de autorização com cliente, escopo e estado");
  ok(!urlAuth.includes("segredo") && !urlAuth.includes("SECRET"), "ads: URL de autorização sem segredo");
  const linha = adsAccount.normalizarLinhaAnuncio({ campaign_name: "Harmonização - vídeo 1", spend: "250.00", actions: [{ action_type: "lead", value: "12" }, { action_type: "link_click", value: "300" }], ctr: "1.4", frequency: "2.1", daily_budget: "3000" });
  eq(linha.nome, "Harmonização - vídeo 1", "ads: nome da campanha");
  eq(linha.gasto, 250, "ads: gasto normalizado");
  eq(linha.resultados, 12, "ads: resultados contam só conversão, não clique");
  ok(Math.abs(linha.custoPorResultado - 250 / 12) < 0.01, "ads: custo por resultado");
  eq(linha.orcamentoDiario, 30, "ads: orçamento diário de centavos para reais");
}

// ============ 16. Render: as seções novas existem no index.html ============
{
  for (const id of ["sec-briefing", "sec-proposta", "sec-contrato", "sec-retomar", "sec-coach", "sec-conta-anuncios", "sec-virais", "sec-busca-dor"]) {
    ok(html.includes('id="' + id + '"'), "render: seção " + id + " existe");
  }
  for (const nome of ["Briefing pré-reunião", "Proposta comercial", "Contrato de prestação de serviço", "Retomar negociação", "Coach de objeção", "Conta de anúncios · leitura e verba", "Vídeos que viralizaram", "Busca por dor"]) {
    ok(html.includes(nome), "menu: " + nome + " no menu");
  }
  ok(html.includes("2026.12.06.3500"), "render: versão 2026.12.06.3500");
  ok(html.includes("id: 28"), "render: Novidades id 28");
  // PR 9: "Imagem pronta do anúncio" saiu do Em breve (a geração de imagem virou real com o fal.ai); entrou a voz com IA.
  // PR 13: a voz com IA saiu do Em breve (virou função de verdade) e segue como seção real.
  ok(html.includes("Envio de proposta por e-mail") && html.includes("Voz com IA · narração e mascote"), "render: Em breve com os itens novos");
  ok(html.includes("/api/health") && html.includes("diagnosticoServidor"), "render: diagnóstico do servidor no front");
  ok(html.includes("Nada foi alterado na sua conta"), "render: aviso de que nada muda na conta de anúncios");
  ok(html.includes("Regras de follow-up"), "render: regras de follow-up nos lembretes");
  ok(html.includes("O cliente respondeu com uma data?"), "render: caixa de resposta do cliente na agenda");
  ok(html.includes("Histórico do contato"), "render: histórico do contato no CRM");
  ok(html.includes("A busca cobre só vídeos em inglês no YouTube dos Estados Unidos"), "render: limite honesto dos vídeos em inglês");
  ok(html.includes("não um comprador"), "render: busca por dor avisa que o nome não é um comprador");
  ok(html.includes("um advogado deve ler"), "render: contrato avisa sobre o advogado");
  ok(html.includes("base legal ou consentimento"), "render: LGPD avisada nos módulos");
}

// ============ 17. Regras absolutas no que é novo ============
{
  const inicio = html.indexOf("// ===== PR 8: Skills");
  const fim = html.indexOf("function CartaoFuncionalidades", inicio);
  const bloco = html.slice(inicio, fim);
  ok(bloco.length > 1000, "regras: bloco do PR 8 presente no index.html");
  ok(!bloco.includes("Viver de IA"), "regras: zero Viver de IA no bloco do PR 8");
  // 6100: a faixa de vendas mostra os números do próprio dono com a
  // máscara "R$ ••••"; preço do sistema (R$ seguido de dígito) segue proibido.
  ok(!/R\$\s*\d/.test(bloco), "regras: zero preço no bloco do PR 8");
  ok(!html.includes("Viver de IA"), "regras: zero Viver de IA no index.html inteiro");
  const apiHealth = readFileSync(path.join(raiz, "lib/server/handlers/health.ts"), "utf8");
  const apiOutliers = readFileSync(path.join(raiz, "lib/server/handlers/outliers.ts"), "utf8");
  const apiFinder = readFileSync(path.join(raiz, "lib/server/handlers/finder.ts"), "utf8");
  const apiAds = readFileSync(path.join(raiz, "lib/server/handlers/ads-account.ts"), "utf8");
  for (const [nome, txt] of [["health", apiHealth], ["outliers", apiOutliers], ["finder", apiFinder], ["ads-account", apiAds]]) {
    ok(!txt.includes("Viver de IA"), "regras: zero Viver de IA em api/" + nome);
    ok(!txt.includes(CIFRAO), "regras: zero preço em api/" + nome);
  }
  const sql = readFileSync(path.join(raiz, "api", "meta-ads-tokens.sql"), "utf8");
  ok(sql.includes("elite_meta_ads_tokens") && sql.includes("ad_account_id"), "regras: SQL da tabela de tokens da Meta");
}

console.log("\nPR 8: " + passou + " passaram, " + falhou + " falharam.");
if (falhou) { console.error("Falhas: " + falhas.join(" | ")); process.exit(1); }
