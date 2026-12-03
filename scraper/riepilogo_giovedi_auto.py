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


ieri = (lunedi - dt.timedelta(days=1)).isoformat()
mercoledi = (lunedi + dt.timedelta(days=2)).isoformat()
fatti = []  # (peso, frase)
for cid, lst in rc["partite"].items():
    camp = nomi.get(cid, cid)
    if "Under 13" in camp or "Under 12" in camp: continue
    gare = [m for m in lst if m.get("data") in SETT and punti(m.get("risultato"))]
    if not gare: continue
    prima, dopo = classifica(lst, ieri), classifica(lst, mercoledi)
    n_sq = len(dopo)
    for m in gare:
        e = esito(m); v, p = e["v"], e["p"]
        if v not in dopo or p not in dopo: continue
        dv, pv = dopo[v], prima.get(v, {"pos": 99, "v": 0})
        motivi = []; peso = 0
        if dv["pos"] == 1 and pv.get("pos", 99) != 1: motivi.append("va in testa"); peso += 6
        elif dv["pos"] == 1: motivi.append("resta in testa"); peso += 3
        elif dv["pos"] <= 3 and pv.get("pos", 99) > dv["pos"]: motivi.append(f"sale al {dv['pos']}° posto"); peso += 3
        if pv.get("v", 0) == 0 and dv["v"] == 1 and dv["g"] >= 3: motivi.append("trova la prima vittoria della stagione"); peso += 5
        if dv["p"] == 0 and dv["g"] >= 4 and dv["pos"] == 1: motivi.append("ancora imbattuta"); peso += 1
        if prima.get(p, {}).get("pos", 99) <= 2 and prima.get(v, {}).get("pos", 99) <= 3: peso += 4  # scontro al vertice
        if e["tie"]: peso += 2
        if e["rimonta"]: peso += 1
        if not motivi and not e["tie"]: continue
        peso += max(0, 8 - livello(camp))  # le categorie piu' alte contano di piu'
        come = f"{e['ws']}-{e['ls']}" + (" al tie-break" if e["tie"] else (" in rimonta" if e["rimonta"] else ""))
        frase = f"in {breve(camp)} {bello(v)} batte {bello(p)} {come}"
        if motivi: frase += " e " + " e ".join(motivi[:2])
        fatti.append((peso, livello(camp), frase, terni(v) or terni(p)))

# gare nazionali infrasettimanali delle squadre umbre
UMBRE = ["PERUGIA", "ALTOTEVERE", "TERNI", "MARSCIANO", "CASTELLO", "SIRIO", "SIR ITS", "BARTOCCINI", "CHIUSI", "TRESTINA"]
naz_frasi = []; prossime_naz = []
for f in ["data/risultati_nazionali.json", "data/risultati_nazionali_fipav.json"]:
    try: ms = L(f)["matches"]
    except Exception: continue
    for m in ms:
        umbra = next((s for s in (m["home"], m["away"]) if any(k in s.upper() for k in UMBRE)), None)
        if not umbra: continue
        comp = re.sub(r" Girone.*", "", m.get("competition", ""))
        if m.get("dataIso") in SETT and punti(m.get("score")):
            a, b = punti(m["score"]); casa = umbra == m["home"]
            vince = (a > b) == casa; altra = m["away"] if casa else m["home"]
            ris = f"{max(a, b)}-{min(a, b)}"
            naz_frasi.append(f"in {comp} {bello(umbra)} " + (f"vince {ris} " if vince else f"perde {ris} ") + ("in casa contro " if casa else "sul campo di ") + bello(altra))
        if m.get("dataIso") in WEEKEND and m.get("status") == "in programma" and comp.startswith(("Superlega", "Serie A")):
            g = GIORNI[dt.date.fromisoformat(m["dataIso"]).weekday()]
            prossime_naz.append(f"{g} {bello(m['home'])}–{bello(m['away'])} in {comp}")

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
        nome = f"{bello(m['casa'])}–{bello(m['ospite'])} in {breve(camp)}"
        tr = terni(m["casa"]) or terni(m["ospite"])
        if h["pos"] <= 4 and o["pos"] <= 4: big.append((12 - livello(camp) - h["pos"] - o["pos"], f"{nome}, sfida tra {min(h['pos'], o['pos'])}ª e {max(h['pos'], o['pos'])}ª", tr))
        elif min(h["pos"], o["pos"]) == 1 and min(h["p"], o["p"]) == 0 and (h if h["pos"] == 1 else o)["g"] >= 4:
            big.append((5 - livello(camp), f"la capolista imbattuta {bello(m['casa'] if h['pos'] == 1 else m['ospite'])} in {breve(camp)}", tr, "capolista"))
        elif h["pos"] >= n_sq - 1 and o["pos"] >= n_sq - 1 and n_sq >= 6: big.append((4 - livello(camp), f"{nome}, sfida tra le ultime due", tr))
big.sort(key=lambda x: -x[0])

# ---------- testo ----------
fatti.sort(key=lambda x: (-x[0], x[1]))
parti = []
if naz_frasi: parti.append(naz_frasi[0][0].upper() + naz_frasi[0][1:] + ".")
top = fatti[:3]
if fatti and not any(f[3] for f in top):
    t = next((f for f in fatti if f[3]), None)
    if t: top = top[:2] + [t]  # spazio anche alla provincia di Terni
scelti = [f[2] for f in top]
if scelti:
    parti.append("A metà settimana " + scelti[0] + ".")
    for s in scelti[1:]: parti.append(s[0].upper() + s[1:] + ".")
sel, cap = [], False
for b in big:
    if len(b) > 3:
        if cap: continue
        cap = True
    sel.append(b)
    if len(sel) == 3: break
if big and not any(b[2] for b in sel):
    t = next((b for b in big if b[2] and (len(b) == 3 or not cap)), None)
    if t: sel = sel[:2] + [t]
w = [b[1] for b in sel]
if w or prossime_naz:
    frase = "Nel weekend spiccano " + (", ".join(w[:-1]) + " e " + w[-1] if len(w) > 1 else (w[0] if w else ""))
    if prossime_naz: frase = (frase + "; " if w else "Nel weekend ") + "nei nazionali " + prossime_naz[0]
    parti.append(frase + ".")
if len(parti) < 2: print("Troppo pochi fatti per il riquadro del", giovedi); sys.exit(0)
g = f"{sabato.day} e {domenica.day} {MESI[domenica.month-1]}" if sabato.month == domenica.month else f"{sabato.day} {MESI[sabato.month-1]} e {domenica.day} {MESI[domenica.month-1]}"
nuovo = {"titolo": f"Verso il weekend del {g}", "data": giovedi.isoformat(), "etichetta": "Metà settimana e weekend",
         "testo": " ".join(parti), "auto": True}
if prova: print(json.dumps(nuovo, ensure_ascii=False, indent=1)); sys.exit(0)
for f in ["data/riepilogo_weekend.json", "react-app/data/riepilogo_weekend.json"]:
    try: vecchio = L(f)
    except Exception: vecchio = {}
    if vecchio.get("data") == nuovo["data"] and not vecchio.get("auto"): print("testo scritto a mano, non tocco", f); continue
    json.dump(nuovo, open(f"{ROOT}/{f}", "w", encoding="utf-8"), ensure_ascii=False, indent=2); print("scritto", f)
