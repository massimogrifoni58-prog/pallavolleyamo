"""Scrive da solo il riquadro in home del giovedi (data/riepilogo_weekend.json): i risultati che contano
da lunedi a mercoledi e i big match del weekend, scelti in base alla classifica.
- Gira con l'aggiornamento serale dei risultati: agisce solo il mercoledi e il giovedi (data = giovedi).
- Il riquadro e' visibile giovedi e venerdi; sabato lo sostituisce il riepilogo del weekend.
- Non sovrascrive un testo scritto a mano per lo stesso giovedi (solo i testi con "auto": true vengono riscritti).
Uso: python riepilogo_giovedi_auto.py [AAAA-MM-GG] [--prova]"""
import json, re, sys, datetime as dt
ROOT = __file__.rsplit("/scraper", 1)[0]
args = [a for a in sys.argv[1:] if not a.startswith("--")]
prova = "--prova" in sys.argv
oggi = dt.date.fromisoformat(args[0]) if args else dt.date.today()
wd = oggi.weekday()  # lun=0 ... dom=6
if wd not in (2, 3): print("Non e' mercoledi o giovedi: niente da fare"); sys.exit(0)
giovedi = oggi + dt.timedelta(days=3 - wd)
lunedi = giovedi - dt.timedelta(days=3)
SETT = {(lunedi + dt.timedelta(days=i)).isoformat() for i in range(3)}  # lun, mar, mer
sabato = giovedi + dt.timedelta(days=2); domenica = sabato + dt.timedelta(days=1)
WEEKEND = {sabato.isoformat(), domenica.isoformat()}
MESI = "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split()
GIORNI = "lunedì martedì mercoledì giovedì venerdì sabato domenica".split()


def L(p): return json.load(open(f"{ROOT}/{p}", encoding="utf-8"))


def bello(n):
    n = re.sub(r"\s+", " ", n.strip()).title().replace("A.S.D. ", "").replace("Asd ", "").replace(" A S D", "").replace(" Asd", "").replace("Citta'", "Città").replace("Citta ", "Città ")
    n = re.sub(r"\bDi\b|\bDel\b|\bAi\b|\bE\b", lambda m: m[0].lower(), n)
    for a, b in [("Sir Its", "SIR ITS"), ("Sir ", "SIR "), ("Clt", "CLT"), ("Pmu", "PMU"), ("Uisp", "Uisp"), ("Omg", "OMG"), ("Nvbs", "NVBS")]:
        n = n.replace(a, b)
    for x in [" Green1", " Green2", " Green3", " Verde", " U17M", " U19", " U17", " U15"]:
        n = n.replace(x, "")
    return n.strip()


def punti(s):
    m = re.fullmatch(r"(\d+)\s*-\s*(\d+)", (s or "").strip()); return (int(m[1]), int(m[2])) if m else None


def breve(c):
    c = re.sub(r" Girone (Unico|[A-G])$", "", c)
    c = c.replace("Femminile", "femminile").replace("Maschile", "maschile").replace("ELITE", "Elite")
    return c.replace("Under ", "Under ").replace("1 Divisione", "Prima Divisione").replace("2 Divisione", "Seconda Divisione")


def livello(c):
    """Ordine delle categorie: piu' basso = piu' importante."""
    for n, k in enumerate(["Serie C", "Serie D", "1 Divisione", "2 Divisione", "Under 19", "Under 17", "Under 15", "Under 14", "Under 13"]):
        if c.startswith(k): return n
    return 99


# ---------- classifiche calcolate dai risultati (3-0/3-1: 3 punti; 3-2: 2 e 1) ----------
rc = L("data/calendario_regionali.json")
nomi = {c["id"]: c["nome"] for c in rc["campionati"]}


def classifica(lst, fino_a):
    t = {}
    for m in lst:
        p = punti(m.get("risultato"))
        if not p or (m.get("data") or "") > fino_a: continue
        a, b = p
        for s in (m["casa"], m["ospite"]): t.setdefault(s, {"pt": 0, "g": 0, "v": 0, "p": 0})
        h, o = t[m["casa"]], t[m["ospite"]]
        h["g"] += 1; o["g"] += 1
        if a > b: h["v"] += 1; o["p"] += 1
        else: o["v"] += 1; h["p"] += 1
        if a + b == 5:
            (h if a > b else o)["pt"] += 2; (o if a > b else h)["pt"] += 1
        else:
            (h if a > b else o)["pt"] += 3
    ordine = sorted(t, key=lambda s: (-t[s]["pt"], -t[s]["v"], t[s]["g"]))
    for i, s in enumerate(ordine): t[s]["pos"] = i + 1
    return t


TERNI = ["TERNI", "BOSICO", "CLT", "NARNI", "AMERINA", "COLLELUNA", "SAN GEMINI", "SANGEMINI", "ARRONE", "LYNX", "ACQUASPARTA", "ORVIETO", "G.R IMPIANTI", "FREE GAS", "FALASCA", "RM COSTRUZIONI"]
def terni(s): return any(k in s.upper() for k in TERNI)


def esito(m):
    a, b = punti(m["risultato"])
    casa_vince = a > b
    v, p = (m["casa"], m["ospite"]) if casa_vince else (m["ospite"], m["casa"])
    ws, ls = max(a, b), min(a, b)
    rimonta = False
    parz = m.get("parziali") or []
    if len(parz) == a + b:
        primo = re.fullmatch(r"\s*(\d+)\s*-\s*(\d+)\s*", parz[0])
        if primo: rimonta = (int(primo[1]) > int(primo[2])) != casa_vince
    return {"v": v, "p": p, "ws": ws, "ls": ls, "tie": ws + ls == 5, "rimonta": rimonta and ls >= 1}


SPONSOR = ["Menchetti ", "Tecno.Mec. ", "Promovideo ", "Rossi Ascensori ", "Viander Acton ", "The Galleon Pub ", "Acqua ai Fiori ",
           "Energy ", "Unilab ", "Marchetti Pro ", "Emmepi Group ", "Salumificio Battisti ", "Ed.I.Tec. ", "Unipol Assicurazioni ",
           "Cascianelli Lorena ", "Elettra 2 ", "Reale Mutua ", "Farmacia Angelici ", "Cidat ", "Valnerina Caffe' ", "Falasca C.D.A. ",
           "Revisionando ", "Uniko ", "Fail Group ", " - Antico Pastificio Umbro", " Bartoccini Gioiellerie", " Gioiellerie Bartoccini",
           " Bartoccini", "-Terni Va", " Genesis Solutions", " - Fagiolari Motor", " - Eurospin", " - Idrosfera", " - Saima", " - Pellicano"]


def corto(n):
    """Nome breve e leggibile di una squadra regionale (senza sponsor e senza 'Volley'/'Pallavolo' di troppo)."""
    n = bello(n)
    for x in SPONSOR: n = n.replace(x, " " if x.endswith(" ") and not x.startswith(" ") and n.find(x) > 0 else "")
    n = re.sub(r"(?<!New )\b(Pallavolo|Volley)\b(?!\s+(Academy|Team|Club))", "", n.replace("School Volley", "School§"))
    n = n.replace("School§", "School Volley")
    n = re.sub(r"^(Polisportiva|Polisp\.?|Polis\.|Pgs|Asd|Ad|Asd Pgs)\s+", "", n.strip())
    n = re.sub(r"\s*-\s*$", "", re.sub(r"\s+", " ", n)).strip().replace(" - ", "-")
    return n or bello(n)


ORD = {1: "prima", 2: "seconda", 3: "terza", 4: "quarta"}
ieri = (lunedi - dt.timedelta(days=1)).isoformat()
mercoledi = (lunedi + dt.timedelta(days=2)).isoformat()
fatti = []
for cid, lst in rc["partite"].items():
    camp = nomi.get(cid, cid)
    if "Under 13" in camp or "Under 12" in camp or camp.startswith("Torneo"): continue
    gare = [m for m in lst if m.get("data") in SETT and punti(m.get("risultato"))]
    if not gare: continue
    prima, dopo = classifica(lst, ieri), classifica(lst, mercoledi)
    for m in gare:
        e = esito(m); v, p = e["v"], e["p"]
        if v not in dopo or p not in dopo: continue
        dv, pv = dopo[v], prima.get(v, {"pos": 99, "v": 0})
        tipo = None; peso = 0
        if pv.get("v", 0) == 0 and dv["v"] == 1 and dv["g"] >= 3: tipo = "prima"; peso += 5
        elif dv["pos"] == 1 and pv.get("pos", 99) != 1: tipo = "testa"; peso += 6
        elif dv["pos"] == 1: tipo = "resta"; peso += 3
        elif dv["pos"] <= 3 and pv.get("pos", 99) > dv["pos"]: tipo = "sale"; peso += 3
        elif e["tie"]: tipo = "tie"
        if not tipo: continue
        if prima.get(p, {}).get("pos", 99) <= 2 and prima.get(v, {}).get("pos", 99) <= 3: peso += 4  # scontro al vertice
        if e["tie"]: peso += 2
        if e["rimonta"]: peso += 1
        peso += max(0, 8 - livello(camp))  # le categorie piu' alte contano di piu'
        fatti.append({"peso": peso, "liv": livello(camp), "camp": breve(camp), "v": corto(v), "p": corto(p), "e": e,
                      "tipo": tipo, "pos": dv["pos"], "imb": dv["p"] == 0 and dv["g"] >= 4, "terni": terni(v) or terni(p)})


def ris(e):
    r = f"{e['ws']}-{e['ls']}"
    return r + (" al tie-break" if e["tie"] else (" in rimonta" if e["rimonta"] else ""))


POSTO = {2: "secondo", 3: "terzo", 4: "quarto"}


USATI = {}


def racconta(f):
    v, p, c, e = f["v"], f["p"], f["camp"], f["e"]
    k = USATI[f["tipo"]] = USATI.get(f["tipo"], -1) + 1
    if f["tipo"] == "prima": return f"{v} trova la prima vittoria della stagione in {c}, {ris(e)} contro {p}"
    if f["tipo"] == "testa": return [f"{v} batte {p} {ris(e)} e si prende il primo posto in {c}", f"{v} supera {p} {ris(e)} e va in testa in {c}", f"in {c} {v} vince {ris(e)} con {p} e sale in vetta"][k % 3]
    if f["tipo"] == "resta": return [f"{v} supera {p} {ris(e)} e resta prima in {c}", f"in {c} la capolista {v} batte anche {p}, {ris(e)}"][k % 2] + (", ancora imbattuta" if f["imb"] else "")
    if f["tipo"] == "sale": return f"{v} vince {ris(e)} con {p} e sale al {POSTO.get(f['pos'], str(f['pos']) + '°')} posto in {c}"
    return f"{v} la spunta al tie-break con {p} in {c}"


# gare nazionali delle squadre umbre: risultati in settimana e impegni del weekend
UMBRE = ["PERUGIA", "ALTOTEVERE", "TERNI", "MARSCIANO", "CASTELLO", "SIRIO", "SIR ITS", "BARTOCCINI", "TRESTINA"]
naz_frasi = []; naz_weekend = {}
for f in ["data/risultati_nazionali.json", "data/risultati_nazionali_fipav.json"]:
    try: ms = L(f)["matches"]
    except Exception: continue
    for m in ms:
        umbra = next((s for s in (m["home"], m["away"]) if any(k in s.upper() for k in UMBRE)), None)
        if not umbra: continue
        comp = re.sub(r" Girone.*", "", m.get("competition", "")).replace("Serie A3 Maschile", "A3").replace("Serie A2 Femminile", "A2 femminile")
        casa = umbra == m["home"]; altra = bello(m["away"] if casa else m["home"]).replace("SIR ", "Sir ")
        nome_u = bello(umbra).replace("SIR Susa", "Sir Susa")
        if m.get("dataIso") in SETT and punti(m.get("score")):
            a, b = punti(m["score"]); vince = (a > b) == casa; r = f"{max(a, b)}-{min(a, b)}"
            dove = "in casa con " if casa else "sul campo di "
            naz_frasi.append(f"la {nome_u} " + (f"vince {r} " if vince else f"perde {r} ") + dove + altra + f" in {comp}")
        if m.get("dataIso") in WEEKEND and m.get("status") == "in programma" and comp.startswith(("Superlega", "A2", "A3", "Serie A")):
            frase = f"{nome_u} " + (f"ospita {altra}" if casa else f"gioca sul campo di {altra}") + f" in {comp}"
            naz_weekend.setdefault(m["dataIso"], []).append(frase)

# ---------- big match del weekend (Serie C e D), scelti con la classifica ----------
big = []
for cid, lst in rc["partite"].items():
    camp = nomi.get(cid, cid)
    if not camp.startswith(("Serie C", "Serie D")): continue
    cl = classifica(lst, mercoledi); n_sq = len(cl)
    for m in lst:
        if m.get("data") not in WEEKEND or punti(m.get("risultato")): continue
        h, o = cl.get(m["casa"]), cl.get(m["ospite"])
        if not h or not o: continue
        nome = f"{corto(m['casa'])}–{corto(m['ospite'])} in {breve(camp)}"
        tr = terni(m["casa"]) or terni(m["ospite"]); d = m["data"]
        if h["pos"] <= 4 and o["pos"] <= 4:
            big.append((12 - livello(camp) - h["pos"] - o["pos"], d, f"{nome}, {ORD[min(h['pos'], o['pos'])]} contro {ORD[max(h['pos'], o['pos'])]}", tr, ""))
        elif terni(m["casa"]) and terni(m["ospite"]):
            big.append((6 - livello(camp), d, f"il derby ternano {nome}", tr, ""))
        elif min(h["pos"], o["pos"]) == 1 and min(h["p"], o["p"]) == 0 and (h if h["pos"] == 1 else o)["g"] >= 4:
            cap = corto(m["casa"] if h["pos"] == 1 else m["ospite"])
            big.append((5 - livello(camp), d, f"la capolista imbattuta {cap} in {breve(camp)}", tr, "capolista"))
        elif h["pos"] >= n_sq - 1 and o["pos"] >= n_sq - 1 and n_sq >= 6:
            big.append((4 - livello(camp), d, f"{nome}, sfida tra le ultime due", tr, ""))
big.sort(key=lambda x: -x[0])
sel, cap = [], False
for b in big:
    if b[4] == "capolista":
        if cap: continue
        cap = True
    sel.append(b)
    if len(sel) == 3: break
if big and not any(b[3] for b in sel):  # spazio anche alla provincia di Terni
    t = next((b for b in big if b[3] and (b[4] != "capolista" or not cap)), None)
    if t: sel = sel[:2] + [t]


def elenco(xs): return xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + " e " + xs[-1]


# ---------- testo: prima la meta' settimana, poi il weekend ----------
fatti.sort(key=lambda x: (-x["peso"], x["liv"]))
top = fatti[:3]
if fatti and not any(f["terni"] for f in top):
    t = next((f for f in fatti if f["terni"]), None)
    if t: top = top[:2] + [t]
top.sort(key=lambda x: x["liv"])
parti = []
if naz_frasi: parti.append("In settimana " + naz_frasi[0] + ".")
senior = [racconta(f) for f in top if f["liv"] <= 3]
giov = [racconta(f) for f in top if f["liv"] > 3]
if senior: parti.append("Nei campionati regionali " + "; ".join(senior) + ".")
if giov: parti.append("Nelle giovanili " + "; ".join(giov) + ".")
for d, etichetta in [(sabato.isoformat(), "Sabato"), (domenica.isoformat(), "Domenica")]:
    xs = [b[2] for b in sel if b[1] == d] + naz_weekend.get(d, [])
    if xs: parti.append(f"{etichetta} occhi puntati su " + elenco(xs) + "." if xs[0][0].islower() or "–" in xs[0] else f"{etichetta} " + elenco(xs) + ".")
if not parti: print("Nessun fatto per il riquadro del", giovedi); sys.exit(0)
parti = [x[0].upper() + x[1:] for x in parti]
g = f"{sabato.day} e {domenica.day} {MESI[domenica.month-1]}" if sabato.month == domenica.month else f"{sabato.day} {MESI[sabato.month-1]} e {domenica.day} {MESI[domenica.month-1]}"
nuovo = {"titolo": f"Verso il weekend del {g}", "data": giovedi.isoformat(), "etichetta": "Metà settimana e weekend",
         "link_testo": "Le partite del weekend →", "testo": " ".join(parti), "auto": True}
if prova: print(json.dumps(nuovo, ensure_ascii=False, indent=1)); sys.exit(0)
for f in ["data/riepilogo_weekend.json", "react-app/data/riepilogo_weekend.json"]:
    try: vecchio = L(f)
    except Exception: vecchio = {}
    if vecchio.get("data") == nuovo["data"] and not vecchio.get("auto"): print("testo scritto a mano, non tocco", f); continue
    json.dump(nuovo, open(f"{ROOT}/{f}", "w", encoding="utf-8"), ensure_ascii=False, indent=2); print("scritto", f)
