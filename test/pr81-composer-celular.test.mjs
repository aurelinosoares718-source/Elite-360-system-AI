// PR81: conversa confortável no celular (2026-12-08 13:52, vídeo do
// iPhone do Neto). A linha de escrita estava espremida: Anexar e Foto
// quebrando no meio da palavra, campo virado faixinha e Enviar cortado.
// Correção: campo em largura cheia com altura confortável que cresce,
// UM botão Anexar que abre as opções do aparelho (galeria, câmera ou
// arquivo), Enviar inteiro e cabeçalho que quebra entre botões.
import assert from "node:assert";
import fs from "node:fs";

const fonte = fs.readFileSync(new URL("../app-fonte.jsx", import.meta.url), "utf8");
const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const bundle = fs.readFileSync(new URL("../elite-app-7900.js", import.meta.url), "utf8");

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// Recorte do composer da conversa (entre o campo e a dica).
const ini = fonte.indexOf('<div className="mt-3 min-w-0">');
assert.ok(ini > 0, "composer da conversa presente");
const fim = fonte.indexOf("Enter envia, Shift + Enter quebra a linha.", ini);
const comp = fonte.slice(ini, fim);

// 1) Campo aberto e visível: 3 linhas, altura mínima confortável, cresce.
ok(comp.includes("rows={3}"), "campo nasce com 3 linhas");
ok(comp.includes("minHeight: 84"), "campo com altura mínima de 84px");
ok(fonte.includes("el.style.height = Math.min(total, 280)"), "campo cresce com o texto (CampoLongo)");

// 2) Um Anexar só, abrindo as opções do aparelho.
ok((comp.match(/>Anexar</g) || []).length === 1, "um único botão Anexar no composer");
ok(comp.includes('accept="image/*,video/*,audio/*'), "Anexar aceita foto, vídeo, áudio e arquivo (folha do aparelho)");
ok(!comp.includes('capture="environment"'), "sem botão Foto separado forçando a câmera");
ok(!comp.includes('title="Tirar foto com a câmera"'), "rótulo Foto separado removido");
ok(comp.includes("Anexar abre as opções do aparelho"), "dica explica as opções do Anexar");

// 3) Enviar inteiro e visível; nada espremido.
ok(comp.includes("min-w-[96px]"), "Enviar com largura mínima garantida");
ok(comp.includes("flex flex-wrap items-center gap-2"), "linha de ações quebra entre botões em vez de espremer");
ok(comp.includes('className="mt-3 min-w-0"'), "composer sem largura forçada que corta a tela");
ok(comp.includes("inline-flex min-h-[44px] shrink-0"), "Anexar com alvo de toque de 44px sem encolher");

// 4) Cabeçalho da conversa quebra entre botões, sem cortar o Limpar.
ok(fonte.includes("ml-auto flex flex-wrap items-center justify-end gap-2"), "botões do cabeçalho quebram entre si");
ok(fonte.includes("shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5"), "botões do cabeçalho sem quebra de palavra");

// 5) Versão 7400 coerente: shell, SW, pacote e Novidade 88 simples.
ok(index.includes('content="2026.12.08.7900"'), "shell na 7400");
ok(index.includes("/elite-app-7900.js"), "shell carrega o pacote 7400");
ok(sw.includes('const CACHE_ATUAL = "elite360-app-7900"'), "cache do SW na 7400");
ok(sw.includes("/elite-app-7900.js"), "precache do pacote 7400");
ok(bundle.includes("Conversa confortável no celular"), "pacote 7400 com a Novidade 88");
ok(bundle.includes("image/*,video/*"), "pacote 7400 com o Anexar único");
const nov = fonte.slice(fonte.indexOf("id: 88"), fonte.indexOf("id: 87"));
ok(!/\b(token|webhook|cache|deploy|API)\b/i.test(nov), "Novidade 88 sem jargão");
ok(index.includes("overflow-x:hidden"), "shell sem rolagem lateral que corta botões");

console.log("pr81-composer-celular: " + n + " asserções verdes");
