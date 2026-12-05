// Testes do PR 6 — avaliações do Google, trial de 30 dias, agenda, exportação,
// isolamento por login, trava de nicho, chave centralizada e OAuth do Google.
// Roda com: node test/pr6.test.mjs
// Extrai as funções puras do index.html e os resolvedores dos endpoints TS
// (via esbuild) e roda asserções sem tocar em rede, conta ou dado real.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(raiz, "index.html"), "utf8");

// ---- shim de localStorage para os testes de isolamento/migração ----
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

// ---- extrator de funções puras do index.html ----
function extrairFonte(nome) {
  const padroes = [new RegExp("function " + nome + "\\s*\\("), new RegExp("const " + nome + "\\s*=")];
  let idx = -1;
  for (const p of padroes) { const m = p.exec(html); if (m) { idx = m.index; break; } }
  if (idx < 0) throw new Error("função não encontrada no index.html: " + nome);
  const abre = html.indexOf("{", idx);
  const pontoEVirgula = html.indexOf(";", idx);
  // Sem bloco de chaves antes do primeiro ";" (ex.: const chave = (e) => "x" + e):
  // a declaração termina no ";".
  if (abre < 0 || (pontoEVirgula >= 0 && pontoEVirgula < abre)) {
    if (pontoEVirgula < 0) throw new Error("sem fim de declaração: " + nome);
    return html.slice(idx, pontoEVirgula + 1);
  }
  // Com bloco: equilibra as chaves a partir da primeira e inclui o ";" final, se houver.
  let prof = 0, i = abre;
  for (; i < html.length; i++) {
    const c = html[i];
    if (c === "{") prof++;
    else if (c === "}") { prof--; if (prof === 0) break; }
  }
  if (prof !== 0) throw new Error("chaves desequilibradas em: " + nome);
  let fim = i + 1;
  if (html[fim] === ";") fim++;
  return html.slice(idx, fim);
}

const nomes = [
  "tipoDeNicho", "nichoNormalizado", "nichoDoUsuario", "nichoPertence", "termoBuscaNicho", "TERMO_BUSCA_NICHO",
  "migrarLS", "lerLSJsonComMigracao", "chaveBibliotecaSalvos", "chaveMetaToken", "chaveProspectos",
  "chaveAval", "lerAvaliacoesLS", "salvarAvaliacoesLS", "chaveGoogleConn", "lerGoogleConn", "salvarGoogleConn",
  "gerarOpcoesRespostaAvaliacao", "diasRestantesTrial", "trialExpirado",
  "googleEventoParaAgenda", "agendaParaGoogleEvento", "csvEsc", "vendasParaCSV", "leadsParaCSV",
];
const tmpFront = "/tmp/pr6-extraido.mjs";
writeFileSync(tmpFront, nomes.map(extrairFonte).join("\n") + "\nexport { " + nomes.join(", ") + " };\n");
const F = await import(tmpFront);

// ---- endpoints TS compilados com esbuild (só os resolvedores puros) ----
function compilar(entrada, saida) {
  execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { cwd: raiz, stdio: "pipe" });
}
compilar("api/subscription.ts", "/tmp/pr6-subscription.mjs");
compilar("api/ad-library.ts", "/tmp/pr6-ad-library.mjs");
compilar("lib/server/google.ts", "/tmp/pr6-google.mjs");
const { avaliarAssinatura } = await import("/tmp/pr6-subscription.mjs");
const { resolverTokenBiblioteca } = await import("/tmp/pr6-ad-library.mjs");
const { origemTokenGoogle } = await import("/tmp/pr6-google.mjs");

// ---- harness ----
let passou = 0, falhou = 0;
const falhas = [];
function ok(cond, nome) { if (cond) { passou++; } else { falhou++; falhas.push(nome); console.error("FALHOU: " + nome); } }
function eq(a, b, nome) { ok(JSON.stringify(a) === JSON.stringify(b), nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }
const DIA = 86400000;
const agora = Date.parse("2026-12-05T12:00:00-03:00");

// ============ 1. Opções de resposta para avaliações ============
{
  const ops1 = F.gerarOpcoesRespostaAvaliacao({ nome: "Maria", estrelas: 1, texto: "atendimento péssimo, demorou demais" });
  eq(ops1.length, 3, "resposta 1 estrela: 3 opções");
  ok(ops1.every(o => o.texto.includes("Maria")), "resposta 1 estrela: todas citam o nome");
  ok(new Set(ops1.map(o => o.rotulo)).size === 3, "resposta 1 estrela: 3 rótulos distintos");
  ok(ops1.some(o => /resolver|alinhar/i.test(o.texto)), "resposta 1 estrela: chama para resolver no direto");
  const ops3 = F.gerarOpcoesRespostaAvaliacao({ nome: "João", estrelas: 3, texto: "foi ok" });
  eq(ops3.length, 3, "resposta 3 estrelas: 3 opções");
  const ops5 = F.gerarOpcoesRespostaAvaliacao({ nome: "", estrelas: 5, texto: "amei tudo" });
  eq(ops5.length, 3, "resposta 5 estrelas: 3 opções");
  ok(ops5.every(o => o.texto.includes("Olá, tudo bem?")), "resposta sem nome: saudação genérica");
  ok(ops5.some(o => /obrigado/i.test(o.texto)), "resposta 5 estrelas: agradece");
}

// ============ 2. Trial de 30 dias: matemática de expiração ============
{
  const criado = agora;
  const expira = new Date(criado + 30 * DIA).toISOString();
  eq(F.diasRestantesTrial(expira, criado), 30, "trial dia 1: 30 dias restantes");
  eq(F.diasRestantesTrial(expira, criado + 25 * DIA), 5, "trial dia 25: 5 dias restantes (aviso)");
  eq(F.diasRestantesTrial(expira, criado + 30 * DIA), 0, "trial dia 30: 0 dias restantes");
  ok(F.trialExpirado(expira, criado + 30 * DIA), "trial dia 30: expirado");
  ok(F.trialExpirado(expira, criado + 31 * DIA), "trial dia 31: expirado");
  ok(!F.trialExpirado(expira, criado), "trial dia 1: ativo");
  ok(!F.trialExpirado(expira, criado + 25 * DIA), "trial dia 25: ativo");
  eq(F.diasRestantesTrial(null, criado), null, "trial sem data: null");
}

// ============ 3. Trava de acesso (avaliarAssinatura) ============
{
  eq(avaliarAssinatura(null, agora).bloqueado, false, "sem registro: liberado (padrão crítico)");
  ok(avaliarAssinatura(null, agora).sem_registro, "sem registro: marca sem_registro");
  eq(avaliarAssinatura({ plano: "vitalicio", status: "ativa" }, agora).bloqueado, false, "vitalício: entra sempre");
  eq(avaliarAssinatura({ plano: "mensal", status: "ativa", expira_em: new Date(agora + 10 * DIA).toISOString() }, agora).bloqueado, false, "mensal ativa: liberado");
  eq(avaliarAssinatura({ plano: "mensal", status: "cancelada", expira_em: new Date(agora + 5 * DIA).toISOString() }, agora).bloqueado, false, "mensal cancelada no período pago: liberado até o fim do mês pago");
  eq(avaliarAssinatura({ plano: "mensal", status: "cancelada", expira_em: new Date(agora - 1 * DIA).toISOString() }, agora).bloqueado, true, "mensal cancelada com período encerrado: bloqueado");
  eq(avaliarAssinatura({ plano: "mensal", status: "inadimplente", expira_em: new Date(agora - 2 * DIA).toISOString() }, agora).bloqueado, true, "mensal inadimplente expirada: bloqueado");
  const trialAtivo = avaliarAssinatura({ plano: "trial", status: "ativa", expira_em: new Date(agora + 5 * DIA).toISOString() }, agora);
  eq(trialAtivo.bloqueado, false, "trial ativo (dia 25): liberado");
  eq(trialAtivo.dias_restantes, 5, "trial ativo: 5 dias restantes");
  const trialVencido = avaliarAssinatura({ plano: "trial", status: "ativa", expira_em: new Date(agora - 1 * DIA).toISOString() }, agora);
  eq(trialVencido.bloqueado, true, "trial vencido (dia 31): bloqueado");
  eq(trialVencido.status, "expirada", "trial vencido: status expirada");
}

// ============ 4. Agenda: mapeamento Google <-> sistema ============
{
  const ev = F.agendaParaGoogleEvento({ nome: "Maria", servico: "Limpeza", data: "2026-12-10", hora: "14:30", obs: "primeira vez" });
  eq(ev.summary, "Maria - Limpeza", "agenda->google: título com serviço");
  eq(ev.start.dateTime, "2026-12-10T14:30:00", "agenda->google: início");
  eq(ev.end.dateTime, "2026-12-10T15:30:00", "agenda->google: fim 1h depois");
  const ag = F.googleEventoParaAgenda({ id: "e1", summary: "João", description: "obs", start: { dateTime: "2026-12-11T09:00:00-03:00" } });
  eq(ag.data, "2026-12-11", "google->agenda: data");
  eq(ag.hora, "09:00", "google->agenda: hora");
  eq(ag.nome, "João", "google->agenda: nome");
  eq(ag.googleId, "e1", "google->agenda: id do Google guardado");
  const volta = F.googleEventoParaAgenda({ id: "e2", summary: "Maria - Limpeza", description: "", start: { dateTime: ev.start.dateTime } });
  eq(volta.data, "2026-12-10", "ida e volta: data preservada");
  eq(volta.hora, "14:30", "ida e volta: hora preservada");
  const semHora = F.googleEventoParaAgenda({ id: "e3", summary: "Dia todo", start: { date: "2026-12-12" } });
  eq(semHora.hora, "09:00", "google->agenda: evento de dia todo cai às 09:00");
}

// ============ 5. Exportação CSV ============
{
  const csv = F.vendasParaCSV({ vendas: [{ data: "2026-12-05", nome: "Ana; Silva", valor: 150, status: "pago", servico: "Sessão", origem: "indicação", pagamento: "pix", lucro: 90 }] });
  const linhas = csv.split("\n");
  eq(linhas[0], "data;cliente;valor;status;serviço;origem;pagamento;margem", "CSV vendas: cabeçalho");
  ok(linhas[1].includes('"Ana; Silva"'), "CSV vendas: ponto e vírgula escapa com aspas");
  const csvAspas = F.vendasParaCSV({ vendas: [{ data: "2026-12-05", nome: 'Maria "Mari" Souza', valor: 200, status: "pago", servico: "Sessão", origem: "", pagamento: "", lucro: 0 }] });
  ok(csvAspas.includes('"Maria ""Mari"" Souza"'), "CSV vendas: aspas duplicadas no escape");
  const csvLeads = F.leadsParaCSV({ leads: [{ data: "2026-12-05", nome: "João", tel: "199", email: "j@x.com", serv: "Avaliação", msg: "oi", convertido: true, etapa: "novo" }, { data: "2026-12-05", nome: "Bia", tel: "", email: "", serv: "", msg: "", convertido: false, etapa: "novo" }] });
  const ll = csvLeads.split("\n");
  eq(ll[0], "data;nome;telefone;e-mail;serviço;mensagem;convertido;etapa", "CSV leads: cabeçalho");
  ok(ll[1].endsWith(";sim;novo"), "CSV leads: convertido vira sim");
  ok(ll[2].endsWith(";não;novo"), "CSV leads: não convertido vira não");
}

// ============ 6. Isolamento por login ============
{
  const a = "ana@empresa.com", b = "bruno@outra.com";
  ok(F.chaveAval(a) !== F.chaveAval(b), "isolamento: chave de avaliações difere por login");
  ok(F.chaveGoogleConn(a) !== F.chaveGoogleConn(b), "isolamento: chave de conexão Google difere por login");
  ok(F.chaveBibliotecaSalvos(a) !== F.chaveBibliotecaSalvos(b), "isolamento: chave de salvos difere por login");
  ok(F.chaveProspectos(a) !== F.chaveProspectos(b), "isolamento: chave de prospectos difere por login");
  ok(F.chaveMetaToken(a) !== F.chaveMetaToken(b), "isolamento: chave de token difere por login");
  F.salvarAvaliacoesLS(a, [{ id: 1, nome: "Cliente A", estrelas: 5, texto: "ótimo" }]);
  eq(F.lerAvaliacoesLS(b), [], "isolamento: login B não vê avaliação do login A");
  eq(F.lerAvaliacoesLS(a).length, 1, "isolamento: login A vê a própria avaliação");
  F.salvarGoogleConn(a, { oauth: true, oauthEmail: a, locationId: "111" });
  eq(F.lerGoogleConn(b), {}, "isolamento: login B não vê conexão Google do login A");
  eq(F.lerGoogleConn(a).locationId, "111", "isolamento: login A vê a própria conexão");
  // Migração da chave global antiga para a chave por login (uma vez só).
  mem.set("elite_prospectos", JSON.stringify([{ id: 9, nome: "Antigo", nicho: "Estética" }]));
  const migrados = F.lerLSJsonComMigracao(F.chaveProspectos(a), "elite_prospectos", []);
  eq(migrados.length, 1, "migração: dados da chave global vão para a chave do login");
  eq(mem.get("elite_prospectos"), undefined, "migração: chave global apagada depois de migrar");
  eq(F.lerLSJsonComMigracao(F.chaveProspectos(b), "elite_prospectos", []), [], "migração: outro login não recebe os dados migrados");
  // A segunda leitura não migra de novo (não ressuscita a chave global).
  mem.set(F.chaveProspectos(a), JSON.stringify([{ id: 10, nome: "Novo" }]));
  eq(F.lerLSJsonComMigracao(F.chaveProspectos(a), "elite_prospectos", []).length, 1, "migração: chave por login vale depois da migração");
}

// ============ 7. Trava de nicho ============
{
  // tipoDeNicho reconhece sub-nichos.
  eq(F.tipoDeNicho("harmonização facial"), "saude", "nicho: harmonização é saúde/estética");
  eq(F.tipoDeNicho("dentista"), "saude", "nicho: dentista é saúde");
  eq(F.tipoDeNicho("depilação a laser"), "saude", "nicho: depilação é saúde/estética");
  eq(F.tipoDeNicho("advocacia"), "servicos", "nicho: advocacia é serviços");
  eq(F.tipoDeNicho("corretor de imóveis"), "imob", "nicho: corretor é imobiliário");
  eq(F.tipoDeNicho("pet shop"), "produto", "nicho: pet shop é comércio");
  eq(F.tipoDeNicho("coach de vendas"), "info", "nicho: coach é infoproduto");
  eq(F.tipoDeNicho("estética"), "saude", "nicho: estética é saúde");
  // Termo de busca da Biblioteca por tipo de nicho.
  eq(F.termoBuscaNicho({ nichoTipo: "saude", nicho: "Clínica Médica / Saúde & Estética" }), "estética", "busca: saúde busca estética");
  eq(F.termoBuscaNicho({ nichoTipo: "imob", nicho: "Imobiliária / Construção Civil" }), "imóveis", "busca: imobiliária busca imóveis");
  eq(F.termoBuscaNicho({ nichoTipo: "info", nicho: "Infoprodutos" }), "curso online", "busca: infoproduto busca curso online");
  eq(F.termoBuscaNicho({ nichoTipo: "servicos", nicho: "Prestação de Serviços B2B" }), "consultoria", "busca: serviços busca consultoria");
  eq(F.termoBuscaNicho({ nichoTipo: "produto", nicho: "Comércio / Produto Físico" }), "loja", "busca: comércio busca loja");
  eq(F.termoBuscaNicho({ nichoTipo: "outros", nicho: "Pet shop" }), "Pet shop", "busca: outros usa o nicho exato digitado");
  // Dois logins, nichos diferentes, mesma lista: cada um vê só o seu nicho.
  const perfilA = { nicho: "Clínica Médica / Saúde & Estética", nichoTipo: "saude" };
  const perfilB = { nicho: "Prestação de Serviços B2B", nichoTipo: "servicos" };
  const prospectos = [
    { nome: "Espaço Fiore", nicho: "harmonização facial" },
    { nome: "Dra. Paula", nicho: "dentista" },
    { nome: "Studio Bela", nicho: "estética" },
    { nome: "Teixeira Fonseca", nicho: "advocacia" },
    { nome: "Imóveis DMS", nicho: "corretor de imóveis" },
    { nome: "Sem nicho", nicho: "" },
  ];
  const visA = prospectos.filter(p => F.nichoPertence(p.nicho, perfilA)).map(p => p.nome);
  const visB = prospectos.filter(p => F.nichoPertence(p.nicho, perfilB)).map(p => p.nome);
  eq(visA, ["Espaço Fiore", "Dra. Paula", "Studio Bela", "Sem nicho"], "nicho A (estética): vê harmonização, dentista e estética");
  eq(visB, ["Teixeira Fonseca", "Sem nicho"], "nicho B (serviços): vê advocacia, não vê estética nem imóveis");
  ok(JSON.stringify(visA) !== JSON.stringify(visB), "nicho: dois logins veem listas diferentes");
  // Modelos salvos seguem a mesma trava.
  const salvos = [
    { pagina: "Espaço Fiore", nicho: "Clínica Médica / Saúde & Estética" },
    { pagina: "Teixeira", nicho: "Prestação de Serviços B2B" },
    { pagina: "Legado sem nicho", nicho: "" },
  ];
  eq(salvos.filter(g => F.nichoPertence(g.nicho, perfilA)).map(g => g.pagina), ["Espaço Fiore", "Legado sem nicho"], "nicho: salvos do login A");
  eq(salvos.filter(g => F.nichoPertence(g.nicho, perfilB)).map(g => g.pagina), ["Teixeira", "Legado sem nicho"], "nicho: salvos do login B");
  // Sem nicho configurado, não há trava.
  ok(F.nichoPertence("advocacia", {}), "nicho: sem nicho configurado, nada é travado");
  ok(F.nichoPertence("advocacia", { nicho: "", nichoTipo: "" }), "nicho: nicho vazio, nada é travado");
  // Trocar o nicho muda o que aparece (mesmo prospecto, outro nicho).
  ok(!F.nichoPertence("harmonização facial", perfilB), "nicho: harmonização some ao trocar para serviços");
  ok(F.nichoPertence("harmonização facial", perfilA), "nicho: harmonização aparece no nicho de estética");
}

// ============ 8. Chave centralizada da Biblioteca ============
{
  eq(resolverTokenBiblioteca("user-token", "env-token"), { token: "user-token", origem: "usuario" }, "biblioteca: chave do usuário tem prioridade");
  eq(resolverTokenBiblioteca("", "env-token"), { token: "env-token", origem: "centralizada" }, "biblioteca: sem chave do usuário, vale a centralizada");
  eq(resolverTokenBiblioteca(null, "env-token"), { token: "env-token", origem: "centralizada" }, "biblioteca: null também cai na centralizada");
  eq(resolverTokenBiblioteca("", ""), { token: "", origem: "nenhuma" }, "biblioteca: sem nenhuma chave, origem nenhuma");
  eq(resolverTokenBiblioteca("   ", null), { token: "", origem: "nenhuma" }, "biblioteca: só espaço não é chave");
}

// ============ 9. OAuth do Google: origem do token ============
{
  eq(origemTokenGoogle("colado", true), "colado", "google: token colado tem prioridade sobre o OAuth");
  eq(origemTokenGoogle("", true), "oauth", "google: sem token colado e com conta conectada, usa o OAuth");
  eq(origemTokenGoogle("", false), "nenhum", "google: sem token colado e sem conta, não há token");
  eq(origemTokenGoogle(null, false), "nenhum", "google: null sem conta, não há token");
  eq(origemTokenGoogle("  ", true), "oauth", "google: só espaço não é token colado");
}

// ---- resultado ----
console.log("\nPR 6: " + passou + " testes passaram, " + falhou + " falharam.");
if (falhou) { console.log("Falhas: " + falhas.join(" | ")); process.exit(1); }
console.log("Tudo certo.");
