// Suíte PR 19 (parte 4: integrações e avisos): Web Push (cripto RFC 8291
// ida e volta, JWT VAPID), horários de silêncio e preferências, SMS com
// segmentos e custo declarado, caixa de leads (Meta/Instagram/Google),
// ferramentas governadas dos agentes com IA, streaming NDJSON e higiene.
// Mesmo padrão das suítes anteriores.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createECDH, createHmac, createDecipheriv, verify as cryptoVerify } from "node:crypto";

let passou = 0, falhou = 0;
function ok(cond, nome) {
  if (cond) { passou++; console.log("  ok  " + nome); }
  else { falhou++; console.log("FALHOU  " + nome); }
}
function eq(a, b, nome) { ok(a === b, nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }

const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const sw = readFileSync("sw.js", "utf8");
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

// --- higiene e versão ---
const arquivosServidor = [];
for (const d of ["lib/server", "lib/server/handlers"]) {
  for (const f of readdirSync(d)) if (f.endsWith(".ts")) arquivosServidor.push(d + "/" + f);
}
const servidorTodo = arquivosServidor.map(f => readFileSync(f, "utf8")).join("\n");
ok(!html.includes(proibida) && !servidorTodo.includes(proibida), "zero marca proibida");
ok(html.includes('content="2026.12.08.7900"'), "versão 2026.12.06.4100");
ok(html.includes("{ id: 36,"), "novidade 36 registrada");
ok(!/R\$\s?\d/.test(html.slice(html.indexOf("{ id: 36,"), html.indexOf("{ id: 34,"))), "novidade 36 sem preço");
ok(html.includes('rel="manifest" href="/manifest.webmanifest"'), "manifesto estático ligado");
ok(existsSync("manifest.webmanifest"), "arquivo manifest.webmanifest existe");
const man = JSON.parse(readFileSync("manifest.webmanifest", "utf8"));
ok(man.display === "standalone" && man.icons.some(i => i.sizes === "512x512"), "manifesto instalável com ícone 512");
ok(sw.includes('addEventListener("push"') && sw.includes('addEventListener("notificationclick"'), "service worker com push e clique");
ok(sw.includes("pushsubscriptionchange"), "service worker renova inscrição");
ok(sw.includes("SKIP_WAITING"), "service worker aceita atualização");
ok(html.includes("registrarPushServidor"), "front registra push");
ok(html.includes("Avisos no celular"), "cartão de avisos presente");
ok(html.includes("Caixa de leads"), "caixa de leads presente");
ok(html.includes("Leads de anúncios (Meta e Instagram)"), "configuração Meta presente");
ok(html.includes('action: "agente"'), "agente com IA lê dados");
ok(html.includes('action: "stream"'), "escrita em fluxo ao vivo");
ok(html.includes("montarContextoNegocio"), "retrato do negócio para as ferramentas");
ok(html.includes("salvar-google-local"), "perfil do Google guardado para o vigia");
ok(html.includes("Permitir avisos no celular"), "botão de permissão com benefício explicado");
ok(!/confira a chave|confira o token/i.test(html), "front sem 'confira a chave/token'");
ok(!/confira (a chave|o token)/i.test(servidorTodo), "servidor sem 'confira a chave/token'");
ok(readdirSync("api").filter(f => f.endsWith(".ts")).length === 3, "exatamente 3 arquivos api/*.ts");
const sql = readFileSync("api/push-leads.sql", "utf8");
for (const t of ["elite_push_inscricoes", "elite_avisos_prefs", "elite_sms_log", "elite_meta_paginas", "elite_google_locais"]) ok(sql.includes(t), "SQL com tabela " + t);

// --- front: funções puras ---
const dentroDoSilencioFront = new Function(extraiFuncao("dentroDoSilencioFront") + "\nreturn dentroDoSilencioFront;")();
eq(dentroDoSilencioFront("22:00", "07:00", "23:30"), true, "silêncio noturno: 23:30 dentro");
eq(dentroDoSilencioFront("22:00", "07:00", "06:59"), true, "silêncio noturno: 06:59 dentro");
eq(dentroDoSilencioFront("22:00", "07:00", "12:00"), false, "silêncio noturno: meio-dia fora");
eq(dentroDoSilencioFront("13:00", "14:00", "13:30"), true, "silêncio diurno: dentro");
eq(dentroDoSilencioFront("13:00", "14:00", "14:00"), false, "silêncio diurno: fim fora");
eq(dentroDoSilencioFront("08:00", "08:00", "08:00"), false, "janela igual: sem silêncio");

const urlBase64ParaUint8Array = new Function(extraiFuncao("urlBase64ParaUint8Array") + "\nreturn urlBase64ParaUint8Array;")();
const bytes = urlBase64ParaUint8Array("AQIDBA");
eq(bytes.length, 4, "base64url vira 4 bytes");
eq(bytes[2], 3, "base64url byte certo");

const vocabStub = "function vocabNicho(perfil) { return { cliente: 'Paciente', agendamento: 'Avaliação' }; }\n";
const proximaAcaoTextoCaixa = new Function(vocabStub + extraiFuncao("proximaAcaoTextoCaixa") + "\nreturn proximaAcaoTextoCaixa;")();
ok(proximaAcaoTextoCaixa("responder-agora", {}).includes("paciente"), "próxima ação fala a linguagem do nicho");
ok(proximaAcaoTextoCaixa("confirmar-horario", {}).includes("Confirmar"), "próxima ação de agendamento");
ok(proximaAcaoTextoCaixa("desconhecida", {}).length > 0, "chave desconhecida cai no padrão");

const avisosPadraoFront = new Function(extraiFuncao("avisosPadraoFront") + "\nreturn avisosPadraoFront;")();
const padrao = avisosPadraoFront();
eq(padrao.sms, false, "SMS desligado por padrão");
eq(padrao.tipos["lead-quente"], true, "lead quente ligado por padrão");
eq(padrao.tipos.mensagem, false, "mensagem comum desligada por padrão");

// --- servidor: importa os módulos compilados? usa esbuild via npx (padrão pr16) ---
import { execFileSync } from "node:child_process";
execFileSync("npx", ["--yes", "esbuild", "lib/server/push.ts", "lib/server/sms.ts", "lib/server/avisos.ts", "lib/server/leads.ts", "lib/server/ferramentas-ia.ts", "lib/server/llm.ts", "lib/server/auth.ts", "--bundle", "--platform=node", "--format=esm", "--outdir=/tmp/pr19build"], { stdio: "pipe" });
const pushMod = await import("/tmp/pr19build/push.js");
const smsMod = await import("/tmp/pr19build/sms.js");
const avisosMod = await import("/tmp/pr19build/avisos.js");
const leadsMod = await import("/tmp/pr19build/leads.js");
const ferramentasMod = await import("/tmp/pr19build/ferramentas-ia.js");
const llmMod = await import("/tmp/pr19build/llm.js");

// VAPID: par gerado + JWT verifica com a chave pública
const par = pushMod.gerarParVapid();
ok(/^[A-Za-z0-9_-]+$/.test(par.publicKey) && Buffer.from(par.publicKey, "base64url").length === 65, "chave pública VAPID de 65 bytes");
ok(Buffer.from(par.privateKey, "base64url").length === 32, "chave privada VAPID de 32 bytes");
const envVapid = { VAPID_PUBLIC_KEY: par.publicKey, VAPID_PRIVATE_KEY: par.privateKey, VAPID_SUBJECT: "mailto:contato@empresa.com.br" };
eq(pushMod.vapidConfigurado(envVapid), true, "VAPID configurado com as duas chaves");
eq(pushMod.vapidConfigurado({}), false, "sem chaves: VAPID não configurado");
const jwt = pushMod.montarJwtVapid(envVapid, "https://fcm.googleapis.com/fcm/send/abc", 1700000000);
const [h, p, s] = jwt.split(".");
const payload = JSON.parse(Buffer.from(p, "base64url").toString());
eq(payload.aud, "https://fcm.googleapis.com", "JWT com audiência do serviço de push");
eq(payload.sub, "mailto:contato@empresa.com.br", "JWT com contato");
ok(payload.exp > 1700000000 && payload.exp - 1700000000 <= 24 * 3600, "JWT expira em até 24h");
const pubDer = Buffer.concat([Buffer.from([0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00]), Buffer.from(par.publicKey, "base64url")]);
const assinaturaDer = (() => { const raw = Buffer.from(s, "base64url"); const r = raw.subarray(0, 32), ss = raw.subarray(32); const enc = (b) => { let x = b; while (x.length > 1 && x[0] === 0) x = x.subarray(1); if (x[0] & 0x80) x = Buffer.concat([Buffer.from([0]), x]); return Buffer.concat([Buffer.from([2, x.length]), x]); }; const corpo = Buffer.concat([enc(r), enc(ss)]); return Buffer.concat([Buffer.from([0x30, corpo.length]), corpo]); })();
ok(cryptoVerify("sha256", Buffer.from(h + "." + p), { key: pubDer, format: "der", type: "spki" }, assinaturaDer), "assinatura VAPID verifica");

// Push cifrado: aparelho simulado decifra o corpo (RFC 8291)
const aparelho = createECDH("prime256v1"); aparelho.generateKeys();
const uaPublica = aparelho.getPublicKey();
const auth = Buffer.from("0123456789abcdef");
const mensagem = JSON.stringify({ titulo: "Lead quente", corpo: "Maria chamou no WhatsApp" });
const inscricao = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: uaPublica.toString("base64url"), auth: auth.toString("base64url") };
const corpoCifrado = pushMod.criptografarCargaPush(inscricao, mensagem);
ok(Buffer.isBuffer(corpoCifrado) && corpoCifrado.length > 86, "corpo cifrado com cabeçalho aes128gcm");
const decifrado = (() => {
  const salt = corpoCifrado.subarray(0, 16);
  const rs = corpoCifrado.readUInt32BE(16);
  const idlen = corpoCifrado[20];
  const asPublica = corpoCifrado.subarray(21, 21 + idlen);
  const segredo = aparelho.computeSecret(asPublica);
  const hkdf = (saltB, ikm, info, len) => { const prk = createHmac("sha256", saltB).update(ikm).digest(); return createHmac("sha256", prk).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, len); };
  const infoChave = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublica, asPublica]);
  const ikm = hkdf(auth, segredo, infoChave, 32);
  const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);
  const registro = corpoCifrado.subarray(21 + idlen, 21 + idlen + rs);
  const tag = registro.subarray(registro.length - 16);
  const dec = createDecipheriv("aes-128-gcm", cek, nonce);
  dec.setAuthTag(tag);
  const claro = Buffer.concat([dec.update(registro.subarray(0, registro.length - 16)), dec.final()]);
  let fim = claro.length - 1; while (fim >= 0 && claro[fim] === 0) fim--;
  eq(claro[fim], 2, "delimitador final do registro");
  return claro.subarray(0, fim).toString();
})();
eq(decifrado, mensagem, "push decifra de volta para a mensagem");

// Enviar push: guiado sem chaves, envio com mock, 410 marca remoção
const semChaves = await pushMod.enviarPush({}, inscricao, { titulo: "Oi", corpo: "teste" });
eq(semChaves.guiado, true, "sem VAPID: modo guiado");
eq(semChaves.ok, false, "sem VAPID: nada enviado");
const pushMock = await pushMod.enviarPush(envVapid, inscricao, { titulo: "Oi", corpo: "teste" }, { fetchImpl: async () => ({ status: 201 }) });
eq(pushMock.ok, true, "push com serviço mockado entrega");
const pushGone = await pushMod.enviarPush(envVapid, inscricao, { titulo: "Oi", corpo: "teste" }, { fetchImpl: async () => ({ status: 410 }) });
eq(pushGone.remover, true, "410 marca a inscrição para remoção");

// SMS: segmentos, custo e normalização
eq(smsMod.segmentosSms("Ola"), 1, "SMS curto: 1 segmento");
eq(smsMod.segmentosSms("a".repeat(161)), 2, "SMS de 161: 2 segmentos");
eq(smsMod.segmentosSms("á".repeat(71)), 2, "SMS unicode: segmentos de 70");
eq(smsMod.normalizarTelefoneSms("(19) 99999-0000"), "+5519999990000", "telefone BR normalizado");
eq(smsMod.normalizarTelefoneSms("123"), "", "telefone inválido recusado");
eq(smsMod.smsConfigurado({}), false, "SMS sem provedor: guiado");
ok(smsMod.custoSmsUSD({}, "Lead quente: Maria") > 0, "custo do SMS declarado");
const smsGuiado = await smsMod.enviarSms({}, "(19) 99999-0000", "Lead quente: Maria");
eq(smsGuiado.guiado, true, "SMS guiado declara e não envia");
ok(smsGuiado.custoUSD > 0, "SMS guiado declara custo");
const smsMock = await smsMod.enviarSms({ SMS_API_URL: "https://sms.exemplo/enviar", SMS_API_KEY: "k", SMS_FROM: "Elite360" }, "19999990000", "Lead quente", async () => ({ status: 200 }));
eq(smsMock.ok, true, "SMS com provedor mockado envia");
ok(smsMod.textoSmsAviso("lead-quente", "Lead quente", "Maria chamou").includes("Maria"), "texto do SMS com o aviso");

// Avisos: silêncio, prefs e permissão por tipo
const prefs = avisosMod.normalizarPrefs("a@b.com", { tipos: { "lead-novo": false }, silencioIni: "22:00", silencioFim: "07:00", smsCapMes: 9999, sms: true, smsTelefone: "19999990000" });
eq(prefs.tipos["lead-novo"], false, "prefs respeitam desligar tipo");
eq(prefs.tipos["lead-quente"], true, "prefs mantêm padrão dos demais");
eq(prefs.smsCapMes, 500, "teto de SMS limitado");
eq(avisosMod.dentroDoSilencio("22:00", "07:00", "23:30"), true, "silêncio noturno no servidor");
eq(avisosMod.horaLocalBR(new Date("2026-12-06T23:30:00-03:00")), "23:30", "hora local de São Paulo");
eq(avisosMod.tipoPermitido(prefs, "lead-quente", "12:00").push, true, "lead quente pode avisar");
eq(avisosMod.tipoPermitido(prefs, "lead-novo", "12:00").push, false, "tipo desligado não avisa");
eq(avisosMod.tipoPermitido(prefs, "lead-quente", "12:00").sms, true, "lead quente pode SMS com telefone");
eq(avisosMod.tipoPermitido(prefs, "lead-quente", "23:30").sms, false, "SMS respeita o silêncio");
eq(avisosMod.tipoPermitido(prefs, "avaliacao", "12:00").sms, false, "avaliação não vira SMS");
eq(avisosMod.resumoDevido(prefs, "08:00"), true, "resumo devido na hora escolhida");
eq(avisosMod.resumoDevido(prefs, "09:00"), true, "resumo devido depois da hora (trava diária no envio)");
eq(avisosMod.resumoDevido(prefs, "07:00"), false, "resumo antes da hora não é devido");
eq(avisosMod.estadoCanais({}).push, false, "canais sem chaves: push guiado");

// Leads: parsing Meta, próxima ação e item da caixa
const eventos = leadsMod.parsearMetaLeadgen({ object: "page", entry: [{ id: "111", time: 1700000000, changes: [{ field: "leadgen", value: { leadgen_id: "999", page_id: "111", form_id: "555", created_time: 1700000000 } }] }] });
eq(eventos.length, 1, "leadgen parseia 1 evento");
eq(eventos[0].leadgenId, "999", "leadgen com id");
eq(eventos[0].pageId, "111", "leadgen com página");
eq(leadsMod.parsearMetaLeadgen({}).length, 0, "corpo vazio sem eventos");
const detalhe = leadsMod.parsearCamposLead([{ name: "full_name", values: ["Maria Silva"] }, { name: "phone_number", values: ["+5519999990000"] }, { name: "email", values: ["maria@exemplo.com"] }]);
eq(detalhe.nome, "Maria Silva", "detalhe com nome");
eq(detalhe.telefone, "5519999990000", "detalhe com telefone só dígitos");
eq(leadsMod.proximaAcaoLead("meta", "lead", "QUENTE"), "responder-agora", "lead quente: responder agora");
eq(leadsMod.proximaAcaoLead("google", "avaliacao", "MORNO"), "responder-avaliacao", "avaliação: responder");
eq(leadsMod.proximaAcaoLead("agendamento", "reserva", "MORNO"), "confirmar-horario", "agendamento: confirmar");
eq(leadsMod.proximaAcaoLead("meta", "lead", "MORNO"), "responder-hoje", "lead morno: responder hoje e tirar a duvida");
eq(leadsMod.proximaAcaoLead("meta", "lead", "NOVO"), "primeiro-contato", "lead novo: primeiro contato");
eq(leadsMod.proximaAcaoLead("whatsapp", "mensagem", "SOCIAL"), "responder-cordial", "contato social: resposta cordial, sem oferta");
eq(leadsMod.rotuloOrigem("meta"), "Anúncio Meta", "rótulo da origem Meta");
const itemCaixa = leadsMod.montarItemCaixa({ seq: 7, dono: "a@b.com", canal: "meta", tipo: "lead", nome: "Maria", contato: "19999990000", texto: "quero o valor", ts: "2026-12-06T10:00:00.000Z", temperatura: "QUENTE" }, false);
eq(itemCaixa.origem, "meta", "item da caixa com origem");
eq(itemCaixa.temperatura, "QUENTE", "item da caixa com temperatura");
eq(itemCaixa.proximaAcao, "responder-agora", "item da caixa com próxima ação");
eq(itemCaixa.dono, "a@b.com", "item da caixa carrega dono para processar");
process.env.WEBHOOK_SECRET = "segredo-de-teste-123456";
const authMod = await import("/tmp/pr19build/auth.js");
eq(authMod.tokenWebhook("dono-1"), authMod.tokenWebhook("dono-1"), "verify token estável por dono");
ok(authMod.tokenWebhook("dono-1") !== authMod.tokenWebhook("dono-2"), "verify token difere por dono");

// Ferramentas governadas: leitura com dados e sem dados
const ctx = { empresa: "Clínica Sorriso", nicho: "Odontologia", leadsQuentes: [{ nome: "Maria", origem: "WhatsApp", diasSemResposta: 1 }], leadsParados: [{ nome: "João", dias: 6 }], agendaHoje: [{ hora: "09:00", nome: "Ana", servico: "Limpeza" }], avaliacoesPendentes: [{ nome: "Pedro", estrelas: 5, trecho: "Ótimo" }], numerosMes: { receita: 12000, vendas: 8, leadsNovos: 20, conversao: 40 }, servicos: ["Limpeza", "Clareamento"] };
eq(ferramentasMod.executarFerramentaIA("leads_quentes", ctx).resultado.leads[0].nome, "Maria", "ferramenta leads_quentes lê o retrato");
eq(ferramentasMod.executarFerramentaIA("agenda_de_hoje", ctx).resultado.atendimentos[0].nome, "Ana", "ferramenta agenda_de_hoje lê o retrato");
eq(ferramentasMod.executarFerramentaIA("numeros_do_mes", ctx).resultado.receita, 12000, "ferramenta numeros_do_mes lê o retrato");
eq(ferramentasMod.executarFerramentaIA("leads_quentes", {}).resultado.leads.length, 0, "sem dados: lista vazia honesta");
eq(ferramentasMod.executarFerramentaIA("inventada", ctx).ok, false, "ferramenta desconhecida recusada");
eq(ferramentasMod.FERRAMENTAS_IA.length, 6, "seis ferramentas de leitura");
eq(ferramentasMod.ferramentasOpenAI().length, 6, "formato OpenAI com as seis");
eq(ferramentasMod.ferramentasClaude().length, 6, "formato Claude com as seis");

// LLM: laço de ferramentas com provedor mockado (OpenAI)
let chamadas = 0;
const fetchMock = async (url, init) => {
  chamadas++;
  const corpo = JSON.parse(init.body);
  if (corpo.tools && chamadas === 1) {
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "leads_quentes", arguments: "{}" } }] } }], usage: { prompt_tokens: 100, completion_tokens: 20 } }) };
  }
  return { ok: true, status: 200, json: async () => ({ choices: [{ message: { role: "assistant", content: "Rascunho: responder Maria hoje." } }], usage: { prompt_tokens: 150, completion_tokens: 30 } }) };
};
const ag = await llmMod.chamarAgenteIA({ OPENAI_API_KEY: "sk-teste" }, { sistema: "Você é um agente.", usuario: "Trabalhe.", tarefa: "estrategia", contexto: ctx }, fetchMock);
eq(ag.erro, "", "agente com IA responde sem erro");
ok(ag.texto.includes("Maria"), "agente usa o dado lido");
ok(ag.ferramentasUsadas.includes("leads_quentes"), "recibo lista a ferramenta lida");
ok(ag.custoUSD > 0, "custo do agente declarado");
const agSemChave = await llmMod.chamarAgenteIA({}, { sistema: "s", usuario: "u", contexto: ctx });
ok(agSemChave.erro.length > 0 && agSemChave.texto === "", "sem chave: agente guiado honesto");

// Streaming: parsers puros dos três provedores
eq(llmMod.deltaStreamOpenAI('data: {"choices":[{"delta":{"content":"Oi"}}]}').texto, "Oi", "delta OpenAI");
eq(llmMod.deltaStreamClaude('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Olá"}}').texto, "Olá", "delta Claude");
eq(llmMod.deltaStreamGemini('data: {"candidates":[{"content":{"parts":[{"text":"E aí"}]}}]}').texto, "E aí", "delta Gemini");
eq(llmMod.deltaStreamOpenAI("data: [DONE]").texto, "", "fim de fluxo sem delta");
const fluxoAberto = await llmMod.chamarLLMStream({}, { sistema: "s", usuario: "u" }, () => {});
ok(fluxoAberto.erro.length > 0 && fluxoAberto.texto === "", "stream sem chave: guiado honesto");

// Streaming com mock: deltas chegam e o texto final fecha
const deltas = [];
const fetchStream = async () => ({
  ok: true, status: 200,
  body: new ReadableStream({
    start(c) {
      const enc = new TextEncoder();
      c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"Olá "}}]}\n'));
      c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"mundo"}}]}\n'));
      c.enqueue(enc.encode('data: {"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":5}}\n'));
      c.enqueue(enc.encode("data: [DONE]\n"));
      c.close();
    },
  }),
});
const fluxo = await llmMod.chamarLLMStream({ OPENAI_API_KEY: "sk-teste" }, { sistema: "s", usuario: "u" }, (d) => deltas.push(d), fetchStream);
eq(fluxo.erro, "", "stream mockado fecha sem erro");
eq(fluxo.texto, "Olá mundo", "stream monta o texto final");
eq(deltas.join(""), "Olá mundo", "deltas chegam na ordem");

console.log("\nPR19: " + passou + " passaram, " + falhou + " falharam");
process.exit(falhou ? 1 : 0);
