// PR58 (5200): correcoes da reprova da 5100.
// 1. Cartoes de integracao presos em "Carregando": sem sessao de
//    nuvem, a chamada de configuracao voltava 401 e o cartao nunca
//    mostrava endereco, token nem botao de copiar. Correcao: o
//    endereco do webhook nasce na tela com o e-mail da conta, o
//    estado resolve de imediato (Ligado, aguardando o primeiro
//    lead / Recebendo) e a falha do token mostra tentar de novo.
// 2. Area Clientes travava ao abrir ("Algo travou nesta tela"):
//    fmtData/diaSemDe quebravam com item legado sem data, a lista
//    da agenda chamava a.hora.slice sem hora, notas legadas sem
//    criado quebravam a ordenacao e avaliacoes legadas sem nota
//    ou data quebravam a Reputacao. Correcao: funcoes de data
//    totais e normalizacao dos dados legados antes de desenhar.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }

// ---------- Estatico ----------
ok(html.includes('content="2026.12.08.8300"') && html.includes('{ id: 67, v: "2026.12.06.5200"'), "versao 5200 e novidade 67");
ok(html.includes("function LeadsExternosCard({ d })") && html.includes("<LeadsExternosCard d={d} />"), "cartao de leads externos recebe os dados da conta");
ok(html.includes('"/api/webhooks/" + id + "?email=" + encodeURIComponent(emailConta)'), "endereco do webhook nasce na tela com o e-mail da conta");
ok(!html.includes('>Carregando</span>'), "nenhum selo preso em Carregando nos cartoes");
ok(html.includes("Tentar de novo") && html.includes("setTentativa(x => x + 1)"), "falha do token oferece tentar de novo");
ok(html.includes("Promise.race([chamarApiElite(\"/api/leads-externo\""), "busca do token tem limite de tempo, sem espera infinita");
ok(html.includes('const fmtData = (s) => { const t = String(s || "");'), "fmtData nao quebra sem data");
ok(html.includes("if (!/^\\d{4}-\\d{2}-\\d{2}/.test(t)) return -1;"), "diaSemDe nao quebra sem data");
ok(html.includes("agenda: agendaBruta") && html.includes("notas: notasBrutas") && html.includes("itens: itensBrutos"), "Clientes normaliza dados legados antes de desenhar");
ok(!/[^a-zA-Z.]useEffect\(/.test(html.replace(/React\.useEffect\(/g, "")), "nenhum useEffect solto fora do React (causa raiz do trava na Agenda)");

// ---------- Render ----------
writeFileSync("/tmp/pr58-front.jsx", readFileSync("app-fonte.jsx", "utf8")); // 5500: fonte JSX fora do index
execSync("npx esbuild /tmp/pr58-front.jsx --loader:.jsx=jsx --jsx=transform --outfile=/tmp/pr58-front.js --log-level=error", { stdio: "pipe" });
const compilado = readFileSync("/tmp/pr58-front.js", "utf8");
// Reusa o stub de render ja provado no pr32 (mesmo ambiente falso).
const pr32 = readFileSync("test/pr32.test.mjs", "utf8");
const stub = pr32.slice(pr32.indexOf("const stub = `") + "const stub = `".length, pr32.indexOf("`;", pr32.indexOf("const stub = `")));
const corpo = compilado.replace(/ReactDOM\.createRoot[\s\S]*$/, "").replace(/ReactDOM\.render[\s\S]*$/, "");
const teste = `
function renderizar(no, prof) {
  prof = prof || 0; if (prof > 80) return "";
  if (no === null || no === undefined || no === false || no === true) return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(x => renderizar(x, prof + 1)).join(" ");
  if (typeof no === "object" && no.tipo) {
    if (typeof no.tipo === "string" && /^[A-Z]/.test(no.tipo) && no.tipo !== "Fragment" && no.tipo !== "Provider" && no.tipo !== "Consumer") {
      const fn = eval(no.tipo);
      if (typeof fn === "function") return renderizar(fn(no.props || {}), prof + 1);
    }
    return renderizar(no.filhos, prof + 1);
  }
  return "";
}
let falhas = 0;
function ok(cond, nome) { console.log((cond ? "  ok  " : "FALHOU  ") + nome); if (!cond) falhas++; }
const semSet = () => {};
const hoje = hojeISO();

// ---------- Cartoes de integracao ----------
try {
  const dVazio = normDados(null);
  dVazio.perfil = { ...dVazio.perfil, email: "dona@example.com" };
  const txt = renderizar(LeadsExternosCard({ d: dVazio }));
  ok(txt.includes("/api/webhooks/bolten?email=dona%40example.com"), "cartao do CRM mostra o endereco com o e-mail da conta");
  ok(txt.includes("/api/webhooks/instagram-automacao?email=dona%40example.com"), "cartao do Instagram mostra o endereco com o e-mail da conta");
  ok(txt.includes("Copiar endereço"), "botao de copiar endereco visivel nos dois cartoes");
  ok(txt.includes("Ligado, aguardando o primeiro lead"), "estado resolvido sem esperar o servidor");
  ok(!txt.includes("Carregando"), "nenhum cartao preso em carregando");
  const dRecebendo = normDados(null);
  dRecebendo.perfil = { ...dRecebendo.perfil, email: "dona@example.com" };
  dRecebendo.inbox = [{ id: "x1", canal: "bolten", nome: "Maria", texto: "oi", quando: hoje }];
  const txt2 = renderizar(LeadsExternosCard({ d: dRecebendo }));
  ok(txt2.includes("Recebendo"), "com lead do CRM na caixa, o estado vira Recebendo");
} catch (e) { ok(false, "cartoes de integracao (" + (e && e.message) + ")"); }

// ---------- Area Clientes com dados legados ----------
const agendaLegada = [
  { id: 1, nome: "Sem data nem hora", status: "Agendado" },
  { id: 2, cliente: "Formato antigo", data: hoje, status: "Agendado" },
  { id: 3, nome: "Completo", servico: "Avaliação", data: hoje, hora: "10:00", status: "Agendado", obs: "ok" },
  null, "lixo", { id: 4, nome: "Data quebrada", data: "ontem", hora: "9h", status: "Agendado" },
];
try {
  const txt = renderizar(Agenda({ agenda: agendaLegada, setAgenda: semSet, perfil: {}, email: "dona@example.com" }));
  ok(txt.includes("Agenda Comercial"), "Agenda abre com dados legados, sem cair no limite de erro");
  ok(txt.includes("Completo"), "compromisso completo de hoje aparece normalizado");
  const vazio = renderizar(Agenda({ agenda: [], setAgenda: semSet, perfil: {}, email: "dona@example.com" }));
  ok(vazio.includes("Nenhum compromisso neste filtro"), "Agenda abre com lista vazia");
  const semPerfil = renderizar(Agenda({ agenda: agendaLegada, setAgenda: semSet, perfil: { expediente: { dias: "seg" } }, email: "dona@example.com" }));
  ok(semPerfil.includes("Agenda Comercial"), "Agenda abre com expediente legado quebrado");
} catch (e) { ok(false, "Agenda com dados legados (" + (e && e.message) + ")"); }

try {
  const notasLegadas = [{ id: 1, texto: "nota sem data" }, { id: 2, titulo: "Só título" }, null, { id: 3, titulo: "Ok", texto: "completa", criado: "2026-12-01T10:00:00.000Z" }];
  const txt = renderizar(Notas({ notas: notasLegadas, setNotas: semSet }));
  ok(txt.includes("Bloco de Notas") && txt.includes("nota sem data"), "Notas abre com dados legados");
  const vazio = renderizar(Notas({ notas: [], setNotas: semSet }));
  ok(vazio.includes("Nenhuma nota ainda"), "Notas abre com lista vazia");
} catch (e) { ok(false, "Notas com dados legados (" + (e && e.message) + ")"); }

try {
  const repLegada = [{ id: 1, autor: "Ana" }, { id: 2, autor: "Beto", nota: "5", texto: "ótimo", data: "2026-12-02" }, null, { id: 3, nota: 99, data: null, texto: "nota fora da faixa" }];
  const txt = renderizar(Reputacao({ itens: repLegada, integ: {}, setD: semSet }));
  ok(txt.includes("Gestão de Reputação") && txt.includes("Ana"), "Reputacao abre com dados legados");
  const vazio = renderizar(Reputacao({ itens: [], integ: {}, setD: semSet }));
  ok(vazio.includes("Nenhuma avaliação por aqui ainda"), "Reputacao abre com lista vazia");
} catch (e) { ok(false, "Reputacao com dados legados (" + (e && e.message) + ")"); }

try {
  const dLegado = normDados(null);
  dLegado.agenda = agendaLegada;
  const hub = renderizar(HubAgendas({ d: dLegado, setD: semSet }));
  ok(hub.includes("Hub de agendas"), "Hub de agendas abre com dados legados");
  const pub = renderizar(AgendamentoPublicoCard({ d: dLegado, setD: semSet }));
  ok(pub.includes("Página pública de agendamento"), "cartao da pagina publica abre com dados legados");
} catch (e) { ok(false, "cartoes da Agenda com dados legados (" + (e && e.message) + ")"); }

// Funcoes de data totais.
ok(fmtData(undefined) === "" && fmtData(null) === "" && fmtData("2026-12-07") === "07/12/2026", "fmtData segura para qualquer entrada");
ok(diaSemDe(undefined) === -1 && diaSemDe("lixo") === -1 && diaSemDe("2026-12-07") >= 0, "diaSemDe segura para qualquer entrada");

console.log(falhas === 0 ? "PR58 RENDER: tudo verde" : "PR58 RENDER: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
`;
writeFileSync("/tmp/pr58-run.mjs", stub + corpo + teste);
try { execSync("node /tmp/pr58-run.mjs", { stdio: "inherit" }); } catch (e) { falhas++; }
console.log(falhas === 0 ? "PR58: tudo verde" : "PR58: " + falhas + " falha(s)");
process.exit(falhas === 0 ? 0 : 1);
