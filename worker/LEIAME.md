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
