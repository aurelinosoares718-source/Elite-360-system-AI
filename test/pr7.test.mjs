// Testes do PR 7 — modelagem de ofertas por nicho, roteiros de abordagem por
// nicho, campo da chave da Meta fora da tela e busca automática de clientes.
// Roda com: node test/pr7.test.mjs
// Extrai as funções puras do index.html e o resolvedor do endpoint TS
// (via esbuild) e roda asserções sem tocar em rede, conta ou dado real.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(raiz, "index.html"), "utf8") + "\n" + readFileSync(path.join(raiz, "app-fonte.jsx"), "utf8"); // 5500: fonte do app fora do index
const adLibraryTs = readFileSync(path.join(raiz, "lib", "server", "handlers", "ad-library.ts"), "utf8");

// ---- shim de localStorage para os testes de isolamento/migração ----
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

// ---- extrator de funções puras do index.html (mesmo padrão do PR 6) ----
// Varre a declaração com um mini-lexer que pula strings, regex e comentários,
// então funciona também para tabelas (arrays de objetos com regex).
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
  "tipoDeNicho", "nichoNormalizado", "nichoDoUsuario", "nichoPertence", "termoBuscaNicho", "TERMO_BUSCA_NICHO",
  "migrarLS", "lerLSJsonComMigracao", "chaveBibliotecaSalvos", "chaveOfertasModeladas", "chaveProspectos",
  "destinoTipo", "ROTULO_DESTINO", "ROTULO_ANGULO", "ROTULO_CTA",
  "frasesDoTexto", "PALAVRAS_PROMESSA", "ANGULOS", "anguloDoTexto", "ctaDoTexto", "semPreco", "extrairEstruturaOferta",
  "DOR_NICHO", "PROMESSA_NICHO", "GANCHO_POR_ANGULO", "CTA_POR_TIPO", "DESTINO_SUGERIDO", "modelarOferta",
  "FALHA_DESTINO", "ROTEIROS_TIPO", "ROTEIROS_SUBNICHO", "roteiroNicho", "ROTEIROS_PREVIEW", "gerarDMProspeccao",
  "semAcento", "classificarFocoCompra", "sinaisTicketMargem", "diasNoArProsp", "pontuarPotencialCompra", "ordenarPorPotencial", "destinoDeTextoManual", "falhaFunilEspecifica",
  "destinoParaProspecto", "anuncioAtivoConfirmado", "anuncioParaProspecto", "dedupProspectosAuto",
  "agruparAnuncios", "classificarModelo", "notaFunil",
];
const tmpFront = "/tmp/pr7-extraido.mjs";
writeFileSync(tmpFront, nomes.map(extrairFonte).join("\n") + "\nexport { " + nomes.join(", ") + " };\n");
const F = await import(tmpFront);

// ---- endpoint TS compilado com esbuild ----
function compilar(entrada, saida) {
  execSync("npx esbuild " + entrada + " --bundle --platform=node --format=esm --outfile=" + saida + " --log-level=error", { cwd: raiz, stdio: "pipe" });
}
compilar("lib/server/handlers/ad-library.ts", "/tmp/pr7-ad-library.mjs");
const { resolverTokenBiblioteca } = await import("/tmp/pr7-ad-library.mjs");

// ---- harness ----
let passou = 0, falhou = 0;
const falhas = [];
function ok(cond, nome) { if (cond) { passou++; } else { falhou++; falhas.push(nome); console.error("FALHOU: " + nome); } }
function eq(a, b, nome) { ok(JSON.stringify(a) === JSON.stringify(b), nome + " (esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a) + ")"); }
const DIA = 86400000;
const agora = Date.parse("2026-12-05T12:00:00-03:00");
const CIFRAO = "R" + "$";

// ============ 1. Estrutura da oferta ============
{
  const adA = { pagina: "Espaço Fiore", texto: "Últimas vagas desta semana! Harmonização facial com resultado natural em até 7 dias. Garanta a sua vaga, chama no WhatsApp.", titulo: "", link: "https://wa.me/5519983723024", copias: 5, primeira: "2026-10-01", ultima: "2026-11-20" };
  const estA = F.extrairEstruturaOferta(adA);
  eq(estA.gancho, "Últimas vagas desta semana!", "estrutura: gancho é a primeira frase");
  ok(estA.promessa.toLowerCase().includes("resultado"), "estrutura: promessa é a frase com a promessa");
  eq(estA.angulo, "urgencia", "estrutura: urgência detectada");
  eq(estA.cta, "garantir", "estrutura: CTA garantir detectado");
  eq(estA.destino, "whatsapp", "estrutura: destino WhatsApp");
  eq(estA.oferta, "sem valor no anúncio", "estrutura: sem valor no anúncio quando não há preço");
  const adPreco = { pagina: "Clínica X", texto: "Harmonização facial por " + CIFRAO + " 97,00. Agende sua avaliação.", link: "https://exemplo.com/pagina", copias: 3, primeira: "2026-09-01", ultima: "2026-11-15" };
  const estPreco = F.extrairEstruturaOferta(adPreco);
  eq(estPreco.oferta, "com valor", "estrutura: marca que há valor sem copiar o número");
  ok(!estPreco.gancho.includes(CIFRAO) && !estPreco.promessa.includes(CIFRAO), "estrutura: o preço nunca é copiado para a estrutura");
  eq(estPreco.cta, "agendar", "estrutura: CTA agendar detectado");
  eq(estPreco.destino, "pagina", "estrutura: destino página");
  const adB = { pagina: "Studio Bela", texto: "Mais de 500 clientes atendidas. Veja o antes e depois da nossa limpeza de pele. Saiba mais.", link: "https://linktr.ee/studiobela", copias: 4, primeira: "2026-08-01", ultima: "2026-11-01" };
  const estB = F.extrairEstruturaOferta(adB);
  eq(estB.angulo, "prova-social", "estrutura: prova social detectada");
  eq(estB.cta, "saiba-mais", "estrutura: CTA saiba mais detectado");
  eq(estB.destino, "link-curto", "estrutura: destino link curto");
  const adC = { pagina: "Dra. Paula", texto: "Cansada de esperar semanas por uma resposta? Agende sua avaliação.", link: "", copias: 1, primeira: "2026-11-01", ultima: "2026-11-01" };
  eq(F.extrairEstruturaOferta(adC).angulo, "dor", "estrutura: dor detectada");
  eq(F.extrairEstruturaOferta({ pagina: "X", texto: "", titulo: "Oferta relâmpago" }).gancho, "Oferta relâmpago", "estrutura: sem texto, o título vira o gancho");
  eq(F.destinoTipo("https://wa.me/55199"), "whatsapp", "destino: wa.me é WhatsApp");
  eq(F.destinoTipo("https://bit.ly/abc"), "link-curto", "destino: bit.ly é link curto");
  eq(F.destinoTipo("https://site.com/oferta"), "pagina", "destino: URL é página");
  eq(F.destinoTipo(""), "nao-identificado", "destino: vazio não é identificado");
}

// ============ 2. Modelar essa oferta ============
{
  const perfil = { empresa: "Espaço Fiore", nicho: "Harmonização facial", nichoTipo: "saude", cliente: "mulheres de 30 a 50 anos" };
  const est = { gancho: "Últimas vagas desta semana!", promessa: "Harmonização facial com resultado natural.", angulo: "urgencia", oferta: "sem valor no anúncio", cta: "garantir", destino: "whatsapp" };
  const mod = F.modelarOferta(est, perfil);
  eq(mod.modelo, "modelo", "modelar: marcado como modelo, não como geração personalizada");
  ok(mod.gancho.length > 0 && mod.promessa.length > 0 && mod.cta.length > 0 && mod.destino.length > 0, "modelar: todas as seções presentes");
  eq(mod.angulo, "urgencia", "modelar: mantém o ângulo da oferta original");
  ok(mod.promessa.includes("Espaço Fiore"), "modelar: promessa traz o nome da empresa");
  ok(mod.texto.includes("Espaço Fiore"), "modelar: texto pronto traz o nome da empresa");
  ok(mod.texto.includes(mod.gancho), "modelar: texto pronto começa com o gancho");
  ok(mod.texto.includes("Garanta a sua vaga"), "modelar: texto pronto traz o CTA modelado");
  eq(mod.destino, "WhatsApp direto", "modelar: destino sugerido segue o destino original");
  ok(!mod.texto.includes(CIFRAO), "modelar: nenhum preço escrito na versão modelada");
  const modDor = F.modelarOferta({ angulo: "dor", oferta: "sem valor no anúncio", cta: "agendar", destino: "pagina" }, { empresa: "Imóveis DMS", nicho: "corretor de imóveis", nichoTipo: "imob" });
  ok(modDor.gancho.startsWith("Cansado de visitar imóvel"), "modelar: gancho de dor usa a dor do nicho imobiliário");
  ok(modDor.promessa.includes("Imóveis DMS"), "modelar: imobiliária modela com a própria empresa");
  const modSemEmpresa = F.modelarOferta({ angulo: "oferta-direta", oferta: "gratuita", cta: "saiba-mais", destino: "nao-identificado" }, {});
  ok(modSemEmpresa.empresa === "sua empresa", "modelar: sem empresa, usa placeholder genérico");
  eq(modSemEmpresa.oferta, "Condição de entrada gratuita", "modelar: oferta gratuita vira condição de entrada");
  ok(!modSemEmpresa.texto.includes(CIFRAO), "modelar: sem empresa, nenhum preço no texto");
}

// ============ 3. Roteiros de abordagem por nicho ============
{
  // Sub-nicho vale mais que o tipo.
  eq(F.roteiroNicho("Advocacia trabalhista").origem, "subnicho", "roteiro: trabalhista é sub-nicho");
  eq(F.roteiroNicho("Advocacia previdenciária").origem, "subnicho", "roteiro: previdenciária é sub-nicho");
  ok(F.roteiroNicho("Advocacia trabalhista").dor.includes("demitido"), "roteiro: trabalhista fala de demissão");
  ok(F.roteiroNicho("Advocacia previdenciária").dor.includes("aposentadoria"), "roteiro: previdenciária fala de aposentadoria");
  ok(F.roteiroNicho("Advocacia trabalhista").dor !== F.roteiroNicho("Advocacia previdenciária").dor, "roteiro: trabalhista e previdenciária têm dores diferentes");
  ok(F.roteiroNicho("Dentista / implantes").dor.includes("implante"), "roteiro: dentista fala de implante");
  ok(F.roteiroNicho("Harmonização facial").dor.includes("antes e depois"), "roteiro: harmonização fala de antes e depois");
  ok(F.roteiroNicho("Dentista / implantes").dor !== F.roteiroNicho("Harmonização facial").dor, "roteiro: dentista e harmonização têm dores diferentes");
  ok(F.roteiroNicho("Estética automotiva").dor.includes("automotiva"), "roteiro: estética automotiva não cai no roteiro de estética");
  ok(F.roteiroNicho("Móveis planejados").dor.includes("projeto"), "roteiro: móveis planejados fala de projeto");
  ok(F.roteiroNicho("Escola de idiomas").dor.includes("matricular"), "roteiro: escola fala de matrícula");
  ok(F.roteiroNicho("Restaurante / delivery").dor.includes("cardápio"), "roteiro: restaurante fala de cardápio");
  ok(F.roteiroNicho("Pet shop").dor.includes("pet"), "roteiro: pet shop fala do pet");
  // Tipo genérico quando não há sub-nicho.
  eq(F.roteiroNicho("Estética").origem, "tipo", "roteiro: estética genérica usa o roteiro do tipo");
  ok(F.roteiroNicho("Estética").dor.includes("tratamento"), "roteiro: estética fala de tratamento");
  ok(F.roteiroNicho("Imobiliária").dor.includes("imóvel"), "roteiro: imobiliária fala de imóvel");
  ok(F.roteiroNicho("").dor.length > 0 && F.roteiroNicho("").detalhe.length > 0, "roteiro: sem nicho, cai no roteiro genérico");
  eq(F.ROTEIROS_PREVIEW.length, 14, "roteiro: 14 nichos na lista de preview");
  ok(F.ROTEIROS_PREVIEW.includes("Advocacia trabalhista") && F.ROTEIROS_PREVIEW.includes("Advocacia previdenciária"), "roteiro: preview tem as duas advocacias");
}

// ============ 4. DM com roteiro por nicho e regra condicional ============
{
  const base = { nome: "Dra. Claudia", tipo: "pessoa", nicho: "Harmonização facial", cidade: "Indaiatuba", insta: "draclaudia", destino: "whatsapp", leitura: "indefinido", temEquipe: false, destaque: "" };
  const dm = F.gerarDMProspeccao(base, "Clínica Médica / Saúde & Estética");
  ok(dm.includes("Olá, Dra. Claudia, tudo bem?"), "dm: saudação com o nome");
  ok(dm.includes("Vi seu anúncio rodando"), "dm: viu o anúncio na região");
  ok(dm.includes("tomei a liberdade de analisar"), "dm: tomou a liberdade de analisar");
  ok(dm.includes("Parabéns pelo posicionamento e pela trajetória"), "dm: elogio ao posicionamento e à trajetória");
  ok(dm.includes("Se fizer sentido, podemos colocar isso em prática ainda essa semana. Vamos conversar?"), "dm: convite final da casa");
  ok(dm.includes("antes e depois"), "dm: harmonização usa o roteiro do nicho");
  // Regra condicional: turbinado migra, gerenciador nunca migra, indefinido é neutro.
  const turb = F.gerarDMProspeccao({ ...base, leitura: "turbinado" }, "");
  ok(turb.includes("gerenciador de anúncios"), "dm turbinado: sugere migrar para o gerenciador");
  const ger = F.gerarDMProspeccao({ ...base, leitura: "gerenciador" }, "");
  ok(!ger.includes("gerenciador"), "dm gerenciador: não fala em migrar nem em gerenciador");
  ok(!ger.includes("migrar"), "dm gerenciador: não fala em migrar");
  const ind = F.gerarDMProspeccao({ ...base, leitura: "indefinido" }, "");
  ok(!ind.includes("gerenciador"), "dm indefinido: versão neutra, sem gerenciador");
  // CRM só com equipe.
  ok(!dm.includes("CRM integrado"), "dm: sem equipe, não fala de CRM");
  ok(F.gerarDMProspeccao({ ...base, temEquipe: true }, "").includes("CRM integrado"), "dm: com equipe, fala de CRM integrado");
  // Nicho do usuário como padrão quando o prospecto não tem nicho.
  const semNicho = F.gerarDMProspeccao({ ...base, nicho: "" }, "Advocacia trabalhista");
  ok(semNicho.includes("demitido"), "dm: sem nicho no prospecto, usa o roteiro do nicho do usuário");
  // Trabalhista e previdenciária geram mensagens diferentes.
  const dmTrab = F.gerarDMProspeccao({ ...base, nome: "Teixeira", nicho: "Advocacia trabalhista" }, "");
  const dmPrev = F.gerarDMProspeccao({ ...base, nome: "Teixeira", nicho: "Advocacia previdenciária" }, "");
  ok(dmTrab !== dmPrev, "dm: trabalhista e previdenciária geram mensagens diferentes");
  // Empresa usa saudação de equipe.
  ok(F.gerarDMProspeccao({ ...base, tipo: "empresa", nome: "Channel" }, "").startsWith("Olá, equipe Channel, tudo bem?"), "dm: empresa usa saudação de equipe");
}

// ============ 5. Busca automática: só anunciantes reais, nada inventado ============
{
  // Ativo confirmado: última cópia recente (até 90 dias).
  eq(F.anuncioAtivoConfirmado({ ultima: "2026-11-20" }, agora), true, "auto: última cópia há 15 dias, ativo confirmado");
  eq(F.anuncioAtivoConfirmado({ ultima: "2026-09-06T12:00:00-03:00" }, agora), true, "auto: última cópia há exatamente 90 dias, ainda confirmado");
  eq(F.anuncioAtivoConfirmado({ ultima: "2026-08-01" }, agora), false, "auto: última cópia há 126 dias, não confirmado");
  eq(F.anuncioAtivoConfirmado({ ultima: null }, agora), false, "auto: sem data, não confirmado");
  eq(F.anuncioAtivoConfirmado({}, agora), false, "auto: sem última cópia, não confirmado");
  // Anúncio vira prospecto com auditoria e mensagem pronta.
  const g = { pagina: "Espaço Fiore", texto: "Harmonização facial com resultado natural.", link: "https://wa.me/5519983723024", copias: 5, primeira: "2026-10-01", ultima: "2026-11-20", rotulo: "forte" };
  const p = F.anuncioParaProspecto(g, "Harmonização facial", "Indaiatuba", agora);
  eq(p.nome, "Espaço Fiore", "auto: nome é o anunciante real");
  eq(p.tipo, "empresa", "auto: prospecto é empresa");
  eq(p.nicho, "Harmonização facial", "auto: nicho é o buscado");
  eq(p.cidade, "Indaiatuba", "auto: cidade é a região buscada");
  eq(p.destino, "whatsapp", "auto: destino WhatsApp do link");
  eq(p.leitura, "indefinido", "auto: leitura indefinida, não dá para saber de fora");
  eq(p.status, "novo", "auto: status novo");
  eq(p.ativoConfirmado, true, "auto: ativo confirmado com cópia recente");
  eq(p.copias, 5, "auto: cópias guardadas com o prospecto");
  // Sem anúncio, não há prospecto: nada é inventado.
  eq(F.anuncioParaProspecto({ pagina: "   ", texto: "", link: "" }, "Estética", "Indaiatuba", agora).nome, "", "auto: sem anunciante, sem nome, sem prospecto");
  // Deduplicação: mesmo anunciante duas vezes e já na lista não entram.
  const lista = [{ nome: "Espaço Fiore" }, { nome: "Studio Bela" }];
  const novos = [
    { nome: "Espaço Fiore", copias: 5 },
    { nome: "espaço fiore", copias: 3 },
    { nome: "Dra. Paula", copias: 2 },
    { nome: "", copias: 1 },
    { nome: "Dra. Paula", copias: 4 },
  ];
  eq(F.dedupProspectosAuto(novos, lista).map(x => x.nome), ["Dra. Paula"], "auto: dedup tira quem já está na lista e repete o mesmo nome");
  eq(F.dedupProspectosAuto([], lista), [], "auto: busca vazia, lista vazia");
  // Agrupar anúncios: mesma página e texto viram um modelo só, o forte primeiro.
  const ads = [
    { pagina: "Espaço Fiore", texto: "Harmonização facial com resultado natural.", inicio: "2026-10-01" },
    { pagina: "Espaço Fiore", texto: "Harmonização facial com resultado natural.", inicio: "2026-11-20" },
    { pagina: "Espaço Fiore", texto: "Harmonização facial com resultado natural.", inicio: "2026-09-15" },
    { pagina: "Dra. Paula", texto: "Implante dentário.", inicio: "2026-11-01" },
  ];
  const grupos = F.agruparAnuncios(ads);
  eq(grupos.length, 2, "auto: 4 anúncios viram 2 modelos agrupados");
  eq(grupos[0].pagina, "Espaço Fiore", "auto: o modelo com 3 cópias vem primeiro");
  eq(grupos[0].copias, 3, "auto: 3 cópias agrupadas");
  // Fim a fim: agrupar, converter, dedup, mensagem pronta com roteiro.
  const fim = F.dedupProspectosAuto(grupos.map(x => F.anuncioParaProspecto(x, "Harmonização facial", "Indaiatuba", agora)), []);
  eq(fim.length, 2, "auto: fim a fim, 2 prospectos reais");
  const dmFim = F.gerarDMProspeccao({ ...fim[0], destaque: "" }, "");
  ok(dmFim.includes("Espaço Fiore") || dmFim.includes("equipe Espaço Fiore"), "auto: fim a fim, mensagem pronta com o nome do anunciante");
  ok(dmFim.includes("antes e depois") || dmFim.includes("tratamento"), "auto: fim a fim, mensagem usa o roteiro do nicho");
}

// ============ 6. Isolamento por login ============
{
  const a = "ana@empresa.com", b = "bruno@outra.com";
  ok(F.chaveOfertasModeladas(a) !== F.chaveOfertasModeladas(b), "isolamento: chave de ofertas modeladas difere por login");
  ok(F.chaveBibliotecaSalvos(a) !== F.chaveBibliotecaSalvos(b), "isolamento: chave de salvos difere por login");
  ok(F.chaveProspectos(a) !== F.chaveProspectos(b), "isolamento: chave de prospectos difere por login");
  mem.set(F.chaveOfertasModeladas(a), JSON.stringify([{ texto: "oferta da Ana", empresa: "Ana Estética" }]));
  eq(F.lerLSJsonComMigracao(F.chaveOfertasModeladas(b), "elite_ofertas_modeladas", []).length, 0, "isolamento: login B não vê oferta modelada do login A");
  eq(F.lerLSJsonComMigracao(F.chaveOfertasModeladas(a), "elite_ofertas_modeladas", []).length, 1, "isolamento: login A vê a própria oferta modelada");
  // Modelos salvos seguem a trava de nicho (dois logins, nichos diferentes).
  const perfilA = { nicho: "Clínica Médica / Saúde & Estética", nichoTipo: "saude" };
  const perfilB = { nicho: "Prestação de Serviços B2B", nichoTipo: "servicos" };
  const salvos = [
    { pagina: "Espaço Fiore", nicho: "harmonização facial" },
    { pagina: "Teixeira", nicho: "advocacia" },
    { pagina: "Legado sem nicho", nicho: "" },
  ];
  eq(salvos.filter(g => F.nichoPertence(g.nicho, perfilA)).map(g => g.pagina), ["Espaço Fiore", "Legado sem nicho"], "isolamento: salvos do login A");
  eq(salvos.filter(g => F.nichoPertence(g.nicho, perfilB)).map(g => g.pagina), ["Teixeira", "Legado sem nicho"], "isolamento: salvos do login B");
}

// ============ 7. API: só a chave centralizada; sem ela, mensagem honesta ============
{
  eq(resolverTokenBiblioteca("env-token"), { token: "env-token", origem: "centralizada" }, "api: vale a chave centralizada do servidor");
  eq(resolverTokenBiblioteca(""), { token: "", origem: "nenhuma" }, "api: sem chave centralizada, origem nenhuma");
  eq(resolverTokenBiblioteca(null), { token: "", origem: "nenhuma" }, "api: null também é nenhuma");
  eq(resolverTokenBiblioteca("   "), { token: "", origem: "nenhuma" }, "api: só espaço não é chave");
  ok(!adLibraryTs.includes('origem: "usuario"'), "api: não existe mais origem de usuário");
  ok(!adLibraryTs.includes("req.body?.token"), "api: o endpoint não lê token do corpo");
  ok(adLibraryTs.includes("a busca ao vivo está a caminho"), "api: mensagem honesta quando o token não está configurado");
  ok(adLibraryTs.includes("use o modo manual"), "api: sem token, a mensagem aponta o modo manual");
}

// ============ 8. Interface: sem campo de chave; com as funções novas ============
{
  ok(!html.includes("Chave própria da Meta"), "ui: sem campo de chave própria da Meta");
  ok(!html.includes("token: token.trim()"), "ui: a busca não envia token do usuário");
  ok(!html.includes("Para o dono do sistema: crie o aplicativo"), "ui: sem nota do dono na tela do usuário");
  ok(!html.includes("chaveMetaToken"), "ui: sem referência à chave por login no código");
  ok(html.includes("Buscar clientes automaticamente"), "ui: busca automática de clientes presente");
  ok(html.includes("Adicionar manualmente"), "ui: adição manual continua como alternativa");
  ok(html.includes("Anúncio ativo confirmado"), "ui: selo de anúncio ativo confirmado presente");
  ok(html.includes("Atividade não confirmada"), "ui: marca de atividade não confirmada presente");
  ok(html.includes("Modelar essa oferta"), "ui: botão Modelar essa oferta presente");
  ok(html.includes("Estrutura da oferta"), "ui: estrutura da oferta presente");
  ok(html.includes("Roteiro por nicho"), "ui: roteiro por nicho presente");
  ok(html.includes("Modelo · revise antes de usar"), "ui: oferta modelada marcada como modelo");
  ok(html.includes("Edite a mensagem antes de copiar"), "ui: mensagem editável antes de enviar");
  ok(html.includes("2026.12.06.3500"), "ui: versão 2026.12.06.3500");
  ok(html.includes("{ id: 27,"), "ui: Novidades id 27 presente");
  ok(!html.includes("Viver de IA"), "ui: zero Viver de IA");
}

// ---- resultado ----
console.log("\nPR 7: " + passou + " testes passaram, " + falhou + " falharam.");
if (falhou) { console.log("Falhas: " + falhas.join(" | ")); process.exit(1); }
console.log("Tudo certo.");
