"""
Scraper notizie PROVINCIA DI TERNI - Google News RSS (ultimi 30 giorni)
Bing dava quasi solo notizie vecchie: Google News con "when:30d" restituisce solo notizie recenti.
"""

import gzip
import json
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone, timedelta

QUERIES = [
    "pallavolo Terni",
    "volley Terni",
    "Terni Volley Academy",
    "pallavolo Narni",
    "Narni Sport Academy",
    "pallavolo Orvieto",
    "Orvieto Volley Academy",
    "Amerina pallavolo",
    "pallavolo Amelia",
    "San Gemini volley",
    "Colleluna volley",
    "pallavolo Arrone",
    "Acquasparta volley",
    "Bosico volley",
    "CLT Terni pallavolo",
]

KEYWORDS_TERNI = [
    "terni", "narni", "orvieto", "amelia", "acquasparta",
    "sangemini", "san gemini", "ternana", "ternano",
    "terni volley", "narni sport", "tva terni",
    "umbria", "sangemini don bosco volley", "amerina", "bosico",
    "arrone", "colleluna", "terni volley academy", "dragons terni",
]

# Testate ammesse (si controlla il sito della fonte indicato da Google News)
ALLOWED_SOURCES = [
    "legavolley.it",
    "federvolley.it",
    "pianetavolley.net",
    "volleyumbria.it",
    "sporterni.it",
    "ternitoday.it",
    "umbriaon.it",
    "umbria24.it",
    "terninrete.it",
    "orvietonews.it",
    "orvietosport.it",
    "orvietosi.it",
    "sport.quotidiano.net",
    "lanazione.it",
    "ilmessaggero.it",
    "corrieredellumbria.it",
    "umbria.corriere.it",
    "umbriajournal.com",
    "ternilife.com",
    "valleumbrasport.it",
]

# Titoli in inglese (pagine tradotte della Lega): si tengono solo quelle in italiano
TITOLI_INGLESI = re.compile(r"\b(win|wins|defeated|facing|against|weekend's|results|beat|beats|match|good)\b", re.I)

EXCLUDE_KEYWORDS = [
    "superenalotto",
    "sir perugia", "perugia volley", "sirio perugia",
    "bartoccini", "black angels", "magione", "san feliciano",
]

LIMIT = 20
OUTPUT_PATH = Path(__file__).resolve().parent.parent / "react-app" / "data" / "terni.json"
HEADERS = {"User-Agent": "Mozilla/5.0"}


def fetch_og_image(url, timeout=8):
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as response:
            raw = response.read(60000)
            if response.headers.get("Content-Encoding") == "gzip":
                import gzip as gz
                raw = gz.decompress(raw)
            html = raw.decode("utf-8", errors="ignore")
    except Exception:
        return None
    match = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']', html, re.IGNORECASE)
    if not match:
        match = re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']', html, re.IGNORECASE)
    return match.group(1) if match else None


def build_rss_url(query):
    q = urllib.parse.quote(query + " when:30d")
    return f"https://news.google.com/rss/search?q={q}&hl=it&gl=IT&ceid=IT:it"


def fetch_rss(query):
    url = build_rss_url(query)
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=30) as response:
            return response.read()
    except Exception as e:
        print(f"  ERRORE per '{query}': {e}")
        return None


def extract_real_url(bing_link):
    try:
        parsed = urllib.parse.urlparse(bing_link)
        params = urllib.parse.parse_qs(parsed.query)
        if "url" in params:
            return params["url"][0]
    except Exception:
        pass
    return bing_link


def source_from_url(url):
    try:
        return urllib.parse.urlparse(url).netloc.replace("www.", "")
    except Exception:
        return ""


def parse_date_safe(date_str):
    if not date_str:
        return datetime.min.replace(tzinfo=timezone.utc)
    try:
        dt = parsedate_to_datetime(date_str)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return datetime.min.replace(tzinfo=timezone.utc)


def is_local(title, excerpt):
    text = (title + " " + excerpt).lower()
    return any(k in text for k in KEYWORDS_TERNI)


def parse_rss(xml_bytes, limit):
    try:
        root = ET.fromstring(xml_bytes)
    except ET.ParseError:
        return []
    items = root.findall("./channel/item")[:limit]
    posts = []
    for item in items:
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        pub_date = (item.findtext("pubDate") or "").strip()
        source_el = item.find("source")
        source_name = (source_el.text or "").strip() if source_el is not None else ""
        source = source_from_url(source_el.get("url", "")) if source_el is not None else source_from_url(link)
        # Google News aggiunge " - Nome testata" in fondo al titolo
        if source_name and title.endswith(" - " + source_name):
            title = title[: -len(" - " + source_name)].strip()
        if not title or TITOLI_INGLESI.search(title):
            continue
        posts.append({
            "source": source,
            "title": title,
            "excerpt": f"Fonte: {source}" if source else "",
            "createdTime": pub_date,
            "image": None,
            "permalink": link,
        })
    return posts


def main():
    all_posts = []
    seen_links = set()

    for query in QUERIES:
        print(f"Scarico: '{query}'...", end=" ", flush=True)
        xml_bytes = fetch_rss(query)
        if not xml_bytes:
            continue
        posts = parse_rss(xml_bytes, LIMIT)
        nuove = 0
        for p in posts:
            if (p["permalink"] not in seen_links
                    and is_local(p["title"], p["excerpt"])
                    and any(p["source"].endswith(s) for s in ALLOWED_SOURCES)
                    and not any(k in (p["title"] + " " + p["excerpt"]).lower() for k in EXCLUDE_KEYWORDS)):
                seen_links.add(p["permalink"])
                all_posts.append(p)
                nuove += 1
        print(f"{nuove} notizie locali")

    print(f"\nTotale: {len(all_posts)} notizie locali trovate")

    # Ordina per data decrescente
    all_posts.sort(key=lambda p: -parse_date_safe(p["createdTime"]).timestamp())

    # Filtra notizie più vecchie di 30 giorni
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    all_posts = [p for p in all_posts if parse_date_safe(p["createdTime"]) > cutoff]

    all_posts = all_posts[:50]

    for i, p in enumerate(all_posts):
        p["id"] = str(i + 1)

    print("Recupero immagini di anteprima...")
    for p in all_posts:
        p["image"] = fetch_og_image(p["permalink"])

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps({"generatedAt": datetime.now(timezone.utc).isoformat(), "posts": all_posts}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Salvate {len(all_posts)} notizie in: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
