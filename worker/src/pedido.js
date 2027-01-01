// TremD: o que acontece quando o Asaas confirma um pagamento (webhook).
// 1) baixa o estoque no index.html do site (commit na main pelo GitHub; o site atualiza em ~2 min);
// 2) manda o e-mail da venda para o Gmail da TremD;
// 3) manda o resumo da compra para o cliente.
//
// Segredos no Cloudflare (nunca no repositório):
//   ASAAS_WEBHOOK_TOKEN  senha que o Asaas manda no cabeçalho "asaas-access-token" (definida ao criar o webhook no Asaas)
//   RESEND_API_KEY       chave do Resend (envio de e-mail, conta grátis com o Gmail da TremD)
//   GITHUB_TOKEN         token fine-grained só do repo tremd3d/site-tremd, permissão Contents: read and write
// KV: PEDIDOS (guarda o carrinho de cada link gerado, para saber o que foi pago)
import { emailLoja, emailCliente, brl } from "./emails.js";

export const EMAIL_LOJA = "tremd.impressoes3d@gmail.com";
const REMETENTE = "TremD Impressões 3D <pedidos@tremd3d.com.br>";
const REPO = "tremd3d/site-tremd";

// Itens anunciados na OLX (id do site → anúncio). Ao vender, o e-mail avisa para editar/pausar lá.
// Atualize quando criar ou tirar anúncio (ver memória olx-tremd).
export const OLX = {
  "FIL-020": "PLA branco Digital Qualy (1 rolo)", "FIL-073": "PLA azul XD3D (1 rolo)", "FIL-077": "PLA amarelo Digital Qualy (1 rolo)",
  "FIL-111": "PETG azul MZDY 3D (1 rolo)", "FIL-094": "PLA vermelho vivo Digital Qualy (1 rolo)", "FIL-113": "PETG laranja MZDY 3D (1 rolo)",
  "FIL-090": "PETG rosa chiclete Masterprint (1 rolo)", "FIL-086": "PLA rosa (1 rolo)", "FIL-010": "PETG dourado metálico Masterprint (1 rolo)",
  "FIL-085": "PLA verde (1 rolo)", "FIL-112": "PETG marrom MZDY 3D (1 rolo)", "FIL-076": "PLA transparente Digital Qualy (1 rolo)",
  "KIT-004": "Kit PLA", "KIT-005": "Kit PETG", "KIT-006": "Kit PETG",
  "KIT-007": "Kit 2 PLA Pretos XD3D", "KIT-008": "Kit 2 PLA Pretos Creality Hyper", "KIT-009": "Kit 2 PLA Brancos Fosco Creality",
  "KIT-010": "Kit PLA Creality branco + preto", "KIT-011": "Kit 2 PETG Brancos (Hexa + Masterprint)", "KIT-012": "Kit 2 PETG Brancos Print Pulse",
  "KIT-016": "Kit PLA Soleyin branco + XD3D preto",
  "ACE-002": "Placa preta dupla face AD5X", "ACE-021": "Placa PEI original AD5X", "ACE-022": "Placa fria azul AD5X (usada)", "ACE-023": "Placa BIQU Frostbite AD5X",
};

// ---------- estoque (função pura: recebe o index.html e devolve o novo) ----------
const reLinha = nome => new RegExp(String.raw`(const ${nome} = )(new Set\()?(\{.*?\}|\[.*?\])(\))?;`);
function ler(html, nome) { const m = html.match(reLinha(nome)); if (!m) throw new Error(`${nome} não encontrado no site`); return JSON.parse(m[3]); }
function gravar(html, nome, valor) { return html.replace(reLinha(nome), (_, a, b = "", __, d = "") => `${a}${b}${JSON.stringify(valor)}${d};`); }

export function lerKits(html) {
  const kits = {};
  for (const m of html.matchAll(/\[\s*"(KIT-\d{3})"[^\n]*?,\s*(\{[^{}\n]*\})\s*\]/g)) kits[m[1]] = JSON.parse(m[2]);
  return kits;
}

// itens: [{id, q}] · nomes: {id: nome}. Devolve { html, mudancas: [{id, cod, nome, antes, depois, fracionado}] }
export function baixarEstoque(html, itens, nomes = {}, cods = {}) {
  const est = ler(html, "ESTOQUE"), esg = ler(html, "ESG"), peso = ler(html, "PESO"), kits = lerKits(html);
  const tira = new Map();
  for (const { id, q } of itens) {
    if (kits[id]) for (const [rolo, n] of Object.entries(kits[id])) tira.set(rolo, (tira.get(rolo) || 0) + n * q);
    else tira.set(id, (tira.get(id) || 0) + q);
  }
  const mudancas = [];
  for (const [id, n] of tira) {
    const base = { id, cod: cods[id] || id, nome: nomes[id] || id };
    if (id.startsWith("FRA-")) { // fracionado: peça única, vira "Vendido"
      if (!esg.includes(id)) esg.push(id);
      const i = peso.indexOf(id); if (i >= 0) peso.splice(i, 1);
      mudancas.push({ ...base, antes: 1, depois: 0, fracionado: true });
    } else if (id in est) {
      const antes = est[id], depois = Math.max(0, antes - n); est[id] = depois;
      mudancas.push({ ...base, antes, depois });
    }
  }
  if (!mudancas.length) return { html, mudancas };
  let novo = gravar(html, "ESTOQUE", est); novo = gravar(novo, "ESG", esg); novo = gravar(novo, "PESO", peso);
  return { html: novo, mudancas };
}

// ---------- GitHub ----------
const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), c => c.charCodeAt(0)));
function b64enc(str) { const b = new TextEncoder().encode(str); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }

async function github(env, path, init = {}) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { ...init, headers: {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "TremD-pedidos", "Content-Type": "application/json" } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(`GitHub ${r.status}: ${d.message || ""}`); e.status = r.status; throw e; }
  return d;
}

export async function baixarNoSite(env, itens, nomes, cods, ref) {
  if (!env.GITHUB_TOKEN) throw new Error("falta o GITHUB_TOKEN");
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const arq = await github(env, "contents/index.html?ref=main");
    const { html, mudancas } = baixarEstoque(b64dec(arq.content), itens, nomes, cods);
    if (!mudancas.length) return mudancas;
    const resumo = mudancas.map(m => `${m.cod} ${m.antes}→${m.depois}`).join(", ");
    try {
      await github(env, "contents/index.html", { method: "PUT", body: JSON.stringify({
        message: `Venda ${ref} pelo site: baixa de estoque (${resumo})`, content: b64enc(html), sha: arq.sha, branch: "main",
        committer: { name: "tremd-pedidos", email: "41898282+github-actions[bot]@users.noreply.github.com" } }) });
      return mudancas;
    } catch (e) { if (e.status !== 409 && e.status !== 422) throw e; } // alguém mexeu no site ao mesmo tempo: tenta de novo
  }
  throw new Error("o site mudou ao mesmo tempo 3 vezes");
}

// ---------- e-mail (Resend) ----------
export async function enviarEmail(env, { para, assunto, html, responderPara }) {
  if (!env.RESEND_API_KEY) throw new Error("falta a RESEND_API_KEY");
  const r = await fetch("https://api.resend.com/emails", { method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_REMETENTE || REMETENTE, to: [para], subject: assunto, html, reply_to: responderPara || undefined }) });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

// ---------- Asaas ----------
async function asaas(env, path) {
  const sandbox = (env.ASAAS_AMBIENTE || "sandbox") !== "producao";
  const api = env.ASAAS_URL || (sandbox ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3");
  const r = await fetch(api + path, { headers: { access_token: env.ASAAS_API_KEY, "User-Agent": "TremD-site" } });
  if (!r.ok) throw new Error(`Asaas ${path} ${r.status}`);
  return r.json();
}
const mascara = d => { d = String(d || "").replace(/\D/g, ""); return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : d; };
const agoraBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().replace(/^(\d+)-(\d+)-(\d+)T(\d+:\d+).*/, "$3/$2/$1 $4");

// ---------- webhook ----------
const EVENTOS = new Set(["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"]);

export async function webhookAsaas(req, env) {
  const token = req.headers.get("asaas-access-token") || "";
  if (!env.ASAAS_WEBHOOK_TOKEN || token !== env.ASAAS_WEBHOOK_TOKEN) return new Response("não autorizado", { status: 401 });
  const ev = await req.json().catch(() => null);
  const pg = ev && ev.payment;
  if (!pg || !EVENTOS.has(ev.event)) return new Response("ignorado");
  // cartão: CONFIRMED chega na hora; RECEIVED só 32 dias depois (e Pix chega direto como RECEIVED). Uma vez por venda:
  // parcelado gera um evento por parcela, então a chave é o parcelamento.
  const chave = "feito:" + (pg.installment || pg.id);
  if (env.PEDIDOS && await env.PEDIDOS.get(chave)) return new Response("já processado");
  if (env.PEDIDOS) await env.PEDIDOS.put(chave, ev.event, { expirationTtl: 90 * 86400 });
  try { await processar(env, pg); }
  catch (e) { console.log("erro venda", pg.id, e.stack || e); }
  return new Response("ok"); // sempre 200: erro aqui não pode travar a fila de avisos do Asaas
}

async function processar(env, pg) {
  const ped = pg.paymentLink && env.PEDIDOS ? await env.PEDIDOS.get("link:" + pg.paymentLink, "json") : null;
  let cli = {};
  try { cli = await asaas(env, "/customers/" + pg.customer); } catch (e) { console.log(e.message); }
  const n = ped ? ped.n : (pg.installmentCount || 1);
  const p = {
    ref: ped ? ped.ref : (pg.externalReference || pg.id), data: agoraBR(),
    parcelas: n, parcela: ped ? ped.par : pg.value, total: ped ? ped.tot : Math.round(pg.value * n * 100) / 100,
    produtos: ped ? ped.produtos : 0, entrega: ped ? ped.entrega : 0, retirada: ped ? ped.retirada : false,
    pix: pg.billingType === "PIX", impressora: !!(ped && ped.impressora), semJuros: !!(ped && (ped.impressora || ped.semJuros)),
    liquido: pg.netValue ? Math.round(pg.netValue * n * 100) / 100 : 0,
    cliente: { nome: (ped && ped.cliente && ped.cliente.nome) || cli.name || "", whats: (ped && ped.cliente && ped.cliente.whats) || cli.mobilePhone || cli.phone || "",
      email: cli.email || "", cpf: mascara(cli.cpfCnpj) },
    endereco: ped && ped.cliente ? ped.cliente.endereco : "",
    itens: ped ? ped.itens : [], descricao: pg.description || "",
    estoque: [], estoqueErro: "", olx: [],
    asaas: pg.invoiceUrl || "https://www.asaas.com/",
    comprovante: pg.transactionReceiptUrl || pg.invoiceUrl || "",
  };
  if (ped) {
    p.olx = ped.itens.filter(i => OLX[i.id]).map(i => `${i.cod} ${OLX[i.id]}`);
    const nomes = {}, cods = {}; for (const i of ped.itens) { nomes[i.id] = i.nome; cods[i.id] = i.cod; }
    Object.assign(nomes, ped.nomesRolos || {}); Object.assign(cods, ped.codsRolos || {});
    if (!ped.impressora) {
      try { p.estoque = await baixarNoSite(env, ped.itens.map(i => ({ id: i.id, q: i.q })), nomes, cods, p.ref); }
      catch (e) { p.estoqueErro = e.message; console.log("estoque", e.message); }
    } else p.estoqueErro = "impressora: tire do site à mão";
  }
  const erros = [];
  try { await enviarEmail(env, { para: env.EMAIL_LOJA || EMAIL_LOJA, assunto: `💰 Venda ${p.ref}: ${brl(p.total)} – ${p.cliente.nome || "cliente"}`, html: emailLoja(p), responderPara: p.cliente.email }); }
  catch (e) { erros.push(e.message); }
  if (p.cliente.email && ped) {
    try { await enviarEmail(env, { para: p.cliente.email, assunto: `Pedido ${p.ref} confirmado – TremD Impressões 3D`, html: emailCliente(p), responderPara: env.EMAIL_LOJA || EMAIL_LOJA }); }
    catch (e) { erros.push(e.message); }
  }
  if (erros.length) console.log("e-mail", erros.join(" | "));
}
