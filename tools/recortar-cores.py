"""Amostras de cor da paleta (cores/pla/ e cores/petg/): recorta só o filamento da foto do rolo e salva em img/cor/<id>.jpg.
Rolo novo ou foto real nova: acrescente ou troque a linha em tools/cores-recortes.json e rode: python3 tools/recortar-cores.py FIL-123
  foto = arquivo em img/ (prefira a foto real); x, y = centro do recorte e l = largura, medidos com a foto reduzida a 226 px no lado maior;
  neutro = 1 tira o tom amarelado/azulado da luz (só em preto, cinza, branco e transparente).
Sem ids, refaz todas. Precisa de Pillow. Confira o recorte a olho: não pode aparecer carretel, caixa nem reflexo grande."""
import json, os, sys
from PIL import Image, ImageEnhance, ImageOps
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
tab = json.load(open(os.path.join(RAIZ, "tools/cores-recortes.json"), encoding="utf-8"))
os.makedirs(os.path.join(RAIZ, "img/cor"), exist_ok=True)
for i in sys.argv[1:] or tab:
    c = tab[i]
    a = ImageOps.exif_transpose(Image.open(os.path.join(RAIZ, "img", c["foto"]))).convert("RGB")
    k = max(a.size) / 226
    lado = min(c["l"] * 8 / 11 * k, *a.size)
    x = min(max(0, c["x"] * k - lado / 2), a.width - lado)
    y = min(max(0, c["y"] * k - lado / 2), a.height - lado)
    s = a.crop((int(x), int(y), int(x + lado), int(y + lado))).resize((300, 300), Image.LANCZOS)
    if c.get("neutro"):
        s = ImageEnhance.Color(s).enhance(0.15)
    s.save(os.path.join(RAIZ, "img/cor", i + ".jpg"), quality=82, optimize=True)
print("ok")
