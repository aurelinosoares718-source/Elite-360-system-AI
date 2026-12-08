# DESIGN.md — Sistema visual do Elite 360 System AI

Este documento é o alvo visual de toda tela nova ou revisada do Elite 360.
Antes de desenhar uma tela, confira aqui os tokens, os componentes e as
regras. Se uma tela precisar fugir deste sistema, a fuga precisa de um
motivo escrito na revisão, nunca de gosto solto.

Identidade: preto profundo com dourado contido. Governança e vendas com
presença de alto padrão, sem enfeite que atrapalhe a leitura no celular.

## 1. Tokens

### Cor

| Token | Valor | Uso |
| --- | --- | --- |
| `--elite-bg` | `#000000` | fundo da tela (preto puro) |
| `--elite-surface` | `#050505` | cartão principal |
| `--elite-surface-2` | `#0d0d0d` | cartão interno, campo |
| `--elite-line` | `#26262a` | borda neutra |
| `--elite-gold` | `#D6BB6C` | dourado rico da marca: ação principal, foco, destaque |
| `--elite-gold-2` | `#DAC16D` | dourado claro: topo do gradiente metálico, título de bloco |
| `--elite-gold-deep` | `#C9A959` | dourado fechado: base do gradiente metálico, detalhe discreto |
| `--elite-text` | `#f4f4f5` | texto principal |
| `--elite-muted` | `#a1a1aa` | texto de apoio |
| `--elite-ok` | `#34d399` | confirmação, feito, ligado/ativo |
| `--elite-warn` | `#f59e0b` | atenção, quente |
| `--elite-danger` | `#f87171` | desligado, vencido, erro, esfriando |

Regras de cor:

- Identidade (8000, referência do @netoestrategia e pesquisa de
  conversão de 2026-12-08): preto puro com dourado rico #D6BB6C e
  gradiente metálico sutil (#DAC16D para #C9A959) em títulos-chave,
  réguas, molduras finas e destaques. Os concorrentes que convertem
  são claros e corporativos; preto com dourado metálico diferencia o
  Elite 360 em print, anúncio e demonstração e sustenta o nível de
  governança premium. O dourado apagado #C5AD72 foi aposentado.
- Traço dourado acima do título de seção (`.elite-titulo-secao`),
  régua dourada (`.elite-regua-ouro`), texto com gradiente metálico
  só em rótulo-chave (`.elite-ouro-texto`) e moldura fina dourada nos
  cartões de destaque (`.elite-moldura-ouro`).
- Dourado é acento, não fundo de tela inteira. Uma ação principal dourada
  por bloco; o resto é neutro. Texto corrido e números sempre brancos:
  dourado só em destaque, para a leitura nunca cansar.
- Verde fechado confirma e marca ligado/ativo. Vermelho fechado marca desligado e alerta de verdade (vencido, erro). Neon não entra: o destaque vem da hierarquia dos números (branco com dourado) e do movimento, não da saturação.
  Amarelo marca quente e atenção.
- Nunca usar cor como único sinal: todo estado tem texto junto (ex.:
  "esfriando", "aguardando você", "vencida").

### Tipografia

- Fonte: Inter, com reserva do sistema (`system-ui`, `-apple-system`,
  `Segoe UI`, Roboto). Nada de fonte nova sem necessidade: peso no celular
  é critério de aceite.
- Escala: título de tela 18–20px extrabold; título de bloco 14–15px
  extrabold; corpo 13–14px; apoio 11–12px; selo 10px extrabold em caixa
  alta com respiro de letra.
- Altura de linha: 1.6 no corpo, 1.7 em texto longo de seção.
- Número que manda na tela (governança do dia) é grande: 30–36px
  extrabold, sempre no topo.

### Espaçamento e forma

- Grade de 4px: respiros de 4, 8, 12, 16, 20, 24.
- Raio: campo e botão 10px; cartão 14px; bloco grande 18px; selo 999px.
- Sombra: cartão elevado usa `0 10px 30px rgba(0,0,0,.45)` com um fio de
  luz dourada no topo (`inset 0 1px 0 rgba(197,173,114,.12)`). Sombra não
  é decoração: ela separa o bloco que pede decisão do fundo.
- Largura: conteúdo respira até 900px no desktop; no celular, margem
  lateral de 16px e nada encostado na borda.

## 2. Componentes

### Botão

- Altura mínima de toque: 44px. Botão pequeno de cartão: 36px no mínimo,
  com área de toque generosa ao redor.
- Principal: fundo dourado, texto preto extrabold. Um por bloco.
- Secundário: borda neutra, texto claro. Perigo: borda vermelha suave,
  texto vermelho claro, nunca fundo vermelho cheio.
- Estado de toque: encolhe 3% e clareia por 120ms. Estado de foco:
  contorno dourado de 2px com respiro de 2px. Desabilitado: opacidade
  reduzida e cursor de espera, sem sumir da tela.
- Rótulo é verbo no infinitivo ou imperativo curto: "Fazer", "Ajustar",
  "Registrar contato", "Converter venda". Nunca "OK" ou "Clique aqui".

### Cartão

- Cartão de decisão (aprovação, lead): título, sinal de estado em uma
  frase, o que vai acontecer, prévia exata quando houver, e a ação em um
  toque. Quem lê precisa decidir sem abrir outra tela.
- Cartão de número: número grande, nome do número em uma frase, e o que
  fazer com ele em uma linha.
- Lista: linha inteira tocável, título à esquerda, sinal ou valor à
  direita, separação por borda fina. Nada de linha só com ícone.

### Selo de estado (sinal)

- Uma frase curta, sempre visível no cartão: "respondeu há 2h",
  "aguardando você", "esfriando", "aguardando pagamento", "chegou hoje".
- O sinal nasce de dado real (última resposta, prazo vencido, tempo sem
  contato). Sem dado, o sinal diz o que falta registrar, nunca inventa.

### Estado vazio

- Título curto que diz o estado ("Tudo decidido"), uma frase do que
  acontece quando algo chegar, e o próximo passo quando existir.
- Ilustração leve em SVG original (órbita dourada), sempre com reserva
  estática: sem movimento, o desenho continua legível.
- Estado vazio nunca é beco sem saída: ou explica, ou oferece a ação.

### Confirmação

- Aprovar mostra a confirmação no próprio cartão: círculo dourado com
  marca de feito desenhada em 450ms e o texto "Feito". Com movimento
  reduzido, a marca aparece pronta, sem desenho animado.
- Confirmação não bloqueia: a ação já aconteceu; o sinal visual só
  confirma. Nada de janela modal para dizer que deu certo.

### Carregamento

- Espera curta: três pontos dourados pulsando com o texto do que está
  acontecendo ("Escrevendo..."). Espera de bloco: brilho suave sobre o
  espaço do conteúdo, no formato do que vai chegar.
- Com movimento reduzido: pontos e brilho param; o texto continua
  dizendo o que está acontecendo. Espera sem texto é proibida.

### Escrita confortável

- Campo de texto longo cresce com o conteúdo até 280px, para a pessoa
  revisar tudo o que escreveu sem rolar dentro de caixinha apertada.
- Todo campo de escrita tem o botão Ampliar, que abre um editor grande
  com área ampla, contador de caracteres e palavras, e os botões Usar
  este texto e Cancelar. Cancelar não altera o campo; confirmar devolve
  o texto ao campo. Esc e toque fora cancelam.
- A conversa com o sistema tem o campo em largura cheia; Anexar, Foto,
  ditar e Enviar ficam na linha de ações abaixo, sem apertar a escrita.
- Rótulo e botão nunca quebram no meio da palavra: a quebra é entre
  palavras, e palavra longa demais só quebra se não couber de outro
  jeito. Botão de ação em linha de escrita não encolhe (`shrink-0`).
- No celular, campo de escrita usa 16px para o aparelho não dar zoom
  ao tocar. O editor entra em 220ms subindo 8px; com movimento
  reduzido, aparece no estado final.

### Índice de rotina

- Toda aba longa abre com um índice pelo nome do trabalho ("Montar
  proposta", "Responder objeção"), agrupado pela rotina da pessoa, com
  busca por palavra do trabalho.
- Tocar leva à ferramenta na mesma tela, com a seção destacada por um
  contorno dourado breve. A ferramenta continua no lugar de sempre: o
  índice encontra, não reorganiza escondendo função.
- Item do índice: nome do trabalho em destaque, uma frase do resultado,
  seta discreta. Altura mínima de 44px.

### Trilha de etapa

- Etapa aparece como caminho: Novo, Em conversa, Proposta, Decisão,
  Fechado. A etapa atual acende em dourado; as anteriores ficam marcadas;
  as futuras, apagadas.
- Abaixo da trilha, uma frase diz o que falta para avançar ("Para
  avançar: registre a intenção ou a próxima ação"). Avançar é um toque
  quando a etapa é manual; quando o dado já prova a etapa, ela anda
  sozinha.

## 3. Movimento

- Durações: toque 120ms; entrada de bloco 220ms; confirmação 450ms;
  destaque de seção 1.600ms. Nada acima de 500ms para responder a um
  toque.
- Curva padrão: `cubic-bezier(.22,.61,.36,1)` (sai rápido, pousa macio).
- Rolagem até uma seção: suave, com respiro de topo para o cabeçalho
  fixo nunca cobrir o título (`scroll-margin-top`).
- Entrada de conteúdo novo: sobe 4px e aparece em 220ms. Sem
  deslocamento lateral, sem giro, sem escala em texto.
- Movimento reduzido (`prefers-reduced-motion`): toda animação vira
  estado final imediato; rolagem vira salto direto; confirmação mostra a
  marca pronta. Nenhuma informação pode depender de animação.
- Animação é original do projeto (SVG e CSS próprios, sem arquivo de
  terceiro). Se um dia entrar animação externa, a fonte, o autor e a
  licença de uso comercial gratuito ficam registrados neste documento
  antes de ela ir ao ar.

## 4. Regras de interface (do / don't)

Faça:

- Números de governança no topo, decisão em seguida, conversa logo
  abaixo. A tela inicial responde "o que eu faço agora" em 5 segundos.
- Uma ação principal por bloco, em um toque, com a prévia exata do que
  vai acontecer.
- Nome pelo trabalho da pessoa ("Responder objeção"), não pelo nome
  técnico da ferramenta.
- Estado sempre com texto: quente, frio, vencido, aguardando. Cor
  reforça, texto decide.
- Linguagem simples de benefício em toda mensagem do sistema, sem
  jargão técnico.
- Manter função boa que já existe. Melhorar a tela nunca remove caminho
  que a pessoa já usa; o botão Governança fica visível no topo.

Não faça:

- Não esconda função atrás de aba nova sem índice que a encontre pelo
  nome do trabalho.
- Não peça escrita longa quando um toque resolve. A pessoa não quer
  ficar escrevendo: tudo guiado, com texto pronto para aprovar.
- Não mostre preço do sistema dentro do sistema. Preço mora na página
  de vendas.
- Não prometa resultado nem invente número. Sem dado real, a tela diz o
  que registrar para o número nascer.
- Não nomeie concorrente nem site de referência dentro do produto.
- Não use animação que pese no celular: sem vídeo de fundo, sem arquivo
  de animação pesado, sem efeito que atrase a abertura.
- Não deixe tela preta ou branca na abertura: a tela de abertura aparece
  na hora e o conteúdo chega pronto.

## 5. Acessibilidade e celular

- Toque mínimo de 44px nos alvos principais; foco visível em dourado
  para quem navega por teclado.
- Contraste: texto principal sobre preto sempre acima de 7:1; apoio
  acima de 4.5:1. Dourado sobre preto só em título e selo, nunca em
  parágrafo longo.
- Toda imagem e desenho decorativo é ignorado por leitor de tela
  (`aria-hidden`); todo estado importante é texto de verdade.
- Abertura rápida é critério de aceite: código e estilos chegam prontos,
  sem montagem pesada no aparelho. Se uma mudança deixar a abertura
  lenta, ela não entra.

## 6. Como revisar uma tela contra este sistema

1. O número que importa está no topo?
2. A decisão principal acontece em um toque, com prévia exata?
3. Cada cartão diz seu estado em uma frase?
4. Dá para achar cada função pelo nome do trabalho?
5. Estado vazio explica e oferece caminho?
6. Movimento respeita movimento reduzido e some sem perder informação?
7. Nenhuma função boa sumiu, e o botão Governança continua no topo?
8. A tela abre rápido no celular, sem tela preta?

## Demonstração sem conta (peça avulsa)

- A demonstração é uma peça avulsa, separada da inteligência do sistema: ela nunca pode quebrar o sistema real, e o sistema real nunca depende dela. Estado isolado, dados de exemplo canônicos a cada entrada, escrita e exportação pedem conta.
- Faixa visível em todas as telas da demonstração: "Você está conhecendo o sistema. Na demonstração, você navega e testa com dados de exemplo. O sistema completo, com a sua conta e os seus dados, libera ao assinar."
- Regra permanente de publicação: toda atualização do sistema atualiza também a demonstração (dados de exemplo coerentes com as telas novas, visita guiada revisada e prova clicando como visitante), para o visitante ver o sistema atual, igual ao que o assinante recebe. Nenhuma publicação fecha sem a prova de visitante.

<!-- 8200 -->


## Logo oficial (8300)
Marca oficial: E dourado dentro de anel aberto dourado com o ponto da meta no topo, sobre preto puro. Símbolo quadrado para favicon, ícone do app, cabeçalho, nova senha e relatórios; versão horizontal (símbolo + ELITE 360 / SYSTEM AI) para login e abertura. Fontes: ~/workspace/elite-ai-vendas/logo-oficial-assets/. A mesma marca vale para sistema, página de vendas e Instagram.

- 8400 (2026-12-08): abertura paciente no iPhone. O sinal de montagem vai no efeito de layout, o sistema avisa cada passo da abertura e o vigia espera com folga havendo progresso; recuperacao automatica no maximo duas vezes por versao, com saida "Abrir mesmo assim" que desliga o vigia. Corrige o loop de abertura em aparelho lento apos atualizar.

Registro 8400: recuperacao da abertura limitada a duas tentativas automaticas por versao.
