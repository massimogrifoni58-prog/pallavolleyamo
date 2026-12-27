"""
fetch_merge_regionali_giovanili.py
Dopo che fetch_calendario_fipav.py ha rigenerato calendario_regionali.json
(Serie C e D), questo script aggiunge i campionati giovanili (Under 17,
Under 19, 1 Divisione) leggendoli DIRETTAMENTE dal portale FIPAV Umbria,
con date e risultati ufficiali.
Se il sito FIPAV non risponde o i dati sono incompleti, usa come riserva
il backup data/giovanili_backup.json. Il backup viene aggiornato a ogni
esecuzione.

I campionati nuovi (seconde fasi Gold e Silver, tornei, finali, Under 12 e 13)
entrano da soli: l'elenco viene letto ogni volta dal portale FIPAV. La lista
GIOVANILI qui sotto resta come riserva se l'elenco non e' raggiungibile.

Uso:
    python fetch_merge_regionali_giovanili.py
"""

import json
import re
import time
from pathlib import Path

from fetch_calendario_fipav import fetch_campionato
from fetch_risultati import get_indice_campionati

BASE_DIR = Path(__file__).resolve().parent.parent
REGIONALI_PATH = BASE_DIR / "react-app" / "data" / "calendario_regionali.json"
GIOVANILI_BACKUP_PATH = BASE_DIR / "data" / "giovanili_backup.json"

URL_FIPAV = (
    "https://umbria.portalefipav.net/risultati-classifiche.aspx"
    "?ComitatoId=30&StId=2410&DataDa=&StatoGara=&CId={cid}&SId=&PId=7323&btFiltro=CERCA"
)

# Quali campionati dell'elenco FIPAV entrano nel calendario (oltre a Serie C e D)
DA_SEGUIRE = re.compile(r"\bunder \d+|\b(1|2|prima|seconda) divisione", re.I)

# Nelle fasi finali il portale scrive "Vincente Gara N. 6001" o "1^ posizione - ..."
# finche' non si conosce la squadra: quelle partite entrano quando c'e' il nome vero.
SQUADRA_DA_DEFINIRE = re.compile(r"\b(vincente|perdente) gara\b|\d+\^ posizione", re.I)

PAUSA = 0.5

# (id nel sito, nome, numero campionato FIPAV)
GIOVANILI = [
    ("giov-under-17-femminile-elite", "Under 17 Femminile ELITE", 93441),
    ("giov-under-17-femminile-girone-a", "Under 17 Femminile Girone A", 93442),
    ("giov-under-17-femminile-girone-b", "Under 17 Femminile Girone B", 93443),
    ("giov-under-17-femminile-girone-c", "Under 17 Femminile Girone C", 93444),
    ("giov-under-17-femminile-girone-d", "Under 17 Femminile Girone D", 93445),
    ("giov-under-17-femminile-girone-e", "Under 17 Femminile Girone E", 93446),
    ("giov-under-17-femminile-girone-f", "Under 17 Femminile Girone F", 93447),
    ("giov-under-17-femminile-girone-g", "Under 17 Femminile Girone G", 93448),
    ("giov-under-19-femminile-elite", "Under 19 Femminile ELITE", 93238),
    ("giov-under-19-femminile-girone-a", "Under 19 Femminile Girone A", 93415),
    ("giov-under-19-femminile-girone-b", "Under 19 Femminile Girone B", 93416),
    ("giov-under-19-maschile-girone-a", "Under 19 Maschile Girone A", 93524),
    ("giov-under-19-maschile-girone-b", "Under 19 Maschile Girone B", 93525),
    ("giov-1-divisione-femminile-girone-a", "1 Divisione Femminile Girone A", 93004),
    ("giov-1-divisione-femminile-girone-b", "1 Divisione Femminile Girone B", 93005),
    ("giov-2-divisione-femminile-girone-a", "2 Divisione Femminile Girone A", 93804),
    ("giov-2-divisione-femminile-girone-b", "2 Divisione Femminile Girone B", 93805),
    ("giov-2-divisione-femminile-girone-c", "2 Divisione Femminile Girone C", 93806),
    ("giov-2-divisione-femminile-girone-d", "2 Divisione Femminile Girone D", 93807),
    ("giov-under-15-maschile-girone-a", "Under 15 Maschile Girone A", 93878),
    ("giov-under-15-maschile-girone-b", "Under 15 Maschile Girone B", 93879),
    ("giov-under-15-femminile-girone-a", "Under 15 Femminile Girone A", 93840),
    ("giov-under-15-femminile-girone-b", "Under 15 Femminile Girone B", 93841),
    ("giov-under-15-femminile-girone-c", "Under 15 Femminile Girone C", 93842),
    ("giov-under-14-femminile-girone-d", "Under 14 Femminile Girone D", 93891),
    ("giov-under-14-femminile-girone-e", "Under 14 Femminile Girone E", 93892),
    ("giov-under-15-femminile-girone-f", "Under 15 Femminile Girone F", 93845),
    ("giov-under-15-femminile-girone-g", "Under 15 Femminile Girone G", 93846),
    ("giov-under-17-maschile-girone-b", "Under 17 Maschile Girone B", 93528),
    ("giov-under-14-maschile-girone-unico", "Under 14 Maschile Girone Unico", 94030),
    ("giov-under-17-maschile-girone-a", "Under 17 Maschile Girone A", 93527),
    ("giov-under-15-femminile-girone-d", "Under 15 Femminile Girone D", 93843),
    ("giov-under-15-femminile-girone-e", "Under 15 Femminile Girone E", 93844),
    ("giov-under-14-femminile-girone-a", "Under 14 Femminile Girone A", 93888),
    ("giov-under-14-femminile-girone-b", "Under 14 Femminile Girone B", 93889),
    ("giov-under-14-femminile-girone-c", "Under 14 Femminile Girone C", 93890),
]


def id_campionato(nome):
    """'Under 17 Femminile GOLD1' -> 'giov-under-17-femminile-gold1'"""
    return "giov-" + re.sub(r"[^a-z0-9]+", "-", nome.lower()).strip("-")


def elenco_campionati():
    """Lista fissa piu' tutti i campionati nuovi trovati nell'elenco FIPAV."""
    elenco = list(GIOVANILI)
    numeri = {cid for _, _, cid in GIOVANILI}
    try:
        indice = get_indice_campionati()
    except (Exception, SystemExit) as e:  # get_indice_campionati esce se il sito non risponde
        print(f"ATTENZIONE: elenco FIPAV non disponibile ({e}), uso la lista fissa")
        return elenco
    for cid, nome in indice:
        if int(cid) not in numeri and DA_SEGUIRE.search(nome):
            elenco.append((id_campionato(nome), nome, int(cid)))
            numeri.add(int(cid))
    return elenco


def carica_json(path):
    if path.exists():
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def main():
    regionali_data = carica_json(REGIONALI_PATH)
    campionati = regionali_data.get("campionati", [])
    partite = regionali_data.get("partite", {})

    backup = carica_json(GIOVANILI_BACKUP_PATH)
    backup_campionati = backup.get("campionati", [])
    backup_partite = backup.get("partite", {})

    id_esistenti = {c["id"] for c in campionati}

    # 1) Ripristina dal backup (riserva)
    for c in backup_campionati:
        if c["id"] not in id_esistenti:
            campionati.append(c)
            id_esistenti.add(c["id"])
    for cat_id, lista in backup_partite.items():
        partite[cat_id] = lista
    print(f"Backup giovanili: {len(backup_partite)} categorie")

    # 2) Aggiorna dal portale FIPAV
    aggiornati = 0
    da_riserva = 0
    for gid, nome, cid in elenco_campionati():
        time.sleep(PAUSA)
        url = URL_FIPAV.format(cid=cid)
        print(f"Scarico {nome}...", end=" ", flush=True)
        fresche = fetch_campionato({"id": gid, "nome": nome, "url": url})
        if not fresche:  # collegamento caduto: si riprova una volta
            time.sleep(5)
            fresche = fetch_campionato({"id": gid, "nome": nome, "url": url})
        fresche = [p for p in fresche if not SQUADRA_DA_DEFINIRE.search(p["casa"] + " | " + p["ospite"])]
        vecchie = partite.get(gid, [])
        if fresche and len(fresche) >= 0.8 * len(vecchie):
            partite[gid] = fresche
            giocate = sum(1 for p in fresche if p.get("risultato"))
            print(f"OK ({len(fresche)} partite, {giocate} con risultato)")
            aggiornati += 1
        elif not fresche and not vecchie:
            print("nessuna partita con squadre gia' definite")
        else:
            print(f"ATTENZIONE: dati FIPAV incompleti ({len(fresche)} contro {len(vecchie)}), uso il backup")
            da_riserva += 1
        if not partite.get(gid):
            partite.pop(gid, None)
            continue  # nessuna partita con squadre note: per ora non si mostra
        if gid not in id_esistenti:
            campionati.append({"id": gid, "nome": nome, "url": url})
            id_esistenti.add(gid)

    print(f"Giovanili aggiornati dalla FIPAV: {aggiornati}, dal backup: {da_riserva}")

    # 3) Salva il backup aggiornato
    giovanili_da_salvare = {
        "campionati": [c for c in campionati if c["id"].startswith("giov-")],
        "partite": {k: v for k, v in partite.items() if k.startswith("giov-")},
    }
    GIOVANILI_BACKUP_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(GIOVANILI_BACKUP_PATH, "w", encoding="utf-8") as f:
        json.dump(giovanili_da_salvare, f, ensure_ascii=False, indent=2)

    regionali_data["campionati"] = campionati
    regionali_data["partite"] = partite

    with open(REGIONALI_PATH, "w", encoding="utf-8") as f:
        json.dump(regionali_data, f, ensure_ascii=False, indent=2)

    totale = sum(len(v) for v in partite.values())
    print(f"Salvato calendario_regionali.json con {len(campionati)} campionati, {totale} partite totali")


if __name__ == "__main__":
    main()