// node worker/teste-orcamento.mjs — pedido de orçamento, com o envio de e-mail simulado
import assert from "node:assert/strict";
import fs from "node:fs";
import worker from "./src/index.js";
const O = "https://tremd3d.com.br", env = { RESEND_API_KEY: "x", ASAAS_API_KEY: "x" };
let enviado = null, resend = 200;
globalThis.fetch = async (url, init) => { assert.equal(url, "https://api.resend.com/emails"); enviado = JSON.parse(init.body); return new Response("{}", { status: resend }); };
const manda = (body, origem = O, e = env) => worker.fetch(new Request("https://w/orcamento", { method: "POST", headers: { Origin: origem, "Content-Type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }), e);
const base = { numero: "ORC-2712-AB1C", campos: { "Nome": "Ana <b>Silva</b>", "WhatsApp": "(38) 99999-0000", "Quantidade": "3", "O que quer fazer": "Decoração", "Descrição": "linha 1\nlinha 2 <script>", "Intruso": "não pode" } };

let r = await manda(base);
assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true, numero: "ORC-2712-AB1C" });
assert.equal(r.headers.get("Access-Control-Allow-Origin"), O);
assert.deepEqual(enviado.to, ["tremd.impressoes3d@gmail.com"]); assert.match(enviado.from, /orcamentos@tremd3d\.com\.br/);
assert.match(enviado.subject, /^Orçamento ORC-2712-AB1C: Decoração, 3 un\./);
assert.ok(!/<script>|<b>Silva|Intruso/.test(enviado.html)); assert.match(enviado.html, /linha 1<br>linha 2/); assert.match(enviado.html, /wa\.me\/5538999990000/);
fs.writeFileSync(process.env.PREVIA || "/dev/null", enviado.html);
await manda({ ...base, campos: { ...base.campos, "WhatsApp": "", "E-mail": "ana@example.com" } }); assert.equal(enviado.reply_to, "ana@example.com");
await manda({ ...base, campos: { ...base.campos, "Nome": "Ana\r\nBcc: x@y.z" } }); assert.ok(!/[\r\n]/.test(enviado.subject));

enviado = null;
for (const ruim of ["isto não é json", {}, { ...base, numero: "x" }, { ...base, campos: { ...base.campos, WhatsApp: "12", "E-mail": "a@b.c,d@e.f" } }, { ...base, campos: { ...base.campos, Quantidade: "0" } }, { ...base, campos: { ...base.campos, Nome: {} } }])
  assert.equal((await manda(ruim)).status, 400);
assert.equal((await manda(base, "https://outro.com")).status, 403);
assert.equal((await manda(base, O, { ...env, RATE: { limit: async () => ({ success: false }) } })).status, 429);
assert.equal(enviado, null);
resend = 500; assert.equal((await manda(base)).status, 502);
console.log("orçamento: tudo certo");
