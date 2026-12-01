"""Busca as avaliações do Perfil da TremD no Google (Places API New) e grava avaliacoes.json.

Precisa de duas variáveis: GOOGLE_PLACES_KEY (chave da API) e GOOGLE_PLACE_ID.
Sem elas, não faz nada. O Google devolve no máximo 5 avaliações por consulta.
"""
import datetime, json, os, sys, urllib.request

KEY = os.environ.get("GOOGLE_PLACES_KEY", "").strip()
PID = os.environ.get("GOOGLE_PLACE_ID", "").strip()
ARQ = os.path.join(os.path.dirname(__file__), "..", "avaliacoes.json")

if not KEY or not PID:
    print("Sem GOOGLE_PLACES_KEY/GOOGLE_PLACE_ID; nada a fazer.")
    sys.exit(0)

req = urllib.request.Request(
    f"https://places.googleapis.com/v1/places/{PID}?languageCode=pt-BR&regionCode=BR",
    headers={
        "X-Goog-Api-Key": KEY,
        "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsLinks",
    },
)
with urllib.request.urlopen(req, timeout=30) as r:
    d = json.load(r)

with open(ARQ, encoding="utf-8") as f:
    atual = json.load(f)

links = d.get("googleMapsLinks", {})
revs = []
for rv in d.get("reviews", []):
    txt = (rv.get("originalText") or rv.get("text") or {}).get("text", "").strip()
    au = rv.get("authorAttribution", {})
    revs.append({
        "nome": au.get("displayName", ""),
        "foto": au.get("photoUri", ""),
        "nota": rv.get("rating", 0),
        "texto": txt,
        "quando": rv.get("relativePublishTimeDescription", ""),
    })

novo = dict(atual)
novo.update({
    "link_avaliar": links.get("writeAReviewUri") or atual.get("link_avaliar", ""),
    "link_ver_todas": links.get("reviewsUri") or atual.get("link_ver_todas", ""),
    "nota": d.get("rating"),
    "total": d.get("userRatingCount", 0),
    "avaliacoes": revs or atual.get("avaliacoes", []),
})
sem_data = lambda x: {k: v for k, v in x.items() if k != "atualizado"}
if sem_data(novo) == sem_data(atual):
    print("Sem mudanças.")
    sys.exit(0)
novo["atualizado"] = datetime.date.today().isoformat()
with open(ARQ, "w", encoding="utf-8") as f:
    json.dump(novo, f, ensure_ascii=False, indent=2)
    f.write("\n")
print(f"Atualizado: {novo['total']} avaliações, nota {novo['nota']}.")
