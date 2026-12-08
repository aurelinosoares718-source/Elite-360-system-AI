// PR89 (8300): logo oficial nova em tudo (E dourado no anel aberto com
// o ponto da meta no topo). Simbolo quadrado: favicon, icone do app,
// cabecalho, criar nova senha e relatorios. Horizontal: login e
// abertura. /api/icone serve o simbolo novo e formato=og devolve a
// imagem de compartilhamento 1200x630. Estrutura e visual apenas.
import { readFileSync } from "node:fs";

let falhas = 0;
const ok = (c, m) => { if (!c) { falhas++; console.log("FALHOU:", m); } else console.log("ok:", m); };

const fonte = readFileSync("app-fonte.jsx", "utf8");
const html = readFileSync("index.html", "utf8");
const svg = readFileSync("icon.svg", "utf8");
const manifest = readFileSync("manifest.webmanifest", "utf8");
const icone = readFileSync("lib/server/handlers/icone.ts", "utf8");
const design = readFileSync("DESIGN.md", "utf8");

// ---------- Consts da marca ----------
ok(fonte.includes("const LOGO_SIMBOLO = ICON192;"), "simbolo ligado ao icone 192");
ok(/const LOGO_HORIZONTAL = "data:image\/png;base64,iVBOR/.test(fonte), "horizontal embutida na fonte");
const m192 = fonte.match(/const ICON192 = "data:image\/png;base64,([^"]+)"/);
const m512 = fonte.match(/const ICON512 = "data:image\/png;base64,([^"]+)"/);
ok(!!m192 && Buffer.from(m192[1], "base64").readUInt32BE(16) === 192, "ICON192 e PNG de 192px");
ok(!!m512 && Buffer.from(m512[1], "base64").readUInt32BE(16) === 512, "ICON512 e PNG de 512px");

// ---------- Onde a logo aparece ----------
ok(fonte.includes('<img src={LOGO_HORIZONTAL} alt="Elite 360 System AI" className="mx-auto mb-2 w-[240px] max-w-full" />'), "login com a logo horizontal");
ok(fonte.includes('<img src={LOGO_SIMBOLO} alt="Elite 360 System AI" className="mx-auto mb-2 h-16 w-16" />'), "criar nova senha com o simbolo");
ok(fonte.includes('<img src={LOGO_SIMBOLO} alt="" className="h-8 w-8" /><span className="text-[#D6BB6C]">ELITE 360 SYSTEM AI</span>'), "cabecalho com o simbolo");
ok(fonte.includes('<img src={LOGO_SIMBOLO} alt="" className="h-10 w-10" />'), "relatorio na tela com o simbolo");
ok(fonte.includes('<img src={LOGO_SIMBOLO} alt="" style={{ width: "44px", height: "44px" }} />'), "relatorio impresso com o simbolo");
ok(!fonte.includes("O ícone E-AI"), "passos de instalacao sem o nome do icone antigo");
ok(fonte.includes("o anel dourado com o ponto da meta, aparece na sua tela inicial"), "passos citam o icone novo");

// ---------- Shell, favicon e abertura ----------
const fav = html.match(/<link rel="icon" type="image\/png" href="data:image\/png;base64,([^"]+)">/);
const touch = html.match(/<link rel="apple-touch-icon" href="data:image\/png;base64,([^"]+)">/);
ok(!!fav && Buffer.from(fav[1], "base64").readUInt32BE(16) === 32, "favicon PNG de 32px");
ok(!!touch && Buffer.from(touch[1], "base64").readUInt32BE(16) === 180, "apple-touch-icon PNG de 180px");
ok(html.includes('id="elite-boot"') && /<img src="data:image\/png;base64,iVBOR[^"]+" alt="Elite 360 System AI" style="width:240px/.test(html), "abertura com a logo horizontal");
ok(html.includes('content="2026.12.08.8300"'), "versao 8300 no shell");

// ---------- icon.svg, manifesto e /api/icone ----------
ok(svg.includes('stroke="#D6BB6C"') && svg.includes("<circle") && svg.includes('fill="#000000"'), "icon.svg com anel, ponto e preto puro");
ok(manifest.includes('"background_color":"#000000"') && manifest.includes('"theme_color":"#000000"'), "manifesto em preto puro");
ok(icone.includes('param(req, "formato") === "og"') && icone.includes("OG_PNG_BASE64"), "/api/icone com formato og");
const og = icone.match(/const OG_PNG_BASE64 =\n"([^"]+)"/);
ok(!!og && Buffer.from(og[1], "base64").readUInt32BE(16) === 1200, "og comeca em 1200px de largura");

// ---------- Novidade e registro ----------
ok(fonte.includes('{ id: 98, v: "2026.12.08.8300", t: "Nova marca do Elite 360"'), "novidade 98 da nova marca");
ok(design.includes("## Logo oficial (8300)"), "DESIGN.md registra a logo oficial");

console.log(falhas === 0 ? "PR89 OK" : `PR89 ${falhas} falhas`);
process.exit(falhas === 0 ? 0 : 1);
