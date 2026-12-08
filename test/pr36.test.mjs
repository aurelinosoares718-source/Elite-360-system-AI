// PR36 (3900): prospeccao que caca potencial de compra (direcao do
// Neto, 2026-12-07 08:27). Foco em medicos, clinicas, harmonizacao e
// estetica avancada; salao de baixo orcamento e quem nao mostra sinal
// de orcamento ficam no fim. Sinais: turbinado sem pagina, clique
// direto no WhatsApp/direct sem filtro, investimento continuo e
// estrutura. Abordagem: uma mensagem em paragrafos, reconhecimento
// especifico, falha exata do funil, sugestao condicional, sem preco
// dentro do sistema e nada enviado sem aprovacao.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes("function pontuarPotencialCompra(") && html.includes("function classificarFocoCompra("), "pontuacao de potencial de compra");
ok(html.includes("Potencial de compra:") && html.includes("ordenarPorPotencial"), "potencial visivel e lista ordenada");
ok(html.includes("function falhaFunilEspecifica("), "falha exata do funil nomeada");
ok(html.includes("destinoDeTextoManual"), "modo manual tambem pontua (sem busca ao vivo)");
ok(html.includes('content="2026.12.08.8000"') && html.includes('{ id: 55, v: "2026.12.06.4000"'), "versao 3900 e novidade 54");
const iProsp = html.indexOf("function ProspeccaoAtiva");
const trechoProsp = html.slice(iProsp, iProsp + 20000);
ok(!/R\$\s*1[.,]500|R\$\s*3[.,]500/.test(trechoProsp), "nenhum valor de setup escrito na tela de prospeccao");

// ---------- Front compilado ----------
writeFileSync("/tmp/pr36-front.jsx", readFileSync("app-fonte.jsx", "utf8")); // 5500: fonte JSX fora do index
execSync("npx esbuild /tmp/pr36-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr36-front.js --log-level=error", { stdio: "pipe" });
const compilado = readFileSync("/tmp/pr36-front.js", "utf8");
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
const clinica = { nome: "Clinica Harmonize", tipo: "empresa", nicho: "Harmonização facial", cidade: "Indaiatuba", insta: "clinicaharmonize", destino: "whatsapp", leitura: "turbinado", temEquipe: true, destaque: "mais de dez anos de trajetória", copias: 5, dias: 40, rotulo: "forte", ativoConfirmado: true, status: "novo" };
const salao = { nome: "Salao da Bia", tipo: "pessoa", nicho: "Salão de beleza", cidade: "Indaiatuba", insta: "salaodabia", destino: "whatsapp", leitura: "indefinido", temEquipe: false, destaque: "", copias: 1, dias: 5, rotulo: "fraco", status: "novo" };
const dentista = { nome: "OdontoPrime", tipo: "empresa", nicho: "Odontologia implante", cidade: "Campinas", insta: "", destino: "pagina", leitura: "gerenciador", temEquipe: true, destaque: "", copias: 3, dias: 20, rotulo: "médio", status: "novo" };
globalThis.__r = {};
__r.pClinica = pontuarPotencialCompra(clinica);
__r.pSalao = pontuarPotencialCompra(salao);
__r.pDentista = pontuarPotencialCompra(dentista);
__r.ordenada = ordenarPorPotencial([salao, dentista, clinica]).map(p => p.nome);
__r.focoMedico = classificarFocoCompra("Clínica médica");
__r.focoSalao = classificarFocoCompra("Salão de beleza");
__r.focoAcademia = classificarFocoCompra("Academia");
__r.falhaTurb = falhaFunilEspecifica(clinica);
__r.falhaGer = falhaFunilEspecifica(dentista);
__r.dmClinica = gerarDMProspeccao(clinica, "");
__r.dmGer = gerarDMProspeccao(dentista, "");
__r.manual = pontuarPotencialCompra({ nicho: "Harmonização facial", destino: destinoDeTextoManual("WhatsApp direto"), leitura: "turbinado", tipo: "empresa", copias: 0 });
__r.destManual = destinoDeTextoManual("Página de vendas");
__r.grupos = agruparAnuncios([
  { pagina: "Salao da Bia", texto: "Corte e escova com desconto.", link: "https://wa.me/5511999999999", inicio: "2026-11-25" },
  { pagina: "Clinica Harmonize", texto: "Harmonizacao com resultado natural.", link: "https://wa.me/5511988888888", inicio: "2026-10-15" },
  { pagina: "Clinica Harmonize", texto: "Harmonizacao com resultado natural.", link: "https://wa.me/5511988888888", inicio: "2026-11-01" },
  { pagina: "Clinica Harmonize", texto: "Harmonizacao com resultado natural.", link: "https://wa.me/5511988888888", inicio: "2026-11-20" },
], "Harmonização facial");
`;
const fn = new Function(stub + corpo + teste + "\nreturn globalThis.__r;");
const r = fn();

ok(r.pClinica.nota >= 65 && r.pClinica.faixa === "Prioridade alta", "clinica turbinada sem pagina e prioridade alta");
ok(r.pSalao.despriorizado && r.pSalao.nota < 20, "salao de baixo orcamento fica fora do foco");
ok(r.pClinica.nota > r.pDentista.nota && r.pDentista.nota > r.pSalao.nota, "notas ordenam clinica, dentista e salao");
ok(r.ordenada[0] === "Clinica Harmonize" && r.ordenada[2] === "Salao da Bia", "lista ordena clinica turbinada acima do salao");
ok(r.focoMedico.foco === "alto" && r.focoSalao.foco === "baixo" && r.focoAcademia.foco === "medio", "foco por nicho: medico alto, salao baixo, academia medio");
ok(r.pClinica.motivos.join(" ").includes("turbinado") && r.pClinica.motivos.join(" ").includes("cópias"), "motivos nomeiam os sinais observados");
ok(r.falhaTurb.includes("turbinado") && r.falhaTurb.includes("sem página"), "falha exata: turbinado sem pagina");
ok(r.falhaGer.includes("página existe") && !r.falhaGer.includes("gerenciador"), "falha exata: pagina sem filtro, sem falar em migrar");
ok(r.dmClinica.split("\n\n").length >= 4, "abordagem em paragrafos");
ok(r.dmClinica.includes("Parabéns pelo posicionamento e pela trajetória") && r.dmClinica.includes("mais de dez anos de trajetória") && r.dmClinica.includes("5 cópias"), "reconhecimento especifico com destaque e evidencia do anuncio");
ok(r.dmClinica.includes("O ponto que eu vi:") && r.dmClinica.includes("sem página e sem filtro"), "abordagem nomeia a falha exata");
ok(r.dmClinica.includes("gerenciador de anúncios") && r.dmClinica.includes("CRM integrado"), "turbinado com equipe: migra e fala de CRM");
ok(!r.dmGer.includes("gerenciador") && !r.dmGer.includes("migrar"), "quem ja roda estruturado nao ouve falar em migrar");
ok(r.dmGer.includes("filtros estratégicos") && r.dmGer.includes("antes de abrir o contato"), "sugestao condicional para pagina existente");
ok(!/R\\$/.test(r.dmClinica) && !/R\\$/.test(r.dmGer), "nenhum valor na mensagem");
ok(r.manual.nota >= 40 && r.manual.motivos.length > 0, "modo manual pontua sem busca ao vivo");
ok(r.destManual === "pagina", "destino manual em texto vira destino do funil");
ok(r.grupos[0].pagina === "Clinica Harmonize" && r.grupos[0].potencial.nota > r.grupos[1].potencial.nota, "Biblioteca ordena pelo potencial de compra");

console.log(falhas ? ("PR36: " + falhas + " FALHA(S)") : "PR36: tudo verde");
process.exit(falhas ? 1 : 0);
