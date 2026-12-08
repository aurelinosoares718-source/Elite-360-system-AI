/**
 * POST /api/voz-fala — a voz única do sistema (7400).
 * Gera a fala com a voz brasileira travada do sistema (motor aberto no
 * servidor, gratuito e sem limite) e devolve o áudio em base64.
 * Função separada de propósito: o motor de voz pesa e não pode entrar
 * no pacote das outras rotas. Sem cota de IA: ouvir não gasta o plano.
 * Se o motor não responder, devolve { navegador: true } e o front usa
 * a voz do aparelho como emergência, nunca o silêncio.
 */
import { usuarioDaSessao, usuarioDaSessaoLocal } from "../lib/server/auth";
import { cors, type Req, type Res } from "../lib/server/http";
import { gerarFalaSistema, VOZ_SISTEMA } from "../lib/server/voz-kokoro";
import { estiloVozPorId } from "../lib/server/tts";

export const config = { maxDuration: 60 };

export default async function handler(req: Req, res: Res) {
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  try {
    const u = usuarioDaSessaoLocal(req) || (await usuarioDaSessao(req));
    if (!u) return res.status(401).json({ error: "sessão inválida" });
    const estilo = estiloVozPorId(req.body?.estilo);
    const texto = String(req.body?.texto || "").trim();
    if (texto.length < 2) return res.status(400).json({ error: "escreva ou dite o texto que você quer ouvir" });
    if (texto.length > 700) return res.status(400).json({ error: "texto grande demais para uma fala só: ouça em partes menores." });
    const fala = await gerarFalaSistema(texto, estilo.id);
    if (!fala) {
      return res.status(200).json({
        ok: true,
        navegador: true,
        provedor: "navegador",
        estilo: estilo.id,
        tom: estilo.tom,
        ritmo: estilo.ritmo,
        custoUSD: 0,
        aviso: "A voz do sistema não respondeu agora: quem fala é a voz mais natural do seu aparelho, sem silêncio.",
      });
    }
    return res.status(200).json({
      ok: true,
      navegador: false,
      provedor: "sistema",
      nomeProvedor: VOZ_SISTEMA.nome,
      estilo: estilo.id,
      audioBase64: fala.audioBase64,
      audioUrl: "",
      mime: fala.mime,
      custoUSD: 0,
      caracteres: fala.caracteres,
    });
  } catch {
    return res.status(200).json({
      ok: true,
      navegador: true,
      provedor: "navegador",
      estilo: "natural",
      custoUSD: 0,
      aviso: "A voz do sistema não respondeu agora: quem fala é a voz mais natural do seu aparelho, sem silêncio.",
    });
  }
}
