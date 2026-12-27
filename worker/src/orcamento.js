// TremD: pedido de orçamento feito no formulário da página "Nossos trabalhos" (POST /orcamento).
// Manda o e-mail para o Gmail da TremD pelo Resend. O remetente é próprio (orcamentos@) para o filtro
// do Gmail da TremD encaminhar só os orçamentos, sem levar junto os e-mails de venda.
import { enviarEmail, EMAIL_LOJA } from "./pedido.js";
import { emailOrcamento } from "./emails.js";

const REMETENTE = "Orçamentos TremD <orcamentos@tremd3d.com.br>";
// campos aceitos e tamanho máximo de cada um; o resto é ignorado
const CAMPOS = { "Nome": 80, "WhatsApp": 20, "E-mail": 120, "O que quer fazer": 60, "Parecido com": 200, "Quantidade": 6, "Para quando": 10,
  "Tamanho": 60, "Medidas": 80, "Cores": 200, "Descrição": 2000, "Referência": 60, "Link": 300 };

const falha = msg => Object.assign(new Error(msg), { status: 400, publico: true });

export function lerOrcamento(body) {
  if (!body || typeof body !== "object" || !body.campos || typeof body.campos !== "object") throw falha("Pedido inválido.");
  const numero = String(body.numero || "");
  if (!/^ORC-\d{4}-[A-Z0-9]{1,4}$/.test(numero)) throw falha("Número do pedido inválido.");
  const campos = [];
  for (const [nome, max] of Object.entries(CAMPOS)) {
    const v = body.campos[nome];
    if (typeof v !== "string" && typeof v !== "number") continue;
    // só a descrição pode ter mais de uma linha
    const t = String(v).replace(nome === "Descrição" ? /[\u0000-\u0009\u000b-\u001f\u007f]+/g : /[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
    if (t) campos.push([nome, t]);
  }
  const c = Object.fromEntries(campos), fone = (c.WhatsApp || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  const email = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(c["E-mail"] || "") ? c["E-mail"] : "";
  if (!c.Nome || !c["Descrição"] || !(Number(c.Quantidade) >= 1)) throw falha("Faltam dados do pedido.");
  if (!/^\d{10,11}$/.test(fone) && !email) throw falha("Falta um WhatsApp ou e-mail válido.");
  return { numero, campos, nome: c.Nome, fone: /^\d{10,11}$/.test(fone) ? fone : "", email };
}

export async function receberOrcamento(body, env) {
  const o = lerOrcamento(body), c = Object.fromEntries(o.campos);
  await enviarEmail({ ...env, EMAIL_REMETENTE: REMETENTE }, {
    para: EMAIL_LOJA,
    assunto: `Orçamento ${o.numero}: ${c["O que quer fazer"] || "peça"}, ${c.Quantidade} un., ${o.nome}`,
    html: emailOrcamento(o),
    responderPara: o.email,
  });
  return { ok: true, numero: o.numero };
}
