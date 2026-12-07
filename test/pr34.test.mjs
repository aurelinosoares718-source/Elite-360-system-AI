// PR34 (3700): audio que envia de verdade + comando mestre de
// inteligencia por nicho. Regressoes dos defeitos provados ao vivo em
// 2026-12-07: gravar e tocar Enviar nao enviava nada (ditado sem
// action), a IA nunca era chamada (sistemaFinal ignorado pelo servidor
// e conta local sem token), arte ecoando o pedido, "em uma frase" com
// duas frases, tour sem pausa, voz premium sem guarda de orcamento e
// Biblioteca confundindo permissao com zero resultados.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
const handlerLlm = readFileSync("lib/server/handlers/llm.ts", "utf8");
const handlerTranscribe = readFileSync("lib/server/handlers/transcribe.ts", "utf8");
const handlerHealth = readFileSync("lib/server/handlers/health.ts", "utf8");
const handlerAdLibrary = readFileSync("lib/server/handlers/ad-library.ts", "utf8");
const handlerVozEstudio = readFileSync("lib/server/handlers/voz-estudio.ts", "utf8");
const llm = readFileSync("lib/server/llm.ts", "utf8");
const auth = readFileSync("lib/server/auth.ts", "utf8");
const tts = readFileSync("lib/server/tts.ts", "utf8");
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico: audio ----------
const iTranscrever = html.indexOf("async function transcreverBlobAudio");
const trechoTranscrever = html.slice(iTranscrever, iTranscrever + 1600);
ok(trechoTranscrever.includes('action: "transcribe"'), "ditado envia action transcribe (causa raiz do Enviar que nao enviava)");
ok(html.includes("gravador.start(250)"), "gravador com fatias de 250ms (Safari nao entrega vazio)");
ok(html.includes("requestData()"), "gravador pede os dados antes de parar");
ok(html.includes("o áudio continua guardado aqui") && html.includes("erroMic.reenviar && blobRef.current"), "erro de envio preserva a gravacao e reenvia o mesmo audio");
ok(handlerTranscribe.includes("decidirAcaoTranscricao") && handlerTranscribe.includes("audioBase64"), "servidor aceita audio sem action (compatibilidade)");
ok(handlerTranscribe.includes("montarCorpoTranscricaoGemini") && handlerTranscribe.includes("SEM_FALA"), "transcricao com reserva Gemini");
ok(handlerTranscribe.includes('"curto"') && handlerTranscribe.includes('"sem-fala"') && handlerTranscribe.includes('"sessao"'), "erros de transcricao com codigo para a tela");
ok(handlerTranscribe.includes("audio/x-m4a") && handlerTranscribe.includes("audio/mp4"), "mime do Safari (mp4/m4a) normalizado no servidor");

// ---------- Estatico: IA chamada de verdade ----------
ok(handlerLlm.includes("sistemaFinal"), "servidor aceita sistemaFinal (campo que a tela sempre mandou)");
ok(handlerLlm.includes('"sessaoLocal"') && auth.includes("emitirTokenLocal") && auth.includes("verificarTokenLocal"), "sessao local do aparelho para conta sem nuvem");
ok(html.includes("tokenSessaoLocal") && html.includes("elite_token_local"), "tela cunha e guarda o token local");
ok(handlerLlm.includes("usaCache") && handlerLlm.includes('"conversa"'), "conversa sem cache: repetir a pergunta varia");
ok(!html.includes("cacheCerebro"), "cache de conversa da tela removido");
ok(llm.includes("classificarMotivoErroLLM") && llm.includes("registrarMotivoLLM") && handlerHealth.includes("llmMotivo"), "motivo da IA visivel no health (sem segredo)");
ok(llm.includes("6000") && llm.includes("gemini-2.5-flash"), "sistema com espaco para o comando mestre e modelo forte no nivel gratuito");
ok(html.includes("MOTIVO_HUMANO_IA") && html.includes("porque \" + motivo"), "aviso de guiado diz o motivo em portugues");
ok(html.includes("comandoMestre(perfil, sinaisMercado)") && html.includes("portaoQualidade("), "comando mestre e portao anti-generico na geracao");
ok(html.includes("PACOTES_COMANDO_TIPO") && html.includes("PACOTES_COMANDO_SUBNICHO"), "pacotes de comando por nicho e subnicho");
ok(html.includes("MercadoDoDia") && html.includes("coletarSinaisMercado"), "leitura de mercado do dia na tela inicial");
ok(html.includes("mercadoDia: normMercadoDia"), "leitura de mercado guardada na conta");

// ---------- Estatico: voz, tour, biblioteca, versao ----------
ok(html.includes("cacheFalaPremium") && handlerVozEstudio.includes("cacheAudioVoz"), "cache de audio premium por texto (nao gasta credito repetido)");
ok(tts.includes("registrarLimiteVozPremium") && tts.includes("vozPremiumEmLimite") && handlerHealth.includes("vozOrcamento"), "guarda de orcamento da voz premium");
ok(html.includes("Pausar a voz") && html.includes("Continuar a voz"), "tour com pausar e continuar");
ok(html.includes("checadoLocal") && html.includes("Verificado ✓"), "mesa de checagem confirma de verdade");
ok(handlerAdLibrary.includes('"permissao"') && html.includes("Busca ao vivo ligando"), "Biblioteca: permissao ligando nao vira zero resultados");
ok(html.includes('content="2026.12.06.5700"') && html.includes('{ id: 55, v: "2026.12.06.4000"') && html.includes('{ id: 52, v: "2026.12.06.3700"'), "versao 3900 e novidade 54");
ok(html.includes("Core de IA Ativo · v{APP_VERSAO"), "rodape mostra a versao real");
ok(html.includes("atualizações registradas · a mais recente é a nº"), "Novidades mostra versao e total consistentes");
ok(!html.includes("Chame no WhatsApp e \" + v.agendar"), "gramatica do CTA corrigida (para, nao e)");

// ---------- Comportamento: funcoes puras do servidor ----------
function extraiTs(fonte, nome) {
  const i = fonte.indexOf("function " + nome + "(");
  if (i < 0) throw new Error("funcao nao encontrada: " + nome);
  // Acha o corpo: fecha os parenteses dos parametros, pula o tipo de
  // retorno (que pode ter chaves proprias) e conta as chaves do corpo.
  let par = 0, j = fonte.indexOf("(", i);
  for (; j < fonte.length; j++) { if (fonte[j] === "(") par++; else if (fonte[j] === ")") { par--; if (par === 0) { j++; break; } } }
  while (j < fonte.length && /\s/.test(fonte[j])) j++;
  if (fonte[j] === ":") {
    j++;
    while (j < fonte.length && /\s/.test(fonte[j])) j++;
    if (fonte[j] === "{") { let d = 0; for (; j < fonte.length; j++) { if (fonte[j] === "{") d++; else if (fonte[j] === "}") { d--; if (d === 0) { j++; break; } } } }
  }
  while (j < fonte.length && fonte[j] !== "{") j++;
  let prof = 0;
  for (; j < fonte.length; j++) { if (fonte[j] === "{") prof++; else if (fonte[j] === "}") { prof--; if (prof === 0) { j++; break; } } }
  return fonte.slice(i, j);
}
const snippetServidor = [
  'import { createHmac, timingSafeEqual } from "node:crypto";',
  'const PREFIXO_TOKEN_LOCAL = "elite-local.";',
  'const MINIMO_BYTES_AUDIO = 800;',
  'const VALIDADE_TOKEN_LOCAL_MS = 12 * 60 * 60 * 1000;',
  extraiTs(auth, "b64url"),
  extraiTs(auth, "assinarLocal"),
  extraiTs(auth, "emitirTokenLocal"),
  extraiTs(auth, "verificarTokenLocal"),
  extraiTs(handlerTranscribe, "decidirAcaoTranscricao"),
  extraiTs(handlerTranscribe, "normalizarMimeAudio"),
  extraiTs(handlerTranscribe, "avaliarTamanhoAudio"),
  extraiTs(handlerTranscribe, "extrairTranscricaoGemini"),
  extraiTs(llm, "classificarMotivoErroLLM"),
  extraiTs(llm, "montarCorpoGemini"),
  "globalThis.__s = { emitirTokenLocal, verificarTokenLocal, decidirAcaoTranscricao, normalizarMimeAudio, avaliarTamanhoAudio, extrairTranscricaoGemini, classificarMotivoErroLLM, montarCorpoGemini };",
].join("\n");
writeFileSync("/tmp/pr34-servidor.ts", snippetServidor);
execSync("npx esbuild /tmp/pr34-servidor.ts --loader:.ts=ts --format=cjs --platform=node --outfile=/tmp/pr34-servidor.cjs --log-level=error", { stdio: "pipe" });
const S = (await import("/tmp/pr34-servidor.cjs")).default?.__s || globalThis.__s;
const segredo = "segredo-de-teste-com-mais-de-16";
const emitido = S.emitirTokenLocal("dona@exemplo.com", "disp-1", 1000000, segredo);
ok(emitido.token.startsWith("elite-local."), "token local emitido com prefixo proprio");
ok(S.verificarTokenLocal(emitido.token, 1001000, segredo).email === "dona@exemplo.com", "token local valida e devolve o dono");
ok(S.verificarTokenLocal(emitido.token, 1001000, "outro-segredo-bem-diferente") === null, "token local com segredo errado e recusado");
ok(S.verificarTokenLocal(emitido.token, 1000000 + 13 * 3600 * 1000, segredo) === null, "token local expirado e recusado");
ok(S.decidirAcaoTranscricao("", "QUJD") === "transcribe", "audio sem action transcreve (compatibilidade)");
ok(S.decidirAcaoTranscricao("outra", "QUJD") === "invalida", "action desconhecida continua recusada");
ok(S.normalizarMimeAudio("audio/x-m4a") === "audio/mp4" && S.normalizarMimeAudio("audio/mp4;codecs=mp4a") === "audio/mp4", "mime do Safari normalizado");
ok(S.avaliarTamanhoAudio(300).codigo === "curto" && S.avaliarTamanhoAudio(5000).ok === true, "tamanho do audio avaliado");
ok(S.extrairTranscricaoGemini({ candidates: [{ content: { parts: [{ text: "Ola, quero um post" }] } }] }) === "Ola, quero um post", "transcricao do Gemini extraida");
ok(S.extrairTranscricaoGemini({ candidates: [{ content: { parts: [{ text: "SEM_FALA" }] } }] }) === "", "SEM_FALA vira vazio honesto");
ok(S.classificarMotivoErroLLM(429, "gemini") === "gemini_limite" && S.classificarMotivoErroLLM(401, "gemini") === "gemini_acesso", "motivo do erro da IA classificado");
const corpoGem = S.montarCorpoGemini("", "oi", 100);
ok(!corpoGem.systemInstruction || !corpoGem.systemInstruction.parts[0].text, "corpo Gemini sem sistema vazio");

// ---------- Comportamento: front compilado ----------
writeFileSync("/tmp/pr34-front.jsx", readFileSync("app-fonte.jsx", "utf8")); // 5500: fonte JSX fora do index
execSync("npx esbuild /tmp/pr34-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr34-front.js --log-level=error", { stdio: "pipe" });
const compilado = readFileSync("/tmp/pr34-front.js", "utf8");
const stub = `
const React = {
  createElement: (tipo, props, ...filhos) => ({ tipo: typeof tipo === "function" ? (tipo.name || "fn") : tipo, props: props || {}, filhos: filhos.flat(9) }),
  Fragment: "Fragment",
  useState: (v) => [typeof v === "function" ? v() : v, () => {}],
  useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f,
  createContext: (v) => ({ Provider: "Provider", Consumer: "Consumer", _valor: v }), useContext: (ctx) => (ctx && ctx._valor) || null,
  Component: class { constructor(p) { this.props = p || {}; } setState(s) { this.state = { ...(this.state || {}), ...s }; } },
  Children: { map: (c, f) => (Array.isArray(c) ? c.map(f) : f(c)) },
};
const __store = {};
const localStorage = { getItem: (k) => (k in __store ? __store[k] : null), setItem: (k, v) => { __store[k] = String(v); }, removeItem: (k) => { delete __store[k]; } };
const sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const window = { open: () => null, addEventListener: () => {}, removeEventListener: () => {}, location: { hash: "", href: "https://elite-ai-comercial.vercel.app/", search: "", origin: "https://elite-ai-comercial.vercel.app", pathname: "/", hostname: "elite-ai-comercial.vercel.app", protocol: "https:", reload: () => {} }, matchMedia: () => ({ matches: false }), speechSynthesis: { cancel: () => {}, speak: () => {}, pause: () => {}, resume: () => {}, getVoices: () => [] }, isSecureContext: true, confirm: () => false, innerWidth: 390 };
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, click: () => {}, setAttribute: () => {}, getContext: () => ({ drawImage: () => {} }), toDataURL: () => "data:image/jpeg;base64,QUJD" }), body: { appendChild: () => {}, removeChild: () => {} }, head: { appendChild: () => {} }, title: "" };
const navigator = { clipboard: { writeText: async () => {} }, userAgent: "Mozilla/5.0 (iPhone) Safari", mediaDevices: null, onLine: true };
const location = window.location;
const Notification = { permission: "default", requestPermission: async () => "default" };
const fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
class Audio { constructor() { this.src = ""; } play() { return Promise.resolve(); } pause() {} setAttribute() {} }
class Image { constructor() { this.naturalWidth = 800; this.naturalHeight = 600; } set src(v) { if (this.onload) this.onload(); } }
class FileReader { readAsDataURL() { this.result = "data:image/png;base64,QUJD"; if (this.onload) this.onload(); } }
class SpeechSynthesisUtterance { constructor(t) { this.text = t; } }
class Blob { constructor() {} }
const URL = { createObjectURL: () => "blob:x", revokeObjectURL: () => {} };
const performance = { now: () => 0 };
`;
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
const teste = `
const dClinica = {
  perfil: { empresa: "Clinica Sorriso", nicho: "Clinica Medica / Saude & Estetica", nichoTipo: "saude", cliente: "Adultos buscando implante dentario", negocio: {} },
  leads: [{ id: "l1", nome: "Maria", data: hojeISO(), ultimaInteracao: "2026-12-01" }, { id: "l2", nome: "Joao", data: hojeISO() }],
  vendas: [{ data: hojeISO(), valor: 500 }],
  reputacao: [{ nome: "Ana", nota: 5, texto: "Otimo", respondida: false }],
  agenda: [], agentes: { aprovacoes: [], tarefas: [] },
};
const dImob = { ...dClinica, perfil: { empresa: "Imobiliaria Vista", nicho: "Imobiliaria alto padrao", nichoTipo: "imob", cliente: "Familias comprando apartamento", negocio: {} } };
const dRest = { ...dClinica, perfil: { empresa: "Cantina Bella", nicho: "Restaurante italiano", nichoTipo: "produto", cliente: "Familias no almoco de domingo", negocio: {} } };
globalThis.__r = {};
__r.audioCurto = avaliarAudioGravado({ size: 120 }, 3);
__r.audioOk = avaliarAudioGravado({ size: 9000 }, 4);
__r.audioSemTempo = avaliarAudioGravado({ size: 9000 }, 0.3);
__r.mimeSafari = mimeAudioEnvio({ type: "audio/mp4" });
__r.mimeM4a = mimeAudioEnvio({ type: "audio/x-m4a" });
__r.mimeVazio = mimeAudioEnvio({ type: "" });
__r.trOk = interpretarRespostaTranscricao({ ok: true, status: 200, j: { transcricao: "  quero um post de implante  " } });
__r.trVazia = interpretarRespostaTranscricao({ ok: true, status: 200, j: { vazia: true, codigo: "sem-fala" } });
__r.trSessao = interpretarRespostaTranscricao({ ok: false, status: 401, j: { codigo: "sessao" } });
__r.trServico = interpretarRespostaTranscricao({ ok: false, status: 500, j: {} });
__r.pkDentista = pacoteComandoNicho({ nicho: "Odontologia implante", nichoTipo: "saude" });
__r.pkImob = pacoteComandoNicho({ nicho: "Imobiliaria", nichoTipo: "imob" });
__r.pkRest = pacoteComandoNicho({ nicho: "Restaurante italiano", nichoTipo: "produto" });
__r.qtdTipos = Object.keys(PACOTES_COMANDO_TIPO).length;
__r.qtdSubs = Object.keys(PACOTES_COMANDO_SUBNICHO).length;
__r.cmdSemFonte = comandoMestre(dClinica.perfil, []);
__r.cmdComFonte = comandoMestre(dClinica.perfil, [{ fonte: "Biblioteca de Anúncios (busca ao vivo)", texto: "Clinica X com 4 copias no ar ha 40 dias" }]);
__r.postImplante = postGuiadoEspecifico("Cria um post para atrair pacientes de implante dentario", dClinica);
__r.postImob = postGuiadoEspecifico("Cria um post para vender um apartamento de alto padrao", dImob);
__r.postRest = postGuiadoEspecifico("Cria um post para atrair clientes no almoco de domingo", dRest);
__r.portaoImplante = portaoQualidade(__r.postImplante, "Cria um post para atrair pacientes de implante dentario", dClinica.perfil, {});
__r.portaoImob = portaoQualidade(__r.postImob, "Cria um post para vender um apartamento de alto padrao", dImob.perfil, {});
__r.portaoRest = portaoQualidade(__r.postRest, "Cria um post para atrair clientes no almoco de domingo", dRest.perfil, {});
__r.portaoGenerico = portaoQualidade("Post atrair pacientes de implante dentario #skincare #cuidadoscomapele", "Cria um post para atrair pacientes de implante dentario", dClinica.perfil, {});
__r.portaoValor = portaoQualidade("Implante com avaliacao completa por apenas R$ 499, chame no WhatsApp para agendar sua avaliacao com a equipe da clinica.", "Cria um post de implante", dClinica.perfil, {});
__r.portaoGramatica = portaoQualidade("Volte a sorrir sem medo. Chame no WhatsApp e agendar sua avaliacao com a equipe da clinica hoje mesmo.", "Cria um post de implante", dClinica.perfil, {});
__r.umaFrase = honrarFormatoPedido("Governanca de vendas organiza tudo. Quer que eu monte o plano?", "Explica em uma frase o que e governanca de vendas");
__r.semFormato = honrarFormatoPedido("Primeira frase. Segunda frase.", "Me explica governanca");
__r.arteDoPost = textoArteDoPost(__r.postImplante);
__r.arteInline = textoArteInline("cria um post para atrair pacientes de implante dentario", dClinica.perfil, __r.postImplante);
__r.arteSemPost = textoArteInline("cria um post para atrair pacientes de implante dentario", dClinica.perfil);
__r.mercadoSemFonte = textoGuiadoMercado(dClinica, []);
__r.mercadoComFonte = textoGuiadoMercado(dClinica, [{ fonte: "Biblioteca de Anúncios (busca ao vivo)", texto: "Clinica X com 4 copias" }]);
__r.trechosLongos = partirTrechosFala(("palavra ".repeat(160)).trim() + ".");
__r.motivo = motivoHumanoIA("gemini_limite");
`;
const fn = new Function(stub + corpo + teste + "\nreturn globalThis.__r;");
const r = fn();

ok(r.audioCurto.codigo === "curto" && r.audioCurto.ok === false, "audio curto e barrado antes do envio");
ok(r.audioOk.ok === true, "audio de verdade passa para o envio");
ok(r.audioSemTempo.codigo === "curto", "audio sem tempo de fala e barrado");
ok(r.mimeSafari === "audio/mp4" && r.mimeM4a === "audio/mp4" && r.mimeVazio === "audio/mp4", "mime do Safari sempre audio/mp4");
ok(r.trOk.ok === true && r.trOk.texto === "quero um post de implante", "transcricao ok vira texto na conversa");
ok(r.trVazia.codigo === "sem-fala", "sem fala vira estado honesto");
ok(r.trSessao.codigo === "sessao", "401 vira caminho de sessao");
ok(r.trServico.codigo === "servico", "falha de servico vira tentar de novo");
ok(r.pkDentista.subnicho === "dentista" && /implante|medo/.test(r.pkDentista.dores.join(" ")), "pacote dentista especifico");
ok(r.pkImob.tipo === "imob" && /visita|imovel|imóvel/.test(r.pkImob.vocab.join(" ")), "pacote imobiliario especifico");
ok(r.pkRest.subnicho === "restaurante" && /mesa|reserva|cardapio|cardápio/.test(r.pkRest.vocab.join(" ")), "pacote restaurante especifico");
ok(r.qtdTipos === 6 && r.qtdSubs === 15, "6 tipos base e 15 subnichos");
ok(r.cmdSemFonte.includes("sem fonte ao vivo hoje"), "comando mestre honesto sem fonte");
ok(r.cmdComFonte.includes("Biblioteca de Anúncios (busca ao vivo)") && r.cmdComFonte.includes("4 copias"), "comando mestre cita a fonte do sinal");
ok(r.cmdComFonte.includes("COMANDO MESTRE") && r.cmdComFonte.includes("Portão anti-genérico"), "comando mestre com regras anti-generico");
ok(r.portaoImplante.ok, "post guiado de implante passa no portao");
ok(r.portaoImob.ok, "post guiado imobiliario passa no portao");
ok(r.portaoRest.ok, "post guiado de restaurante passa no portao");
ok(!r.portaoGenerico.ok && r.portaoGenerico.motivos.join(" ").match(/eco|outro nicho/), "portao recusa rascunho generico com eco e hashtag errada");
ok(!r.portaoValor.ok && r.portaoValor.motivos.join(" ").includes("valor"), "portao recusa valor inventado");
ok(!r.portaoGramatica.ok && /concordância do CTA/.test(r.portaoGramatica.motivos.join(" ")), "portao recusa CTA com gramatica quebrada");
ok(/WhatsApp para/.test(r.postImplante), "CTA do post com gramatica certa");
ok(r.umaFrase === "Governanca de vendas organiza tudo.", "em uma frase entrega uma frase");
ok(r.semFormato === "Primeira frase. Segunda frase.", "sem pedido de formato, texto inteiro fica");
ok(r.arteDoPost === "Volte a sorrir sem medo", "texto da arte extraido do post");
ok(r.arteInline.titulo === "Volte a sorrir sem medo", "arte usa o texto da arte, nao o pedido");
ok(r.arteSemPost.titulo !== "Post atrair pacientes de implante dentario" && r.arteSemPost.titulo.length > 3, "arte sem post usa o pacote do nicho, nunca eco");
ok(r.mercadoSemFonte.includes("Sem fonte ao vivo hoje") && r.mercadoSemFonte.includes("Próximo passo"), "mercado guiado honesto sem fonte, com proximo passo");
ok(r.mercadoComFonte.includes("[Biblioteca de Anúncios (busca ao vivo)]"), "mercado guiado rotula a fonte");
ok(r.trechosLongos.every(t => t.length <= 500) && r.trechosLongos.join(" ").split(/\s+/).length >= 160, "frase gigante vira trechos falaveis sem perder palavra");
ok(/limite/.test(r.motivo), "motivo humano do limite da IA");

console.log(falhas ? ("PR34: " + falhas + " FALHA(S)") : "PR34: tudo verde");
process.exit(falhas ? 1 : 0);
