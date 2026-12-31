"""Amostras de cor da paleta (cores/pla/ e cores/petg/): recorta só o filamento da foto do rolo e salva em img/cor/<id>.jpg.
Rolo novo ou foto real nova: acrescente ou troque a linha em tools/cores-recortes.json e rode: python3 tools/recortar-cores.py FIL-123
  foto = arquivo em img/ (prefira a foto real); x, y = centro do recorte e l = largura, medidos com a foto reduzida a 226 px no lado maior;
  orig = final do nome da foto original que o Thiago mandou (pasta UPLOADS, 4000 px): quando existe, x, y e l valem para ela e a amostra sai bem mais nítida.
         Sem acesso à pasta, a amostra que já está em img/cor/ é mantida;
  neutro = 1 tira o tom amarelado/azulado da luz (só em preto, cinza, branco e transparente);
  luz = quanto clarear a foto escura (1.3 = 30%), só para o branco não parecer cinza; use uma etiqueta branca da mesma foto como referência.
  viva = reforço da cor (1.3 = 30%), só quando o plástico ou o reflexo lavou o tom (vermelho que saiu rosado); compare com o rolo e a etiqueta.
  alto = altura do recorte em relação à largura (3 = três vezes mais alto, achatado no quadrado), só para multicor visto pela janela estreita.
Sem ids, refaz todas. Precisa de Pillow. Confira o recorte a olho: não pode aparecer carretel, caixa nem reflexo grande."""
import glob, io, json, os, sys
from PIL import Image, ImageCms, ImageEnhance, ImageFilter, ImageOps
UPLOADS = os.environ.get("UPLOADS", "/mnt/project-files/uploads/hearth/")
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
tab = json.load(open(os.path.join(RAIZ, "tools/cores-recortes.json"), encoding="utf-8"))
os.makedirs(os.path.join(RAIZ, "img/cor"), exist_ok=True)
for i in sys.argv[1:] or tab:
    c = tab[i]
    arq = os.path.join(RAIZ, "img", c["foto"])
    if c.get("orig"):
        arq = next(iter(glob.glob(os.path.join(UPLOADS, "*" + c["orig"]))), None)
        if not arq:
            print("sem a foto original, mantive a amostra atual:", i)
            continue
    a = Image.open(arq)
    icc = a.info.get("icc_profile")
    a = ImageOps.exif_transpose(a).convert("RGB")
    if icc:  # foto de iPhone vem em Display P3: sem converter, a cor sai lavada
        a = ImageCms.profileToProfile(a, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile("sRGB"))
    k = max(a.size) / 226
    lado = min(c["l"] * 8 / 11 * k, *a.size)
    x = min(max(0, c["x"] * k - lado / 2), a.width - lado)
    alt = min(lado * c.get("alto", 1), a.height)
    y = min(max(0, c["y"] * k - alt / 2), a.height - alt)
    s = a.crop((int(x), int(y), int(x + lado), int(y + alt))).resize((300, 300), Image.LANCZOS)
    if lado < 300:  # foto pequena: devolve um pouco de contorno aos fios
        s = s.filter(ImageFilter.UnsharpMask(radius=300 / lado, percent=70, threshold=0))
    if c.get("neutro"):
        s = ImageEnhance.Color(s).enhance(0.15)
    if c.get("viva"):
        s = ImageEnhance.Color(s).enhance(c["viva"])
    if c.get("luz"):
        s = ImageEnhance.Brightness(s).enhance(c["luz"])
    s.save(os.path.join(RAIZ, "img/cor", i + ".jpg"), quality=84, optimize=True)
print("ok")
