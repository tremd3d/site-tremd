// Modelos dos e-mails de venda (para a TremD e para o cliente). HTML com tabelas e estilo inline (funciona no Gmail/Outlook).
// Prévias: /mnt/project-files/pedidos-email/ (aprovadas pelo Thiago).
export const brl = v => "R$\u00a0" + v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LOGO = "https://tremd3d.com.br/img/logo-email.png", LAR = "#F7931E", PRE = "#111111", CIN = "#6b6b6b";
const casca = (titulo, corpo) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(titulo)}</title></head>
<body style="margin:0;padding:0;background:#f3f1ee;font-family:Arial,Helvetica,sans-serif;color:${PRE}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1ee"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:14px;overflow:hidden">
<tr><td style="height:6px;background:${LAR}"></td></tr>
${corpo}
<tr><td style="background:${PRE};color:#cfcfcf;font-size:12px;line-height:1.6;padding:18px 24px;text-align:center">
<b style="color:#fff">TremD Impressões 3D</b> · Montes Claros – MG<br>CNPJ 65.095.373/0001-39 · <a href="https://tremd3d.com.br" style="color:${LAR};text-decoration:none">tremd3d.com.br</a> · WhatsApp (38) 99981-1981</td></tr>
</table></td></tr></table></body></html>`;
const bloco = (rot, html) => `<tr><td style="padding:6px 24px 14px"><div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${CIN};font-weight:bold;margin-bottom:6px">${rot}</div>${html}</td></tr>`;
const botao = (href, txt, cor = LAR, tc = "#fff") => `<a href="${esc(href)}" style="display:inline-block;background:${cor};color:${tc};font-weight:bold;font-size:15px;text-decoration:none;padding:12px 20px;border-radius:999px;margin:4px 6px 4px 0">${txt}</a>`;
function tabelaItens(p) {
  if (!p.itens.length) return `<div style="font-size:15px;line-height:1.6">${esc(p.descricao || "Sem descrição")}</div><div style="font-size:16px;font-weight:bold;margin-top:8px">Total pago: <span style="color:${LAR}">${brl(p.total)}</span></div>`;
  const l = p.itens.map(i => `<tr><td style="padding:10px 0;border-bottom:1px solid #eee;font-size:14px"><b>${esc(i.nome)}</b><br><span style="color:${CIN};font-size:12px">${esc(i.cod)}${i.fracionado ? " · fracionado" : ""} · ${i.q} × ${brl(i.un)}</span></td><td align="right" style="padding:10px 0;border-bottom:1px solid #eee;font-size:14px;white-space:nowrap">${brl(i.q * i.un)}</td></tr>`).join("");
  const r = (a, b, forte) => `<tr><td style="padding:4px 0;font-size:14px;${forte ? "font-weight:bold;font-size:16px" : `color:${CIN}`}">${a}</td><td align="right" style="padding:4px 0;font-size:14px;white-space:nowrap;${forte ? "font-weight:bold;font-size:16px" : ""}">${b}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${l}
${r("Produtos", brl(p.produtos))}${r(p.retirada ? "Retirada na TremD" : "Entrega em Montes Claros", p.entrega ? brl(p.entrega) : "grátis")}${p.semJuros ? "" : r("Taxas do cartão", brl(p.total - p.produtos - p.entrega))}
${r("Total pago", `<span style="color:${LAR}">${brl(p.total)}</span>`, true)}</table>`;
}
const pagto = p => p.pix ? "Pix" : p.semJuros ? `Cartão de crédito em ${p.parcelas}x de ${brl(p.parcela)} sem juros` : p.parcelas > 1 ? `Cartão de crédito em ${p.parcelas}x de ${brl(p.parcela)}` : `Cartão de crédito à vista`;

const fone = w => { const d = String(w || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, ""); return d.length >= 10 ? d : ""; };
const ondeEntregar = p => p.impressora ? "Retirada ou entrega <b>combinada no WhatsApp</b>." : p.retirada ? "O cliente vai <b>retirar na TremD</b>. Combine o horário." : p.endereco ? esc(p.endereco) : "Endereço não informado: combine no WhatsApp.";

export function emailLoja(p) {
  const f = fone(p.cliente.whats), wa = f ? "https://wa.me/55" + f : "";
  const est = p.estoque.length ? `<ul style="margin:0;padding-left:18px;font-size:14px">${p.estoque.map(e => `<li style="margin:3px 0">${esc(e.cod)} ${esc(e.nome)}: <b>${e.antes} → ${e.depois}</b>${e.depois === 0 ? ` <span style="color:${LAR}">(agora “${e.fracionado ? "Vendido" : "Esgotado"}”)</span>` : ""}</li>`).join("")}</ul><div style="font-size:12px;color:${CIN};margin-top:6px">O site atualiza em cerca de 2 minutos.</div>` : "";
  const estAviso = p.estoqueErro ? `<div style="font-size:14px;color:#b3261e;font-weight:bold">Não consegui baixar o estoque sozinho (${esc(p.estoqueErro)}). Baixe manualmente.</div>` : "";
  const olx = p.olx.length ? `<tr><td style="padding:0 24px 14px"><div style="background:#fff4e6;border:2px solid ${LAR};border-radius:10px;padding:12px 14px;font-size:14px;line-height:1.5">⚠️ <b>Item anunciado na OLX:</b> ${p.olx.map(esc).join("; ")}.<br>Edite ou pause o anúncio na OLX.</div></td></tr>` : "";
  const contato = [p.cliente.nome && `<b>${esc(p.cliente.nome)}</b>`, f && `WhatsApp: <a href="${wa}" style="color:${PRE}">${esc(p.cliente.whats)}</a>`,
    p.cliente.email && `E-mail: ${esc(p.cliente.email)}`, p.cliente.cpf && `CPF/CNPJ: ${esc(p.cliente.cpf)}`].filter(Boolean).join("<br>") || "Dados não informados (veja no Asaas).";
  return casca(`Venda ${p.ref}`, `
<tr><td style="padding:22px 24px 6px"><div style="font-size:13px;color:${CIN}">${p.itens.length ? "Venda pelo site" : "Venda por link do Asaas"} · ${esc(p.data)}</div>
<div style="font-size:24px;font-weight:bold;margin-top:4px">💰 Nova venda paga: ${brl(p.total)}</div>
<div style="font-size:14px;margin-top:6px">Pedido <b>${esc(p.ref)}</b> · ${pagto(p)} · <span style="color:#1a7f37;font-weight:bold">pagamento confirmado</span></div></td></tr>
${olx}
${bloco("Cliente", `<div style="font-size:15px;line-height:1.6">${contato}</div>`)}
${p.itens.length ? bloco(p.retirada ? "Retirada" : "Entregar em", `<div style="font-size:15px;line-height:1.6;background:#f7f7f7;border-radius:10px;padding:10px 12px">${ondeEntregar(p)}</div>`) : ""}
${bloco("O que foi comprado", tabelaItens(p))}
${p.liquido ? bloco("Você recebe", `<div style="font-size:14px;line-height:1.6">Líquido no Asaas: <b>${brl(p.liquido)}</b> (já sem a taxa do cartão; a antecipação sai na hora de antecipar)</div>`) : ""}
${est || estAviso ? bloco("Estoque do site (baixado sozinho)", est + estAviso) : ""}
<tr><td style="padding:6px 24px 22px">${wa ? botao(wa, "Chamar no WhatsApp", "#25D366") : ""}${botao(p.asaas, "Ver no Asaas", PRE)}</td></tr>`);
}

export function emailCliente(p) {
  const nome = esc(String(p.cliente.nome || "").trim().split(/\s+/)[0]);
  const prox = p.impressora ? "A gente te chama no WhatsApp para combinar a retirada ou a entrega." : p.retirada
    ? `A gente te chama no WhatsApp para combinar o horário da retirada.<br><span style="color:${CIN}">Endereço: Rua Tu Peixoto, 131, Morada do Parque, Montes Claros – MG.</span>`
    : `Seu pedido vai ser separado e a gente te chama no WhatsApp para combinar a entrega em:<br><b>${esc(p.endereco || "endereço a combinar")}</b>`;
  return casca(`Pedido ${p.ref} confirmado`, `
<tr><td align="center" style="padding:26px 24px 8px"><img src="${LOGO}" width="180" alt="TremD Impressões 3D" style="display:block;border:0;width:180px;height:auto"></td></tr>
<tr><td style="padding:8px 24px 10px;text-align:center"><div style="font-size:24px;font-weight:bold">Pedido confirmado! 🧡</div>
<div style="font-size:15px;line-height:1.5;margin-top:8px">Oi${nome ? ", " + nome : ""}! Recebemos o seu pagamento. Obrigado por comprar com a TremD.</div></td></tr>
<tr><td style="padding:6px 24px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff4e6;border-radius:10px"><tr>
<td style="padding:12px 14px;font-size:13px;color:${CIN}">Pedido<br><b style="font-size:16px;color:${PRE}">${esc(p.ref)}</b></td>
<td style="padding:12px 14px;font-size:13px;color:${CIN}">Data<br><b style="font-size:16px;color:${PRE}">${esc(p.data.split(" ")[0])}</b></td>
<td style="padding:12px 14px;font-size:13px;color:${CIN}">Total<br><b style="font-size:16px;color:${LAR}">${brl(p.total)}</b></td></tr></table></td></tr>
${bloco("Seus itens", tabelaItens(p))}
${bloco("Pagamento", `<div style="font-size:15px;line-height:1.6">${pagto(p)} · <span style="color:#1a7f37;font-weight:bold">aprovado</span></div>`)}
${bloco(p.retirada || p.impressora ? "Retirada" : "Entrega", `<div style="font-size:15px;line-height:1.6">${prox}</div>`)}
<tr><td style="padding:6px 24px 8px">${p.comprovante ? botao(p.comprovante, "Ver comprovante do pagamento", PRE) : ""}${botao("https://wa.me/5538999811981?text=" + encodeURIComponent("Oi! Sobre o meu pedido " + p.ref), "Falar no WhatsApp", "#25D366")}</td></tr>
<tr><td style="padding:8px 24px 22px;font-size:13px;color:${CIN};line-height:1.5">Guarde este e-mail: ele é o resumo da sua compra. Trocas e devoluções: <a href="https://tremd3d.com.br/politicas.html" style="color:${PRE}">tremd3d.com.br/politicas</a>.</td></tr>`);
}

const linhasCampos = campos => campos.map(([n, v]) => `<tr><td style="padding:9px 12px 9px 0;border-bottom:1px solid #eee;font-size:13px;color:${CIN};vertical-align:top;width:120px">${esc(n)}</td>
<td style="padding:9px 0;border-bottom:1px solid #eee;font-size:15px;line-height:1.5;word-break:break-word">${esc(v).replace(/\n/g, "<br>")}</td></tr>`).join("");

// pedido de orçamento feito no site (vai só para a TremD)
export function emailOrcamento(o) {
  const wa = o.fone && `https://wa.me/55${o.fone}?text=${encodeURIComponent(`Oi, ${o.nome.split(/\s+/)[0]}! Aqui é da TremD. Recebemos o seu pedido de orçamento ${o.numero}.`)}`;
  return casca(`Orçamento ${o.numero}`, `
<tr><td style="padding:22px 24px 6px"><div style="font-size:13px;color:${CIN}">Pedido de orçamento pelo site · ${esc(o.numero)}</div>
<div style="font-size:24px;font-weight:bold;margin-top:4px">Orçamento para ${esc(o.nome)}</div></td></tr>
<tr><td style="padding:6px 24px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhasCampos(o.campos)}</table></td></tr>
<tr><td style="padding:6px 24px 22px">${wa ? botao(wa, "Responder no WhatsApp", "#25D366") : ""}${o.email ? botao("mailto:" + o.email, "Responder por e-mail", PRE) : ""}</td></tr>`);
}

// formulários curtos: avise-me, avaliação e como conheceu (vão só para a TremD)
export function emailAviso(a) {
  return casca(a.titulo, `
<tr><td style="padding:22px 24px 6px"><div style="font-size:13px;color:${CIN}">Enviado pelo site</div>
<div style="font-size:22px;font-weight:bold;margin-top:4px">${esc(a.titulo)}</div></td></tr>
<tr><td style="padding:6px 24px 22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhasCampos(a.campos)}</table></td></tr>`);
}
