# Pagamento no cartão automático (Asaas)

Este servidorzinho (Cloudflare Worker) recebe o carrinho do site, confere os preços lendo o próprio
tremd3d.com.br, soma a entrega em Montes Claros e as taxas do cartão, e cria um link de pagamento no Asaas.
O cliente paga na página do Asaas e manda o pedido no WhatsApp com o link junto.

**A chave do Asaas fica só no Cloudflare, como segredo.** Nunca no site, no repositório ou no chat.

## Proteções

- Só aceita chamadas vindas de tremd3d.com.br.
- O valor é recalculado aqui com os preços do site no ar. Se o total enviado pelo navegador não bater, recusa.
- Até 5 links por minuto por IP.
- Recusa item esgotado, "a combinar", acima do estoque, fracionado com mais de 1, e pedido acima de R$ 5.000.
- O link vence em 2 dias.

## Configuração (uma vez)

1. **Asaas sandbox (teste):** crie a conta em https://sandbox.asaas.com (é separada da conta real).
   Em *Integrações > Chaves de API*, gere uma chave e copie (ela aparece uma vez só).
2. **Cloudflare:** crie a conta em https://dash.cloudflare.com com o Gmail da TremD.
3. *Workers & Pages > Create > Connect GitHub*, escolha `tremd3d/site-tremd`, nome `tremd-pagamento`, **Path: `/worker`**, e faça o deploy.
   Enquanto este código não estiver na `main`, em *Settings > Builds > Production branch* escolha o branch dele; depois da merge, volte para `main`.
   Endereço atual: https://tremd-pagamento.tremd-impressoes3d.workers.dev (GET / mostra se a chave está configurada).
4. No Worker criado: *Settings > Variables and Secrets > Add*, tipo **Secret**, nome `ASAAS_API_KEY`, cole a chave.
5. Copie o endereço do Worker (algo como `https://tremd-pagamento.<sua-conta>.workers.dev`) e coloque em
   `PAGAMENTO_URL` no `index.html`. Com ele vazio, o botão "Pagar agora" não aparece.

## Ir para produção (dinheiro de verdade)

Só depois de testar no sandbox:
1. Gere a chave na conta real do Asaas e troque o segredo `ASAAS_API_KEY` pela nova.
2. Em `wrangler.toml`, troque `ASAAS_AMBIENTE = "sandbox"` por `"producao"` e publique.

## Taxas

As taxas ficam em dois lugares: `CARTAO` no `index.html` e `CARTAO` em `src/index.js`. Mude os dois juntos.
Se ficarem diferentes, o servidor recusa o pedido ("Os valores mudaram") em vez de cobrar errado.

## Teste local

`node worker/teste.mjs` confere a leitura dos preços e o cálculo contra o `index.html`.


## Quando o pagamento é confirmado (e-mail de venda + baixa de estoque)

O carrinho manda nome, WhatsApp e endereço junto com o pedido. O Worker guarda o carrinho no KV `PEDIDOS`
(chave `link:<id do link>`). Quando o Asaas avisa que o pagamento foi confirmado (`POST /asaas`), o Worker:

1. baixa o estoque no `index.html` (commit na `main`; kit baixa os rolos dele; fracionado vira "Vendido");
2. manda o e-mail da venda para o Gmail da TremD (com aviso laranja se o item estiver na OLX: lista `OLX` em `src/pedido.js`);
3. manda o resumo da compra para o e-mail que o cliente digitou no Asaas.

Venda por link feito à mão no painel do Asaas (sem carrinho guardado) só gera o e-mail para a TremD, sem mexer no estoque.
Parcelado gera um aviso por parcela; o Worker processa uma vez só por parcelamento.

Configuração (uma vez):
1. **Resend** (resend.com, entrar com o Gmail da TremD, plano grátis: 100 e-mails/dia): *Domains > Add* `tremd3d.com.br`,
   copiar os registros DNS para o registro.br; depois *API Keys > Create* (permissão *Sending*) → segredo `RESEND_API_KEY`.
2. **GitHub** (conta tremd3d): *Settings > Developer settings > Fine-grained tokens*, só o repo `site-tremd`,
   permissão *Contents: Read and write* → segredo `GITHUB_TOKEN`.
3. **Cloudflare**: criar o KV `tremd-pedidos`, ligar no `wrangler.toml` (`PEDIDOS`) e criar o segredo `ASAAS_WEBHOOK_TOKEN`
   (uma senha longa qualquer).
4. **Asaas** (conta real): *Integrações > Webhooks > Adicionar*, URL `https://tremd-pagamento.tremd-impressoes3d.workers.dev/asaas`,
   token = o mesmo `ASAAS_WEBHOOK_TOKEN`, eventos *Cobrança confirmada* e *Cobrança recebida*, fila sincronizada desligada.

Testes: `node worker/teste.mjs` e `node worker/teste-pedido.mjs` (o segundo simula a venda inteira sem internet).

## Pedidos de orçamento (POST /orcamento)

O formulário de `impressao-3d-montes-claros.html` manda `{ numero, campos }` para `/orcamento`, e o Worker envia o e-mail ao Gmail da TremD pelo Resend (mesma chave dos e-mails de venda), com remetente `orcamentos@tremd3d.com.br` e assunto `Orçamento ORC-ddmm-XXXX`. Código em `src/orcamento.js`; teste: `node worker/teste-orcamento.mjs`.

## Avise-me, avaliação e "Como conheceu"

`POST /avise-me`, `/avaliacao` e `/origem` recebem `{ campos }` de `index.html` e `avaliar.html` e avisam o Gmail da TremD, com remetente `avisos@tremd3d.com.br`. Código em `src/avisos.js`; teste: `node worker/teste-avisos.mjs`.
