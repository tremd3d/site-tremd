// Marca no texto do WhatsApp de onde o cliente veio (27/12), para saber se o anúncio pago vende.
// Link do anúncio: https://tremd3d.com.br/?de=google (ou instagram, facebook). Clique de anúncio do Google também chega com gclid.
// Fica só no aparelho do cliente, por 7 dias. Não usa cookie nem envia nada para fora.
(() => {
  const NOMES = { google: "Google", instagram: "Instagram", facebook: "Facebook" }, CHAVE = "tremd-de", DIAS = 7;
  const q = new URLSearchParams(location.search);
  const ler = () => { try { const v = JSON.parse(localStorage.getItem(CHAVE)); return v && Date.now() - v.em < DIAS * 864e5 && NOMES[v.de] ? v.de : ""; } catch { return ""; } };
  const novo = (q.get("de") || "").toLowerCase();
  let de = NOMES[novo] ? novo : ["gclid", "gbraid", "wbraid"].some(k => q.has(k)) ? "google" : "";
  if (de) { try { localStorage.setItem(CHAVE, JSON.stringify({ de, em: Date.now() })); } catch {} } else de = ler();
  if (!de) return;
  const marca = `(Vi o anúncio no ${NOMES[de]})`;
  const marcar = href => {
    const u = new URL(href), t = u.searchParams.get("text") || "Olá! Quero saber mais sobre os filamentos da TremD.";
    return t.includes(marca) ? href : `${u.origin}${u.pathname}?text=${encodeURIComponent(`${t}\n${marca}`)}`;
  };
  const eWa = h => /^https:\/\/wa\.me\/55/.test(h || "");
  // na hora do clique, porque o carrinho refaz o link a cada mudança
  for (const ev of ["click", "auxclick"]) document.addEventListener(ev, e => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (a && eWa(a.href)) a.href = marcar(a.href);
  }, true);
  const abrir = window.open;
  window.open = function (url, ...r) { return abrir.call(window, eWa(url) ? marcar(url) : url, ...r); };
})();
