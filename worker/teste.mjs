// node worker/teste.mjs  → confere a leitura dos preços e o cálculo contra o index.html local
import fs from "node:fs"; import vm from "node:vm";
import { lerCatalogo, calcular, cartao } from "./src/index.js";
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const cat = lerCatalogo(html);
// referência: executa os arrays do próprio site
const js = html.slice(html.indexOf("const F = ["), html.indexOf("const CARR"));
const ctx = {}; vm.runInNewContext(js.replace(/const (F|P|ALL|PROMO|PROMO_ATE) =/g, "this.$1 =").replace(/document\.[^;]*;/g, ";").replace(/if \(new Date\(\) > PROMO_ATE\)[^\n]*/, ""), ctx);
const site = Object.fromEntries(ctx.ALL.map(f => [f.id, f.preco]));
let falhas = 0; const ok = (c, m) => { if (!c) { falhas++; console.log("FALHOU:", m); } };
ok(Object.keys(site).length === Object.keys(cat.preco).length, `qtd produtos ${Object.keys(site).length} vs ${Object.keys(cat.preco).length}`);
for (const [id, p] of Object.entries(site)) ok(cat.preco[id] === p, `${id}: site ${p}, lido ${cat.preco[id]}`);
ok(JSON.stringify(cat.promo) === JSON.stringify(ctx.PROMO), "promo " + JSON.stringify(cat.promo));
ok(cat.esg.has("FIL-006"), "esgotado lido");
// cálculo (com um rolo que tenha 2+ em estoque e sem promoção, para o teste não quebrar quando algo esgota)
const R = Object.keys(cat.preco).find(id => id.startsWith("FIL-") && !cat.esg.has(id) && cat.estoque[id] >= 2 && !cat.promo[id] && !cat.faixas[id] && cat.preco[id]);
const PR = cat.preco[R];
const r = calcular(cat, [{ id: R, q: 2 }], 3);
ok(r.produtos === 2 * PR && r.entrega === (2 * PR >= 250 ? 0 : 10) && r.tot === cartao(2 * PR + r.entrega, 3).tot, "pedido simples " + JSON.stringify(r));
const rr = calcular(cat, [{ id: R, q: 2 }], 3, false);
ok(rr.entrega === 0 && rr.tot === cartao(2 * PR, 3).tot && rr.retirada, "retirada sem entrega");
const t = (f, m) => { try { f(); ok(false, m); } catch (e) { ok(e.publico, m + ": " + e.message); } };
t(() => calcular(cat, [{ id: "FIL-006", q: 1 }], 1), "esgotado recusado");
t(() => calcular(cat, [{ id: "SRV-002", q: 1 }], 1), "a combinar recusado");
t(() => calcular(cat, [{ id: "FRA-001", q: 2 }], 1), "fracionado só 1");
t(() => calcular(cat, [{ id: "ACE-015", q: 9 }], 1), "estoque limitado");
t(() => calcular(cat, [{ id: R, q: 1 }], 13), "13 parcelas recusado");
t(() => calcular(cat, [{ id: "XXX-001", q: 1 }], 1), "produto inexistente");
t(() => calcular(cat, [{ id: R, q: 1.5 }], 1), "quantidade fracionada");
// desconto por quantidade (FAIXAS)
ok(calcular(cat, [{ id: "PAP-001", q: 9 }], 1, false).produtos === 9, "papel 9 folhas a 1");
ok(calcular(cat, [{ id: "PAP-001", q: 10 }], 1, false).produtos === 9, "papel 10 folhas a 0,90");
ok(calcular(cat, [{ id: "PAP-001", q: 25 }], 1, false).produtos === 20, "papel 25 folhas a 0,80");
ok(calcular(cat, [{ id: "PAP-009", q: 50 }], 1, false).produtos === 35, "pacote 50 a 35");
ok(calcular(cat, [{ id: "PAP-010", q: 50 }], 1, false).produtos === 37, "pacote 50 a 37");
ok(calcular(cat, [{ id: "PAP-005", q: 10 }], 1, false).produtos === 60, "adesivo sem faixa");
// impressora: 10x sem juros, valor cheio, sem entrega
ok(cat.impressora && cat.impressora.preco > 0 && cat.impressora.parcelas === 10, "impressora lida " + JSON.stringify(cat.impressora));
const ri = calcular(cat, [{ id: "PRT-001", q: 1 }], 10);
ok(ri.tot === cat.impressora.preco && ri.par === Math.round(cat.impressora.preco / 10 * 100) / 100 && ri.n === 10 && ri.entrega === 0, "impressora em 10x " + JSON.stringify(ri));
t(() => calcular(cat, [{ id: "PRT-001", q: 1 }], 11), "impressora em 11x recusada");
t(() => calcular(cat, [{ id: "PRT-001", q: 2 }], 10), "2 impressoras recusado");
t(() => calcular(cat, [{ id: "PRT-001", q: 1 }, { id: R, q: 1 }], 10), "impressora junto com filamento recusado");
t(() => calcular(cat, [{ id: "PRT-002", q: 1 }], 10), "outra impressora recusada");
t(() => calcular({ ...cat, impressora: null }, [{ id: "PRT-001", q: 1 }], 10), "impressora vendida recusada");
// sem juros: item sozinho, até N parcelas, valor cheio; fora disso a taxa volta
const cj = { ...cat, esg: new Set(), estoque: { ...cat.estoque, "ACE-024": 1 } }, pj = cat.preco["ACE-024"];
const s3 = calcular(cj, [{ id: "ACE-024", q: 1 }], 3);
ok(cat.semJuros["ACE-024"] === 3 && s3.tot === pj && s3.par === Math.round(pj / 3 * 100) / 100 && s3.semJuros && s3.entrega === 0, "3x sem juros " + JSON.stringify(s3));
ok(calcular(cj, [{ id: "ACE-024", q: 1 }], 4).tot === cartao(pj, 4).tot, "4x com taxa");
ok(calcular(cj, [{ id: "ACE-024", q: 1 }, { id: R, q: 1 }], 3).tot === cartao(pj + PR, 3).tot, "com outro item, com taxa");
t(() => calcular(cj, [{ id: "ACE-024", q: 2 }], 3), "só 1 em estoque");
// kits: no cartão vale o preço cheio (os 5% do kit são só no Pix) e kit com rolo esgotado some
ok(cat.preco["KIT-001"] === 190 && cat.nomes["KIT-001"] === "PLA Kit 2 Pretos (Yugmcoce)", "kit lido " + cat.preco["KIT-001"] + " " + cat.nomes["KIT-001"]);
ok(calcular(cat, [{ id: "KIT-004", q: 1 }], 1, false).produtos === 180, "kit PETG cheio no cartão");
for (const k of ctx.ALL.filter(f => f.rolos)) ok(k.preco === Object.entries(k.rolos).reduce((s, [id, n]) => s + site[id] * n, 0), `${k.id}: preço cheio = soma dos rolos`);
console.log(Object.keys(cat.preco).length, "produtos lidos;", falhas ? falhas + " falha(s)" : "tudo certo");
process.exit(falhas ? 1 : 0);
