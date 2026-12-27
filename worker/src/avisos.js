// TremD: formulários curtos do site que só avisam a loja por e-mail (POST /avise-me, /avaliacao e /origem).
// Todos vão para o Gmail da TremD, com remetente próprio (avisos@) para o filtro do Gmail não misturar com vendas e orçamentos.
import { enviarEmail, EMAIL_LOJA } from "./pedido.js";
import { emailAviso } from "./emails.js";

const REMETENTE = "Avisos TremD <avisos@tremd3d.com.br>";
const falha = msg => Object.assign(new Error(msg), { status: 400, publico: true });
const emailOk = e => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(e || "");
const nota = n => (/^[1-5]$/.test(n || "") ? Number(n) : 0);

// Os assuntos são os mesmos de antes: o resumo diário das avaliações e as buscas no Gmail dependem deles.
const FORMULARIOS = {
  "/avise-me": {
    campos: { "Item": 200, "E-mail": 120, "Situação": 40 },
    monta: c => {
      if (!c.Item || !emailOk(c["E-mail"])) throw falha("Confira o seu e-mail.");
      return { assunto: `Avise-me: ${c.Item}`, titulo: "Cliente quer ser avisado", responderPara: c["E-mail"] };
    },
  },
  "/avaliacao": {
    campos: { "O que comprou": 200, "Onde conheceu": 100, "Compra e atendimento (1 a 5)": 1, "Preço": 40, "Qualidade e entrega (1 a 5)": 1, "Usou o site": 40,
      "Nota geral (1 a 5)": 1, "Comentário": 800, "Apelido": 40, "E-mail": 120, "Autorizou publicar": 30, "Cupom": 40 },
    monta: c => {
      const n = nota(c["Nota geral (1 a 5)"]);
      if (!n || !emailOk(c["E-mail"])) throw falha("Faltam dados da avaliação.");
      const publica = /^Sim/.test(c["Autorizou publicar"] || "") && c["Comentário"] && c["Comentário"] !== "(sem comentário)";
      return { assunto: `Avaliação ${"★".repeat(n)}${"☆".repeat(5 - n)} de ${c.Apelido || "Anônimo"}${publica ? " (pode publicar)" : ""}`, titulo: "Avaliação de cliente", responderPara: c["E-mail"] };
    },
  },
  "/origem": {
    campos: { "Como conheceu": 100, "Página": 100, "Aparelho": 20 },
    monta: c => {
      if (!c["Como conheceu"]) throw falha("Faltou a resposta.");
      return { assunto: `Como conheceu a TremD: ${c["Como conheceu"]}`, titulo: "Como conheceu a TremD" };
    },
  },
};
export const ROTAS_AVISO = Object.keys(FORMULARIOS);

// aceita só os campos previstos, com tamanho limitado; só o comentário pode ter mais de uma linha
export function limparCampos(entrada, permitidos, longos = []) {
  if (!entrada || typeof entrada !== "object") throw falha("Pedido inválido.");
  const saida = [];
  for (const [nome, max] of Object.entries(permitidos)) {
    const v = entrada[nome];
    if (typeof v !== "string" && typeof v !== "number") continue;
    const t = String(v).replace(longos.includes(nome) ? /[\u0000-\u0009\u000b-\u001f\u007f]+/g : /[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
    if (t) saida.push([nome, t]);
  }
  return saida;
}

export async function receberAviso(rota, body, env) {
  const f = FORMULARIOS[rota], campos = limparCampos(body && body.campos, f.campos, ["Comentário"]);
  const { assunto, titulo, responderPara } = f.monta(Object.fromEntries(campos));
  await enviarEmail({ ...env, EMAIL_REMETENTE: REMETENTE }, { para: EMAIL_LOJA, assunto, html: emailAviso({ titulo, campos }), responderPara });
  return { ok: true };
}
