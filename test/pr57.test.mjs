// PR57 (5100): três frentes pedidas pelo dono em 2026-12-07 13:08.
// 1. Botão de atualização: no celular, tocar em "Atualizar agora"
//    não mostrava nada e só depois de um tempo respondia. Correção:
//    estado visual imediato (spinner + "Atualizando..."), duplo
//    toque travado, e recarregamento garantido (controllerchange ou
//    reserva de 2,5s), sem espera silenciosa.
// 2. Interface de alto padrão: camada premium preto e dourado
//    #C5AD72 (toque visível em todo botão, foco dourado, estados
//    vazios elegantes, espera com brilho), faixa de atualização e
//    lead quente em dourado no lugar do verde neon.
// 3. Leads externos com e-mail como chave: webhook do CRM parceiro
//    (Bolten) e da automação de Direct do Instagram gravam na caixa
//    da conta do mesmo e-mail, origem identificada; tela de
//    Integrações mostra endereço, token e estado honesto.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const rota = readFileSync("api/[...rota].ts", "utf8");
const leads = readFileSync("lib/server/leads.ts", "utf8");
const handlerLeads = readFileSync("lib/server/handlers/leads.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.08.8000"') && html.includes('{ id: 66, v: "2026.12.06.5100"'), "versao atual e novidade 66 preservada");
ok(html.includes("const [atualizandoUI, setAtualizandoUI] = useState(false)"), "estado visual de atualizacao existe");
const iAplicar = html.indexOf("const aplicarAtualizacao");
const trechoAplicar = html.slice(iAplicar, iAplicar + 900);
ok(trechoAplicar.includes("setAtualizandoUI(true)") && trechoAplicar.includes("if (atualizando.current) return"), "toque responde na hora e trava duplo toque");
ok(trechoAplicar.includes('postMessage({ type: "SKIP_WAITING" })') && trechoAplicar.includes("2500"), "SKIP_WAITING com reserva de recarregamento em 2,5s");
ok(html.includes('disabled={atualizandoUI}') && html.includes("Atualizando...") && html.includes('className="girando"'), "botao mostra spinner e Atualizando, desabilitado");
ok(html.includes("b.textContent = \"Verificando...\""), "verificar atualizacao no login tambem responde na hora");
ok(html.includes("--ouro:#D6BB6C") && html.includes("button:active:not(:disabled){transform:scale(.97)"), "camada premium: dourado da marca e toque visivel em todo botao");
ok(html.includes(".estado-vazio") && html.includes("Sua caixa está em dia") && html.includes("espera-brilho"), "estado vazio elegante e espera com brilho na caixa");
ok(!html.includes('border-[#39FF14]/40 bg-[#39FF14]/5 px-4 py-2 text-xs text-gray-200'), "faixa de atualizacao sem verde neon");
ok(html.includes("function LeadsExternosCard({ d })") && html.includes("Leads do CRM no Elite 360") && html.includes("Leads do Instagram, duas vias"), "cartoes de integracao de leads na Central");
ok(html.includes("Ligado, aguardando o primeiro lead") && html.includes("Via 2, direta da Meta"), "estados honestos nas integracoes");
ok(html.includes('origemDoCanalCaixa(o, texto)') && html.includes('if (c === "bolten")'), "origem do CRM rotulada na tela pela taxonomia 6300");
ok(rota.includes('"leads-externo": leadsExternoHandler') && rota.includes('seg[1] === "bolten"') && rota.includes('seg[1] === "instagram-automacao"'), "rotas de webhook ligadas");
ok(leads.includes('bolten: "CRM (WhatsApp)"') && handlerLeads.includes('"bolten"]'), "caixa aceita e rotula a origem bolten");

// ---------- Comportamento: webhook simulado ----------
mkdirSync("/tmp/pr57build", { recursive: true });
execSync("npx tsc lib/server/leads-externos.ts lib/server/leads.ts lib/server/handlers/leads-externo.ts lib/server/handlers/leads.ts --module commonjs --target es2022 --outDir /tmp/pr57build --skipLibCheck --esModuleInterop", { stdio: "pipe" });
process.env.WEBHOOK_SECRET = "segredo-de-teste-pr57-com-mais-de-16";
process.env.ELITE_DEV_STORE = "/tmp/pr57-store.json";
writeFileSync("/tmp/pr57-store.json", JSON.stringify({ seq: 0, events: [], inst: {}, set: {}, ig: {}, alerts: {}, subs: {}, gtokens: {}, matokens: {}, cmtokens: {} }));
const ext = await import("/tmp/pr57build/server/leads-externos.js");
const hmod = await import("/tmp/pr57build/server/handlers/leads-externo.js");
const handler = (hmod.default && hmod.default.default) || hmod.default;
const store = await import("/tmp/pr57build/server/store.js");

const email = "cliente.teste@example.com";
const segredo = ext.segredoServidor();
ok(segredo.length >= 16, "segredo de teste presente");
const tokenBolten = ext.tokenConta(email, "bolten", segredo);
ok(tokenBolten.length === 40 && ext.tokenConfere(email, "bolten", tokenBolten, segredo), "token da conta confere");
ok(!ext.tokenConfere(email, "bolten", "token-errado-com-40-caracteres-000000", segredo), "token errado recusado");
ok(!ext.tokenConfere("outra@example.com", "bolten", tokenBolten, segredo), "token nao vale para outra conta");

function mockRes() { return { statusCode: 0, corpo: null, status(c) { this.statusCode = c; return this; }, json(j) { this.corpo = j; return this; } }; }
function mockReq(body, headers = {}, query = {}) { return { method: "POST", body, headers, query }; }

// Payload realista do CRM: lead de WhatsApp com interesse.
const payloadBolten = { email, canal: "bolten", lead: { nome: "Maria Silva", telefone: "+55 19 98888-7777", mensagem: "Quero agendar uma visita ao apartamento do centro", interesse: "comprar", id: "crm-123" } };
let res = mockRes();
await handler(mockReq(payloadBolten, { "x-elite-token": tokenBolten }), res);
ok(res.statusCode === 200 && res.corpo.recebido === true, "webhook do CRM aceita lead com token");
let eventos = await store.getStore().listarEventos(email, 0, 10);
ok(eventos.length === 1 && eventos[0].canal === "bolten" && eventos[0].nome === "Maria Silva", "lead do CRM gravado na caixa da conta do e-mail");
ok(eventos[0].texto.includes("agendar uma visita") && eventos[0].temperatura === "QUENTE", "texto e temperatura do lead do CRM");

// Mesmo payload de novo: deduplicado pelo id externo.
res = mockRes();
await handler(mockReq(payloadBolten, { "x-elite-token": tokenBolten }), res);
eventos = await store.getStore().listarEventos(email, 0, 10);
ok(eventos.length === 1, "reenvio do mesmo lead nao duplica");

// Token errado: nada entra.
res = mockRes();
await handler(mockReq({ ...payloadBolten, lead: { ...payloadBolten.lead, id: "crm-999" } }, { "x-elite-token": "x".repeat(40) }), res);
ok(res.statusCode === 401, "webhook com token errado recusado");
eventos = await store.getStore().listarEventos(email, 0, 10);
ok(eventos.length === 1, "nada gravado com token errado");

// Payload realista da automacao de Direct (formato em ingles).
const tokenInsta = ext.tokenConta(email, "instagram-automacao", segredo);
const payloadInsta = { email, canal: "instagram-automacao", contact: { name: "joao.pedro", phone: "5519977776666" }, message: "Vi o story e quero os detalhes do imovel", tag: "interesse-comprar", conversation_id: "conv-42" };
res = mockRes();
await handler(mockReq(payloadInsta, {}, { token: tokenInsta }), res);
ok(res.statusCode === 200, "webhook da automacao de Direct aceita lead");
eventos = await store.getStore().listarEventos(email, 0, 10);
const doInsta = eventos.find(e => e.canal === "instagram");
ok(!!doInsta && doInsta.nome === "joao.pedro" && doInsta.texto.includes("Interesse: interesse-comprar"), "lead do Instagram gravado com origem e interesse");

// Config da conta: estado "recebendo" depois dos leads.
res = mockRes();
process.env.SESSAO_LOCAL_SECRET = process.env.WEBHOOK_SECRET;
// A sessao real usa Supabase; aqui conferimos a montagem pela leitura
// direta do store: os dois canais tem eventos externos.
const externos = eventos.filter(e => String(e.tipo || "").startsWith("externo"));
ok(externos.length === 2, "dois leads externos na caixa (CRM + Instagram)");

// Caixa unificada lista os dois com rotulo e proxima acao.
const { montarItemCaixa, rotuloOrigem } = await import("/tmp/pr57build/server/leads.js");
const itemBolten = montarItemCaixa({ seq: 1, canal: "bolten", tipo: "externo-bolten", nome: "Maria", contato: "5519", texto: "quero agendar uma visita", ts: new Date().toISOString(), temperatura: "QUENTE" }, false);
ok(itemBolten.proximaAcao === "responder-agora" && rotuloOrigem("bolten") === "CRM (WhatsApp)", "item do CRM na caixa com rotulo e proxima acao");
ok(rotuloOrigem("instagram") === "Instagram", "item do Instagram rotulado");

console.log(falhas ? "\nPR57: " + falhas + " falha(s)" : "\nPR57: tudo verde");
process.exit(falhas ? 1 : 0);
