"""Põe na página "Nossos trabalhos" os posts novos do Instagram que estão em trabalhos-fila.json.

Cada item da fila: {"id", "url", "titulo", "tipo", "capa"?, "inteira"?, "video"?}, {"id", "fora": true}
ou {"id", "capa", "trocar": true}, que só troca a foto de um trabalho que já está na página.
A capa é baixada, reduzida e salva em img/trabalhos/<id>.jpg; o item entra no começo de trabalhos.json.
Sem capa, a foto img/trabalhos/<id>.jpg já tem de estar no repositório. video: true exige o mp4 do mesmo jeito.
Item com problema continua na fila e o programa termina com erro, para aparecer no GitHub.
"""
import io, json, re, sys, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
FILA, DADOS, FOTOS = RAIZ / "trabalhos-fila.json", RAIZ / "trabalhos.json", RAIZ / "img" / "trabalhos"
TIPOS = {"Presente personalizado", "Lembrancinha ou brinde", "Decoração", "Foto ou imagem que vira quadro",
         "Peça de reposição", "Protótipo ou maquete", "Outra coisa"}
HOSTS = (".cdninstagram.com", ".fbcdn.net")
MAXIMO = 15 * 1024 * 1024


def baixar(url):
    u = urllib.parse.urlparse(url)
    if u.scheme != "https" or not (u.hostname or "").endswith(HOSTS):
        raise ValueError("a capa não é do Instagram")
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30) as r:
        b = r.read(MAXIMO + 1)
    if len(b) > MAXIMO:
        raise ValueError("capa grande demais")
    return b


def salvar_capa(cod, dados_foto):
    im = Image.open(io.BytesIO(dados_foto)).convert("RGB")
    im.thumbnail((720, 1280))
    im.save(FOTOS / f"{cod}.jpg", quality=82, optimize=True, progressive=True)


def entrar(item, dados, baixar=baixar):
    cod = item["id"]
    if not re.fullmatch(r"[\w-]{5,40}", cod):
        raise ValueError("código do post inválido")
    if item.get("trocar"):
        if not any(t["id"] == cod for t in dados["trabalhos"]):
            raise ValueError("não dá para trocar a foto: o trabalho não está na página")
        salvar_capa(cod, baixar(item["capa"]))
        return
    if cod in dados["fora"] or any(t["id"] == cod for t in dados["trabalhos"]):
        return
    if item.get("fora"):
        dados["fora"].append(cod)
        return
    if not re.fullmatch(rf"https://www\.instagram\.com/(p|reel)/{re.escape(cod)}/", item["url"]):
        raise ValueError("link do post inválido")
    if item["tipo"] not in TIPOS or not item["titulo"].strip():
        raise ValueError("tipo ou título inválido")
    if item.get("video") and not (FOTOS / f"{cod}.mp4").exists():
        raise ValueError("falta o vídeo no repositório")
    if item.get("capa"):
        salvar_capa(cod, baixar(item["capa"]))
    elif not (FOTOS / f"{cod}.jpg").exists():
        raise ValueError("falta a capa: nem link, nem foto no repositório")
    novo = {k: item[k] for k in ("id", "url", "titulo", "tipo")}
    novo.update({k: True for k in ("video", "inteira") if item.get(k)})
    dados["trabalhos"].insert(0, novo)


def gravar(dados):
    linhas = ",\n".join("    " + json.dumps(t, ensure_ascii=False) for t in dados["trabalhos"])
    DADOS.write_text('{\n  "ajuda": %s,\n  "trabalhos": [\n%s\n  ],\n  "fora": %s\n}\n' % (
        json.dumps(dados["ajuda"], ensure_ascii=False), linhas, json.dumps(dados["fora"])), encoding="utf8")


def main(baixar=baixar):
    fila, dados, sobra = json.loads(FILA.read_text(encoding="utf8")), json.loads(DADOS.read_text(encoding="utf8")), []
    for item in fila:
        try:
            entrar(item, dados, baixar)
        except Exception as e:
            print(f"::error::{item.get('id') if isinstance(item, dict) else item}: {type(e).__name__}: {e}")
            sobra.append(item)
    if len(sobra) < len(fila):
        gravar(dados)
        FILA.write_text(json.dumps(sobra, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    return len(sobra)


if __name__ == "__main__":
    sys.exit(1 if main() else 0)
