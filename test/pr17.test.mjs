// Suíte PR 17 (auditoria 2026-12-06): higiene de mensagens (sem bastidor
// para o usuário), consulta pública de CNPJ/CEP, saúde com WhatsApp,
// calendário com saudação em data comemorativa e marca do cliente nas
// superfícies públicas. Mesmo padrão das suítes anteriores.
import { readFileSync, readdirSync } from "node:fs";

let passou = 0, falhou = 0;
function ok(cond, nome) {
  if (cond) { passou++; console.log("  ok  " + nome); }
  else { falhou++; console.log("FALHOU  " + nome); }
}
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const proibida = "Viver de " + "IA";

function extraiFuncao(nome) {
  const i = html.indexOf("function " + nome + "(");
  if (i < 0) throw new Error("função não encontrada: " + nome);
  let prof = 0, j = i;
  for (; j < html.length; j++) {
    if (html[j] === "{") prof++;
    else if (html[j] === "}") { prof--; if (prof === 0) { j++; break; } }
  }
  return html.slice(i, j);
}

// --- higiene: nenhuma mensagem manda conferir chave/token/saldo ---
const arquivosServidor = [];
for (const d of ["lib/server", "lib/server/handlers"]) {
  for (const f of readdirSync(d)) if (f.endsWith(".ts")) arquivosServidor.push(d + "/" + f);
}
const servidorTodo = arquivosServidor.map(f => readFileSync(f, "utf8")).join("\n");
ok(!/confira (a chave|o token|a conexão e a aprovação)/i.test(servidorTodo), "servidor sem 'confira a chave/token'");
ok(!/confira a chave|confira o token/i.test(html), "front sem 'confira a chave/token'");
ok(!html.includes("Modo manual (sem chave)"), "biblioteca sem título 'sem chave'");
ok(!html.includes("Token de acesso do Google"), "sem campo de token do Google para colar");
ok(!html.includes("Desbloquear via Suporte Comercial"), "sem modal de desbloqueio via suporte");
ok(!html.includes("Implantar conexão real"), "sem upsell de implantar conexão");
ok(!html.includes("COMPLETE O NOME DA EMPRESA NO PERFIL"), "arte sem instrução impressa no rodapé");
ok(!html.includes("Agendamento feito com o Elite 360 System AI"), "página pública sem marca do sistema");
ok(html.includes("{pagina.empresa} · Agendamento online"), "página pública com a marca da empresa");
ok(!html.includes("chega depois, com a chave de IA"), "sem 'chega depois, com a chave'");
ok(!html.includes("token centralizado do servidor"), "novidades sem token centralizado");
ok(!html.includes("cota zero até aprovar"), "sem bastidor de aprovação do Google");
ok(!html.includes(proibida) && !servidorTodo.includes(proibida), "zero marca proibida");
ok(html.includes('content="2026.12.08.7700"'), "versão 2026.12.06.4100");
ok(html.includes("{ id: 34,"), "novidade 34 registrada");

// --- calendário: data comemorativa sugere saudação sem venda ---
ok(html.includes('"Saudação de " + dc.t + " (sem chamada de venda)"'), "calendário sugere saudação em data comemorativa");

// --- O que está ligado: cartões novos ---
ok(html.includes('{card("WhatsApp conectado"'), "cartão WhatsApp em O que está ligado");
ok(html.includes('{card("Fotos e sons gratuitos"'), "cartão de fotos e sons em O que está ligado");

// --- validarCNPJ do front ---
const validarCNPJ = new Function(extraiFuncao("validarCNPJ") + "\nreturn validarCNPJ;")();
eq(validarCNPJ("11.222.333/0001-81"), true, "CNPJ válido formatado");
eq(validarCNPJ("11222333000181"), true, "CNPJ válido só dígitos");
eq(validarCNPJ("11.222.333/0001-82"), false, "CNPJ com dígito errado recusado");
eq(validarCNPJ("11111111111111"), false, "CNPJ repetido recusado");
eq(validarCNPJ("123"), false, "CNPJ curto recusado");
eq(validarCNPJ(""), false, "CNPJ vazio recusado");
ok(html.includes('action: "cnpj"'), "prospecção chama a consulta de CNPJ");

// --- servidor compilado: CNPJ/CEP e saúde ---
const { execSync } = await import("node:child_process");
execSync("npx esbuild lib/server/handlers/pesquisa.ts --bundle --platform=node --format=esm --outfile=/tmp/pr17-pesquisa.mjs --log-level=error", { stdio: "pipe" });
execSync("npx esbuild lib/server/handlers/health.ts --bundle --platform=node --format=esm --outfile=/tmp/pr17-health.mjs --log-level=error", { stdio: "pipe" });
const pesquisa = await import("/tmp/pr17-pesquisa.mjs");
const health = await import("/tmp/pr17-health.mjs");
eq(pesquisa.cnpjValido("11.222.333/0001-81"), true, "servidor: CNPJ válido");
eq(pesquisa.cnpjValido("11.222.333/0001-82"), false, "servidor: CNPJ inválido recusado");
eq(pesquisa.normalizarCNPJ("11.222.333/0001-81"), "11222333000181", "servidor: normaliza CNPJ");
eq(pesquisa.cepValido("13330-000"), true, "servidor: CEP válido");
eq(pesquisa.cepValido("00000000"), false, "servidor: CEP repetido recusado");
eq(pesquisa.cepValido("123"), false, "servidor: CEP curto recusado");
const dg = health.diagnosticoServidor({ WA_API_URL: "https://x", WA_API_KEY: "k" });
eq(dg.whatsapp, true, "saúde: whatsapp ligado com URL e chave");
eq(health.diagnosticoServidor({}).whatsapp, false, "saúde: whatsapp desligado sem configuração");

console.log("\nPR17 (auditoria): " + passou + " passaram, " + falhou + " falharam");
if (falhou) process.exit(1);
