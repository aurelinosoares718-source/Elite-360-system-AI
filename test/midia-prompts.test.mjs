// Mídia: prompts estruturados e custo declarado (verificação 2026-12-06).
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

let passaram = 0, falharam = 0;
function ok(cond, nome) { if (cond) { passaram++; } else { falharam++; console.log("FALHOU:", nome); } }
function eq(a, b, nome) { ok(JSON.stringify(a) === JSON.stringify(b), nome + " (veio " + JSON.stringify(a) + ")"); }

// Compila o handler fal.ts para exercitar as funções puras reais.
execSync("npx tsc lib/server/handlers/fal.ts --module nodenext --target es2022 --outDir /tmp/midia-test-build --skipLibCheck", { stdio: "pipe" });
const fal = await import("/tmp/midia-test-build/handlers/fal.js");

// Prompt de imagem: estrutura completa, pedido inteiro, travas.
{
  const p = fal.montarPromptArte("pote de creme facial sobre bancada de mármore", "Estética", "Clínica Sorriso", "#C5AD72, #0A0A0A");
  ok(p.includes("pote de creme facial sobre bancada de mármore"), "imagem: pedido do usuário inteiro");
  ok(p.includes("Estética") && p.includes("Clínica Sorriso"), "imagem: nicho e empresa");
  ok(p.includes("Composition:") && p.includes("negative space"), "imagem: composição com espaço para o título");
  ok(p.includes("Lighting:"), "imagem: direção de luz");
  ok(p.includes("#C5AD72"), "imagem: paleta da marca entra no prompt");
  ok(p.toLowerCase().includes("no text") && p.toLowerCase().includes("no watermark"), "imagem: travas de texto e marca d'água");
  ok(!p.includes("Elite 360"), "imagem: nunca a marca do sistema");
  const semPaleta = fal.montarPromptArte("mesa posta de restaurante", "Restaurante", "Sabor & Arte");
  ok(!semPaleta.includes("Brand palette"), "imagem: sem paleta salva, sem linha de paleta");
}

// Prompt de vídeo: direção de câmera, som e fala; campos do corpo intactos.
{
  const v = fal.montarCorpoVideoH3("dona da clínica acena e diz: bem-vinda", "", "stories", "5", "Estética", "Clínica Sorriso");
  ok(String(v.corpo.prompt).includes("dona da clínica acena"), "vídeo: pedido inteiro");
  ok(String(v.corpo.prompt).includes("câmera estável"), "vídeo: direção de câmera");
  ok(String(v.corpo.prompt).includes("som ambiente"), "vídeo: direção de som");
  ok(String(v.corpo.prompt).includes("entre aspas"), "vídeo: fala sincronizada declarada");
  eq(v.modelo, "minimax/h3-max/text-to-video", "vídeo: modelo texto para vídeo");
  eq(v.corpo.aspect_ratio, "9:16", "vídeo: stories vertical");
  ok(!String(v.corpo.prompt).includes("Elite 360"), "vídeo: nunca a marca do sistema");
}

// Custo estimado declarado (valores públicos do provedor, 2026-12-06).
{
  eq(fal.custoEstimadoMidia("imagem").custoUSD, 0.003, "custo: imagem FLUX schnell");
  eq(fal.custoEstimadoMidia("video", "5").custoUSD, 0.4, "custo: vídeo de 5s");
  eq(fal.custoEstimadoMidia("video", "10").custoUSD, 0.8, "custo: vídeo de 10s");
  ok(fal.custoEstimadoMidia("video", "5").detalhe.includes("estimativa do provedor"), "custo: detalhe declara estimativa do provedor");
}

// Tela: custo declarado antes de gerar e paleta enviada.
{
  const html = readFileSync("index.html", "utf8") + "\n" + readFileSync("app-fonte.jsx", "utf8"); // 5500: fonte do app fora do index
  ok(html.includes('content="2026.12.06.5600"'), "versão 2026.12.06.4100");
  ok(html.includes("US$ 0,003 por imagem"), "tela: custo da imagem declarado");
  ok(html.includes("US$ 0,40 no vídeo de 5 segundos"), "tela: custo do vídeo declarado");
  ok(html.includes("paleta: ((d.marca || {}).cores || []).join"), "tela: paleta da marca vai no pedido");
  ok(html.includes("{ id: 40,"), "novidades: id 40 presente");
}

console.log("\nMídia prompts: " + passaram + " passaram, " + falharam + " falharam.");
process.exit(falharam ? 1 : 0);
