// node worker/teste-avisos.mjs — avise-me, avaliação e como conheceu, com o envio de e-mail simulado
import assert from "node:assert/strict";
import worker from "./src/index.js";
const O = "https://tremd3d.com.br", env = { RESEND_API_KEY: "x" };
let e = null, resend = 200;
globalThis.fetch = async (url, init) => { assert.equal(url, "https://api.resend.com/emails"); e = JSON.parse(init.body); return new Response("{}", { status: resend }); };
const manda = (rota, campos, origem = O) => worker.fetch(new Request("https://w" + rota, { method: "POST", headers: { Origin: origem }, body: JSON.stringify({ campos }) }), env);

assert.equal((await manda("/avise-me", { "Item": "PLA Azul (XD3D) [FIL-073]", "E-mail": "a@b.com", "Situação": "Chegando" })).status, 200);
assert.equal(e.subject, "Avise-me: PLA Azul (XD3D) [FIL-073]"); assert.equal(e.reply_to, "a@b.com");
assert.match(e.from, /avisos@tremd3d\.com\.br/); assert.deepEqual(e.to, ["tremd.impressoes3d@gmail.com"]);

const av = { "Nota geral (1 a 5)": "4", "Comentário": "bom\n<script>x</script>", "Apelido": "Zé", "E-mail": "z@b.com", "Autorizou publicar": "Sim (dez/2026)", "Intruso": "nada disso" };
assert.equal((await manda("/avaliacao", av)).status, 200);
assert.equal(e.subject, "Avaliação ★★★★☆ de Zé (pode publicar)"); assert.ok(!/<script>|nada disso/.test(e.html)); assert.match(e.html, /bom<br>/);
await manda("/avaliacao", { ...av, "Comentário": "(sem comentário)" }); assert.equal(e.subject, "Avaliação ★★★★☆ de Zé");

assert.equal((await manda("/origem", { "Como conheceu": "OLX", "Página": "/", "Aparelho": "Celular" })).status, 200);
assert.equal(e.subject, "Como conheceu a TremD: OLX"); assert.equal(e.reply_to, undefined);

e = null;
for (const [r, c] of [["/avise-me", { "Item": "x", "E-mail": "ruim" }], ["/avise-me", null], ["/avaliacao", { ...av, "Nota geral (1 a 5)": "9" }], ["/origem", {}]]) assert.equal((await manda(r, c)).status, 400);
assert.equal((await manda("/origem", { "Como conheceu": "OLX" }, "https://outro.com")).status, 403);
assert.equal((await manda("/outra", {})).status, 404);
assert.equal(e, null);
resend = 500; assert.equal((await manda("/origem", { "Como conheceu": "OLX" })).status, 502);
console.log("avisos: tudo certo");
