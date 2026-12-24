// node worker/teste-pedido.mjs → confere a baixa de estoque e o webhook do Asaas (sem internet: tudo simulado)
import fs from "node:fs";
import { baixarEstoque, lerKits, webhookAsaas } from "./src/pedido.js";
import worker, { lerCatalogo } from "./src/index.js";
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
let falhas = 0; const ok = (c, m) => { if (!c) { falhas++; console.log("FALHOU:", m); } };
const ler = (h, n) => JSON.parse(h.match(new RegExp(`const ${n} = (?:new Set\\()?(\\{.*?\\}|\\[.*?\\])`))[1]);
const est0 = ler(html, "ESTOQUE"), peso0 = ler(html, "PESO");
const kits = lerKits(html);
ok(Object.keys(kits).length >= 10, "kits lidos " + Object.keys(kits).length);
// rolo comum + kit + fracionado
const rolo = Object.keys(est0).find(id => est0[id] >= 3 && !Object.values(kits).some(k => id in k));
const [kit, comp] = Object.entries(kits).find(([, k]) => Object.keys(k).length === 1 && est0[Object.keys(k)[0]] >= 2);
const rid = Object.keys(comp)[0], 
  fra = peso0[0] ?? [...html.matchAll(/^  \["(FRA-\d+)"/gm)].map(m => m[1]).find(id => !ler(html, "ESG").includes(id)); // sem nenhum "Consultar peso", usa um fracionado à venda
const { html: h2, mudancas } = baixarEstoque(html, [{ id: rolo, q: 2 }, { id: kit, q: 1 }, { id: fra, q: 1 }]);
const est = ler(h2, "ESTOQUE"), esg = ler(h2, "ESG"), peso = ler(h2, "PESO");
ok(est[rolo] === est0[rolo] - 2, `rolo ${rolo} ${est0[rolo]}→${est[rolo]}`);
ok(est[rid] === est0[rid] - comp[rid], `kit ${kit} baixa o rolo ${rid}`);
ok(esg.includes(fra) && !peso.includes(fra), `fracionado ${fra} vira Vendido`);
ok(mudancas.length === 3 && mudancas.find(m => m.id === fra).fracionado, "mudanças " + JSON.stringify(mudancas));
ok(h2.length - html.length < 40 && h2.length - html.length > -40, "só as 3 linhas mudaram");
const est2 = baixarEstoque(html, [{ id: rolo, q: 99 }]).mudancas[0];
ok(est2.depois === 0, "não fica negativo");
ok(lerCatalogo(h2).esg.has(fra), "worker lê o fracionado como esgotado");
ok(baixarEstoque(html, [{ id: "ACE-999", q: 1 }]).html === html, "item sem controle não mexe no site");

// ---------- webhook ponta a ponta (fetch e KV falsos) ----------
const kv = new Map(), chamadas = [];
const env = { ASAAS_API_KEY: "x", ASAAS_AMBIENTE: "producao", ASAAS_WEBHOOK_TOKEN: "segredo", RESEND_API_KEY: "re", GITHUB_TOKEN: "gh",
  PEDIDOS: { get: async (k, t) => kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null, put: async (k, v) => { kv.set(k, v); } } };
const b64 = s => Buffer.from(s, "utf8").toString("base64");
let site = html;
globalThis.fetch = async (url, init = {}) => {
  url = String(url); chamadas.push([init.method || "GET", url]);
  const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
  if (url === "https://tremd3d.com.br/") return new Response(site);
  if (url.endsWith("/paymentLinks")) return J({ id: "lnk_1", url: "https://www.asaas.com/c/abc" });
  if (url.includes("/customers/")) return J({ name: "Maria Teste", email: "maria@exemplo.com", mobilePhone: "38999990000", cpfCnpj: "12345678901" });
  if (url.includes("contents/index.html") && !init.method) return J({ sha: "s1", content: b64(site) });
  if (url.includes("contents/index.html") && init.method === "PUT") { site = Buffer.from(JSON.parse(init.body).content, "base64").toString("utf8"); return J({}); }
  if (url.includes("api.resend.com")) { chamadas.push(["EMAIL", JSON.parse(init.body)]); return J({ id: "em" }); }
  return J({}, 404);
};
const O = "https://tremd3d.com.br";
const cat = lerCatalogo(html);
// total esperado: o próprio worker calcula; pega pelo /link sem total
const r1 = await worker.fetch(new Request("https://w/link", { method: "POST", headers: { Origin: O, "Content-Type": "application/json" },
  body: JSON.stringify({ itens: [{ id: rolo, q: 1 }], parcelas: 2, entrega: true, cliente: { nome: "Maria Teste", whats: "(38) 99999-0000", endereco: "Rua A, 10, Centro" } }) }), env);
const d1 = await r1.json();
ok(r1.status === 200 && d1.url, "link gerado " + JSON.stringify(d1));
const ped = JSON.parse(kv.get("link:lnk_1") || "null");
ok(ped && ped.itens[0].id === rolo && ped.cliente.endereco === "Rua A, 10, Centro", "pedido guardado " + JSON.stringify(ped));
const hook = (ev, pg, tok = "segredo") => webhookAsaas(new Request("https://w/asaas", { method: "POST", headers: { "asaas-access-token": tok }, body: JSON.stringify({ event: ev, payment: pg }) }), env);
const pg = { id: "pay_1", installment: "ins_1", customer: "cus_1", paymentLink: "lnk_1", value: d1.parcela, netValue: d1.parcela * 0.96, installmentCount: 2, transactionReceiptUrl: "https://www.asaas.com/comprovantes/1", invoiceUrl: "https://www.asaas.com/i/1" };
ok((await hook("PAYMENT_CONFIRMED", pg, "errado")).status === 401, "token errado recusado");
ok((await hook("PAYMENT_CONFIRMED", pg)).status === 200, "webhook ok");
const emails = chamadas.filter(c => c[0] === "EMAIL").map(c => c[1]);
ok(emails.length === 2, "2 e-mails " + emails.length);
ok(emails[0] && emails[0].to[0] === "tremd.impressoes3d@gmail.com" && emails[0].html.includes("Rua A, 10, Centro") && emails[0].html.includes(`${est0[rolo]} → ${est0[rolo] - 1}`), "e-mail da TremD com endereço e estoque");
ok(emails[1] && emails[1].to[0] === "maria@exemplo.com" && emails[1].html.includes("Oi, Maria!") && emails[1].html.includes("comprovantes/1"), "e-mail do cliente");
ok(ler(site, "ESTOQUE")[rolo] === est0[rolo] - 1, "estoque baixado no site");
// 2ª parcela do mesmo parcelamento não repete
await hook("PAYMENT_CONFIRMED", { ...pg, id: "pay_2" });
ok(chamadas.filter(c => c[0] === "EMAIL").length === 2 && ler(site, "ESTOQUE")[rolo] === est0[rolo] - 1, "parcela 2 não repete");
// link manual do Asaas (sem carrinho guardado): só e-mail pra TremD, sem mexer no estoque
const antes = site;
await hook("PAYMENT_CONFIRMED", { id: "pay_9", customer: "cus_1", value: 120, netValue: 117.13, description: "Pedido manual", invoiceUrl: "https://www.asaas.com/i/9" });
const em = chamadas.filter(c => c[0] === "EMAIL").map(c => c[1]);
ok(em.length === 3 && em[2].to[0] === "tremd.impressoes3d@gmail.com" && em[2].html.includes("Pedido manual") && site === antes, "venda manual só avisa a TremD");
fs.mkdirSync("/tmp/emails-teste", { recursive: true });
em.forEach((e, i) => fs.writeFileSync(`/tmp/emails-teste/${i}.html`, e.html));
console.log(falhas ? `${falhas} falha(s)` : "pedido: tudo certo");
