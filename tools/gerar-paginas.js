// Gera as páginas de cada filamento (filamento/*.html), a lista (filamento/index.html),
// o feed do Google Merchant Center (feed-google.xml) e o sitemap.xml a partir dos dados do index.html.
// Roda sozinho no GitHub (Actions) a cada mudança no index.html. Para rodar à mão: node tools/gerar-paginas.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const RAIZ = path.join(__dirname, "..");
const SITE = "https://tremd3d.com.br";
const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");

// 1) pega o trecho de dados do script principal (de "const F = [" até as taxas do cartão) e executa isolado
const ini = html.indexOf("const F = [");
const fim = html.indexOf("// Link de pagamento automático", ini);
if (ini < 0 || fim < 0) throw new Error("Não achei os dados (const F / // Link de pagamento automático) no index.html");
const codigo = html.slice(ini, fim) + "\n;({F,P,KITS,ESG,ESTOQUE,CHEG,CHEG_ATE,IMG,REAL,REAL_PRIMEIRO,VIDEO,APELIDO,LABEL,cartao,CARTAO,baixou,porCor})";
const nada = () => null;
const ctx = vm.createContext({ document: { querySelector: nada, getElementById: nada, querySelectorAll: () => [] }, console, Date, Math, JSON, Object, Array, Set, Number, String });
const D = vm.runInContext(codigo, ctx);

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const tira = s => String(s).replace(/<[^>]+>/g, "");
const num = v => v.toLocaleString("pt-BR", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
const brl = v => "R$ " + num(v);
const slug = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const cod = f => (f.tipo === "PETG" ? "PET" : f.tipo) + "-" + f.id.slice(4);
const fotos = id => (D.REAL_PRIMEIRO.has(id) ? [D.REAL[id], D.IMG[id]] : [D.IMG[id], D.REAL[id]]).flatMap(x => x || []).filter(s => /\.(jpe?g|png|webp)$/i.test(s));
// peso/diâmetro só onde temos certeza (TPU fica sem, até conferir)
const medida = f => f.tipo === "TPU" ? "" : " 1,75 mm 1 kg";
const url = f => `${SITE}/filamento/${slug(`${f.tipo} ${f.nome} ${f.marca}`)}-${f.id.toLowerCase()}.html`;
const arq = f => url(f).replace(SITE + "/", "");

// outro nome da cor (APELIDO no index.html), para quem procura assim
const tambem = f => D.APELIDO[f.id] ? ` Também procurado como ${D.APELIDO[f.id]}.` : "";
// item que mudou de nome: o endereço antigo redireciona para a página atual
const ANTIGAS = {"pla-azul-silk-masterprint-fil-025.html":"FIL-097", "pla-laranja-sunrise-masterprint-fil-146.html":"FIL-146","pla-dourado-hyper-speed-digital-qualy-fil-074.html":"FIL-074", "pla-azul-claro-onyon-3d-fil-035.html": "FIL-035", "petg-vinho-easy-print-fil-116.html": "FIL-116",
  "pla-matte-branco-sol3d-fil-122.html": "FIL-122",
  "pla-matte-preto-sol3d-fil-123.html": "FIL-123",
  "pla-matte-cinza-sol3d-fil-124.html": "FIL-124",
  "pla-matte-marrom-sol3d-fil-125.html": "FIL-125",
  "pla-matte-pele-sol3d-fil-126.html": "FIL-126",
  "pla-matte-vermelho-sol3d-fil-127.html": "FIL-127",
  "pla-matte-azul-sol3d-fil-128.html": "FIL-128",
  "pla-matte-verde-sol3d-fil-129.html": "FIL-129",
  "pla-matte-prata-sol3d-fil-130.html": "FIL-130",
  "pla-matte-dourado-sol3d-fil-131.html": "FIL-131" };

function situacao(f) {
  if (D.ESG.has(f.id)) return { txt: "Esgotado", g: "out_of_stock", s: "https://schema.org/OutOfStock", cls: "esg" };
  const q = D.ESTOQUE[f.id];
  if (D.CHEG.has(f.id)) { const d = D.CHEG_ATE[f.id]; return { txt: "Chegando" + (d ? ` (previsão até ${d})` : "") + " – reserve pelo WhatsApp", g: "out_of_stock", s: "https://schema.org/PreOrder", cls: "cheg" }; }
  if (q > 0) return { txt: `Em estoque: ${String(q).padStart(2, "0")} un.`, g: "in_stock", s: "https://schema.org/InStock", cls: "ok" };
  return { txt: "Em estoque", g: "in_stock", s: "https://schema.org/InStock", cls: "ok" };
}

const SOBRE = {
  PLA: "O PLA é o filamento mais fácil de imprimir: quase não empena, tem pouco cheiro e dá ótimo acabamento. Ideal para peças decorativas, miniaturas, protótipos, brinquedos e lembrancinhas.",
  PETG: "O PETG é mais resistente e um pouco flexível, aguenta mais calor e umidade que o PLA e quase não empena. Bom para peças funcionais, suportes, utilidades e peças que ficam ao ar livre.",
  ABS: "O ABS é resistente a impacto e a calor, bom para peças técnicas e funcionais. Pede mesa aquecida e, de preferência, impressora fechada.",
  TPU: "O TPU é um filamento flexível, parecido com borracha: bom para capinhas, pés de apoio, vedações e peças que precisam dobrar sem quebrar."
};

const CSS = `:root{--bg:#fafaf8;--ink:#111;--muted:#5d5a55;--line:#e7e4df;--or:#f7931e;--ori:#a85500;--ors:#fff1e0;--wa:#1fa855}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif}
a{color:var(--ori)}.wrap{max-width:980px;margin:0 auto;padding:0 18px}
header{background:#fff;border-bottom:1px solid var(--line)}header .wrap{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px}
.logo{font:900 22px/1 "Archivo","Arial Black",sans-serif;color:var(--ink);text-decoration:none}.logo b{color:var(--or)}
nav a{font-weight:600;text-decoration:none;margin-left:14px;font-size:15px}
.crumb{font-size:14px;color:var(--muted);margin:16px 0 8px}.crumb a{color:var(--muted)}
h1{font:800 clamp(24px,4vw,34px)/1.15 "Archivo","Arial Black",sans-serif;margin:6px 0 14px}
.prod{display:grid;grid-template-columns:1fr 1fr;gap:28px;align-items:start}@media(max-width:720px){.prod{grid-template-columns:1fr}}
.fotos{display:grid;gap:10px}@media(max-width:720px){.fotos{grid-auto-flow:column;grid-auto-columns:88%;overflow-x:auto;scroll-snap-type:x mandatory}.fotos img{scroll-snap-align:start}}.fotos img{width:100%;border-radius:14px;background:#fff;border:1px solid var(--line);aspect-ratio:1;object-fit:contain}
.fotos video{display:block;width:100%;border-radius:14px;border:1px solid var(--line);aspect-ratio:1;object-fit:cover;scroll-snap-align:start}
.box{background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px}
.preco{font:900 38px/1 "Archivo","Arial Black",sans-serif}.preco small{font-size:18px;margin-right:4px}.pix{color:var(--wa);font-weight:700;font-size:15px;margin-left:8px}
.baixou{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-bottom:10px;font-size:14px}.baixou b{background:#128a4a;color:#fff;padding:5px 10px;border-radius:7px}.baixou s{color:var(--muted)}
.cred{color:var(--muted);font-size:15px;margin:6px 0 12px}
.sit{display:inline-block;font-weight:700;border-radius:999px;padding:4px 12px;font-size:14px;margin-bottom:14px}.sit.ok{background:#e6f6ec;color:#11703a}.sit.esg{background:#f1f0ee;color:#5d5a55}.sit.cheg{background:var(--ors);color:var(--ori)}
.btn{display:block;text-align:center;font-weight:800;text-decoration:none;border-radius:12px;padding:14px;margin-top:10px;font-size:17px}
.btn.buy{background:var(--or);color:#111}.btn.wa{background:var(--wa);color:#fff}.btn.off{background:#eee;color:#777;pointer-events:none}
dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:16px 0 0;font-size:15px}dt{color:var(--muted)}dd{margin:0;font-weight:600}
.sw{display:inline-block;width:14px;height:14px;border-radius:50%;border:1px solid #0002;vertical-align:-2px;margin-right:6px}
section{margin:30px 0}h2{font:800 22px/1.2 "Archivo","Arial Black",sans-serif;margin:0 0 10px}
.lista{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px;list-style:none;padding:0;margin:0}
.lista a{display:flex;gap:10px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px;text-decoration:none;color:var(--ink);font-size:14px;height:100%}
.lista img{width:54px;height:54px;object-fit:contain;border-radius:8px;flex:none}.lista b{display:block}.lista span{color:var(--muted)}
footer{border-top:1px solid var(--line);background:#fff;margin-top:40px;padding:22px 0;font-size:14px;color:var(--muted)}`;

const topo = `<header><div class="wrap"><a class="logo" href="/">Trem<b>D</b></a><nav><a href="/filamento/">Filamentos</a><a href="/#produtos">Catálogo</a><a href="https://wa.me/5538999811981" target="_blank" rel="noopener">WhatsApp</a></nav></div></header>`;
const rodape = `<footer><div class="wrap">TremD Impressões 3D · Loja de filamento 3D em Montes Claros – MG (MOC) · WhatsApp <a href="https://wa.me/5538999811981">(38) 99981-1981</a> · Entrega em Montes Claros: R$ 10, grátis acima de R$ 250 · Pix (CNPJ 65.095.373/0001-39) ou cartão em até 12x · <a href="/impressao-3d-montes-claros.html">Impressão 3D sob encomenda</a> · <a href="/politicas.html">Trocas, devoluções e entrega</a></div></footer>`;
const cab = (titulo, desc, canon, img, ld) => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${canon}">
<meta name="theme-color" content="#f7931e"><meta property="og:type" content="${canon.endsWith('/filamento/') ? "website" : "product"}"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="TremD Impressões 3D">
<meta property="og:title" content="${esc(titulo)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canon}">${img ? `<meta property="og:image" content="${img}">` : ""}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@800;900&family=Inter:wght@400;600;700&display=swap">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<style>${CSS}</style></head><body>${topo}`;

// Filamento com preço ainda não definido (preco null) fica fora das páginas, do feed e do sitemap.
// Chegando com o preço guardado (semPreco no index.html) tem página, mas sem valor, e fica fora do feed do Google, que exige preço.
// nas listas de filamento: a mesma ordem por cor do site (disponíveis, chegando, esgotados)
const st = f => D.ESG.has(f.id) ? 2 : D.CHEG.has(f.id) ? 1 : 0;
const ordemLista = (a, b) => st(a) - st(b) || D.porCor(a, b);
const fil = D.F.filter(f => f.cat === "Filamentos" && (f.preco != null || f.semPreco));
const ordem = (a, b) => D.ESG.has(a.id) - D.ESG.has(b.id) || a.tipo.localeCompare(b.tipo) || a.nome.localeCompare(b.nome, "pt-BR");
const LOJA = { "@type": "Store", "name": "TremD Impressões 3D", "url": SITE + "/" };
const itemLista = f => { const im = fotos(f.id)[0]; return `<li><a href="/${arq(f)}">${im ? `<img src="/${im}" alt="" loading="lazy">` : `<span class="sw" style="background:${f.hex};width:54px;height:54px;border-radius:8px"></span>`}<span><b>${esc(f.tipo)} ${esc(f.nome)}</b>${esc(f.marca)} · ${D.ESG.has(f.id) ? "Esgotado" : f.semPreco ? "Chegando" : brl(f.preco) + " no Pix"}</span></a></li>`; };

fs.rmSync(path.join(RAIZ, "filamento"), { recursive: true, force: true });
fs.mkdirSync(path.join(RAIZ, "filamento"));

// Título que aparece no Google: a versão mais completa que cabe em ~60 letras (depois disso o Google corta).
// Dois itens com o mesmo nome e marca levam o código para não repetir o título.
const nomeCheio = f => `${f.tipo} ${f.nome} ${f.marca}`.replace("PLA PLA+", "PLA+");
function tituloDe(f) {
  const n = nomeCheio(f) + (fil.some(o => o !== f && nomeCheio(o) === nomeCheio(f)) ? ` (${cod(f)})` : ""), kg = medida(f) ? " 1 kg" : "";
  const curto = nomeCheio({ ...f, nome: f.nome.replace(/\s*\([^)]*\)| ·.*/g, "") });
  const op = [`Filamento ${n}${kg} em Montes Claros | TremD`, `Filamento ${n}${kg} em Montes Claros`, `Filamento ${n} em Montes Claros`, `${n} em Montes Claros`, `Filamento ${curto} em Montes Claros`];
  return op.find(t => t.length <= 60) || `${curto} em Montes Claros`;
}

for (const f of fil) {
  const st = situacao(f), ims = fotos(f.id), aca = D.LABEL[f.acab] || "";
  const nomeLongo = `Filamento ${f.tipo} ${f.nome} ${f.marca}${medida(f)}`;
  const titulo = tituloDe(f);
  const c1 = f.semPreco ? null : D.cartao(f.preco, 1), c12 = f.semPreco ? null : D.cartao(f.preco, D.CARTAO.max);
  const desc = `${nomeLongo}${f.semPreco ? "" : ` por ${brl(f.preco)} no Pix`}, ${st.g === "in_stock" ? "pronta entrega" : st.txt.toLowerCase()} em Montes Claros – MG (MOC). Entrega na cidade ou retirada. Cartão em até 12x.`;
  const ld = { "@context": "https://schema.org", "@type": "Product", "name": nomeLongo, "sku": cod(f), "brand": { "@type": "Brand", "name": f.marca }, "color": f.nome, "material": f.tipo,
    "description": `${SOBRE[f.tipo] || ""} ${medida(f) ? "Rolo de 1 kg, diâmetro 1,75 mm" : "Rolo"}${aca ? ", acabamento " + aca.toLowerCase() : ""}.${tambem(f)}`.trim(),
    "image": ims.map(s => `${SITE}/${s}`), "url": url(f),
    ...(f.semPreco ? {} : { "offers": { "@type": "Offer", "price": f.preco.toFixed(2), "priceCurrency": "BRL", "availability": st.s, "itemCondition": "https://schema.org/NewCondition", "url": url(f), "seller": LOJA,
      "areaServed": { "@type": "City", "name": "Montes Claros" } } }) };
  const msg = encodeURIComponent(`Olá! Tenho interesse no filamento ${f.tipo} ${f.nome} ${f.marca} (${cod(f)}) que vi no site.`);
  const outros = fil.filter(o => o.id !== f.id && o.tipo === f.tipo && !D.ESG.has(o.id)).slice(0, 8);
  const vid = D.VIDEO[f.id] ? `<video src="/${D.VIDEO[f.id]}"${[].concat(D.REAL[f.id] || [])[0] ? ` poster="/${[].concat(D.REAL[f.id])[0]}"` : ""} muted loop playsinline autoplay controls preload="none" aria-label="Vídeo real do filamento ${esc(f.tipo)} ${esc(f.nome)} ${esc(f.marca)}"></video>` : "";
  const page = cab(titulo, desc, url(f), ims[0] ? `${SITE}/${ims[0]}` : "", ld) + `
<main class="wrap">
<div class="crumb"><a href="/">Início</a> › <a href="/filamento/">Filamentos em Montes Claros</a> › ${esc(f.tipo)}</div>
<div class="prod">
  <div class="fotos">${vid}${ims.length ? ims.map((s, k) => `<img src="/${s}" alt="${k ? "Foto real do" : ""} filamento ${esc(f.tipo)} ${esc(f.nome)} ${esc(f.marca)}" ${k ? 'loading="lazy"' : ""}>`).join("") : `<div class="box" style="aspect-ratio:1;display:grid;place-items:center"><span class="sw" style="background:${f.hex};width:60%;height:60%"></span></div>`}</div>
  <div>
    <h1>Filamento ${esc(f.tipo)} ${esc(f.nome)} ${esc(f.marca)}</h1>
    <span class="sit ${st.cls}">${esc(st.txt)}</span>
    <div class="box">
      ${D.baixou(f) && st.cls !== "esg" ? `<div class="baixou"><b>▼ Baixou de preço</b><s>era ${brl(D.baixou(f))}</s></div>` : ""}
      ${f.semPreco ? `<div class="preco"><small>R$</small>???</div>
      <div class="cred">Preço na chegada</div>` : `<div class="preco"><small>R$</small>${num(f.preco)}<span class="pix">no Pix</span></div>
      <div class="cred">💳 Crédito ${brl(c1.tot)} ou até ${c12.n}x de ${brl(c12.par)}</div>`}
      ${st.cls === "esg" ? `<span class="btn off">Esgotado</span>` : st.cls === "cheg" ? "" : `<a class="btn buy" href="/?comprar=${f.id}">Comprar</a>`}
      <a class="btn wa" href="https://wa.me/5538999811981?text=${msg}" target="_blank" rel="noopener">${st.cls === "esg" ? "Avise quando chegar (WhatsApp)" : st.cls === "cheg" ? "Reservar pelo WhatsApp" : "Pedir pelo WhatsApp"}</a>
      <dl><dt>Material</dt><dd>${esc(f.tipo)}</dd><dt>Marca</dt><dd>${esc(f.marca)}</dd><dt>Cor</dt><dd><span class="sw" style="background:${f.hex}"></span>${esc(f.nome)}</dd>${aca ? `<dt>Acabamento</dt><dd>${esc(aca)}</dd>` : ""}${medida(f) ? "<dt>Peso</dt><dd>1 kg</dd><dt>Diâmetro</dt><dd>1,75 mm</dd>" : ""}<dt>Código</dt><dd>${cod(f)}</dd></dl>
    </div>
  </div>
</div>
<section><h2>Sobre o ${esc(f.tipo)}</h2><p>${SOBRE[f.tipo] || ""}${esc(tambem(f))}</p>
<p>A TremD é uma loja de filamento 3D em Montes Claros – MG. Entregamos na cidade (R$ 10, grátis acima de R$ 250) ou você retira com a gente. Pagamento no Pix ou no cartão em até 12x.</p></section>
${outros.length ? `<section><h2>Outros filamentos ${esc(f.tipo)} a pronta entrega</h2><ul class="lista">${outros.map(itemLista).join("")}</ul></section>` : ""}
</main>${rodape}<script src="/origem.js"></script></body></html>
`;
  fs.writeFileSync(path.join(RAIZ, arq(f)), page);
}

for (const [antiga, id] of Object.entries(ANTIGAS)) {
  const f = fil.find(x => x.id === id), destino = f ? url(f) : `${SITE}/filamento/`;
  if (f && arq(f) === `filamento/${antiga}`) continue;
  fs.writeFileSync(path.join(RAIZ, "filamento", antiga), `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Página mudou de endereço | TremD</title><link rel="canonical" href="${destino}"><meta http-equiv="refresh" content="0; url=${destino}"></head>
<body><p>Esta página mudou de endereço: <a href="${destino}">abrir a página atual</a>.</p><script src="/origem.js"></script></body></html>
`);
}

// links do botão de compartilhar (Thiago, 29/12): uma página curta por item que não é rolo cheio (fracionado em filamento/, o resto em ver/)
// e uma por categoria, para o filtro. Mostram a foto na prévia do WhatsApp e abrem a home parada no item ou com o filtro.
// Fora do Google (noindex) e do sitemap. Sem canonical nem meta refresh, para o WhatsApp não trocar a foto pela da página inicial.
fs.rmSync(path.join(RAIZ, "ver"), { recursive: true, force: true });
fs.mkdirSync(path.join(RAIZ, "ver"), { recursive: true });
const ponte = (arquivo, nome, desc, img, destino, js) => fs.writeFileSync(path.join(RAIZ, arquivo), `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(nome)} | TremD</title><meta name="robots" content="noindex"><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="TremD Impressões 3D"><meta property="og:title" content="${esc(nome)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}/${arquivo}"><meta property="og:image" content="${SITE}/${img}">
<script>location.replace(${js || JSON.stringify(destino)})</script></head>
<body><p><a href="${esc(destino)}">Ver ${esc(nome)} no site da TremD</a></p></body></html>
`);
const PADRAO = "img/PRT-001.jpg";
const capa = f => (f.rolos ? Object.keys(f.rolos).flatMap(fotos) : fotos(f.id))[0] || PADRAO;
const outrosItens = D.P.concat(D.KITS, D.F.filter(f => !fil.includes(f)));
for (const f of outrosItens) {
  const nome = f.cat === "Fracionados" ? `Filamento ${f.tipo} ${f.nome} ${f.marca} (fracionado)` : f.cat === "Filamentos" ? `Filamento ${f.tipo} ${f.nome} ${f.marca}` : f.rolos ? `${f.nome} ${f.tipo} ${f.marca}` : f.nome;
  const valor = f.rolos ? f.pix : f.preco;
  const sit = D.ESG.has(f.id) ? (f.cat === "Fracionados" ? "Vendido." : "Esgotado.") : f.semPreco ? "Chegando, preço na chegada." : valor != null ? `${brl(valor)} no Pix.` : "Valor a combinar.";
  ponte(`${f.cat === "Fracionados" ? "filamento" : "ver"}/${f.id.toLowerCase()}.html`, nome, `${sit} TremD, Montes Claros – MG.`, capa(f), `/?cor=${f.id}&link=1`);
}
const doGrupo = t => fil.concat(outrosItens).filter(f => t === "Todos" || f.tipo === t || f.cat === t);
for (const t of ["Todos", "PLA", "PETG", "ABS", "TPU", ...new Set(outrosItens.map(f => f.cat))]) {
  const s = slug(t), ex = doGrupo(t).find(f => !D.ESG.has(f.id) && capa(f) !== PADRAO), previa = `img/cor/previa-${s}.jpg`;
  ponte(`ver/lista-${s}.html`, t === "Todos" ? "Produtos para impressão 3D" : /^(PLA|PETG|ABS|TPU)$/.test(t) ? `Filamentos ${t}` : t, "Veja a seleção no site da TremD, Montes Claros – MG.",
    fs.existsSync(path.join(RAIZ, previa)) ? previa : ex ? capa(ex) : PADRAO, `/?lista=${s}`, `"/?lista=${s}"+(location.search?"&"+location.search.slice(1):"")`);
}

// lista de todos os filamentos
const tipos = [...new Set(fil.map(f => f.tipo))];
const ldLista = { "@context": "https://schema.org", "@type": "ItemList", "name": "Filamentos 3D em Montes Claros", "itemListElement": fil.filter(f => !D.ESG.has(f.id)).sort(ordemLista).map((f, i) => ({ "@type": "ListItem", "position": i + 1, "url": url(f) })) };
fs.writeFileSync(path.join(RAIZ, "filamento/index.html"), cab("Filamento 3D em Montes Claros – PLA, PETG, ABS e TPU | TremD", "Loja de filamento 3D em Montes Claros – MG (MOC): PLA, PETG, ABS e TPU a pronta entrega, perto de você. Preço no Pix, cartão em até 12x e entrega na cidade.", `${SITE}/filamento/`, "", ldLista) + `
<main class="wrap">
<div class="crumb"><a href="/">Início</a> › Filamentos</div>
<h1>Filamento 3D em Montes Claros – MG</h1>
<p>Procurando filamento perto de você em Montes Claros (MOC)? A TremD tem filamento PLA, PETG, ABS e TPU a pronta entrega, com entrega na cidade ou retirada. Veja abaixo todas as cores, com preço no Pix. Para comprar, abra o filamento e toque em <b>Comprar</b>, ou chame no <a href="https://wa.me/5538999811981">WhatsApp</a>.</p>
${tipos.map(t => `<section><h2>Filamento ${t} em Montes Claros</h2><ul class="lista">${fil.filter(f => f.tipo === t).sort(ordemLista).map(itemLista).join("")}</ul></section>`).join("\n")}
</main>${rodape}<script src="/origem.js"></script></body></html>
`);

// paleta de cores: cores/pla/ e cores/petg/, um link para cada material (Thiago, 29/12). Só o que está em estoque: vendeu, some sozinho.
// Fora do menu, do Google (noindex) e do sitemap: é para mandar o link no WhatsApp. A amostra vem de img/cor/<id>.jpg (tools/recortar-cores.py); sem ela, entra o tom do cadastro.
const LOGO = (() => { const i = html.indexOf("M8516 6337"), a = html.lastIndexOf("<svg", i); return html.slice(a, html.indexOf("</svg>", i) + 6); })();
const nomeCurto = f => f.nome.replace(/ · .*| \([^)]*\)/g, "").replace(/^Outlet /, "").replace(/ Safira e Dourado|Hyper Speed ?/g, "").replace("Tricolor Silk Ametista,", "Tricolor").trim();
// nome embaixo do código, em até duas linhas (Thiago, 29/12)
const nomeCartao = f => nomeCurto(f).replace(/^Duo Color Silk /, "Duo ").replace(/^Rainbow Rosa, Amarelo e Verde$/, "Rainbow Amarelo").replace(/^Rainbow Rosa e Verde$/, "Rainbow Rosa").replace("Fluorescente", "Fluor").replace(/^Branco Off White Velvet$/, "Off White Velvet").replace("Azul Shadow e Preto", "Azul e Preto").replace(/^HT Tons de Cinza$/, "Tons de Cinza").replace(/Translúcid([oa])/, "Transl.").replace(/ Premium|^Premium /, "").replace(/^Transl\. (.+)$/, "$1 Transl.").replace(/^Tricolor$/, "Tricolor Silk");
const vazios = [];
const amostra = f => { const s = `img/cor/${f.id}.jpg`; if (fs.existsSync(path.join(RAIZ, s))) return "/" + s; vazios.push(cod(f)); return ""; };
const codF = f => cod(f).replace("-", f.cat === "Fracionados" ? "*-" : "-");
// Só o menu do site em cima e as cores (Thiago, 29/12): a altura da amostra se ajusta para caber tudo numa tela. --l8/--l12 = quantas linhas dá com 8 ou 12 colunas; no celular são 5 colunas, para o nome caber.
const PALETA_CSS = `*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:#fff;color:#111;font:16px/1.4 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.w{max-width:1320px;margin:0 auto;padding:0 8px}
header{border-bottom:3px solid #f7931e}header .w{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 14px;padding-top:6px}
header svg{display:block;height:32px;width:auto}.ab{display:flex;gap:6px}.ab a{font-weight:800;font-size:15px;line-height:1.2;text-decoration:none;color:#111;border:2px solid #111;border-radius:999px;padding:4px 14px}.ab a[aria-current]{background:#111;color:#fff}
.mn{order:2;flex:1 0 100%;display:flex;gap:16px;overflow-x:auto;scrollbar-width:none;padding:5px 1px 6px}.mn::-webkit-scrollbar{display:none}.mn a{flex:none;color:#111;text-decoration:none;font-weight:700;font-size:13.5px;line-height:20px}.mn a:hover{color:#a85500}
h1{font-size:14px;line-height:20px;margin:4px 2px;font-weight:800}h1 small{font-weight:500;font-size:12.5px;color:#5d5a55}
h2{font-size:14px;line-height:20px;margin:8px 2px 4px;font-weight:800}
ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px 6px;--h:52px}
li a{display:block;text-align:center;text-decoration:none;color:#111;border-radius:9px}li a:focus-visible{outline:3px solid #f7931e;outline-offset:2px}
li i{display:block;height:var(--h);border-radius:9px;background-size:cover;background-position:center;box-shadow:inset 0 0 0 1px #0003}
.bola li i{width:var(--h);max-width:100%;margin:0 auto;border-radius:50%}
li b{display:block;font-size:clamp(10.5px,3vw,13px);line-height:16px;font-weight:800;white-space:nowrap;letter-spacing:-.3px}li span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:clamp(10px,2.8vw,12px);line-height:12.5px;min-height:25px;color:#33312e;letter-spacing:-.2px}
.n{font-size:13px;color:#5d5a55;margin:10px 2px}.bt{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
.bt>*{flex:1 1 200px;text-align:center;font:800 15px/1.2 Inter,system-ui,sans-serif;text-decoration:none;color:#111;border:2px solid #f7931e;background:#f7931e;border-radius:12px;padding:11px;cursor:pointer}.bt button{background:#fff;border-color:#111}
@media(min-width:600px){ul{grid-template-columns:repeat(8,minmax(0,1fr));gap:8px 10px;--h:clamp(48px,calc((100svh - 120px)/var(--l8) - 54px),72px)}li b{line-height:18px}li span{font-size:12px;line-height:14px;min-height:28px}}
@media(min-width:900px){.w{padding:0 20px}header .w{flex-wrap:nowrap;padding-top:8px;padding-bottom:8px}header svg{height:40px}.mn{flex:1 1 auto;order:0;justify-content:center;gap:24px;padding:0}.mn a{font-size:15px}.ab{order:1}
ul{grid-template-columns:repeat(12,minmax(0,1fr));gap:6px 12px;--h:clamp(42px,calc((100svh - 212px)/var(--l12) - 53px),92px)}li b{font-size:14px;line-height:19px}h1{font-size:17px;margin:8px 2px 6px;line-height:22px}h1 small{font-size:14px}
.n{display:inline-block;margin:10px 16px 14px 2px}.bt{display:inline-flex;margin:8px 0 14px}.bt>*{flex:none;padding:8px 18px;font-size:14px}}`;
fs.rmSync(path.join(RAIZ, "cores"), { recursive: true, force: true });
for (const [tipo, outro] of [["PLA", "PETG"], ["PETG", "PLA"]]) {
  const temos = l => l.filter(f => f.tipo === tipo && st(f) === 0).sort(D.porCor);
  const rolos = temos(D.F.filter(f => f.cat === "Filamentos")), frac = temos(D.P.filter(f => f.cat === "Fracionados"));
  const linhas = (c, comFrac) => Math.ceil(rolos.length / c) + (comFrac ? Math.ceil(frac.length / c) : 0) || 1;
  const dado = f => ({ c: codF(f), i: amostra(f), h: f.hex || "#999", u: `/?cor=${f.id}`, n: nomeCurto(f), m: nomeCartao(f) });
  const li = o => `<li><a href="${o.u}" title="${esc(o.n)}" aria-label="${esc(`${o.c}, ${o.n}`)}"><i style="background-color:${o.h}${o.i ? `;background-image:url(${o.i})` : ""}"></i><b>${o.c}</b><span>${esc(o.m)}</span></a></li>`;
  const R1 = rolos.map(dado), R2 = frac.map(dado), dir = `cores/${tipo.toLowerCase()}`, tit = `Cores de ${tipo} em estoque | TremD`, d1 = "Veja as cores, toque na que gostou ou procure pelo código no site.";
  fs.mkdirSync(path.join(RAIZ, dir), { recursive: true });
  fs.writeFileSync(path.join(RAIZ, dir, "index.html"), `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${tit}</title><meta name="description" content="${d1}"><meta name="robots" content="noindex"><meta name="theme-color" content="#f7931e">
<meta property="og:type" content="website"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="TremD Impressões 3D"><meta property="og:title" content="${tit}"><meta property="og:description" content="${d1}">
<meta property="og:url" content="${SITE}/${dir}/"><meta property="og:image" content="${SITE}/img/cor/previa-${tipo.toLowerCase()}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@500;700;800&display=swap">
<style>${PALETA_CSS}</style></head><body>
<header><div class="w"><a href="/" aria-label="TremD, ir para o site">${LOGO}</a>
<nav class="mn" aria-label="Site"><a href="/">Início</a><a href="/#produtos">Filamentos</a><a href="/impressao-3d-montes-claros.html">Nossos trabalhos</a><a href="/calculadora.html">Calculadora 3D</a><a href="/#contato">Contato</a></nav>
<nav class="ab" aria-label="Material"><a href="/cores/pla/"${tipo === "PLA" ? ' aria-current="page"' : ""}>PLA</a><a href="/cores/petg/"${tipo === "PETG" ? ' aria-current="page"' : ""}>PETG</a></nav></div></header>
<main class="w" style="--l8:${linhas(8, 0)};--l12:${linhas(12, 1)}"><h1>${rolos.length} opções de ${tipo} <small>· toque na cor para ver o preço</small></h1>
<ul>${R1.map(li).join("")}</ul>
${R2.length ? `<h2>Fracionados (menos de 1 kg)</h2><ul>${R2.map(li).join("")}</ul>` : ""}
<p class="n">Cores próximas do real. Podem variar um pouco conforme a tela e o lote.</p>
<div class="bt"><a href="/">Ver o site completo</a><button id="img" type="button">Baixar como imagem</button></div></main>
<script>
// monta a imagem para o WhatsApp com o que está na página agora
const T=${JSON.stringify(tipo)}, L=${JSON.stringify(R1.map(({ c, i, h, m }) => [c, i, h, m])).replace(/</g, "\\u003c")};
document.getElementById("img").addEventListener("click", async e => {
  const b=e.currentTarget, t0=b.textContent; b.disabled=true; b.textContent="Montando a imagem...";
  try {
    const car=s=>new Promise(r=>{ if(!s) return r(null); const m=new Image(); m.onload=()=>r(m); m.onerror=()=>r(null); m.src=s; });
    if(document.fonts) await Promise.all(["800 34px Inter","700 34px Inter"].map(f=>document.fonts.load(f).catch(()=>{})));
    const svg=document.querySelector("header svg").cloneNode(true); svg.setAttribute("xmlns","http://www.w3.org/2000/svg"); svg.setAttribute("width",332); svg.setAttribute("height",120);
    const logo=await car("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg.outerHTML.replace(/var\\(--logo-ink,\\s*#111\\)/g,"#111")));
    const fs=await Promise.all(L.map(x=>car(x[1]))), C=5, lin=Math.ceil(L.length/C), W=1200, M=22, G=14, cw=(W-2*M-(C-1)*G)/C, top=136, pe=86;
    const cel=Math.max(206,Math.min(290,Math.floor((1600-top-pe-10)/lin))), ha=cel-106, H=top+lin*cel+pe+10;
    const cv=document.createElement("canvas"); cv.width=W; cv.height=H; const x=cv.getContext("2d");
    x.fillStyle="#fff"; x.fillRect(0,0,W,H); if(logo) x.drawImage(logo,M,8,288,104);
    const F="Inter,Arial,sans-serif"; x.fillStyle="#111"; x.textAlign="right"; x.font="800 66px "+F; x.fillText(T,W-M,66);
    x.font="500 27px "+F; x.fillStyle="#444"; x.fillText("em estoque em "+new Date().toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}),W-M,102);
    x.fillStyle="#f7931e"; x.fillRect(0,118,W,6);
    L.forEach(([c,,h,n],k)=>{ const X=M+k%C*(cw+G), Y=top+Math.floor(k/C)*cel, m=fs[k];
      x.save(); x.beginPath(); x.roundRect(X,Y,cw,ha,14); x.clip(); x.fillStyle=h; x.fillRect(X,Y,cw,ha);
      if(m){ const r=Math.max(cw/m.width,ha/m.height), sw=cw/r, sh=ha/r; x.drawImage(m,(m.width-sw)/2,(m.height-sh)/2,sw,sh,X,Y,cw,ha); } x.restore();
      x.beginPath(); x.roundRect(X+.5,Y+.5,cw-1,ha-1,14); x.strokeStyle="#0003"; x.stroke();
      x.fillStyle="#111"; x.textAlign="center"; x.font="800 36px "+F; x.fillText(c,X+cw/2,Y+ha+35);
      x.font="500 24px "+F; x.fillStyle="#333"; const ls=[""]; n.split(" ").forEach(p=>{ const u=ls.length-1, j=(ls[u]+" "+p).trim(); if(ls[u]&&x.measureText(j).width>cw+4) ls.push(p); else ls[u]=j; });
      ls.slice(0,2).forEach((s,q)=>x.fillText(s,X+cw/2,Y+ha+62+q*26,cw+8)); });
    x.fillStyle="#111"; x.fillRect(0,H-pe,W,pe); x.font="700 32px "+F; x.textAlign="left";
    const a="Busque o código em ", z="tremd3d.com.br", wa=x.measureText(a).width, wz=x.measureText(z).width, x0=(W-wa-wz)/2;
    x.fillStyle="#fff"; x.fillText(a,x0,H-32); x.fillStyle="#f7931e"; x.fillText(z,x0+wa,H-32);
    const bl=await new Promise(r=>cv.toBlob(r,"image/jpeg",.93)), nome="cores-"+T.toLowerCase()+"-tremd.jpg", arq=new File([bl],nome,{type:"image/jpeg"});
    const toque=matchMedia("(pointer:coarse)").matches;
    if(toque&&navigator.canShare&&navigator.canShare({files:[arq]})){ try{ await navigator.share({files:[arq]}); b.disabled=false; b.textContent=t0; return; }catch(er){ if(er.name==="AbortError"){ b.disabled=false; b.textContent=t0; return; } } }
    const u=document.createElement("a"); u.href=URL.createObjectURL(bl); u.download=nome; document.body.appendChild(u); u.click(); u.remove(); setTimeout(()=>URL.revokeObjectURL(u.href),60000);
    b.textContent=t0;
  } catch(er){ b.textContent="Não deu para montar. Toque para tentar de novo"; }
  b.disabled=false;
});
</script><script src="/origem.js"></script></body></html>
`);
}
if (vazios.length) console.log("paleta sem amostra de cor (usa o tom do cadastro):", vazios.join(" "));

// feed do Google Merchant Center (só rolos cheios com foto; chegando/esgotado vão como out_of_stock)
const itensFeed = fil.filter(f => !f.semPreco && fotos(f.id).length).sort(ordem);
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>
<title>TremD Impressões 3D – filamentos</title><link>${SITE}/</link><description>Filamentos 3D a pronta entrega em Montes Claros – MG</description>
${itensFeed.map(f => { const st = situacao(f), ims = fotos(f.id), aca = D.LABEL[f.acab] || "";
  return `<item><g:id>${f.id}</g:id><g:title>${esc(`Filamento ${f.tipo} ${f.nome} ${f.marca}${medida(f)}`)}</g:title>
<g:description>${esc(`${SOBRE[f.tipo] || ""} ${medida(f) ? "Rolo de 1 kg, 1,75 mm" : "Rolo"}${aca ? ", acabamento " + aca.toLowerCase() : ""}.${tambem(f)} Pronta entrega em Montes Claros – MG.`)}</g:description>
<g:link>${url(f)}</g:link><g:image_link>${SITE}/${ims[0]}</g:image_link>${ims.slice(1, 10).map(s => `<g:additional_image_link>${SITE}/${s}</g:additional_image_link>`).join("")}
<g:availability>${st.g}</g:availability><g:price>${f.preco.toFixed(2)} BRL</g:price><g:condition>new</g:condition>
<g:brand>${esc(f.marca)}</g:brand><g:identifier_exists>no</g:identifier_exists><g:color>${esc(f.nome)}</g:color><g:material>${f.tipo}</g:material>
<g:product_type>Filamentos &gt; ${f.tipo}</g:product_type></item>`; }).join("\n")}
</channel></rss>
`;
fs.writeFileSync(path.join(RAIZ, "feed-google.xml"), xml);

// sitemap
const urls = [[`${SITE}/`, "weekly"], [`${SITE}/filamento/`, "weekly"], [`${SITE}/impressao-3d-montes-claros.html`, "monthly"], [`${SITE}/calculadora.html`, "monthly"], [`${SITE}/politicas.html`, "yearly"]].concat(fil.map(f => [url(f), "weekly"]));
fs.writeFileSync(path.join(RAIZ, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, c]) => `<url><loc>${u}</loc><changefreq>${c}</changefreq></url>`).join("\n")}\n</urlset>\n`);
console.log(`ok: ${fil.length} páginas de filamento, ${itensFeed.length} itens no feed (${itensFeed.filter(f => situacao(f).g === "in_stock").length} em estoque)`);
