// PR63 (5700): Novidades e cartoes de Integracoes em linguagem de
// cliente. Regra do Neto (2026-12-07): toda mensagem dentro do
// sistema fala com o cliente em linguagem simples de beneficio, sem
// jargao tecnico; detalhe tecnico fica so nos relatorios para ele.
// A Novidades 71 da 5600 falava de token, cabecalho e API Key; a
// 5700 reescreveu a 71 e varreu todas as Novidades e os textos de
// ajuda dos cartoes de Integracoes. Nada sai do Em breve; nenhum
// login, conta, venda ou dado e tocado.
import { readFileSync, existsSync } from "node:fs";

const fonte = readFileSync("app-fonte.jsx", "utf8");
const index = readFileSync("index.html", "utf8");
const sw = readFileSync("sw.js", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Versao e Novidades 72 ----------
ok(index.includes('content="2026.12.08.8400"'), "versao 5800 no shell");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-8400"'), "cache do SW na versao 5800");
ok(existsSync("elite-app-8400.js") && existsSync("elite-estilos-8400.css"), "pacote 5700 compilado existe");

const ini = fonte.indexOf("const NOVIDADES = [");
const fim = fonte.indexOf("];", ini);
const NOVIDADES = eval(fonte.slice(ini + "const NOVIDADES = ".length, fim + 1));
ok(Array.isArray(NOVIDADES) && NOVIDADES.length >= 70, "lista de Novidades legivel (" + NOVIDADES.length + " itens)");
const maisRecente = NOVIDADES.slice().sort((a, b) => b.id - a.id)[0];
ok(maisRecente.id === 100 && maisRecente.v === "2026.12.08.8400", "novidade 93 e a mais recente, na versao 8300");
ok(NOVIDADES.find(n => n.id === 73).t === "Tela inicial mais direta e código de ligação sempre à mão", "novidade 73 anuncia a tela direta");

// ---------- Novidades 71 reescrita ----------
const n71 = NOVIDADES.find(n => n.id === 71);
ok(n71 && n71.t === "Ligar seu CRM ficou mais fácil", "novidade 71 com titulo de cliente");
ok(n71 && !/grava/i.test(n71.x), "novidade 71 sem linguagem de bastidor (gravar)");

// ---------- Nenhuma Novidades com jargao tecnico ----------
const PROIBIDOS = [
  ["token", /token/i],
  ["webhook", /webhook/i],
  ["cabecalho", /cabeçalho|cabecalho/i],
  ["api key", /api key/i],
  ["api solta", /\bapi\b/i],
  ["cache", /cache/i],
  ["deploy", /deploy/i],
  ["backend", /backend/i],
  ["endpoint", /endpoint/i],
  ["hmac", /hmac/i],
  ["servidor", /servidor/i],
  ["provedor", /provedor/i],
  ["supabase", /supabase/i],
  ["nuvem", /nuvem/i],
  ["lint", /\blint\b/i],
  ["render", /render/i],
  ["saneador", /saneador/i],
  ["omnichannel", /omnichannel/i],
  ["cockpit", /cockpit/i],
  ["backup", /backup/i],
  ["prompt", /prompt/i],
  ["modelo de ia nomeado", /gemini|openai|claude|elevenlabs|deepgram|fal\.ai|runway/i],
];
for (const [nome, re] of PROIBIDOS) {
  const sujas = NOVIDADES.filter(n => re.test(n.t + " " + n.x)).map(n => n.id);
  ok(sujas.length === 0, "nenhuma Novidades contem " + nome + (sujas.length ? " (ids: " + sujas.join(",") + ")" : ""));
}

// ---------- Cartoes de Integracoes em linguagem simples ----------
ok(fonte.includes("Código da sua conta") && fonte.includes("Copiar código"), "cartao chama de codigo, nao de token");
ok(fonte.includes("Se a ferramenta pedir") && fonte.includes("API Key") && fonte.includes("Bearer Token") && fonte.includes("cole este mesmo código"), "nomes de campo da ferramenta mantidos so onde a pessoa reconhece o campo");
ok(fonte.includes("Endereço para colar na ferramenta"), "endereco explicado pelo uso, sem webhook");
ok(!fonte.includes("Endereço do webhook") && !fonte.includes("Token da sua conta") && !fonte.includes("Copiar token"), "rotulos antigos de bastidor sairam dos cartoes");
ok(!fonte.includes("Sua URL exclusiva de webhook") && fonte.includes("Seu endereço exclusivo de aviso"), "cartao do WhatsApp em linguagem simples");
ok(!fonte.includes("campo de webhook de leads") && fonte.includes("campo que a Meta mostra para avisos de leads (leadgen)"), "passo da Meta sem webhook, campo reconhecivel mantido");
ok(fonte.includes("Código da página (opcional)") && !fonte.includes("Token da página (opcional)"), "cartao da Meta chama de codigo da pagina");
ok(fonte.includes("Crie a chave de acesso na área de API do painel") && fonte.includes("Chave do painel"), "passos da chave guiada em linguagem simples");
ok(!fonte.includes("página oficial do provedor") && fonte.includes("página oficial da ferramenta"), "sem provedor nos textos de ajuda");
ok(fonte.includes('card("Sua conta"') && fonte.includes('card("Registros automáticos"') && !fonte.includes('card("Conta na nuvem"'), "O que esta ligado sem nuvem nem servidor");
ok(fonte.includes('card("Inteligência do sistema"') && !fonte.includes("Cérebro de IA (OpenAI, Gemini e Claude)"), "cartao da inteligencia sem nome de modelo");
ok(fonte.includes('card("Vídeo com IA"') && !fonte.includes("Vídeo com IA (fal.ai e Runway)"), "cartao de video sem nome de fornecedor");
ok(fonte.includes("Vídeo pesado montado fora do seu aparelho") && !fonte.includes("Renderização pesada de vídeo na nuvem"), "Em breve em linguagem simples, sem sair do Em breve");

// ---------- Em breve intacto ----------
const iniB = fonte.indexOf("const ITENS_EM_BREVE = [");
const fimB = fonte.indexOf("];", iniB);
const EM_BREVE = eval(fonte.slice(iniB + "const ITENS_EM_BREVE = ".length, fimB + 1));
ok(EM_BREVE.length === 12, "Em breve continua com 12 itens (" + EM_BREVE.length + ")");
const sujasB = EM_BREVE.filter(n => PROIBIDOS.some(([, re]) => re.test(n.t + " " + n.x))).map(n => n.id);
ok(sujasB.length === 0, "Em breve sem jargao tecnico" + (sujasB.length ? " (ids: " + sujasB.join(",") + ")" : ""));

if (falhas) { console.log("\n" + falhas + " falha(s)"); process.exit(1); }
console.log("\nPR63 verde.");
