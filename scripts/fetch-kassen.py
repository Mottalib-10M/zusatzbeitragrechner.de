#!/usr/bin/env python3
"""Liste der Zusatzbeitragssätze aller gesetzlichen Krankenkassen (GKV-Spitzenverband, § 242 Abs. 5 SGB V).

Usage : python3 scripts/fetch-kassen.py [--offline FICHIER.json]

- lit l'API JSON https://www.gkv-spitzenverband.de/api/v1/health-insurance-companies (la liste officielle
  « tagesaktuell » ; depuis le 2026-11-17 l'ancienne page krankenkassen.jsp redirige vers une page sans tableau
  qui charge cette API). L'API ne donne pas de date « Stand » : les taux qu'elle sert valent le jour de lecture
  (§ 242 Abs. 5 SGB V), donc stand = jour de lecture d'un changement ;
- écrit src/data/kassen.json (état courant) et src/data/kassen-abruf.json (date de lecture) ;
- ajoute chaque changement de taux, chaque caisse nouvelle ou disparue à src/data/kassen-historie.json
  (historique cumulé, jamais réécrit) ;
- refuse d'écrire si la lecture paraît incomplète (moins de 80 caisses, ou plus de 15 % de caisses
  disparues d'un coup) : la version précédente reste en place et le script sort en erreur.

Aucune clé, aucun compte : la page est publique. Lancé chaque jour par .github/workflows/deploy.yml.
"""
import datetime as dt
import html
import json
import os
import re
import sys
import time
import unicodedata
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "src", "data")
BASE = "https://www.gkv-spitzenverband.de/api/v1/health-insurance-companies"
UA = "Mozilla/5.0 (compatible; zusatzbeitragrechner-datenabruf/1.0; +https://zusatzbeitragrechner.de/de/methodik/)"

LAENDER = {
    "Baden-Württemberg": "BW", "Bayern": "BY", "Berlin": "BE", "Brandenburg": "BB", "Bremen": "HB",
    "Hamburg": "HH", "Hessen": "HE", "Mecklenburg-Vorpommern": "MV", "Niedersachsen": "NI",
    "Nordrhein-Westfalen": "NW", "Rheinland-Pfalz": "RP", "Saarland": "SL", "Sachsen": "SN",
    "Sachsen-Anhalt": "ST", "Schleswig-Holstein": "SH", "Thüringen": "TH",
}


def lesen(url: str, offline: str | None) -> str:
    if offline:
        return open(offline, encoding="utf-8").read()
    for versuch in range(5):  # am 2026-12-22 scheiterten 3 Versuche in 106 s an einer Netzstörung
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "de-DE", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            if versuch == 4:
                raise
            time.sleep(60)
    raise RuntimeError("unreachable")


def text(s: str) -> str:
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s).replace("\xad", "")
    return re.sub(r"\s+", " ", s).strip()


def slug(name: str) -> str:
    s = unicodedata.normalize("NFKD", name.replace("ß", "ss").replace("&", " und ").replace("+", " und "))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def kasse(r: dict) -> dict:
    name = text(r["name"])  # l'API écrit « Sachsen und  Thüringen » avec deux espaces
    roh = text(r["zusatzbeitrag"])  # « 2,98 % » ou « wird nicht erhoben »
    gm = re.match(r"^(\d+),(\d+)\s*%$", roh)
    zb = float(f"{gm.group(1)}.{gm.group(2)}") if gm else None
    offen = text(r["available"])
    if offen == "bundesweit":
        art, laender = "bundesweit", sorted(LAENDER.values())
    elif offen.startswith("betriebsbezogen"):
        art, laender = "betrieblich", []
    elif offen.startswith("branchenbezogen"):
        art, laender = "branche", []
    else:
        namen = [x.strip() for x in offen.split(",")]
        unbekannt = [x for x in namen if x not in LAENDER]
        if unbekannt:
            raise SystemExit(f"Bundesland unbekannt bei {name}: {unbekannt}")
        art, laender = "regional", sorted(LAENDER[x] for x in namen)
    return {"id": slug(name), "name": name, "zb": zb, "zb_text": roh, "art": art, "laender": laender}


def main() -> int:
    offline = sys.argv[sys.argv.index("--offline") + 1] if "--offline" in sys.argv else None
    try:
        results = json.loads(lesen(BASE, offline))["results"]
    except (ValueError, KeyError, TypeError) as e:
        print(f"Antwort der API nicht lesbar ({e}): Aufbau geändert?", file=sys.stderr)
        return 1
    kassen = [kasse(r) for r in results]
    anzahl = len(results)
    ids = [k["id"] for k in kassen]
    if len(set(ids)) != len(ids):
        print("Doppelte Kennungen in der Liste", file=sys.stderr)
        return 1
    if len(kassen) != anzahl or len(kassen) < 80:
        print(f"Unvollständig gelesen: {len(kassen)} von {anzahl} Kassen", file=sys.stderr)
        return 1

    pfad = os.path.join(DATA, "kassen.json")
    alt = json.load(open(pfad, encoding="utf-8")) if os.path.exists(pfad) else None
    hist_pfad = os.path.join(DATA, "kassen-historie.json")
    hist = json.load(open(hist_pfad, encoding="utf-8")) if os.path.exists(hist_pfad) else {"_quelle": BASE, "ereignisse": []}
    heute = dt.date.today().isoformat()
    stand_iso = heute  # l'API n'a pas de date « Stand » : taux valables le jour de lecture
    neu = {k["id"]: k for k in kassen}
    if alt:
        vorher = {k["id"]: k for k in alt["kassen"]}
        weg = [i for i in vorher if i not in neu]
        if len(weg) > 0.15 * len(vorher):
            print(f"{len(weg)} Kassen auf einmal verschwunden: Lesefehler vermutet, nichts geschrieben", file=sys.stderr)
            return 1
        for i, k in neu.items():
            v = vorher.get(i)
            if v is None:
                hist["ereignisse"].append({"datum": stand_iso, "id": i, "name": k["name"], "art": "neu", "zb": k["zb"]})
            elif v["zb"] != k["zb"]:
                hist["ereignisse"].append({"datum": stand_iso, "id": i, "name": k["name"], "art": "satz", "alt": v["zb"], "neu": k["zb"]})
            elif v["laender"] != k["laender"] or v["art"] != k["art"]:
                hist["ereignisse"].append({"datum": stand_iso, "id": i, "name": k["name"], "art": "oeffnung", "alt": v["laender"], "neu": k["laender"]})
        for i in weg:
            hist["ereignisse"].append({"datum": stand_iso, "id": i, "name": vorher[i]["name"], "art": "weg", "zb": vorher[i]["zb"]})
    else:
        hist["ereignisse"].append({"datum": stand_iso, "art": "start", "anzahl": len(kassen)})

    geaendert = alt is None or [ {k: x[k] for k in ("id", "zb", "art", "laender", "name")} for x in alt["kassen"]] != [
        {k: x[k] for k in ("id", "zb", "art", "laender", "name")} for x in kassen]
    if geaendert:
        json.dump({"_quelle": BASE, "_regel": "§ 242 Abs. 5 SGB V: tagesaktuelle Zusatzbeitragssätze; neue Sätze erscheinen erst am Tag ihrer Gültigkeit",
                   "stand": stand_iso, "anzahl": len(kassen), "kassen": kassen},
                  open(pfad, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        json.dump(hist, open(hist_pfad, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    if not geaendert:
        stand_iso = alt["stand"]  # liste identique : la date reste celle du dernier changement
    json.dump({"abgerufen_am": heute, "stand_gkv": stand_iso, "anzahl": len(kassen)},
              open(os.path.join(DATA, "kassen-abruf.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(kassen)} Kassen, Stand {stand_iso}, {'geändert' if geaendert else 'unverändert'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
