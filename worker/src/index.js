// TremD: cria o link de pagamento no cartão (Asaas) a partir do carrinho do site.
// A chave do Asaas fica só aqui, como segredo do Cloudflare (ASAAS_API_KEY). Nunca no site nem no repositório.
//
// Proteções:
// - só aceita pedidos vindos de tremd3d.com.br (CORS + Origin);
// - recalcula o valor aqui, com os preços lidos do próprio site no ar (o cliente não consegue mudar o preço);
// - limita a quantidade de chamadas por IP (binding RATE, se existir);
// - recusa itens esgotados, a combinar, fora do estoque ou pedidos grandes demais.

import { webhookAsaas, lerKits } from "./pedido.js";
import { receberOrcamento } from "./orcamento.js";
import { receberAviso, ROTAS_AVISO } from "./avisos.js";

// Taxas do cartão: as MESMAS do objeto CARTAO do index.html. Se mudar lá, mude aqui também.
// (Se ficarem diferentes, o servidor recusa o pedido com "valores mudaram" em vez de cobrar errado.)
export const CARTAO = { max: 12, fixa: 0.49, antecip: n => n === 1 ? 1.25 : 1.70, taxa: n => n === 1 ? 2.99 : n <= 6 ? 3.49 : 3.99 };
export function cartao(base, n) {
  const ant = CARTAO.antecip(n) * (n + 1) / 2 / 100, liq = base / (1 - ant);
  const tot = Math.ceil((liq + CARTAO.fixa) / (1 - CARTAO.taxa(n) / 100) * 100) / 100, par = Math.ceil(tot / n * 100) / 100;
  return { n, par, tot: Math.round(par * n * 100) / 100 };
}
// Entrega em Montes Claros: R$ 10, grátis a partir de R$ 250 (igual ao site)
export const entrega = total => total >= 250 ? 0 : 10;

const SITE = "https://tremd3d.com.br/";
const ORIGENS = ["https://tremd3d.com.br", "https://www.tremd3d.com.br"];
const MAX_TOTAL = 5000, MAX_QTD = 99;

// ---------- leitura dos preços do site ----------
const STR = String.raw`"(?:[^"\\]|\\.)*"`;
const ROW = new RegExp(String.raw`\[\s*"([A-Z]{3}-\d{3})"\s*,(?:\s*${STR}\s*,){5}\s*(null|\d+(?:\.\d+)?)`, "g");

export function lerCatalogo(html, agora = new Date()) {
  const ini = html.indexOf("const F = ["), fim = html.indexOf("const ALL");
  if (ini < 0 || fim < ini) throw new Error("catálogo não encontrado no site");
  const preco = {};
  for (const m of html.slice(ini, fim).matchAll(ROW)) preco[m[1]] = m[2] === "null" ? null : +m[2];
  const nomes = {}, cods = {};
  for (const m of html.slice(ini, fim).matchAll(new RegExp(String.raw`\[\s*"([A-Z]{3}-\d{3})"\s*,\s*(${STR})\s*,\s*(${STR})\s*,\s*(${STR})\s*,\s*(${STR})`, "g"))) {
    const v = [m[2], m[3], m[4], m[5]].map(s => JSON.parse(s));
    // F: tipo, marca, nome, hex · P: cat, tipo, marca, nome
    nomes[m[1]] = /^#/.test(v[3]) ? `${v[0]} ${v[2]} (${v[1]})` : `${v[3]} (${v[2]})`;
    // código visível no site (igual à função cod do index.html): PLA-021, PET-016; fracionados PLA*-001
    const fil = m[1].startsWith("FIL-"), fra = m[1].startsWith("FRA-"), tipo = fil ? v[0] : v[1];
    cods[m[1]] = fil || fra ? (tipo === "PETG" ? "PET" : tipo) + (fra ? "*" : "") + "-" + m[1].slice(4) : m[1];
  }
  const cat = id => id.startsWith("FIL-") ? "Filamentos" : id.startsWith("FRA-") ? "Fracionados" : "outro";
  // promoção por quantidade (com data de validade)
  let promo = {};
  const pa = html.match(/const PROMO_ATE = new Date\("([^"]+)"\)/), pr = html.match(/const PROMO = [^?]*\?\s*(\{.*?\})\s*:\s*\{\}\s*;/);
  if (pr && (!pa || agora <= new Date(pa[1]))) promo = JSON.parse(pr[1].replace(/([{,]\s*)([a-z]\w*)\s*:/g, '$1"$2":'));
  // desconto por quantidade fixo (sem data): {id: [[a partir de N, preço cada], ...]}
  const fx = html.match(/const FAIXAS = (\{.*?\});/);
  const faixas = fx ? JSON.parse(fx[1]) : {};
  // itens sem juros (o Thiago absorve a taxa): {id: até quantas parcelas}
  const sj = html.match(/const SEM_JUROS = (\{.*?\});/);
  const semJuros = sj ? JSON.parse(sj[1]) : {};
  const esg = new Set(JSON.parse((html.match(/const ESG = new Set\((\[.*?\])\)/) || [, "[]"])[1]));
  const estoque = JSON.parse((html.match(/const ESTOQUE = (\{.*?\});/) || [, "{}"])[1]);
  for (const [id, q] of Object.entries(estoque)) if (q <= 0) esg.add(id);
  // impressora à venda: paga sozinha, em até N parcelas SEM juros (o Thiago absorve a taxa)
  const im = html.match(/const IMPRESSORA = \{ id: "([A-Z]{3}-\d{3})", preco: (null|\d+(?:\.\d+)?), parcelas: (\d+) \};/);
  const impressora = im && im[2] !== "null" ? { id: im[1], preco: +im[2], parcelas: +im[3] } : null;
  if (Object.keys(preco).length < 20) throw new Error("poucos produtos lidos do site");
  return { preco, nomes, cods, promo, faixas, esg, estoque, cat, impressora, semJuros, kits: lerKits(html) };
}

// ---------- cálculo do pedido ----------
export function calcular(cat, itens, n, receberEmCasa = true) {
  if (!Array.isArray(itens) || !itens.length || itens.length > 60) throw erro("Pedido vazio ou grande demais.");
  if (!(Number.isInteger(n) && n >= 1 && n <= CARTAO.max)) throw erro("Número de parcelas inválido.");
  // impressora: sozinha no pedido, 1 unidade, sem taxa repassada, entrega combinada no WhatsApp
  const imp = cat.impressora;
  if (itens.some(it => it && /^PRT-/.test(String(it.id)))) {
    if (!imp || itens.length !== 1 || String(itens[0].id) !== imp.id) throw erro("Impressora indisponível ou junto com outros itens. Fale com a gente no WhatsApp.");
    if (itens[0].q !== 1) throw erro("Quantidade inválida para a impressora.");
    if (n > imp.parcelas) throw erro(`A impressora é em até ${imp.parcelas}x.`);
    const par = Math.round(imp.preco / n * 100) / 100;
    return { produtos: imp.preco, entrega: 0, retirada: false, impressora: true, n, par, tot: imp.preco,
      linhas: ["1x Impressora 3D Flashforge AD5X seminova + brinde 2 filamentos PLA (1 preto + 1 branco)"],
      det: [{ id: imp.id, cod: imp.id, nome: "Impressora 3D Flashforge AD5X seminova + brinde 2 PLA", q: 1, un: imp.preco }] };
  }
  let total = 0; const linhas = [], det = []; const vistos = new Set();
  for (const it of itens) {
    const id = String(it && it.id || ""), q = it && it.q;
    if (vistos.has(id)) throw erro("Item repetido no pedido."); vistos.add(id);
    if (!(id in cat.preco)) throw erro(`Produto ${id} não existe mais. Recarregue a página.`);
    if (cat.esg.has(id)) throw erro(`Produto ${id} esgotado. Recarregue a página.`);
    const max = id in cat.estoque ? cat.estoque[id] : cat.cat(id) === "Fracionados" ? 1 : MAX_QTD;
    if (!(Number.isInteger(q) && q >= 1 && q <= max)) throw erro(`Quantidade inválida para ${id}.`);
    const base = cat.preco[id];
    if (base == null) throw erro("Há item com valor a combinar: fale com a gente no WhatsApp.");
    const p = cat.promo[id]; let u = p && q >= p.min ? p.preco : base;
    const fx = cat.faixas && cat.faixas[id];
    if (fx) { u = base; for (const [m, pr] of fx) if (q >= m) u = pr; }
    total += u * q; linhas.push(`${q}x ${cat.nomes[id] || id}`);
    det.push({ id, cod: (cat.cods && cat.cods[id]) || id, nome: cat.nomes[id] || id, q, un: u, fracionado: cat.cat(id) === "Fracionados" });
  }
  total = Math.round(total * 100) / 100;
  if (total <= 0 || total > MAX_TOTAL) throw erro("Valor fora do limite para pagamento automático. Fale com a gente no WhatsApp.");
  const ent = receberEmCasa ? entrega(total) : 0;
  // sem juros só com o item sozinho no pedido (igual à função cartaoPed do index.html)
  const sj = itens.length === 1 && n <= ((cat.semJuros || {})[det[0].id] || 0), base = Math.round((total + ent) * 100) / 100;
  const c = sj ? { n, par: Math.round(base / n * 100) / 100, tot: base, semJuros: true } : cartao(base, n);
  return { produtos: total, entrega: ent, retirada: !receberEmCasa, ...c, linhas, det };
}

// dados de contato que o carrinho manda junto (nome, WhatsApp, endereço de entrega). Opcional: versões antigas do site não mandam.
export function limparCliente(c) {
  if (!c || typeof c !== "object") return null;
  const t = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, max);
  const r = { nome: t(c.nome, 80), whats: t(c.whats, 20), endereco: t(c.endereco, 300) };
  return r.nome || r.whats || r.endereco ? r : null;
}

function erro(msg, status = 400) { const e = new Error(msg); e.status = status; e.publico = true; return e; }

// ---------- servidor ----------
let cache = { em: 0, cat: null };
async function catalogo(env) {
  if (cache.cat && Date.now() - cache.em < 120000) return cache.cat;
  const r = await fetch(env.SITE_URL || SITE, { headers: { "User-Agent": "TremD-pagamento" }, cf: { cacheTtl: 60 } });
  if (!r.ok) throw new Error("site fora do ar: " + r.status);
  cache = { em: Date.now(), cat: lerCatalogo(await r.text()) };
  return cache.cat;
}

function cors(origin) {
  return { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", "Vary": "Origin" };
}
const json = (obj, status, origin) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...cors(origin) } });

function hojeMais(dias) { const d = new Date(Date.now() - 3 * 3600e3 + dias * 86400e3); return d.toISOString().slice(0, 10); }

export default {
  async fetch(req, env) {
    // GET / responde "ok" para conferir se o servidor está no ar
    // aviso do Asaas de pagamento confirmado (não vem do navegador, então fica antes da checagem de origem)
    if (req.method === "POST" && new URL(req.url).pathname === "/asaas") return webhookAsaas(req, env);
    if (req.method === "GET" && new URL(req.url).pathname === "/")
      return new Response(`TremD pagamento ok (${(env.ASAAS_AMBIENTE || "sandbox")}${env.ASAAS_API_KEY ? ", chave configurada" : ", SEM chave"})`);
    const origin = req.headers.get("Origin") || "";
    const extras = (env.ORIGENS_EXTRAS || "").split(",").map(s => s.trim()).filter(Boolean);
    const ok = ORIGENS.concat(extras).includes(origin);
    if (!ok) return new Response("origem não autorizada", { status: 403 });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    const rota = new URL(req.url).pathname;
    if (req.method !== "POST" || !["/link", "/orcamento", ...ROTAS_AVISO].includes(rota)) return json({ erro: "rota inválida" }, 404, origin);

    if (env.RATE) {
      const ip = req.headers.get("CF-Connecting-IP") || "x";
      const { success } = await env.RATE.limit({ key: ip });
      if (!success) return json({ erro: "Muitas tentativas. Espere um minuto e tente de novo." }, 429, origin);
    }
    if (rota !== "/link") {
      try {
        const body = await req.json().catch(() => null);
        return json(await (rota === "/orcamento" ? receberOrcamento(body, env) : receberAviso(rota, body, env)), 200, origin);
      }
      catch (e) {
        if (!e.publico) console.log(rota, e.message);
        return json({ erro: e.publico ? e.message : "Não consegui enviar agora. Mande pelo WhatsApp." }, e.status || 502, origin);
      }
    }
    if (!env.ASAAS_API_KEY) return json({ erro: "Pagamento automático ainda não configurado." }, 503, origin);

    try {
      const body = await req.json().catch(() => { throw erro("Pedido inválido."); });
      const r = calcular(await catalogo(env), body.itens, body.parcelas, body.entrega !== false);
      // o site mostra um total; se não bater com o daqui, algo mudou (preço, promoção, taxa): não cobra errado
      if (typeof body.total === "number" && Math.abs(body.total - r.tot) > 0.01)
        throw erro("Os valores mudaram. Recarregue a página e confira o pedido.", 409);

      const sandbox = (env.ASAAS_AMBIENTE || "sandbox") !== "producao";
      const api = env.ASAAS_URL || (sandbox ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3");
      const ref = "TD" + Date.now().toString(36).toUpperCase();
      const desc = (r.linhas.join(" · ") + (r.impressora ? ` · Em até ${r.n}x sem juros · Retirada/entrega combinada no WhatsApp` : r.retirada ? " · Retirada na TremD" : r.entrega ? ` · Entrega R$ ${r.entrega}` : " · Entrega grátis") + (r.semJuros && r.n > 1 ? ` · Em até ${r.n}x sem juros` : "")).slice(0, 480);
      const payload = {
        name: `Pedido TremD ${ref}`,
        description: desc,
        value: r.tot,
        billingType: "CREDIT_CARD",
        chargeType: r.n > 1 ? "INSTALLMENT" : "DETACHED",
        maxInstallmentCount: r.n,
        endDate: hojeMais(2),
        dueDateLimitDays: 1,
        notificationEnabled: false,
        externalReference: ref,
      };
      const resp = await fetch(api + "/paymentLinks", {
        method: "POST",
        headers: { "Content-Type": "application/json", "access_token": env.ASAAS_API_KEY, "User-Agent": "TremD-site" },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.url) {
        console.log("asaas erro", resp.status, JSON.stringify(data).slice(0, 500));
        return json({ erro: "Não consegui gerar o link agora. Mande o pedido no WhatsApp que a gente envia o link." }, 502, origin);
      }
      // guarda o carrinho para, quando o pagamento for confirmado, mandar os e-mails e baixar o estoque
      if (env.PEDIDOS && data.id) {
        const cat = await catalogo(env), rolos = {};
        for (const it of r.det) for (const id of Object.keys((cat.kits || {})[it.id] || {})) rolos[id] = 1;
        const ped = { ref, criado: Date.now(), itens: r.det, produtos: r.produtos, entrega: r.entrega, retirada: r.retirada, impressora: !!r.impressora, semJuros: !!r.semJuros,
          n: r.n, par: r.par, tot: r.tot, cliente: limparCliente(body.cliente),
          nomesRolos: Object.fromEntries(Object.keys(rolos).map(id => [id, cat.nomes[id] || id])),
          codsRolos: Object.fromEntries(Object.keys(rolos).map(id => [id, cat.cods[id] || id])) };
        try { await env.PEDIDOS.put("link:" + data.id, JSON.stringify(ped), { expirationTtl: 30 * 86400 }); }
        catch (e) { console.log("kv", e.message); }
      }
      return json({ url: data.url, ref, total: r.tot, parcelas: r.n, parcela: r.par, entrega: r.entrega, teste: sandbox }, 200, origin);
    } catch (e) {
      if (!e.publico) console.log("erro", e.stack || e);
      return json({ erro: e.publico ? e.message : "Erro ao gerar o link. Mande o pedido no WhatsApp." }, e.status || 500, origin);
    }
  },
};
