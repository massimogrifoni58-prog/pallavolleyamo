import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import nazionaleRaw from "../data/nazionale.json";
import nazionaliRaw from "../data/nazionali.json";
import regionaliRaw from "../data/regionali.json";
import terniRaw from "../data/terni.json";
import perugiaRaw from "../data/perugia.json";
import risultatiData from "../data/risultati.json";
import risultatiNazionali from "../data/risultati_nazionali.json";
import risultatiNazionaliFipav from "../data/risultati_nazionali_fipav.json";
import allenatoriData from "../data/allenatori.json";
import articoliSocietaData from "../data/articoli-societa.json";
import facebookNewsData from "../data/facebook_news.json";
import facebookCandidatiData from "../data/facebook_candidati.json";
import facebookApprovatiData from "../data/facebook_approvati.json";
import pilloleData from "../data/pillole.json";
import coachNewsData from "../data/coach_news.json";
import diretteData from "../data/dirette.json";
import glossarioData from "../data/glossario.json";
import mentalCoachData from "../data/mental_coach.json";
import pilloleEserciziData from "../data/pillole_esercizi_regole.json";
import pilloleMentaleData from "../data/pillole_mentale_citazioni.json";
import { Analytics } from '@vercel/analytics/react';
import preparazioneFisicaData from "../data/preparazione-fisica.json";
import mercatoData from "../data/mercato.json";
import newsGeneraliRaw from "../data/news_generali.json";
import squadreTopData from "../data/squadre_top.json";
import calendarioSquadreData from "../data/calendario_squadre.json";
import { cronaca as cronacaPartita, leggiSet, nomeBello } from "./cronaca.js";
import { PulsanteGrafica, PulsanteGraficaWeekend, PulsanteGraficaSquadra } from "./GraficaRisultato.jsx";
import VicinoATe from "./VicinoATe.jsx";
import ClassificaInterattiva from "./ClassificaInterattiva.jsx";
// I grafici animati delle classifiche si scaricano solo quando si apre la pagina Classifiche
const GraficiClassifica = lazy(() => import("./GraficiClassifica.jsx"));
import MiaSquadraInterattiva from "./MiaSquadraInterattiva.jsx";
import RisultatiCalendario from "./RisultatiCalendario.jsx";
import pallavoloUmbriaData from "../data/pallavolo-umbria.json";
import calendarioRegionaliData from "../data/calendario_regionali.json";
import riepilogoWeekendData from "../data/riepilogo_weekend.json";
import squadraSettimanaData from "../data/squadra_settimana.json";

// Pulizia notizie esterne: solo notizie recenti, di pallavolo, senza doppioni.
// Età massima in giorni per sezione: le notizie più vecchie non si mostrano.
const NEWS_DOMINI_ESCLUSI = ["blastingnews.com", "calciomercato.com"];
const NEWS_ETA_MAX = { nazionali: 14, nazionale: 30, regionali: 30, terni: 30, perugia: 30, generali: 14 };
// Temi che non sono notizie di pallavolo (scommesse, lotterie, oroscopi...)
const NEWS_TEMI_ESCLUSI = /scommess|quote vincente|bookmaker|superenalotto|lotteria|gratta e vinci|oroscopo/i;
// Una notizia deve parlare di pallavolo nel titolo o nel sommario (tranne le notizie generali dell'Umbria)
const NEWS_PAROLE_VOLLEY = /volley|pallavol|superlega|fipav|\bcev\b|\bvnl\b|schiacci|palleggi|opposto|tie-?break|\bset\b|serie [abcd][123]?\b|under ?\d\d|black angels|bartoccini|sir susa|sirio|azzurr/i;
function chiaveTitolo(t) {
  return (t || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "").slice(0, 60);
}
function pulisciNews(data, sezione) {
  const giorni = NEWS_ETA_MAX[sezione] || 30;
  const adesso = Date.now();
  const limite = adesso - giorni * 24 * 3600 * 1000;
  const visti = new Set();
  const posts = (data.posts || []).filter((p) => {
    const link = p.permalink || "";
    const titolo = p.title || "";
    const testo = titolo + " " + (p.excerpt || "");
    if (NEWS_DOMINI_ESCLUSI.some((d) => link.includes(d))) return false;
    if (/^Posts tagged with/i.test(titolo)) return false;
    const t = new Date(p.createdTime).getTime();
    if (isNaN(t) || t < limite || t > adesso + 24 * 3600 * 1000) return false;
    if (NEWS_TEMI_ESCLUSI.test(testo)) return false;
    if (sezione !== "generali" && !NEWS_PAROLE_VOLLEY.test(testo)) return false;
    const chiave = chiaveTitolo(titolo);
    if (!chiave || visti.has(chiave)) return false;
    visti.add(chiave);
    return true;
  });
  posts.sort((a, b) => new Date(b.createdTime) - new Date(a.createdTime));
  return { ...data, posts };
}
const nazionaleData = pulisciNews(nazionaleRaw, "nazionale");
const nazionaliData = pulisciNews(nazionaliRaw, "nazionali");
const regionaliData = pulisciNews(regionaliRaw, "regionali");
const terniData = pulisciNews(terniRaw, "terni");
const perugiaData = pulisciNews(perugiaRaw, "perugia");
const newsGeneraliData = pulisciNews(newsGeneraliRaw, "generali");
// Leaflet (la mappa) si scarica solo quando si apre la pagina Mappa
let L = null;
async function caricaLeaflet() {
  if (!L) {
    const [mod] = await Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")]);
    L = mod.default || mod;
  }
  return L;
}
import societaData from "../data/societa.json";
import puntoPvaData from "../data/punto_pva.json";
import squadreIscritteData from "../data/squadre-iscritte.json";
const MAX_NEWS_PER_SECTION = 15;

const SECTIONS = {
  nazionale: { title: "Le Nazionali azzurre", data: nazionaleData },
  nazionali: { title: "Campionati nazionali", data: nazionaliData },
  regionali: { title: "Volley umbro", data: regionaliData },
  terni: { title: "Provincia di Terni", data: terniData },
  perugia: { title: "Provincia di Perugia", data: perugiaData },
};

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (!isNaN(d.getTime())) return d.toLocaleDateString("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  // Prova formato italiano "19 luglio 2026"
  const match = iso.match(/(\d{1,2})\s+(\w+)\s+(\d{4})/);
  if (match) {
    const mese = MESI_IT[match[2].toLowerCase()];
    if (mese !== undefined) {
      const d2 = new Date(parseInt(match[3]), mese, parseInt(match[1]));
      return d2.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
    }
  }
  return iso;
}

const MESI_IT = {
  "gennaio": 0, "febbraio": 1, "marzo": 2, "aprile": 3,
  "maggio": 4, "giugno": 5, "luglio": 6, "agosto": 7,
  "settembre": 8, "ottobre": 9, "novembre": 10, "dicembre": 11
};

function parseDate(post) {
  const str = post.createdTime || "";
  // Prova formato standard
  const d = new Date(str);
  if (!isNaN(d.getTime())) return d.getTime();
  // Prova formato italiano "19 luglio 2026"
  const match = str.match(/(\d{1,2})\s+(\w+)\s+(\d{4})/);
  if (match) {
    const giorno = parseInt(match[1]);
    const mese = MESI_IT[match[2].toLowerCase()];
    const anno = parseInt(match[3]);
    if (mese !== undefined) return new Date(anno, mese, giorno).getTime();
  }
  return 0;
}
const SUBSCRIBE_KEY = "pva_iscritto";
function useSubscribed() {
  const [subscribed, setSubscribed] = useState(
    () => localStorage.getItem(SUBSCRIBE_KEY) === "1"
  );

  useEffect(() => {
    const onStorage = () =>
      setSubscribed(localStorage.getItem(SUBSCRIBE_KEY) === "1");
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function subscribe() {
    localStorage.setItem(SUBSCRIBE_KEY, "1");
    setSubscribed(true);
  }

  function unsubscribe() {
    localStorage.removeItem(SUBSCRIBE_KEY);
    setSubscribed(false);
  }

  return { subscribed, subscribe, unsubscribe };
}

function useRoute() {
  const getRoute = () => {
    const path = window.location.pathname.replace(/^\//, "");
    return path || "home";
  };
  const [route, setRoute] = useState(getRoute());

  useEffect(() => {
    const onPopState = () => setRoute(getRoute());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  return route;
}

// Pagina chiusa o spostata: porta al nuovo indirizzo senza lasciare quello vecchio nella cronologia
function VaiA({ pagina }) {
  useEffect(() => {
    window.history.replaceState({}, "", "/" + pagina);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [pagina]);
  return null;
}

function navigateTo(path) {
  window.history.pushState({}, "", "/" + (path === "home" ? "" : path));
  window.scrollTo(0, 0);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function truncate(text, max) {
  if (!text) return text;
  return text.length > max ? text.slice(0, max).trim() + "…" : text;
}

// Foto della notizia; se manca (o non si carica) mostra un riquadro sobrio con il logo e la fonte
// Immagini quasi quadrate (di solito loghi): vanno mostrate intere, non ritagliate e ingrandite
function segnaSeLogo(e, classe) {
  const im = e.currentTarget;
  const r = im.naturalWidth / (im.naturalHeight || 1);
  if (r > 0.8 && r < 1.25) im.classList.add(classe);
}

// Solo foto del sito (o fornite a PallaVolleyAmo): le foto di altri siti non si mostrano
function fotoPropria(src) {
  if (!src) return null;
  if (/^\/(?!\/)/.test(src) || src.startsWith("data:") || /^https?:\/\/(www\.)?pallavolleyamo\.it\//i.test(src)) return src;
  return null;
}

// Immagine PVA per tema (create da PallaVolleyAmo, in public/temi/): si usa quando la notizia non ha una foto propria
function temaNotizia(testo) {
  const t = (testo || "").toLowerCase();
  if (/\bbeach\b|sabbia/.test(t)) return "/temi/beach.jpg";
  if (/nazionale|azzurr|italvolley|\bvnl\b|nations league|mondial|europe[io]|olimpi|de giorgi|velasco/.test(t)) return "/temi/nazionale.jpg";
  if (/\bunder\s?\d|\bu1\d\b|giovanil|minivolley|\bcqt\b|trofeo dei territori|trofeo delle regioni|kinder|join the game/.test(t)) return "/temi/giovanili.jpg";
  if (/superlega|serie a\s?[123]?\b|\ba[123]\b|block devils|\bsir\b|bartoccini|black angels|lega volley|champions|coppa italia|\bcev\b/.test(t)) return "/temi/serie-a.jpg";
  if (/serie [bcd]\b|\bb[12]\b|divisione|regional/.test(t)) return "/temi/campionati.jpg";
  return "/temi/generica.jpg";
}

function CardImmagine({ src: srcOriginale, alt, fonte, testo }) {
  const src = fotoPropria(srcOriginale) || temaNotizia(testo || alt);
  const [errore, setErrore] = useState(false);
  if (src && !errore) {
    return <img className="card__image" src={src} alt={alt || ""} loading="lazy" onLoad={(e) => segnaSeLogo(e, "card__image--quadrata")} onError={() => setErrore(true)} />;
  }
  return (
    <div className="card__image card__segnaposto" aria-hidden="true">
      <img src="/logo-pva.svg" alt="" className="card__segnaposto-logo" />
      <span className="card__segnaposto-fonte">{fonte || "PallaVolleyAmo"}</span>
    </div>
  );
}

function fonteNotizia(post) {
  try { if (post.permalink) return new URL(post.permalink).hostname.replace("www.", ""); } catch (e) { /* link interno */ }
  return post.societa || post.source || "";
}

function PostCard({ post, subscribed, onClick }) {
  const [showPreview, setShowPreview] = useState(false);
  const excerpt = subscribed ? post.excerpt : truncate(post.excerpt, 70);

  const content = (
    <>
      <CardImmagine src={post.image} alt="" fonte={fonteNotizia(post)} testo={(post.title || "") + " " + (post.excerpt || "")} />
<div className="card__body">
       <span className="card__date">{formatDate(post.createdTime)}</span>
      {post.permalink && (() => { 
  try { 
    const host = new URL(post.permalink).hostname.replace("www.", "");
    return host ? <span className="card__source">{host}</span> : null;
  } catch(e) { 
    return post.societa ? <span className="card__source">{post.societa}</span> : null; 
  } 
})()}
       {post.title && <p className="card__title">{post.title}</p>}
       {excerpt && !excerpt.startsWith("Fonte:") && <p className="card__message">{excerpt}</p>}
    {!subscribed && (
          <span className="card__link card__link--locked">
            Per iscritti · Iscriviti per leggere tutto
          </span>
        )}
                {post.permalink && (
          <button
            className="card__action-btn card__action-btn--fb" title="Condividi su Facebook" aria-label="Condividi su Facebook"
            onClick={e => {
              e.stopPropagation();
              e.preventDefault();
              window.open(
               `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(post.permalink)}&quote=${encodeURIComponent("Leggi su PallaVolleyAmo")}`,
                'fb-share',
                'width=600,height=400'
              );
            }}
          >
            ↗
          </button>
        )}
      </div>
    </>
  );

  if (subscribed && post.permalink) {
    return (
      <a className="card" href={post.permalink} target="_blank" rel="noreferrer">
        {content}
      </a>
    );
  }

  if (onClick) {
    return <div className="card" style={{cursor:"pointer"}} onClick={() => { console.log("click articolo", onClick); onClick(); }}>{content}</div>;
  }

  if (subscribed && post.permalink) {
    return (
      <a className="card" href={post.permalink} target="_blank" rel="noreferrer">
        {content}
      </a>
    );
  }

  if (!subscribed && !onClick) {
    return (
      <a className="card card--locked" href="/iscrizione">
        {content}
      </a>
    );
  }

  return (
    <>
      {showPreview && (
        <div className="modal-overlay" onClick={() => setShowPreview(false)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowPreview(false)}>✕</button>
            {fotoPropria(post.image) && <img src={fotoPropria(post.image)} alt={post.title} className="modal-foto" />}
            <h2 className="modal-titolo">{post.title}</h2>
            <p className="modal-testo">{post.excerpt}</p>
            {post.permalink && (
              <a href={post.permalink} target="_blank" rel="noreferrer" className="modal-leggi-btn">
                Leggi l'articolo completo →
              </a>
            )}
          </div>
        </div>
      )}
      {post.permalink ? (
        <div className="card" style={{cursor:"pointer"}} onClick={() => setShowPreview(true)}>{content}</div>
      ) : (
        <div className="card">{content}</div>
      )}
    </>
  );
}

function Ticker({ posts }) {
  const [idx, setIdx] = useState(0);
  const [visible, setVisible] = useState(true);
  const [fermo, setFermo] = useState(false);

  // Gli ultimi risultati di pallavolo, mescolati alle notizie
  const voci = React.useMemo(() => {
    let risultati = [];
    try {
      const viste = new Set();
      risultati = tuttePartiteSquadre()
        .filter((m) => m.ris && leggiSet(m.ris))
        .sort((x, y) => y.data.localeCompare(x.data))
        .filter((m) => { const k = m.camp; if (viste.has(k)) return false; viste.add(k); return true; })
        .slice(0, 6)
        .map((m) => ({
          source: "Risultato " + categoriaBreve(m.camp),
          title: nomeBello(m.casa) + " " + m.ris + " " + nomeBello(m.ospite),
          interno: true,
        }));
    } catch (e) { risultati = []; }
    const out = [];
    const n = Math.max(posts.length, risultati.length);
    for (let i = 0; i < n; i++) {
      if (posts[i]) out.push(posts[i]);
      if (risultati[i]) out.push(risultati[i]);
    }
    return out;
  }, [posts]);

  useEffect(() => {
    if (voci.length === 0 || fermo) return;
    let t2;
    const timer = setInterval(() => {
      setVisible(false);
      t2 = setTimeout(() => {
        setIdx((i) => (i + 1) % voci.length);
        setVisible(true);
      }, 400);
    }, 6000);
    return () => { clearInterval(timer); clearTimeout(t2); };
  }, [voci, fermo]);

  if (voci.length === 0) return null;
  const post = voci[idx % voci.length];
  const esterno = !post.interno && post.permalink;

  return (
    <div className="ticker" onMouseEnter={() => setFermo(true)} onMouseLeave={() => setFermo(false)}
      onTouchStart={() => setFermo(true)} onTouchEnd={() => setTimeout(() => setFermo(false), 8000)}>
      <span className="ticker__label">VOLLEY UMBRIA</span>
      <a
        className="ticker__single"
        href={post.interno ? "/weekend-umbria" : (post.permalink || "#")}
        target={esterno ? "_blank" : undefined}
        rel="noreferrer"
        style={{ opacity: visible ? 1 : 0, transition: "opacity 0.4s ease" }}
      >
        {post.source ? <span style={{ color: "var(--gold)", fontWeight: 700, marginRight: "0.5rem", fontSize: "0.72rem", textTransform: "uppercase" }}>{post.source}</span> : null}
        {post.title || post.excerpt}
      </a>
    </div>
  );
}
// Codice di 4 numeri che apre il menu "Area riservata".
// Qui c'e' solo l'impronta (SHA-256) del codice, non il codice in chiaro.
// Le pagine riservate restano comunque protette dalle loro password.
const CODICE_AREA_HASH = "7237c4f82e34a4274b226ad5fd0646c53761330500ce78d5cfae89bf4efe4e4c";
const CODICE_AREA_CHIAVE = "pva_area_ok";
async function impronta(testo) {
  const dati = new TextEncoder().encode("pallavolleyamo:" + testo);
  const h = await crypto.subtle.digest("SHA-256", dati);
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function CodiceArea({ onOk }) {
  const [cod, setCod] = useState("");
  const [errore, setErrore] = useState("");
  const [tentativi, setTentativi] = useState(0);
  const [attesa, setAttesa] = useState(0);
  const inputRef = useRef(null);
  useEffect(() => { if (inputRef.current) inputRef.current.focus(); }, []);
  useEffect(() => {
    if (attesa <= 0) return;
    const t = setTimeout(() => setAttesa((a) => a - 1), 1000);
    return () => clearTimeout(t);
  }, [attesa]);
  async function prova(valore) {
    if (valore.length !== 4 || attesa > 0) return;
    let giusto = false;
    try { giusto = (await impronta(valore)) === CODICE_AREA_HASH; } catch (e) { giusto = false; }
    if (giusto) {
      try { sessionStorage.setItem(CODICE_AREA_CHIAVE, "1"); } catch (e) {}
      onOk();
      return;
    }
    const n = tentativi + 1;
    setTentativi(n);
    setCod("");
    if (n % 3 === 0) { setAttesa(30); setErrore("Troppi tentativi: riprova tra poco."); }
    else setErrore("Codice sbagliato");
  }
  return (
    <form className="codice-area" onSubmit={(e) => { e.preventDefault(); prova(cod); }}>
      <label className="codice-area__label" htmlFor="codice-area-input">Inserisci il codice</label>
      <input
        id="codice-area-input"
        ref={inputRef}
        className="codice-area__input"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]*"
        maxLength={4}
        value={cod}
        disabled={attesa > 0}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, 4);
          setCod(v);
          setErrore("");
          if (v.length === 4) prova(v);
        }}
        aria-label="Codice di 4 numeri"
      />
      <p className="codice-area__msg">{attesa > 0 ? `Attendi ${attesa} secondi` : errore || "4 numeri"}</p>
    </form>
  );
}

function NavDropdown({ label, items, subscribed, tre, conCodice }) {
  const [open, setOpen] = useState(false);
  const [sbloccato, setSbloccato] = useState(() => {
    if (!conCodice) return true;
    try { return sessionStorage.getItem(CODICE_AREA_CHIAVE) === "1"; } catch (e) { return false; }
  });
  const [shift, setShift] = useState(0);
  const ref = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) { setShift(0); return; }
    const el = menuRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const m = 8;
    let s = 0;
    if (r.left < m) s = m - r.left;
    else if (r.right > window.innerWidth - m) s = (window.innerWidth - m) - r.right;
    setShift(s);
  }, [open, sbloccato]);

  const ricco = items.some((i) => i.sub);
  return (
    <div className="nav-dropdown" ref={ref}>
      <button className="nav-btn nav-btn--drop" onClick={() => setOpen(!open)}>
        {label} <span className="nav-btn__arrow">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div
          ref={menuRef}
          className={"nav-dropdown__menu" + (ricco ? " nav-dropdown__menu--ricco" : "") + (tre ? " nav-dropdown__menu--tre" : "")}
          style={shift ? { marginLeft: shift + "px" } : undefined}
        >
          {!sbloccato ? <CodiceArea onOk={() => setSbloccato(true)} /> : items.map((item) => {
            const locked = item.locked && !subscribed;
            if (item.sub) {
              return (
                <a
                  key={item.href}
                  className={"nav-dropdown__item nav-dropdown__item--ricco" + (item.evidenza ? " nav-dropdown__item--evidenza" : "") + (item.largo || item.evidenza ? " nav-dropdown__item--largo" : "")}
                  href={locked ? "/iscrizione" : item.href}
                  onClick={() => setOpen(false)}
                  style={locked ? { opacity: 0.65 } : {}}
                >
                  <span className="nav-dropdown__icon">{item.icon}</span>
                  <span className="nav-dropdown__testo">
                    <span className="nav-dropdown__titolo">{item.label}{locked && " \u{1F512}"}</span>
                    <span className="nav-dropdown__sub">{item.sub}</span>
                  </span>
                </a>
              );
            }
            return (
              <a
                key={item.href}
                className="nav-dropdown__item"
                href={locked ? "/iscrizione" : item.href}
                onClick={() => setOpen(false)}
                style={locked ? { opacity: 0.6 } : {}}
              >
                {item.label} {locked && "\u{1F512}"}
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
function PillolaToast({ pillola, onClose }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => {
      setVisible(false);
      setTimeout(onClose, 400);
    }, 8000);
    return () => clearTimeout(t);
  }, []);
  if (!pillola) return null;
  const sezioneBadge = {
    "Tecnica": "#42a5f5",
    "Mentalità": "#ab47bc",
    "Esercizi": "#66bb6a",
    "Regole": "#ef5350",
    "Citazioni": "#d4af37",
  };
  const colore = sezioneBadge[pillola.sezione] || "#d4af37";
 return (
    <>
      <div 
        className="pillola-overlay" 
        style={{ opacity: visible ? 1 : 0 }} 
        onClick={() => { setVisible(false); setTimeout(onClose, 400); }} 
      />
      <div className="pillola-toast"
        style={{ opacity: visible ? 1 : 0, transform: visible ? "translateX(-50%) translateY(-50%)" : "translateX(-50%) translateY(-60%)"}}>
        <div className="pillola-toast__header">
          <span className="pillola-toast__badge" style={{ color: colore }}>
            {pillola.sezione} · {pillola.tema}
          </span>
          <button className="pillola-toast__close" onClick={() => { setVisible(false); setTimeout(onClose, 400); }}>✕</button>
        </div>
        <p className="pillola-toast__num"> Pillola #{pillola.id}</p>
        <p className="pillola-toast__testo">{pillola.consiglio}</p>
      </div>
    </>
  );
}
function SplashScreen({ onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2200);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="splash">
      <div className="splash__inner">
        <img src="/logo-pva.svg" alt="PallaVolleyAmo" className="splash__logo" />
        <div className="splash__titolo">
          <span className="splash__bianco">PALLA</span>
          <span className="splash__oro">VOLLEY</span>
          <span className="splash__bianco">AMO</span>
        </div>
        <div className="splash__bar"><div className="splash__bar-fill" /></div>
        <p className="splash__sub">Volley Umbria</p>
      </div>
    </div>
  );
}


function MeteoWidget() {
  const [meteo, setMeteo] = useState(null);

  useEffect(() => {
    // Open-Meteo - gratuito, no API key - coordinate Perugia
    fetch("https://api.open-meteo.com/v1/forecast?latitude=42.56&longitude=12.64&current=temperature_2m,weather_code,wind_speed_10m&timezone=Europe/Rome&forecast_days=1")
      .then(r => r.json())
      .then(data => {
        const cur = data.current;
        setMeteo({ temp: Math.round(cur.temperature_2m), vento: Math.round(cur.wind_speed_10m) });
      })
      .catch(() => setMeteo(null));
  }, []);

  if (!meteo) return null;

  return (
    <div className="meteo-widget" title={`Vento: ${meteo.vento} km/h`}>
      <span className="meteo-widget__temp">{meteo.temp}°C</span>
      <span className="meteo-widget__luogo">Terni</span>
    </div>
  );
}

function LiveClock() {
  const [now, setNow] = useState(new Date());
  const [durata, setDurata] = useState(0);
  const startRef = useRef(Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
      setDurata(Math.floor((Date.now() - startRef.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, []);


  const data = now.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
  const ora = now.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

  const mm = Math.floor(durata / 60).toString().padStart(2, "0");
  const ss = (durata % 60).toString().padStart(2, "0");

  return (
    <div className="live-clock">
      <span className="live-clock__data">{data} · {ora}</span>
      <span className="live-clock__data" title="Durata visita">{mm}:{ss}</span>
    </div>
  );
}

function Masthead({ latestFive, darkMode, toggleDark, subscribed }) {
  // Scritta animata solo quando il sito si apre dalla homepage (insieme a foto e logo)
  const [animaTitolo] = useState(() => typeof window !== "undefined" && window.location.pathname === "/");
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="masthead">
      <div className="masthead__topbar">
        <MeteoWidget />
        <LiveClock />
        <div className="masthead__topbar-links">
          <a href="/chi-siamo" className="masthead__topbar-link">Chi Siamo</a>
          <a href="/iscrizione" className="masthead__topbar-link masthead__topbar-link--accent">Iscriviti Gratis</a>
          <div className="masthead__riservata">
            <NavDropdown
              label="Riservata"
              conCodice
              subscribed={subscribed}
              items={[
                { href: "/modera", label: "Post da approvare", sub: "I post delle società da pubblicare sul sito" },
                { href: "/post-facebook", label: "Post del weekend", sub: "Testo e grafica pronti per Facebook" },
                { href: "/archivio-riservato", label: "Archivio riservato", sub: "L'archivio protetto da password" },
              ]}
            />
          </div>
          <button onClick={toggleDark} className="dark-toggle" title={darkMode ? "Modalita scura" : "Modalita chiara"}>
            {darkMode ? "Scuro" : "Chiaro"}
          </button>
        </div>
      </div>
      <a href="/" className="masthead__title-link">
        {animaTitolo ? (
          <h1 className="masthead__title masthead__title--anima" aria-label="PallaVolleyAmo">
            {"PALLAVOLLEYAMO".split("").map((c, i) => (
              <i key={i} aria-hidden="true" className={"mt-l" + (i >= 5 && i < 11 ? " mt-l--oro" : "")} style={{ "--i": i }}>{c}</i>
            ))}
          </h1>
        ) : (
          <h1 className="masthead__title">
            PALLA<span>VOLLEY</span>AMO
          </h1>
        )}
      </a>
      <p className="masthead__tagline">Il portale del volley umbro</p>
      <Ticker posts={latestFive} />

      <div className="masthead__azioni-mobile">
        <button
          className="hamburger-btn"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Menu"
        >
          <span>{menuOpen ? "CHIUDI" : "MENU"}</span>
        </button>
        <a href="/cerca" className="cerca-btn cerca-btn--mobile">Cerca</a>
      </div>
      <nav className={`nav-bar ${menuOpen ? "nav-bar--open" : ""}`}>
        <a href="/mia-squadra" className="nav-btn nav-btn--diretto nav-btn--evidenza" onClick={() => setMenuOpen(false)}>La mia squadra</a>
        <NavDropdown
          label="La settimana"
          subscribed={subscribed}
          items={[
            { href: "/pallavolo-umbria", label: "La Settimana Volley", sub: "Il commento della settimana sul volley umbro" },
            { href: "/weekend-umbria", label: "Il weekend", sub: "Le partite di venerdì, sabato e domenica" },
            { href: "/il-punto", label: "Il Punto di PallaVolleyAmo", sub: "I commenti della redazione sulle notizie" },
          ]}
        />
        <a href="/notizie" className="nav-btn nav-btn--diretto" onClick={() => setMenuOpen(false)}>Notizie</a>
        <NavDropdown
          label="Campionati"
          tre
          subscribed={subscribed}
          items={[
            { href: "/risultati", label: "Risultati e calendario", sub: "Tutti i campionati umbri" },
            { href: "/classifica", label: "Classifiche", sub: "Le classifiche aggiornate" },
            { href: "/squadre-iscritte", label: "Squadre iscritte", sub: "Chi partecipa ai campionati" },
            { href: "/headtohead", label: "Head to Head", sub: "Confronta due squadre" },
            { href: "/mappa", label: "Mappa volley", sub: "Società e palestre" },
            { href: "/dirette", label: "Dirette live", sub: (diretteData.dirette || []).length > 0 ? "Ci sono partite in corso!" : "Le partite in corso" },
          ]}
        />
        <NavDropdown
          label="Palestra"
          subscribed={subscribed}
          items={[
            { href: "/allenatore-virtuale", label: "Allenatore virtuale", sub: "Fai una domanda, trovi la risposta", evidenza: true },
            { href: "/fondamentali", label: "Tecnica", sub: "Fondamentali e gesti tecnici" },
            { href: "/preparazione-fisica", label: "Fisica", sub: "Preparazione atletica" },
            { href: "/mental-coach", label: "Mente", sub: "Mental coach e concentrazione" },
            { href: "/schede", label: "Schede allenamento", sub: "Esercizi pronti da usare" },
            { href: "/palestra", label: "Tutta la palestra", sub: "Allenatori umbri, Velasco, glossario e gioco", largo: true },
          ]}
        />
        <NavDropdown
          label="Società e sponsor"
          subscribed={subscribed}
          items={[
            { href: "/per-le-societa", label: "Per le società", sub: "Cosa trovi sul sito e come partecipare", evidenza: true },
            { href: "/rosa", label: "Invia Rosa", sub: "Manda la rosa della tua squadra" },
            { href: "/invia-articolo", label: "Invia il tuo articolo", sub: "Per le società: va dritto nelle notizie" },
            { href: "/hubvolley-demo/", label: "HubVolley: prova la demo", sub: "Il gestionale per la tua società" },
            { href: "/sponsor", label: "Diventa sponsor", sub: "Porta il tuo marchio nel volley umbro", largo: true },
          ]}
        />
        <a href="/cerca" className="cerca-btn cerca-btn--desktop">Cerca</a>
      </nav>
    </header>
  );
}

function RicercaSocieta() {
  const [query, setQuery] = useState("");
  const [news, setNews] = useState([]);
  const [loading, setLoading] = useState(false);

  function cerca() {
    if (!query.trim()) return;
    setCercato(query.trim());
    setLoading(true);
    setNews([]);
    const rssUrl = "https://news.google.com/rss/search?q=" + encodeURIComponent(query.trim()) + "&hl=it&gl=IT&ceid=IT:it";
    fetch("https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(rssUrl))
      .then((r) => r.json())
      .then((data) => {
        const parser = new DOMParser();
        const doc = parser.parseFromString(data, "text/xml");
        const items = Array.from(doc.querySelectorAll("item")).slice(0, 3);
        setNews(items.map((item) => ({
          title: item.querySelector("title")?.textContent || "",
          link: item.querySelector("link")?.textContent || "",
          pubDate: item.querySelector("pubDate")?.textContent || "",
        })));
      })
      .catch(() => setNews([]))
      .finally(() => setLoading(false));
  }

  return (
    <div className="ricerca-societa">
      <h3 className="ricerca-societa__titolo">Cerca una società</h3>
      <div className="ricerca-societa__bar">
        <input
          className="ricerca-societa__input"
          type="text"
          placeholder="Es. Narni Sport Academy..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && cerca()}
        />
        <button className="ricerca-societa__btn" onClick={cerca}>Cerca</button>
      </div>
      {loading && <p className="state" style={{fontSize:"0.82rem",marginTop:"1rem"}}>Caricamento...</p>}
      {!loading && cercato && news.length === 0 && (
        <p className="state" style={{fontSize:"0.82rem",marginTop:"1rem"}}>
          Nessuna notizia trovata per "{cercato}".
        </p>
      )}
      {news.length > 0 && (
        <div className="ricerca-societa__risultati">
          <p className="ricerca-societa__label">Ultime notizie su "{cercato}"</p>
          <ul className="coach-news__list">
            {news.map((n, i) => (
              <li key={i} className="coach-news__item">
                <a href={n.link} target="_blank" rel="noreferrer" className="coach-news__link">{n.title}</a>
                {n.pubDate && <span className="coach-news__date">{formatDate(n.pubDate)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function BigMatchHome() {
  const [adesso, setAdesso] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAdesso(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  // ora italiana -> istante reale (gestisce ora legale/solare)
  const daRoma = (iso, ora) => {
    const [y, mo, d] = iso.split("-").map(Number);
    const [h, mi] = (ora || "12:00").split(":").map(Number);
    const guess = Date.UTC(y, mo - 1, d, h, mi);
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Rome", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(guess));
    const g = (t) => Number(parts.find((x) => x.type === t).value);
    const offset = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - guess;
    return guess - offset;
  };
  const tc = (str) => (str || "").toLowerCase().replace(/(^|[\s\-'])(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/ (Di|Da|Del|Della)(?= )/g, (m) => m.toLowerCase());
  const prossime = React.useMemo(() => {
    const tutte = [...(risultatiNazionali.matches || []), ...(risultatiNazionaliFipav.matches || [])]
      .filter((m) => m.status !== "disputata" && m.dataIso && m.ora)
      .filter((m) => /perugia|bartoccini|terni|altotevere|umbria|castello|marsciano|spoleto|foligno|orvieto/i.test(m.home + " " + m.away))
      .map((m) => ({ ...m, quando: daRoma(m.dataIso, m.ora) }));
    return tutte.sort((a, b) => a.quando - b.quando);
  }, []);
  const prossima = prossime.find((m) => m.quando + 3 * 3600 * 1000 > adesso && /superlega/i.test(m.competition) && m.quando - adesso < 14 * 86400000)
    || prossime.find((m) => m.quando + 3 * 3600 * 1000 > adesso);
  if (!prossima) return null;
  const mancano = prossima.quando - adesso;
  const iniziata = mancano <= 0;
  const gg = Math.floor(mancano / 86400000);
  const hh = Math.floor((mancano % 86400000) / 3600000);
  const mm = Math.floor((mancano % 3600000) / 60000);
  const dt = new Date(prossima.quando);
  const giornoTxt = dt.toLocaleDateString("it-IT", { timeZone: "Europe/Rome", weekday: "long", day: "numeric", month: "long" });
  const quando = giornoTxt.charAt(0).toUpperCase() + giornoTxt.slice(1) + ", ore " + prossima.ora;
  const camp = (prossima.competition || "").replace(/ Girone.*$/, "");
  const luogo = (prossima.impianto || "").replace(/\s*\([A-Z]{2}\)\s*$/, "");
  return (
    <div className="evidenza-box">
      <h2 className="evidenza-titolo">Il match da non perdere</h2>
      <a href="/mia-squadra" className="bm-card">
        <p className="bm-card__camp">{camp}</p>
        <div className="bm-card__squadre">
          <span className="bm-card__squadra">{tc(prossima.home)}</span>
          <span className="bm-card__vs">contro</span>
          <span className="bm-card__squadra">{tc(prossima.away)}</span>
        </div>
        <p className="bm-card__quando">{quando}{luogo ? " · " + luogo : ""}</p>
        <div className="bm-card__conto">
          {iniziata ? (
            <span className="bm-card__live">In corso o appena iniziata</span>
          ) : (
            [[gg, gg === 1 ? "giorno" : "giorni"], [hh, hh === 1 ? "ora" : "ore"], [mm, mm === 1 ? "minuto" : "minuti"]].map(([n, l]) => (
              <span key={l} className="bm-card__blocco"><strong>{n}</strong><em>{l}</em></span>
            ))
          )}
        </div>
      </a>
    </div>
  );
}

// Invito a provare la demo di HubVolley (pagina statica fuori dall'app: link con la barra finale, non intercettato)
function BannerHubVolley({ compatto }) {
  if (compatto) {
    return (
      <div className="sidebar__box hubvolley-box">
        <p className="hubvolley-box__label">Per le società</p>
        <p className="hubvolley-box__titolo">HubVolley</p>
        <p className="hubvolley-box__testo">Atlete, presenze, quote e gare in un'unica app.</p>
        <a href="/hubvolley-demo/" className="sponsor__cta" style={{ display: "block", textAlign: "center" }}>Prova la demo →</a>
      </div>
    );
  }
  return (
    <a href="/hubvolley-demo/" className="hubvolley-banner">
      <span className="hubvolley-banner__tag">Novità per le società</span>
      <span className="hubvolley-banner__titolo">HubVolley: tutta la tua società in un'unica app</span>
      <span className="hubvolley-banner__testo">Atlete, presenze, quote, gare e scout sul telefono di staff, atlete e genitori. Provala subito, senza registrarti.</span>
      <span className="hubvolley-banner__btn">Prova la demo →</span>
    </a>
  );
}

// Riquadro "Metti PallaVolleyAmo sul telefono": solo da telefono, chiudibile, mai se il sito e' gia' aperto come app
function AvvisoApp() {
  const [visibile, setVisibile] = React.useState(false);
  const [passi, setPassi] = React.useState(false);
  const richiesta = React.useRef(null);
  const ios = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);
  React.useEffect(() => {
    let timer = null;
    try {
      const telefono = window.matchMedia("(max-width: 820px)").matches && window.matchMedia("(pointer: coarse)").matches;
      const comeApp = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
      let chiuso = false;
      try { chiuso = localStorage.getItem("pva_avviso_app") === "1"; } catch (e) {}
      if (telefono && !comeApp && !chiuso) timer = setTimeout(() => setVisibile(true), 8000); // compare dopo 8 secondi
    } catch (e) {}
    const prima = (e) => { e.preventDefault(); richiesta.current = e; };
    const installata = () => setVisibile(false);
    window.addEventListener("beforeinstallprompt", prima);
    window.addEventListener("appinstalled", installata);
    return () => { clearTimeout(timer); window.removeEventListener("beforeinstallprompt", prima); window.removeEventListener("appinstalled", installata); };
  }, []);
  if (!visibile) return null;
  const chiudi = () => { setVisibile(false); try { localStorage.setItem("pva_avviso_app", "1"); } catch (e) {} };
  const aggiungi = async () => {
    if (richiesta.current) {
      richiesta.current.prompt();
      try { await richiesta.current.userChoice; } catch (e) {}
      richiesta.current = null;
    } else setPassi((v) => !v);
  };
  return (
    <section className="avviso-app" aria-label="Aggiungi PallaVolleyAmo alla schermata Home">
      <button className="avviso-app__x" onClick={chiudi} aria-label="Chiudi">×</button>
      <div className="avviso-app__riga">
        <img className="avviso-app__icona" src="/logo-pva-512.png" alt="" width="52" height="52" />
        <div className="avviso-app__testo">
          <strong>Metti PallaVolleyAmo sul telefono</strong>
          <span>Un'icona nella Home, gratis, senza scaricare niente</span>
        </div>
        <button className="avviso-app__btn" onClick={aggiungi}>Aggiungi</button>
      </div>
      {passi && (
        <ol className="avviso-app__passi">
          {ios ? (
            <>
              <li>Apri il sito con <b>Safari</b></li>
              <li>Tocca il tasto <b>Condividi</b> (il quadrato con la freccia)</li>
              <li>Scegli <b>"Aggiungi alla schermata Home"</b></li>
            </>
          ) : (
            <>
              <li>Apri il sito con <b>Chrome</b></li>
              <li>Tocca i <b>tre puntini</b> in alto a destra</li>
              <li>Scegli <b>"Installa app"</b> (o "Aggiungi a schermata Home")</li>
            </>
          )}
        </ol>
      )}
    </section>
  );
}

// Carosello in homepage: le 3 notizie umbre piu' recenti, che scorrono da sole
function CaroselloNotizie() {
  const [indice, setIndice] = useState(0);
  const [pausa, setPausa] = useState(false);
  const [aperto, setAperto] = useState(null);
  const tocco = useRef(null);

  const notizie = (() => {
    const proprie = [
      ...(facebookNewsData.posts || []).map((p) => ({
        id: "fb-" + p.id, titolo: p.title, testo: (p.testo || p.excerpt || "").replace(new RegExp("^" + (p.title || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*"), ""), estratto: p.excerpt || "",
        foto: fotoPropria(p.image), createdTime: p.createdTime, fonte: "PallaVolleyAmo", interna: true,
      })),
      ...(articoliSocietaData.articoli || []).map((a) => ({
        id: "art-" + a.id, titolo: a.titolo, testo: a.testo || "", estratto: (a.testo || "").slice(0, 160),
        foto: fotoPropria(a.foto), createdTime: a.data, fonte: a.societa, interna: true,
      })),
    ];
    // Il feed "regionali" contiene anche notizie di altre regioni (es. pallavolo.it): nel carosello solo quelle umbre
    const umbra = (p) => /umbri|perugia|terni|foligno|spolet|bastia|narni|orviet|assisi|gubbio|castello|san giustino|sangiustin|marsciano|\btodi\b|deruta|trevi|spello|amelia|amerin|san gemini|sangemini|montefalco|magione|corciano|torgiano|valleceppi|felcino|bartoccini|\bsir\b|altotevere|monini|volleyumbria|ternilife|sporterni|ternitoday|orvietonews/i
      .test([p.title, p.excerpt, p.permalink].join(" "));
    const fonti = [...(regionaliData.posts || []).filter(umbra), ...(terniData.posts || []), ...(perugiaData.posts || [])].map((p) => ({
      id: "n-" + (p.id || p.permalink), titolo: p.title, estratto: p.excerpt || "", foto: fotoPropria(p.image),
      createdTime: p.createdTime, link: p.permalink, fonte: (p.excerpt || "").startsWith("Fonte:") ? p.excerpt.replace("Fonte:", "").trim() : ((/^https?:\/\/(?:www\.)?([^/]+)/.exec(p.permalink || "") || [])[1] || "").replace(/^news\.google\.com$/, ""),
    }));
    const adesso = Date.now();
    const visti = new Set();
    const nomiVisti = new Set();
    const comuni = /^(perugia|umbria|umbra|umbro|terni|foligno|spoleto|assisi|orvieto|gubbio|narni|volley|pallavolo|serie|coppa|campionato|nazionale|italia|femminile|maschile|under|vittoria|sconfitta|successo|partita|domenica|sabato)$/;
    const nomiTitolo = (t) => (t.match(/\b[A-ZÀ-Ý][a-zà-ÿ]{5,}/g) || []).map((x) => x.toLowerCase()).filter((x) => !comuni.test(x));
    // Le piu' recenti per data, con o senza foto propria: chi non ce l'ha prende l'immagine PVA del suo tema.
    // (Prima venivano sempre avanti le notizie con foto propria, cosi' le notizie nuove dei giornali non entravano mai.)
    const ordinate = [...proprie, ...fonti]
      .filter((n) => n.titolo && parseDate(n) && parseDate(n) <= adesso + 86400000)
      .sort((a, b) => parseDate(b) - parseDate(a))
      .map((n) => (n.foto ? n : { ...n, foto: temaNotizia(n.titolo + " " + n.estratto) }))
      .filter((n) => {
        const k = n.titolo.trim().toLowerCase().slice(0, 60);
        if (visti.has(k)) return false;
        // stessa persona o squadra nel titolo (es. due articoli su Michieletto): si tiene solo la piu' recente
        const nomi = nomiTitolo(n.titolo);
        if (nomi.some((x) => nomiVisti.has(x))) return false;
        visti.add(k);
        nomi.forEach((x) => nomiVisti.add(x));
        return true;
      });
    // La prima e' sempre l'ultima notizia inserita dalla pagina riservata (l'ultimo articolo aggiunto agli Articoli Societa')
    // La prima: l'ultima notizia della squadra scelta dal visitatore (anche senza foto); se non c'e', l'ultimo articolo inserito.
    const articoli = articoliSocietaData.articoli || [];
    const daArt = (a) => ({
      id: "art-" + a.id, titolo: a.titolo, testo: a.testo || "", estratto: (a.testo || "").slice(0, 160),
      foto: fotoPropria(a.foto) || temaNotizia(a.titolo + " " + (a.testo || "")), createdTime: a.data, fonte: a.societa, interna: true,
    });
    const scelta = (() => { try { return leggiMiaSquadra().replace(/^~/, ""); } catch (e) { return ""; } })();
    const parole = normSq(scelta).split(" ").filter((w) => w.length > 1 && !/^(volley|pallavolo|asd|a\.s\.d\.|ssd|sport|academy|team|club|srl|femminile|maschile)$/.test(w));
    const contiene = (testo) => { const t = normSq(testo); return parole.length > 0 && parole.every((w) => t.includes(w)); };
    const numId = (n) => Number(String(n.id).replace(/\D/g, "")) || 0;
    const piuRecente = (lista) => lista.sort((x, y) => (parseDate(y) - parseDate(x)) || (numId(y) - numId(x)))[0];
    const validi = scelta ? [...proprie, ...fonti].filter((n) => n.titolo && parseDate(n) && parseDate(n) <= adesso + 86400000) : [];
    // prima le notizie della squadra/societa' (titolo o fonte), poi quelle che la citano soltanto
    const dellaSquadra = scelta
      ? (piuRecente(validi.filter((n) => contiene(n.titolo + " " + n.fonte))) || piuRecente(validi.filter((n) => contiene([n.estratto, n.testo].join(" ")))))
      : null;
    const ultimoArtTutti = articoli.reduce((m, a) => (!m || Number(a.id) > Number(m.id) ? a : m), null);
    // l'ultimo articolo inserito resta in prima posizione solo per 3 giorni, poi segue l'ordine per data
    const ultimoArt = ultimoArtTutti && parseDate({ createdTime: ultimoArtTutti.data }) >= adesso - 3 * 86400000 ? ultimoArtTutti : null;
    const mia = dellaSquadra
      ? { ...dellaSquadra, foto: dellaSquadra.foto || temaNotizia(dellaSquadra.titolo + " " + (dellaSquadra.estratto || "")) }
      : (ultimoArt && ultimoArt.titolo ? daArt(ultimoArt) : null);
    return mia ? [mia, ...ordinate.filter((n) => n.id !== mia.id).slice(0, 2)] : ordinate.slice(0, 3);
  })();

  const totale = notizie.length;
  useEffect(() => {
    if (pausa || totale < 2) return;
    const ridotto = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (ridotto) return;
    const t = setInterval(() => setIndice((i) => (i + 1) % totale), 6000);
    return () => clearInterval(t);
  }, [pausa, totale]);

  if (totale === 0) return null;
  const vai = (i) => setIndice((i + totale) % totale);

  return (
    <section
      className="carosello"
      aria-roledescription="carosello"
      aria-label="Notizie in primo piano"
      onMouseEnter={() => setPausa(true)}
      onMouseLeave={() => setPausa(false)}
      onTouchStart={(e) => { tocco.current = e.touches[0].clientX; setPausa(true); }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (tocco.current ?? e.changedTouches[0].clientX);
        if (Math.abs(dx) > 40) vai(indice + (dx < 0 ? 1 : -1));
        tocco.current = null;
        setPausa(false);
      }}
    >
      <div className="carosello__binario" style={{ transform: `translateX(-${indice * 100}%)` }}>
        {notizie.map((x, i) => {
          const corpo = (
            <>
              <span className="carosello__riquadro">
                {x.foto && <span className="carosello__sfocata" style={{ backgroundImage: `url("${x.foto}")` }} />}
                <img className="carosello__foto" src={x.foto || "/logo-pva.svg"} alt="" loading={i === 0 ? "eager" : "lazy"}
                  onLoad={(e) => segnaSeLogo(e, "carosello__foto--logo")}
                  onError={(e) => { e.currentTarget.style.display = "none"; }} />
              </span>
              <div className="carosello__testo">
                <span className="carosello__etichetta">In primo piano<span className="carosello__data"> · {formatDate(x.createdTime)}</span></span>
                <h2 className="carosello__titolo">{x.titolo}</h2>
                {x.fonte && <span className="carosello__fonte">{x.fonte}</span>}
                <span className="carosello__leggi">Leggi la notizia →</span>
              </div>
            </>
          );
          return x.interna ? (
            <button key={x.id} type="button" className="carosello__slide" tabIndex={i === indice ? 0 : -1} aria-hidden={i !== indice} onClick={() => setAperto(x)}>{corpo}</button>
          ) : (
            <a key={x.id} className="carosello__slide" href={x.link} target="_blank" rel="noreferrer" tabIndex={i === indice ? 0 : -1} aria-hidden={i !== indice}>{corpo}</a>
          );
        })}
      </div>
      {totale > 1 && (
        <>
          <button type="button" className="carosello__freccia carosello__freccia--sx" aria-label="Notizia precedente" onClick={() => vai(indice - 1)}>‹</button>
          <button type="button" className="carosello__freccia carosello__freccia--dx" aria-label="Notizia successiva" onClick={() => vai(indice + 1)}>›</button>
          <div className="carosello__punti">
            {notizie.map((x, i) => (
              <button key={x.id} type="button" className={"carosello__punto" + (i === indice ? " carosello__punto--attivo" : "")} aria-label={"Notizia " + (i + 1)} onClick={() => vai(i)} />
            ))}
          </div>
        </>
      )}
      {aperto && (
        <div className="modal-overlay" onClick={() => setAperto(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setAperto(null)}>✕</button>
            {aperto.foto && <img src={aperto.foto} alt={aperto.titolo} className="modal-foto" />}
            <h2 className="modal-titolo">{aperto.titolo}</h2>
            <p className="modal-societa">Fonte: {aperto.fonte} — {formatDate(aperto.createdTime)}</p>
            <p className="modal-testo">{aperto.testo}</p>
          </div>
        </div>
      )}
    </section>
  );
}

function HomePage({ latestNews = [] }) {
  const risultati = (risultatiData.matches || []).filter((m) => {
    if (m.status !== "disputata" || !m.score) return false;
    const comp = (m.competition || "").toLowerCase();
    const isRegionale = comp.includes("serie c") || comp.includes("serie d") ||
      comp.includes("1 divisione") || comp.includes("prima divisione") ||
      comp.includes("2 divisione") || comp.includes("under");
    const isNazionale = comp.includes("serie a") || comp.includes("serie b") ||
      comp.includes("superlega") || comp.includes("a1") || comp.includes("a2") || comp.includes("a3");
    if (isRegionale) return true;
    if (isNazionale) {
      const squadreUmbre = ["perugia","terni","narni","spoleto","foligno","orvieto","gubbio","assisi","umbertide","marsciano","sir","bartoccini","umbria"];
      const n = (m.home + " " + m.away).toLowerCase();
      return squadreUmbre.some((s) => n.includes(s));
    }
    return false;
  });

  const meseCorrente = new Date().getMonth() + 1; // 1-12
  const inPausaEstiva = meseCorrente >= 6 && meseCorrente <= 8; // giugno, luglio, agosto

  // Fascia scorrevole: ultimi 3 giorni, massimo 20 risultati (regionali + nazionali umbri)
  const risultatiScorrevoli = (() => {
    const GIORNI = 3, MAX = 20;
    const oggiD = new Date();
    const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const da = iso(new Date(oggiD.getFullYear(), oggiD.getMonth(), oggiD.getDate() - GIORNI));
    const a = iso(oggiD);
    const k = (c, h, o) => (c || "").toLowerCase() + "|" + (h || "").toLowerCase() + "|" + (o || "").toLowerCase();
    const mappa = {};
    Object.values(calendarioRegionaliData.partite || {}).flat().forEach((p) => {
      if (p.data) mappa[k(p.campionato, p.casa, p.ospite)] = p;
    });
    const lista = [];
    risultati.forEach((m) => {
      const p = mappa[k(m.competition, m.home, m.away)];
      if (p && p.data >= da && p.data <= a) lista.push({ ...m, _d: p.data + (p.ora || "") });
    });
    [...(risultatiNazionali.matches || []), ...(risultatiNazionaliFipav.matches || [])].forEach((m) => {
      if (m.status === "disputata" && m.dataIso && m.dataIso >= da && m.dataIso <= a) lista.push({ ...m, _d: m.dataIso + (m.ora || "") });
    });
    lista.sort((x, y) => y._d.localeCompare(x._d));
    return lista.slice(0, MAX);
  })();

  const hasRisultati = !inPausaEstiva && risultatiScorrevoli.length > 0;

  const oggiISO = new Date().toISOString().slice(0, 10);
  const prossime = Object.values(calendarioRegionaliData.partite || {})
    .flat()
    .filter((p) => p.data && p.data >= oggiISO && !p.risultato && /^Serie [CD]/.test(p.campionato || ""))
    .sort((a, b) => (a.data + (a.ora || "")).localeCompare(b.data + (b.ora || "")))
    .slice(0, 8);
  const prossimeTesto = prossime
    .map((p) => `${p.casa} – ${p.ospite} (${p.data.slice(8, 10)}/${p.data.slice(5, 7)}${p.ora ? " " + p.ora : ""})`)
    .join("\u00a0\u00a0\u00a0\u25cf\u00a0\u00a0\u00a0");
  const risultatiTesto = risultatiScorrevoli.map((m) => `${m.home}  ${m.score}  ${m.away}`).join("\u00a0\u00a0\u00a0\u25cf\u00a0\u00a0\u00a0");

  // Statistiche rapide
  const nCampionati = new Set((risultatiData.matches || []).map((m) => getMacroCategory(m.competition))).size;
  const nSquadre = new Set((risultatiData.matches || []).flatMap((m) => [m.home, m.away])).size;

  // Le sei card: gli ultimi risultati davvero giocati, di qualunque categoria
  // (prima i piu' recenti; a parita' di giorno, i campionati di livello piu' alto)
  const risultatiCard = (() => {
    const oggi = new Date();
    const oggiIso = oggi.getFullYear() + "-" + String(oggi.getMonth() + 1).padStart(2, "0") + "-" + String(oggi.getDate()).padStart(2, "0");
    const livello = (c) => {
      const t = (c || "").toLowerCase();
      if (/superlega|serie a|a1|a2|a3/.test(t)) return 6;
      if (/serie b/.test(t)) return 5;
      if (/serie c/.test(t)) return 4;
      if (/serie d/.test(t)) return 3;
      if (/under|u1[0-9]|giovanil/.test(t)) return 1;
      return 2;
    };
    const visti = new Set();
    const giocate = tuttePartiteSquadre().filter((p) => p.ris && leggiSet(p.ris) && p.data <= oggiIso);
    // finestra: gli ultimi 4 giorni con partite giocate; dentro la finestra contano prima i campionati piu' alti
    const ultimo = giocate.reduce((m, p) => (p.data > m ? p.data : m), "");
    const dal = ultimo ? new Date(new Date(ultimo + "T12:00:00").getTime() - 3 * 86400000).toISOString().slice(0, 10) : "";
    return giocate
      .filter((p) => {
        const k = p.data + "|" + normSq(p.casa) + "|" + normSq(p.ospite);
        if (visti.has(k)) return false;
        visti.add(k);
        return true;
      })
      .sort((a, b) => (b.data >= dal ? 1 : 0) - (a.data >= dal ? 1 : 0) || (b.data >= dal ? livello(b.camp) - livello(a.camp) : 0) || b.data.localeCompare(a.data) || livello(b.camp) - livello(a.camp) || (b.ora || "").localeCompare(a.ora || ""))
      .slice(0, 6)
      .map((p) => ({ id: p.id, competition: p.camp, giornata: p.giornata ? (/^\d+$/.test(String(p.giornata)) ? "Giornata " + p.giornata : String(p.giornata)) : "", home: p.casa, away: p.ospite, score: String(p.ris).replace(/\s+/g, "") }));
  })();
  const tcR = (s) => (s || "").toLowerCase().replace(/(^|[\s\-'])(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/ (Di|Da|Del|Della)(?= )/g, (m) => m.toLowerCase());


  const weekendHome = (() => {
    const tc = (s) => (s || "").toLowerCase().replace(/(^|[\s\-'])(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/ (Di|Da|Del|Della)(?= )/g, (m) => m.toLowerCase());
    const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const base = new Date();
    base.setHours(12, 0, 0, 0);
    const dow = base.getDay();
    const sab = new Date(base);
    sab.setDate(base.getDate() + (dow === 0 ? -1 : 6 - dow));
    const ven = new Date(sab); ven.setDate(sab.getDate() - 1);
    const dom = new Date(sab); dom.setDate(sab.getDate() + 1);
    const da = iso(ven), a = iso(dom), oggi = iso(base);
    const lista = Object.values(calendarioRegionaliData.partite || {}).flat()
      .filter((p) => p.data && p.data >= da && p.data <= a && p.data >= oggi && !p.risultato && /^Serie [CD]/.test(p.campionato || ""))
      .sort((x, y) => (x.data + (x.ora || "")).localeCompare(y.data + (y.ora || "")));
    const mostra = [];
    const viste = new Set();
    lista.forEach((p) => { if (mostra.length < 3 && !viste.has(p.campionato)) { viste.add(p.campionato); mostra.push(p); } });
    lista.forEach((p) => { if (mostra.length < 3 && !mostra.includes(p)) mostra.push(p); });
    mostra.sort((x, y) => (x.data + (x.ora || "")).localeCompare(y.data + (y.ora || "")));
    const giorno = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
    return {
      titolo: (dow >= 5 || dow === 0) ? "Questo weekend in Umbria" : "Il prossimo weekend in Umbria",
      totale: lista.length,
      mostra,
      tc,
      quando: (p) => giorno(p.data) + (p.ora ? " · " + p.ora : "") + " · " + (p.campionato || "").replace(/ Girone.*$/, ""),
      breve: (p) => {
        const d = new Date(p.data + "T12:00:00");
        return {
          g: d.toLocaleDateString("it-IT", { weekday: "short" }).replace(".", ""),
          n: d.getDate(),
          m: d.toLocaleDateString("it-IT", { month: "short" }).replace(".", ""),
        };
      },
    };
  })();


  return (
    <main>
      <div className="hero-grafico">
  
<img src="/sfondo-hero.jpg" alt="" className="hero-foto" />
  <div className="hero-inner">
  <img src="/logo-pva.svg" alt="Logo PallaVolleyAmo" className="hero-logo-laterale" />
  <div className="hero-testi">
  </div>
</div>



        {/* Testo VOLLEY enorme in trasparenza */}
        <svg viewBox="0 0 900 300" xmlns="http://www.w3.org/2000/svg" className="hero-svg-bg" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="text-fade" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#d4af37" stopOpacity="0"/>
              <stop offset="15%" stopColor="#d4af37" stopOpacity="0.12"/>
              <stop offset="85%" stopColor="#d4af37" stopOpacity="0.12"/>
              <stop offset="100%" stopColor="#d4af37" stopOpacity="0"/>
            </linearGradient>
          </defs>


          {/* Linee decorative laterali */}
        </svg>

      </div>     
      <InUnClic ultimo={!inPausaEstiva ? risultatiCard[0] : null} tc={tcR} />
      <CaroselloNotizie />
      <AvvisoApp />
      <RiepilogoWeekendHome />
      <DirettaOggiHome />
      {(weekendHome.mostra.length > 0 || (!inPausaEstiva && risultatiCard.length > 0)) && (
        <div className="home-duo">
          {weekendHome.mostra.length > 0 && (
            <section className="home-lista">
              <div className="home-lista__testa">
                <h2 className="home-lista__titolo">{weekendHome.titolo}</h2>
                <a href="/weekend-umbria" className="home-lista__link">Tutte le {weekendHome.totale} partite →</a>
              </div>
              {weekendHome.mostra.map((p) => (
                <a key={p.id} href="/weekend-umbria" className="home-lista__riga">
                  <span className="home-lista__meta">
                    {weekendHome.breve(p).g} {weekendHome.breve(p).n} {weekendHome.breve(p).m}{p.ora ? " · " + p.ora : ""} · {(p.campionato || "").replace(/ Girone.*$/, "")}
                  </span>
                  <span className="home-lista__partita">{weekendHome.tc(p.casa)} – {weekendHome.tc(p.ospite)}</span>
                </a>
              ))}
            </section>
          )}
          {!inPausaEstiva && risultatiCard.length > 0 && (
            <section className="home-lista">
              <div className="home-lista__testa">
                <h2 className="home-lista__titolo">Ultimi risultati</h2>
                <a href="/risultati" className="home-lista__link">Tutti i risultati →</a>
              </div>
              {risultatiCard.slice(0, 4).map((m) => {
                const [sc, so] = (m.score || "0-0").split("-").map((n) => parseInt(n, 10) || 0);
                return (
                  <a key={m.id} href="/risultati" className="home-lista__riga">
                    <span className="home-lista__meta">{(m.competition || "").replace(/ Girone.*$/, "")}</span>
                    <span className="home-lista__risultato">
                      <span className={sc > so ? "home-lista__vince" : ""}>{tcR(m.home)}</span>
                      <span className="home-lista__score">{sc}–{so}</span>
                      <span className={so > sc ? "home-lista__vince" : ""}>{tcR(m.away)}</span>
                    </span>
                  </a>
                );
              })}
            </section>
          )}
        </div>
      )}

      {pallavoloUmbriaData && pallavoloUmbriaData.titolo && (
        <div className="evidenza-box">
          <h2 className="evidenza-titolo">La Settimana Volley</h2>
          <a href="/pallavolo-umbria" className="sv-card">
            <div className="sv-card__testa">
              <span className="sv-card__nastro">Questa settimana</span>
              <span className="sv-card__data">{pallavoloUmbriaData.settimana}</span>
            </div>
            <h3 className="sv-card__titolo">{pallavoloUmbriaData.titolo}</h3>
            {pallavoloUmbriaData.occhiello && <p className="sv-card__testo">{pallavoloUmbriaData.occhiello}</p>}
            {(() => {
              const segna = (pallavoloUmbriaData.squadre || []).filter((q) => q.prossima && q.prossima.quando).slice(0, 3);
              if (!segna.length) return null;
              const breve = (iso) => {
                const d = new Date(iso + "T12:00:00");
                return d.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
              };
              return (
                <div className="sv-card__segna">
                  <p className="sv-card__segna-titolo">Da segnare</p>
                  {segna.map((q) => (
                    <div key={q.id} className="sv-card__riga">
                      <span className="sv-card__quando">{breve(q.prossima.quando)}{q.prossima.ora ? " · " + q.prossima.ora : ""}</span>
                      <span className="sv-card__partita">{q.prossima.casa} – {q.prossima.ospite}</span>
                    </div>
                  ))}
                </div>
              );
            })()}
            <p className="sv-card__link">Leggi la settimana →</p>
          </a>
        </div>
      )}


            <div className="fine-schede">
        <div className="fine-schede__oro">
          <div>
            <div className="fine-schede__titolo">Iscriviti gratis</div>
            <div className="fine-schede__testo">Leggi tutte le notizie senza limiti.</div>
          </div>
          <a href="/iscrizione" className="fine-schede__btn">Iscriviti ora →</a>
        </div>
        <div className="fine-schede__nera">
          <div className="fine-schede__mini">Seguici</div>
          <div className="fine-schede__fb">PallaVolleyAmo su Facebook</div>
          <a href="https://www.facebook.com/profile.php?id=136699049531253" target="_blank" rel="noopener noreferrer" className="fine-schede__link">Apri la pagina →</a>
        </div>
      </div>
       </main>
  );
}


function FeaturedPost({ post, subscribed, onOpen }) {
  const excerpt = subscribed ? post.excerpt : truncate(post.excerpt, 110);

  const content = (
    <>
      <img className="featured__image" src={fotoPropria(post.image) || temaNotizia((post.title || "") + " " + (post.excerpt || ""))} alt="" loading="lazy" />
      <div className="featured__body">
        <span className="featured__tag">In evidenza</span>
        <span className="card__date">{formatDate(post.createdTime)}</span>
        {post._isArticolo && post.source && <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--gold)", textTransform: "uppercase", margin: "0.2rem 0" }}>Fonte: {post.source}</span>}
        {post.title && <h3 className="featured__title">{post.title}</h3>}
        {excerpt && <p className="featured__excerpt">{excerpt}</p>}
        {subscribed && post.permalink && (
          <span className="card__link">Leggi tutto &rarr;</span>
        )}
        {!subscribed && (
          <span className="card__link card__link--locked">
            &#128274; Iscriviti per leggere tutto
          </span>
        )}
      </div>
    </>
  );

  if (onOpen) {
    return (
      <div className="featured" style={{cursor:"pointer"}} onClick={onOpen}>
        {content}
      </div>
    );
  }

  if (subscribed && post.permalink) {
    return (
      <a className="featured" href={post.permalink} target="_blank" rel="noreferrer">
        {content}
      </a>
    );
  }

  if (!subscribed) {
    return (
      <a className="featured card--locked" href="/iscrizione">
        {content}
      </a>
    );
  }

  return <div className="featured">{content}</div>;
}
function ArticoloCard({ articolo, onOpen }) {
  return (
    <div className="card" style={{cursor:"pointer"}} onClick={() => onOpen(articolo)}>
      <CardImmagine src={articolo.foto} alt={articolo.titolo} testo={(articolo.titolo || "") + " " + (articolo.testo || "")} />
      <div className="card__body">
        <span className="card__date">{articolo.data}</span>
        <p style={{ margin: "0.2rem 0", fontSize: "0.72rem", fontWeight: 700, color: "var(--gold)", textTransform: "uppercase" }}>Fonte: {articolo.societa}</p>
        <p className="card__title">{articolo.titolo}</p>
        <p className="card__message">{articolo.testo?.slice(0, 150)}...</p>
        <span className="card__link">Leggi tutto →</span>
      </div>
    </div>
  );
}
const LIVELLI_PALLONI = [
  { c: 3, cap: 4, t: 90 },
  { c: 3, cap: 5, t: 90 },
  { c: 3, cap: 6, t: 100 },
  { c: 4, cap: 4, t: 100 },
  { c: 4, cap: 5, t: 110 },
  { c: 4, cap: 6, t: 120 },
];
const COLORI_PALLONI = ["#d4af37", "#2f6db5", "#c0392b", "#2e9e5b"];

function palloniRisolto(tubi, cap) {
  return tubi.every((t) => t.length === 0 || (t.length === cap && t.every((x) => x === t[0])));
}

function palloniNuovaPartita(lv) {
  const { c, cap } = LIVELLI_PALLONI[lv];
  for (let tentativo = 0; tentativo < 50; tentativo++) {
    const tubi = Array.from({ length: 5 }, (_, i) => (i < c ? Array(cap).fill(i) : []));
    for (let k = 0; k < 200; k++) {
      const da = [];
      tubi.forEach((t, i) => { if (t.length) da.push(i); });
      const a = da[Math.floor(Math.random() * da.length)];
      const a2 = [];
      tubi.forEach((t, i) => { if (i !== a && t.length < cap) a2.push(i); });
      if (!a2.length) continue;
      const b = a2[Math.floor(Math.random() * a2.length)];
      tubi[b].push(tubi[a].pop());
    }
    if (tubi.filter((t) => t.length && !t.every((x) => x === t[0])).length >= 2) return tubi;
  }
  return Array.from({ length: 5 }, (_, i) => (i < c ? Array(cap).fill(i) : []));
}

function PalloniClassifica({ evidenzia }) {
  const [righe, setRighe] = useState(null);
  const [errore, setErrore] = useState(false);
  useEffect(() => {
    let vivo = true;
    archivioRpc("palloni_classifica", {}).then((d) => { if (vivo) setRighe(Array.isArray(d) ? d : []); }).catch(() => { if (vivo) setErrore(true); });
    return () => { vivo = false; };
  }, []);
  return (
    <div className="pb-class">
      <h2 className="pb-scelta__titolo">Classifica delle squadre</h2>
      <p className="mc-sub">Ogni livello superato porta alla tua squadra tanti punti quanto è il numero del livello. Non viene salvato nessun dato personale.</p>
      {errore && <p className="mc-vuoto">La classifica non è raggiungibile in questo momento.</p>}
      {!errore && righe === null && <p className="mc-vuoto">Carico la classifica...</p>}
      {righe && righe.length === 0 && <p className="mc-vuoto">Nessuna partita ancora: la prima squadra in classifica può essere la tua.</p>}
      {righe && righe.length > 0 && (
        <ol className="pb-class__lista">
          {righe.map((r, i) => (
            <li key={r.squadra} className={"pb-class__riga" + (r.squadra === evidenzia ? " pb-class__riga--mia" : "")}>
              <span className="pb-class__pos">{i + 1}</span>
              <span className="pb-class__nome">{r.squadra}</span>
              <span className="pb-class__dati">{r.partite} {Number(r.partite) === 1 ? "livello" : "livelli"} · <strong>{r.punti} punti</strong></span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function PalloniPage() {
  const { subscribed } = useSubscribed();
  const gruppi = React.useMemo(() => {
    const g = {};
    const aggiungi = (camp, nome) => {
      const k = (camp || "").replace(/\s*Girone.*$/i, "").trim();
      if (!/^(Superlega|Serie (A|B|C|D))/i.test(k)) return;
      (g[k] = g[k] || new Set()).add(nome);
    };
    [...(risultatiNazionali.matches || []), ...(risultatiNazionaliFipav.matches || [])].forEach((m) => { aggiungi(m.competition, m.home); aggiungi(m.competition, m.away); });
    Object.values(calendarioRegionaliData.partite || {}).flat().forEach((p) => { aggiungi(p.campionato, p.casa); aggiungi(p.campionato, p.ospite); });
    const ordine = ["Superlega", "Serie A3 Maschile", "Serie A2 Femminile", "Serie B", "Serie B2", "Serie C Maschile", "Serie C Femminile", "Serie D Femminile"];
    return Object.keys(g)
      .sort((a, b) => (ordine.indexOf(a) + 100) % 100 - (ordine.indexOf(b) + 100) % 100 || a.localeCompare(b))
      .map((k) => ({ nome: k, squadre: [...g[k]].map((n) => nomeBello(n)).sort((x, y) => x.localeCompare(y)) }));
  }, []);

  const [squadra, setSquadra] = useState("");
  const [gruppo, setGruppo] = useState("");
  const [cerca, setCerca] = useState("");
  const [livello, setLivello] = useState(0);
  const [tubi, setTubi] = useState([]);
  const [sel, setSel] = useState(null);
  const [mosse, setMosse] = useState(0);
  const [tempo, setTempo] = useState(0);
  const [fase, setFase] = useState("scelta");
  const [sbloccato, setSbloccato] = useState(() => {
    try { return Math.min(Number(localStorage.getItem("pva_palloni_livello")) || 0, LIVELLI_PALLONI.length - 1); } catch (e) { return 0; }
  });

  const sigla = (n) => {
    const parole = (n || "").split(/\s+/).filter((w) => w.length > 2 && /^[A-Za-zÀ-ÿ]/.test(w) && !/^(asd|a\.s\.d\.|volley|pallavolo|team)$/i.test(w));
    const base = parole.length ? parole : (n || "?").split(/\s+/).filter((w) => /^[A-Za-zÀ-ÿ]/.test(w));
    return base.slice(0, 3).map((w) => w.charAt(0).toUpperCase()).join("");
  };

  useEffect(() => {
    if (fase !== "gioco") return undefined;
    const t = setInterval(() => setTempo((x) => x - 1), 1000);
    return () => clearInterval(t);
  }, [fase]);
  useEffect(() => { if (fase === "gioco" && tempo <= 0) setFase("perso"); }, [tempo, fase]);

  const avvia = (lv, nome) => {
    if (nome) setSquadra(nome);
    setLivello(lv);
    setTubi(palloniNuovaPartita(lv));
    setSel(null); setMosse(0); setTempo(LIVELLI_PALLONI[lv].t);
    setFase("gioco");
  };

  const tocca = (i) => {
    if (fase !== "gioco") return;
    const cap = LIVELLI_PALLONI[livello].cap;
    if (sel === null) { if (tubi[i].length) setSel(i); return; }
    if (sel === i) { setSel(null); return; }
    if (tubi[i].length >= cap) { setSel(tubi[i].length ? i : null); return; }
    const nuovi = tubi.map((t) => [...t]);
    nuovi[i].push(nuovi[sel].pop());
    setTubi(nuovi); setSel(null); setMosse((m) => m + 1);
    if (palloniRisolto(nuovi, cap)) {
      setFase("vinto");
      archivioRpc("palloni_invia", { p_squadra: squadra, p_livello: livello + 1, p_mosse: mosse + 1, p_secondi: Math.max(0, Math.min(120, tempo)) }).catch(() => {});
      setSbloccato((m) => {
        const n = Math.max(m, Math.min(livello + 1, LIVELLI_PALLONI.length - 1));
        try { localStorage.setItem("pva_palloni_livello", String(n)); } catch (e) {}
        return n;
      });
    }
  };

  const mmss = (t) => Math.floor(Math.max(t, 0) / 60) + ":" + String(Math.max(t, 0) % 60).padStart(2, "0");
  const q = cerca.trim().toLowerCase();
  const elenco = q
    ? gruppi.flatMap((g) => g.squadre.map((n) => ({ n, g: g.nome }))).filter((x) => x.n.toLowerCase().includes(q)).slice(0, 30)
    : (gruppi.find((g) => g.nome === gruppo)?.squadre || []).map((n) => ({ n, g: gruppo }));

  return (
    <main className="page-content">
      <h1 className="page-title">Palloni in ordine</h1>
      <p className="page-subtitle">Scegli la tua squadra e metti in ordine i palloni: in ogni contenitore deve restare un solo colore. Hai poco tempo. Il primo livello è libero, per gli altri serve l'iscrizione gratuita.</p>

      {fase === "scelta" ? (
        <div className="pb-scelta">
          <h2 className="pb-scelta__titolo">Scegli la tua squadra</h2>
          <input className="mc-cerca" type="search" placeholder="Cerca la tua squadra" value={cerca} onChange={(e) => setCerca(e.target.value)} />
          {!q && (
            <div className="mc-cats">
              {gruppi.map((g) => (
                <button key={g.nome} className={"mc-cat" + (gruppo === g.nome ? " mc-cat--sel" : "")} onClick={() => setGruppo(g.nome)}>{g.nome}</button>
              ))}
            </div>
          )}
          <div className="pb-squadre">
            {!q && !gruppo && <p className="mc-vuoto">Scegli un campionato oppure cerca il nome della squadra.</p>}
            {elenco.map((x) => (
              <button key={x.g + x.n} className="pb-squadra" onClick={() => avvia(0, x.n)}>
                <span className="pb-squadra__nome">{x.n}</span>
                <span className="pb-squadra__camp">{x.g}</span>
              </button>
            ))}
            {q && elenco.length === 0 && <p className="mc-vuoto">Nessuna squadra trovata.</p>}
          </div>
          <PalloniClassifica evidenzia={squadra} />
        </div>
      ) : (
        <div className="pb-gioco">
          <div className="pb-top">
            <span className="pb-top__sq">{squadra}</span>
            <button className="pb-cambia" onClick={() => { setFase("scelta"); setSel(null); }}>Cambia squadra</button>
          </div>
          <div className="pb-livelli">
            {LIVELLI_PALLONI.map((l, n) => {
              const chiuso = n > 0 && !subscribed;
              const nonRaggiunto = n > sbloccato;
              return (
                <button key={n} className={"pb-liv" + (n === livello ? " pb-liv--sel" : "") + (chiuso || nonRaggiunto ? " pb-liv--chiuso" : "")}
                  onClick={() => { if (chiuso) { window.location.href = "/iscrizione"; return; } if (!nonRaggiunto) avvia(n); }}>
                  {n + 1}
                </button>
              );
            })}
          </div>
          <div className="pb-info"><span>Livello {livello + 1}</span><span className={tempo <= 15 && fase === "gioco" ? "pb-tempo pb-tempo--poco" : "pb-tempo"}>Tempo {mmss(tempo)}</span><span>Mosse {mosse}</span></div>
          <div className="pb-campo">
            <div className="pb-rete" aria-hidden="true" />
            <div className="pb-tubi">
              {tubi.map((t, i) => (
                <button key={i} className={"pb-tubo" + (sel === i ? " pb-tubo--sel" : "")} style={{ height: LIVELLI_PALLONI[livello].cap * 50 + 16 }} onClick={() => tocca(i)} aria-label={"Contenitore " + (i + 1)}>
                  {t.map((c, k) => (
                    <span key={k} className={"pb-pallone" + (sel === i && k === t.length - 1 ? " pb-pallone--su" : "")} style={{ background: COLORI_PALLONI[c] }}>
                      <em>{sigla(squadra)}</em>
                    </span>
                  ))}
                </button>
              ))}
            </div>
            {fase !== "gioco" && (
              <div className="pl-velo">
                {fase === "vinto" && (
                  <>
                    <p className="pl-velo__etichetta">Livello {livello + 1} superato</p>
                    <p className="pl-velo__punti">{mosse} mosse</p>
                    <p className="pl-velo__testo">Tempo rimasto {mmss(tempo)}</p>
                    {livello + 1 >= LIVELLI_PALLONI.length ? (
                      <><p className="pl-velo__testo">Hai finito tutti i livelli. Campione!</p><button className="qz-btn" onClick={() => avvia(0)}>Ricomincia</button></>
                    ) : subscribed ? (
                      <button className="qz-btn" onClick={() => avvia(livello + 1)}>Livello {livello + 2}</button>
                    ) : (
                      <><p className="pl-velo__testo">Per i livelli successivi serve l'iscrizione, gratuita.</p><a className="qz-btn" href="/iscrizione" style={{ textDecoration: "none" }}>Iscriviti e continua</a></>
                    )}
                    <a className="qz-link" href={"https://wa.me/?text=" + encodeURIComponent("Ho superato il livello " + (livello + 1) + " di Palloni in ordine con " + squadra + ". Riesci a battermi? https://www.pallavolleyamo.it/palloni")} target="_blank" rel="noreferrer">Sfida un amico su WhatsApp</a>
                  </>
                )}
                {fase === "perso" && (
                  <>
                    <p className="pl-velo__etichetta">Tempo scaduto</p>
                    <p className="pl-velo__testo">Non è andata, ma i palloni si rimescolano e puoi riprovare.</p>
                    <button className="qz-btn" onClick={() => avvia(livello)}>Riprova</button>
                  </>
                )}
              </div>
            )}
          </div>
          {fase === "gioco" && <button className="pb-cambia" style={{ marginTop: "0.8rem" }} onClick={() => avvia(livello)}>Rimescola da capo</button>}
        </div>
      )}
    </main>
  );
}

const ARCHIVIO_URL = "https://vwhxrfxxnjqkjdnxzqoz.supabase.co";
const ARCHIVIO_KEY = "sb_publishable_FFQPDzRC6tJ4NLEP-TbCIA_9CwPsOwf";

async function archivioRpc(nome, corpo) {
  const r = await fetch(ARCHIVIO_URL + "/rest/v1/rpc/" + nome, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: ARCHIVIO_KEY, Authorization: "Bearer " + ARCHIVIO_KEY },
    body: JSON.stringify(corpo || {}),
  });
  const dati = await r.json().catch(() => null);
  if (!r.ok) throw new Error((dati && dati.message) || "Errore di connessione");
  return dati;
}

function ArchivioRiservatoPage() {
  const [impostata, setImpostata] = useState(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [errore, setErrore] = useState("");
  const [lavoro, setLavoro] = useState(false);
  const [voci, setVoci] = useState(null);
  const [cat, setCat] = useState("");
  const [cerca, setCerca] = useState("");
  const pwSalvata = React.useRef("");
  const [iscritti, setIscritti] = useState(null);
  const [erroreIscritti, setErroreIscritti] = useState("");

  const caricaIscritti = async () => {
    setErroreIscritti("");
    try { setIscritti(await archivioRpc("iscritti_leggi", { pw: pwSalvata.current })); }
    catch (err) { setErroreIscritti(err.message); }
  };
  const scaricaCsv = () => {
    const esc = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const righe = [["Data", "Nome", "Email", "Newsletter"].map(esc).join(";")]
      .concat((iscritti || []).map((r) => [new Date(r.creato).toLocaleDateString("it-IT"), r.nome, r.email, r.newsletter ? "si" : "no"].map(esc).join(";")));
    const blob = new Blob(["\ufeff" + righe.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "iscritti-pallavolleyamo.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  };

  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "robots"; m.content = "noindex, nofollow";
    document.head.appendChild(m);
    archivioRpc("archivio_stato").then(setImpostata).catch(() => setErrore("Non riesco a collegarmi all'archivio."));
    return () => { document.head.removeChild(m); };
  }, []);

  const entra = async (e) => {
    e.preventDefault();
    setLavoro(true); setErrore("");
    try {
      if (!impostata) {
        if (pw.length < 10) throw new Error("La password deve avere almeno 10 caratteri");
        if (pw !== pw2) throw new Error("Le due password non sono uguali");
        await archivioRpc("archivio_imposta", { nuova: pw });
        setImpostata(true);
      }
      setVoci(await archivioRpc("archivio_leggi", { pw }));
      pwSalvata.current = pw;
      setPw(""); setPw2("");
    } catch (err) {
      setErrore(err.message);
    } finally {
      setLavoro(false);
    }
  };

  const categorie = voci ? [...new Set(voci.map((v) => v.argomento))].sort() : [];
  const q = cerca.trim().toLowerCase();
  const lista = (voci || []).filter((v) => (!cat || v.argomento === cat) && (!q || (v.titolo + " " + v.riassunto + " " + v.fonte).toLowerCase().includes(q)));

  return (
    <main className="page-content">
      <h1 className="page-title">Archivio riservato</h1>
      {voci === null ? (
        <form className="mc-box" onSubmit={entra} style={{ maxWidth: "420px" }}>
          {impostata === null && !errore && <p className="mc-sub">Un attimo...</p>}
          {impostata === false && (
            <p className="mc-sub">Prima volta: scegli una password di almeno 10 caratteri. Solo tu la conosci e serve per aprire questo archivio. Scrivila in un posto sicuro: se la perdi non si recupera.</p>
          )}
          {impostata === true && <p className="mc-sub">Inserisci la password per aprire l'archivio.</p>}
          {impostata !== null && (
            <>
              <input className="mc-cerca" type="password" autoComplete={impostata ? "current-password" : "new-password"} placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} />
              {impostata === false && (
                <input className="mc-cerca" type="password" autoComplete="new-password" placeholder="Ripeti la password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
              )}
              <button className="qz-btn" type="submit" disabled={lavoro || !pw}>{lavoro ? "Un attimo..." : impostata ? "Apri" : "Imposta e apri"}</button>
            </>
          )}
          {errore && <p className="mc-avviso" style={{ color: "#e74c3c" }}>{errore}</p>}
        </form>
      ) : (
        <>
          <p className="page-subtitle">{voci.length} risorse raccolte dal web. Pagina privata, non indicizzata.</p>
          <div className="mc-box" style={{ marginBottom: "1rem" }}>
            <h3 style={{ margin: "0 0 0.5rem" }}>Iscritti al sito</h3>
            {iscritti === null ? (
              <button className="qz-btn" type="button" onClick={caricaIscritti}>Mostra gli iscritti</button>
            ) : (
              <>
                <p className="mc-sub">{iscritti.length} iscritti, i più recenti in alto. <button className="qz-btn" type="button" onClick={scaricaCsv} style={{ marginLeft: "0.5rem" }}>Scarica per Excel</button></p>
                <div className="mc-lista">
                  {iscritti.length === 0 && <p className="mc-vuoto">Ancora nessun iscritto salvato qui. Le iscrizioni precedenti sono su Formspree.</p>}
                  {iscritti.map((r) => (
                    <div key={r.id} className="mc-voce" style={{ padding: "0.5rem 0.9rem", fontSize: "0.9rem" }}>
                      <strong>{r.nome || "(senza nome)"}</strong> · {r.email}
                      <span style={{ display: "block", fontSize: "0.75rem", color: "var(--text-dim)" }}>{new Date(r.creato).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })} · newsletter: {r.newsletter ? "sì" : "no"}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
            {erroreIscritti && <p className="mc-avviso" style={{ color: "#e74c3c" }}>{erroreIscritti}</p>}
          </div>
          <div className="mc-box">
            <input className="mc-cerca" type="search" placeholder="Cerca nell'archivio" value={cerca} onChange={(e) => setCerca(e.target.value)} />
            <div className="mc-cats">
              <button className={"mc-cat" + (cat === "" ? " mc-cat--sel" : "")} onClick={() => setCat("")}>Tutte</button>
              {categorie.map((c) => (
                <button key={c} className={"mc-cat" + (cat === c ? " mc-cat--sel" : "")} onClick={() => setCat(c)}>{c}</button>
              ))}
            </div>
            <div className="mc-lista">
              {lista.length === 0 && <p className="mc-vuoto">Nessuna risorsa trovata.</p>}
              {lista.map((v) => (
                <a key={v.id} className="mc-voce" href={v.url} target="_blank" rel="noopener noreferrer" style={{ display: "block", padding: "0.75rem 0.9rem", textDecoration: "none" }}>
                  <span className="mc-domanda__cat">{v.argomento}</span>
                  <span className="mc-domanda__testo" style={{ display: "block", margin: "0.15rem 0 0.3rem", color: "var(--text)" }}>{v.titolo}</span>
                  <span style={{ display: "block", fontSize: "0.9rem", lineHeight: 1.5, color: "var(--text)" }}>{v.riassunto}</span>
                  <span style={{ display: "block", marginTop: "0.35rem", fontSize: "0.75rem", color: "var(--text-dim)" }}>{v.fonte} · aggiunta il {new Date(v.aggiunto + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })}</span>
                </a>
              ))}
            </div>
          </div>
        </>
      )}
    </main>
  );
}

const AV_STOP = new Set("il lo la le gli un una uno di a da in con su per tra fra e o ma che chi cosa come quando dove perche mi ti si ci non sono ho ha hai del della delle dei degli al alla alle ai nel nella sul sulla miei mio mia tua tuo fare posso devo voglio vorrei ogni quanto quale quali piu molto sempre anche ancora sul sui nei imparare impara imparo migliorare migliora insegnare spiegami aiutami allenare prima dopo partita gioca oggi fa mia tempo".split(" "));
const AV_SINONIMI = {
  ansia: ["paura", "tensione", "nervoso", "agitazione", "pressione", "emozione"],
  paura: ["ansia", "tensione", "pressione"],
  nervoso: ["ansia", "tensione", "agitazione"],
  battuta: ["servizio", "battere", "float"],
  servizio: ["battuta"],
  schiacciata: ["attacco", "schiacciare", "attaccare"],
  attacco: ["schiacciata", "schiacciare"],
  ricezione: ["bagher", "ricevere"],
  difesa: ["bagher", "difendere"],
  palleggio: ["alzata", "alzatore", "palleggiatore"],
  alzatore: ["palleggiatore", "alzata"],
  infortunio: ["caviglia", "spalla", "ginocchio", "dolore", "prevenzione"],
  dolore: ["infortunio", "caviglia", "spalla", "ginocchio"],
  caviglia: ["infortunio", "distorsione"],
  errore: ["sbagliato", "sbaglio", "sbagliare", "sbagliato"],
  sbagliare: ["errore", "sbaglio"],
  sbagliato: ["errore", "sbaglio"],
  genitori: ["mamma", "papa", "genitore"],
  panchina: ["riserva", "poco", "spazio"],
  fiducia: ["autostima", "sicurezza", "coraggio"],
  riscaldamento: ["warm", "mobilita"],
  squadra: ["compagne", "gruppo", "compagni"],
  allenamento: ["allenarsi", "esercizi", "esercizio"],
  esercizi: ["esercizio", "allenamento"],
  stanca: ["stanchezza", "recupero"],
  murare: ["muro", "murata"],
  muro: ["murare", "murata", "muri"],
  schiacciare: ["schiacciata", "attacco"],
  battere: ["battuta", "servizio"],
  servire: ["battuta", "servizio"],
  ricevere: ["ricezione", "bagher"],
  palleggiare: ["palleggio", "alzata"],
  alzare: ["alzata", "palleggio"],
  difendere: ["difesa", "bagher"],
  attaccare: ["attacco", "schiacciata"],
  voglia: ["motivazione", "demotivata"],
  motivazione: ["voglia", "obiettivo"],
};
const AV_ALIAS = { murare: "muro", murata: "muro", muri: "muro", schiacciare: "schiacciata attacco", battere: "battuta", servire: "battuta", ricevere: "ricezione", palleggiare: "palleggio", alzare: "alzata palleggio", difendere: "difesa", attaccare: "attacco schiacciata", muratore: "muro" };
const AV_PAGINE = [
  { re: /risultat|punteggi|ultima partita|com'e andata|come e andata/, label: "Risultati", sub: "Tutti i campionati umbri", href: "/risultati", solo: true },
  { re: /classific/, label: "Classifiche", sub: "Tutti i campionati", href: "/classifica", solo: true },
  { re: /quando gioca|prossima partita|calendario|orari|weekend|domenica|sabato/, label: "La mia squadra", sub: "Partite e orari della tua squadra", href: "/mia-squadra", solo: true },
  { re: /weekend|fine settimana|venerdi|sabato|domenica/, label: "Il weekend in Umbria", sub: "Le partite di venerdì, sabato e domenica", href: "/weekend-umbria" },
  { re: /cerco.*allenatore|trovare.*allenatore|allenatore per|tecnico/, label: "Allenatori umbri", sub: "Storie e notizie dei tecnici umbri", href: "/allenatori2" },
  { re: /palestra|dove giocare|campo|palazzetto|societa|dove si gioca/, label: "Mappa volley", sub: "Società e palestre", href: "/mappa" },
  { re: /battut|batter|servizio|servire|ricezion|ricevere|palleggi|alzat|alzare|schiacc|attacc|mur[oa]|difes|difender|fondament|tecnic|bagher/, label: "Tecnica", sub: "Fondamentali e gesti tecnici", href: "/fondamentali" },
  { re: /fisic|preparazion|atletic|forza|salto|stretching|riscald|infortun|caviglia|spalla|ginocchio/, label: "Preparazione fisica", sub: "Prevenzione e allenamento atletico", href: "/preparazione-fisica" },
  { re: /mental|ansia|paura|concentraz|testa|pressione|fiducia|errore|sbagli/, label: "Mental Coach", sub: "Le situazioni e le risposte sulla testa", href: "/mental-coach" },
  { re: /iscri|registr|account/, label: "Iscrizione", sub: "Iscriviti gratis al sito", href: "/iscrizione" },
  { re: /notizi|news|ultime/, label: "Notizie", sub: "Le ultime dal volley umbro", href: "/regionali" },
  { re: /rosa|inviare.*nomi|atlete della squadra/, label: "Invia Rosa", sub: "Manda la rosa della tua squadra", href: "/rosa" },
];
const AV_ESEMPI = [
  "Ho ansia prima della partita",
  "Come migliorare la battuta float?",
  "Cos'è il side out?",
  "Come prevenire gli infortuni alla caviglia?",
  "Sono sempre in panchina",
  "Cosa significa rotazione?",
  "Come recupero dopo un errore?",
  "Quando gioca la mia squadra?",
];

function avNorm(t) {
  return (t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9\s]/g, " ");
}
function avStem(w) {
  return w.length > 4 ? w.replace(/[aeiou]+$/, "") : w;
}
function avToken(t) {
  return avNorm(t).split(/\s+/).filter((w) => w.length > 1 && !AV_STOP.has(w)).map(avStem);
}

function AllenatoreVirtualePage() {
  const docs = React.useMemo(() => {
    const d = [];
    (mentalCoachData.situazioni || []).forEach((x) => d.push({ tipo: "mental", titolo: x.domanda, corpo: x.risposta, extra: x.prova, cat: x.categoria, tt: avToken(x.domanda + " " + x.categoria), bt: avToken(x.risposta + " " + x.prova) }));
    (glossarioData.glossario || []).forEach((x) => d.push({ tipo: "glossario", titolo: x.termine, corpo: x.definizione, cat: x.categoria, tt: avToken(x.termine), bt: avToken(x.definizione + " " + x.categoria) }));
    FONDAMENTALI_DATI.forEach((f) => {
      d.push({ tipo: "tecnica", titolo: f.nome, corpo: f.descrizione, cat: "Tecnica", link: "/fondamentali", tt: avToken(f.nome + " " + f.tagline), bt: avToken(f.descrizione) });
      (f.tipi || []).forEach((t) => d.push({ tipo: "tecnica", titolo: f.nome + ": " + t.nome, corpo: t.desc, cat: "Tecnica", link: "/fondamentali", tt: avToken(f.nome + " " + t.nome), bt: avToken(t.desc) }));
      (f.esercizi || []).forEach((t) => d.push({ tipo: "tecnica", titolo: f.nome + ", esercizio: " + t.titolo, corpo: t.desc, cat: "Tecnica", link: "/fondamentali", tt: avToken(f.nome + " " + t.titolo + " esercizio"), bt: avToken(t.desc) }));
    });
    (preparazioneFisicaData.sezioni || []).forEach((x) => d.push({ tipo: "fisica", titolo: x.titolo, corpo: x.intro, cat: "Preparazione fisica", link: "/preparazione-fisica", tt: avToken(x.titolo + " preparazione fisica"), bt: avToken(x.intro) }));
    [pilloleData, pilloleEserciziData, pilloleMentaleData].forEach((src) => (src.pillole || []).forEach((x) => d.push({ tipo: "pillola", titolo: x.tema, corpo: x.consiglio, extra: x.in_palestra, cat: x.sezione, tt: avToken(x.tema + " " + x.sezione), bt: avToken(x.consiglio + " " + (x.in_palestra || "")) })));
    return d;
  }, []);

  const [testo, setTesto] = useState("");
  const [risposta, setRisposta] = useState(null);
  const rispostaRef = React.useRef(null);
  useEffect(() => {
    if (risposta && rispostaRef.current) {
      try { rispostaRef.current.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) { /* ignora */ }
    }
  }, [risposta]);

  const chiedi = (domanda) => {
    const q = domanda.trim();
    if (!q) return;
    const base = avToken(avNorm(q).split(/\s+/).map((w) => (Object.prototype.hasOwnProperty.call(AV_ALIAS, w) ? AV_ALIAS[w] : w)).join(" "));
    const sin = [];
    avNorm(q).split(/\s+/).forEach((w) => (Object.prototype.hasOwnProperty.call(AV_SINONIMI, w) ? AV_SINONIMI[w] : []).forEach((x) => sin.push(avStem(x))));
    const punta = (parole, doc, peso) => {
      let sc = 0;
      parole.forEach((w) => {
        if (doc.includes(w)) sc += peso;
        else if (w.length >= 5 && doc.some((x) => x.length >= 5 && (x.startsWith(w) || w.startsWith(x)))) sc += peso * 0.6;
      });
      return sc;
    };
    const n = avNorm(q);
    const pagine = AV_PAGINE.filter((p) => p.re.test(n));
    const ordinati = docs
      .map((doc) => ({ doc, sc: punta(base, doc.tt, 3) + punta(base, doc.bt, 1) + punta(sin, doc.tt, 1.2) + punta(sin, doc.bt, 0.4) + (doc.tipo === "mental" ? 0.3 : 0) }))
      .filter((x) => x.sc >= (pagine.length ? 4 : 3))
      .sort((a, b) => b.sc - a.sc);
    const soglia = ordinati.length ? Math.max(3, ordinati[0].sc * 0.45) : 3;
    const risultati = [];
    const perTipo = {};
    const visti = new Set();
    for (const x of ordinati) {
      const chiave = avNorm(x.doc.titolo).trim();
      if (x.sc < soglia || visti.has(chiave)) continue;
      if ((perTipo[x.doc.tipo] || 0) >= 2) continue;
      visti.add(chiave);
      perTipo[x.doc.tipo] = (perTipo[x.doc.tipo] || 0) + 1;
      risultati.push(x.doc);
      if (risultati.length >= 4) break;
    }
    setRisposta({ domanda: q, risultati: pagine.some((p) => p.solo) ? [] : risultati, pagine: pagine.filter((p) => !risultati.some((r) => r.link === p.href)) });
  };

  const dolore = risposta && /infortun|dolore|caviglia|spalla|ginocchio|schiena|male /.test(avNorm(risposta.domanda));

  return (
    <main className="page-content">
      <h1 className="page-title">Allenatore virtuale</h1>
      <p className="page-subtitle">Scrivi la tua domanda sulla pallavolo: tecnica, testa, allenamento, regole o partite. Non è una persona e non è un'intelligenza artificiale: cerca la risposta migliore nelle schede del sito.</p>
      <div className="mc-box">
        <form onSubmit={(e) => { e.preventDefault(); chiedi(testo); }}>
          <input className="mc-cerca" type="text" placeholder="Per esempio: come gestisco l'ansia prima della partita?" value={testo} onChange={(e) => setTesto(e.target.value)} />
          <button className="qz-btn" type="submit" disabled={!testo.trim()}>Chiedi</button>
        </form>
        <p className="mc-sub" style={{ margin: "1rem 0 0.5rem" }}>Oppure scegli una domanda:</p>
        <div className="mc-cats">
          {AV_ESEMPI.map((e) => (
            <button key={e} className="mc-cat" onClick={() => { setTesto(e); chiedi(e); }}>{e}</button>
          ))}
        </div>
      </div>

      {risposta && (
        <div className="av-risposta" ref={rispostaRef} style={{ scrollMarginTop: "80px" }}>
          <p className="av-domanda">Hai chiesto: {risposta.domanda}</p>
          {risposta.risultati.length === 0 && risposta.pagine.length === 0 && (
            <div className="mc-box">
              <p className="mc-sub">Non ho trovato una risposta precisa. Prova con poche parole chiave, per esempio "battuta", "ansia", "panchina" o "rotazione". Oppure guarda:</p>
              <div className="av-link-riga">
                <a className="av-link" href="/mental-coach">Mental Coach</a>
                <a className="av-link" href="/glossario">Glossario</a>
                <a className="av-link" href="/fondamentali">Tecnica</a>
              </div>
            </div>
          )}
          {risposta.risultati.map((r, i) => (
            <div key={i} className="mc-box av-card">
              <span className="mc-domanda__cat">{r.tipo === "glossario" ? "Glossario · " + r.cat : r.tipo === "fisica" || r.tipo === "tecnica" ? r.cat : r.tipo === "mental" ? "Mental Coach · " + r.cat : "Consiglio · " + r.cat}</span>
              <h3 className="av-card__titolo">{r.titolo}</h3>
              {r.corpo.split("\n\n").map((par, k) => <p key={k} className="av-card__testo">{par}</p>)}
              {r.link && <p className="av-card__testo"><a className="av-link" href={r.link} style={{ display: "inline-flex" }}><strong>Apri la pagina completa</strong></a></p>}
              {r.extra && <p className="mc-prova"><strong>{r.tipo === "pillola" ? "In palestra." : "Prova così."}</strong> {r.extra}</p>}
            </div>
          ))}
          {dolore && <p className="mc-avviso">Se hai un dolore che non passa, non aspettare: parlane con un medico o un fisioterapista. Questi consigli sono generali.</p>}
          {risposta.pagine.length > 0 && (
            <div className="mc-box">
              <p className="mc-sub" style={{ marginBottom: "0.6rem" }}>Ti può servire anche:</p>
              <div className="av-link-riga">
                {risposta.pagine.map((p) => (
                  <a key={p.href} className="av-link" href={p.href}><strong>{p.label}</strong><span>{p.sub}</span></a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}

function GlossarioPage() {
  const [search, setSearch] = useState("");
  const [categoria, setCategoria] = useState("Tutte");
  const termini = glossarioData.glossario || [];
  const categorie = ["Tutte", ...new Set(termini.map(t => t.categoria))];
  
  const filtrati = termini.filter(t => {
    const matchSearch = t.termine.toLowerCase().includes(search.toLowerCase()) ||
                       t.definizione.toLowerCase().includes(search.toLowerCase());
    const matchCat = categoria === "Tutte" || t.categoria === categoria;
    return matchSearch && matchCat;
  }).sort((a, b) => a.termine.localeCompare(b.termine));

  return (
    <main className="page-content">
      <h1 className="page-title">Glossario della Pallavolo</h1>
      <div className="glossario-filtri">
        <input 
          className="glossario-search"
          type="text" 
          placeholder="Cerca un termine..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <div className="glossario-categorie">
          {categorie.map(c => (
            <button 
              key={c}
              className={`glossario-cat-btn ${categoria === c ? "active" : ""}`}
              onClick={() => { console.log("set cat:", c); setCategoria(c); }}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="glossario-lista">
        {filtrati.map(t => (
          <div key={t.termine} className="glossario-item">
            <div className="glossario-item__header">
              <span className="glossario-item__termine">{t.termine}</span>
              <span className="glossario-item__cat">{t.categoria}</span>
            </div>
            <p className="glossario-item__def">{t.definizione}</p>
          </div>
        ))}
        {filtrati.length === 0 && <p className="state">Nessun termine trovato.</p>}
      </div>
    </main>
  );
}
function RisultatiVetrina() {
  const GIORNI = 7, MAX_RIS = 8, MAX_PROX = 5;
  const oggiD = new Date();
  const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const oggi = iso(oggiD);
  const da = iso(new Date(oggiD.getFullYear(), oggiD.getMonth(), oggiD.getDate() - GIORNI));
  const k = (c, h, o) => (c || "").toLowerCase() + "|" + (h || "").toLowerCase() + "|" + (o || "").toLowerCase();
  const tc = (s) => (s || "").toLowerCase().replace(/(^|[\s\-'(])(\S)/g, (m, a, b) => a + b.toUpperCase());
  const quando = (data, ora) => {
    if (!data) return "";
    const [y, m, d] = data.split("-").map(Number);
    const t = new Date(y, m - 1, d).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
    return t.charAt(0).toUpperCase() + t.slice(1) + (ora ? " · " + ora : "");
  };
  const partiteReg = Object.values(calendarioRegionaliData.partite || {}).flat();
  const mappa = {};
  partiteReg.forEach((p) => { if (p.data) mappa[k(p.campionato, p.casa, p.ospite)] = p; });
  const naz = [...(risultatiNazionali.matches || []), ...(risultatiNazionaliFipav.matches || [])];

  const giocate = [];
  (risultatiData.matches || []).forEach((m) => {
    if (m.status !== "disputata" || !m.score) return;
    const p = mappa[k(m.competition, m.home, m.away)];
    if (p && p.data >= da && p.data <= oggi) giocate.push({ id: m.id, comp: m.competition, casa: m.home, ospite: m.away, score: m.score, data: p.data, ora: p.ora });
  });
  naz.forEach((m) => {
    if (m.status === "disputata" && m.dataIso && m.dataIso >= da && m.dataIso <= oggi)
      giocate.push({ id: m.id, comp: m.competition, casa: m.home, ospite: m.away, score: m.score, data: m.dataIso, ora: m.ora });
  });
  giocate.sort((x, y) => (y.data + (y.ora || "")).localeCompare(x.data + (x.ora || "")));
  const ultime = giocate.slice(0, MAX_RIS);

  const prossime = [];
  partiteReg.forEach((p) => {
    if (p.data && p.data >= oggi && !p.risultato && /^Serie [CD]/.test(p.campionato || ""))
      prossime.push({ id: p.id, comp: p.campionato, casa: p.casa, ospite: p.ospite, data: p.data, ora: p.ora });
  });
  naz.forEach((m) => {
    if (m.status !== "disputata" && m.dataIso && m.dataIso >= oggi)
      prossime.push({ id: m.id, comp: m.competition, casa: m.home, ospite: m.away, data: m.dataIso, ora: m.ora });
  });
  prossime.sort((x, y) => (x.data + (x.ora || "")).localeCompare(y.data + (y.ora || "")));
  const prox = prossime.slice(0, MAX_PROX);

  if (ultime.length === 0 && prox.length === 0) return null;
  const nomeComp = (c) => (c || "").replace(" Girone Unico", "");

  return (
    <div className="vetrina">
      {ultime.length > 0 && (
        <>
          <h3 className="vetrina__titolo">Ultimi risultati</h3>
          <div className="vetrina__griglia">
            {ultime.map((m) => {
              const sc = /(\d+)\s*-\s*(\d+)/.exec(m.score || "");
              const a = sc ? Number(sc[1]) : 0, b = sc ? Number(sc[2]) : 0;
              return (
                <div className="vetrina-card" key={m.id + m.data}>
                  <div className="vetrina-card__top">
                    <span className="vetrina-card__comp">{nomeComp(m.comp)}</span>
                    <span className="vetrina-card__data">{quando(m.data, "")}</span>
                  </div>
                  <div className="vetrina-card__match">
                    <span className={"vetrina-card__sq" + (a > b ? " vetrina-card__sq--vince" : "")}>{tc(m.casa)}</span>
                    <span className="vetrina-card__score">{sc ? sc[1] : "-"}<i>:</i>{sc ? sc[2] : "-"}</span>
                    <span className={"vetrina-card__sq" + (b > a ? " vetrina-card__sq--vince" : "")}>{tc(m.ospite)}</span>
                  </div>
                  <div style={{ textAlign: "center", marginTop: "0.25rem" }}><ParzialiSet parziali={parzialiPerGara(m.comp, m.casa, m.ospite)} stile={{ fontSize: "0.7rem" }} /></div>
                </div>
              );
            })}
          </div>
        </>
      )}
      {prox.length > 0 && (
        <>
          <h3 className="vetrina__titolo">Prossime partite</h3>
          <div className="vetrina__prox">
            {prox.map((m) => (
              <div className="vetrina-prox" key={m.id + m.data}>
                <div className="vetrina-prox__quando">{quando(m.data, m.ora)}</div>
                <div className="vetrina-prox__match">{tc(m.casa)} <span>vs</span> {tc(m.ospite)}</div>
                <div className="vetrina-prox__comp">{nomeComp(m.comp)}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function CondividiBar({ titolo, percorso }) {
  const [copiato, setCopiato] = useState(false);
  const url = (typeof window !== "undefined" ? window.location.origin : "https://pallavolleyamo.it") + "/s/" + percorso + "/";
  const testo = (titolo || "PallaVolleyAmo") + " - PallaVolleyAmo";
  const btn = {
    display: "inline-flex", alignItems: "center", gap: "0.4rem",
    padding: "0.5rem 0.95rem", borderRadius: "999px", fontSize: "0.82rem", fontWeight: 700,
    border: "2px solid var(--gold)", background: "rgba(212,175,55,0.12)", color: "var(--gold)",
    cursor: "pointer", textDecoration: "none", lineHeight: 1,
  };
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch (e) {
      const t = document.createElement("textarea");
      t.value = url; document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); } catch (e2) {}
      document.body.removeChild(t);
    }
    setCopiato(true);
    setTimeout(() => setCopiato(false), 2000);
  };
  const nativo = typeof navigator !== "undefined" && navigator.share;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center", margin: "0 0 1.75rem" }}>
      <span style={{ fontSize: "0.82rem", color: "var(--text-dim)", marginRight: "0.2rem" }}>Condividi:</span>
      <a className="condividi-btn" style={btn} href={"https://wa.me/?text=" + encodeURIComponent(testo + " " + url)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <button type="button" className="condividi-btn" style={btn} title="Copia il link e apre Facebook: incollalo nel post con Ctrl+V" onClick={() => { copia(); window.open("https://www.facebook.com/", "_blank", "noopener"); }}>Facebook</button>
      <button type="button" className="condividi-btn" style={btn} onClick={copia}>{copiato ? "Link copiato \u2713" : "Copia link"}</button>
      {nativo && (
        <button type="button" className="condividi-btn" style={btn} onClick={() => navigator.share({ title: testo, url }).catch(() => {})}>Altro...</button>
      )}
    </div>
  );
}

function SquadraSettimanaPage() {
  const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  // livello del campionato: piu' e' alto, piu' pesa nella scelta
  const livello = (c) => {
    const t = (c || "").toLowerCase();
    if (/superlega|serie a|a1|a2|a3/.test(t)) return 6;
    if (/serie b/.test(t)) return 5;
    if (/serie c/.test(t)) return 4;
    if (/serie d/.test(t)) return 3;
    if (/elite|under 19|u19/.test(t)) return 2;
    return 1;
  };
  const dati = React.useMemo(() => {
    const tutte = tuttePartiteSquadre();
    const giocate = tutte.filter((p) => p.ris && leggiSet(p.ris)).sort((a, b) => a.data.localeCompare(b.data));
    if (giocate.length === 0) return null;
    // La squadra si sceglie solo tra le partite dell'ultimo weekend (venerdi-domenica).
    // Da lunedi a giovedi conta il weekend appena finito; da venerdi a domenica quello in corso.
    const oggiD = new Date();
    const oggi = iso(oggiD);
    const dow = oggiD.getDay(); // 0 = domenica
    const finisce = new Date(oggiD.getFullYear(), oggiD.getMonth(), oggiD.getDate(), 12);
    if (dow >= 1 && dow <= 4) finisce.setDate(finisce.getDate() - dow); // domenica scorsa
    let fine = iso(finisce);
    let settimana = [], dal = fine;
    for (let tentativo = 0; tentativo < 4 && settimana.length === 0; tentativo++) {
      const f = new Date(fine + "T12:00:00");
      const sab = new Date(f); sab.setDate(sab.getDate() - ((f.getDay() + 7 - 5) % 7)); // venerdi di quel weekend
      dal = iso(sab);
      settimana = giocate.filter((p) => p.data >= dal && p.data <= fine);
      if (settimana.length === 0) { const prec = new Date(f); prec.setDate(prec.getDate() - 7); fine = iso(prec); }
    }
    if (settimana.length === 0) return null;
    // per ogni squadra vincente: partita della settimana + serie di vittorie + record stagione
    const cand = {};
    settimana.forEach((p) => {
      const s = leggiSet(p.ris);
      const casaVince = s.a > s.b;
      const nome = casaVince ? p.casa : p.ospite;
      const k = normSq(nome) + "|" + categoriaBreve(p.camp);
      const mie = giocate.filter((x) => x.camp === p.camp && (normSq(x.casa) === normSq(nome) || normSq(x.ospite) === normSq(nome)));
      let serie = 0;
      for (let i = mie.length - 1; i >= 0; i--) {
        const m = mie[i], sm = leggiSet(m.ris);
        const vinto = normSq(m.casa) === normSq(nome) ? sm.a > sm.b : sm.b > sm.a;
        if (!vinto) break;
        serie++;
      }
      const vinte = mie.filter((m) => { const sm = leggiSet(m.ris); return normSq(m.casa) === normSq(nome) ? sm.a > sm.b : sm.b > sm.a; }).length;
      const setV = Math.max(s.a, s.b), setP = Math.min(s.a, s.b);
      const c = { k, nome, camp: p.camp, cat: categoriaBreve(p.camp), partita: p, setV, setP, serie, vinte, giocate: mie.length, liv: livello(p.camp), netta: setP === 0 ? 1 : 0, trasferta: casaVince ? 0 : 1 };
      if (!cand[k] || (c.setP < cand[k].setP)) cand[k] = c;
    });
    const lista = Object.values(cand).sort((a, b) =>
      b.liv - a.liv || b.serie - a.serie || b.netta - a.netta || b.trasferta - a.trasferta || a.nome.localeCompare(b.nome));
    // risultati raggruppati per campionato
    const perCamp = {};
    settimana.forEach((p) => { (perCamp[p.camp] ||= []).push(p); });
    const camps = Object.keys(perCamp).sort((a, b) => livello(b) - livello(a) || a.localeCompare(b));
    return { dal, fine, vincitrice: lista[0], altre: lista.slice(1, 6), perCamp, camps, totale: settimana.length, tutte };
  }, []);

  const dataBella = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" });
  const box = { border: "1px solid var(--border)", borderRadius: "10px", padding: "0.7rem 0.9rem" };

  if (!dati) {
    return (
      <main className="page-content">
        <h1 className="page-title">Squadra della Settimana</h1>
        <p className="page-subtitle">Non ci sono ancora risultati abbastanza recenti. La pagina si compila da sola appena arrivano le partite.</p>
      </main>
    );
  }
  const v = dati.vincitrice;
  const s = leggiSet(v.partita.ris);
  const avv = nomeBello(normSq(v.partita.casa) === normSq(v.nome) ? v.partita.ospite : v.partita.casa);
  const casaV = normSq(v.partita.casa) === normSq(v.nome);

  return (
    <main className="page-content">
      <h1 className="page-title">Squadra della Settimana</h1>
      <p className="page-subtitle">Dal {dataBella(dati.dal)} al {dataBella(dati.fine)} · {dati.totale} partite giocate</p>
      <CondividiBar titolo="Squadra della Settimana" percorso="squadra-settimana" />

      <div style={{ maxWidth: "720px", margin: "1rem 0 1.5rem" }}>
        <div className="atl-card">
          <div className="atl-card__nastro">Squadra della settimana</div>
          <div className="atl-card__corpo">
            <div className="atl-card__sigla" aria-hidden="true">
              {nomeBello(v.nome).split(/\s+/).map((w) => w.replace(/[^A-Za-zÀ-ÿ]/g, "")).filter((w) => w.length > 2).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || nomeBello(v.nome).charAt(0).toUpperCase()}
            </div>
            <div className="atl-card__testo">
              <h2 className="atl-card__nome">{nomeBello(v.nome)}</h2>
              <p className="atl-card__squadra">{casaV ? "In casa" : "In trasferta"} contro {avv}</p>
              <div className="atl-card__chip-riga">
                <span className="atl-card__chip">{v.cat}</span>
                {v.setP === 0 && <span className="atl-card__chip">senza set persi</span>}
                {v.serie >= 2 && <span className="atl-card__chip">{v.serie} vittorie di fila</span>}
              </div>
            </div>
            <div className="atl-card__punti">
              <span className="atl-card__punti-n">{Math.max(s.a, s.b)}-{Math.min(s.a, s.b)}</span>
              <span className="atl-card__punti-l">risultato</span>
            </div>
          </div>
          <p style={{ margin: 0, padding: "0 1.2rem 1rem", color: "var(--text-dim)", fontSize: "0.85rem" }}>
            In stagione: {v.vinte} {v.vinte === 1 ? "vittoria" : "vittorie"} su {v.giocate} {v.giocate === 1 ? "partita" : "partite"} in questo campionato.
          </p>
        </div>
        <PulsanteGraficaSquadra dati={{
          nome: v.nome,
          campionato: v.camp,
          risultato: Math.max(s.a, s.b) + "-" + Math.min(s.a, s.b),
          avversario: normSq(v.partita.casa) === normSq(v.nome) ? v.partita.ospite : v.partita.casa,
          inCasa: casaV,
          senzaSetPersi: v.setP === 0,
          serie: v.serie,
          vinte: v.vinte,
          giocate: v.giocate,
          periodo: (() => {
            const a = new Date(dati.dal + "T12:00:00"), b = new Date(dati.fine + "T12:00:00");
            const fine = b.toLocaleDateString("it-IT", { day: "numeric", month: "long" });
            return (a.getMonth() === b.getMonth() ? a.getDate() : a.toLocaleDateString("it-IT", { day: "numeric", month: "long" })) + " – " + fine;
          })(),
        }} />
        <p style={{ margin: "0.7rem 0 0", color: "var(--text-dim)", fontSize: "0.78rem" }}>
          Come si sceglie: tra le squadre che hanno vinto nell'ultimo weekend conta prima il livello del campionato, poi le vittorie consecutive, poi il successo senza set persi e quello in trasferta.
        </p>
      </div>

      {squadraSettimanaData && squadraSettimanaData.al === dati.fine && normSq(squadraSettimanaData.squadra) === normSq(v.nome) && (
        <article className="ss-racconto" style={{ maxWidth: "720px", marginBottom: "2rem" }}>
          <h2 style={{ fontSize: "1.25rem", color: "var(--gold)", margin: "0 0 0.8rem", lineHeight: 1.3 }}>{squadraSettimanaData.titolo}</h2>
          {(squadraSettimanaData.foto || []).length > 0 && (
            <div className="ss-foto">
              {squadraSettimanaData.foto.map((f) => (
                <figure key={f.file} style={{ margin: 0 }}>
                  <img src={f.file} alt={f.didascalia || ""} loading="lazy" />
                  <figcaption>{f.didascalia}{f.credito ? " · Foto: " + f.credito : ""}</figcaption>
                </figure>
              ))}
            </div>
          )}
          {(squadraSettimanaData.commento || []).map((t, i) => (
            <p key={i} style={{ lineHeight: 1.65, margin: "0 0 0.9rem" }}>{t}</p>
          ))}
          {squadraSettimanaData.galleria && squadraSettimanaData.galleria.url && (
            <a href={squadraSettimanaData.galleria.url} target="_blank" rel="noopener noreferrer"
              style={{ display: "block", border: "1px solid var(--gold)", borderRadius: "10px", padding: "0.8rem 1rem", margin: "0.4rem 0 1rem", textDecoration: "none", color: "inherit" }}>
              <strong style={{ color: "var(--gold)" }}>{squadraSettimanaData.galleria.titolo} →</strong>
              {squadraSettimanaData.galleria.nota && <span style={{ display: "block", color: "var(--text-dim)", fontSize: "0.78rem", marginTop: "0.25rem" }}>{squadraSettimanaData.galleria.nota}</span>}
            </a>
          )}
          {(squadraSettimanaData.fonti || []).length > 0 && (
            <p style={{ color: "var(--text-dim)", fontSize: "0.78rem", margin: "0.4rem 0 0" }}>
              Fonti: {squadraSettimanaData.fonti.map((x, i) => (
                <span key={x.url}>{i > 0 ? " · " : ""}<a href={x.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--gold)" }}>{x.titolo}</a></span>
              ))}
            </p>
          )}
        </article>
      )}

      {dati.altre.length > 0 && (
        <section style={{ maxWidth: "720px", marginBottom: "2rem" }}>
          <h2 style={{ fontSize: "1.1rem", color: "var(--gold)", margin: "0 0 0.6rem" }}>Le altre candidate</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {dati.altre.map((c) => (
              <div key={c.k} style={box}>
                <div style={{ fontWeight: 600 }}>{nomeBello(c.nome)} <span style={{ color: "var(--gold)", marginLeft: "0.5rem" }}>{c.setV}-{c.setP}</span></div>
                <div style={{ color: "var(--text-dim)", fontSize: "0.78rem" }}>{c.cat}{c.serie >= 2 ? " · " + c.serie + " vittorie di fila" : ""}</div>
              </div>
            ))}
          </div>
        </section>
      )}



    </main>
  );
}
function GiovaniliPage() {
  const GIOVANILI_KEYWORDS = ["u13", "u14", "u15", "u16", "u17", "u18", "u19", "under"];
  
  const matches = (risultatiData.matches || []).filter((m) => {
    const comp = (m.competition || "").toLowerCase();
    return GIOVANILI_KEYWORDS.some(k => comp.includes(k));
  });

  const byComp = {};
  matches.forEach((m) => {
    byComp[m.competition] = byComp[m.competition] || {};
    byComp[m.competition][m.giornata] = byComp[m.competition][m.giornata] || [];
    byComp[m.competition][m.giornata].push(m);
  });

  const [selComp, setSelComp] = useState("");
  const [selGiornata, setSelGiornata] = useState("");

  const compNames = Object.keys(byComp).sort();
  const giornate = selComp ? Object.keys(byComp[selComp]).sort((a, b) => giornataNumber(a) - giornataNumber(b)) : [];
  const matchesToShow = selComp && selGiornata ? byComp[selComp][selGiornata] : null;

  return (
    <main>
      <CampionatiHero titolo="Giovanili" />
      <section className="section">
        {matches.length === 0 && <p className="state">Nessun risultato giovanile disponibile.</p>}
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1.25rem" }}>
          <select className="all2-select" style={{ flex: 1, minWidth: "200px" }}
            value={selComp} onChange={(e) => { setSelComp(e.target.value); setSelGiornata(""); }}>
            <option value="">-- Competizione --</option>
            {compNames.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="all2-select" style={{ flex: 1, minWidth: "130px" }}
            value={selGiornata} onChange={(e) => setSelGiornata(e.target.value)}
            disabled={!selComp}>
            <option value="">-- Giornata --</option>
            {giornate.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        {matchesToShow && (
          <div className="competition-block">
            {matchesToShow.map((m) => (
              <MatchRow key={m.id} match={m} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
function RosaPage() {
  const [form, setForm] = useState({
    societa: "", categoria: "", provincia: "", nome: "", ruolo: "", anno: "", contatto: ""
  });
  const [status, setStatus] = useState("idle");
  const [consensoRosa, setConsensoRosa] = useState(false);

  function handleSubmit(e) {
    e.preventDefault();
    if (!consensoRosa) return;
    setStatus("sending");
    fetch("https://formspree.io/f/xdaqpeaj", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    })
      .then(() => setStatus("done"))
      .catch(() => setStatus("error"));
  }

  return (
    <main className="page-content">
      <h1 className="page-title">Rosa Squadre</h1>
      <p style={{ color: "var(--text-dim)", marginBottom: "1.5rem" }}>
        Inserisci i nominativi delle tue atlete/atleti. I dati servono per presentare le squadre e per le iniziative del portale. Non vengono pubblicati senza il consenso della società.
      </p>

      {status === "done" ? (
        <div className="form-success">Dati inviati! Grazie per la collaborazione.</div>
      ) : (
        <div className="form-card">
          <div className="form-group">
            <label>Società *</label>
            <input className="form-input" type="text" placeholder="Nome della società"
              value={form.societa} onChange={e => setForm({...form, societa: e.target.value})} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Categoria *</label>
              <select className="form-input" value={form.categoria} onChange={e => setForm({...form, categoria: e.target.value})}>
                <option value="">-- Seleziona --</option>
                <option>Serie C</option>
                <option>Serie D</option>
                <option>1ª Divisione</option>
                <option>2ª Divisione</option>
              </select>
            </div>
            <div className="form-group">
              <label>Provincia *</label>
              <select className="form-input" value={form.provincia} onChange={e => setForm({...form, provincia: e.target.value})}>
                <option value="">-- Seleziona --</option>
                <option>Terni</option>
                <option>Perugia</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Nome e Cognome *</label>
              <input className="form-input" type="text" placeholder="Nome atleta"
                value={form.nome} onChange={e => setForm({...form, nome: e.target.value})} />
            </div>
            <div className="form-group">
              <label>Ruolo *</label>
              <select className="form-input" value={form.ruolo} onChange={e => setForm({...form, ruolo: e.target.value})}>
                <option value="">-- Seleziona --</option>
                <option>Palleggiatrice</option>
                <option>Schiacciatrice</option>
                <option>Centrale</option>
                <option>Opposto</option>
                <option>Libero</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Anno di nascita</label>
              <input className="form-input" type="number" placeholder="es. 2005"
                value={form.anno} onChange={e => setForm({...form, anno: e.target.value})} />
            </div>
            <div className="form-group">
              <label>Contatto (email/tel)</label>
              <input className="form-input" type="text" placeholder="Per eventuali conferme"
                value={form.contatto} onChange={e => setForm({...form, contatto: e.target.value})} />
            </div>
          </div>
          <label style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem", fontSize: "0.82rem", margin: "1rem 0", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={consensoRosa}
              onChange={(e) => setConsensoRosa(e.target.checked)}
              style={{ marginTop: "0.2rem" }}
            />
            <span>
              Accetto il trattamento dei dati secondo la{" "}
              <a href="/privacy" style={{ color: "var(--gold)" }}>Privacy Policy</a>
            </span>
          </label>
          <button className="form-btn" onClick={handleSubmit} disabled={status === "sending" || !consensoRosa}>
            {status === "sending" ? "Invio in corso..." : "Invia Atleta →"}
          </button>
          {status === "error" && <p style={{color:"red", marginTop:"0.5rem"}}>Errore nell'invio. Riprova.</p>}
        </div>
      )}
    </main>
  );
}
     
function PerLeSocietaPage() {
  const blocchi = [
    { t: "Le vostre squadre sul sito", d: "Calendario, risultati e classifica di ogni vostra squadra, aggiornati in automatico dai dati FIPAV. Dopo ogni partita giocata compare anche una breve cronaca.", l: "/squadre-iscritte", ll: "Guarda le squadre iscritte" },
    { t: "Le vostre notizie", d: "Un articolo, un risultato, un evento della società: scrivilo e lo pubblichiamo nella Bacheca. Serve l'iscrizione gratuita al sito.", l: "/invia-articolo", ll: "Invia il tuo articolo" },
    { t: "La rosa della squadra", d: "Mandaci i nomi delle vostre atlete e atleti: servono per presentare le squadre e per le iniziative del portale.", l: "/rosa", ll: "Invia la rosa" },
    { t: "Squadra della Settimana", d: "Ogni settimana il sito sceglie, dai risultati FIPAV, la squadra umbra da applaudire, con la grafica pronta da condividere sui social.", l: "/squadra-settimana", ll: "Vai alla pagina" },
    { t: "La partita sul telefono", d: "Allenatori, atlete e genitori scelgono la loro squadra e si abbonano al calendario: le partite arrivano sul telefono e si aggiornano da sole, anche se cambia un orario.", l: "/mia-squadra", ll: "Prova La mia squadra" },
    { t: "Sulla mappa", d: "Le società e le palestre dell'Umbria sulla Mappa volley, per farsi trovare da chi cerca una squadra vicino a casa.", l: "/mappa", ll: "Apri la mappa" },
  ];
  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Per le società</h2>
        <div style={{ maxWidth: "900px", marginBottom: "1.2rem" }}><BannerHubVolley /></div>
        <p style={{ fontSize: "0.95rem", lineHeight: 1.65, maxWidth: "62ch", margin: "0 0 1.5rem" }}>
          PallaVolleyAmo è il portale della pallavolo umbra e per le società è gratuito. Qui sotto trovi cosa puoi avere e cosa ci serve da te per far crescere il sito insieme.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "0.9rem", maxWidth: "900px", marginBottom: "2rem" }}>
          {blocchi.map((b) => (
            <div key={b.t} className="card-pva">
              <div style={{ color: "var(--gold)", fontWeight: 700, fontSize: "1rem" }}>{b.t}</div>
              <p style={{ margin: "0.4rem 0 0.7rem", fontSize: "0.9rem", lineHeight: 1.55 }}>{b.d}</p>
              <a href={b.l} style={{ color: "var(--gold)", fontWeight: 700, fontSize: "0.85rem", textDecoration: "none" }}>{b.ll} →</a>
            </div>
          ))}
        </div>
        <div className="card-pva card-pva--gold" style={{ maxWidth: "900px" }}>
          <div style={{ color: "var(--gold)", fontWeight: 700 }}>Hai trovato un dato sbagliato?</div>
          <p style={{ margin: "0.4rem 0 0", fontSize: "0.9rem", lineHeight: 1.6 }}>
            Un orario, una palestra, il nome della squadra: scrivici a{" "}
            <a href="mailto:pallavolleyamo@libero.it" style={{ color: "var(--gold)" }}>pallavolleyamo@libero.it</a>{" "}
            e lo correggiamo. Per condividere la vostra squadra basta mandare ai tifosi il link a{" "}
            <a href="/mia-squadra" style={{ color: "var(--gold)" }}>La mia squadra</a>.
          </p>
        </div>
      </section>
    </main>
  );
}
function TornaPalestra({ dove }) {
  return (
    <p style={{ margin: "0 0 0.8rem", fontSize: "0.82rem" }}>
      <a href="/palestra" style={{ color: "var(--gold)", textDecoration: "none" }}>← Palestra del volley</a>
      {dove ? <span style={{ color: "var(--text-dim)" }}> · {dove}</span> : null}
    </p>
  );
}
function PalestraPage() {
  const parti = [
    { href: "/fondamentali", nome: "Tecnica", frase: "I sei fondamentali spiegati passo passo: battuta, ricezione, alzata, attacco, muro e difesa. Per ognuno trovi i tipi di gesto, gli esercizi e i consigli per migliorare.", per: "Per chi inizia e per chi vuole sistemare un gesto" },
    { href: "/preparazione-fisica", nome: "Fisico", frase: "Prevenzione degli infortuni, riscaldamento e stretching, muscoli del pallavolista, forza e recupero. Si cerca per argomento.", per: "Per atlete, atleti e preparatori" },
    { href: "/mental-coach", nome: "Mente", frase: "Gestire l'errore, restare concentrati, reggere la pressione dei punti decisivi e parlarsi bene in campo.", per: "Per giocatori, allenatori e genitori" },
    { href: "/schede", nome: "Schede allenamento", frase: "Esercizi già pronti da usare in palestra: allenamento tecnico, sedute tipo, side out, break point ed esercizi fisici. Si cerca anche per parola.", per: "Per gli allenatori che preparano la seduta" },
  ];
  const percorsi = [
    { chi: "Sono un'atleta o un atleta", testo: "Parti dalla Tecnica per il gesto che vuoi migliorare, poi guarda il Fisico per non farti male e la Mente per giocare con più calma." },
    { chi: "Sono un allenatore", testo: "Apri le Schede allenamento per la seduta di oggi e usa la Tecnica per spiegare bene i gesti ai ragazzi." },
    { chi: "Sono un genitore", testo: "La Mente e il Fisico ti aiutano a capire cosa serve ai ragazzi, dentro e fuori dal campo." },
  ];
  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">La palestra del volley</h2>
        <p style={{ fontSize: "0.95rem", lineHeight: 1.65, maxWidth: "62ch", margin: "0 0 1.5rem" }}>
          Qui si impara e ci si allena. Quattro parti, tutte gratuite per chi si iscrive: scegli quella che ti serve oggi.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "0.9rem", maxWidth: "860px", marginBottom: "2.2rem" }}>
          {parti.map((x) => (
            <a key={x.href} href={x.href} className="card-pva">
              <div style={{ color: "var(--gold)", fontFamily: "'Bebas Neue', sans-serif", fontSize: "1.5rem", letterSpacing: "0.03em" }}>{x.nome}</div>
              <p style={{ margin: "0.35rem 0 0.6rem", fontSize: "0.9rem", lineHeight: 1.55 }}>{x.frase}</p>
              <div style={{ color: "var(--text-dim)", fontSize: "0.78rem" }}>{x.per}</div>
              <div style={{ color: "var(--gold)", fontSize: "0.85rem", fontWeight: 700, marginTop: "0.6rem" }}>Apri →</div>
            </a>
          ))}
        </div>
        <h3 style={{ fontSize: "1.1rem", color: "var(--gold)", margin: "0 0 0.7rem" }}>Altro nella palestra</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.7rem", maxWidth: "860px", marginBottom: "2.2rem" }}>
          {[
            { href: "/allenatore-virtuale", nome: "Allenatore virtuale", frase: "Fai una domanda, trovi la risposta" },
            { href: "/allenatori2", nome: "Allenatori umbri", frase: "Storie e notizie dei tecnici umbri" },
            { href: "/velasco", nome: "Julio Velasco", frase: "Idee e lezioni del maestro" },
            { href: "/glossario", nome: "Glossario", frase: "I termini della pallavolo dalla A alla Z" },
            { href: "/palloni", nome: "Palloni in ordine", frase: "Il gioco: vinci contro il tempo" },
          ].map((x) => (
            <a key={x.href} href={x.href} className="card-pva">
              <div style={{ color: "var(--gold)", fontWeight: 700, fontSize: "1rem" }}>{x.nome}</div>
              <p style={{ margin: "0.3rem 0 0", fontSize: "0.85rem", lineHeight: 1.5, color: "var(--text-dim)" }}>{x.frase}</p>
            </a>
          ))}
        </div>
        <h3 style={{ fontSize: "1.1rem", color: "var(--gold)", margin: "0 0 0.7rem" }}>Da dove inizio?</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", maxWidth: "720px" }}>
          {percorsi.map((x) => (
            <div key={x.chi} style={{ borderLeft: "3px solid var(--gold)", padding: "0.2rem 0 0.2rem 0.9rem" }}>
              <div style={{ fontWeight: 700, fontSize: "0.92rem" }}>{x.chi}</div>
              <div style={{ fontSize: "0.9rem", lineHeight: 1.55, color: "var(--text-dim)" }}>{x.testo}</div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
function PreparazioneFisicaPage() {
  const [sezioneAperta, setSezioneAperta] = useState(null);
  const [subAperta, setSubAperta] = useState(null);
  const [ricerca, setRicerca] = useState("");
  const sezioni = preparazioneFisicaData.sezioni || [];

  const sezioniIcons = {
    prevenzione: "",
    riscaldamento: "",
    muscoli: "",
    forza: "",
    recupero: "",
  };

  const risultatiRicerca = ricerca.length > 1
    ? sezioni.flatMap(s => s.sottosezioni.map(sub => ({ ...sub, sezione: s.titolo, sezioneId: s.id })))
        .filter(sub => 
          sub.titolo.toLowerCase().includes(ricerca.toLowerCase()) ||
          sub.testo.toLowerCase().includes(ricerca.toLowerCase())
        )
    : [];

  return (
    <main className="page-content">
      <TornaPalestra dove="Fisico" />
      <h1 className="page-title">Preparazione Fisica</h1>
      <p style={{ color: "var(--text-dim)", marginBottom: "1.5rem", fontSize: "0.9rem" }}>
        Guida alla preparazione fisica per il pallavolista. Cerca un argomento o sfoglia le sezioni.
      </p>

      <div className="prep-search">
        <input
          className="form-input"
          type="text"
          placeholder="Cerca es. caviglia, spalla, stretching..."
          value={ricerca}
          onChange={e => { setRicerca(e.target.value); setSezioneAperta(null); }}
        />
      </div>

      {ricerca.length > 1 ? (
        <div className="prep-lista">
          {risultatiRicerca.length === 0 && <p className="state">Nessun risultato per "{ricerca}"</p>}
          {risultatiRicerca.map((sub, i) => (
            <div key={i} className="prep-result-card">
              <span className="prep-result-card__sezione">{sub.sezione}</span>
              <h3 className="prep-sub__titolo">{sub.titolo}</h3>
              <p className="prep-sub__testo">{sub.testo}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="prep-grid">
          {sezioni.map(s => (
            <div key={s.id} className={`prep-card ${sezioneAperta === s.id ? "prep-card--open" : ""}`}>
              <button
                className="prep-card__header"
                onClick={() => { setSezioneAperta(sezioneAperta === s.id ? null : s.id); setSubAperta(null); }}
              >
                <span className="prep-card__icon">{sezioniIcons[s.id] || ""}</span>
                <span className="prep-card__titolo">{s.titolo}</span>
                <span className="prep-card__arrow">{sezioneAperta === s.id ? "▲" : "▼"}</span>
              </button>
              {sezioneAperta === s.id && (
                <div className="prep-card__body">
                  <p className="prep-intro">{s.intro}</p>
                  <div className="prep-subs">
                    {s.sottosezioni.map((sub, i) => (
                      <div key={i} className="prep-sub-card">
                        <button
                          className="prep-sub-card__header"
                          onClick={() => setSubAperta(subAperta === `${s.id}-${i}` ? null : `${s.id}-${i}`)}
                        >
                          <span>{sub.titolo}</span>
                          <span>{subAperta === `${s.id}-${i}` ? "−" : "+"}</span>
                        </button>
                        {subAperta === `${s.id}-${i}` && (
                          <p className="prep-sub__testo">{sub.testo}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
       
// Assegna ogni notizia alla sezione giusta in base al contenuto (le fonti arrivano mescolate)
function sezioneDellaNotizia(post, origine) {
  const t = ((post.title || "") + " " + (post.excerpt || "")).toLowerCase();
  if (/superenalotto|grande fratello|\bgf\b|\bmeteo\b/.test(t)) return null;
  if (/terni volley/.test(t)) return "terni";
  const provTerni = /terni|narni|orvieto|amelia|acquasparta|clt\b|san gemini|sangemini|bosico|marmore|stroncone|montecastrilli|guardea/.test(t);
  const provPerugia = /perugia|foligno|assisi|gubbio|spoleto|umbertide|marsciano|bastia|spello|trevi|deruta|todi|città di castello|citta di castello|gualdo|cascia|norcia|magione|corciano|altotevere|castiglione del lago/.test(t);
  if (origine === "terni" && provTerni && !/superlega|serie a[123]?\b|lega volley|vnl/.test(t)) return "terni";
  if (origine === "perugia" && provPerugia && !/superlega|serie a[123]?\b|lega volley|vnl/.test(t)) return "perugia";
  if (/superlega|serie a\b|serie a[123]|\ba[123][mf]?\b|altotevere|sarroch|san giustino|sirio perugia|offanengo|lega volley|serie b1|serie b2|serie b\b|b maschile|b femminile|vnl|champions league|cev|coppa italia/.test(t)) return "nazionali";
  if (/serie c|serie d|\bunder ?1?[0-9]\b|\bu1[0-9]\b|fipav umbria|regionale|regionali|trofeo delle regioni|prima divisione|coppa umbria|giovanile|giovanili/.test(t)) return "regionali";
  if (/terni|narni|orvieto|amelia|acquasparta|clt\b|san gemini|sangemini|bosico|marmore|stroncone|montecastrilli|guardea/.test(t)) return "terni";
  if (/perugia|foligno|assisi|gubbio|spoleto|umbertide|marsciano|bastia|spello|trevi|deruta|todi|città di castello|citta di castello|gualdo|cascia|norcia|magione|corciano|altotevere|castiglione del lago/.test(t)) return "perugia";
  return origine;
}

// "Il Punto di PallaVolleyAmo": commenti firmati su notizie dal web, un paio al giorno dal lunedi al giovedi.
// Ogni voce ha una data di uscita: la pagina mostra solo quelle gia' uscite.
function puntiRecenti() {
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const limite = new Date(Date.now() - 21 * 86400000).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  return (puntoPvaData.punti || [])
    .filter((v) => v.data <= oggi && v.data >= limite)
    .sort((a, b) => (a.data < b.data ? 1 : -1));
}
function haPuntiRecenti() { return puntiRecenti().length > 0; }

function IlPunto({ slug, tutti }) {
  const voci = tutti
    ? puntiRecenti().slice(0, 16)
    : puntiRecenti().filter((v) => v.pagina === slug).slice(0, 4);
  if (!voci.length) return null;
  const giorno = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  return (
    <section className="punto" aria-label="Il Punto di PallaVolleyAmo">
      <div className="punto__testa">
        <img src="/logo-pva-512.png" alt="" className="punto__logo" width="52" height="52" />
        <div>
          <div className="punto__marchio">Il Punto <span>di PallaVolleyAmo</span></div>
          <div className="punto__sotto">Il commento della redazione sulle notizie della settimana</div>
        </div>
      </div>
      <div className="punto__lista">
        {voci.map((v) => (
          <article key={v.id} className={"punto__card" + (v.foto ? " punto__card--foto" : "")}>
            {v.foto && (
              <img src={v.foto} alt={v.titolo} className="punto__foto" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} />
            )}
            <div className="punto__corpo">
            <div className="punto__meta">
              {v.categoria && <span className="punto__chip">{v.categoria}</span>}
              {v.squadra && <span className="punto__chip punto__chip--squadra">★ {v.squadra}</span>}
              <span className="punto__data">{giorno(v.data)}</span>
            </div>
            <h3 className="punto__titolo">{v.titolo}</h3>
            <p className="punto__testo">{v.commento}</p>
            <div className="punto__piede">
              <span className="punto__firma">— PallaVolleyAmo</span>
            </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

const FILTRI_NOTIZIE = [
  { slug: "regionali", nome: "Umbria" },
  { slug: "terni", nome: "Provincia di Terni" },
  { slug: "perugia", nome: "Provincia di Perugia" },
  { slug: "nazionali", nome: "Campionati nazionali" },
  { slug: "nazionale", nome: "Nazionali azzurre" },
];

function FiltriNotizie({ attiva }) {
  return (
    <div className="filtri-notizie" role="tablist" aria-label="Scegli le notizie">
      {FILTRI_NOTIZIE.map((f) => (
        <a
          key={f.slug}
          href={"/" + f.slug}
          role="tab"
          aria-selected={f.slug === attiva}
          className={"filter-btn" + (f.slug === attiva ? " filter-btn--active" : "")}
        >
          {f.nome}
        </a>
      ))}
    </div>
  );
}

function IlPuntoPage() {
  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Il Punto di PallaVolleyAmo</h2>
        <IlPunto tutti />
        {!haPuntiRecenti() && <p className="state">Nessun commento in questi giorni. Il prossimo esce lunedì.</p>}
      </section>
    </main>
  );
}

function SectionPage({ slug, subscribed }) {
  const section = SECTIONS[slug];
  const [modalArticolo, setModalArticolo] = useState(null);
  const articoliProv = (articoliSocietaData.articoli || [])
    .filter(a => a.provincia === slug || a.provincia === "entrambe")
    .map(a => ({
      id: `articolo-${a.id}`,
      title: a.titolo,
      excerpt: a.testo?.slice(0, 150) + "...",
      createdTime: a.data,
      image: a.foto || null,
      permalink: null,
      source: a.societa,
      _isArticolo: true,
      _articolo: a,
    }));

  const fbProv = (facebookNewsData.posts || [])
    .filter(p => p.sezione === slug)
    .map(p => ({
      id: `fb-${p.id}`,
      title: p.title,
      excerpt: p.excerpt,
      createdTime: p.createdTime,
      image: p.image || null,
      permalink: null,
      source: "PallaVolleyAmo",
      _isArticolo: true,
      _articolo: {
        id: p.id,
        titolo: p.title,
        testo: p.testo || p.excerpt || "",
        foto: p.image || null,
        societa: "PallaVolleyAmo",
        data: formatDate(p.createdTime),
      },
    }));

  // Le notizie delle fonti arrivano mescolate: le rimettiamo ciascuna nella sua sezione
  const pool = slug === "nazionale"
    ? (nazionaleData.posts || [])
    : [
        ...(terniData.posts || []).map((p) => [p, "terni"]),
        ...(perugiaData.posts || []).map((p) => [p, "perugia"]),
        ...(regionaliData.posts || []).map((p) => [p, "regionali"]),
        ...(nazionaliData.posts || []).map((p) => [p, "nazionali"]),
      ].filter(([p, o]) => sezioneDellaNotizia(p, o) === slug).map(([p]) => p);
  const visti = new Set();
  const dellaSezione = pool.filter((p) => {
    const k = (p.permalink || "") + "|" + (p.title || "").trim().toLowerCase();
    if (visti.has(k)) return false;
    visti.add(k);
    return true;
  });

  const allPosts = [...dellaSezione, ...articoliProv, ...fbProv].sort(
    (a, b) => parseDate(b) - parseDate(a)
  );

  const featured = null;
  const posts = allPosts.slice(0, MAX_NEWS_PER_SECTION * 4);

  return (
    <main>
      {modalArticolo && (
        <div className="modal-overlay" onClick={() => setModalArticolo(null)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setModalArticolo(null)}>✕</button>
            {modalArticolo.foto && <img src={modalArticolo.foto} alt={modalArticolo.titolo} className="modal-foto" />}
            <h2 className="modal-titolo">{modalArticolo.titolo}</h2>
            <p className="modal-societa">Fonte: {modalArticolo.societa}{modalArticolo.autore && modalArticolo.autore !== modalArticolo.societa ? ` · a cura di ${modalArticolo.autore}` : ""} — {modalArticolo.data}</p>
            <p className="modal-testo">{modalArticolo.testo}</p>
          </div>
        </div>
      )}
      <section className="section">
        <h2 className="feed-heading">Notizie</h2>
        <FiltriNotizie attiva={slug} />
        <form
          onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.target).get("q"); navigateTo("cerca?q=" + encodeURIComponent(String(v || "").trim())); }}
          style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", margin: "0.2rem 0 1.2rem" }}
        >
          <input name="q" type="search" placeholder="Cerca nelle notizie: squadra, società, giocatore…" aria-label="Cerca nelle notizie"
            style={{ flex: "1 1 240px", maxWidth: "460px", padding: "0.65rem 0.9rem", borderRadius: "8px", border: "1px solid var(--border)", background: "transparent", color: "var(--text)", fontSize: "0.95rem" }} />
          <button type="submit" className="filter-btn filter-btn--active">Cerca</button>
        </form>
        <IlPunto slug={slug} />
        {posts.length === 0 && <p className="state">Nessuna notizia disponibile al momento.</p>}
        {featured && (
  <FeaturedPost 
    post={featured} 
    subscribed={subscribed}
    onOpen={featured._isArticolo ? () => setModalArticolo(featured._articolo) : undefined}
  />
)}
       <div className="grid grid--elenco">
          {posts.map((post, i) => (
            post._isArticolo 
              ? <ArticoloCard key={slug + "-" + i + "-" + post.id} articolo={post._articolo} onOpen={setModalArticolo} />
              : <PostCard key={slug + "-" + i + "-" + (post.id || post.permalink || "")} post={post} subscribed={subscribed} />
          ))}
        </div>
      </section>
    </main>
  );
}

function giornataNumber(giornata) {
  const match = (giornata || "").match(/\d+/);
  return match ? parseInt(match[0], 10) : 9999;
}

function MatchRow({ match }) {
  const [open, setOpen] = useState(false);
  const disputata = match.status === "disputata";

  return (
    <div className={`match ${open ? "match--open" : ""}`} onClick={() => setOpen(!open)}>
      <div className="match__teams">
        <span className="match__team">{match.home}</span>
        <span className={`match__score ${disputata ? "" : "match__score--pending"}`}>
          {match.score}
        </span>
        <span className="match__team">{match.away}</span>
      </div>
      {disputata && <div style={{ textAlign: "center" }}><ParzialiSet parziali={parzialiPerGara(match.competition, match.home, match.away)} /></div>}
      {open && (
        <div className="match__detail">
          {match.data && <span>Quando: {match.data}</span>}
          <span>Campionato: {match.competition}</span>
          <span>Giornata: {match.giornata}</span>
          <span>Stato: {disputata ? "Disputata" : "Da disputare"}</span>
        </div>
      )}
    </div>
  );
}

const COMPETITION_PRIORITY = [
  "superlega",
  "serie a3",
  "serie c maschile",
  "serie c femminile",
  "serie d maschile",
  "serie d femminile",
  "1 divisione",
  "2 divisione",
];

function competitionScore(name) {
  const lower = name.toLowerCase();
  for (let i = 0; i < COMPETITION_PRIORITY.length; i++) {
    if (lower.includes(COMPETITION_PRIORITY[i])) return i;
  }
  return COMPETITION_PRIORITY.length;
}

// Estrae la "categoria principale" da un nome di campionato completo,
// togliendo i suffissi come "Girone A", "Play Off Semifinale 1", ecc.
// Es: "Serie C Maschile Play Off Quarti 1" -> "Serie C Maschile"
function getMacroCategory(name) {
  return name
    .replace(/\bgirone\b.*$/i, "")
    .replace(/\bplay\s*-?\s*off\b.*$/i, "")
    .replace(/\bplay\s*-?\s*out\b.*$/i, "")
    .replace(/\bfinale\b.*$/i, "")
    .replace(/\bfinali\b.*$/i, "")
    .replace(/\bsemifinal[ei]\b.*$/i, "")
    .replace(/\bquarti\b.*$/i, "")
    .replace(/\bottavi\b.*$/i, "")
    .replace(/\b\d+\^?\s*di finale\b.*$/i, "")
    .replace(/\belite\b.*$/i, "")
    .replace(/\bgold\b.*$/i, "")
    .replace(/\bsilver\b.*$/i, "")
    .replace(/\b3x3\b.*$/i, "")
    .trim();
}

function isAllowedCategory(name) {
  const lower = (name || "").toLowerCase();
  const allowed = ["superlega", "serie a3", "serie c", "serie d", "1 divisione", "prima divisione", "2 divisione", "seconda divisione", "1° divisione", "2° divisione"];
  return allowed.some(k => lower.includes(k));
}
function CampionatiHero({ titolo, sfondo }) {
  return (
    <div className="campionati-hero" style={sfondo ? { "--hero-bg": `url('${sfondo}')` } : {}}>
      <div className="campionati-hero__overlay">
        <h2 className="campionati-hero__titolo">{titolo}</h2>
        <p className="campionati-hero__sub">Campionati FIPAV Umbria · Aggiornamento automatico</p>
      </div>
    </div>
  );
}


function DiretteLivePage() {
  const dirette = diretteData.dirette || [];

  // Estrai l'ID video da un URL Facebook
  function getFbVideoId(url) {
    const match = url.match(/videos\/([0-9]+)/) || url.match(/v=([0-9]+)/);
    return match ? match[1] : null;
  }

  // Estrai l'ID video da un URL YouTube (watch?v=, youtu.be/, /live/, /embed/)
  function getYtVideoId(url) {
    const m = (url || "").match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|embed\/|shorts\/))([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  return (
    <main>
      {/* Hero */}
      <div className="dirette-hero">
        <div className="dirette-hero__pulse" />
        <div className="dirette-hero__content">
          <span className="dirette-hero__live">LIVE</span>
          <h2 className="dirette-hero__titolo">Dirette Live</h2>
          <p className="dirette-hero__sub">Segui le partite in diretta streaming dalle società umbre</p>
        </div>
      </div>

      <section className="section">
        {dirette.length === 0 ? (
          <div className="dirette-empty">
            <h3 className="dirette-empty__titolo">Nessuna diretta in corso</h3>
            <p className="dirette-empty__testo">
              Le dirette appaiono qui automaticamente quando una società trasmette una partita.
              Le società possono inviare il link della diretta a{" "}
              <a href="mailto:pallavolleyamo@libero.it" style={{ color: "var(--gold)" }}>
                pallavolleyamo@libero.it
              </a>
            </p>
          </div>
        ) : (
          <div className="dirette-grid">
            {dirette.map((d, i) => (
              <div key={i} className="diretta-card">
                <div className="diretta-card__header">
                  <span className="diretta-card__live-badge">LIVE</span>
                  <span className="diretta-card__societa">{d.societa}</span>
                </div>
                <div className="diretta-card__partita">
                  <span className="diretta-card__squadra">{d.casa}</span>
                  <span className="diretta-card__vs">VS</span>
                  <span className="diretta-card__squadra">{d.ospite}</span>
                </div>
                <p className="diretta-card__info">{d.categoria} · {d.ora}</p>

                {/* Player Facebook embedded */}
                <div className="diretta-card__player">
                  <iframe
                    src={getYtVideoId(d.url)
                      ? `https://www.youtube.com/embed/${getYtVideoId(d.url)}?autoplay=0&rel=0`
                      : `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(d.url)}&show_text=false&width=560&appId=`}
                    width="100%"
                    height="315"
                    style={{ border: "none", overflow: "hidden" }}
                    scrolling="no"
                    frameBorder="0"
                    allowFullScreen
                    allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                    title={`${d.casa} vs ${d.ospite}`}
                  />
                </div>

                {d.url.includes("youtube") || d.url.includes("youtu.be") ? (
  <a href={d.url} target="_blank" rel="noreferrer" className="diretta-card__btn-yt">
    ▶ Guarda su YouTube
  </a>
) : (
  <a href={d.url} target="_blank" rel="noreferrer" className="diretta-card__btn-fb">
    f Guarda la diretta su Facebook
  </a>
)}
              </div>
            ))}
          </div>
        )}

        {/* Istruzioni per le società */}
        <div className="dirette-info">
          <h3 className="dirette-info__titolo">Come trasmettere la tua partita</h3>
          <ol className="dirette-info__lista">
            <li>Avvia una diretta Facebook dalla pagina della tua società</li>
            <li>Copia il link della diretta</li>
            <li>Invialo a <a href="mailto:pallavolleyamo@libero.it" style={{ color: "var(--gold)" }}>pallavolleyamo@libero.it</a> con il nome delle squadre e la categoria</li>
            <li>La diretta appare su PallaVolleyAmo entro pochi minuti</li>
          </ol>
        </div>
      </section>
    </main>
  );
}

function RisultatiPage() {
  const urlCat = "";
  const matches = [...(risultatiData.matches || []), ...(risultatiNazionali.matches || [])].filter((m) => isAllowedCategory(m.competition));

  const byMacro = {};
  matches.forEach((m) => {
    const macro = getMacroCategory(m.competition) || m.competition;
    byMacro[macro] = byMacro[macro] || {};
    byMacro[macro][m.competition] = byMacro[macro][m.competition] || {};
    byMacro[macro][m.competition][m.giornata] = byMacro[macro][m.competition][m.giornata] || [];
    byMacro[macro][m.competition][m.giornata].push(m);
  });

  const macroCategories = Object.keys(byMacro).sort(
    (a, b) => competitionScore(a) - competitionScore(b)
  );

  const [selMacro, setSelMacro] = useState(urlCat);
  const [selComp, setSelComp] = useState("");
  const [selGiornata, setSelGiornata] = useState("");

 const compNames = selMacro && byMacro[selMacro] ? Object.keys(byMacro[selMacro]) : [];
  const giornate = selMacro && selComp && byMacro[selMacro] && byMacro[selMacro][selComp]
  ? Object.keys(byMacro[selMacro][selComp]).sort((a, b) => giornataNumber(a) - giornataNumber(b))
  : [];
  const matchesToShow = selMacro && selComp && selGiornata && byMacro[selMacro] && byMacro[selMacro][selComp]
  ? byMacro[selMacro][selComp][selGiornata]
  : null;

  useEffect(() => {
    setSelComp("");
    setSelGiornata("");
    if (selMacro && byMacro[selMacro]) {
      const comps = Object.keys(byMacro[selMacro]);
      if (comps.length === 1) setSelComp(comps[0]);
    }
  }, [selMacro]);

  useEffect(() => {
    setSelGiornata("");
    if (selMacro && selComp) {
      const gs = Object.keys(byMacro[selMacro][selComp]).sort((a, b) => giornataNumber(a) - giornataNumber(b));
      // apre l'ultima giornata che ha almeno una partita giocata; se non ce n'è, l'ultima
      const giocate = gs.filter((g) => byMacro[selMacro][selComp][g].some((m) => m.status === "disputata"));
      if (gs.length > 0) setSelGiornata(giocate.length > 0 ? giocate[giocate.length - 1] : gs[gs.length - 1]);
    }
  }, [selComp]);

  return (
    <main>
      <CampionatiHero titolo="Risultati" sfondo="/sfondo.jpg" />
      <section className="section">

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1.25rem" }}>
          <select className="all2-select" style={{ flex: 1, minWidth: "160px" }}
            value={selMacro} onChange={(e) => setSelMacro(e.target.value)}>
            <option value="">-- Categoria --</option>
            {macroCategories.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>

          <select className="all2-select" style={{ flex: 1, minWidth: "160px" }}
            value={selComp} onChange={(e) => setSelComp(e.target.value)}
            disabled={!selMacro || compNames.length <= 1}>
            <option value="">-- Girone/Fase --</option>
            {compNames.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>

          <select className="all2-select" style={{ flex: 1, minWidth: "130px" }}
            value={selGiornata} onChange={(e) => setSelGiornata(e.target.value)}
            disabled={!selComp}>
            <option value="">-- Giornata --</option>
            {giornate.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>

        {matchesToShow && (
          <div className="competition-block">
            {matchesToShow.map((m) => (
              <MatchRow key={m.id} match={m} />
            ))}
          </div>
        )}

        {selMacro && selComp && selGiornata && !matchesToShow && (
          <p className="state">Nessuna partita trovata.</p>
        )}
      </section>
    </main>
  );
}

function CalendarioPage() {
  const allMatches = [...(risultatiData.matches || []), ...(risultatiNazionali.matches || [])];
  const matches = allMatches.filter((m) => m.status !== "disputata");

  const byMacro = {};
  matches.forEach((m) => {
    const macro = getMacroCategory(m.competition) || m.competition;
    byMacro[macro] = byMacro[macro] || {};
    byMacro[macro][m.competition] = byMacro[macro][m.competition] || {};
    byMacro[macro][m.competition][m.giornata] = byMacro[macro][m.competition][m.giornata] || [];
    byMacro[macro][m.competition][m.giornata].push(m);
  });

  const macroCategories = Object.keys(byMacro).sort(
    (a, b) => competitionScore(a) - competitionScore(b)
  );

  const [selectedMacro, setSelectedMacro] = useState(null);
  const [selectedComp, setSelectedComp] = useState(null);

  const compNames = selectedMacro ? Object.keys(byMacro[selectedMacro]) : [];

  function pickMacro(macro) {
    setSelectedMacro(macro);
    if (macro) {
      const comps = Object.keys(byMacro[macro]);
      setSelectedComp(comps.length === 1 ? comps[0] : null);
    } else {
      setSelectedComp(null);
    }
  }

  return (
    <main>
      <CampionatiHero titolo="Calendario" />
      <section className="section">

        {macroCategories.length === 0 && (
          <p className="state">Nessuna partita in programma trovata al momento.</p>
        )}

        {(selectedMacro || selectedComp) && (
          <div className="results-breadcrumb">
            <button className="results-back" onClick={() => pickMacro(null)}>
              &larr; Tutti i campionati
            </button>
            {selectedMacro && <span> / {selectedMacro}</span>}
            {selectedComp && selectedComp !== selectedMacro && <span> / {selectedComp}</span>}
          </div>
        )}

        {!selectedMacro && (
          <div className="category-tabs">
            {macroCategories.map((macro) => (
              <button key={macro} className="category-tab" onClick={() => pickMacro(macro)}>
                {macro}
              </button>
            ))}
          </div>
        )}

        {selectedMacro && !selectedComp && (
          <div className="category-tabs">
            {compNames.map((comp) => (
              <button key={comp} className="category-tab" onClick={() => setSelectedComp(comp)}>
                {comp}
              </button>
            ))}
          </div>
        )}

       {selectedMacro && selectedComp && (
  <div className="competition-block">
    {Object.keys(byMacro[selectedMacro][selectedComp])
      .sort((a, b) => giornataNumber(a) - giornataNumber(b))
      .map((g) => (
        <div key={g}>
          <p className="giornata-heading">{g}</p>
          {byMacro[selectedMacro][selectedComp][g].map((m) => (
            <MatchRow key={m.id} match={m} />
          ))}
        </div>
      ))}
  </div>
)}
</section>
    </main>
  );
}

function CoachCard({ coach }) {
  return (
    <div className="coach-card">
      {coach.photo ? (
        <img className="coach-card__photo" src={coach.photo} alt={coach.name} />
      ) : (
        <div className="coach-card__photo coach-card__photo--placeholder"><img src="/logo-pva.svg" alt="" style={{ width: "55%" }} /></div>
      )}
      <div className="coach-card__body">
        <h3 className="coach-card__name">{coach.name}</h3>
        <p className="coach-card__team">{coach.team}{coach.category ? ` · ${coach.category}` : ""}</p>
        {coach.bio && <p className="coach-card__bio">{coach.bio}</p>}
      </div>
    </div>
  );
}

function AllenatoriPage() {
  const coaches = allenatoriData.coaches || [];
  const [selected, setSelected] = useState(null);
  const [showNews, setShowNews] = useState(false);
  const [news, setNews] = useState([]);
  const [loadingNews, setLoadingNews] = useState(false);

  const coach = coaches.find((c) => c.id === selected);

  useEffect(() => {
  if (!coach || !showNews) { setNews([]); return; }
  const coachNews = (coachNewsData.news || {})[coach.id] || [];
  setNews([...coachNews].sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate)).map(n => ({
    title: n.title,
    link: n.link,
    pubDate: n.pubDate,
  })));
}, [selected, showNews]);

  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Allenatori in vista</h2>

        {coaches.length === 0 && (
          <p className="state">Nessun allenatore inserito al momento.</p>
        )}

        {/* Vista elenco */}
        {!selected && (
          <ul className="coach-list">
            {coaches.map((c) => (
              <li key={c.id} className="coach-list__item">
                <div className="coach-list__info">
                  <span className="coach-list__name">{c.name}</span>
                  <span className="coach-list__meta">{c.team}{c.category ? ` · ${c.category}` : ""}</span>
                </div>
                <div className="coach-list__actions">
                  <button className="coach-list__btn" onClick={() => { setSelected(c.id); setShowNews(false); }}>
                    Curriculum
                  </button>
                  <button className="coach-list__btn coach-list__btn--news" onClick={() => { setSelected(c.id); setShowNews(true); }}>
                    Notizie
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* Vista curriculum + news */}
        {coach && (
          <div className="coach-detail">
            <button className="coach-detail__back" onClick={() => { setSelected(null); setShowNews(false); }}>
              ← Torna all'elenco
            </button>

            <div className="coach-detail__header">
              {coach.photo ? (
                <img className="coach-detail__photo" src={coach.photo} alt={coach.name} />
              ) : (
                <div className="coach-detail__photo coach-detail__photo--placeholder"><img src="/logo-pva.svg" alt="" style={{ width: "55%" }} /></div>
              )}
              <div>
                <h3 className="coach-detail__name">{coach.name}</h3>
                <p className="coach-detail__team">{coach.team}{coach.category ? ` · ${coach.category}` : ""}</p>
                <div className="coach-detail__tabs">
                  <button
                    className={`coach-detail__tab ${!showNews ? "coach-detail__tab--active" : ""}`}
                    onClick={() => setShowNews(false)}
                  >Curriculum</button>
                  <button
                    className={`coach-detail__tab ${showNews ? "coach-detail__tab--active" : ""}`}
                    onClick={() => setShowNews(true)}
                  >Notizie</button>
                </div>
              </div>
            </div>

            {!showNews && coach.bio && <p className="coach-detail__bio">{coach.bio}</p>}

            {showNews && (
              <div className="coach-news">
                {loadingNews && <p className="state" style={{fontSize:"0.82rem"}}>Caricamento notizie...</p>}
                {!loadingNews && news.length === 0 && (
                  <p className="state" style={{fontSize:"0.82rem"}}>Nessuna notizia trovata.</p>
                )}
                <ul className="coach-news__list">
                  {news.map((n, i) => (
                    <li key={i} className="coach-news__item">
                      <a href={n.link} target="_blank" rel="noreferrer" className="coach-news__link">
                        {n.title}
                      </a>
                      {n.pubDate && <span className="coach-news__date">{formatDate(n.pubDate)}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

function encodeFormData(data) {
  return Object.keys(data)
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(data[key])}`)
    .join("&");
}

function Allenatori2Page() {
  const elenco = (allenatoriData.coaches || []).map((c) => ({
    id: c.id,
    nome: c.name,
    squadra: c.team,
    categoria: c.category,
    foto: c.photo,
    bio: c.bio,
  }));

  const [selectedId, setSelectedId] = useState("");
  const [news, setNews] = useState([]);
  const [loadingNews, setLoadingNews] = useState(false);

  const coach = elenco.find((c) => c.id === selectedId);

 useEffect(() => {
  if (!coach) { setNews([]); return; }
  const coachNews = (coachNewsData.news || {})[coach.id] || [];
  setNews(coachNews.map(n => ({
    title: n.title,
    link: n.link,
    pubDate: n.pubDate,
  })));
}, [selectedId]);

  const iniziali = (n) => (n || "").trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
  function scegli(id) {
    setSelectedId(id === selectedId ? "" : id);
    setTimeout(() => { const el = document.getElementById("coach-scelto"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 50);
  }

  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Allenatori umbri</h2>
        <p className="page-intro" style={{ color: "var(--text-dim)", maxWidth: "640px", marginTop: "-0.8rem" }}>
          Allenatori umbri o legati all'Umbria, dalla Nazionale alle squadre di casa nostra. Tocca un nome per la sua storia e le ultime notizie.
        </p>

        <div className="coach-griglia">
          {elenco.map((c) => (
            <button key={c.id} type="button" className={"coach-voce" + (c.id === selectedId ? " is-on" : "")} onClick={() => scegli(c.id)}>
              {c.foto ? <img className="coach-voce__foto" src={c.foto} alt="" loading="lazy" /> : <span className="coach-voce__foto coach-voce__foto--sigla">{iniziali(c.nome)}</span>}
              <span className="coach-voce__testo">
                <span className="coach-voce__nome">{c.nome}</span>
                <span className="coach-voce__squadra">{c.squadra}</span>
              </span>
            </button>
          ))}
        </div>

        {coach && (
          <div id="coach-scelto" className="coach-detail" style={{ marginTop: "1.5rem", scrollMarginTop: "1rem" }}>
            <div className="coach-detail__header">
              {coach.foto ? (
                <img className="coach-detail__photo" src={coach.foto} alt={coach.nome} />
              ) : (
                <div className="coach-detail__photo coach-detail__photo--placeholder">{iniziali(coach.nome)}</div>
              )}
              <div>
                <h3 className="coach-detail__name">{coach.nome}</h3>
                <p className="coach-detail__team">{coach.squadra}{coach.categoria ? " · " + coach.categoria : ""}</p>
              </div>
            </div>

            {coach.bio && <p className="coach-detail__bio">{coach.bio}</p>}

            <div className="coach-news" style={{ marginTop: "1rem" }}>
              <h4 className="coach-news__title">Ultime notizie su {coach.nome}</h4>
              {loadingNews && <p className="state" style={{fontSize:"0.82rem"}}>Caricamento...</p>}
              {!loadingNews && news.length === 0 && (
                <p className="state" style={{fontSize:"0.82rem"}}>Nessuna notizia trovata.</p>
              )}
              <ul className="coach-news__list">
                {news.map((n, i) => (
                  <li key={i} className="coach-news__item">
                    <a href={n.link} target="_blank" rel="noreferrer" className="coach-news__link">{n.title}</a>
                    {n.pubDate && <span className="coach-news__date">{formatDate(n.pubDate)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

function ArtArchivio({ articoli, onApri, categorieBadge }) {
  const [aperto, setAperto] = useState(false);
  return (
    <div className="art-elenco">
      <button className="art-elenco__header" onClick={() => setAperto(a => !a)}>
        <span>Archivio precedente ({articoli.length} articoli)</span>
        <span style={{ fontSize: "0.85rem", transition: "transform 0.2s", display: "inline-block", transform: aperto ? "rotate(180deg)" : "rotate(0deg)" }}>▼</span>
      </button>
      {aperto && articoli.map(a => (
        <div key={a.id} className="art-elenco__row" onClick={() => onApri(a.id)}>
          <span className="art-card__badge"
            style={{ background: (categorieBadge[a.categoria] || "#888") + "22",
                     color: categorieBadge[a.categoria] || "#888",
                     border: `1px solid ${(categorieBadge[a.categoria] || "#888")}55`,
                     flexShrink: 0 }}>
            {a.categoria}
          </span>
          <div className="art-elenco__info">
            <span className="art-elenco__titolo-art">{a.titolo}</span>
            <span className="art-elenco__meta">{a.societa} · {a.data}</span>
          </div>
          <span className="art-elenco__arrow">→</span>
        </div>
      ))}
    </div>
  );
}


// Vecchio indirizzo "Articoli Società": porta alle notizie
function VaiAlleNotizie() {
  useEffect(() => { navigateTo("regionali"); }, []);
  return <main><p className="state">Ti porto alle notizie…</p></main>;
}

// Le societa' scrivono qui: l'articolo arriva alla redazione (pagina riservata Modera) e, con un clic, va nelle notizie di Terni / Perugia
function InviaArticoloPage({ subscribed }) {
  const vuoto = { societa: "", autore: "", categoria: "", titolo: "", testo: "" };
  const [form, setForm] = useState(vuoto);
  const [foto, setFoto] = useState("");
  const [status, setStatus] = useState("idle");
  const [errore, setErrore] = useState("");
  const [consensoArt, setConsensoArt] = useState(false);

  function scegliFoto(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setErrore("");
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1200 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      setFoto(c.toDataURL("image/jpeg", 0.78));
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { setErrore("Non riesco a leggere questa foto. Prova con una JPG."); URL.revokeObjectURL(url); };
    img.src = url;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!consensoArt) return;
    setStatus("sending"); setErrore("");
    try {
      const r = await fetch("/api/invia-articolo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, foto, sito: "" }) });
      let j = {};
      try { j = await r.json(); } catch (x) {}
      if (!r.ok) throw new Error(j.errore || "Invio non riuscito, riprova");
      // avviso via email alla redazione (non blocca l'invio)
      fetch("https://formspree.io/f/xqerqbbz", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ ...form, foto: foto ? "con foto" : "senza foto" }) }).catch(() => {});
      setStatus("done"); setForm(vuoto); setFoto("");
    } catch (x) {
      setErrore(x.message); setStatus("error");
    }
  }

  return (
    <main>
      <div className="art-hero">
        <div className="art-hero__content">
          <p className="art-hero__label">Spazio alle società</p>
          <h2 className="art-hero__titolo">Invia il tuo articolo</h2>
          <p className="art-hero__sub">Comunicati, eventi e risultati: la redazione li pubblica nelle notizie di Terni e Perugia</p>
        </div>
      </div>
      <section className="section">
        <div className="art-info-box">
          <h3 className="art-info-box__titolo">Come funziona</h3>
          <p className="art-info-box__testo">
            Scrivi il tuo comunicato, evento o notizia e, se vuoi, aggiungi una foto. La redazione lo legge e lo pubblica
            direttamente nelle notizie di Terni o Perugia. Il contenuto deve riguardare la pallavolo umbra.
          </p>
        </div>
        {!subscribed ? (
          <div className="commenti-locked" style={{ marginTop: "1rem" }}>
            <p>Per inviare un articolo devi essere iscritto al sito.</p>
            <a href="/iscrizione" className="sponsor-cta" style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}>Iscriviti ora →</a>
          </div>
        ) : status === "done" ? (
          <p className="state" style={{ color: "var(--gold)", marginTop: "1rem" }}>
            Articolo inviato! La redazione lo leggerà e lo pubblicherà nelle notizie al più presto.
          </p>
        ) : (
          <form onSubmit={handleSubmit} style={{ marginTop: "1rem" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxWidth: "560px" }}>
              <input className="coach-ai-input" type="text" placeholder="Nome della società sportiva" value={form.societa} maxLength={80}
                onChange={e => setForm({ ...form, societa: e.target.value })} required />
              <input className="coach-ai-input" type="text" placeholder="Nome e cognome autore" value={form.autore} maxLength={80}
                onChange={e => setForm({ ...form, autore: e.target.value })} required />
              <select className="all2-select" value={form.categoria} onChange={e => setForm({ ...form, categoria: e.target.value })} required>
                <option value="">-- Tipo di contenuto --</option>
                <option value="Comunicato">Comunicato</option>
                <option value="Evento">Evento</option>
                <option value="Risultato">Risultato commentato</option>
                <option value="Mercato">Mercato</option>
                <option value="Altro">Altro</option>
              </select>
              <input className="coach-ai-input" type="text" placeholder="Titolo dell'articolo" value={form.titolo} maxLength={200}
                onChange={e => setForm({ ...form, titolo: e.target.value })} required />
              <textarea className="redazione-textarea" rows={8} placeholder="Testo dell'articolo (minimo 100 caratteri)..." value={form.testo} minLength={100}
                onChange={e => setForm({ ...form, testo: e.target.value })} required />
              <div>
                <label style={{ display: "block", fontSize: "0.85rem", marginBottom: "0.3rem" }}>Foto (facoltativa, formato JPG o PNG)</label>
                <input type="file" accept="image/*" onChange={scegliFoto} style={{ fontSize: "0.9rem" }} />
                {foto && (
                  <div style={{ marginTop: "0.6rem" }}>
                    <img src={foto} alt="Anteprima" style={{ maxWidth: "240px", width: "100%", borderRadius: "8px", display: "block" }} />
                    <button type="button" className="filter-btn" style={{ marginTop: "0.4rem" }} onClick={() => setFoto("")}>Togli la foto</button>
                  </div>
                )}
              </div>
              <label style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem", fontSize: "0.78rem", cursor: "pointer" }}>
                <input type="checkbox" checked={consensoArt} onChange={(e) => setConsensoArt(e.target.checked)} required style={{ marginTop: "0.2rem" }} />
                <span>Accetto il trattamento dei miei dati secondo la <a href="/privacy" style={{ color: "var(--gold)" }}>Privacy Policy</a></span>
              </label>
              <button type="submit" className="coach-ai-btn" style={{ alignSelf: "flex-start" }} disabled={status === "sending" || !consensoArt}>
                {status === "sending" ? "Invio..." : "Invia articolo"}
              </button>
              {errore && <p className="state" style={{ textAlign: "left", fontWeight: 700 }}>{errore}</p>}
              <p style={{ fontSize: "0.7rem", color: "var(--text-dim)" }}>
                La redazione si riserva il diritto di modificare o non pubblicare i contenuti non conformi alle linee editoriali del sito.
              </p>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}


function RedazionePage() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function elabora() {
    if (!input.trim()) return;
    setLoading(true);
    setError("");
    setOutput("");

    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5-20251001",
          max_tokens: 1024,
          messages: [
            {
              role: "user",
              content: `Sei un giornalista sportivo specializzato in pallavolo italiana. 
Prendi queste note grezze su una partita o evento di pallavolo e trasformale in un breve articolo giornalistico in italiano, 
stile Gazzetta dello Sport. Massimo 200 parole. Usa un tono entusiasta e tecnico. 
Non inventare dettagli che non ci sono nelle note.

Note del redattore:
${input}

Scrivi solo l'articolo, senza titolo e senza commenti aggiuntivi.`,
            },
          ],
        }),
      });

      const data = await response.json();
      if (data.content && data.content[0]) {
        setOutput(data.content[0].text);
      } else {
        setError("Risposta non valida dall'AI.");
      }
    } catch (e) {
      setError("Errore di connessione. Riprova.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Redazione</h2>
        <p className="state" style={{ marginBottom: "1.25rem", fontSize: "0.85rem" }}>
          Scrivi le tue note sulla partita e l'AI le trasforma in un articolo giornalistico.
        </p>

        <div className="redazione-layout">
          <div className="redazione-col">
            <label className="redazione-label">Le tue note</label>
            <textarea
              className="redazione-textarea"
              placeholder="Es. Narni batte Terni 3-1. Bella rimonta nel 4° set dopo essere stati sotto 10-18. MVP Colarieti con 22 punti..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows={8}
            />
            <button
              className="redazione-btn"
              onClick={elabora}
              disabled={loading || !input.trim()}
            >
              {loading ? "Elaborazione in corso..." : "Elabora con AI"}
            </button>
          </div>

          <div className="redazione-col">
            <label className="redazione-label">Articolo generato</label>
            {error && <p className="state" style={{ color: "red", fontSize: "0.82rem" }}>{error}</p>}
            {loading && <p className="state" style={{ fontSize: "0.82rem" }}>L'AI sta scrivendo l'articolo...</p>}
            {output && (
              <div className="redazione-output">
                <p>{output}</p>
                <button
                  className="redazione-copy"
                  onClick={() => navigator.clipboard.writeText(output)}
                >
                  Copia testo
                </button>
              </div>
            )}
            {!output && !loading && !error && (
              <div className="redazione-placeholder">
                L'articolo apparirà qui dopo l'elaborazione.
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function CampEstiviPage() {
  const [filtroRegione, setFiltroRegione] = useState("Tutti");
  const [filtroMese, setFiltroMese] = useState("Tutti");

  const camps = [
    {
      nome: "EuroCamp Volley",
      luogo: "Cesenatico (FC)",
      regione: "Emilia-Romagna",
      tipo: "Mare",
      eta: "6-18 anni",
      allenatori: ["Micelli", "Dall'Olio", "Marchesi", "Kantor", "Bonitta", "Caprara", "Guidetti", "Serniotti"],
      turni: [
        { nome: "Turno Azzurro", date: "14-20 giugno 2026" },
        { nome: "Turno Blu", date: "21-27 giugno 2026" },
        { nome: "Turno Verde", date: "28 giu - 4 lug 2026" },
        { nome: "Turno Arancio", date: "5-11 luglio 2026" },
        { nome: "Turno Rosa", date: "12-18 luglio 2026" },
        { nome: "Turno Rosso", date: "26 lug - 1 ago 2026" },
      ],
      mesi: ["Giugno", "Luglio", "Agosto"],
      sito: "https://www.eurocamp.it/summer-camp/summer-camp-volley-eurocamp/",
      desc: "Uno dei camp più storici e rinomati d'Italia. Palestra, spiaggia privata, allenamenti con grandi tecnici di Serie A. Specializzazioni per ruolo ogni giovedì.",
    },
    {
      nome: "Your Energy Volley Camp — Sestriere",
      luogo: "Sestriere (TO)",
      regione: "Piemonte",
      tipo: "Montagna",
      eta: "10-17 anni",
      allenatori: ["Matteo Antonucci", "Luciano Pedullà", "Alessandro Fei", "Yasmina Akrari"],
      turni: [
        { nome: "1° Turno", date: "14-20 giugno 2026" },
        { nome: "2° Turno", date: "21-27 giugno 2026" },
      ],
      mesi: ["Giugno"],
      sito: "https://www.legavolley.it/2026/sono-quattro-i-camp-estivi-in-programma/",
      desc: "Camp di Gas Sales Bluenergy Piacenza a 2.035m di altitudine. Tecnica, tattica e preparazione mentale con campioni di Serie A e nazionali.",
    },
    {
      nome: "Your Energy Volley Camp — Andora",
      luogo: "Andora (SV)",
      regione: "Liguria",
      tipo: "Mare",
      eta: "10-17 anni",
      allenatori: ["Alessandro Fei", "Matteo Antonucci"],
      turni: [
        { nome: "1° Turno", date: "28 giu - 4 lug 2026" },
        { nome: "2° Turno", date: "5-12 luglio 2026" },
      ],
      mesi: ["Giugno", "Luglio"],
      sito: "https://www.legavolley.it/2026/sono-quattro-i-camp-estivi-in-programma/",
      desc: "Camp sulla riviera ligure. Sport e mare, allenamenti con tecnici qualificati di Gas Sales Piacenza. Mare e pallavolo in un contesto di grande bellezza.",
    },
    {
      nome: "Summit Volley Camp",
      luogo: "Sestriere (TO)",
      regione: "Piemonte",
      tipo: "Montagna",
      eta: "Giovani atleti",
      allenatori: ["Luciano Pedullà (DT)", "Staff qualificato FIPAV"],
      turni: [
        { nome: "Più settimane disponibili", date: "Luglio 2026" },
      ],
      mesi: ["Luglio"],
      sito: "https://www.summitvolleycamp.it/",
      desc: "Il camp di pallavolo più alto d'Italia e d'Europa. Gruppi da 12-15 atleti per età e livello tecnico. 2 allenamenti giornalieri da 1h30 in palestra.",
    },
    {
      nome: "Volleyrò Summer Camp",
      luogo: "Lignano Sabbiadoro / Formia",
      regione: "Multi",
      tipo: "Mare",
      eta: "8-19 anni",
      allenatori: ["Staff Volleyrò Casal de Pazzi", "Tecnici settore giovanile nazionale"],
      turni: [
        { nome: "Camp Volley & Sport", date: "Estate 2026" },
        { nome: "Camp Alta Qualificazione", date: "Estate 2026" },
      ],
      mesi: ["Luglio", "Agosto"],
      sito: "https://www.experiencecamp.it/camp-tecnici/volleyro-summer-camp/",
      desc: "Camp del Volleyrò, club con 15 scudetti giovanili. Due formule: sport generale (8-17 anni) e alta qualificazione (13-19 anni). A Lignano e al CPO di Formia.",
    },
    {
      nome: "Da Campioni Volley Summer Camp",
      luogo: "Cesenatico (FC)",
      regione: "Emilia-Romagna",
      tipo: "Mare",
      eta: "7-17 anni",
      allenatori: ["Paola Paggi", "Darina Mifkova", "Staff Da Campioni"],
      turni: [
        { nome: "1° Turno Verde", date: "28 giu - 4 lug 2026" },
        { nome: "2° Turno Arancio", date: "5-11 luglio 2026" },
        { nome: "3° Turno Rosa", date: "12-18 luglio 2026" },
        { nome: "4° Turno Grigio", date: "19-25 luglio 2026" },
        { nome: "5° Turno Rosso", date: "26 lug - 1 ago 2026" },
      ],
      mesi: ["Giugno", "Luglio", "Agosto"],
      sito: "https://www.dacampioniasd.it/camp-volley",
      desc: "5 settimane di pallavolo a Cesenatico con campioni professionisti. Villaggio sportivo con campi indoor e beach. Gita all'Acquapark inclusa.",
    },
    {
      nome: "Eco Fun Volley Camp",
      luogo: "Florenz Open Air Resort",
      regione: "Multi",
      tipo: "Mare",
      eta: "Nati 2009-2015",
      allenatori: ["Simone Buti (medaglia olimpica)", "Fabio Fanuli (Serie A)", "Staff FIPAV"],
      turni: [
        { nome: "Estate 2026", date: "Luglio/Agosto 2026" },
      ],
      mesi: ["Luglio", "Agosto"],
      sito: "https://ecofuncamp.it/volley-camp-campo-estivo-pallavolo/",
      desc: "Camp con la medaglia olimpica Simone Buti. Pallavolo, beach volley e attività ambientali. Convenzioni per società sportive disponibili.",
    },
    {
      nome: "Volley Jam Camp",
      luogo: "Varie locations Italia",
      regione: "Multi",
      tipo: "Vario",
      eta: "Nati 1979-2010",
      allenatori: ["Grandi coaches e campioni italiani e internazionali"],
      turni: [
        { nome: "Più turni estate 2026", date: "Estate 2026" },
      ],
      mesi: ["Luglio", "Agosto"],
      sito: "https://volley.jamcamp.it/",
      desc: "Da 20 anni il camp numero 1 in Italia. Partecipanti da 20 regioni e 11 paesi stranieri. Campioni e coaches di fama internazionale presenti da sempre.",
    },
  ];

  const regioni = ["Tutti", ...new Set(camps.map(c => c.regione))].sort();
  const mesi = ["Tutti", "Giugno", "Luglio", "Agosto"];

  const campsFiltrati = camps.filter(c => {
    if (filtroRegione !== "Tutti" && c.regione !== filtroRegione) return false;
    if (filtroMese !== "Tutti" && !c.mesi.includes(filtroMese)) return false;
    return true;
  });

  return (
    <main>
      <div className="campionati-hero">
        <div className="campionati-hero__overlay">
          <h2 className="campionati-hero__titolo">Camp Estivi Pallavolo 2026</h2>
          <p className="campionati-hero__sub">I migliori camp italiani con date, allenatori e info</p>
        </div>
      </div>

      <section className="section">
        <p className="state" style={{ marginBottom: "1.25rem", fontSize: "0.82rem" }}>
          Aggiornato a luglio 2026. Clicca "Vai al sito" per informazioni aggiornate e iscrizioni.
        </p>

        {/* Filtri */}
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1.5rem" }}>
          <select className="all2-select" style={{ minWidth: "180px" }}
            value={filtroRegione} onChange={(e) => setFiltroRegione(e.target.value)}>
            {regioni.map(r => <option key={r} value={r}>{r === "Tutti" ? "Tutte le regioni" : r}</option>)}
          </select>
          <select className="all2-select" style={{ minWidth: "140px" }}
            value={filtroMese} onChange={(e) => setFiltroMese(e.target.value)}>
            {mesi.map(m => <option key={m} value={m}>{m === "Tutti" ? "Tutti i mesi" : m}</option>)}
          </select>
        </div>

        <div className="camp-lista">
          {campsFiltrati.map((camp, i) => (
            <div key={i} className="camp-card">
              <div className="camp-card__header">
                <div>
                  <h3 className="camp-card__nome">{camp.nome}</h3>
                  <div className="camp-card__meta">
                    <span className="camp-card__luogo">{camp.luogo}</span>
                    <span className={`camp-card__tipo camp-card__tipo--${camp.tipo.toLowerCase()}`}>{camp.tipo}</span>
                    <span className="camp-card__eta">Età: {camp.eta}</span>
                  </div>
                </div>
                <a href={camp.sito} target="_blank" rel="noreferrer" className="camp-card__cta">
                  Vai al sito →
                </a>
              </div>

              <p className="camp-card__desc">{camp.desc}</p>

              <div className="camp-card__body">
                <div className="camp-card__col">
                  <div className="camp-card__label">Allenatori / Staff</div>
                  <ul className="camp-card__list">
                    {camp.allenatori.map((a, j) => <li key={j}>{a}</li>)}
                  </ul>
                </div>
                <div className="camp-card__col">
                  <div className="camp-card__label">Turni disponibili</div>
                  <ul className="camp-card__list">
                    {camp.turni.map((t, j) => (
                      <li key={j}><strong>{t.nome}</strong> — {t.date}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>

        {campsFiltrati.length === 0 && (
          <p className="state">Nessun camp trovato con i filtri selezionati.</p>
        )}
      </section>
    </main>
  );
}

function VelascoPage() {
  const videos = [
    { id: "Vd5alII7iFQ", titolo: "Il discorso memorabile — da ascoltare almeno una volta" },
    { id: "5RXX-PiifXY", titolo: "Gli schiacciatori non parlano dell'alzata, la risolvono" },
    { id: "Occ1zQ7n55U", titolo: "Non conta ciò che dici, ma ciò che fai" },
    { id: "0CAV3TP8NSk", titolo: "La tua motivazione è diversa da quella degli altri" },
    { id: "nWHnCLI9P7I", titolo: "Mondiali 2025 — dopo Italia-Brasile 3-2" },
    { id: "4ljGdMuFOT0", titolo: "Intervista esclusiva Eurosport 2025" },
    { id: "NcQqQfZRHOM", titolo: "Dopo l'oro Olimpico di Parigi 2024" },
    { id: "4GdHsqlaNQs", titolo: "Italvolley oro Olimpiadi Parigi 2024 — intervista" },
    { id: "mg8UY8bTql4", titolo: "Dall'esordio all'oro — il cammino delle Azzurre" },
    { id: "RZJzd_wVnLU", titolo: "VNL Finals 2024 — dopo il trionfo in Nations League" },
    { id: "ZV9THw63-tg", titolo: "Potrei smettere ora, sarebbe il momento giusto" },
    { id: "1ewsi9FlXac", titolo: "Il mio gioco, il mio mondo — Festival dello Sport 2024" },
    { id: "o54JhxmKkdw", titolo: "Abbraccio di Modena a Velasco — festivalfilosofia 2024" },
    { id: "35WO8Qn86L4", titolo: "Conferenza stampa post medaglia d'oro Parigi 2024" },
  ];

  const [selectedId, setSelectedId] = useState("");
  const selected = videos.find((v) => v.id === selectedId);

  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Julio Velasco</h2>
        <p className="velasco-bio">
          Julio Velasco (Buenos Aires, 1952) è il più grande allenatore di pallavolo della storia italiana.
          Con la Nazionale maschile ha vinto 3 Mondiali, 3 Europei e una World League tra il 1989 e il 1996.
          Dal 2023 è CT della Nazionale femminile italiana, con cui ha conquistato la medaglia d'oro alle Olimpiadi di Parigi 2024.
        </p>

        <div className="all2-select-wrap" style={{ marginBottom: "1.25rem" }}>
          <select
            className="all2-select"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            <option value="">-- Scegli un video --</option>
            {videos.map((v) => (
              <option key={v.id} value={v.id}>{v.titolo}</option>
            ))}
          </select>
        </div>

        {selected && (
          <div className="velasco-player">
            <div className="velasco-player__video">
              <iframe
                key={selected.id}
                src={`https://www.youtube.com/embed/${selected.id}?autoplay=1`}
                title={selected.titolo}
                frameBorder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
            <p className="velasco-player__titolo">{selected.titolo}</p>
          </div>
        )}
      </section>
    </main>
  );
}

function PillolePage() {
  const pillole = pilloleData.pillole || [];
  const firma = pilloleData.firma || "";
  const oggi = new Date();
  const idx = (oggi.getDate() - 1) % pillole.length;
  const pillola = pillole[idx];
  const sezioneBadge = {
    "Tecnica": "#42a5f5",
    "Mentalità": "#ab47bc",
    "Esercizi": "#66bb6a",
    "Regole": "#ef5350",
    "Citazioni": "#d4af37",
    "Statistiche": "#26c6da",
    "Errori comuni": "#ff7043",
    "Allenatori": "#8d6e63",
  };
  const colore = sezioneBadge[pillola?.sezione] || "#888";
  return (
    <main>
      <div className="campionati-hero">
        <div className="campionati-hero__overlay">
          <h2 className="campionati-hero__titolo">Pillola del Giorno</h2>
          <p className="campionati-hero__sub">Consigli tecnici, citazioni, esercizi e regole — un contenuto al giorno per allenatori e atlete</p>
        </div>
      </div>
      <section className="section">
        <div className="pillola-intro">
          <p>Ogni giorno PallaVolleyAmo pubblica una pillola formativa dedicata al mondo della pallavolo. Consigli tecnici, citazioni dei grandi allenatori, esercizi pratici e regole spiegate in modo semplice.</p>
          <p>Pensata per allenatori, giocatrici e appassionati che vogliono crescere ogni giorno, anche solo di un piccolo passo.</p>
        </div>
        {pillola && (
          <div className="pillola-card">
            <div className="pillola-card__header">
              <span className="pillola-card__num">PALLAVOLLEYAMO – Pillola #{pillola.id}</span>
              <span className="pillola-card__badge"
                style={{ background: colore + "22", color: colore, border: `1px solid ${colore}55` }}>
                {pillola.sezione} · {pillola.tema}
              </span>
            </div>
            <div className="pillola-card__blocco">
              <span className="pillola-card__label"> Il consiglio</span>
              <p className="pillola-card__testo">{pillola.consiglio}</p>
            </div>
            <div className="pillola-card__blocco">
              <span className="pillola-card__label"> In palestra</span>
              <p className="pillola-card__testo">{pillola.in_palestra}</p>
            </div>
            <div className="pillola-card__blocco pillola-card__blocco--domanda">
              <span className="pillola-card__label"> Domanda del giorno</span>
              <p className="pillola-card__testo pillola-card__testo--domanda">{pillola.domanda}</p>
            </div>
            <p className="pillola-card__firma">"{firma}"</p>
          </div>
        )}
      </section>
    </main>
  );
}
function SchedePage() {
  const sezioni = [
    "Allenamento Tecnico",
    "Sedute Tipo",
    "SIDE OUT",
    "BREAK POINT",
    "Esercizi Fisici",
  ];

  const [sezione, setSezione] = useState("Esercizi Fisici");
  const [sotto, setSotto] = useState(0);
  const [ricerca, setRicerca] = useState("");



  const contenuti = {
    "Esercizi Fisici": {
      sottosezioni: ["Core", "Forza Base", "Elastici - Spalle e Petto", "Elastici - Schiena e Braccia", "Elastici - Gambe e Glutei", "Pliometria e Agilita"],
      schede: [
        {
          titolo: "Core Training",
          descrizione: "Il core e il centro di trasmissione della forza in tutti i gesti del volley. Stabilita, prevenzione infortuni, potenza nei colpi: tutto passa dal core. Frequenza consigliata: 2 volte a settimana, anche 5 minuti a fine allenamento sono utili.",
          esercizi: [
            { nome: "Plank frontale", desc: "Appoggio su gomiti e punte dei piedi. Corpo in linea retta. 3x30-45 sec. Variante avanzata: sollevamento alternato delle gambe.", serie: "3x45'" },
            { nome: "Side Plank", desc: "Posizione laterale appoggiata sull'avambraccio. Il corpo forma una linea retta. 3x30 sec per lato. Variante: sollevamento anca o gamba sopra.", serie: "3x30' per lato" },
            { nome: "Bird Dog", desc: "Da quadrupedica, estendi braccio destro e gamba sinistra contemporaneamente. Mantieni 3-5 secondi. Evita rotazioni del bacino. 3x12 per lato.", serie: "3x12 per lato" },
            { nome: "Dead Bug", desc: "Sdraiata supina, gambe a 90°, braccia verso soffitto. Abbassa braccio + gamba opposta senza toccare terra. La zona lombare resta aderente al pavimento. 3x10 per lato.", serie: "3x10 per lato" },
            { nome: "Russian Twist", desc: "Seduta con busto inclinato indietro, piedi sollevati o a terra. Ruota il busto da un lato all'altro lentamente. Con peso o palla medica per aumentare difficolta. 3x20 rotazioni.", serie: "3x20" },
            { nome: "Glute Bridge", desc: "Sdraiata supina, ginocchia piegate. Solleva i glutei formando una linea retta ginocchia-bacino-spalle. Mantieni 1-2 sec in alto. Variante monogamba per difficolta maggiore. 3x15.", serie: "3x15" },
            { nome: "Superman", desc: "Prona, braccia distese in avanti. Solleva simultaneamente braccia, petto e gambe. Mantieni 2-5 sec. Evita di inarcare troppo. 3x12.", serie: "3x12" },
            { nome: "Progressione Core Stability", desc: "Progressione graduale dal plank base al plank con gomito sollevato, poi con gamba sollevata, poi combinato. Ogni posizione 3-10 secondi. Ideale per principianti che devono costruire la base.", serie: "Progressiva" },
          ],
        },
        {
          titolo: "Forza Base Arti Inferiori",
          descrizione: "Gambe forti = salti piu alti, spostamenti piu rapidi, posizione difensiva piu solida. Durata consigliata: 15-20 minuti, 2 volte a settimana.",
          esercizi: [
            { nome: "Squat a carico naturale", desc: "Piedi alla larghezza delle spalle. Scendi come per sederti su una sedia immaginaria. Ginocchia in linea con le punte dei piedi. Su elemento propriocettivo per difficolta aggiuntiva. 3x10.", serie: "3x10" },
            { nome: "Affondi avanti/indietro", desc: "Con palla medica o a corpo libero. Passo avanti o indietro, ginocchio posteriore vicino al pavimento. Busto dritto, core contratto. 3x10 per gamba.", serie: "3x10 per gamba" },
            { nome: "Affondi laterali", desc: "Molto specifico per spostamenti difensivi. Passo laterale lungo, ginocchio piegato, ritorno lento. 8-10 per lato.", serie: "3x8 per lato" },
            { nome: "Step up monogamba", desc: "Su gradino o panca. Sali con una gamba senza appoggiare l'altra. Variante avanzata: partenza e arrivo su elemento instabile. 2x10.", serie: "2x10 per gamba" },
            { nome: "Salti tipo muro a rete", desc: "Spostamenti laterali con salti simulando il muro. 8 ripetizioni. Specifico per il volley: replica il gesto del muratore.", serie: "3x8" },
            { nome: "Balzi laterali monogamba", desc: "Balzo laterale su una gamba sola. Con palla medica in mano per difficolta aggiuntiva. Sviluppa l'esplosivita laterale specifica del volley.", serie: "3x8 per lato" },
          ],
        },
        {
          titolo: "Elastici - Spalle e Petto",
          descrizione: "Potenziamento spalle, petto e tricipiti con elastici. Fondamentale per attaccanti e battitori. 3 allenamenti a settimana alternati (A, B, C). Recupero 30-45 sec tra esercizi, 90 sec tra giri.",
          esercizi: [
            { nome: "Chest Press con elastico", desc: "Elastico dietro di te, gomiti a 90°. Spingi in avanti le mani fino a braccia quasi distese. Ritorno lento. Varianti: unilaterale, incline press, decline press. 3x12-15.", serie: "3x12-15" },
            { nome: "Shoulder Press con elastico", desc: "Elastico sotto i piedi. Mani all'altezza delle spalle, spingi verso l'alto distendendo le braccia. Non inarcare la schiena. Variante un braccio alla volta. 3x12.", serie: "3x12" },
            { nome: "Pec Fly con elastico", desc: "Elastico dietro all'altezza del petto. Braccia leggermente piegate, chiudi in avanti come ad abbracciare un albero. Avvicina le mani contraendo il petto. 3x12-15.", serie: "3x12-15" },
            { nome: "Alzate Laterali con elastico", desc: "Elastico sotto i piedi. Solleva le braccia lateralmente fino all'altezza delle spalle. Movimento lento e controllato, spalle basse. 3x12-15.", serie: "3x12-15" },
          ],
        },
        {
          titolo: "Elastici - Schiena e Braccia",
          descrizione: "Potenziamento dorso, bicipiti e tricipiti. Fondamentale per prevenire infortuni alla spalla e migliorare la forza nei colpi.",
          esercizi: [
            { nome: "Rematore con elastico", desc: "Elastico a un punto stabile all'altezza del busto. Busto leggermente inclinato, tira i gomiti indietro vicino al corpo. Scapole che si avvicinano. 3x12-15.", serie: "3x12-15" },
            { nome: "Lat Pulldown con elastico", desc: "Elastico in alto. Presa prona, tira verso il petto portando i gomiti verso il basso. Scapole addotte. Non oscillare il busto. 3x12.", serie: "3x12" },
            { nome: "Pull Apart con elastico", desc: "Braccia distese davanti al petto. Apri le braccia lateralmente avvicinando le scapole. Movimento fluido, non forzare le spalle. 3x15.", serie: "3x15" },
            { nome: "Curl Bicipiti con elastico", desc: "Elastico sotto i piedi, presa supina. Fletti i gomiti portando le mani alle spalle. Gomiti fermi e vicini al busto. 3x12-15.", serie: "3x12-15" },
            { nome: "Curl a Martello con elastico", desc: "Come il curl ma con presa neutra (pollici in avanti). Lavora brachiale e brachioradiale oltre al bicipite. 3x12.", serie: "3x12" },
            { nome: "Estensioni Tricipiti sopra la testa", desc: "Elastico sotto i piedi, mani sopra la testa. Gomiti piegati verso l'alto, estendi le braccia. Gomiti fermi, vicini alla testa. 3x12-15.", serie: "3x12-15" },
            { nome: "Kickback Tricipiti", desc: "Elastico dietro o sotto un piede. Busto inclinato, gomito a 90°. Estendi il braccio indietro. Gomito fermo, solo l'avambraccio si muove. 3x12.", serie: "3x12" },
          ],
        },
        {
          titolo: "Elastici - Gambe e Glutei",
          descrizione: "Glutei, quadricipiti, femorali: i muscoli che saltano, si spostano e proteggono le ginocchia. Routine preventiva 5 minuti da fare prima di ogni allenamento.",
          esercizi: [
            { nome: "Monster Walk avanti/indietro", desc: "Elastico sopra le ginocchia. 6-8 passi avanti + 6-8 indietro. Ginocchia fuori, movimento lento. Attivazione glutei e prevenzione LCA. 2 giri.", serie: "2x16 passi" },
            { nome: "Lateral Squat Walk", desc: "Elastico alle caviglie, posizione difesa pallavolo (semi-squat). Passi laterali mantenendo l'altezza costante. Specifico per spostamenti difensivi. 2x10-12 passi per lato.", serie: "2x10-12 per lato" },
            { nome: "Hip Thrust con elastico", desc: "Schiena su panca, piedi a terra. Elastico sopra le ginocchia. Solleva i glutei formando una linea retta. Mantieni 1-2 sec in alto. 3x15.", serie: "3x15" },
            { nome: "Squat con elastico", desc: "Elastico sotto i piedi, tenuto all'altezza delle spalle. Scendi mantenendo le ginocchia in linea con le punte dei piedi. Spingi sui talloni in salita. 3x12.", serie: "3x12" },
            { nome: "Affondi con elastico", desc: "Elastico aumenta la resistenza durante il passo. Ginocchio anteriore in linea con la punta del piede. 3x10 per gamba.", serie: "3x10 per gamba" },
            { nome: "Clamshell a terra", desc: "Sdraiata su un fianco, ginocchia piegate, elastico sopra le ginocchia. Apri il ginocchio superiore come una conchiglia. Preventivo e specifico per il gluteo. 2x15 per lato.", serie: "2x15 per lato" },
          ],
        },
        {
          titolo: "Pliometria e Agilita",
          descrizione: "La pliometria si basa su cicli di allungamento-accorciamento muscolare. Sviluppa esplosivita, velocita di reazione e agilita. Max 2 sessioni settimanali di 20-25 minuti. Progressione graduale obbligatoria.",
          esercizi: [
            { nome: "Squat Jump", desc: "Scendi in squat e salta il piu in alto possibile a ogni ripetizione. Atterraggio morbido sui metatarsi con ginocchia leggermente flesse. Mai atterrare a gambe dritte. 3x10.", serie: "3x10" },
            { nome: "Balzi laterali monopodalici", desc: "Balzo laterale su una gamba sola. Atterraggio stabile prima di ripartire. Sviluppa l'esplosivita laterale specifica del volley. 3x8 per lato.", serie: "3x8 per lato" },
            { nome: "Salti su cassetta (box jump)", desc: "Salta sulla cassetta con entrambi i piedi. Atterraggio con ginocchia flesse. Scendi dal bordo laterale, non saltare giu all'indietro. Altezza progressiva. 3x8.", serie: "3x8" },
            { nome: "Arrow Drill", desc: "Percorso a forma di freccia con coni. Sprint al cono centrale, giro sul laterale, cono piu lontano, ritorno. Non valido se si passa sopra un cono. Sviluppa lettura degli spazi e rapidita.", serie: "5 ripetizioni" },
            { nome: "Shuttle 5-10-5", desc: "Sprint 5m a destra, 10m a sinistra, 5m a destra. Velocita e capacita di frenata. Uno degli esercizi di agilita piu usati nel volley professionistico.", serie: "6 ripetizioni" },
            { nome: "Specchio a coppie", desc: "A coppie, uno guida e l'altro segue replicando i movimenti. Sviluppa reattivita visiva e cambi di direzione. 30 sec di lavoro, poi si scambiano. 3 serie.", serie: "3x30'" },
          ],
        },
      ],
    },
    "SIDE OUT": {
      sottosezioni: ["Ricezione", "Palleggio", "Attacco", "Sistema Completo", "Allenamento 90 min"],
      schede: [
        {
          titolo: "Blocco Ricezione",
          descrizione: "Il side-out inizia dalla ricezione. Ogni pallone perso in ricezione e un punto avversario o un attacco limitato. Obiettivo: ricezione alta, precisa, in zona 3.",
          esercizi: [
            { nome: "Ricezione su battuta reale", desc: "6 battitori a turno verso 2 ricevitori. Ricezione deve arrivare in zona 3 entro un metro dall'alzatore. Si contano le ricezioni perfette su 10. Cambio ogni 10 battute.", serie: "3 giri" },
            { nome: "Ricezione a 6 stazioni", desc: "6 battitori in posizioni diverse lungo la linea di fondo. Il ricevitore lavora contro tutti in sequenza. Ogni ricevitore deve mandare la palla sempre nello stesso punto. 3 giri completi.", serie: "3 giri" },
            { nome: "Ricezione con comunicazione", desc: "Coach lancia palle da diverse posizioni senza chiamare. I giocatori devono comunicare autonomamente chi riceve. Sviluppa comunicazione e lettura del campo. 15 palloni.", serie: "3 serie da 15" },
            { nome: "Ricezione competitiva (21 punti)", desc: "Un batte, uno riceve. Ricezione perfetta = punto ricevitore. Errore = punto battitore. A 21 punti si cambia. Sviluppa pressione e concentrazione nelle situazioni decisive.", serie: "A 21 punti" },
          ],
        },
        {
          titolo: "Blocco Palleggio",
          descrizione: "Il palleggiatore e il cervello del side-out. Deve leggere il muro avversario, conoscere lo stato dei propri attaccanti e scegliere in meno di un secondo.",
          esercizi: [
            { nome: "Alzata su palla facile + spostamento", desc: "Coach bagher al palleggiatore che deve spostarsi: verso la rete, verso il centro campo, lateralmente. Alza dopo ogni spostamento. 15 palloni per posizione.", serie: "3 posizioni" },
            { nome: "Gioco dei numeri ad alta pressione", desc: "Coach mostra 1, 2 o 3 dita un istante prima che l'alzatore tocchi la palla. Alza verso il posto corrispondente in meno di mezzo secondo. 15 ripetizioni.", serie: "3 serie da 15" },
            { nome: "Fast 1T dal palleggiatore", desc: "Centrale gia in rincorsa mentre la palla e in mano al palleggiatore. Palla davanti alla rincorsa del centrale. Sincronizzazione totale: il muro non ha tempo di spostarsi.", serie: "20 ripetizioni" },
            { nome: "Alzata dopo bagher di emergenza", desc: "Coach lancia palle basse o scomode. Il palleggiatore usa il bagher di alzata e serve comunque un'alzata utilizzabile. Si valuta non la perfezione ma la soluzione.", serie: "20 palloni" },
          ],
        },
        {
          titolo: "Blocco Attacco",
          descrizione: "L'attaccante legge il muro mentre e in volo. Variare e fondamentale: chi attacca sempre nello stesso modo e facile da difendere.",
          esercizi: [
            { nome: "Attacco su alzata fissa con target", desc: "Alzata costante, coach indica cono bersaglio (zona 1, 5, 6). Attacca verso il cono indicato. Si tengono statistiche: quante volte colpita la zona corretta su 10. Variante: con muratore passivo.", serie: "3 serie da 10" },
            { nome: "Attacco variato 4 colpi in sequenza", desc: "4 palle consecutive: diagonale, parallelo, pallonetto, scelta libera. L'attaccante non sa in anticipo la sequenza. Sviluppa la capacita di cambiare colpo mantenendo la stessa preparazione.", serie: "3 sequenze" },
            { nome: "6 attacchi vs difesa completa", desc: "Attaccante vs libero + 2 difensori. 6 alzate consecutive. Ogni punto conquistato vale 1, ogni difesa vale 1 per la difesa. A 6 punti si scambiano. Situazione di gioco reale.", serie: "A 6 punti" },
            { nome: "Wipe-out e pallonetto vs muro", desc: "Muratore copre la diagonale. L'attaccante allena wipe-out (sul braccio esterno) e pallonetto (sopra il muro). Sviluppa la lettura della posizione delle mani del muro.", serie: "20 ripetizioni" },
          ],
        },
        {
          titolo: "Sistema Side-Out Completo",
          descrizione: "Integrazione di ricezione, palleggio e attacco in situazione di gioco. Obiettivo: costruire il punto dal primo tocco.",
          esercizi: [
            { nome: "3 vs 3 con vincoli", desc: "Primo tocco obbligatorio in bagher. Secondo tocco obbligatorio in palleggio. Terzo tocco: attacco libero. Punto solo se si rispettano i vincoli. Sviluppa la sequenza corretta sotto pressione.", serie: "A 15 punti" },
            { nome: "Side-out su schema da battuta", desc: "La battuta avversaria arriva sempre nella stessa zona. La squadra esegue uno schema predefinito (es. fast centrale + parallelo da posto 4). Ripetere 10 volte e valutare l'efficacia.", serie: "3 schemi x10" },
            { nome: "Battuta vs side-out (gioco reale)", desc: "6 vs 6. La squadra che riceve deve costruire il punto dal primo tocco. Chi batte cerca di mettere in difficolta la ricezione. Rotazioni ogni 3 punti consecutivi.", serie: "A 15 punti" },
            { nome: "Side-out contro muro organizzato", desc: "La squadra che attacca deve vincere contro un muro a due organizzato (copertura diagonale dichiarata). Sviluppa la capacita di leggere e battere un muro che si conosce.", serie: "20 palloni" },
          ],
        },
        {
          titolo: "Allenamento Completo Side-Out 90 min",
          descrizione: "Seduta completa dedicata al sistema side-out. Strutturata in 5 blocchi progressivi dal lavoro individuale al gioco di squadra.",
          esercizi: [
            { nome: "Blocco 1 - Riscaldamento tecnico (15 min)", desc: "Palleggio a coppie in movimento. Bagher su lanci del coach. Battute libere per attivazione. Mobilita spalle e caviglie.", serie: "15 min" },
            { nome: "Blocco 2 - Ricezione individuale (20 min)", desc: "Ricezione su battuta reale x10. Ricezione a 6 stazioni x3 giri. Focus: palla alta in zona 3 entro 1 metro dall'alzatore.", serie: "20 min" },
            { nome: "Blocco 3 - Palleggio + Attacco (20 min)", desc: "Gioco dei numeri x15. Fast 1T x10. Attacco variato 4 colpi x3 sequenze. Alzatore e attaccanti lavorano insieme.", serie: "20 min" },
            { nome: "Blocco 4 - Sistema completo (25 min)", desc: "3 vs 3 con vincoli x2 games. Battuta vs side-out 6 vs 6. Rotazioni ogni 3 punti consecutivi.", serie: "25 min" },
            { nome: "Blocco 5 - Defaticamento (10 min)", desc: "Core: plank 3x30 sec, bird dog 2x12. Stretching guidato spalle, anche, cosce. Foam roller se disponibile.", serie: "10 min" },
          ],
        },
      ],
    },
    "BREAK POINT": {
      sottosezioni: ["Battuta", "Muro", "Difesa e Ricostruzione", "Transizione", "Allenamento 90 min"],
      schede: [
        {
          titolo: "Blocco Battuta",
          descrizione: "La battuta e il punto di partenza del break point. Una battuta efficace mette pressione al ricevitore e limita le opzioni d'attacco avversario.",
          esercizi: [
            { nome: "Battuta a zona con pressione mentale", desc: "Ogni atleta: 5 battute verso zona target. Errore = -1 punto, bersaglio = +2 punti. Sfida a squadre: primo team a 20 punti. Sviluppa concentrazione sotto pressione.", serie: "Sfida a 20" },
            { nome: "Battuta + rientro difensivo", desc: "Dopo ogni battuta, sprint laterale di 3 metri simulando il rientro in posizione difensiva. Sviluppa la transizione mentale da battitore a difensore.", serie: "3 serie da 10" },
            { nome: "Battuta su schema (zona 6 vs zona 1)", desc: "La squadra decide dove battere in base alla posizione dell'alzatore avversario. Zona 6 se l'alzatore e lontano dalla rete, zona 1 se e vicino. 15 battute con lettura della posizione.", serie: "15 battute" },
            { nome: "Battuta + Ricostruzione Obbligata", desc: "Se la battuta non mette in difficolta (ricezione perfetta avversaria), la propria squadra deve difendere una situazione svantaggiosa. Chi batte impara che la battuta ha conseguenze dirette.", serie: "20 palloni" },
          ],
        },
        {
          titolo: "Blocco Muro",
          descrizione: "Il muro e la prima difesa dopo la battuta. Deve coordinarsi con la difesa per canalizzare l'attacco avversario in una zona specifica.",
          esercizi: [
            { nome: "Lettura dell'attaccante (esercizio visivo)", desc: "Compagno simula rincorsa e salto senza palla. Il muratore legge le spalle: aperte = diagonale, chiuse = parallelo. Anticipa alzando le mani nel lato corretto. Prima lento, poi veloce.", serie: "3 serie da 15" },
            { nome: "Muro + difesa coordinata", desc: "Muratore comunica con cenno se copre diagonale o parallelo. Difesa si posiziona sull'altra zona. Attaccante libero. Punteggio: muro/difesa x2, attacco x1. A 10 punti.", serie: "A 10 punti" },
            { nome: "Muro vs attacco progressivo", desc: "Fase 1: attaccante mostra dove colpira. Fase 2: scelta tra 2 zone. Fase 3: attaccante libero. 5-8 palloni per fase. Si contano i punti del muro.", serie: "3 fasi" },
            { nome: "Salti ritmici a rete", desc: "10 salti consecutivi toccando la rete con entrambe le mani alla massima estensione. Focus: massima altezza, mani aperte e rigide oltre la rete, atterraggio morbido. 3 serie.", serie: "3x10" },
          ],
        },
        {
          titolo: "Difesa e Ricostruzione",
          descrizione: "Nel break point la difesa non basta: la palla difesa deve diventare attacco. Difesa + e la fondamenta della ricostruzione.",
          esercizi: [
            { nome: "Difesa vs attacco vero", desc: "Attaccante riceve alzate e attacca liberamente vs difensore + libero. Si contano le difese positive (palla alzata in zona utile). 10 palloni, poi si scambia. Il piu realistico.", serie: "3 serie da 10" },
            { nome: "Difesa + ricostruzione", desc: "Difesa della palla attaccata, poi ricostruzione immediata con 3 tocchi verso una nuova zona d'attacco. Sviluppa la transizione difesa-attacco che e il cuore del break point.", serie: "15 palloni" },
            { nome: "Reazione ai lanci del coach", desc: "Coach lancia in direzioni diverse senza preavviso. Difendi ogni palla. Non importa la perfezione, importa non far cadere. Si contano le palle salvate su 10 lanci.", serie: "3 serie da 10" },
            { nome: "Difesa + (attacco dopo difesa)", desc: "La difesa deve essere abbastanza alta da permettere al palleggiatore di costruire un attacco. Si valuta non solo la difesa ma la qualita della ricostruzione successiva.", serie: "20 palloni" },
          ],
        },
        {
          titolo: "Transizione e Rigiocata",
          descrizione: "La transizione e il momento piu difficile: dopo aver difeso, riorganizzarsi velocemente per attaccare. Richiede comunicazione, velocita di spostamento e lucidita.",
          esercizi: [
            { nome: "Transizione muro-difesa-attacco", desc: "Il muratore salta, atterrа, si riposiziona in difesa. Il difensore salva la palla. Il palleggiatore costruisce l'attacco. Ciclo completo ripetuto 15 volte.", serie: "15 cicli" },
            { nome: "Punto 23-23 (pressione massima)", desc: "Si gioca come se il punteggio fosse 23-23 nel set decisivo. Ogni punto conta doppio psicologicamente. Sviluppa la gestione dell'ansia e la concentrazione nei momenti decisivi.", serie: "5 punti" },
            { nome: "Killer Instinct (serie di 3)", desc: "La squadra deve vincere 3 punti consecutivi partendo da ogni situazione di gioco. Se sbaglia, ricomincia da 0. Sviluppa la mentalita di chiudere il vantaggio.", serie: "3 punti di fila" },
            { nome: "6 vs 6 con rotazioni complete", desc: "Gioco reale con rotazioni. Bonus se la battuta mette in difficolta la ricezione. Punti extra se difesa ricostruisce l'attacco in meno di 3 secondi.", serie: "A 25 punti" },
          ],
        },
        {
          titolo: "Allenamento Completo Break Point 90 min",
          descrizione: "Seduta completa dedicata al sistema break point. Dal lavoro sulla battuta alla transizione completa.",
          esercizi: [
            { nome: "Blocco 1 - Attivazione (15 min)", desc: "Riscaldamento dinamico. Battute libere x5 per giocatrice. Salti a rete x10. Mobilita spalle e caviglie.", serie: "15 min" },
            { nome: "Blocco 2 - Battuta + Muro (20 min)", desc: "Battuta a zona con pressione mentale. Lettura dell'attaccante x15. Muro vs attacco progressivo x3 fasi.", serie: "20 min" },
            { nome: "Blocco 3 - Difesa + Ricostruzione (20 min)", desc: "Difesa vs attacco vero x10. Difesa + ricostruzione x15. Reazione lanci del coach x10.", serie: "20 min" },
            { nome: "Blocco 4 - Transizione completa (25 min)", desc: "Transizione muro-difesa-attacco x15. Punto 23-23 x5 punti. 6 vs 6 con rotazioni.", serie: "25 min" },
            { nome: "Blocco 5 - Defaticamento (10 min)", desc: "Core leggero: plank e bird dog. Stretching guidato. Feedback di squadra.", serie: "10 min" },
          ],
        },
      ],
    },
    "Sedute Tipo": {
      sottosezioni: ["Seduta 1 - Controllo e Precisione", "Seduta 2 - Movimento e Lettura", "Seduta 3 - Tecnica in Pressione"],
      schede: [
        {
          titolo: "Seduta 1 - Controllo e Precisione (90-105 min)",
          descrizione: "Focus sulla tecnica individuale di base. Palleggio e bagher in condizioni controllate. Obiettivo: automatizzare i gesti tecnici fondamentali prima di aumentare la pressione.",
          esercizi: [
            { nome: "1. Riscaldamento attivo (10 min)", desc: "Corse leggere, mobilita braccia e spalle. Attivazione core + piccoli balzi. Skip, corsa laterale, corsa calciata.", serie: "10 min" },
            { nome: "2a. Palleggio tecnico (12 min)", desc: "A coppie statico (3 m) 3 min. A coppie in movimento 4 min. Triangolo a 3 giocatrici 5 min. Focus: posizione delle mani, altezza costante, piedi sotto la palla.", serie: "12 min" },
            { nome: "2b. Bagher tecnico (13 min)", desc: "A coppie con variazione altezza 3 min. Su pallone lanciato preciso in zona 5 min. Bagher + spostamento su lanci del coach 5 min. Focus: piattaforma, orientamento verso l'alzatore.", serie: "13 min" },
            { nome: "3. Battuta + combinazione (25 min)", desc: "5 battute verso zona 5 + recupero + bagher + palleggio. 3 circuiti. Variante: battuta + rientro difensivo + palleggio di emergenza. Obiettivo: concentrazione e continuita.", serie: "25 min" },
            { nome: "4. Gioco condizionato (25 min)", desc: "4 vs 4 o 5 vs 5. Regole: battuta obbligatoria zona 6, primo tocco in bagher, palleggio obbligatorio per il terzo tocco. Punto solo se si rispettano le regole.", serie: "25 min" },
            { nome: "5. Core + stretching (10 min)", desc: "Plank 3x30 sec. Bird dog 2x12. Mobilita spalle e gambe. Foam roller se disponibile.", serie: "10 min" },
          ],
        },
        {
          titolo: "Seduta 2 - Movimento e Lettura (90-105 min)",
          descrizione: "Focus sul gioco in movimento e sulla lettura delle situazioni. I gesti tecnici devono essere eseguiti in condizioni dinamiche, simulando la partita reale.",
          esercizi: [
            { nome: "1. Riscaldamento + reattivita (10 min)", desc: "Skip + mobilita. Scaletta + lanci palloni. Esercizi di risposta rapida su segnale visivo.", serie: "10 min" },
            { nome: "2a. Palleggio dinamico (14 min)", desc: "In corsa + rotazione 180° 4 min. Palleggio su ricezione da coach 6 min. Alzata in salto 4 min. L'alzatore non sa in anticipo da dove arrivera la palla.", serie: "14 min" },
            { nome: "2b. Bagher in movimento (11 min)", desc: "Bagher in corsa dx/sx + bersaglio 5 min. Difesa su attacco controllato 6 min. Focus: spostamento prima delle braccia.", serie: "11 min" },
            { nome: "3. Battuta + ritmo (25 min)", desc: "Battuta x5 + spostamento laterale + ricezione in bagher. Circuito continuo 3 volte. Variante: battuta float o salto + transizione difensiva immediata.", serie: "25 min" },
            { nome: "4. Gioco reale - focus battuta (25 min)", desc: "6 vs 6 con rotazioni complete. Bonus se la battuta mette in difficolta la ricezione. Punti extra se il primo tocco arriva in zona 3.", serie: "25 min" },
            { nome: "5. Defaticamento + mobilita (10 min)", desc: "Stretching guidato. Foam roller lombari, polpacci, spalle. Commento tecnico della seduta.", serie: "10 min" },
          ],
        },
        {
          titolo: "Seduta 3 - Tecnica in Pressione (90-105 min)",
          descrizione: "Focus sulla gestione della pressione. La tecnica deve tenere quando la situazione e difficile: punteggio in parita, ultima palla del set, sfida a squadre. Chi regge la pressione vince.",
          esercizi: [
            { nome: "1. Attivazione + giochi reattivi (10 min)", desc: "2 vs 2 mini campo per attivazione rapida. Risposte rapide su fischio/colore/palla. Corse con cambi di direzione su segnale.", serie: "10 min" },
            { nome: "2a. Palleggio con vincolo competitivo (14 min)", desc: "A coppie: 10 palleggi perfetti = punto, sfida a squadre 5 min. Palleggio su ricezione instabile 5 min. Palleggio zona 2 + attacco fittizio 4 min.", serie: "14 min" },
            { nome: "2b. Bagher sotto pressione (11 min)", desc: "Ricezione su battuta reale 6 min. Bagher + alzata di emergenza 5 min. Si conta solo se la palla arriva in zona utile.", serie: "11 min" },
            { nome: "3. Battuta + pressione mentale (25 min)", desc: "Ogni atleta: 5 battute. Punti solo su bersaglio. Errore = -1, bersaglio = +2. Sfida a squadre: primo team a 20. Sviluppa la concentrazione sulla battuta decisiva.", serie: "25 min" },
            { nome: "4. Gioco condizionato a ritmo alto (25 min)", desc: "5 vs 5. Battuta obbligatoria, ricezione in bagher, costruzione veloce. Rotazioni ogni 3 azioni. Punteggio 23-23 per ultime 5 azioni.", serie: "25 min" },
            { nome: "5. Defaticamento + feedback (10 min)", desc: "Core leggero 5 min. Stretching 3 min. Feedback collettivo: cosa ha funzionato, cosa migliorare. 2 min.", serie: "10 min" },
          ],
        },
      ],
    },
    "Allenamento Tecnico": {
      sottosezioni: ["Battuta", "Ricezione", "Alzata", "Attacco", "Muro", "Difesa"],
      schede: [
        {
          titolo: "Allenamento Tecnico - Battuta",
          descrizione: "Seduta specifica per la battuta. Dalla tecnica base alla gestione della pressione. Durata: 45-60 minuti come parte di un allenamento completo.",
          esercizi: [
            { nome: "Riscaldamento spalle (5 min)", desc: "Rotazioni delle braccia avanti e indietro. Stretching dinamico dei pettorali. 10 lanci leggeri di attivazione.", serie: "5 min" },
            { nome: "Automatizzare il lancio (10 min)", desc: "Lancia la palla in aria 20 volte senza colpirla. La palla deve cadere sempre nello stesso punto davanti a te. Poi aggiungi il colpo. 3 serie da 15 battute.", serie: "3x15" },
            { nome: "Battuta a zona con chiamata (15 min)", desc: "Coach divide il campo in 6 zone. Chiama il numero prima di ogni battuta. Obiettivo: 3 su 5 vicino al bersaglio. Prima zone grandi (1,5,6) poi zone intermedie (2,3,4).", serie: "3 serie da 10" },
            { nome: "Float vs jump float (10 min)", desc: "5 battute float + 5 jump float in alternanza. Confronto delle traiettorie. Il ricevitore segnala quale e piu difficile. Sviluppa la consapevolezza dell'efficacia dei propri colpi.", serie: "3 cicli" },
            { nome: "Serie di pressione (10 min)", desc: "10 battute di fila senza sbagliare. Se sbagli, ricominci da zero. Progressione: le ultime 3 devono essere nella stessa zona. Resistenza mentale e concentrazione.", serie: "3 tentativi" },
            { nome: "Battuta vs ricezione 3 vs 1 (10 min)", desc: "3 battitori verso 1 ricevitore. Ricezione perfetta = punto ricevitore. Battuta in zona = punto battitore. A 5 punti. Pressione competitiva reale.", serie: "A 5 punti" },
          ],
        },
        {
          titolo: "Allenamento Tecnico - Ricezione",
          descrizione: "Seduta specifica per la ricezione. Dal gesto individuale alla ricezione in sistema. La ricezione si fa con i piedi prima che con le braccia.",
          esercizi: [
            { nome: "Posizione e mobilita (5 min)", desc: "Posizione di attesa corretta: piedi larghi, ginocchia flesse, peso sui metatarsi. Spostamenti rapidi su segnale del coach. Shuffle laterale, avanti, indietro.", serie: "5 min" },
            { nome: "Ricezione al muro (10 min)", desc: "4 metri dal muro. Batti contro il muro con forza controllata, ricevi il rimbalzo verso un punto preciso. Obiettivo: sempre nello stesso punto come se fosse l'alzatore. 3 serie da 15.", serie: "3x15" },
            { nome: "Ricezione su battute reali (15 min)", desc: "Coach batte da diverse posizioni. Il ricevitore deve: spostarsi prima delle braccia, orientarsi verso zona 3, mantenere la piattaforma ferma. 10 battute per serie.", serie: "3 serie da 10" },
            { nome: "Ricezione con comunicazione (10 min)", desc: "2 ricevitori, coach lancia senza chiamare. I giocatori devono comunicare autonomamente. Poi con chiamata del coach. 15 palloni per variante.", serie: "2 varianti x15" },
            { nome: "Ricezione in tuffo (10 min)", desc: "Palle intenzionalmente basse o rasoterra. Il giocatore si lancia e controlla la palla prima di cadere. Prima su tappetino, poi su parquet. Solo per chi conosce la tecnica di caduta.", serie: "10 ripetizioni" },
            { nome: "Ricezione competitiva (10 min)", desc: "A coppie: uno batte, uno riceve. Ricezione perfetta = punto. A 21 punti. Poi cambia. Crea pressione reale e sviluppa concentrazione.", serie: "A 21 punti" },
          ],
        },
        {
          titolo: "Allenamento Tecnico - Alzata",
          descrizione: "Seduta specifica per l'alzatore. La tecnica si allena, la scelta si sviluppa con l'esperienza. L'alzatore deve lavorare il doppio delle altre.",
          esercizi: [
            { nome: "Alzate a muro serie lunga (10 min)", desc: "50 cm dal muro. Alza continuamente senza far cadere. Obiettivo: 50 alzate consecutive. Poi 1m, poi 2m. Poi con una mano. Poi all'indietro. Sensibilita delle mani.", serie: "3 serie da 50" },
            { nome: "Posizionamento sotto la palla (10 min)", desc: "Coach bagher all'alzatore che deve spostarsi: verso la rete, verso il centro, lateralmente. Alza dopo ogni spostamento. Ricorda: l'alzata si fa prima con i piedi.", serie: "15 spostamenti" },
            { nome: "Gioco dei numeri ad alta pressione (10 min)", desc: "Coach mostra 1, 2 o 3 dita un istante prima che l'alzatore tocchi la palla. Alza verso il posto corrispondente in meno di mezzo secondo. Decisione rapidissima.", serie: "3 serie da 15" },
            { nome: "Fast 1T con centrale (10 min)", desc: "Il centrale inizia la rincorsa mentre la palla e ancora in mano al palleggiatore. Sincronizzazione totale. La palla deve essere davanti alla rincorsa del centrale. 20 ripetizioni.", serie: "20 ripetizioni" },
            { nome: "Alzata dall'emergenza (10 min)", desc: "Coach lancia palle basse, veloci, lontane. L'alzatore usa il bagher. Si valuta non la perfezione ma se l'attaccante riesce ad attaccare. 20 palloni.", serie: "20 palloni" },
            { nome: "Alzata in coppia 2 palleggiatori (10 min)", desc: "I due alzatori si sfiдano: A alza per B che poi alza per A. 2 min continui x3. Sviluppa rapidita e precisione competitiva. La stanchezza rivela i limiti tecnici.", serie: "3x2 min" },
          ],
        },
        {
          titolo: "Allenamento Tecnico - Attacco",
          descrizione: "Seduta specifica per gli attaccanti. Prima impara a mettere la palla dove vuoi, poi aggiungi la potenza. La rincorsa e il 70% del colpo.",
          esercizi: [
            { nome: "Rincorsa tecnica senza palla (8 min)", desc: "30 rincorse complete senza palla. Per i destri: DX-SX-DX. Ultimi due passi veloci, salto verticale. Registra l'altezza di tocco sul muro. Focus sul ritmo, non sulla velocita.", serie: "3 serie da 10" },
            { nome: "Attacco con piedi a terra (5 min)", desc: "Rete piu bassa o col braccio. Colpo con piedi a terra, poi con un passo, poi con due passi. Progressione della rincorsa. Prima colpo lungolinea, poi diagonale.", serie: "Progressiva" },
            { nome: "Attacco su alzata fissa con target (15 min)", desc: "Alzata costante. Coach indica cono bersaglio prima del salto. Statistiche: quante volte colpita la zona su 10. Prima senza muro, poi con muratore passivo.", serie: "3 serie da 10" },
            { nome: "Attacco variato 4 colpi (10 min)", desc: "4 palle consecutive: diagonale, parallelo, pallonetto, scelta libera. Stessa preparazione per tutti e 4 i colpi. Il muro non deve capire quale colpo arriva.", serie: "3 sequenze" },
            { nome: "Pallonetto e wipe-out vs muro (10 min)", desc: "Muratore copre diagonale dichiarata. Attaccante allena il pallonetto sopra il muro e il wipe-out sul braccio esterno. 10 pallonetti + 10 wipe-out.", serie: "20 ripetizioni" },
            { nome: "6 attacchi vs difesa completa (12 min)", desc: "Attaccante vs libero + 2 difensori. 6 alzate consecutive. Punto attaccante se palla a terra, punto difesa se salvano. A 6 punti si scambiano.", serie: "A 6 punti" },
          ],
        },
        {
          titolo: "Allenamento Tecnico - Muro",
          descrizione: "Seduta specifica per il muro. Il muro inizia dalla lettura, non dal salto. Chi legge bene l'attaccante salta sempre al momento giusto.",
          esercizi: [
            { nome: "Salti ritmici a rete (8 min)", desc: "10 salti consecutivi toccando la rete con entrambe le mani alla massima estensione. Focus: massima altezza, mani aperte e rigide oltre la rete, atterraggio morbido. 3 serie.", serie: "3x10" },
            { nome: "Lettura dell'attaccante (10 min)", desc: "Compagno simula rincorsa e salto senza palla. Varia la posizione delle spalle. Muratore anticipa alzando le mani nel lato corretto. Prima lento, poi a velocita reale. 15 ripetizioni.", serie: "3 serie da 15" },
            { nome: "Spostamento + muro (10 min)", desc: "Centrale si sposta verso post 4 o posto 2 su segnale dell'alzatore. Forma il muro a due con il laterale. Focus: arrivare in tempo, non aprire spazi tra le mani.", serie: "20 spostamenti" },
            { nome: "Muro vs attacco progressivo (15 min)", desc: "Fase 1: attaccante mostra dove colpira (5 palloni). Fase 2: scelta tra 2 zone (5 palloni). Fase 3: attaccante libero (5 palloni). Si contano i punti del muro.", serie: "3 fasi x5" },
            { nome: "Muro + difesa coordinata (12 min)", desc: "Muratore comunica con cenno: copre diagonale o parallelo. Difesa si posiziona sull'altra zona. Attaccante libero. Punteggio x2 per muro/difesa, x1 per attacco. A 10 punti.", serie: "A 10 punti" },
          ],
        },
        {
          titolo: "Allenamento Tecnico - Difesa",
          descrizione: "Seduta specifica per la difesa. I grandi difensori non reagiscono, anticipano. La posizione di attesa e il 70% della difesa.",
          esercizi: [
            { nome: "Posizione e resistenza (8 min)", desc: "Posizione di attesa corretta per 45 secondi continui. 15 secondi di riposo. 5 serie. Progressione: aggiungi spostamenti laterali di 1 metro mentre mantieni la posizione.", serie: "5x45'" },
            { nome: "Reazione direzionale a cascata (10 min)", desc: "Coach a rete con cesta. Lancia palle in direzioni diverse con ritmo variabile. Non far cadere nessuna. Si contano le palle salvate su 10 lanci. 3 serie.", serie: "3 serie da 10" },
            { nome: "Rolling progressivo (10 min)", desc: "Prima senza palla: caduta laterale, rotolamento, rialzata in posizione di attesa (max 3 secondi). Poi con palla: tocca e rolling. 20 ripetizioni per lato.", serie: "20 per lato" },
            { nome: "Difesa vs attacco vero (15 min)", desc: "Attaccante vs difensore solo + libero. 10 palloni a serie, poi si scambiano. Si contano le difese positive (palla alzata in zona utile). Il piu realistico.", serie: "3 serie da 10" },
            { nome: "Difesa + ricostruzione (12 min)", desc: "Dopo ogni difesa, il giocatore deve alzarsi rapidamente e rientrare in posizione per la palla successiva. Il coach non aspetta. Replica la stanchezza reale del terzo set.", serie: "15 palloni" },
          ],
        },
      ],
    },
  };
  const tuttiEsercizi = Object.entries(contenuti).flatMap(([sezioneNome, sezioneObj]) =>
  sezioneObj.schede.flatMap(scheda =>
    scheda.esercizi.map(e => ({ ...e, sezione: sezioneNome, scheda: scheda.titolo }))
  )
);

const risultatiRicerca = ricerca.length > 1
  ? tuttiEsercizi.filter(e =>
      e.nome.toLowerCase().includes(ricerca.toLowerCase()) ||
      e.desc.toLowerCase().includes(ricerca.toLowerCase())
    )
  : [];

const sez = contenuti[sezione];

  return (
    <main>
      <section className="section">
        <TornaPalestra dove="Schede" />
        <h2 className="feed-heading">Schede Allenamento</h2>
        <p style={{ fontSize: "0.9rem", color: "var(--text-dim)", margin: "0 0 1rem", maxWidth: "62ch" }}>
          Esercizi pronti da usare in palestra. Scegli la sezione oppure cerca un esercizio per parola.
        </p>
        <input
  className="form-input"
  type="text"
  placeholder="Cerca esercizio es. plank, ricezione, squat..."
  value={ricerca}
  onChange={e => setRicerca(e.target.value)}
  style={{ marginBottom: "1rem" }}
/>
{ricerca.length > 1 && (
  <div className="prep-lista" style={{ marginBottom: "1.5rem" }}>
    {risultatiRicerca.length === 0 && <p className="state">Nessun risultato per "{ricerca}"</p>}
    {risultatiRicerca.map((e, i) => (
      <div key={i} className="prep-result-card">
        <span className="prep-result-card__sezione">{e.sezione} — {e.scheda}</span>
        <h3 className="prep-sub__titolo">{e.nome}</h3>
        <p className="prep-sub__testo">{e.desc}</p>
        <span style={{ fontSize: "0.7rem", color: "var(--gold)" }}>{e.serie}</span>
      </div>
    ))}
  </div>
)}
        <p className="state" style={{ marginBottom: "1.25rem", fontSize: "0.82rem" }}>
          Schede tecniche e fisiche. Scegli la sezione e la sottosezione.
        </p>

        {/* Tendina principale */}
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1.5rem" }}>
          <select className="all2-select" style={{ flex: 1, minWidth: "200px" }}
            value={sezione}
            onChange={(e) => { setSezione(e.target.value); setSotto(0); }}>
            {sezioni.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select className="all2-select" style={{ flex: 1, minWidth: "200px" }}
            value={sotto}
            onChange={(e) => setSotto(parseInt(e.target.value))}>
            {sez.sottosezioni.map((s, i) => <option key={i} value={i}>{s}</option>)}
          </select>
        </div>

        {/* Contenuto */}
        {sez.schede[sotto] && (
          <div className="fond-rivista" style={{ userSelect: "none" }}>
            <div className="fond-rivista__header">
              <div className="fond-rivista__numero">{String(sotto + 1).padStart(2, "0")}</div>
              <div>
                <p className="fond-rivista__tagline">{sezione}</p>
                <h2 className="fond-rivista__titolo">{sez.schede[sotto].titolo}</h2>
              </div>
            </div>

            <p className="fond-rivista__intro">{sez.schede[sotto].descrizione}</p>

            <div className="fond-rivista__tipi" style={{ marginBottom: "1rem" }}>
              {sez.schede[sotto].esercizi.map((e, i) => (
                <div key={i} className="fond-rivista__tipo">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem" }}>
                    <div className="fond-rivista__tipo-nome">{e.nome}</div>
                    <span style={{ fontSize: "0.7rem", color: "var(--gold)", flexShrink: 0, fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "0.04em" }}>{e.serie}</span>
                  </div>
                  <div className="fond-rivista__tipo-desc">{e.desc}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

const FONDAMENTALI_DATI = [
  {
    id: "battuta", nome: "Battuta", tagline: "Il colpo che dà inizio a tutto",
    descrizione: "La battuta è il fondamentale più sottovalutato dai principianti e più studiato dagli esperti. È l'unico momento della partita in cui un giocatore ha il controllo assoluto della palla: nessuna pressione avversaria diretta, nessun imprevisto. Una battuta ben eseguita non serve solo a mettere la palla in gioco — serve a creare difficoltà al ricevitore, a spostare il libero, a forzare una ricezione scomoda che limita le opzioni d'attacco avversario. I migliori servitori del mondo costruiscono punti diretti o creano le condizioni per il punto successivo. La battuta si esegue da dietro la linea di fondocampo e deve superare la rete finendo nel campo avversario senza toccare le antenne. Il giocatore ha 8 secondi dal fischio dell'arbitro per eseguirla.",
    tipi: [
      { nome: "Battuta dal basso", desc: "La tecnica base per i principianti. La palla viene tenuta davanti al corpo all'altezza della vita, si oscilla il braccio e si colpisce con il palmo della mano aperta spingendola verso l'alto e in avanti. È la battuta più sicura ma anche la più facile da ricevere: la traiettoria è prevedibile e la velocità è limitata. Si usa principalmente nelle categorie giovanili e nei momenti in cui si ha bisogno di non sbagliare." },
      { nome: "Battuta float (flottante)", desc: "La battuta più usata nel volley moderno a ogni livello. Si colpisce la palla dall'alto con il palmo della mano aperta e rigida, senza imprimere rotazione al pallone. Il risultato è una traiettoria fluttuante e imprevedibile — come una foglia che cade. Il vento delle palestre o le imperfezioni della superficie di contatto creano movimenti laterali e verticali impossibili da prevedere per il ricevitore. Tecnica: lancia la palla leggermente davanti e in alto, impugna rigidamente il polso, colpisci al centro del pallone con una mano ferma. Il follow-through (continuazione del movimento) va bloccato subito dopo il contatto." },
      { nome: "Jump Serve (battuta in salto con topspin)", desc: "La battuta più potente e difficile. Si esegue con una rincorsa di 2-3 passi come per una schiacciata, si lancia la palla in alto davanti a sé, si salta e si colpisce con il polso chiuso verso il basso imprimendo un forte topspin. La palla viaggia ad alta velocità seguendo una traiettoria curva verso il basso — è difficilissima da ricevere perché arriva con forza e affossa. Il rischio di errore è alto, ma la pressione che crea è enorme. Usata dai migliori battitori del mondo in situazioni decisive." },
      { nome: "Jump Float (battuta float in salto)", desc: "La versione moderna ed evoluta della float. Combina il vantaggio dell'altezza di contatto (si salta) con la traiettoria imprevedibile della float (senza topspin). Si esegue con una rincorsa breve (1-2 passi), si lancia la palla in avanti, si salta e si colpisce con la mano aperta e rigida senza imprimere rotazione. Risultato: una palla veloce, alta e imprevedibile. Oggi è la battuta più usata nel volley d'alto livello, sia maschile che femminile." },
    ],
    esercizi: [
      { titolo: "Automatizzare il lancio", desc: "Il 90% degli errori di battuta nasce da un lancio irregolare. Esercizio: lancia la palla in aria 20 volte di fila senza colpirla, cercando che cada sempre nello stesso punto davanti a te. Quando il lancio è costante, aggiungi il colpo. Ripeti 3 serie da 15 battute consecutive concentrandoti solo sul lancio, non sulla direzione." },
      { titolo: "Battuta a zona", desc: "Dividi il campo avversario in 6 zone (come i numeri delle posizioni). Il coach o un compagno chiama il numero della zona bersaglio prima che tu batta. L'obiettivo è colpire la zona indicata 3 volte su 5. Progressione: inizia con zone grandi (1, 5, 6), poi passa alle zone intermedie (2, 3, 4). Questo esercizio sviluppa la capacità di dosare forza e direzione." },
      { titolo: "Serie di pressione", desc: "Simula la pressione di gara: devi battere 10 volte di fila senza sbagliare. Se sbagli, ricominci da zero. Aumenta la difficoltà aggiungendo un obiettivo: le ultime 3 devono essere nella stessa zona. Questo esercizio sviluppa la resistenza mentale e la concentrazione sotto pressione." },
      { titolo: "Battuta vs ricezione (3 vs 1)", desc: "Tre battitori a turno battono verso un solo ricevitore. Il ricevitore deve riuscire a fare ricezione perfetta (alta, vicina all'alzatore). Ogni battuta in zona vince un punto per il battitore, ogni ricezione perfetta vale un punto per il ricevitore. Si gioca a 5 punti. Questo esercizio è realistico perché crea vera pressione competitiva." },
    ],
    consigli: "La battuta non è un gesto atletico — è un gesto tecnico. Puoi essere il giocatore meno fisico della squadra e battere meglio di tutti se sei costante e intelligente. Scegli sempre la battuta che sai fare meglio, non quella più spettacolare.",
  },
  {
    id: "ricezione", nome: "Ricezione", tagline: "La fondamenta di ogni attacco",
    descrizione: "Si dice che nel volley moderno chi riceve bene vince, e non è un'esagerazione. La ricezione è il primo contatto dopo la battuta avversaria e determina tutto ciò che viene dopo: se la ricezione è precisa, l'alzatore può costruire qualsiasi attacco; se è imprecisa, le opzioni si riducono drasticamente; se la palla cade, è punto avversario diretto. La ricezione è un fondamentale che si lavora per anni: non basta la tecnica, serve anche la lettura della battuta avversaria, la capacità di anticipare la traiettoria ancora prima che la palla attraversi la rete, e la comunicazione con i compagni per evitare i conflitti (due giocatori che cercano di ricevere la stessa palla). Il ricevitore ideale deve essere capace di ricevere da qualsiasi posizione e inviare la palla in un'area precisa che permette all'alzatore di lavorare al meglio.",
    tipi: [
      { nome: "Bagher in piattaforma (ricezione bassa)", desc: "La tecnica fondamentale per la ricezione. Le braccia vengono tese e unite davanti al corpo, formando una superficie piatta (la 'piattaforma') con i polsi. Il contatto con la palla avviene sugli avambracci, il più lontano possibile dalle mani. Non si colpisce la palla — si offre una superficie su cui la palla rimbalza verso l'alzatore. Le braccia si muovono il meno possibile: è il corpo che ruota verso la direzione dove si vuole mandare la palla. Errore comune: 'rubare' la palla muovendo le braccia verso l'alto invece di lasciare che sia la palla a rimbalzare." },
      { nome: "Ricezione alta (con le dita)", desc: "Usata quando la battuta arriva alta e morbida. La tecnica è simile all'alzata: le mani si avvicinano sopra la testa, le dita toccano la palla da tutti i lati e la respingono verso l'alzatore. È vietato tenere la palla (doppio tocco), quindi il contatto deve essere morbido e fluido. Questa tecnica offre più precisione ma richiede timing perfetto e buona sensibilità delle dita." },
      { nome: "Ricezione in tuffo", desc: "Per palle basse o rasoterra che il giocatore non riesce a raggiungere in posizione eretta. Il giocatore si lancia in avanti o di lato, estende le braccia verso il suolo e colpisce la palla prima di cadere. Il corpo rimbalza a terra (con protezioni adeguate) dopo il contatto. Tecnica avanzata che richiede coraggio fisico e buona tecnica di caduta per evitare infortuni." },
      { nome: "Ricezione laterale e in movimento", desc: "La ricezione reale raramente avviene da fermi. Il giocatore deve spostarsi rapidamente verso la palla, mantenendo una posizione bilanciata anche in movimento. I piedi si muovono per primo (non le braccia), poi il corpo si posiziona dietro la palla e infine le braccia si aprono per ricevere. Un errore comune è muovere prima le braccia e poi i piedi — questo crea posizioni scomode e ricezioni imprecise." },
    ],
    esercizi: [
      { titolo: "Ricezione al muro", desc: "Posizionati a circa 4 metri dal muro. Batti la palla contro il muro con forza controllata e ricevi il rimbalzo verso un punto preciso (un segno sul muro o un'area segnata sul pavimento). L'obiettivo è mandare la palla sempre nello stesso punto, come se fosse l'alzatore. Inizia lentamente, aumenta progressivamente la velocità. 3 serie da 15 ripetizioni." },
      { titolo: "Ricezione a 6 stazioni", desc: "6 battitori si dispongono lungo la linea di fondocampo in posizioni diverse (angoli, centro). Il ricevitore lavora in campo: ogni battitore lancia una palla da posizione diversa, il ricevitore deve riceverle tutte verso lo stesso punto (zona 3, davanti alla rete). Si fanno 3 giri completi. Sviluppa la capacità di adattarsi a traiettorie diverse mantenendo la costanza dell'arrivo." },
      { titolo: "Ricezione competitiva (21 punti)", desc: "A coppie: un batte, uno riceve. Se la ricezione è perfetta (entro un metro dall'alzatore immaginario in zona 2-3) il ricevitore guadagna un punto. Se sbaglia o la palla non arriva nella zona, punto al battitore. Si gioca a 21 punti. Cambia ogni game. Crea pressione reale e sviluppa concentrazione nelle situazioni difficili." },
      { titolo: "Ricezione in serie con chiamata", desc: "Il coach lancia palle da diverse posizioni. Prima di ogni lancio chiama il nome del ricevitore che deve intervenire. Gli altri giocatori devono fare un passo verso la palla per poi fermarsi. Sviluppa la comunicazione, la prontezza di reazione e la lettura del campo. Variante: senza chiamata, i giocatori devono comunicare autonomamente chi riceve." },
    ],
    consigli: "La ricezione si fa con i piedi, non con le braccia. I piedi si muovono per posizionarsi dietro la palla, le braccia offrono solo la superficie di rimbalzo. Un ricevitore che non si muove e allunga le braccia sbaglia quasi sempre.",
  },
  {
    id: "alzata", nome: "Alzata", tagline: "Il cervello del gioco",
    descrizione: "L'alzatore è il regista della squadra. Il suo compito è trasformare ogni ricezione — perfetta o imperfetta — in un'opportunità d'attacco efficace. Non è solo una questione tecnica: l'alzatore deve leggere la difesa avversaria, conoscere lo stato fisico e psicologico di ogni attaccante della propria squadra, scegliere il momento giusto, la direzione giusta e il tipo di palla giusta — tutto in meno di un secondo. Un grande alzatore semplifica il lavoro degli attaccanti e complica la vita al muro avversario. La tecnica dell'alzata richiede anni di lavoro: le mani devono essere morbide ma precise, il contatto rapido ma controllato. L'alzata con le dita (sovraman) è la tecnica standard; il bagher (sottomano) si usa in emergenza. Il punto di contatto ideale è sopra la testa, leggermente davanti al viso, con i gomiti a 90 gradi.",
    tipi: [
      { nome: "Alzata in avanti (alta e lenta)", desc: "La più comune, usata per gli attaccanti di posto 4 o posto 2. La palla viene spinta in avanti e in alto, descrivendo una parabola morbida che permette all'attaccante di avere il massimo del tempo per la rincorsa. È la più facile da eseguire ma anche la più prevedibile per il muro avversario, che ha tempo di spostarsi e prepararsi." },
      { nome: "Alzata all'indietro (back set)", desc: "Tecnica di inganno fondamentale nel volley moderno. L'alzatore si posiziona con le spalle verso l'attaccante e alza la palla all'indietro verso il lato opposto a quello in cui sembrava voler giocare. Il muro avversario deve cambiare direzione all'ultimo momento, spesso in ritardo. Richiede ottima tecnica di polsi e capacità di mascherare l'intenzione fino all'ultimo istante." },
      { nome: "Alzata veloce (fast / primo tempo)", desc: "Alzata bassa e tesa verso il centro, destinata al centrale che si trova già in rincorsa. La palla arriva quasi contemporaneamente all'alzatore e all'attaccante — il muro non ha tempo di spostarsi. È la più difficile da alzare (richiede timing perfetto) ma crea la massima difficoltà alla difesa avversaria. Nel volley d'alto livello il fast è la pietra angolare dell'attacco." },
      { nome: "Alzata di secondo tempo (attacco dell'alzatore)", desc: "Quando la palla arriva vicino alla rete e in buona posizione, l'alzatore può scegliere di attaccare direttamente invece di alzare. È una scelta tattica imprevedibile che spiazza la difesa. L'alzatore colpisce la palla con il palmo verso il basso, scegliendo la zona della difesa avversaria più scoperta. Si usa raramente ma con grande efficacia nei momenti decisivi." },
      { nome: "Alzata di emergenza con bagher", desc: "Quando la palla arriva troppo in basso, troppo veloce o in posizione impossibile per usare le dita, l'alzatore ricorre al bagher. La precisione è inferiore ma permette di mantenere la palla in gioco e offrire comunque un'opzione d'attacco. Nel volley moderno anche il bagher di alzata può essere preciso se l'alzatore lo lavora specificatamente in allenamento." },
    ],
    esercizi: [
      { titolo: "Alzata contro il muro (serie lunga)", desc: "Posizionati a 50 cm dal muro. Alza la palla contro il muro continuamente, senza farla cadere, cercando di mantenere sempre lo stesso punto di contatto e la stessa traiettoria. Obiettivo: 50 alzate consecutive senza interruzione. Progressione: aumenta la distanza dal muro (1m, 2m), alzata con una mano sola, alzata all'indietro contro il muro. Sviluppa la sensibilità delle mani e la consistenza del gesto." },
      { titolo: "Alzata in serie con attaccante", desc: "Un compagno riceve palle lanciate dal coach e passa all'alzatore in posizione. L'alzatore alza verso 3 posizioni diverse in sequenza (4-3-2-4-3-2), alternando altezza e velocità. L'attaccante osserva senza attaccare e segnala se la palla era nella posizione ideale per lui. Poi si scambiano i ruoli. Sviluppa la comunicazione alzatore-attaccante e la precisione direzionale." },
      { titolo: "Gioco dei numeri ad alta pressione", desc: "Il coach si posiziona davanti all'alzatore con le mani alzate: mostra 1, 2 o 3 dita un istante prima che l'alzatore tocchi la palla. L'alzatore deve alzare verso il posto corrispondente (1 = posto 4, 2 = fast centrale, 3 = posto 2). Il giocatore non sa in anticipo la scelta — deve decidere in meno di mezzo secondo. Sviluppa la capacità di prendere decisioni rapide sotto pressione." },
      { titolo: "Alzata dal bagher (emergenza)", desc: "Il coach lancia palle intenzionalmente basse, veloci o lontane dalla posizione ideale. L'alzatore deve riuscire a servire comunque un'alzata utilizzabile all'attaccante. Si valuta non la perfezione tecnica ma la capacità di trovare soluzioni creative in condizioni difficili. Alterna con alzate in condizioni normali per mantenere il contrasto." },
    ],
    consigli: "Il segreto dell'alzata non è nelle mani — è nei piedi. Un alzatore che arriva in equilibrio sotto la palla con i piedi nella posizione giusta può alzare bene anche con una tecnica mediocre. Lavora sempre prima sul posizionamento, poi sulla tecnica.",
  },
  {
    id: "attacco", nome: "Attacco", tagline: "Potenza, precisione e intelligenza",
    descrizione: "La schiacciata è il gesto più spettacolare del volley e quello che i principianti vogliono imparare per primo — e spesso per questo viene trascurato nello sviluppo tecnico. Un attaccante completo non è chi colpisce più forte, ma chi sa variare: potenza e controllo, diagonale e parallelo, schiacciata e pallonetto. Il muro avversario si adatta a chi attacca sempre nello stesso modo. L'attacco si compone di tre fasi fondamentali: la rincorsa (che determina la posizione di salto), il salto (che deve essere verticale ed esplosivo), e il colpo (che deve avvenire al massimo dell'estensione). La rincorsa standard è a 3 passi: per i destri destra-sinistra-destra (o DXS), gli ultimi due passi sono veloci e servono per trasformare la velocità orizzontale in salto verticale. L'attaccante deve leggere l'alzata, il muro avversario e lo spazio libero in difesa — tutto mentre è in volo.",
    tipi: [
      { nome: "Schiacciata in diagonale", desc: "Il colpo più usato nel volley a qualsiasi livello. L'attaccante colpisce la palla con il braccio aperto verso l'angolo opposto del campo rispetto alla propria posizione (da posto 4, diagonale verso zona 1 avversaria). La traiettoria è lunga, la palla attraversa tutto il campo e cade nell'angolo — difficile da difendere. Il difensore più scomodo da battere è il libero, che di solito copre questa zona. È il colpo di riferimento da imparare prima." },
      { nome: "Schiacciata in parallelo (lungo linea)", desc: "La palla viene colpita lungo la linea laterale del campo, restando nel corridoio tra la propria posizione e la riga. È più corto da percorrere rispetto alla diagonale, quindi richiede più potenza per farla cadere prima che il difensore intervenga. Il vantaggio è che è difficile da murare perché il muro avversario tende a coprire la diagonale. Il rischio è il muro singolo del giocatore di posto 4 avversario." },
      { nome: "Pallonetto (tip)", desc: "Il colpo a sorpresa per eccellenza. Invece di colpire forte, l'attaccante tocca la palla delicatamente con le dita appena sopra il muro, facendola cadere nel campo avversario vicino alla rete (zona 2, 3 o 4). Si usa quando il muro è vicino e alto, quando il difensore copre gli angoli, o dopo aver condizionato la difesa con molte schiacciate potenti. Richiede coordinazione e un ottimo senso del ritmo — se eseguito troppo presto, il muro lo intercetta." },
      { nome: "Wipe-out (murare fuori)", desc: "Tecnica avanzata che sfrutta il muro avversario come alleato. L'attaccante punta deliberatamente il braccio esterno del muratore per far rimbalzare la palla fuori dal campo avversario — punto. Si usa quando il muro è chiuso e non ci sono zone libere. Richiede ottima lettura della posizione delle mani del muro e la capacità di indirizzare la palla con precisione laterale." },
      { nome: "Pipe (attacco da zona 6)", desc: "Attacco di secondo tempo dalla zona 6 (centro-fondo campo). Il giocatore di seconda linea (spesso il centrale o un laterale) entra in rincorsa dal fondo del campo e attacca su una alzata bassa e veloce verso il centro. Il muro avversario non si aspetta l'attacco dal centro e di solito è posizionato sui lati — il pipe sfrutta questo spazio. Richiede timing perfetto tra l'alzatore e l'attaccante." },
      { nome: "Fast / Primo tempo", desc: "L'attacco più rapido possibile: il centrale inizia la rincorsa prima ancora che l'alzatore tocchi la palla, e colpisce la palla quasi contemporaneamente all'alzata. Il muro avversario non ha tempo di leggere la direzione e posizionarsi. Esistono diverse varianti di primo tempo: la Fast alta, la Fast bassa, la Fast tesa. Tutte richiedono sincronizzazione perfetta e grande fiducia tra alzatore e centrale." },
    ],
    esercizi: [
      { titolo: "Rincorsa tecnica senza palla", desc: "Esegui 30 rincorse complete senza palla concentrandoti esclusivamente sul ritmo dei passi e il salto. Per i destri: passo destro (lungo, di apertura), passo sinistro (veloce, di chiusura), passo destro (brevissimo, di propulsione). I piedi si chiudono trasversalmente rispetto alla rete, non paralleli. Il salto deve essere verticale — non in avanti. Registra l'altezza di tocco sul muro per monitorare i progressi." },
      { titolo: "Attacco su alzata fissa con target", desc: "Un compagno alza sempre nello stesso punto (stabilità). Il coach posiziona 3 coni in zone diverse del campo avversario. Prima di ogni attacco, indica il cono da colpire. Il giocatore attacca verso il cono nel più breve tempo possibile. Si tengono le statistiche: quante volte ha colpito la zona corretta su 10 tentativi. Progressione: aggiungi un muratore passivo, poi un muratore attivo." },
      { titolo: "Attacco variato (4 colpi in sequenza)", desc: "L'alzatore dà 4 palle consecutive: la prima è alta per la diagonale, la seconda per il parallelo, la terza per il pallonetto, la quarta a sorpresa (scelta libera dell'attaccante). Il giocatore deve eseguire il colpo richiesto senza sbagliare. Sviluppa la versatilità e la capacità di cambiare tipo di colpo mantenendo la stessa preparazione esteriore (per non essere prevedibile)." },
      { titolo: "6 attacchi vs difesa completa", desc: "Situazione di gioco reale: l'attaccante riceve 6 alzate consecutive contro una difesa completa (libero + 2 difensori posizionati). Ogni punto conquistato vale 1, ogni difesa dell'avversario vale 1 per la difesa. Si gioca a 6 punti alternando. Questo esercizio sviluppa la lettura della difesa, la capacità di scegliere il colpo giusto in tempo reale e la resistenza mentale." },
    ],
    consigli: "Non cercare di colpire forte prima di colpire preciso. Un attaccante prevedibile ma impreciso è facile da difendere. Un attaccante variato e preciso è impossibile da difendere anche se non è potentissimo. Prima impara a mettere la palla dove vuoi, poi aggiungi la potenza.",
  },
  {
    id: "muro", nome: "Muro", tagline: "La prima linea di difesa",
    descrizione: "Il muro è il fondamentale più complesso da insegnare e da apprendere perché richiede la combinazione di tre elementi difficili da sviluppare insieme: tecnica delle mani, lettura dell'attaccante e timing del salto. Un muro ben eseguito può essere il fondamentale più spettacolare del volley — blocca un attacco potente e restituisce il punto. Ma un muro mal eseguito è peggio di non saltare: si va fuori tempo, si lascia scoperta la difesa, si ottiene un punto avversario. Il muro non serve solo a fare punto diretto: spesso la funzione principale è quella di canalizzare l'attacco avversario in una zona specifica del campo dove la propria difesa è posizionata. Per questo il coordinamento tra il muro e la difesa è fondamentale — non si può lavorare il muro senza studiare anche i sistemi difensivi. I principi fondamentali del muro sono: posizionarsi sulla linea d'attacco avversaria, saltare leggermente dopo l'attaccante (non insieme), penetrare con le mani oltre la rete, guardare le mani dell'attaccante non la palla.",
    tipi: [
      { nome: "Muro individuale (singolo)", desc: "Un solo giocatore salta per murare l'attacco avversario. Si usa quando il tempo non permette di formare il muro a due, quando l'attacco è velocissimo (fast), o come scelta tattica deliberata per lasciare la difesa libera di coprire l'intero campo. Il muratore singolo deve scegliere una zona da coprire (diagonale o parallelo) invece di cercare di coprire tutto. L'errore più comune è cercare di coprire entrambe le direzioni e non coprirne nessuna." },
      { nome: "Muro a due", desc: "Il muro standard del gioco organizzato. Due giocatori (solitamente un laterale e il centrale) saltano insieme per formare un blocco compatto. Il giocatore esterno si posiziona sulla linea del pallone, quello interno si avvicina fino a toccarsi con il compagno senza lasciare spazi tra le mani. La coordinazione è fondamentale: devono saltare insieme, altrimenti si lascia un varco. Il capitano del muro è il giocatore esterno, che determina dove il muro si posiziona." },
      { nome: "Muro a tre", desc: "Tutti e tre i giocatori di rete saltano insieme, coprendo tutta la larghezza della rete. Si usa contro gli attaccanti più forti o nei momenti decisivi della partita quando si vuole garantire la massima copertura. Il rischio è che la difesa rimane scoperta — se il muro non tocca la palla, i difensori devono coprire un campo intero. Si usa soprattutto nel finale di set in situazioni di vantaggio dell'avversario." },
      { nome: "Muro di chiusura (centrale che chiude)", desc: "Il centrale non mura sulla propria posizione ma si sposta rapidamente verso il laterale per formare il muro a due. È la situazione standard in cui l'alzatore manda la palla verso posto 4 o posto 2: il centrale deve leggere la direzione dell'alzata, spostarsi nella direzione giusta e arrivare in tempo per saltare con il compagno. Richiede ottima lettura del gioco e velocità di spostamento." },
      { nome: "Muro di controllo (deviazione)", desc: "Invece di bloccare la palla nel campo avversario, il muratore devia deliberatamente la palla verso il centro del proprio campo dove sono posizionati i difensori. Si usa quando il muro chiuso è impossibile (l'attaccante è troppo potente o ha già scelto bene l'angolo), ma si vuole comunque rallentare la palla e darla alla propria difesa. Richiede tecnica delle mani molto sviluppata — le mani vanno orientate verso l'interno invece che in avanti." },
    ],
    esercizi: [
      { titolo: "Salti ritmici a rete (esplosività)", desc: "Posizionati a circa 30 cm dalla rete. Esegui 10 salti consecutivi toccando la rete con entrambe le mani aperte al momento del massimo dell'altezza. Concentrati su: massima altezza di tocco, braccia completamente estese, mani aperte e rigide oltre la rete, atterraggio morbido sui metatarsi. Tra una serie e l'altra, cammina lungo la rete spostandoti di 2 passi. 3 serie da 10. Cronometra il tempo di contatto a terra (deve essere minimo — rimbalzo esplosivo)." },
      { titolo: "Lettura dell'attaccante (esercizio visivo)", desc: "Un compagno simula la rincorsa e il salto senza palla, variando la posizione delle spalle all'ultimo momento (aperte per la diagonale, chiuse per il parallelo, braccio alto per il pallonetto). Il muratore deve anticipare la direzione dell'attacco alzando le mani verso il lato corretto prima ancora che il compagno 'colpisca'. Si lavora in modo lento inizialmente, poi si aumenta la velocità. Sviluppa la lettura delle intenzioni dell'attaccante dal suo body language." },
      { titolo: "Muro vs attacco progressivo", desc: "Si lavora in tre fasi: (1) attaccante mostra dove colpirà (nessun inganno), il muratore si posiziona e mura; (2) attaccante può scegliere tra due zone, il muratore legge e reagisce; (3) attaccante libero di fare qualsiasi colpo, il muratore usa tutte le letture imparate. Ogni fase dura 5-8 palloni. Si contano i punti del muro vs i punti dell'attacco per creare competizione." },
      { titolo: "Muro + difesa coordinata", desc: "Il muratore e 2 difensori lavorano insieme contro un attacco. Il muratore comunica (con un cenno della mano o a voce) se copre la diagonale o il parallelo — la difesa si posiziona di conseguenza sull'altra zona. L'attaccante attacca liberamente. Si tiene il punteggio: ogni punto del muro/difesa vale 2 (per incentivare il lavoro di squadra), ogni attacco che cade vale 1. Si gioca a 10 punti." },
    ],
    consigli: "Il muro inizia molto prima del salto. Inizia dalla lettura dell'alzatore (capire dove manderà la palla), poi dalla lettura dell'attaccante (come si sta preparando). Chi salta sempre al momento giusto non è più reattivo degli altri — ha imparato a leggere il gioco in anticipo.",
  },
  {
    id: "difesa", nome: "Difesa", tagline: "Cuore, tecnica e intelligenza del campo",
    descrizione: "La difesa è il fondamentale che distingue le squadre che vogliono vincere da quelle che vogliono sembrare belle. Ogni punto salvato dalla difesa vale esattamente come un punto vinto in attacco — ma psicologicamente può valere di più, perché demoralizza l'avversario e carica la propria squadra. Il difensore ideale combina tre qualità: posizione di attesa corretta (che permette reazioni rapide), lettura del gioco (capire in anticipo dove andrà la palla), e tecnica di recupero (eseguire il gesto giusto in ogni situazione). La posizione di attesa è la chiave di tutto: piedi più larghi delle spalle, ginocchia flesse al 90 gradi, peso distribuito sui metatarsi (non sui talloni), busto leggermente inclinato in avanti, braccia rilassate davanti al corpo. Da questa posizione, il difensore può spostarsi in qualsiasi direzione in meno di mezzo secondo. Un difensore che aspetta in piedi con le gambe dritte avrà sempre un secondo di ritardo — e in difesa un secondo è un'eternità.",
    tipi: [
      { nome: "Bagher in piedi (difesa alta)", desc: "La tecnica base per palle che arrivano all'altezza della vita o più alte. Le braccia si uniscono davanti al corpo formando la piattaforma, il bagher indirizza la palla verso il centro del campo dove l'alzatore può lavorare. Non si colpisce la palla — si offre una superficie orientata verso l'alzatore. Il corpo ruota verso la destinazione della palla, non verso di essa. Errore comune: guardare la palla invece di guardare dove si vuole mandarla." },
      { nome: "Difesa bassa (tuffo frontale)", desc: "Per palle che finiscono vicino al suolo davanti al difensore. Il giocatore si abbassa rapidamente, allunga le braccia verso la palla e la tocca prima che tocchi terra. La caduta avviene con il corpo che scivola in avanti controllato — non si cade sulle ginocchia o sulla pancia. Il momento critico è il contatto: deve avvenire prima che il corpo tocchi terra. Tecnica avanzata che richiede coraggio fisico e allenamento specifico per le cadute." },
      { nome: "Rolling laterale (difesa di lato)", desc: "Per palle che arrivano di lato e troppo in basso per il bagher in piedi. Il giocatore si sposta lateralmente, tocca la palla con il bagher e poi cade su un fianco eseguendo un rotolamento (roll). Il rotolamento ammortizza la caduta e — fondamentale — permette di rialzarsi immediatamente per continuare a giocare. Un difensore che rimane a terra dopo la difesa è inutile per la continuazione del gioco. Il rolling si allena separatamente prima di unirlo alla difesa." },
      { nome: "Pancata / Difesa di emergenza", desc: "L'ultima spiaggia: la palla è a pochi centimetri dal suolo e non c'è tempo per nessun'altra tecnica. Il giocatore colpisce la palla con il dorso della mano (o anche con un pugno) appena prima che tocchi terra. L'obiettivo non è fare una bella difesa ma tenere la palla in gioco comunque. Si usa raramente ma in partita può fare la differenza tra vincere e perdere un punto." },
    ],
    esercizi: [
      { titolo: "Posizione e resistenza", desc: "Mantieni la posizione di attesa corretta (ginocchia flesse, peso in avanti, braccia davanti) per 45 secondi consecutivi, poi 15 secondi di riposo. 5 serie. Progressione: aggiungi piccoli spostamenti laterali di 1 metro mentre mantieni la posizione. Questo esercizio sviluppa la resistenza muscolare specifica del difensore — le cosce e i glutei che mantengono la posizione bassa durante tutta la durata del set." },
      { titolo: "Reazione direzionale (difesa a cascata)", desc: "Il coach si posiziona a rete con una cesta di palloni. Lancia le palle in direzioni diverse, con ritmo variabile (a volte due veloci, a volte una lenta). Il difensore deve raggiungere ogni palla e mandarla verso una zona precisa (zona 3 o dove si trova un compagno che raccoglie). Non importa la perfezione — importa non far cadere nessuna palla. Si contano le palle salvate su 10 lanci. Sviluppa la reattività, la lettura del volo della palla e la gestione del recupero tra una difesa e l'altra." },
      { titolo: "Difesa vs attacco vero", desc: "Situazione di gioco reale: un attaccante riceve alzate e attacca liberamente contro un difensore solo più il libero. Si contano le difese positive (palla alzata in zona utile per il compagno) non le difese imperfette. Si gioca a 10 palloni e si scambiano i ruoli. Variante avanzata: aggiungere un muro che lavora coordinato con i difensori. Questo è l'esercizio più realistico e sviluppa tutte le qualità del difensore contemporaneamente." },
      { titolo: "Rolling progressivo", desc: "Si lavora separatamente sulla tecnica di caduta e rialzata. Prima senza palla: caduta laterale controllata su un fianco, rotolamento, rialzata in posizione di attesa (3 secondi al massimo). Poi con palla: un compagno lancia la palla di lato, il difensore la tocca e poi esegue il rolling. Infine in situazione di gioco: il difensore reagisce a un attacco reale e usa il rolling quando necessario. 20 ripetizioni per lato." },
    ],
    consigli: "I difensori migliori non sono quelli con i riflessi più veloci — sono quelli che si muovono prima che la palla parta. La lettura del gioco (capire dove andrà la palla osservando l'attaccante, il muro, la difesa avversaria) vale più di qualsiasi tecnica. Allena la testa, non solo il corpo.",
  },
];

function FondamentaliPage() {
  const fondamentali = FONDAMENTALI_DATI;

  const [selected, setSelected] = useState("battuta");
  const fond = fondamentali.find((f) => f.id === selected);

  return (
    <main>
      <section className="section">
        <TornaPalestra dove="Tecnica" />
        <h2 className="feed-heading">Fondamentali del Volley</h2>
        <p style={{ fontSize: "0.9rem", color: "var(--text-dim)", margin: "0 0 1rem", maxWidth: "62ch" }}>
          Scegli il fondamentale: trovi i tipi di gesto, gli esercizi e i consigli per allenarlo.
        </p>

        <div className="all2-select-wrap" style={{ marginBottom: "2rem", maxWidth: "320px" }}>
          <select className="all2-select" value={selected} onChange={(e) => setSelected(e.target.value)}>
            {fondamentali.map((f) => (
              <option key={f.id} value={f.id}>{f.nome}</option>
            ))}
          </select>
        </div>

        {fond && (
          <div className="fond-rivista" style={{ userSelect: "none" }}>
            <div className="fond-rivista__header">
              <div className="fond-rivista__numero">{String(fondamentali.findIndex(f => f.id === selected) + 1).padStart(2, "0")}</div>
              <div>
                <p className="fond-rivista__tagline">{fond.tagline}</p>
                <h2 className="fond-rivista__titolo">{fond.nome}</h2>
              </div>
            </div>

            <p className="fond-rivista__intro">{fond.descrizione}</p>

            <div className="fond-rivista__columns">
              <div className="fond-rivista__col">
                <h3 className="fond-rivista__col-title">Varianti e tecniche</h3>
                <div className="fond-rivista__tipi">
                  {fond.tipi.map((t, i) => (
                    <div key={i} className="fond-rivista__tipo">
                      <div className="fond-rivista__tipo-nome">{t.nome}</div>
                      <div className="fond-rivista__tipo-desc">{t.desc}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="fond-rivista__col">
                <h3 className="fond-rivista__col-title">Esercizi pratici</h3>
                <div className="fond-rivista__esercizi">
                  {fond.esercizi.map((e, i) => (
                    <div key={i} className="fond-rivista__esercizio">
                      <div className="fond-rivista__esercizio-header">
                        <span className="fond-rivista__esercizio-num">{i + 1}</span>
                        <span className="fond-rivista__esercizio-titolo">{e.titolo}</span>
                      </div>
                      <p className="fond-rivista__esercizio-desc">{e.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="fond-rivista__consiglio">
              <div className="fond-rivista__consiglio-label">CONSIGLIO DELL'ALLENATORE</div>
              <p className="fond-rivista__consiglio-testo">{fond.consigli}</p>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
function MentalCoachDomande() {
  const tutte = mentalCoachData.situazioni || [];
  const categorie = [...new Set(tutte.map((x) => x.categoria))];
  const [cat, setCat] = useState("");
  const [cerca, setCerca] = useState("");
  const [aperta, setAperta] = useState(null);
  const q = cerca.trim().toLowerCase();
  const lista = tutte.filter((x) => (!cat || x.categoria === cat) && (!q || (x.domanda + " " + x.risposta).toLowerCase().includes(q)));
  return (
    <div className="mc-box">
      <h2 className="mc-titolo">Chiedi al Mental Coach</h2>
      <p className="mc-sub">Scegli la situazione che ti somiglia di più e leggi cosa fare. Le risposte sono pensate per giocatrici, giocatori, allenatori e genitori.</p>
      <input className="mc-cerca" type="search" placeholder="Cerca una parola, per esempio ansia, battuta, panchina" value={cerca} onChange={(e) => { setCerca(e.target.value); setAperta(null); }} />
      <div className="mc-cats">
        <button className={"mc-cat" + (cat === "" ? " mc-cat--sel" : "")} onClick={() => { setCat(""); setAperta(null); }}>Tutte</button>
        {categorie.map((c) => (
          <button key={c} className={"mc-cat" + (cat === c ? " mc-cat--sel" : "")} onClick={() => { setCat(c); setAperta(null); }}>{c}</button>
        ))}
      </div>
      <div className="mc-lista">
        {lista.length === 0 && <p className="mc-vuoto">Nessuna situazione trovata. Prova con un'altra parola o scegli una categoria.</p>}
        {lista.map((x) => {
          const aprta = aperta === x.domanda;
          return (
            <div key={x.domanda} className={"mc-voce" + (aprta ? " mc-voce--aperta" : "")}>
              <button className="mc-domanda" aria-expanded={aprta} onClick={() => setAperta(aprta ? null : x.domanda)}>
                <span className="mc-domanda__cat">{x.categoria}</span>
                <span className="mc-domanda__testo">{x.domanda}</span>
              </button>
              {aprta && (
                <div className="mc-risposta">
                  {x.risposta.split("\n\n").map((par, i) => <p key={i}>{par}</p>)}
                  <p className="mc-prova"><strong>Prova così.</strong> {x.prova}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mc-avviso">{mentalCoachData.avviso}</p>
    </div>
  );
}

function MentalCoachPage() {
  const argomenti = [
    {
      id: "mentalita", nome: "Mentalità", tagline: "L'allenamento che non si vede",
      descrizione: "Nel volley, più che in altri sport, l'aspetto mentale decide le partite punto su punto. È uno sport fatto di piccoli errori consecutivi (ogni scambio è un'azione a sé) e di continue interruzioni tra un punto e l'altro — questo dà alla mente tantissimo tempo per interferire: pensare all'errore appena fatto, temere il prossimo, giudicare la propria prestazione. Gli allenatori più esperti concordano su un punto: la tecnica porta un giocatore fino a un certo livello, ma da lì in su a fare la differenza è la testa. Non si tratta di 'avere carattere' in astratto — è un insieme di abilità mentali allenabili esattamente come un fondamentale tecnico: la capacità di resettare dopo un errore, di restare concentrati punto per punto senza pensare al risultato finale, di comunicare con i compagni nei momenti di difficoltà, di gestire la pressione dei momenti decisivi (i cosiddetti 'punti caldi'). Le considerazioni raccolte dal mondo dell'allenamento convergono tutte su un'idea: la mentalità si costruisce in allenamento, non si scopre in partita.",
      tipi: [
        { nome: "Il reset dopo l'errore (regola dei 3 secondi)", desc: "Uno dei principi più diffusi tra gli allenatori: dare a se stessi un tempo massimo per 'processare' l'errore appena commesso, poi lasciarlo andare fisicamente e mentalmente. In pratica: dopo uno sbaglio ci si concede pochi secondi (un respiro profondo, un gesto fisico come toccare la maglia o battere il pugno sulla coscia), poi si torna in posizione pronti per il punto successivo con la mente già libera. Il giocatore che si porta dietro l'errore precedente sbaglia quasi sempre anche quello dopo — è la reazione a catena più comune e più evitabile nel volley amatoriale e giovanile." },
        { nome: "Concentrazione sul processo, non sul risultato", desc: "Pensare al punteggio finale, al set point, o a 'non voglio perdere' aumenta la tensione e peggiora la prestazione. I preparatori mentali insegnano a spostare l'attenzione sul compito immediato e concreto: la prossima battuta, il prossimo movimento, il prossimo tocco di palla. Un'alzatrice che pensa 'devo vincere questo set' gioca peggio di una che pensa 'ora alzo alta e precisa per la mia centrale'. Il risultato finale è la somma naturale di tanti piccoli compiti eseguiti bene uno alla volta." },
        { nome: "Routine pre-punto", desc: "Le routine (una sequenza fissa di gesti prima di ogni azione, come palleggiare la palla un numero preciso di volte prima di battere) servono a creare un 'rituale di controllo': danno al cervello un segnale stabile che aiuta a entrare nello stato mentale giusto indipendentemente da cosa è successo nel punto precedente. Non è superstizione — è un meccanismo di regolazione dell'attivazione psicologica usato sistematicamente dagli atleti di alto livello in tutti gli sport a intervalli, non solo nel volley." },
        { nome: "Comunicazione positiva in campo", desc: "Il modo in cui una squadra si parla durante la partita influenza direttamente la prestazione collettiva. Gli allenatori insistono su una regola semplice: parlare sempre in positivo e in modo costruttivo ('dai, prossima!', 'bene, riproviamo così'), mai criticare un compagno dopo un errore. Le squadre che si incoraggiano a vicenda nei momenti difficili recuperano più velocemente dagli svantaggi rispetto a quelle silenziose o critiche — è un pattern osservato costantemente a tutti i livelli, dal minivolley alla serie A." },
        { nome: "Gestione dei momenti decisivi", desc: "Nei punti importanti (finale di set, palle break, tie-break) la tensione aumenta per tutti — è normale e non va negato. La differenza tra chi gestisce bene questi momenti e chi si blocca sta nella preparazione: allenarsi deliberatamente in situazioni di pressione simulata (punteggi already-decisivi, obiettivi da raggiungere sotto tempo) abitua il corpo e la mente a funzionare anche con l'adrenalina alta. Chi non ha mai provato la pressione in allenamento la scopre per la prima volta nel momento peggiore possibile — in partita." },
      ],
      esercizi: [
        { titolo: "Diario dell'errore (per il singolo giocatore)", desc: "Dopo ogni allenamento o partita, scrivi in 2 righe: qual è stato l'errore che ti ha dato più fastidio, e cosa hai pensato subito dopo averlo commesso. Dopo 3-4 settimane rileggi tutto: emergeranno pattern (es. 'mi blocco sempre dopo un errore in battuta'). Riconoscere il pattern è il primo passo per allenarlo specificamente con la routine di reset." },
        { titolo: "Simulazione punti caldi", desc: "In allenamento, il coach ferma il gioco e annuncia un punteggio fittizio di alta pressione (es. '24-23 per noi, palla match'). La squadra deve giocare il punto successivo come se fosse reale. Ripeti 8-10 volte a sessione, variando chi serve e chi riceve. Alla fine chiedi ai giocatori come si sono sentiti — nominare l'emozione ('ero teso', 'avevo paura di sbagliare') è già un esercizio mentale utile." },
        { titolo: "Parola-chiave di reset", desc: "Ogni giocatore sceglie una singola parola o breve frase personale da ripetersi mentalmente subito dopo un errore, prima di tornare in posizione (es. 'prossima', 'reset', 'libero'). L'obiettivo è automatizzare l'associazione tra quella parola e il ritorno immediato alla concentrazione, così che diventi un gesto naturale anche nei momenti di partita più tesi." },
        { titolo: "Cerchio di squadra nei momenti difficili", desc: "Quando la squadra è in difficoltà (es. sotto di 3-4 punti), si ferma il gioco per un timeout tecnico o si stringe un cerchio veloce a rete. Regola: ognuno deve dire una cosa positiva o un'indicazione concreta e costruttiva, mai un rimprovero. Questo esercizio va provato in allenamento prima di poterlo usare efficacemente in partita — la comunicazione sotto pressione è un'abilità che si allena." },
      ],
      consigli: "La mentalità non è un dono che si ha o non si ha — è il fondamentale più allenabile di tutti, perché si lavora in ogni singolo allenamento, non solo con esercizi dedicati. Il modo in cui una squadra reagisce collettivamente a un errore o a un momento difficile racconta più della sua qualità di quanto non facciano le statistiche di attacco o di ricezione.",
    },
  ];

  return (
    <main>
      <CampionatiHero titolo="Mental Coach" />
      <section className="section">
        <TornaPalestra dove="Mente" />
        <p className="state" style={{ marginBottom: "1.5rem", fontSize: "0.85rem" }}>
          L'allenamento mentale del volley: gestione dell'errore, concentrazione, pressione e comunicazione di squadra.
        </p>
        <MentalCoachDomande />
        {argomenti.map(arg => (
          <div key={arg.id} style={{ marginBottom: "2.5rem" }}>
            <h2 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: "1.6rem", color: "var(--gold)", marginBottom: "0.2rem" }}>
              {arg.nome}
            </h2>
            <p style={{ color: "var(--gold-bright)", fontSize: "0.85rem", fontStyle: "italic", marginBottom: "1rem" }}>
              {arg.tagline}
            </p>
            <p style={{ marginBottom: "1.5rem", lineHeight: 1.6 }}>{arg.descrizione}</p>

            <h3 style={{ fontSize: "1rem", color: "var(--gold-bright)", marginBottom: "0.75rem" }}>Principi</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", marginBottom: "1.5rem" }}>
              {arg.tipi.map((t, i) => (
                <div key={i} style={{ border: "1px solid var(--border)", borderRadius: "10px", padding: "0.85rem 1rem" }}>
                  <div style={{ fontWeight: 600, marginBottom: "0.3rem" }}>{t.nome}</div>
                  <div style={{ fontSize: "0.85rem", color: "var(--text-dim)", lineHeight: 1.5 }}>{t.desc}</div>
                </div>
              ))}
            </div>

            <h3 style={{ fontSize: "1rem", color: "var(--gold-bright)", marginBottom: "0.75rem" }}>Esercizi pratici</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", marginBottom: "1.5rem" }}>
              {arg.esercizi.map((e, i) => (
                <div key={i} style={{ border: "1px solid var(--border)", borderRadius: "10px", padding: "0.85rem 1rem", background: "rgba(212,175,55,0.05)" }}>
                  <div style={{ fontWeight: 600, marginBottom: "0.3rem" }}>{e.titolo}</div>
                  <div style={{ fontSize: "0.85rem", color: "var(--text-dim)", lineHeight: 1.5 }}>{e.desc}</div>
                </div>
              ))}
            </div>

            <p style={{ fontSize: "0.85rem", color: "var(--text-dim)", fontStyle: "italic", borderLeft: "3px solid var(--gold)", paddingLeft: "1rem" }}>
              {arg.consigli}
            </p>
          </div>
        ))}
      </section>
    </main>
  );
}

function AndamentoPage() {
  const matches = (risultatiData.matches || []).filter((m) => m.status === "disputata" && isAllowedCategory(m.competition));

  // Raggruppa per categoria (competition)
  const byCategory = {};
  matches.forEach((m) => {
    byCategory[m.competition] = byCategory[m.competition] || [];
    byCategory[m.competition].push(m);
  });

  const categories = Object.keys(byCategory).sort((a, b) => competitionScore(a) - competitionScore(b));

  const [selCat, setSelCat] = useState("");
  const [selSquadra, setSelSquadra] = useState("");

  // Squadre nella categoria selezionata
  const squadreSet = new Set();
  (byCategory[selCat] || []).forEach((m) => {
    squadreSet.add(m.home);
    squadreSet.add(m.away);
  });
  const squadre = Array.from(squadreSet).sort();

  // Reset squadra quando cambia categoria
  useEffect(() => { setSelSquadra(""); }, [selCat]);

  // Calcola andamento posizione in classifica della squadra selezionata
  // Ordina per giornata (es. "Giornata 1", "Giornata 2"...)
  function numGiornata(m) {
    const match = (m.giornata || "").match(/\d+/);
    return match ? parseInt(match[0], 10) : 999;
  }

  const tuttePartite = (byCategory[selCat] || [])
    .filter((m) => m.score && m.score.includes("-"))
    .sort((a, b) => numGiornata(a) - numGiornata(b));

  const partiteSquadra = tuttePartite.filter(
    (m) => m.home === selSquadra || m.away === selSquadra
  );

  // Calcola classifica dopo ogni giornata della squadra selezionata
  function calcStandings(matchesUpTo) {
    const sq = {};
    matchesUpTo.forEach((m) => {
      const parts = (m.score || "").split("-");
      if (parts.length !== 2) return;
      const sc = parseInt(parts[0], 10);
      const so = parseInt(parts[1], 10);
      if (isNaN(sc) || isNaN(so)) return;
      [m.home, m.away].forEach((s) => { if (!sq[s]) sq[s] = { pts: 0, v: 0 }; });
      if (sc > so) {
        sq[m.home].v++; sq[m.home].pts += so <= 1 ? 3 : 2;
        sq[m.away].pts += sc <= 1 ? 0 : 1;
      } else {
        sq[m.away].v++; sq[m.away].pts += sc <= 1 ? 3 : 2;
        sq[m.home].pts += so <= 1 ? 0 : 1;
      }
    });
    return Object.entries(sq)
      .sort((a, b) => b[1].pts - a[1].pts || b[1].v - a[1].v)
      .map(([nome], i) => ({ nome, pos: i + 1 }));
  }

  const puntiCumulativi = [];
  let totPunti = 0;

  partiteSquadra.forEach((m) => {
    const parts = (m.score || "").split("-");
    if (parts.length !== 2) return;
    const setCasa = parseInt(parts[0], 10);
    const setOspite = parseInt(parts[1], 10);
    if (isNaN(setCasa) || isNaN(setOspite)) return;

    const isCasa = m.home === selSquadra;
    const miei = isCasa ? setCasa : setOspite;
    const avv = isCasa ? setOspite : setCasa;

    let pts = 0;
    if (miei > avv) pts = avv <= 1 ? 3 : 2;
    else pts = miei >= 2 ? 1 : 0;
    totPunti += pts;

    // Partite di tutte le squadre fino a questa giornata inclusa
    const gior = numGiornata(m);
    const matchesFinoAd = tuttePartite.filter((x) => numGiornata(x) <= gior);
    const standings = calcStandings(matchesFinoAd);
    const posizione = (standings.find((s) => s.nome === selSquadra) || {}).pos || standings.length;
    const totSquadre = standings.length;

    puntiCumulativi.push({
      label: m.giornata || `G${puntiCumulativi.length + 1}`,
      avversario: isCasa ? m.away : m.home,
      risultato: `${miei}-${avv}`,
      dettaglioSet: m.setScores || "",
      pts,
      totale: totPunti,
      posizione,
      totSquadre,
      vinta: miei > avv,
    });
  });

  // Grafico SVG basato sulla posizione in classifica
  const W = 560, H = 200, PAD = 30;
  const maxPos = Math.max(...puntiCumulativi.map((p) => p.totSquadre), 1);
  const n = puntiCumulativi.length;

  function xPos(i) { return PAD + (i / Math.max(n - 1, 1)) * (W - PAD * 2); }
  // Y invertito: posizione 1 = in alto
  function yPos(pos) { return PAD + ((pos - 1) / Math.max(maxPos - 1, 1)) * (H - PAD * 2); }

  const polyline = puntiCumulativi.map((p, i) => `${xPos(i)},${yPos(p.posizione)}`).join(" ");
  const area = n > 0
    ? `${xPos(0)},${H - PAD} ` + puntiCumulativi.map((p, i) => `${xPos(i)},${yPos(p.posizione)}`).join(" ") + ` ${xPos(n - 1)},${H - PAD}`
    : "";

  return (
    <main>
      <CampionatiHero titolo="Andamento Stagione" />
      <section className="section">
        <p className="state" style={{ marginBottom: "1rem", fontSize: "0.82rem" }}>
          Seleziona categoria e squadra per vedere l'andamento punti nel corso della stagione.
        </p>

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1.5rem" }}>
          <select className="all2-select" style={{ flex: 1, minWidth: "200px" }}
            value={selCat} onChange={(e) => setSelCat(e.target.value)}>
            <option value="">-- Categoria --</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>

          <select className="all2-select" style={{ flex: 1, minWidth: "200px" }}
            value={selSquadra} onChange={(e) => setSelSquadra(e.target.value)}
            disabled={!selCat}>
            <option value="">-- Squadra --</option>
            {squadre.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {selSquadra && puntiCumulativi.length === 0 && (
          <p className="state">Nessuna partita disponibile per questa squadra.</p>
        )}

        {puntiCumulativi.length > 0 && (
          <>
            {/* Grafico SVG */}
            <div className="andamento-chart-wrap">
              <svg viewBox={`0 0 ${W} ${H}`} className="andamento-chart">
                {/* Griglia orizzontale */}
                {[1, Math.ceil(maxPos / 2), maxPos].map((pos) => {
                  const y = yPos(pos);
                  return (
                    <g key={pos}>
                      <line x1={PAD} y1={y} x2={W - PAD} y2={y} stroke="#333" strokeWidth="0.5" />
                      <text x={PAD - 5} y={y + 4} fontSize="8" fill="#888" textAnchor="end">{pos}°</text>
                    </g>
                  );
                })}

                {/* Area */}
                {area && <polygon points={area} fill="rgba(212,175,55,0.12)" />}

                {/* Linea */}
                <polyline points={polyline} fill="none" stroke="#d4af37" strokeWidth="2" strokeLinejoin="round" />

                {/* Punti */}
                {puntiCumulativi.map((p, i) => (
                  <circle key={i} cx={xPos(i)} cy={yPos(p.posizione)}
                    r="4" fill={p.vinta ? "#d4af37" : "#555"} stroke="#0b0b0c" strokeWidth="1.5">
                    <title>{p.label} vs {p.avversario} ({p.risultato}) → {p.posizione}° su {p.totSquadre}</title>
                  </circle>
                ))}
              </svg>
            </div>

            {/* Elenco partite */}
            <table className="classifica-table" style={{ marginTop: "1.25rem" }}>
              <thead>
                <tr>
                  <th>#</th>
                  <th className="classifica-table__nome">Avversario</th>
                  <th>Set</th>
                  <th>Dettaglio</th>
                  <th>+Pt</th>
                  <th>Tot. Pt</th>
                  <th>Pos.</th>
                </tr>
              </thead>
              <tbody>
                {puntiCumulativi.map((p, i) => (
                  <tr key={i}>
                    <td className="classifica-table__pos">{i + 1}</td>
                    <td className="classifica-table__nome">{p.avversario}</td>
                    <td style={{ color: p.vinta ? "#d4af37" : "var(--text-dim)", whiteSpace: "nowrap" }}>{p.risultato}</td>
                    <td style={{ fontSize: "0.75rem", color: "var(--text-dim)", whiteSpace: "nowrap" }}>{p.dettaglioSet}</td>
                    <td style={{ color: p.vinta ? "#d4af37" : "var(--text-dim)", whiteSpace: "nowrap" }}>+{p.pts}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{p.totale}</td>
                    <td className="classifica-table__pts" style={{ whiteSpace: "nowrap" }}>{p.posizione}° / {p.totSquadre}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
    </main>
  );
}
function risultatoValido(r) {
  if (!r) return false;
  const parts = String(r).split("-");
  if (parts.length !== 2) return false;
  const a = parseInt(parts[0], 10), b = parseInt(parts[1], 10);
  if (isNaN(a) || isNaN(b)) return false;
  return !(a === 0 && b === 0);
}
function ClassificaPage() {
  // Normalizza le partite dal nuovo sistema (calendario_regionali + calendario_squadre)
  // nello stesso formato usato da risultatiData.matches
  function normalizzaPartiteNuove() {
    const risultato = [];

    // Da calendario_regionali.json (Serie C/D + giovanili)
    const campionatiReg = calendarioRegionaliData.campionati || [];
    const partiteReg = calendarioRegionaliData.partite || {};
    campionatiReg.forEach(camp => {
      const lista = partiteReg[camp.id] || [];
      lista.forEach(p => {
        if (!risultatoValido(p.risultato)) return;
        risultato.push({
          id: p.id,
          competition: camp.nome,
          home: p.casa,
          away: p.ospite,
          score: p.risultato,
          status: "disputata",
          data: p.data,
          giornata: p.giornata,
        });
      });
    });


    return risultato;
  }

  const matchesVecchi = (risultatiData.matches || []).filter((m) => m.status === "disputata" && isAllowedCategory(m.competition));
  // Le stesse partite possono arrivare da due fonti: si contano una volta sola
  const chiavePartita = (m) => [m.competition, m.home, m.away].map((x) => (x || "").toLowerCase().replace(/[^a-z0-9]/g, "")).join("|");
  const giaConteggiate = new Set(matchesVecchi.map(chiavePartita));
  const matchesNuovi = normalizzaPartiteNuove().filter((m) => !giaConteggiate.has(chiavePartita(m)));
  const matches = [...matchesVecchi, ...matchesNuovi];

  const byMacro = {};
  matches.forEach((m) => {
    const macro = getMacroCategory(m.competition) || m.competition;
    byMacro[macro] = byMacro[macro] || {};
    byMacro[macro][m.competition] = byMacro[macro][m.competition] || [];
    byMacro[macro][m.competition].push(m);
  });

  const macroCategories = Object.keys(byMacro).sort(
    (a, b) => competitionScore(a) - competitionScore(b)
  );

  // All'apertura si mostra subito una classifica (la prima categoria con risultati)
  const [selMacro, setSelMacro] = useState(macroCategories.includes("Serie C Femminile") ? "Serie C Femminile" : (macroCategories[0] || ""));
  const [selComp, setSelComp] = useState("");

  const compNames = selMacro ? Object.keys(byMacro[selMacro]) : [];

  useEffect(() => {
    setSelComp("");
    if (selMacro) {
      const comps = Object.keys(byMacro[selMacro]);
      if (comps.length === 1) setSelComp(comps[0]);
    }
  }, [selMacro]);

  const gironiDaMostrare = selMacro && selComp && byMacro[selMacro] && byMacro[selMacro][selComp]
    ? { [selComp]: byMacro[selMacro][selComp] }
    : selMacro && !selComp && byMacro[selMacro]
    ? byMacro[selMacro]
    : {};

  const gironeNames = Object.keys(gironiDaMostrare);
  const nomeSq = (n) => (n || "").replace(/\b[Aa]\.?\s?[Ss]\.?\s?[Dd]\.?(?=\s|$)/g, "").replace(/\s+/g, " ").trim()
    .toLowerCase().replace(/(^|[\s\-'])(\S)/g, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(Di|Del|Della|Dei|Da)\b(?!$)/g, (w) => w.toLowerCase());

  return (
    <main>
      <CampionatiHero titolo="Classifica" />
      <section className="section">
        <p className="state" style={{ marginBottom: "1rem", fontSize: "0.82rem" }}>
          Calcolata automaticamente dai risultati disponibili.
        </p>

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1.25rem" }}>
          <select className="all2-select" style={{ flex: 1, minWidth: "160px" }}
            value={selMacro} onChange={(e) => setSelMacro(e.target.value)}>
            <option value="">-- Categoria --</option>
            {macroCategories.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>

          <select className="all2-select" style={{ flex: 1, minWidth: "160px" }}
            value={selComp} onChange={(e) => setSelComp(e.target.value)}
            disabled={!selMacro || compNames.length <= 1}>
            <option value="">-- Tutti i gironi --</option>
            {compNames.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        {selMacro && gironeNames.length === 0 && (
          <p className="state">Nessun risultato disponibile.</p>
        )}

        {gironeNames.map((girone) => (
          <div key={girone} style={{ marginBottom: "2rem" }}>
            {gironeNames.length > 1 && (
              <h3 className="competition-block__title">{girone}</h3>
            )}
            <ClassificaInterattiva
              partite={gironiDaMostrare[girone] || []}
              nomeSq={nomeSq}
              onApriSquadra={(nome) => navigateTo("mia-squadra?squadra=" + encodeURIComponent(nome))}
            />
            <Suspense fallback={null}>
              <GraficiClassifica partite={gironiDaMostrare[girone] || []} nomeSq={nomeSq} />
            </Suspense>
          </div>
        ))}
      </section>
    </main>
  );
}

function CampiPage() {
  const campi = [
    { nome: "PalaTerni", citta: "Terni", lat: 42.560307, lng: 12.634431, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZNJ-DjGW-HFS7DlBb87jCeFLLsOFH9dswSUGLIbTDi-MfCxTgbPYHW2r70fa_R2zz2z5Zra8wCnjX4dvNMz0nVwnxYOmc5NeDaN20GylYhEzRN0O51W6rV20qnlTMsV5l3NK3QFTvNS1n2TrA=s200-w200-h150" },
    { nome: "Palazzetto Narni Scalo", citta: "Narni Scalo", lat: 42.537069, lng: 12.518616, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZM0GrM-FCir8_xCeFJQ0BNb6cax9DTIwIV3IxDHaDFbsrra87Oi0vCERYKOEciRDGf0OICe76f7OocGKn_I3PINMmEG8i6rG47G3l5UNbaLfnNW_blo8A86cQwC0QaVyk7lj9nkvjgGIzQw1lCGXzvWAQ=s200-w200-h150" },
    { nome: "Palazzetto Orvieto", citta: "Orvieto", lat: 42.72703, lng: 12.135012, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZNDwM_7T9RFegG-kUwc4gGkzoEqqW7WyNE9mSsKQCcu1TkKmOFH66dZYFzJRtWHV-pV139ipmgDDpV1NSgEmMIsXQCLGAhjH0iGk0P7FsDG9QzP3u3XKeMnEhbrpIHGmcnw2_PM0BKCtKwQ=s200-w200-h150" },
    { nome: "Palazzetto Trevi", citta: "Trevi", lat: 42.878906, lng: 12.753154, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZOt41DZeSbjgGDTeDe_i89IkoSnHC-43mLm-pKllHDdqN9qCfT0VOWd2x1kK1Q1lAzepVAlELDuu_WtZGyQxaqmJ9vt3thF1CCEy2neZ5HkhS84KYAktoQoJMypA6tRYkCrYw0pUfseSXAWlhs=s200-w200-h150" },
    { nome: "Palazzetto Marsciano", citta: "Marsciano", lat: 42.903978, lng: 12.337209, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZMTIXfaL9c6iedTBBahgFAv_4cSQz7mUmI84sKbHrEwmGE2ds3f65fkmbVFoT8DNa79wuipsL6K_G4K5QYxxqHdPdVRMbKd1Jxu-kelqgpdBhWWnYVyTdLrSMky3OA9dpROTWghqwqciGwYMg=s200-w200-h150" },
    { nome: "Palazzetto Città di Castello", citta: "Città di Castello", lat: 43.467502, lng: 12.249479, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZPbwK8z1ljpyrYcYqEW0PBkOXC9ssWxN-nj4hwpRRwHi72t3Aw4AWuSrSLfrUfK0ZwZ6iEscKIhdIJceaW8y5ho6j0kLSFpCq92VkAaHTXVsZTBzq-DUb7jINKQosiwGDfyK13n19P_u5JUXPNRMWOD=s200-w200-h150" },
    { nome: "Palarota - Spoleto", citta: "Spoleto", lat: 42.750896, lng: 12.733584, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZPPra324b8Pv-z6LR2tEfDdPBruSNm14lsgRERqaU49URQJwdeDlgic7APlEWL9yJa45FWzEPzBtJcdnIW3GOvSEwiaxcNNg3W32VeXPMVkSZl5-WGfaZ3saQbDOThC1omToRV3msktvmrRNr0=s200-w200-h150" },
    { nome: "Palazzetto Spello", citta: "Spello", lat: 42.984894, lng: 12.670096, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZOIm0ZCxJKx3SRPDPekqJCD1JT1Z-n6ndeNp-6PtbNYMtFrZUwkHyaTpSsNQ9516D0FlzM5DAtGEVi1NOWD_SNcsVvZWwJ_JrB26OykxpgkYPMey9PQMLsXJ4EHMObx4pomyFU-AlcpE5iNIA=s200-w200-h150" },
    { nome: "Pala Staccini - Umbertide", citta: "Umbertide", lat: 43.30172, lng: 12.343321, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZOaAWXODVVRPrXP72gZYZSXPwXJwAmrj5AjSrY-Vyr50uZLF9144zLIwul9Ah_WLkEUmNJ5Jmr2iHKIiNs6nbEFfGVTgUq-uc3rfYgcyXnQup0eH4N5O-3qENuPgcpQ-37eys0bcY-KqiTbgQ=s200-w200-h150" },
    { nome: "Palazzetto San Gemini", citta: "San Gemini", lat: 42.611422, lng: 12.548669, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZO5NasyHJaEHySZNAoh0slmTW7qrNaWNZgAXcyS05UvIbvd7Y85biigkKzrFlOIZcBeDVXRDxWM29sgVEcKLVFsyKFCiIIFX1lh_CTW5Yzo7J8SRJyMri3vSnVbTI8lOTkFrv4jo_65flo-yVc=s200-w200-h150" },
    { nome: "Palazzetto San Mariano", citta: "San Mariano", lat: 43.083763, lng: 12.306061, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZNkPsHYQNbmgKZo7saDsEK9kU_u00-RbhaXSJuwdcCndhKbnr3qdkJ9_EnS2fyS6A16v-4GH8XtdaNEHmASQ1cHV6zl6Qxof0USVFcNmzH4r7L2ENGXIpjco8xKkXEpuzatoCem2sW7Xy8r9gQy4LS4Ww=s200-w200-h150" },
    { nome: "Palazzetto Deruta", citta: "Deruta", lat: 42.97851, lng: 12.415747, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZOMWDaOIV_tSekbmrt7VriMucq44IU8rNce7Sy6vor1LmSoEy3Lrdm0FtQyCUPlaFHVJ0ssxdWBLqSKYA_ID4OvxktEX8o-Lu7FCmIw_f7-J3JYkqzHOFNVDnnK0fwiERI2phE3rp76n19bbg=s200-w200-h150" },
    { nome: "Palazzetto Chiusi", citta: "Chiusi", lat: 42.985252, lng: 11.947817, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZOUDQaStc2fjRZ5j8Q5ssrZ-OJ1VUqfVzWZGcN-mFDGnAuL9IM9ngC1tquwJTexIQc2XfFpjikaVhhoeZh26fYRXw0fk8RG_Sjk_93_RigaNz-804aS71lwzeQMUXfwYbYPNO5cWtgg_fnj4A=s200-w200-h150" },
    { nome: "Polisportiva Tavernelle", citta: "Tavernelle", lat: 43.001182, lng: 12.15236, foto: null },
    { nome: "PalaSIR - S. Maria degli Angeli", citta: "S. Maria degli Angeli", lat: 43.057608, lng: 12.572572, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZN6wG-5QDk5bDtr0_-4Kxf5O4wmlIQsZkIbX57Bfcq8CjElFY4LTH7g7FjEIGMCMd_wI9NSGh-QKXS7igCb0XeFwPPwr_lb8njVHn70GX1-OOLdUjwVnWTMVxglBnnoCNmSzUFVV2HCg2br=s200-w200-h150" },
    { nome: "Palazzetto Magione", citta: "Magione", lat: 43.134102, lng: 12.205094, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZO7e73STiZOsg_pshbipXRaIWUBZ12i18C9F026-PpWyscJ4Tyslp1f1vBWtTCPiz-wmwvRpBKjxfKylgDc-Kr1MWlMavoZf6y7KAgoHYKUK_bkpp8XcnR96I8vAiuDR3a38JBbPU_vmXQW4zw=s200-w200-h150" },
    { nome: "Palazzetto Corciano", citta: "Corciano", lat: 43.129739, lng: 12.284854, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZNj0r7hbsEsVZhjijPlOlkxzbr-IfFEHVAsZKBQJEw62r8PotacnqvLYXi5V2mnXb5TN8rurs9GGCVAO28dgLTHdrxGLrmZtGdIrBR2YORbYSa7kjOXStLd8HEuJZFUx0kNVmTrTvHFCNmg9eh05wOhew=s200-w200-h150" },
    { nome: "Palazzetto Fossato di Vico", citta: "Fossato di Vico", lat: 43.29342, lng: 12.755487, foto: "https://lh3.googleusercontent.com/place-photos/AJRVUZPyrN5haDqjSgdonWzybgztRtiamMyUs8yWq5bX_sJ8ni0pyreXfhvaYSF_6tfRBRSjT46DMRCVHUjzpqlsPCzbO18D_IGTKi9XA4gq5jFqinegP8XvcFUW4DrrG3mX48ExV4o1StTeQn1DwQ=s200-w200-h150" },
  ];

  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Campi in Umbria</h2>
        <p className="state" style={{ marginBottom: "1rem", fontSize: "0.82rem" }}>
          {campi.length} palazzetti dove si gioca a pallavolo in Umbria.
        </p>
        <ul className="campi-list" style={{ marginTop: "1.5rem" }}>
          {campi.map((c, i) => (
            <li key={i} className="campi-item">
              {c.foto ? (
                <img className="campi-item__foto" src={c.foto} alt={c.nome} loading="lazy" />
              ) : (
                <div className="campi-item__foto campi-item__foto--placeholder"><img src="/logo-pva.svg" alt="" style={{ width: "55%" }} /></div>
              )}
              <div className="campi-item__info">
                <span className="campi-item__nome">{c.nome}</span>
                <span className="campi-item__citta">{c.citta}</span>
              </div>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`}
                target="_blank"
                rel="noreferrer"
                className="campi-maps-link"
              >
                Maps →
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function NotFoundPage() {
  return (
    <main>
      <section className="section" style={{ textAlign: "center", padding: "4rem 1rem" }}>
        <img src="/logo-pva.svg" alt="" style={{ width: "96px", marginBottom: "1rem" }} />
        <h2 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: "3rem", color: "var(--gold)", letterSpacing: "0.06em", margin: "0 0 0.5rem" }}>
          Pagina non trovata
        </h2>
        <p style={{ color: "var(--text-dim)", marginBottom: "1.5rem" }}>
          La pagina che cerchi non esiste o è stata spostata.
        </p>
        <a href="/" className="sponsor-cta" style={{ fontSize: "0.9rem" }}>
          Torna alla homepage →
        </a>
      </section>
    </main>
  );
}

function HeadToHeadPage() {
  const matches = (risultatiData.matches || []).filter(
    (m) => m.status === "disputata" && m.score
  );

  // Categorie disponibili (escludi solo U12 e U13)
  const categorieSet = new Set();
  matches.forEach((m) => {
    const lower = (m.competition || "").toLowerCase();
    if (lower.includes("under 12") || lower.includes("u12") || lower.includes("under12")) return;
    if (lower.includes("under 13") || lower.includes("u13") || lower.includes("under13")) return;
    categorieSet.add(getMacroCategory(m.competition));
  });
  const categorie = Array.from(categorieSet).sort((a, b) => competitionScore(a) - competitionScore(b));

  const [selCat, setSelCat] = useState("");
  const [squadra1, setSquadra1] = useState("");
  const [squadra2, setSquadra2] = useState("");

  const matchesFiltrati = matches.filter((m) => {
    const lower = (m.competition || "").toLowerCase();
    if (lower.includes("under 12") || lower.includes("u12")) return false;
    if (lower.includes("under 13") || lower.includes("u13")) return false;
    if (selCat && getMacroCategory(m.competition) !== selCat) return false;
    return true;
  });

  const squadreSet = new Set();
  matchesFiltrati.forEach((m) => { squadreSet.add(m.home); squadreSet.add(m.away); });
  const squadre = Array.from(squadreSet).sort();

  useEffect(() => { setSquadra1(""); setSquadra2(""); }, [selCat]);

  const scontri = matchesFiltrati.filter(
    (m) =>
      (m.home === squadra1 && m.away === squadra2) ||
      (m.home === squadra2 && m.away === squadra1)
  );

  let v1 = 0, v2 = 0, set1 = 0, set2 = 0;
  scontri.forEach((m) => {
    const parts = (m.score || "").split("-");
    if (parts.length !== 2) return;
    const s1 = parseInt(parts[0]), s2 = parseInt(parts[1]);
    if (isNaN(s1) || isNaN(s2)) return;
    const home1 = m.home === squadra1;
    const ms1 = home1 ? s1 : s2;
    const ms2 = home1 ? s2 : s1;
    set1 += ms1; set2 += ms2;
    if (ms1 > ms2) v1++; else v2++;
  });

  return (
    <main>
      <CampionatiHero titolo="Head to Head" />
      <section className="section">
        <h2 className="feed-heading">Head to Head</h2>
        <p className="state" style={{ marginBottom: "1.25rem", fontSize: "0.82rem" }}>
          Confronta i precedenti tra due squadre. Filtra per categoria per risultati più precisi.
        </p>

        {/* Filtri */}
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1.25rem", alignItems: "center" }}>
          <select className="all2-select" style={{ flex: 1, minWidth: "160px" }}
            value={selCat} onChange={(e) => setSelCat(e.target.value)}>
            <option value="">-- Tutte le categorie --</option>
            {categorie.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="all2-select" style={{ flex: 1, minWidth: "180px" }}
            value={squadra1} onChange={(e) => setSquadra1(e.target.value)}>
            <option value="">-- Prima squadra --</option>
            {squadre.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <span style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: "1.2rem", color: "var(--gold)" }}>VS</span>
          <select className="all2-select" style={{ flex: 1, minWidth: "180px" }}
            value={squadra2} onChange={(e) => setSquadra2(e.target.value)}>
            <option value="">-- Seconda squadra --</option>
            {squadre.filter((s) => s !== squadra1).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {squadra1 && squadra2 && (
          <>
            {scontri.length === 0 ? (
              <p className="state">Nessun precedente tra queste due squadre nei dati disponibili.</p>
            ) : (
              <>
                <div className="h2h-summary">
                  <div className="h2h-summary__team">
                    <span className="h2h-summary__nome">{squadra1}</span>
                    <span className="h2h-summary__vittorie">{v1}</span>
                    <span className="h2h-summary__label">vittorie</span>
                    <span className="h2h-summary__set">{set1} set</span>
                  </div>
                  <div className="h2h-summary__center">
                    <span className="h2h-summary__totale">{scontri.length} incontri</span>
                  </div>
                  <div className="h2h-summary__team h2h-summary__team--right">
                    <span className="h2h-summary__nome">{squadra2}</span>
                    <span className="h2h-summary__vittorie">{v2}</span>
                    <span className="h2h-summary__label">vittorie</span>
                    <span className="h2h-summary__set">{set2} set</span>
                  </div>
                </div>

                <div className="h2h-bar">
                  <div className="h2h-bar__fill h2h-bar__fill--left"
                    style={{ width: `${scontri.length > 0 ? (v1 / scontri.length) * 100 : 50}%` }} />
                  <div className="h2h-bar__fill h2h-bar__fill--right"
                    style={{ width: `${scontri.length > 0 ? (v2 / scontri.length) * 100 : 50}%` }} />
                </div>

                <h3 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: "1rem", letterSpacing: "0.05em", color: "var(--gold-bright)", margin: "1.5rem 0 0.75rem" }}>
                  Tutti gli incontri
                </h3>
                <table className="classifica-table">
                  <thead>
                    <tr>
                      <th className="classifica-table__nome">Campionato</th>
                      <th>Giornata</th>
                      <th className="classifica-table__nome">Casa</th>
                      <th>Risultato</th>
                      <th className="classifica-table__nome">Ospite</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scontri.map((m, i) => {
                      const parts = (m.score || "").split("-");
                      const s1p = parseInt(parts[0]), s2p = parseInt(parts[1]);
                      const homeVince = s1p > s2p;
                      return (
                        <tr key={i}>
                          <td className="classifica-table__nome" style={{ fontSize: "0.75rem" }}>
                            {getMacroCategory(m.competition)}
                          </td>
                          <td style={{ fontSize: "0.75rem", whiteSpace: "nowrap" }}>{m.giornata}</td>
                          <td className="classifica-table__nome" style={{ fontWeight: homeVince ? 700 : 400 }}>
                            {m.home}
                          </td>
                          <td className="classifica-table__pts" style={{ whiteSpace: "nowrap" }}>{m.score}<br /><ParzialiSet parziali={parzialiPerGara(m.competition, m.home, m.away)} stile={{ fontSize: "0.68rem", fontWeight: 400 }} /></td>
                          <td className="classifica-table__nome" style={{ fontWeight: !homeVince ? 700 : 400 }}>
                            {m.away}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}

function ChiSiamoPage() {
  return (
    <main>
      {/* Hero */}
      <div className="chi-siamo-hero">
        <div className="chi-siamo-hero__content">
          <p className="chi-siamo-hero__label">La nostra storia</p>
          <h2 className="chi-siamo-hero__titolo">Chi siamo</h2>
          <p className="chi-siamo-hero__sub">Il volley umbro ha finalmente il suo punto di riferimento</p>
        </div>
      </div>

      <section className="section">
        <div className="chi-siamo-layout">

          {/* Storia */}
          <div className="chi-siamo-blocco">
            <h3 className="chi-siamo-blocco__titolo">Come è nato PallaVolleyAmo</h3>
            <p className="chi-siamo-blocco__testo">
              PallaVolleyAmo nasce da una passione semplice e concreta: quella di un allenatore umbro
              che sentiva il bisogno di avere uno spazio dedicato alla pallavolo della propria regione.
              Tutto è cominciato da una pagina Facebook, un luogo informale dove condividere notizie,
              risultati e aggiornamenti sul volley umbro con chi, come noi, vive questo sport ogni giorno.
            </p>
            <p className="chi-siamo-blocco__testo">
              Con il tempo è cresciuta l'idea di fare qualcosa di più strutturato: un sito vero,
              accessibile a tutti, che raccogliesse in un unico posto tutto quello che un appassionato
              di pallavolo umbra potrebbe cercare — dai risultati dei campionati regionali alle schede
              tecniche per gli allenatori, dal mercato giocatori alle notizie nazionali.
            </p>
          </div>

          {/* Missione */}
          <div className="chi-siamo-blocco chi-siamo-blocco--gold">
            <h3 className="chi-siamo-blocco__titolo">La nostra missione</h3>
            <p className="chi-siamo-blocco__testo">
              Vogliamo diventare il punto di riferimento per allenatori, giocatori, dirigenti e
              appassionati di pallavolo in Umbria e non solo. Un sito che aggiorni automaticamente
              ogni giorno, che offra contenuti tecnici di qualità, che metta in contatto chi cerca
              squadra con chi cerca giocatori, e che racconti il volley umbro con la stessa passione
              con cui lo viviamo noi in palestra.
            </p>
          </div>

          {/* Cosa offriamo */}
          <div className="chi-siamo-blocco">
            <h3 className="chi-siamo-blocco__titolo">Cosa trovi su PallaVolleyAmo</h3>
            <div className="chi-siamo-grid">
              {[
                { titolo: "Notizie", desc: "Aggiornamenti quotidiani sulla pallavolo nazionale e umbra" },
                { titolo: "Risultati e classifiche", desc: "Tutti i campionati FIPAV Umbria aggiornati automaticamente ogni giorno" },
                { titolo: "Schede tecniche", desc: "Fondamentali, esercizi, sedute tipo e sistemi di gioco per allenatori" },
                { titolo: "Mercato Umbria", desc: "Bacheca per giocatori che cercano squadra e società che cercano giocatori" },
                { titolo: "Allenatori", desc: "Curriculum e notizie sui grandi allenatori del volley italiano" },
                { titolo: "Statistiche", desc: "Andamento stagione, head to head e analisi dei campionati regionali" },
              ].map((item, i) => (
                <div key={i} className="chi-siamo-feature">
                  <div>
                    <div className="chi-siamo-feature__titolo">{item.titolo}</div>
                    <div className="chi-siamo-feature__desc">{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Contatti */}
          <div className="chi-siamo-blocco">
            <h3 className="chi-siamo-blocco__titolo">Contattaci</h3>
            <p className="chi-siamo-blocco__testo">
              Hai suggerimenti, vuoi segnalare un risultato, proporre una collaborazione o
              diventare sponsor? Siamo qui.
            </p>
            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "1rem" }}>
              <a href="mailto:pallavolleyamo@libero.it" className="sponsor-cta" style={{ fontSize: "0.85rem" }}>
                Scrivici
              </a>
              <a href="https://www.facebook.com/profile.php?id=136699049531253" target="_blank" rel="noreferrer"
                className="sponsor-cta" style={{ fontSize: "0.85rem", background: "#1877f2" }}>
                Facebook PallaVolleyAmo
              </a>
            </div>
          </div>

        </div>
      </section>
    </main>
  );
}

function MercatoPage({ subscribed }) {
  const [tab, setTab] = useState("giocatori");
  const [filtroRuolo, setFiltroRuolo] = useState("Tutti");
  const [tipoAnnuncio, setTipoAnnuncio] = useState("giocatore");
  const [consensoMercato, setConsensoMercato] = useState(false);
  const [form, setForm] = useState({ nome: "", ruolo: "", categoria: "", provincia: "", contatto: "", note: "" });
  const [status, setStatus] = useState("idle");

  // Annunci approvati - aggiungi qui quelli che arrivano via email
  const annunciGiocatori = mercatoData.giocatori || [];
  const annunciSocieta = mercatoData.societa || [];

  const ruoli = ["Tutti", "Palleggiatore", "Schiacciatore", "Centrale", "Opposto", "Libero"];

  function matchRuolo(r) {
    if (filtroRuolo === "Tutti") return true;
    return (r || "").toLowerCase().includes(filtroRuolo.toLowerCase().slice(0, 6));
  }

  const giocatoriFiltrati = annunciGiocatori.filter((a) => matchRuolo(a.ruolo));
  const societaFiltrate = annunciSocieta.filter((a) => matchRuolo(a.ruolo));

 function handleSubmit(e) {
    e.preventDefault();
    if (!consensoMercato) return;
    setStatus("sending");
fetch("https://formspree.io/f/xjgnwrwd", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: tipoAnnuncio, ...form }),
    })
      .then(() => setStatus("done"))
      .catch(() => setStatus("error"));
  }
  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Mercato Umbria</h2>
        <p className="state" style={{ marginBottom: "1.25rem", fontSize: "0.82rem" }}>
          La bacheca del volley umbro: giocatori che cercano squadra e societa che cercano giocatori.
        </p>

        {/* Tab */}
        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.25rem", flexWrap: "wrap" }}>
          <button
            className={`lavagna-btn ${tab === "giocatori" ? "lavagna-btn--active" : ""}`}
            style={{ fontSize: "0.8rem", padding: "0.5rem 1rem" }}
            onClick={() => setTab("giocatori")}
          >
            Giocatori disponibili ({annunciGiocatori.length})
          </button>
          <button
            className={`lavagna-btn ${tab === "societa" ? "lavagna-btn--active" : ""}`}
            style={{ fontSize: "0.8rem", padding: "0.5rem 1rem" }}
            onClick={() => setTab("societa")}
          >
            Societa che cercano ({annunciSocieta.length})
          </button>
          <button
            className={`lavagna-btn ${tab === "pubblica" ? "lavagna-btn--active" : ""}`}
            style={{ fontSize: "0.8rem", padding: "0.5rem 1rem" }}
            onClick={() => setTab("pubblica")}
          >
            + Pubblica annuncio
          </button>
        </div>

        {/* Filtro ruolo */}
        {tab !== "pubblica" && (
          <div className="all2-select-wrap" style={{ marginBottom: "1.25rem", maxWidth: "260px" }}>
            <select className="all2-select" value={filtroRuolo} onChange={(e) => setFiltroRuolo(e.target.value)}>
              {ruoli.map((r) => <option key={r} value={r}>{r === "Tutti" ? "Tutti i ruoli" : r}</option>)}
            </select>
          </div>
        )}

        {/* Tab Giocatori */}
        {tab === "giocatori" && (
          <div className="mercato-lista">
            {giocatoriFiltrati.length === 0 && <p className="state">Nessun annuncio per questo ruolo.</p>}
            {giocatoriFiltrati.map((a, i) => (
              <div key={i} className="mercato-card">
                <div className="mercato-card__header">
                  <span className="mercato-card__nome">{a.nome}</span>
                  <span className="mercato-card__badge mercato-card__badge--oro">{a.ruolo}</span>
                  <span className="mercato-card__data">{a.data}</span>
                </div>
                <div className="mercato-card__dettagli">
                  <span>{a.eta}</span> · <span>{a.categoria}</span> · <span>{a.provincia}</span>
                </div>
                <p className="mercato-card__note">{a.note}</p>
                <a
                  href="mailto:pallavolleyamo@libero.it?subject=Contatto%20annuncio%20mercato"
                  className="mercato-card__contatto"
                >
                  Contatta tramite la redazione →
                </a>
              </div>
            ))}
          </div>
        )}

        {/* Tab Societa */}
        {tab === "societa" && (
          <div className="mercato-lista">
            {societaFiltrate.length === 0 && <p className="state">Nessun annuncio per questo ruolo.</p>}
            {societaFiltrate.map((a, i) => (
              <div key={i} className="mercato-card">
                <div className="mercato-card__header">
                  <span className="mercato-card__nome">{a.squadra}</span>
                  <span className="mercato-card__badge mercato-card__badge--rosso">Cerca: {a.ruolo}</span>
                  <span className="mercato-card__data">{a.data}</span>
                </div>
                <div className="mercato-card__dettagli">
                  <span>{a.categoria}</span> · <span>{a.provincia}</span>
                </div>
                <p className="mercato-card__note">{a.note}</p>
                <a
                  href="mailto:pallavolleyamo@libero.it?subject=Contatto%20annuncio%20mercato"
                  className="mercato-card__contatto"
                >
                  Contatta tramite la redazione →
                </a>
              </div>
            ))}
          </div>
        )}

        {/* Tab Pubblica */}
        {tab === "pubblica" && (
          <div>
            {!subscribed ? (
              <div className="commenti-locked">
                <p>Per pubblicare un annuncio devi essere iscritto al sito.</p>
                <a href="/iscrizione" className="sponsor-cta" style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}>
                  Iscriviti ora →
                </a>
              </div>
            ) : status === "done" ? (
              <p className="state" style={{ color: "var(--gold)" }}>
                Annuncio inviato! Sara pubblicato dopo la verifica della redazione.
              </p>
            ) : (
              <form name="mercato" method="POST" data-netlify="true" onSubmit={handleSubmit}>
                <input type="hidden" name="form-name" value="mercato" />
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxWidth: "480px" }}>
                  <div className="all2-select-wrap">
                    <select className="all2-select" value={tipoAnnuncio} onChange={(e) => setTipoAnnuncio(e.target.value)}>
                      <option value="giocatore">Sono un giocatore / giocatrice — cerco squadra</option>
                      <option value="societa">Siamo una societa — cerchiamo giocatori</option>
                    </select>
                  </div>
                  <input className="coach-ai-input" type="text" placeholder={tipoAnnuncio === "giocatore" ? "Nome (es. Giulia B.)" : "Nome societa"}
                    value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required />
                  <input className="coach-ai-input" type="text" placeholder={tipoAnnuncio === "giocatore" ? "Ruolo (es. Palleggiatrice)" : "Ruolo cercato"}
                    value={form.ruolo} onChange={(e) => setForm({ ...form, ruolo: e.target.value })} required />
                  <input className="coach-ai-input" type="text" placeholder="Categoria (es. Serie D)"
                    value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} required />
                  <input className="coach-ai-input" type="text" placeholder="Provincia (Perugia / Terni)"
                    value={form.provincia} onChange={(e) => setForm({ ...form, provincia: e.target.value })} required />
                  <input className="coach-ai-input" type="text" placeholder="Contatto (email o telefono - non sara pubblicato)"
                    value={form.contatto} onChange={(e) => setForm({ ...form, contatto: e.target.value })} required />
                  <textarea className="redazione-textarea" rows={3} placeholder="Note (disponibilita, esperienza...)"
                    value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                  <label style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem", fontSize: "0.78rem", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={consensoMercato}
                      onChange={(e) => setConsensoMercato(e.target.checked)}
                      required
                      style={{ marginTop: "0.2rem" }}
                    />
                    <span>
                      Accetto il trattamento dei miei dati secondo la{" "}
                      <a href="/privacy" style={{ color: "var(--gold)" }}>Privacy Policy</a>
                    </span>
                  </label>
                  <button type="submit" className="coach-ai-btn" style={{ alignSelf: "flex-start" }}
                    disabled={status === "sending" || !consensoMercato}>
                    {status === "sending" ? "Invio..." : "Invia annuncio"}
                  </button>
                  <p style={{ fontSize: "0.7rem", color: "var(--text-dim)" }}>
                    Il contatto non viene pubblicato: chi risponde all'annuncio scrive alla redazione, che inoltra il messaggio.
                  </p>
                </div>
              </form>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

function CommentiPage({ subscribed }) {
  const [nome, setNome] = useState("");
  const [testo, setTesto] = useState("");
  const [status, setStatus] = useState("idle");
  const [filtro, setFiltro] = useState("");

  // Commenti approvati (aggiunti manualmente nel file)
  const commentiApprovati = [
    { nome: "Marco R.", data: "2 luglio 2026", testo: "Sito fantastico! Finalmente un riferimento per il volley umbro. Complimenti per l'aggiornamento quotidiano.", categoria: "Complimento" },
    { nome: "Laura M.", data: "5 luglio 2026", testo: "Ottima la sezione fondamentali, molto utile per gli allenatori. Aggiungete anche video dimostrativi!", categoria: "Suggerimento" },
    { nome: "Andrea T.", data: "8 luglio 2026", testo: "Bello vedere i risultati della serie D in tempo reale. Continuate così!", categoria: "Complimento" },
  ];

  const categorie = ["Tutti", ...new Set(commentiApprovati.map((c) => c.categoria))];
  const commentiFiltrati = filtro && filtro !== "Tutti"
    ? commentiApprovati.filter((c) => c.categoria === filtro)
    : commentiApprovati;

  function handleSubmit(e) {
    e.preventDefault();
    if (!nome.trim() || !testo.trim()) return;
    setStatus("sending");
   fetch("https://formspree.io/f/xbdnoyow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, testo }),
    })
      .then(() => setStatus("done"))
      .catch(() => setStatus("error"));
  }

  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Commenti e Suggerimenti</h2>

        {/* Elenco commenti approvati */}
        <div style={{ marginBottom: "2rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginBottom: "1rem" }}>
            <h3 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: "1rem", letterSpacing: "0.05em", color: "var(--gold-bright)", margin: 0 }}>
              Commenti ({commentiApprovati.length})
            </h3>
            <select className="all2-select" style={{ maxWidth: "180px" }}
              value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              {categorie.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="commenti-lista">
            {commentiFiltrati.map((c, i) => (
              <div key={i} className="commento-card">
                <div className="commento-card__header">
                  <span className="commento-card__nome">{c.nome}</span>
                  <span className="commento-card__badge">{c.categoria}</span>
                  <span className="commento-card__data">{c.data}</span>
                </div>
                <p className="commento-card__testo">{c.testo}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Form invio commento (solo iscritti) */}
        <div className="commenti-form-wrap">
          <h3 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: "1rem", letterSpacing: "0.05em", color: "var(--gold-bright)", margin: "0 0 1rem" }}>
            Lascia un commento
          </h3>

          {!subscribed ? (
            <div className="commenti-locked">
              <p>Per lasciare un commento devi essere iscritto al sito.</p>
              <a href="/iscrizione" className="sponsor-cta" style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}>
                Iscriviti ora →
              </a>
            </div>
          ) : status === "done" ? (
            <p className="state" style={{ color: "var(--gold)" }}>
              Grazie! Il tuo commento è stato inviato e sarà pubblicato dopo approvazione.
            </p>
          ) : (
            <form name="commenti" method="POST" data-netlify="true" onSubmit={handleSubmit}>
              <input type="hidden" name="form-name" value="commenti" />
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxWidth: "480px" }}>
                <input
                  className="coach-ai-input"
                  type="text"
                  name="nome"
                  placeholder="Il tuo nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required
                />
                <textarea
                  className="redazione-textarea"
                  name="testo"
                  placeholder="Scrivi il tuo commento o suggerimento..."
                  value={testo}
                  onChange={(e) => setTesto(e.target.value)}
                  rows={4}
                  required
                />
                <button type="submit" className="coach-ai-btn" style={{ alignSelf: "flex-start" }}
                  disabled={status === "sending"}>
                  {status === "sending" ? "Invio..." : "Invia commento"}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

function NostriSponsorPage() {
  const sponsorAttivi = [
    {
      nome: "Fisiolab Terni",
      logo: "/sponsor-fisiolab.png",
      url: "https://fisiolabterni.it/",
      desc: "Centro di fisioterapia e riabilitazione a Terni. Specializzato nel trattamento degli infortuni sportivi e nella preparazione atletica.",
      categoria: "Salute e Sport",
    },
    {
      nome: "Enertoscana",
      logo: "/sponsor-enertoscana.png",
      url: "https://enertoscana.it/",
      desc: "Soluzioni energetiche per privati e aziende. Partner affidabile per la gestione dell'energia in Toscana e Umbria.",
      categoria: "Energia",
    },
  ];

  return (
    <main>
      <div className="campionati-hero">
        <div className="campionati-hero__overlay">
          <h2 className="campionati-hero__titolo">I Nostri Sponsor</h2>
          <p className="campionati-hero__sub">I partner che sostengono il volley umbro</p>
        </div>
      </div>

      <section className="section">
        <div className="sponsor-attivi-grid" style={{ maxWidth: "800px" }}>
          {sponsorAttivi.map((s, i) => (
            <a key={i} href={s.url} target="_blank" rel="noreferrer" className="sponsor-attivo-card">
              <div className="sponsor-attivo-card__logo-wrap">
                <img src={s.logo} alt={s.nome} className="sponsor-attivo-card__logo" />
              </div>
              <div className="sponsor-attivo-card__body">
                <div className="sponsor-attivo-card__categoria">{s.categoria}</div>
                <h4 className="sponsor-attivo-card__nome">{s.nome}</h4>
                <p className="sponsor-attivo-card__desc">{s.desc}</p>
                <span className="sponsor-attivo-card__cta">Visita il sito →</span>
              </div>
            </a>
          ))}
        </div>

        <div className="sponsor-vuoi-wrap">
          <p className="sponsor-vuoi__testo">Vuoi comparire qui?</p>
          <a href="/sponsor" className="sponsor-cta">
             Diventa sponsor
          </a>
        </div>
      </section>
    </main>
  );
}

function SponsorPage() {
  const sponsorAttivi = [
    {
      nome: "Fisiolab Terni",
      logo: "/sponsor-fisiolab.png",
      url: "https://fisiolabterni.it/",
      desc: "Centro di fisioterapia e riabilitazione a Terni. Specializzato nel trattamento degli infortuni sportivi e nella preparazione atletica.",
      categoria: "Salute e Sport",
    },
    {
      nome: "Enertoscana",
      logo: "/sponsor-enertoscana.png",
      url: "https://enertoscana.it/",
      desc: "Soluzioni energetiche per privati e aziende. Partner affidabile per la gestione dell'energia in Toscana e Umbria.",
      categoria: "Energia",
    },
  ];

  const numeri = [
    { n: "circa 150", t: "visitatori del sito negli ultimi 30 giorni" },
    { n: "84%", t: "dei visitatori viene dall'Italia" },
    { n: "61%", t: "legge il sito da telefono" },
    { n: "841", t: "visualizzazioni della pagina Facebook in 28 giorni" },
    { n: "44", t: "follower della pagina Facebook" },
  ];

  const vantaggi = [
    { titolo: "Pubblico mirato", testo: "Chi arriva cerca risultati, calendario e classifiche della propria squadra: giocatori, famiglie, allenatori e dirigenti del volley umbro." },
    { titolo: "Aggiornato ogni giorno", testo: "Il sito si aggiorna ogni giorno in modo automatico, con risultati e notizie di tutti i campionati regionali." },
    { titolo: "Il tuo nome in un posto preciso", testo: "Il tuo logo e il link al tuo sito compaiono in un riquadro a rotazione in fondo alle pagine e nella pagina dedicata agli sponsor." },
    { titolo: "Un progetto che cresce", testo: "Il sito è nuovo e in crescita. Chi sceglie di esserci adesso entra tra i primi partner." },
  ];

  return (
    <main>
      {/* Hero immagine */}
      <div className="sponsor-hero">
        <div className="sponsor-hero__overlay">
          <h2 className="sponsor-hero__titolo">Sponsor</h2>
          <p className="sponsor-hero__sub">
            I partner che sostengono il volley umbro
          </p>
        </div>
      </div>

      <section className="section">

        <p className="sponsor-intro">
          <strong>PallaVolleyAmo</strong> è il punto di riferimento per la pallavolo in Umbria —
          notizie, risultati, classifiche e calendario dei campionati regionali.
          Associa il tuo brand a questo progetto e raggiungi un pubblico appassionato di pallavolo, vicino al territorio.
        </p>

        {/* Numeri */}
        <h3 className="sponsor-section-title">I nostri numeri</h3>
        <div className="sponsor-grid">
          {numeri.map((x, i) => (
            <div key={i} className="sponsor-card">
              <h4 className="sponsor-card__titolo" style={{ fontSize: "1.6rem" }}>{x.n}</h4>
              <p className="sponsor-card__testo">{x.t}</p>
            </div>
          ))}
        </div>
        <p className="sponsor-intro" style={{ fontSize: "0.8rem", opacity: 0.75 }}>Dati aggiornati al 22 ottobre 2026: statistiche del sito e della pagina Facebook.</p>

        {/* Vantaggi */}
        <div className="sponsor-grid">
          {vantaggi.map((v, i) => (
            <div key={i} className="sponsor-card">
              <h4 className="sponsor-card__titolo">{v.titolo}</h4>
              <p className="sponsor-card__testo">{v.testo}</p>
            </div>
          ))}
        </div>

        {/* Pacchetti */}
        <h3 className="sponsor-section-title">Formule disponibili</h3>
        <div className="sponsor-pacchetti">
          <div className="sponsor-pacco">
            <div className="sponsor-pacco__nome">Presenza</div>
            <ul className="sponsor-pacco__lista">
              <li>Logo e link a rotazione in fondo alle pagine</li>
              <li>Scheda nella pagina "I nostri sponsor"</li>
              <li>Prezzo su richiesta</li>
            </ul>
          </div>
          <div className="sponsor-pacco sponsor-pacco--gold">
            <div className="sponsor-pacco__badge">Più completa</div>
            <div className="sponsor-pacco__nome">Presenza e Facebook</div>
            <ul className="sponsor-pacco__lista">
              <li>Tutto quanto incluso in Presenza</li>
              <li>Un post dedicato sulla pagina Facebook</li>
              <li>Prezzo su richiesta</li>
            </ul>
          </div>
          <div className="sponsor-pacco">
            <div className="sponsor-pacco__nome">Sezione</div>
            <ul className="sponsor-pacco__lista">
              <li>Il tuo nome su uno spazio fisso, per esempio "Il match da non perdere, offerto da..."</li>
              <li>Tutto quanto incluso in Presenza e Facebook</li>
              <li>Prezzo su richiesta</li>
            </ul>
          </div>
        </div>

        {/* Contatto */}
        <h3 className="sponsor-section-title">Contattaci</h3>
        <p className="sponsor-intro" style={{ marginBottom: "1.25rem" }}>
          Scrivici per conoscere i prezzi e concordare la soluzione più adatta alla tua attività.
        </p>
        <a
          href="mailto:pallavolleyamo@libero.it?subject=Richiesta%20sponsorizzazione%20PallaVolleyAmo"
          className="sponsor-cta"
        >
          Scrivici a pallavolleyamo@libero.it
        </a>
      </section>
    </main>
  );
}

function IscrizionePage({ subscribed, subscribe, unsubscribe }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [consenso, setConsenso] = useState(false);
  const [newsletter, setNewsletter] = useState(false);
  const [status, setStatus] = useState("idle"); // idle | sending | done | error
  const [trappola, setTrappola] = useState(""); // campo nascosto: lo riempiono solo i robot
  const apertaIl = React.useRef(Date.now());

  function handleSubmit(e) {
    e.preventDefault();
    if (!consenso) return;
    // anti-robot: campo trappola riempito, form compilato in meno di 3 secondi, email non valida
    const troppoVeloce = Date.now() - apertaIl.current < 3000;
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
    if (trappola || troppoVeloce || !emailOk) {
      if (trappola || troppoVeloce) { setStatus("done"); return; } // al robot si finge che sia andata bene, senza sbloccare nulla
      setStatus("error");
      return;
    }
    setStatus("sending");

    archivioRpc("iscritti_aggiungi", { p_nome: nome.trim().slice(0, 80), p_email: email.trim().slice(0, 120), p_newsletter: !!newsletter }).catch(() => {});

    fetch("https://formspree.io/f/xrenqkbd", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        _subject: "Nuova iscrizione - PallaVolleyAmo",
        nome: nome.trim().slice(0, 80),
        email: email.trim().slice(0, 120),
        newsletter: newsletter ? "SI - accetta di ricevere email" : "no",
      }),
    })
      .then((r) => {
        if (!r.ok) throw new Error("rifiutato");
        setStatus("done");
        subscribe();
      })
      .catch(() => setStatus("error"));
  }

  return (
    <main>
      <section className="section home-intro">
        <h2 className="feed-heading">Iscrizione</h2>

        {status === "done" ? (
          <div className="iscr-fatto">
            <p className="state home-intro__text" style={{ textAlign: "left" }}>
              Grazie {nome}! La tua iscrizione è registrata. Adesso hai accesso a tutto:
            </p>
            {(() => {
              let ritorno = "";
              try { ritorno = sessionStorage.getItem("pva_dopo_iscrizione") || ""; sessionStorage.removeItem("pva_dopo_iscrizione"); } catch (e) {}
              const vai = [
                ritorno === "pallavolo-umbria" ? null : ["pallavolo-umbria", "Leggi La Settimana Volley"],
                ["mia-squadra", "Scegli la tua squadra e mettila sul telefono"],
                ["regionali", "Leggi le notizie"],
              ].filter(Boolean);
              return (
                <div className="iscr-fatto__azioni">
                  {ritorno && <a className="continua-iscr__btn" href={"/" + ritorno}>{ritorno === "pallavolo-umbria" ? "Torna a La Settimana Volley" : "Torna alla pagina"}</a>}
                  {vai.map(([h, t]) => <a key={h} className="iscr-fatto__link" href={"/" + h}>{t} →</a>)}
                </div>
              );
            })()}
          </div>
        ) : (
          <>
            <p className="state home-intro__text">
              L'iscrizione è gratuita e bastano nome ed email. Ecco cosa ottieni:
            </p>
            <ul className="iscr-vantaggi">
              <li><strong>La Settimana Volley completa</strong>: ogni settimana il commento sul volley umbro, i derby e le partite da segnare squadra per squadra.</li>
              <li><strong>Il calendario della tua squadra sul telefono</strong>, che si aggiorna da solo quando cambiano date e orari.</li>
              <li><strong>Tutte le notizie per intero</strong>, con il collegamento all'articolo originale.</li>
              <li><strong>Pubblicare</strong> articoli della tua società e annunci nel Mercato, e giocare a tutti i livelli di Palloni in ordine.</li>
            </ul>

            <form
              name="iscrizione"
              onSubmit={handleSubmit}
              className="signup-form"
            >
              <input type="hidden" name="form-name" value="iscrizione" />
              <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: "1px", height: "1px", overflow: "hidden" }}>
                <label>Non compilare questo campo
                  <input type="text" name="sito_web" tabIndex={-1} autoComplete="off" value={trappola} onChange={(e) => setTrappola(e.target.value)} />
                </label>
              </div>
              <label className="signup-form__field">
                Nome
                <input
                  type="text"
                  name="nome"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                />
              </label>
              <label className="signup-form__field">
                Email
                <input
                  type="email"
                  name="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem", fontSize: "0.82rem", margin: "0.75rem 0", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={consenso}
                  onChange={(e) => setConsenso(e.target.checked)}
                  required
                  style={{ marginTop: "0.2rem" }}
                />
                <span>
                  Accetto il trattamento dei miei dati secondo la{" "}
                  <a href="/privacy" style={{ color: "var(--gold)" }}>Privacy Policy</a>
                </span>
              </label>
              <label style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem", fontSize: "0.82rem", margin: "0 0 0.75rem", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={newsletter}
                  onChange={(e) => setNewsletter(e.target.checked)}
                  style={{ marginTop: "0.2rem" }}
                />
                <span>
                  Voglio ricevere via email La Settimana Volley e le novità di PallaVolleyAmo (facoltativo, puoi annullare quando vuoi)
                </span>
              </label>
              <button
                type="submit"
                className="nav-btn nav-btn--accent"
                disabled={status === "sending" || !consenso}
              >
                {status === "sending" ? "Invio in corso..." : "Iscriviti"}
              </button>
              {status === "error" && (
                <p className="signup-form__error">
                  Controlla di aver scritto bene l'email, oppure riprova piu' tardi.
                </p>
              )}
            </form>
          </>
        )}

        {subscribed && (
          <div className="subscribe-demo">
            <p className="subscribe-demo__note">
              Sei iscritto su questo browser.
            </p>
            <button className="nav-btn" onClick={unsubscribe}>
              Annulla iscrizione su questo browser
            </button>
          </div>
        )}
      </section>
    </main>
  );
}


function SidebarLeft({ localNews = [] }) {
  return (
    <aside className="sidebar sidebar--left">
      {localNews.length > 0 && (
        <div className="sidebar__box">
          <h4 className="sidebar__title">Ultime locali</h4>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {localNews.map((n, i) => (
              <a key={i} href={n.permalink} target="_blank" rel="noreferrer" 
                style={{ fontSize: "0.78rem", color: "var(--text)", textDecoration: "none", lineHeight: "1.3", borderBottom: "1px solid var(--border)", paddingBottom: "0.4rem" }}>
                <span style={{ fontSize: "0.72rem", color: "var(--gold)", display: "block" }}>{formatDate(n.createdTime)}</span>
                {n.title}
              </a>
            ))}
          </div>
        </div>
      )}
      <div className="sidebar__box">
        <h4 className="sidebar__title">Link utili</h4>
        <ul className="sidebar__links">
          <li><a href="https://www.fipavumbria.it" target="_blank" rel="noreferrer">FIPAV Umbria</a></li>
          <li><a href="https://www.federvolley.it" target="_blank" rel="noreferrer">FIPAV Nazionale</a></li>
          <li><a href="https://www.legavolley.it" target="_blank" rel="noreferrer">SuperLega</a></li>
          <li><a href="https://www.legavolley.it/category/serie-a3/" target="_blank" rel="noreferrer">Serie A3 Maschile</a></li>
          <li><a href="https://www.legavolleyfemminile.it" target="_blank" rel="noreferrer">Serie A1 Femminile</a></li>
          <li><a href="https://www.facebook.com/profile.php?id=136699049531253" target="_blank" rel="noreferrer">PallaVolleyAmo su Facebook</a></li>
        </ul>
      </div>
    </aside>
  );
}

function SponsorBanner() {
  const sponsors = [
    { nome: "Fisiolab Terni", logo: "/sponsor-fisiolab.png", url: "https://fisiolabterni.it/" },
  ];

  return (
    <div className="sponsor-banner">
      <span className="sponsor-banner__label"></span>
      {sponsors.map((s, i) => (
        <a key={i} href={s.url} target="_blank" rel="noreferrer" className="sponsor-banner__item">
          <img src={s.logo} alt={s.nome} className="sponsor-banner__logo" />
        </a>
      ))}
      <a
        href="mailto:pallavolleyamo@libero.it?subject=Proposta%20sponsorizzazione%20PallaVolleyAmo"
        className="sponsor-banner__cta"
      >
        + Diventa sponsor
      </a>
    </div>
  );
}

const SPONSORS = [
  { nome: "Fisiolab Terni", logo: "/sponsor-fisiolab.png", url: "https://fisiolabterni.it/" },
  { nome: "Enertoscana", logo: "/sponsor-enertoscana.png", url: "https://enertoscana.it/" },
  { nome: "Narnionline", logo: "/sponsor-narninews.png", url: "https://www.narnionline.com/" },
  { nome: "Pianeta Volley", logo: "/sponsor-PianetaVolley2.png", url: "https://www.pianetavolley.net/" },
  { nome: "HubVolley: prova la demo", logo: "/sponsor-hubvolley.png", url: "/hubvolley-demo/", interno: true },
];

function SidebarRight() {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (SPONSORS.length <= 1) return;
    const timer = setInterval(() => {
      setIdx((i) => (i + 1) % SPONSORS.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const current = SPONSORS[idx];

  return (
    <aside className="sidebar sidebar--right">
      <div className="sidebar__box sidebar__box--pillola">
        <a href="/pillole" className="pillola-sidebar-link">
          <span className="pillola-sidebar-link__pulse" />
          <span className="pillola-sidebar-link__content">
            <span className="pillola-sidebar-link__label">Pillola del Giorno</span>
            <span className="pillola-sidebar-link__sub">Un consiglio ogni giorno per crescere</span>
          </span>
          <span className="pillola-sidebar-link__arrow">→</span>
        </a>
      </div>
      <div className="sidebar__box sidebar__box--sponsor-pro">
        <a href={current.url} target={current.interno ? undefined : "_blank"} rel="noreferrer">
          <img
            src={current.logo}
            alt={current.nome}
            style={{ width: "100%", borderRadius: "4px", display: "block" }}
          />
        </a>
        <p className="sponsor__name">{current.nome}</p>
        <a href={current.url} target={current.interno ? undefined : "_blank"} rel="noreferrer" className="sponsor__cta">
          {current.interno ? "Prova la demo →" : "Visita il sito →"}
        </a>
        {SPONSORS.length > 1 && (
          <div className="sponsor__dots">
            {SPONSORS.map((_, i) => (
              <button
                key={i}
                className={`sponsor__dot ${i === idx ? "sponsor__dot--active" : ""}`}
                onClick={() => setIdx(i)}
              />
            ))}
          </div>
        )}
      </div>

      <div className="sidebar__box sidebar__box--vuoi" style={{ textAlign: "center" }}>
        <p className="sponsor__label" style={{ marginBottom: "0.4rem", fontSize: "0.8rem", color: "var(--gold-bright)" }}>
          Vuoi comparire qui?
        </p>
        <p style={{ fontSize: "0.72rem", color: "var(--text-dim)", marginBottom: "0.75rem", lineHeight: "1.4" }}>
          Porta il tuo brand nel volley umbro
        </p>
        <a href="/nostri-sponsor" className="sponsor__cta sponsor__cta--outline" style={{ display: "block", textAlign: "center", marginBottom: "0.5rem" }}>
          I nostri Sponsor
        </a>
        <a href="/sponsor" className="sponsor__cta" style={{ display: "block", textAlign: "center" }}>
          Diventa sponsor →
        </a>
      </div>
    </aside>
  );
}
function MappaPage() {
  const mapRef = React.useRef(null);
  const mapInstanceRef = React.useRef(null);
  const markersRef = React.useRef([]);
  const [selected, setSelected] = React.useState(null);
  const [filtro, setFiltro] = React.useState("Tutti");
  const [mappaPronta, setMappaPronta] = React.useState(false);

  const societa = societaData.societa || [];

  const colori = {
    "Superlega": "#7F77DD",
    "Serie A1 F": "#D85A30", "Serie A2 F": "#D85A30",
    "Serie A3": "#EF9F27",
    "Serie B M": "#2DBB8A",
    "Serie B F": "#20a870",
    "Serie B1 F": "#2DBB8A",
    "Serie B2 F": "#20a870",
    "Serie C M": "#1D9E75",
    "Serie C F": "#378ADD",
    "Serie D M": "#888780",
    "Serie D F": "#aaa",
    "1 Divisione F": "#D4537E",
  };

  const categorie = ["Tutti", "Superlega/A", "Serie B", "Serie C", "Serie D", "1ª Div"];

  const catFiltri = {
    "Tutti": () => true,
    "Superlega/A": s => ["Superlega","Serie A1 F","Serie A2 F","Serie A3"].includes(s.categoria),
    "Serie B": s => s.categoria.includes("Serie B"),
    "Serie C": s => s.categoria.includes("Serie C"),
    "Serie D": s => s.categoria.includes("Serie D"),
    "1ª Div": s => s.categoria.includes("Divisione"),
  };

  const societaFiltrate = societa.filter(catFiltri[filtro]);

  // Inizializza la mappa una sola volta
  React.useEffect(() => {
    let annullato = false;
    let map = null;
    caricaLeaflet().then(() => {
    if (annullato || !mapRef.current || mapInstanceRef.current) return;

    map = L.map(mapRef.current, {
      zoomControl: true,
      attributionControl: true,
    }).setView([42.95, 12.65], 10);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxZoom: 19,
    }).addTo(map);

    mapInstanceRef.current = map;
    setTimeout(() => map.invalidateSize(), 100);
    setMappaPronta(true);
    });
    return () => {
      annullato = true;
      if (map) map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Aggiorna i marker quando cambia filtro o selezione
  React.useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Rimuovi marker esistenti
    markersRef.current.forEach(m => map.removeLayer(m));
    markersRef.current = [];

    societaFiltrate.forEach(s => {
      const col = colori[s.categoria] || "#888";
      const isSelected = selected && selected.id === s.id;

      const icon = L.divIcon({
        className: "",
        html: `<div style="
          width: ${isSelected ? 22 : 14}px;
          height: ${isSelected ? 22 : 14}px;
          border-radius: 50%;
          background: ${isSelected ? "#d4af37" : col};
          border: ${isSelected ? 3 : 2}px solid ${isSelected ? "#fff" : "#0a0a0c"};
          box-shadow: 0 0 6px rgba(0,0,0,0.5);
          cursor: pointer;
        "></div>`,
        iconSize: [isSelected ? 22 : 14, isSelected ? 22 : 14],
        iconAnchor: [isSelected ? 11 : 7, isSelected ? 11 : 7],
      });

      const marker = L.marker([s.lat, s.lng], { icon }).addTo(map);
      marker.on("click", () => setSelected(s));
      marker.bindTooltip(s.nome, { direction: "top", offset: [0, -10] });
      markersRef.current.push(marker);
    });
  }, [filtro, selected, societaFiltrate.length, mappaPronta]);

  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Mappa del Volley Umbro</h2>
        <div className="mappa-filters">
          {categorie.map(c => (
            <button key={c}
              className={`filter-btn ${filtro === c ? "filter-btn--active" : ""}`}
              onClick={() => { setFiltro(c); setSelected(null); }}>
              {c}
            </button>
          ))}
        </div>
        <div className="mappa-container">
          <div className="mappa-svg-wrap" style={{ maxWidth: "500px" }}>
            <div ref={mapRef} style={{ width: "100%", height: "450px", borderRadius: "12px", border: "1px solid var(--border)" }} />
          </div>

          <div className="mappa-elenco">
            {Object.entries(colori).map(([cat, col]) => {
              const lista = societaFiltrate.filter(s => s.categoria === cat);
              if (lista.length === 0) return null;
              return (
                <div key={cat} style={{ marginBottom: "10px" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, color: col, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "4px" }}>{cat}</div>
                  {lista.map(s => (
                    <div key={s.id} onClick={() => setSelected(s)}
                      style={{ padding: "3px 6px", borderRadius: "6px", cursor: "pointer",
                        background: selected?.id === s.id ? col + "22" : "transparent",
                        color: selected?.id === s.id ? col : "var(--text-dim)" }}>
                      {s.nome}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          <div className="mappa-sidebar">
            <div className="mappa-card">
              {selected ? (
                <>
                  <div className="mappa-card__nome">{selected.nome}</div>
                  <span className="mappa-card__cat" style={{
                    background: (colori[selected.categoria] || "#888") + "22",
                    color: colori[selected.categoria] || "#888",
                  }}>{selected.categoria}</span>
                  <div style={{ lineHeight: 1.8, fontSize: "0.8rem" }}>
                    <div>{selected.citta} ({selected.provincia})</div>
                    <div>Palazzetto: {selected.palazzetto}</div>
                    <div style={{ color: "var(--text-dim)" }}>{selected.indirizzo}</div>
                    <a href={selected.gmaps} target="_blank" rel="noreferrer"
                      style={{ color: "var(--gold)", fontSize: "0.75rem", marginTop: 6, display: "inline-block" }}>
                      Apri in Google Maps →
                    </a>
                  </div>
                </>
              ) : (
                <>
                  <div className="mappa-card__nome">— seleziona —</div>
                  <div style={{ marginTop: 6 }}>Clicca un pallino sulla mappa.</div>
                </>
              )}
            </div>
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-dim)", marginBottom: 8 }}>Legenda</div>
              <div className="mappa-legenda">
                {Object.entries(colori).map(([cat, col]) => (
                  <div key={cat} className="mappa-legenda__item">
                    <span className="mappa-dot-legend" style={{ background: col }} />
                    <span style={{ color: "var(--text-dim)" }}>{cat}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
function Footer() {
  const link = [
    { label: "Chi Siamo", href: "/chi-siamo" },
    { label: "Iscriviti", href: "/iscrizione" },
    { label: "Mappa Volley", href: "/mappa" },
    { label: "Invia il tuo articolo", href: "/invia-articolo" },
    { label: "Per le società", href: "/per-le-societa" },
    { label: "HubVolley (demo)", href: "/hubvolley-demo/" },
    { label: "Privacy Policy", href: "/privacy" },
  ];
  return (
    <footer className="sito-footer">
      <div className="sito-footer__griglia">
        <div className="sito-footer__col">
          <img src="/logo-pva.svg" alt="PallaVolleyAmo" className="sito-footer__logo" />
          <p className="sito-footer__testo">Il portale della pallavolo umbra. Notizie, risultati e aggiornamenti ogni giorno.</p>
        </div>
        <div className="sito-footer__col">
          <div className="sito-footer__titolo">Link rapidi</div>
          {link.map(l => (
            <a key={l.href} href={l.href} className="sito-footer__link">{l.label}</a>
          ))}
        </div>
        <div className="sito-footer__col">
          <div className="sito-footer__titolo">Seguici</div>
          <a href="https://www.facebook.com/profile.php?id=136699049531253" target="_blank" rel="noreferrer" className="sito-footer__link sito-footer__fb">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
            </svg>
            Facebook
          </a>
          <div className="sito-footer__titolo" style={{ marginTop: "0.9rem" }}>Contatti</div>
          <a href="mailto:pallavolleyamo@libero.it" className="sito-footer__link">pallavolleyamo@libero.it</a>
        </div>
      </div>
      <div className="sito-footer__fondo">
        © 2026 PallaVolleyAmo.it · Tutti i diritti riservati · Portale non ufficiale FIPAV
        <br />
        <LastUpdated /> · <VisitCounter />
      </div>
    </footer>
  );
}
function Breadcrumb({ route }) {
  console.log("BREADCRUMB ROUTE:", route);
  const breadcrumbs = {
    "nazionale": ["Notizie", "Nazionali azzurre"],
    "nazionali": ["Notizie", "Campionati nazionali"],
    "regionali": ["Notizie", "Umbria"],
    "terni": ["Notizie", "Provincia di Terni"],
    "perugia": ["Notizie", "Provincia di Perugia"],
    "il-punto": ["La settimana", "Il Punto"],
    "invia-articolo": ["Per le società", "Invia il tuo articolo"],
    "per-le-societa": ["Per le società"],
    "squadre-iscritte": ["Campionati", "Squadre Iscritte"],
    "mia-squadra": ["Campionati", "La mia squadra"],
    "risultati": ["Campionati", "Risultati"],
    "risultati-seriec": ["Campionati", "Serie C"],
    "risultati-seried": ["Campionati", "Serie D"],
    "risultati-1div": ["Campionati", "1ª Divisione"],
    "risultati-2div": ["Campionati", "2ª Divisione"],
    "classifica": ["Campionati", "Classifica"],
    "calendario": ["Campionati", "Calendario"],
    "andamento": ["Campionati", "Andamento"],
    "headtohead": ["Campionati", "Head to Head"],
    "giovanili": ["Campionati", "Giovanili"],
    "dirette": ["Campionati", "Dirette Live"],
    "glossario": ["Tecnica", "Glossario"],
    "allenatore-virtuale": ["Palestra del volley", "Allenatore virtuale"],
    "archivio-riservato": ["Archivio riservato"],
    "palloni": ["Palestra del volley", "Palloni in ordine"],
    "palestra": ["Palestra del volley"],
    "schede": ["Palestra del volley", "Schede Allenamento"],
    "preparazione-fisica": ["Palestra del volley", "Preparazione Fisica"],
    "fondamentali": ["Palestra del volley", "Tecnica"],
    "mental-coach": ["Palestra del volley", "Mente"],
    "velasco": ["Palestra del volley", "Julio Velasco"],
    "allenatori2": ["Palestra del volley", "Allenatori umbri"],
    "camp": ["Tecnica", "Camp Estivi"],
    "allenatori": ["Allenatori", "Notizie Allenatori"],
    "mercato": ["Mercato", "Mercato"],
    "mappa": ["Mappa", "Mappa Volley Umbro"],
    "chi-siamo": ["Chi Siamo"],
    "iscrizione": ["Iscriviti"],
  };

  const crumbs = breadcrumbs[route];
  if (!crumbs || route === "home") return null;

  return (
    <div style={{
      padding: "0.4rem 1.5rem",
      fontSize: "0.72rem",
      color: "var(--text-dim)",
      borderBottom: "1px solid var(--border)",
      background: "rgba(212,175,55,0.05)",
    }}>
      <a href="/" style={{ color: "var(--text-dim)", textDecoration: "none" }}
        onMouseOver={e => e.target.style.color = "var(--gold)"}
        onMouseOut={e => e.target.style.color = "var(--text-dim)"}>
        Home
      </a>
      {crumbs.map((c, i) => (
        <span key={i}>
          <span style={{ margin: "0 0.4rem", opacity: 0.4 }}>›</span>
          <span style={{ color: i === crumbs.length - 1 ? "var(--gold)" : "var(--text-dim)" }}>{c}</span>
        </span>
      ))}
    </div>
  );
}
function SquadraLogoPlaceholder({ nome }) {
  const iniziale = (nome || "?").trim().charAt(0).toUpperCase();
  // Colore stabile derivato dal nome, cosi' ogni squadra ha sempre lo stesso colore
  let hash = 0;
  for (let i = 0; i < nome.length; i++) hash = nome.charCodeAt(i) + ((hash << 5) - hash);
  const hue = Math.abs(hash) % 360;
  return (
    <div style={{
      width: "48px",
      height: "48px",
      borderRadius: "50%",
      flexShrink: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontWeight: 700,
      fontSize: "1.1rem",
      color: "#fff",
      background: `hsl(${hue}, 45%, 38%)`,
    }}>
      {iniziale}
    </div>
  );
}

// Squadre iscritte: l'elenco viene dal calendario FIPAV (sempre aggiornato),
// la palestra dall'elenco delle societa' (data/societa.json), quando c'e'.
const CAMPIONATI_ISCRITTE = [
  { id: "c-m", nome: "Serie C Maschile", re: /^Serie C Maschile/i },
  { id: "c-f", nome: "Serie C Femminile", re: /^Serie C Femminile/i },
  { id: "d-m", nome: "Serie D Maschile", re: /^Serie D Maschile/i },
  { id: "d-f", nome: "Serie D Femminile", re: /^Serie D Femminile/i },
  { id: "1d-f", nome: "Prima Divisione Femminile", re: /^1 Divisione Femminile/i },
];
const normIscr = (t) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/\b(a\.?\s?s\.?\s?d\.?|s\.?s\.?d\.?|asd|ssd|arl|srl)\b/g, " ")
  .replace(/\b(green|blu|bianca|gialla|rossa|indaco)\d*\b|\d+$/g, " ")
  .replace(/[^a-z0-9]+/g, " ").trim();
function palestraDi(nome) {
  const n = normIscr(nome);
  let migliore = null;
  for (const s of societaData.societa || []) {
    const k = normIscr(s.nome);
    if (!k || !s.palazzetto) continue;
    if (n === k || n.startsWith(k + " ") || n.endsWith(" " + k) || n.includes(" " + k + " ")) {
      if (!migliore || k.length > normIscr(migliore.nome).length) migliore = s;
    }
  }
  return migliore;
}
function squadreIscritte() {
  const gruppi = CAMPIONATI_ISCRITTE.map((c) => ({ ...c, gironi: [] }));
  for (const lista of Object.values(calendarioRegionaliData.partite || {})) {
    if (!lista.length) continue;
    const camp = lista[0].campionato || "";
    const g = gruppi.find((x) => x.re.test(camp));
    if (!g) continue;
    const nomi = [...new Set(lista.flatMap((p) => [p.casa, p.ospite]).filter(Boolean).map((x) => x.replace(/\s+/g, " ").trim()))];
    const girone = (camp.match(/Girone\s+(\w+)/i) || [])[1];
    g.gironi.push({ girone: girone && !/unico/i.test(girone) ? "Girone " + girone : "", squadre: nomi.sort((x, y) => x.localeCompare(y, "it")) });
  }
  gruppi.forEach((g) => g.gironi.sort((x, y) => x.girone.localeCompare(y.girone)));
  return gruppi.filter((g) => g.gironi.length);
}

function SquadreIscrittePage() {
  const stagione = squadreIscritteData.stagione || "";
  const gruppi = squadreIscritte();
  const [selCat, setSelCat] = useState(gruppi[0]?.id || "");
  const scelto = gruppi.find((g) => g.id === selCat) || gruppi[0];

  return (
    <main>
      <CampionatiHero titolo="Squadre Iscritte" />
      <section className="section">
        <h2 className="feed-heading">Campionati regionali {stagione ? `— Stagione ${stagione}` : ""}</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.5rem" }}>
          {gruppi.map((g) => (
            <button key={g.id} className={`filter-btn ${scelto?.id === g.id ? "filter-btn--active" : ""}`} onClick={() => setSelCat(g.id)}>
              {g.nome}
              <span style={{ fontSize: "0.72rem", opacity: 0.7, marginLeft: 4 }}>({g.gironi.reduce((n, x) => n + x.squadre.length, 0)})</span>
            </button>
          ))}
        </div>

        {!scelto ? (
          <p className="state">Elenco squadre non ancora disponibile.</p>
        ) : scelto.gironi.map((gir) => (
          <div key={gir.girone || "unico"} style={{ marginBottom: "1.5rem" }}>
            {gir.girone && <h3 style={{ fontSize: "0.85rem", color: "var(--gold)", textTransform: "uppercase", letterSpacing: "0.06em", margin: "0 0 0.6rem" }}>{gir.girone}</h3>}
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "0.1rem" }}>
              {gir.squadre.map((nome, i) => {
                const soc = palestraDi(nome);
                return (
                  <li key={nome} style={{ border: "1px solid var(--border)", borderRadius: "10px", padding: "0.5rem 1rem", display: "flex", alignItems: "center", gap: "0.85rem" }}>
                    <span style={{ color: "var(--gold)", fontWeight: 700, fontSize: "0.75rem", width: "1.3rem", flexShrink: 0 }}>{i + 1}.</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <a href={"/mia-squadra?squadra=" + encodeURIComponent(nome)} style={{ fontWeight: 600, fontSize: "0.9rem", lineHeight: 1.3, color: "var(--text)", textDecoration: "none" }}>{nomeBello(nome)}</a>
                      {soc && (
                        <div style={{ fontSize: "0.72rem", color: "var(--text-dim)", marginTop: "0.15rem" }}>
                          {soc.gmaps ? <a href={soc.gmaps} target="_blank" rel="noreferrer" style={{ color: "var(--text-dim)" }}>{soc.palazzetto}</a> : soc.palazzetto}
                          {soc.indirizzo && <span> — {soc.indirizzo}</span>}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <p className="state" style={{ fontSize: "0.75rem" }}>Elenco preso dal calendario FIPAV Umbria. Tocca una squadra per le sue partite.</p>
      </section>
    </main>
  );
}
function SquadreTopPage() {
  const soggetti = squadreTopData.soggetti || [];
  const news = squadreTopData.news || {};
  const [selected, setSelected] = useState(soggetti[0]?.id || "");

  const squadraSelezionata = soggetti.find(s => s.id === selected);
  const notizie = news[selected] || [];

  return (
    <main>
      <section className="section">
        <h2 className="feed-heading">Notizie Squadre Umbre</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.5rem" }}>
          {soggetti.map(s => (
            <button key={s.id}
              className={`filter-btn ${selected === s.id ? "filter-btn--active" : ""}`}
              onClick={() => setSelected(s.id)}>
              {s.nome}
              <span style={{ fontSize: "0.72rem", opacity: 0.7, marginLeft: 4 }}>({s.categoria})</span>
            </button>
          ))}
        </div>

        {squadraSelezionata && (
          <div style={{ marginBottom: "1rem", fontSize: "0.75rem", color: "var(--text-dim)" }}>
            Ultime notizie su <strong style={{ color: "var(--gold)" }}>{squadraSelezionata.nome}</strong>
          </div>
        )}

        {notizie.length === 0 ? (
          <p className="state">Nessuna notizia recente trovata.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {notizie.map((n, i) => (
              <li key={i} style={{
  borderBottom: "1px solid var(--border)",
  padding: "0.85rem 0",
  display: "flex",
  gap: "0.75rem",
  alignItems: "flex-start",
}}>
  {(
    <img src={fotoPropria(n.image) || temaNotizia(n.title + " " + (squadraSelezionata?.categoria || ""))} alt="" loading="lazy"
      style={{ width: "80px", height: "60px", objectFit: "cover", borderRadius: "6px", flexShrink: 0 }} />
  )}
  <div style={{ flex: 1 }}>
    <a href={n.url || n.link} target="_blank" rel="noreferrer"
      style={{ color: "var(--text)", textDecoration: "none", fontWeight: 600, fontSize: "0.88rem", lineHeight: 1.4, display: "block", marginBottom: "0.25rem" }}>
      {n.title}
    </a>
    <div style={{ fontSize: "0.72rem", color: "var(--text-dim)" }}>
      {n.avversaria && <span style={{ marginRight: "0.75rem", border: "1px solid var(--border)", borderRadius: 4, padding: "0 5px" }}>Prossima avversaria: {n.avversaria}</span>}
      {n.source && <span style={{ marginRight: "0.75rem", color: "var(--gold)" }}>{n.source}</span>}
      {n.pubDate && <span>{formatDate(n.pubDate)}</span>}
    </div>
  </div>
</li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
function BannerIscrizione({ onClose }) {
  return (
    <div style={{
      position: "fixed",
      bottom: 0,
      left: 0,
      right: 0,
      background: "#0a0a0c",
      borderTop: "2px solid var(--gold)",
      padding: "1rem 1.5rem",
      zIndex: 200,
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "1rem",
      flexWrap: "wrap",
      boxShadow: "0 -4px 20px rgba(0,0,0,0.5)",
    }}>
      <div style={{ flex: 1, minWidth: "200px" }}>
        <div style={{ fontWeight: 700, fontSize: "0.9rem", color: "var(--gold)" }}>
          Ti piace PallaVolleyAmo?
        </div>
        <div style={{ fontSize: "0.78rem", color: "var(--text-dim)" }}>
          Iscriviti gratis: La Settimana Volley completa, il calendario della tua squadra sul telefono e tutte le notizie.
        </div>
      </div>
      <div style={{ display: "flex", gap: "0.6rem" }}>
        <a href="/iscrizione" onClick={onClose} style={{
          background: "var(--gold)",
          color: "#000",
          padding: "0.5rem 1.2rem",
          borderRadius: "8px",
          fontWeight: 700,
          fontSize: "0.8rem",
          textDecoration: "none",
        }}>
          Iscriviti Gratis
        </a>
        <button onClick={onClose} style={{
          background: "transparent",
          border: "1px solid var(--border)",
          color: "var(--text-dim)",
          padding: "0.5rem 0.9rem",
          borderRadius: "8px",
          fontSize: "0.8rem",
          cursor: "pointer",
        }}>
          ✕
        </button>
      </div>
    </div>
  );
}
function chiaveCampionato(nome) {
  const n = nome.toLowerCase();
  let livello = 9;
  if (n.includes("serie c")) livello = 0;
  else if (n.includes("serie d")) livello = 1;
  else if (n.includes("1 divisione")) livello = 2;
  else if (n.includes("under 19")) livello = 3;
  else if (n.includes("under 17")) livello = 4;
  const genere = n.includes("maschile") ? 0 : 1;
  let girone = "0";
  if (!n.includes("elite")) {
    const m = n.match(/girone\s+([a-z0-9]+)/);
    if (m && m[1] !== "unico") girone = m[1].toUpperCase();
  }
  return [livello, genere, girone];
}

function ordinaCampionati(lista) {
  return [...lista].sort((a, b) => {
    const ka = chiaveCampionato(a.nome);
    const kb = chiaveCampionato(b.nome);
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] < kb[i]) return -1;
      if (ka[i] > kb[i]) return 1;
    }
    return a.nome.localeCompare(b.nome, "it");
  });
}
const NAZ_CAMP = [];
const NAZ_PARTITE = {};
[...(risultatiNazionali.matches || []), ...(risultatiNazionaliFipav.matches || [])].forEach((m) => {
  if (!m.dataIso) return;
  const id = "naz-" + m.competition.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "");
  if (!NAZ_PARTITE[id]) {
    NAZ_PARTITE[id] = [];
    NAZ_CAMP.push({ id, nome: m.competition.replace(" Girone Unico", "") });
  }
  NAZ_PARTITE[id].push({
    id: m.id,
    data: m.dataIso,
    ora: m.ora,
    casa: m.home,
    ospite: m.away,
    risultato: m.status === "disputata" ? m.score : "0-0",
    giornata: String(m.giornata || "").replace(/\D/g, ""),
    impianto: m.impianto || "",
  });
});
function LinkSquadra({ nome }) {
  if (!nome) return null;
  return (
    <a
      href={"/mia-squadra?squadra=" + encodeURIComponent(nome)}
      title={"Calendario e risultati di " + nome}
      onClick={(e) => { e.preventDefault(); navigateTo("mia-squadra?squadra=" + encodeURIComponent(nome)); }}
      style={{ color: "inherit", textDecoration: "underline dotted", textUnderlineOffset: "3px", textDecorationColor: "var(--gold)" }}
    >
      {nome}
    </a>
  );
}

function CalendarioCompletoPage({ modo = "risultati" }) {
  const campionatiRegionali = [...(calendarioRegionaliData.campionati || []), ...NAZ_CAMP];
  const partiteRegionaliData = { ...(calendarioRegionaliData.partite || {}), ...NAZ_PARTITE };
  const partiteNazionali = calendarioSquadreData.partite || [];

  const categorie = [
    { id: "nazionale", nome: "Squadre Nazionali" },
    ...campionatiRegionali.map(c => ({ id: c.id, nome: c.nome })),
  ];

  const [selCategoria, setSelCategoria] = useState((campionatiRegionali.find((c) => c.id === "serie-c-femminile") || NAZ_CAMP[0] || campionatiRegionali[0] || {}).id || "")

  const partiteCategoria = React.useMemo(() => selCategoria === "nazionale"
    ? partiteNazionali
    : (partiteRegionaliData[selCategoria] || []), [selCategoria]);

  function cambiaCategoria(id) {
    setSelCategoria(id);
  }

  // Dati della partita per la grafica social del risultato
  function partitaPerGrafica(p) {
    const cat = categorie.find((c) => c.id === selCategoria);
    return {
      campionato: p.campionato || p.categoria || (cat && cat.nome) || "",
      giornata: p.giornata ? "Giornata " + p.giornata : "",
      quando: p.data ? formatDataBreve(p.data).replace(/\./g, "") : "",
      casa: p.casa,
      ospite: p.ospite,
      risultato: p.risultato,
    };
  }

  function formatDataBreve(dataISO) {
    return new Date(dataISO + "T00:00:00").toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
  }

  return (
    <main>
      <CampionatiHero titolo={modo === "calendario" ? "Calendario" : "Risultati e calendario"} />
      <section className="section">
        <h2 className="feed-heading">{modo === "calendario" ? "Calendario squadre umbre" : "Risultati e calendario squadre umbre"}</h2>
        <CondividiBar titolo="Risultati e calendario delle squadre umbre" percorso={modo === "calendario" ? "calendario" : "risultati"} />
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: "0.5rem 0.6rem", marginBottom: "1rem", fontSize: "0.85rem", color: "var(--text-dim)" }}>
          <span>Cerchi qualcosa di più preciso?</span>
          <a href="/weekend-umbria" className="filter-btn" style={{ textDecoration: "none" }} onClick={(e) => { e.preventDefault(); navigateTo("weekend-umbria"); }}>Il weekend in Umbria</a>
          <a href="/mia-squadra" className="filter-btn" style={{ textDecoration: "none" }} onClick={(e) => { e.preventDefault(); navigateTo("mia-squadra"); }}>La mia squadra</a>
        </div>

        <div className="tendine-riga" style={{ display: "flex", flexWrap: "wrap", gap: "0.8rem 0.6rem", alignItems: "flex-start", justifyContent: "center", marginBottom: "1.4rem", marginLeft: 0, marginRight: "auto", width: "100%" }}>
<div className="all2-select-wrap" style={{ flex: "0 1 230px", margin: 0 }}>
  <select className="all2-select" value={selCategoria}
    onChange={(e) => cambiaCategoria(e.target.value)}>
        <optgroup label="Campionati nazionali">
      {categorie.filter(c => c.id.startsWith("naz-"))
        .map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
    </optgroup>
    <optgroup label="Serie C e D">
      {ordinaCampionati(categorie.filter(c => c.id !== "nazionale" && !c.id.startsWith("giov-") && !c.id.startsWith("naz-")))
        .map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
    </optgroup>
    <optgroup label="1ª Divisione">
      {ordinaCampionati(categorie.filter(c => c.id.startsWith("giov-1-divisione")))
        .map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
    </optgroup>
    <optgroup label="Giovanili">
      {ordinaCampionati(categorie.filter(c => c.id.startsWith("giov-") && !c.id.startsWith("giov-1-divisione")))
        .map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
    </optgroup>
  </select>
</div>

</div>

        <RisultatiCalendario
          partite={partiteCategoria}
          modo={modo}
          grafica={(p) => <PulsanteGrafica partita={partitaPerGrafica(p)} />}
          onIcs={scaricaIcs}
          onApriSquadra={(nome) => navigateTo("mia-squadra?squadra=" + encodeURIComponent(nome))}
        />

        <RisultatiVetrina />
      </section>
    </main>
  );
}


function AgendaPage() {
  const partite = calendarioSquadreData.partite || [];
  const oggi = new Date();
  const [meseCorrente, setMeseCorrente] = useState(new Date(oggi.getFullYear(), oggi.getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(null);

  const anno = meseCorrente.getFullYear();
  const mese = meseCorrente.getMonth();

  const partiteMap = {};
  partite.forEach(p => {
    if (!partiteMap[p.data]) partiteMap[p.data] = [];
    partiteMap[p.data].push(p);
  });

  const primoDelMese = new Date(anno, mese, 1);
  const ultimoDelMese = new Date(anno, mese + 1, 0);
  const giorniNelMese = ultimoDelMese.getDate();
  let primoGiornoSettimana = primoDelMese.getDay();
  primoGiornoSettimana = primoGiornoSettimana === 0 ? 6 : primoGiornoSettimana - 1;

  const celle = [];
  for (let i = 0; i < primoGiornoSettimana; i++) celle.push(null);
  for (let d = 1; d <= giorniNelMese; d++) celle.push(d);

  function pad(n) { return String(n).padStart(2, "0"); }
  function dataISO(d) { return `${anno}-${pad(mese + 1)}-${pad(d)}`; }

  const meseNome = meseCorrente.toLocaleDateString("it-IT", { month: "long", year: "numeric" });
  const oggiISO = `${oggi.getFullYear()}-${pad(oggi.getMonth() + 1)}-${pad(oggi.getDate())}`;

  function cambiaMese(delta) {
    setMeseCorrente(new Date(anno, mese + delta, 1));
    setSelectedDay(null);
  }

  const partiteSelezionate = selectedDay ? (partiteMap[selectedDay] || []) : [];

  return (
    <main>
      <CampionatiHero titolo="Calendario Nazionale" />
      <section className="section">
        <h2 className="feed-heading">Calendario Squadre Umbre</h2>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "1rem", marginBottom: "1rem" }}>
        <button onClick={() => cambiaMese(-1)} className="filter-btn">← Prec</button>
        <div style={{ fontWeight: 700, textTransform: "capitalize", fontSize: "1rem", color: "var(--gold)", minWidth: "140px", textAlign: "center" }}>
    {meseNome}
        </div>
          <button onClick={() => cambiaMese(1)} className="filter-btn">Succ →</button>
           </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "3px", marginBottom: "0.5rem", maxWidth: "420px", margin: "0 auto 0.5rem" }}>
          {["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map(g => (
            <div key={g} style={{ textAlign: "center", fontSize: "0.72rem", color: "var(--text-dim)", fontWeight: 700, textTransform: "uppercase" }}>
              {g}
            </div>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "3px", marginBottom: "1.5rem", maxWidth: "420px", margin: "0 auto 1.5rem" }}>
          {celle.map((d, i) => {
            if (d === null) return <div key={`empty-${i}`} />;
            const iso = dataISO(d);
            const haPartite = partiteMap[iso] && partiteMap[iso].length > 0;
            const isOggi = iso === oggiISO;
            const isSelected = iso === selectedDay;
            return (
              <button
                key={iso}
                onClick={() => haPartite && setSelectedDay(isSelected ? null : iso)}
                style={{
                  aspectRatio: "1",
                  maxWidth: "48px",
                  maxHeight: "48px",
                  border: isOggi ? "2px solid var(--gold)" : "1.5px solid var(--border-strong, var(--border))",
                  borderRadius: "6px",
                  background: isSelected ? "rgba(212,175,55,0.25)" : haPartite ? "rgba(212,175,55,0.08)" : "transparent",
                  color: haPartite ? "var(--text)" : "var(--text-dim)",
                  cursor: haPartite ? "pointer" : "default",
                  fontSize: "0.72rem",
                  fontWeight: haPartite ? 700 : 400,
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto",
                }}
              >
                {d}
                {haPartite && (
                  <span style={{
                    position: "absolute",
                    bottom: "2px",
                    width: "4px",
                    height: "4px",
                    borderRadius: "50%",
                    background: "var(--gold)",
                  }} />
                )}
              </button>
            );
          })}
        </div>

        {selectedDay && partiteSelezionate.length > 0 && (
          <div style={{ marginBottom: "1rem" }}>
            <h3 style={{ fontSize: "0.85rem", color: "var(--gold)", marginBottom: "0.75rem" }}>
              {new Date(selectedDay + "T00:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              {partiteSelezionate.map(p => (
                <div key={p.id} style={{
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  padding: "0.85rem 1rem",
                }}>
                  <div style={{ fontSize: "0.72rem", color: "var(--gold)", textTransform: "uppercase", marginBottom: "0.3rem" }}>
                    {p.categoria} {p.ora && `· ${p.ora}`}
                  </div>
                  <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                    {p.casa} <span style={{ color: "var(--text-dim)" }}>vs</span> {p.ospite}
                  </div>
                  {p.risultato && (
                    <div style={{ color: "var(--gold)", fontWeight: 700, marginTop: "0.2rem" }}>{p.risultato}</div>
                  )}
                  {p.impianto && (
                    <div style={{ fontSize: "0.72rem", color: "var(--text-dim)", marginTop: "0.3rem" }}>
                      {p.impianto}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {!selectedDay && (
          <p className="state" style={{ textAlign: "center", fontSize: "0.8rem" }}>
            Clicca su un giorno evidenziato per vedere le partite.
          </p>
        )}
      </section>
    </main>
  );
}
function CalendarioRegionaliPage() {
  const campionati = calendarioRegionaliData.campionati || [];
  const partiteData = calendarioRegionaliData.partite || {};
  const [selCampionato, setSelCampionato] = useState(campionati[0]?.id || "");

  const oggi = new Date();
  const [meseCorrente, setMeseCorrente] = useState(new Date(oggi.getFullYear(), oggi.getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(null);

  const partite = partiteData[selCampionato] || [];

  const anno = meseCorrente.getFullYear();
  const mese = meseCorrente.getMonth();

  const partiteMap = {};
  partite.forEach(p => {
    if (!partiteMap[p.data]) partiteMap[p.data] = [];
    partiteMap[p.data].push(p);
  });

  const primoDelMese = new Date(anno, mese, 1);
  const ultimoDelMese = new Date(anno, mese + 1, 0);
  const giorniNelMese = ultimoDelMese.getDate();
  let primoGiornoSettimana = primoDelMese.getDay();
  primoGiornoSettimana = primoGiornoSettimana === 0 ? 6 : primoGiornoSettimana - 1;

  const celle = [];
  for (let i = 0; i < primoGiornoSettimana; i++) celle.push(null);
  for (let d = 1; d <= giorniNelMese; d++) celle.push(d);

  function pad(n) { return String(n).padStart(2, "0"); }
  function dataISO(d) { return `${anno}-${pad(mese + 1)}-${pad(d)}`; }

  const meseNome = meseCorrente.toLocaleDateString("it-IT", { month: "long", year: "numeric" });
  const oggiISO = `${oggi.getFullYear()}-${pad(oggi.getMonth() + 1)}-${pad(oggi.getDate())}`;

  function cambiaMese(delta) {
    setMeseCorrente(new Date(anno, mese + delta, 1));
    setSelectedDay(null);
  }

  const partiteSelezionate = selectedDay ? (partiteMap[selectedDay] || []) : [];

  return (
    <main>
      <CampionatiHero titolo="Calendario Regionale" />
      <section className="section">
        <h2 className="feed-heading">Calendario Campionati Regionali</h2>

        {campionati.length > 1 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.5rem" }}>
            {campionati.map(c => (
              <button key={c.id}
                className={`filter-btn ${selCampionato === c.id ? "filter-btn--active" : ""}`}
                onClick={() => { setSelCampionato(c.id); setSelectedDay(null); }}>
                {c.nome}
              </button>
            ))}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "1rem", marginBottom: "1rem" }}>
          <button onClick={() => cambiaMese(-1)} className="filter-btn">← Prec</button>
          <div style={{ fontWeight: 700, textTransform: "capitalize", fontSize: "1rem", color: "var(--gold)", minWidth: "140px", textAlign: "center" }}>
            {meseNome}
          </div>
          <button onClick={() => cambiaMese(1)} className="filter-btn">Succ →</button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "3px", marginBottom: "0.5rem", maxWidth: "420px", margin: "0 auto 0.5rem" }}>
          {["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map(g => (
            <div key={g} style={{ textAlign: "center", fontSize: "0.72rem", color: "var(--text-dim)", fontWeight: 700, textTransform: "uppercase" }}>
              {g}
            </div>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "3px", marginBottom: "1.5rem", maxWidth: "420px", margin: "0 auto 1.5rem" }}>
          {celle.map((d, i) => {
            if (d === null) return <div key={`empty-${i}`} />;
            const iso = dataISO(d);
            const haPartite = partiteMap[iso] && partiteMap[iso].length > 0;
            const isOggi = iso === oggiISO;
            const isSelected = iso === selectedDay;
            return (
              <button
                key={iso}
                onClick={() => haPartite && setSelectedDay(isSelected ? null : iso)}
                style={{
                  aspectRatio: "1",
                  maxWidth: "48px",
                  maxHeight: "48px",
                  border: isOggi ? "2px solid var(--gold)" : "1.5px solid var(--border-strong, var(--border))",
                  borderRadius: "6px",
                  background: isSelected ? "rgba(212,175,55,0.25)" : haPartite ? "rgba(212,175,55,0.08)" : "transparent",
                  color: haPartite ? "var(--text)" : "var(--text-dim)",
                  cursor: haPartite ? "pointer" : "default",
                  fontSize: "0.72rem",
                  fontWeight: haPartite ? 700 : 400,
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto",
                }}
              >
                {d}
                {haPartite && (
                  <span style={{
                    position: "absolute",
                    bottom: "2px",
                    width: "4px",
                    height: "4px",
                    borderRadius: "50%",
                    background: "var(--gold)",
                  }} />
                )}
              </button>
            );
          })}
        </div>

        {selectedDay && partiteSelezionate.length > 0 && (
          <div style={{ marginBottom: "1rem" }}>
            <h3 style={{ fontSize: "0.85rem", color: "var(--gold)", marginBottom: "0.75rem" }}>
              {new Date(selectedDay + "T00:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              {partiteSelezionate.map(p => (
                <div key={p.id} style={{
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  padding: "0.85rem 1rem",
                }}>
                  <div style={{ fontSize: "0.72rem", color: "var(--gold)", textTransform: "uppercase", marginBottom: "0.3rem" }}>
                    {p.giornata && `Giornata ${p.giornata}`} {p.ora && `· ${p.ora}`}
                  </div>
                  <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                    {p.casa} <span style={{ color: "var(--text-dim)" }}>vs</span> {p.ospite}
                  </div>
                  {p.risultato && (
                    <div style={{ color: "var(--gold)", fontWeight: 700, marginTop: "0.2rem" }}>{p.risultato} <ParzialiSet parziali={p.parziali} /></div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {!selectedDay && (
          <p className="state" style={{ textAlign: "center", fontSize: "0.8rem" }}>
            Clicca su un giorno evidenziato per vedere le partite.
          </p>
        )}
      </section>
    </main>
  );
}
const CHIAVE_MIA_SQUADRA = "pva_mia_squadra";

function leggiMiaSquadra() {
  try { return localStorage.getItem(CHIAVE_MIA_SQUADRA) || ""; } catch (e) { return ""; }
}
function salvaMiaSquadra(nome) {
  try {
    if (nome) localStorage.setItem(CHIAVE_MIA_SQUADRA, nome);
    else localStorage.removeItem(CHIAVE_MIA_SQUADRA);
  } catch (e) {}
}
const normSq = (s) => (s || "").toLowerCase().replace(/\s+/g, " ").trim();
// "~parola" = segui tutte le squadre della societa' che contengono la parola
const squadraMia = (n, nome) => nome.startsWith("~") ? normSq(n).includes(normSq(nome.slice(1))) : normSq(n) === normSq(nome);
const nomeMostrato = (nome) => nome.startsWith("~") ? nome.slice(1) + " (tutte le squadre)" : nome;
const categoriaBreve = (c) => (c || "").replace(/\s*Girone.*$/i, "").replace(/\s*Femminile/i, " F").replace(/\s*Maschile/i, " M").trim();

// Tutte le partite note (regionali + nazionali) in un'unica lista
function ParzialiSet({ parziali, stile }) {
  if (!Array.isArray(parziali) || parziali.length === 0) return null;
  return <span style={{ color: "var(--text-dim)", fontSize: "0.78rem", fontWeight: 400, ...stile }}>({parziali.join(", ")})</span>;
}

let _mappaParziali = null;
function parzialiPerGara(competizione, casa, ospite) {
  if (!_mappaParziali) {
    _mappaParziali = new Map();
    Object.values(calendarioRegionaliData.partite || {}).flat().forEach((p) => {
      if (Array.isArray(p.parziali) && p.parziali.length) _mappaParziali.set(normSq(p.campionato) + "|" + normSq(p.casa) + "|" + normSq(p.ospite), p.parziali);
    });
  }
  return _mappaParziali.get(normSq(competizione) + "|" + normSq(casa) + "|" + normSq(ospite)) || null;
}

function tuttePartiteSquadre() {
  const punteggi = {};
  (risultatiData.matches || []).forEach((m) => {
    if (m.status === "disputata" && m.score) punteggi[normSq(m.competition) + "|" + normSq(m.home) + "|" + normSq(m.away)] = m.score;
  });
  const lista = [];
  Object.values(calendarioRegionaliData.partite || {}).flat().forEach((p) => {
    if (!p.data) return;
    const ris = p.risultato || punteggi[normSq(p.campionato) + "|" + normSq(p.casa) + "|" + normSq(p.ospite)] || null;
    lista.push({ id: p.id, camp: p.campionato, giornata: p.giornata, data: p.data, ora: (p.ora || "").slice(0, 5), casa: p.casa, ospite: p.ospite, ris, parziali: ris ? p.parziali : undefined });
  });
  [...(risultatiNazionali.matches || []), ...(risultatiNazionaliFipav.matches || [])].forEach((m) => {
    if (!m.dataIso) return;
    const ris = m.status === "disputata" && m.score && m.score !== "da disputare" ? m.score : null;
    lista.push({ id: "n" + m.id, camp: m.competition, giornata: (m.giornata || "").replace(/^Giornata\s*/i, ""), data: m.dataIso, ora: (m.ora || "").slice(0, 5), casa: m.home, ospite: m.away, ris });
  });
  (calendarioSquadreData.partite || []).forEach((p) => {
    if (!p.data) return;
    const dup = lista.some((x) => x.data === p.data && normSq(x.casa) === normSq(p.casa) && normSq(x.ospite) === normSq(p.ospite));
    if (!dup) lista.push({ id: p.id, camp: p.categoria, data: p.data, ora: (p.ora || "").slice(0, 5), casa: p.casa, ospite: p.ospite, ris: p.risultato && p.risultato !== "0-0" ? p.risultato : null, luogo: p.impianto });
  });
  return lista;
}

// Orario d'inizio (senza orario = fine giornata)
function inizioPartita(p) {
  const d = new Date(p.data + "T" + (p.ora || "23:59") + ":00");
  return isNaN(d.getTime()) ? null : d.getTime();
}
// Partita senza risultato e iniziata da meno di 2 ore (o non ancora iniziata)
function ancoraDaGiocare(p) {
  if (p.ris) return false;
  const t = inizioPartita(p);
  if (t === null) return p.data >= new Date().toISOString().slice(0, 10);
  return t + 2 * 3600 * 1000 >= Date.now();
}
// Partita gia' iniziata ma senza risultato
function inCorso(p) {
  const t = inizioPartita(p);
  return !p.ris && t !== null && t <= Date.now();
}

function esitoPartita(p, nome) {
  if (!p.ris) return null;
  const m = String(p.ris).match(/(\d+)\s*-\s*(\d+)/);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2]);
  if (a === b) return null;
  const inCasa = squadraMia(p.casa, nome);
  return (inCasa ? a > b : b > a) ? "V" : "S";
}

function scaricaIcs(partite, nomeFile) {
  const esc = (t) => String(t || "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const f = (data, ora) => data.replace(/-/g, "") + "T" + (ora || "18:00").replace(":", "").slice(0, 4) + "00";
  const fine = (data, ora) => {
    const [h, mi] = (ora || "18:00").split(":").map(Number);
    const d = new Date(2000, 0, 1, h + 2, mi);
    return data.replace(/-/g, "") + "T" + String(d.getHours()).padStart(2, "0") + String(d.getMinutes()).padStart(2, "0") + "00";
  };
  const righe = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PallaVolleyAmo//La mia squadra//IT", "CALSCALE:GREGORIAN"];
  partite.forEach((p) => {
    righe.push(
      "BEGIN:VEVENT",
      "UID:" + p.id + "@pallavolleyamo.it",
      "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART:" + f(p.data, p.ora),
      "DTEND:" + fine(p.data, p.ora),
      "SUMMARY:" + esc(p.casa + " - " + p.ospite),
      "DESCRIPTION:" + esc((p.camp || "") + (p.giornata ? " - Giornata " + p.giornata : "") + " (pallavolleyamo.it)"),
    );
    if (p.luogo) righe.push("LOCATION:" + esc(p.luogo));
    righe.push("END:VEVENT");
  });
  righe.push("END:VCALENDAR");
  const blob = new Blob([righe.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dataBreve(iso) {
  return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
}

function RigaPartitaSquadra({ p, nome, conCalendario }) {
  const esito = esitoPartita(p, nome);
  const mia = (n) => squadraMia(n, nome);
  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: "10px", padding: "0.75rem 1rem", display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
        <div style={{ fontSize: "0.72rem", color: "var(--gold)", textTransform: "uppercase", marginBottom: "0.25rem" }}>
          {dataBreve(p.data)}{p.ora ? ` · ${p.ora}` : ""} · {p.camp}{p.giornata ? ` · G.${p.giornata}` : ""}
        </div>
        <div style={{ fontSize: "0.9rem" }}>
          <span style={{ fontWeight: mia(p.casa) ? 800 : 500, color: mia(p.casa) ? "var(--gold)" : "inherit" }}>{p.casa}</span>
          <span style={{ color: "var(--text-dim)" }}> vs </span>
          <span style={{ fontWeight: mia(p.ospite) ? 800 : 500, color: mia(p.ospite) ? "var(--gold)" : "inherit" }}>{p.ospite}</span>
        </div>
        {p.luogo && <div style={{ fontSize: "0.72rem", color: "var(--text-dim)", marginTop: "0.2rem" }}>{p.luogo}</div>}
      </div>
      {inCorso(p) && (
        <span style={{ fontSize: "0.7rem", fontWeight: 800, padding: "0.15rem 0.5rem", borderRadius: "999px", background: "rgba(212,175,55,0.2)", color: "var(--gold)" }}>In corso · risultato in arrivo</span>
      )}
      {p.ris && (
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <strong style={{ color: "var(--gold)" }}>{p.ris}</strong>
          <ParzialiSet parziali={p.parziali} />
          {esito && (
            <span style={{ fontSize: "0.7rem", fontWeight: 800, padding: "0.15rem 0.5rem", borderRadius: "999px", background: esito === "V" ? "rgba(60,180,90,0.25)" : "rgba(220,70,70,0.25)", color: esito === "V" ? "#5fd37e" : "#ff8a8a" }}>
              {esito === "V" ? "Vinta" : "Persa"}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function MiaSquadraPage() {
  const [nome, setNome] = useState(leggiMiaSquadra());
  const [cerca, setCerca] = useState("");
  const [cat, setCat] = useState("");
  const [linkCopiato, setLinkCopiato] = useState(false);
  const { subscribed: iscritto } = useSubscribed();

  const partite = React.useMemo(() => tuttePartiteSquadre(), []);
  // Campionati che hanno solo i risultati (senza date): es. Serie D maschile, Under 13/14/15, 2a Divisione
  const senzaData = React.useMemo(() => {
    const conDate = new Set(partite.map((p) => normSq(p.camp)));
    return (risultatiData.matches || [])
      .filter((m) => m.competition && !conDate.has(normSq(m.competition)))
      .map((m) => ({
        id: "r" + m.id, camp: m.competition, giornata: (m.giornata || "").replace(/^Giornata\s*/i, ""),
        casa: m.home, ospite: m.away, ris: m.status === "disputata" && m.score && m.score !== "da disputare" ? m.score : null,
      }));
  }, [partite]);
  // squadra -> categorie in cui gioca
  const squadre = React.useMemo(() => {
    const m = {};
    [...partite, ...senzaData].forEach((p) => {
      [p.casa, p.ospite].forEach((n) => {
        if (!n) return;
        const k = normSq(n);
        if (!m[k]) m[k] = { nome: n, cats: new Set() };
        m[k].cats.add(categoriaBreve(p.camp));
      });
    });
    return Object.values(m).sort((x, y) => x.nome.localeCompare(y.nome, "it"));
  }, [partite, senzaData]);

  function scegli(n) { setNome(n); salvaMiaSquadra(n); setCerca(""); setCat(""); }
  function cambia() { setNome(""); salvaMiaSquadra(""); setCat(""); }
  // Arrivo dalle pagine pubbliche delle squadre: /mia-squadra?squadra=Nome
  useEffect(() => {
    try {
      const richiesta = new URLSearchParams(window.location.search).get("squadra");
      if (!richiesta) return;
      const trovata = squadre.find((x) => normSq(x.nome) === normSq(richiesta));
      if (trovata) scegli(trovata.nome);
      window.history.replaceState({}, "", "/mia-squadra");
    } catch (e) {}
  }, []);

  if (!nome) {
    const q = normSq(cerca);
    const trovate = q ? squadre.filter((x) => normSq(x.nome).includes(q)) : [];
    const perCat = {};
    trovate.forEach((x) => x.cats.forEach((c) => { (perCat[c] = perCat[c] || []).push(x.nome); }));
    const cats = Object.keys(perCat).sort((a, b) => a.localeCompare(b, "it"));
    return (
      <main>
        <CampionatiHero titolo="La mia squadra" />
        <section className="section">
          <h2 className="feed-heading">Scegli la tua squadra</h2>
          <p className="state" style={{ marginBottom: "1rem" }}>Scrivi il nome della società: ti mostriamo le sue squadre divise per categoria. Toccane una (o scegli “tutte”): la ricorderemo su questo dispositivo.</p>
          <input
            type="search"
            value={cerca}
            onChange={(e) => setCerca(e.target.value)}
            placeholder="Es. Trestina, Bosico, Perugia…"
            aria-label="Cerca squadra"
            style={{ width: "100%", maxWidth: "460px", padding: "0.7rem 0.9rem", borderRadius: "8px", border: "1px solid var(--border)", background: "transparent", color: "var(--text)", fontSize: "1rem", marginBottom: "1rem" }}
          />
          {trovate.length > 1 && (
            <button className="filter-btn filter-btn--active" style={{ marginBottom: "1rem" }} onClick={() => scegli("~" + cerca.trim())}>
              Segui tutte le squadre “{cerca.trim()}” ({trovate.length})
            </button>
          )}
          {cats.slice(0, 30).map((c) => (
            <div key={c} style={{ marginBottom: "1rem", maxWidth: "460px" }}>
              <h3 style={{ fontSize: "0.8rem", color: "var(--gold)", textTransform: "uppercase", marginBottom: "0.4rem" }}>{c}</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                {perCat[c].map((n) => (
                  <button key={c + n} className="filter-btn" style={{ textAlign: "left" }} onClick={() => scegli(n)}>{n}</button>
                ))}
              </div>
            </div>
          ))}
          {q && trovate.length === 0 && <p className="state">Nessuna squadra trovata.</p>}
        </section>
      </main>
    );
  }

  const oggiISO = new Date().toISOString().slice(0, 10);
  const mieTutte = partite.filter((p) => squadraMia(p.casa, nome) || squadraMia(p.ospite, nome));
  const mieSenzaDataTutte = senzaData.filter((p) => squadraMia(p.casa, nome) || squadraMia(p.ospite, nome));
  const categorie = [...new Set([...mieTutte, ...mieSenzaDataTutte].map((p) => categoriaBreve(p.camp)))].sort((a, b) => a.localeCompare(b, "it"));
  const catAttiva = categorie.includes(cat) ? cat : "";
  const mie = catAttiva ? mieTutte.filter((p) => categoriaBreve(p.camp) === catAttiva) : mieTutte;
  const mieSenzaData = (catAttiva ? mieSenzaDataTutte.filter((p) => categoriaBreve(p.camp) === catAttiva) : mieSenzaDataTutte)
    .sort((a, b) => a.camp.localeCompare(b.camp, "it") || (Number(a.giornata) || 0) - (Number(b.giornata) || 0));
  const ordina = (a, b) => (a.data + a.ora).localeCompare(b.data + b.ora);
  const prossime = mie.filter(ancoraDaGiocare).sort(ordina);
  const giocate = mie.filter((p) => p.ris).sort((a, b) => ordina(b, a));
  const prima = prossime.find((p) => !inCorso(p));

  return (
    <main>
      <CampionatiHero titolo="La mia squadra" />
      <section className="section">
        <InvitoIscrizione testo="Ti piace seguire la tua squadra? Con l'iscrizione leggi anche tutte le notizie." />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", margin: "0.8rem 0 1rem" }}>
          <h2 className="feed-heading" style={{ margin: 0 }}>{nomeMostrato(nome)}</h2>
          <button className="filter-btn" onClick={cambia}>Cambia squadra</button>
        </div>

        {categorie.length > 1 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.5rem" }}>
            <button className={`filter-btn ${!catAttiva ? "filter-btn--active" : ""}`} onClick={() => setCat("")}>Tutte</button>
            {categorie.map((c) => (
              <button key={c} className={`filter-btn ${catAttiva === c ? "filter-btn--active" : ""}`} onClick={() => setCat(c)}>{c}</button>
            ))}
          </div>
        )}

        {prima ? (
          <div style={{ border: "2px solid var(--gold)", borderRadius: "12px", padding: "1rem 1.2rem", marginBottom: "1.5rem", background: "rgba(212,175,55,0.07)" }}>
            <div style={{ fontSize: "0.7rem", color: "var(--gold)", textTransform: "uppercase", fontWeight: 700, marginBottom: "0.4rem" }}>Prossima partita</div>
            <div style={{ fontSize: "1.05rem", fontWeight: 700 }}>{prima.casa} <span style={{ color: "var(--text-dim)", fontWeight: 400 }}>vs</span> {prima.ospite}</div>
            <div style={{ fontSize: "0.85rem", color: "var(--text-dim)", margin: "0.3rem 0 0" }}>
              {new Date(prima.data + "T00:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}{prima.ora ? ` · ore ${prima.ora}` : ""} · {prima.camp}
            </div>
          </div>
        ) : (
          <p className="state" style={{ marginBottom: "1.5rem" }}>{mieSenzaData.length > 0 ? "Le date delle prossime partite non sono ancora disponibili: qui sotto trovi le giornate e i risultati." : "Nessuna partita in programma al momento."}</p>
        )}


        {mie.length > 0 && !iscritto && (
          <div style={{ marginBottom: "1.5rem" }}>
            <InvitoIscrizione testo="Vuoi le partite della tua squadra sul telefono, che si aggiornano da sole?" />
          </div>
        )}
        {mie.length > 0 && iscritto && (() => {
          const linkCal = window.location.origin + "/api/calendario?squadra=" + encodeURIComponent(nome) + (catAttiva ? "&cat=" + encodeURIComponent(catAttiva) : "");
          const apple = /iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent);
          const copiaLink = () => {
            const fatto = () => { setLinkCopiato(true); setTimeout(() => setLinkCopiato(false), 2500); };
            try { navigator.clipboard.writeText(linkCal).then(fatto, () => window.prompt("Copia questo link:", linkCal)); }
            catch (e) { window.prompt("Copia questo link:", linkCal); }
          };
          return (
            <div style={{ border: "1px solid var(--gold)", borderRadius: "10px", padding: "0.9rem 1rem", marginBottom: "1.5rem" }}>
              <div style={{ fontWeight: 700, color: "var(--gold)", marginBottom: "0.3rem" }}>Le partite sul tuo telefono</div>
              <p style={{ fontSize: "0.88rem", margin: "0 0 0.7rem" }}>
                Aggiungi il calendario della squadra al telefono: date, orari e palestre si aggiornano da soli, anche se la partita viene spostata.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                <a className="filter-btn filter-btn--active" style={{ textDecoration: "none" }} target={apple ? undefined : "_blank"} rel="noreferrer" href={apple ? linkCal.replace(/^https?:/, "webcal:") : "https://calendar.google.com/calendar/r?cid=" + encodeURIComponent(linkCal.replace(/^https?:/, "webcal:"))}>{apple ? "Aggiungi al calendario" : "Aggiungi a Google Calendar"}</a>
                <button className="filter-btn" onClick={copiaLink}>{linkCopiato ? "Link copiato" : "Copia il link"}</button>
              </div>
              <p style={{ fontSize: "0.78rem", opacity: 0.75, margin: "0.6rem 0 0" }}>
                Se il pulsante non funziona: copia il link, apri Google Calendar dal computer, scegli Altri calendari, Da URL, e incolla. Poi il calendario compare anche sul telefono, con lo stesso account Google.
              </p>
            </div>
          );
        })()}

        <MiaSquadraInterattiva
          nome={nome}
          mie={mie}
          tutte={partite}
          squadraMia={squadraMia}
          inCorso={inCorso}
          onIcs={scaricaIcs}
        />

        {mieSenzaData.length > 0 && (
          <div style={{ marginTop: "1.5rem" }}>
            <h3 style={{ fontSize: "0.85rem", color: "var(--gold)", textTransform: "uppercase", marginBottom: "0.2rem" }}>Risultati per giornata</h3>
            <p className="state" style={{ margin: "0 0 0.6rem", fontSize: "0.8rem" }}>Per questi campionati abbiamo i risultati ma non ancora le date delle partite.</p>
            {[...new Set(mieSenzaData.map((p) => p.camp))].map((camp) => (
              <div key={camp} style={{ marginBottom: "1rem", maxWidth: "560px" }}>
                <div style={{ fontSize: "0.9rem", fontWeight: 700, marginBottom: "0.3rem" }}>{camp}</div>
                {mieSenzaData.filter((p) => p.camp === camp).map((p) => (
                  <div key={p.id} style={{ display: "flex", gap: "0.6rem", padding: "0.35rem 0", borderBottom: "1px solid var(--border)", fontSize: "0.88rem" }}>
                    <span style={{ color: "var(--text-dim)", minWidth: "2.2rem" }}>G{p.giornata}</span>
                    <span style={{ flex: 1, fontWeight: squadraMia(p.casa, nome) ? 700 : 400 }}>{p.casa}</span>
                    <span style={{ color: "var(--gold)", fontWeight: 700, minWidth: "2.6rem", textAlign: "center" }}>{p.ris || "–"}</span>
                    <span style={{ minWidth: "0" }}><ParzialiSet parziali={p.parziali} stile={{ fontSize: "0.7rem" }} /></span>
                    <span style={{ flex: 1, textAlign: "right", fontWeight: squadraMia(p.ospite, nome) ? 700 : 400 }}>{p.ospite}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {prossime.length > 0 && (
          <div style={{ marginTop: "1rem" }}>
            <button className="filter-btn" onClick={() => scaricaIcs(prossime, "calendario-" + normSq(nome).replace(/[^a-z0-9]+/g, "-") + ".ics")}>Scarica tutto il calendario</button>
          </div>
        )}
      </section>
    </main>
  );
}

// Riquadro con il riepilogo del weekend: visibile solo nel giorno indicato in "data" e il giorno dopo (lunedì e martedì)
function RiepilogoWeekendHome() {
  const r = riepilogoWeekendData || {};
  const [tutto, setTutto] = useState(false);
  if (!r.titolo || !r.testo || !r.data) return null;
  const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const inizio = new Date(r.data + "T12:00:00");
  const fine = new Date(inizio); fine.setDate(inizio.getDate() + 1);
  const oggi = iso(new Date());
  if (oggi < iso(inizio) || oggi > iso(fine)) return null;
  return (
    <section className="riepilogo-weekend">
      <p className="riepilogo-weekend__kicker">{r.etichetta || "Il weekend in sintesi"}</p>
      <h2 className="riepilogo-weekend__titolo">{r.titolo}</h2>
      <p className={"riepilogo-weekend__testo" + (tutto ? "" : " riepilogo-weekend__testo--corto")}>{r.testo}</p>
      {!tutto && r.testo.length > 280 && (
        <button type="button" className="riepilogo-weekend__altro" onClick={() => setTutto(true)}>Leggi tutto</button>
      )}
      <a href="/weekend-umbria" className="riepilogo-weekend__link">{r.link_testo || "Tutti i risultati del weekend →"}</a>
    </section>
  );
}

function DirettaOggiHome() {
  const adesso = new Date();
  const oggi = adesso.getFullYear() + "-" + String(adesso.getMonth() + 1).padStart(2, "0") + "-" + String(adesso.getDate()).padStart(2, "0");
  const lista = (diretteData.dirette || []).filter((d) => {
    if (!d.data || d.data !== oggi) return false;
    const inizio = new Date(d.data + "T" + (d.oraInizio || "20:00") + ":00").getTime();
    return !isNaN(inizio) && adesso.getTime() < inizio + 3 * 3600 * 1000;
  });
  if (lista.length === 0) return null;
  return (
    <section className="section">
      {lista.map((d, i) => (
        <a key={i} href="/dirette" style={{ display: "block", textDecoration: "none", color: "inherit", border: "2px solid #e0443e", borderRadius: "12px", padding: "0.9rem 1.1rem", background: "rgba(224,68,62,0.08)", marginBottom: "0.6rem" }}>
          <div style={{ fontSize: "0.72rem", color: "#ff6b66", textTransform: "uppercase", fontWeight: 800, letterSpacing: "0.05em" }}>Oggi in diretta · ore {d.oraInizio}</div>
          <div style={{ marginTop: "0.3rem", fontSize: "1.05rem", fontWeight: 700 }}>{d.casa} <span style={{ color: "var(--text-dim)", fontWeight: 400 }}>vs</span> {d.ospite}</div>
          <div style={{ marginTop: "0.2rem", fontSize: "0.8rem", color: "var(--text-dim)" }}>{d.categoria}</div>
          <div style={{ marginTop: "0.5rem", color: "var(--gold)", fontWeight: 700, fontSize: "0.85rem" }}>Guarda la diretta →</div>
        </a>
      ))}
    </section>
  );
}

function InvitoIscrizione({ testo }) {
  const { subscribed } = useSubscribed();
  if (subscribed) return null;
  return (
    <a href="/iscrizione" style={{ display: "block", textDecoration: "none", color: "inherit", marginTop: "0.7rem", border: "1px dashed var(--gold)", borderRadius: "10px", padding: "0.7rem 1rem", fontSize: "0.88rem" }}>
      {testo} <strong style={{ color: "var(--gold)" }}>Iscriviti gratis in 10 secondi</strong>
    </a>
  );
}

// Fascia "In un clic" in cima alla homepage: risultati, classifiche, la tua squadra e notizie
function InUnClic({ ultimo, tc }) {
  const nome = leggiMiaSquadra();
  let squadra = "Scegli la tua squadra e segui le sue partite";
  if (nome) {
    const mie = tuttePartiteSquadre().filter((p) => squadraMia(p.casa, nome) || squadraMia(p.ospite, nome));
    const prossima = mie.filter((p) => ancoraDaGiocare(p) && !inCorso(p)).sort((x, y) => (x.data + x.ora).localeCompare(y.data + y.ora))[0];
    squadra = prossima
      ? `${dataBreve(prossima.data)}${prossima.ora ? " ore " + prossima.ora : ""}: ${tc(prossima.casa)} – ${tc(prossima.ospite)}`
      : nomeMostrato(nome) + ": nessuna partita in programma";
  }
  const voci = [
    { href: "/risultati", titolo: "Risultati", testo: ultimo ? `${tc(ultimo.home)} ${String(ultimo.score).replace("-", "–")} ${tc(ultimo.away)}` : "Tutti i campionati umbri" },
    { href: "/classifica", titolo: "Classifiche", testo: "Serie C, D e giovanili" },
    { href: "/mia-squadra", titolo: nome ? "La mia squadra" : "La tua squadra", testo: squadra },
    { href: "/notizie", titolo: "Notizie", testo: "Umbria, Terni, Perugia e Italia" },
  ];
  return (
    <nav className="in-un-clic" aria-label="In un clic">
      {voci.map((v) => (
        <a key={v.href} href={v.href} className="in-un-clic__voce">
          <span className="in-un-clic__titolo">{v.titolo}</span>
          <span className="in-un-clic__testo">{v.testo}</span>
        </a>
      ))}
    </nav>
  );
}

function NuovoArticolo({ chiama }) {
  const vuoto = { societa: "", autore: "", categoria: "Comunicato", provincia: "perugia", titolo: "", testo: "" };
  const [f, setF] = useState(vuoto);
  const [foto, setFoto] = useState("");
  const [stato, setStato] = useState({ tipo: "", testo: "" });
  const [invio, setInvio] = useState(false);
  const societaNote = [...new Set((articoliSocietaData.articoli || []).map((a) => a.societa))].sort();
  const campo = { width: "100%", padding: "0.6rem 0.8rem", borderRadius: "8px", border: "1px solid var(--border)", background: "transparent", color: "var(--text)", fontSize: "0.95rem", fontFamily: "inherit" };
  const lab = { display: "block", fontSize: "0.85rem", fontWeight: 600, margin: "0.9rem 0 0.3rem" };
  const imposta = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  function scegliFoto(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setStato({ tipo: "", testo: "" });
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 1400;
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      setFoto(c.toDataURL("image/jpeg", 0.82));
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { setStato({ tipo: "errore", testo: "Non riesco a leggere questa foto. Prova con una JPG." }); URL.revokeObjectURL(url); };
    img.src = url;
  }

  async function invia(e) {
    e.preventDefault();
    if (!f.societa.trim() || !f.titolo.trim() || f.testo.trim().length < 20) { setStato({ tipo: "errore", testo: "Servono società, titolo e testo." }); return; }
    setInvio(true); setStato({ tipo: "", testo: "" });
    try {
      await chiama({ azione: "articolo", ...f, foto });
      setStato({ tipo: "ok", testo: "Articolo salvato: comparirà sul sito tra qualche minuto." });
      setF(vuoto); setFoto("");
    } catch (x) {
      setStato({ tipo: "errore", testo: x.message });
    } finally { setInvio(false); }
  }

  return (
    <form onSubmit={invia} style={{ maxWidth: "640px" }}>
      <h2 className="feed-heading">Nuovo articolo</h2>
      <p className="state" style={{ margin: "0 0 0.5rem", padding: 0, textAlign: "left", fontSize: "0.88rem" }}>Scrivi o incolla l'articolo di una società e aggiungi la foto: compare nella pagina "Articoli Società". La data è quella di oggi.</p>
      <label style={lab}>Società</label>
      <input list="elenco-societa-art" style={campo} value={f.societa} onChange={imposta("societa")} placeholder="Per esempio: Polisportiva CLT" />
      <datalist id="elenco-societa-art">{societaNote.map((n) => <option key={n} value={n} />)}</datalist>
      <label style={lab}>Titolo</label>
      <input style={campo} value={f.titolo} onChange={imposta("titolo")} maxLength={200} />
      <label style={lab}>Testo (vai a capo per fare i paragrafi)</label>
      <textarea style={{ ...campo, minHeight: "240px", lineHeight: 1.5 }} value={f.testo} onChange={imposta("testo")} />
      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 180px" }}>
          <label style={lab}>Tipo</label>
          <select style={campo} value={f.categoria} onChange={imposta("categoria")}>
            {["Comunicato", "Risultato", "Evento", "Conferma", "Rinnovo", "Nuovo Acquisto"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div style={{ flex: "1 1 180px" }}>
          <label style={lab}>Provincia</label>
          <select style={campo} value={f.provincia} onChange={imposta("provincia")}>
            <option value="perugia">Perugia</option>
            <option value="terni">Terni</option>
          </select>
        </div>
      </div>
      <label style={lab}>Firma (facoltativa, se vuota uso la società)</label>
      <input style={campo} value={f.autore} onChange={imposta("autore")} placeholder="Per esempio: Volley CLT" />
      <label style={lab}>Foto (facoltativa)</label>
      <input type="file" accept="image/*" onChange={scegliFoto} style={{ fontSize: "0.9rem" }} />
      {foto && (
        <div style={{ marginTop: "0.6rem" }}>
          <img src={foto} alt="Anteprima" style={{ maxWidth: "260px", width: "100%", borderRadius: "8px", display: "block" }} />
          <button type="button" className="filter-btn" style={{ marginTop: "0.4rem" }} onClick={() => setFoto("")}>Togli la foto</button>
        </div>
      )}
      <div style={{ marginTop: "1.2rem" }}>
        <button className="filter-btn filter-btn--active" type="submit" disabled={invio}>{invio ? "Salvo..." : "Pubblica l'articolo"}</button>
      </div>
      {stato.testo && <p className="state" style={{ marginTop: "0.8rem", textAlign: "left", fontWeight: 700, color: stato.tipo === "ok" ? "#4caf50" : undefined }}>{stato.testo}</p>}
    </form>
  );
}

// Scheda di Modera: articoli inviati dalle societa', da pubblicare nelle notizie con un clic
function ArticoliRicevuti({ chiama }) {
  const [lista, setLista] = useState(null);
  const [fatti, setFatti] = useState({});
  const [errore, setErrore] = useState("");
  useEffect(() => {
    chiama({ azione: "ricevuti" }).then((j) => setLista(j.ricevuti || [])).catch((x) => { setErrore(x.message); setLista([]); });
  }, []);
  async function agisci(a, azione, provincia) {
    setFatti((f) => ({ ...f, [a.id]: "..." }));
    try {
      await chiama({ azione, id: a.id, provincia });
      setFatti((f) => ({ ...f, [a.id]: azione === "scarta-ricevuto" ? "Scartato" : "Pubblicato: compare nelle notizie tra qualche minuto" }));
    } catch (x) {
      setFatti((f) => ({ ...f, [a.id]: "Errore: " + x.message }));
    }
  }
  const box = { display: "flex", gap: "0.9rem", flexWrap: "wrap", padding: "0.9rem", border: "1px solid var(--border)", borderRadius: "10px" };
  return (
    <>
      <h2 className="feed-heading">Articoli ricevuti</h2>
      <p className="state" style={{ marginBottom: "1rem", textAlign: "left" }}>Sono gli articoli inviati dalle società. Scegli dove pubblicarli: compaiono subito nelle notizie, con testo e foto già pronti.</p>
      {errore && <p className="state">{errore}</p>}
      {lista === null && <p className="state">Carico…</p>}
      {lista && lista.length === 0 && !errore && <p className="state">Nessun articolo in attesa.</p>}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
        {(lista || []).map((a) => (
          <div key={a.id} style={box}>
            {a.foto && <img src={a.foto} alt="" loading="lazy" style={{ width: "120px", height: "90px", objectFit: "cover", borderRadius: "8px" }} />}
            <div style={{ flex: "1 1 260px", minWidth: 0 }}>
              <div style={{ fontSize: "0.72rem", color: "var(--text-dim)" }}>{(a.ricevutoIl || "").slice(0, 10)} · {a.societa} · {a.categoria}</div>
              <div style={{ fontWeight: 700, margin: "0.25rem 0" }}>{a.titolo}</div>
              <div style={{ whiteSpace: "pre-line", fontSize: "0.88rem", maxHeight: "9rem", overflow: "auto" }}>{a.testo}</div>
              {fatti[a.id] ? (
                <div style={{ marginTop: "0.6rem", fontWeight: 700 }}>{fatti[a.id] === "..." ? "Salvo…" : fatti[a.id]}</div>
              ) : (
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.6rem" }}>
                  <button className="filter-btn filter-btn--active" onClick={() => agisci(a, "pubblica-ricevuto", "terni")}>Pubblica su Terni</button>
                  <button className="filter-btn filter-btn--active" onClick={() => agisci(a, "pubblica-ricevuto", "perugia")}>Pubblica su Perugia</button>
                  <button className="filter-btn filter-btn--active" onClick={() => agisci(a, "pubblica-ricevuto", "entrambe")}>Terni + Perugia</button>
                  <button className="filter-btn filter-btn--active" onClick={() => agisci(a, "pubblica-ricevuto", "regionali")}>Pubblica su Regionali</button>
                  <button className="filter-btn filter-btn--active" onClick={() => agisci(a, "pubblica-ricevuto", "nazionali")}>Pubblica su Nazionali</button>
                  <button className="filter-btn" onClick={() => agisci(a, "scarta-ricevuto")}>Scarta</button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function ModeraPage({ tabIniziale }) {
  const [tab, setTab] = useState(tabIniziale || "post");
  const [pw, setPw] = useState(() => { try { return sessionStorage.getItem("pva_modera_pw") || ""; } catch (e) { return ""; } });
  const [dentro, setDentro] = useState(false);
  const [errore, setErrore] = useState("");
  const [fatti, setFatti] = useState({});   // id -> "approvato" | "scartato" | "..."
  const [sez, setSez] = useState({});       // id -> sezione scelta

  useEffect(() => {
    let m = document.querySelector('meta[name="robots"]');
    if (!m) { m = document.createElement("meta"); m.setAttribute("name", "robots"); document.head.appendChild(m); }
    m.setAttribute("content", "noindex, nofollow");
    return () => { m.setAttribute("content", "index, follow"); };
  }, []);

  async function chiama(corpo) {
    const r = await fetch("/api/modera", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw, ...corpo }) });
    let j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.errore || "Errore " + r.status);
    return j;
  }
  async function entra(e) {
    e.preventDefault();
    setErrore("");
    try {
      await chiama({ azione: "verifica" });
      try { sessionStorage.setItem("pva_modera_pw", pw); } catch (x) {}
      setDentro(true);
    } catch (x) { setErrore(x.message); }
  }
  async function scegli(id, azione) {
    setFatti((f) => ({ ...f, [id]: "..." }));
    try {
      await chiama({ azione, id, sezione: sez[id] || "regionali" });
      setFatti((f) => ({ ...f, [id]: azione === "approva" ? "Pubblicato: comparirà sul sito tra qualche minuto" : "Scartato" }));
    } catch (x) {
      setFatti((f) => { const n = { ...f }; delete n[id]; return n; });
      setErrore(x.message);
    }
  }

  const gia = new Set([...Object.keys(facebookApprovatiData.approvati || {}), ...(facebookApprovatiData.scartati || [])]);
  const lista = (facebookCandidatiData.posts || []).filter((p) => !gia.has(p.id) || fatti[p.id]);
  const box = { border: "1px solid var(--border)", borderRadius: "10px", padding: "0.8rem 1rem", display: "flex", gap: "1rem", flexWrap: "wrap" };

  return (
    <main>
      <CampionatiHero titolo="Area riservata" />
      <section className="section">
        {!dentro ? (
          <form onSubmit={entra} style={{ maxWidth: "360px" }}>
            <h2 className="feed-heading">Area riservata</h2>
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" aria-label="Password"
              style={{ width: "100%", padding: "0.7rem 0.9rem", borderRadius: "8px", border: "1px solid var(--border)", background: "transparent", color: "var(--text)", fontSize: "1rem" }} />
            <button className="filter-btn filter-btn--active" type="submit" style={{ marginTop: "0.7rem" }}>Entra</button>
            {errore && <p className="state" style={{ marginTop: "0.7rem" }}>{errore}</p>}
          </form>
        ) : (
          <>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1.2rem" }}>
              <button className={"filter-btn" + (tab === "post" ? " filter-btn--active" : "")} onClick={() => setTab("post")}>Post da approvare</button>
              <button className={"filter-btn" + (tab === "weekend" ? " filter-btn--active" : "")} onClick={() => setTab("weekend")}>Post del weekend</button>
              <button className={"filter-btn" + (tab === "ricevuti" ? " filter-btn--active" : "")} onClick={() => setTab("ricevuti")}>Articoli ricevuti</button>
              <button className={"filter-btn" + (tab === "articolo" ? " filter-btn--active" : "")} onClick={() => setTab("articolo")}>Nuovo articolo</button>
            </div>
            {tab === "ricevuti" ? (
              <ArticoliRicevuti chiama={chiama} />
            ) : tab === "articolo" ? (
              <NuovoArticolo chiama={chiama} />
            ) : tab === "weekend" ? (
              <>
                <h2 className="feed-heading">Post del weekend</h2>
                <GeneraPostWeekend />
              </>
            ) : (
          <>
            <h2 className="feed-heading">Post da approvare</h2>
            <p className="state" style={{ marginBottom: "1rem" }}>Sono i post recenti della pagina Facebook che parlano di società umbre. Scegli la sezione e tocca “Pubblica sul sito”, oppure “Scarta”.</p>
            {errore && <p className="state" style={{ marginBottom: "0.8rem" }}>{errore}</p>}
            {lista.length === 0 && <p className="state">Nessun post da approvare adesso. La lista si aggiorna ogni due ore.</p>}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
              {lista.map((p) => (
                <div key={p.id} style={box}>
                  {p.image && <img src={p.image} alt="" loading="lazy" style={{ width: "120px", height: "90px", objectFit: "cover", borderRadius: "8px" }} />}
                  <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                    <div style={{ fontSize: "0.72rem", color: "var(--text-dim)" }}>{(p.createdTime || "").slice(0, 10)} · {(p.societa || []).join(", ")}</div>
                    <div style={{ whiteSpace: "pre-line", fontSize: "0.9rem", margin: "0.3rem 0", maxHeight: "9rem", overflow: "hidden" }}>{p.testo}</div>
                    {p.permalink && <a href={p.permalink} target="_blank" rel="noopener noreferrer" style={{ fontSize: "0.78rem" }}>Apri su Facebook</a>}
                    {fatti[p.id] ? (
                      <div style={{ marginTop: "0.6rem", fontWeight: 700 }}>{fatti[p.id] === "..." ? "Salvo…" : fatti[p.id]}</div>
                    ) : (
                      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.6rem", alignItems: "center" }}>
                        <select value={sez[p.id] || "regionali"} onChange={(e) => setSez((x) => ({ ...x, [p.id]: e.target.value }))} aria-label="Sezione"
                          style={{ padding: "0.45rem", borderRadius: "8px", border: "1px solid var(--border)", background: "transparent", color: "var(--text)" }}>
                          <option value="regionali">Regionali</option>
                          <option value="perugia">Perugia</option>
                          <option value="terni">Terni</option>
                          <option value="nazionali">Nazionali</option>
                        </select>
                        <button className="filter-btn filter-btn--active" onClick={() => scegli(p.id, "approva")}>Pubblica sul sito</button>
                        <button className="filter-btn" onClick={() => scegli(p.id, "scarta")}>Scarta</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
            )}
          </>
        )}
      </section>
    </main>
  );
}

function CercaPage({ subscribed }) {
  const [q, setQ] = useState(() => { try { return new URLSearchParams(window.location.search).get("q") || ""; } catch (e) { return ""; } });
  const partite = React.useMemo(() => tuttePartiteSquadre(), []);
  const squadre = React.useMemo(() => {
    const m = {};
    partite.forEach((p) => {
      [p.casa, p.ospite].forEach((n) => {
        if (!n) return;
        const k = normSq(n);
        if (!m[k]) m[k] = { nome: n, cats: new Set() };
        m[k].cats.add(categoriaBreve(p.camp));
      });
    });
    return Object.values(m);
  }, [partite]);

  const t = normSq(q).replace(/[']/g, "");
  const ok = (...campi) => t.length >= 2 && campi.some((c) => normSq(c).replace(/[']/g, "").includes(t));
  const oggiISO = new Date().toISOString().slice(0, 10);

  const trSquadre = t.length >= 2 ? squadre.filter((s) => ok(s.nome)).sort((a, b) => a.nome.localeCompare(b.nome, "it")).slice(0, 12) : [];
  const trSocieta = (societaData.societa || []).filter((s) => ok(s.nome, s.citta, s.palazzetto)).slice(0, 8);
  const trAllenatori = (allenatoriData.coaches || []).filter((c) => ok(c.name, c.team)).slice(0, 6);
  const trGloss = (glossarioData.glossario || []).filter((g) => ok(g.termine)).slice(0, 5);
  const qPag = (q || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  const PAGINE_EXTRA = [
    { re: /classific/, label: "Classifiche", sub: "Tutti i campionati", href: "/classifica" },
    { re: /dirett|live/, label: "Dirette live", sub: "Le partite in corso", href: "/dirette" },
    { re: /settimana volley|commento/, label: "La Settimana Volley", sub: "Il commento della settimana", href: "/pallavolo-umbria" },
    { re: /iscritt|partecip/, label: "Squadre iscritte", sub: "Chi partecipa ai campionati", href: "/squadre-iscritte" },
    { re: /head|confront|contro/, label: "Head to Head", sub: "Confronta due squadre", href: "/headtohead" },
    { re: /velasco/, label: "Julio Velasco", sub: "Idee e lezioni del maestro", href: "/velasco" },
    { re: /sched|eserciz/, label: "Schede Allenamento", sub: "Esercizi pronti da usare", href: "/schede" },
    { re: /hubvolley|gestional/, label: "HubVolley", sub: "Il gestionale per la tua società", href: "/hubvolley-demo/" },
    { re: /sponsor|pubblicit/, label: "Sponsor", sub: "Porta il tuo brand nel volley umbro", href: "/sponsor" },
  ];
  const trPagine = qPag.length >= 3
    ? [...PAGINE_EXTRA, ...AV_PAGINE].filter((pg, i, arr) => pg.re.test(qPag) && arr.findIndex((x) => x.href === pg.href) === i).slice(0, 4)
    : [];
  const notizie = [
    ...(facebookNewsData.posts || []).map((p) => ({ ...p, fonte: "PallaVolleyAmo" })),
    ...(newsGeneraliData.posts || []),
    ...(regionaliData.posts || []),
    ...(terniData.posts || []),
    ...(perugiaData.posts || []),
    ...(articoliSocietaData.articoli || []).map((a) => ({ title: a.titolo, excerpt: a.testo, createdTime: a.data, image: a.foto, source: a.societa, permalink: "/" + (a.provincia === "entrambe" ? "terni" : a.provincia), interno: true })),
  ];
  const dataNews = (p) => { const d = new Date(p.createdTime); return isNaN(d) ? 0 : d.getTime(); };
  const visti = new Set();
  const trNews = notizie
    .filter((p) => ok(p.title, p.excerpt))
    .filter((p) => { const k = normSq(p.title || ""); if (visti.has(k)) return false; visti.add(k); return true; })
    .sort((a, b) => dataNews(b) - dataNews(a))
    .slice(0, 12);

  function seguiSquadra(nome) { salvaMiaSquadra(nome); navigateTo("mia-squadra"); }
  function prossima(nome) {
    return partite.filter((p) => ancoraDaGiocare(p) && !inCorso(p) && (squadraMia(p.casa, nome) || squadraMia(p.ospite, nome)))
      .sort((a, b) => (a.data + a.ora).localeCompare(b.data + b.ora))[0];
  }
  const titoloSez = { fontSize: "0.8rem", color: "var(--gold)", textTransform: "uppercase", margin: "1.5rem 0 0.5rem" };
  const box = { border: "1px solid var(--border)", borderRadius: "10px", padding: "0.7rem 1rem", display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", textDecoration: "none", color: "inherit" };
  const tot = trPagine.length + trSquadre.length + trSocieta.length + trAllenatori.length + trGloss.length + trNews.length;

  return (
    <main>
      <CampionatiHero titolo="Cerca" />
      <section className="section">
        <h2 className="feed-heading">Cerca nel sito</h2>
        <input
          type="search"
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Squadra, società, allenatore, notizia, termine…"
          aria-label="Cerca nel sito"
          style={{ width: "100%", maxWidth: "520px", padding: "0.75rem 0.95rem", borderRadius: "8px", border: "1px solid var(--border)", background: "transparent", color: "var(--text)", fontSize: "1rem" }}
        />
        {t.length < 2 && <p className="state" style={{ marginTop: "1rem" }}>Scrivi almeno due lettere: per esempio “Trestina”, “Perugia”, “Velasco”, “ace”.</p>}
        {t.length >= 2 && tot === 0 && <p className="state" style={{ marginTop: "1rem" }}>Nessun risultato per “{q}”.</p>}

        {trPagine.length > 0 && (
          <>
            <h3 style={titoloSez}>Vai alla pagina</h3>
            <div className="cerca-pagine">
              {trPagine.map((pg) => (
                <a key={pg.href} href={pg.href} className="cerca-pagine__item">
                  <span className="cerca-pagine__titolo">{pg.label}</span>
                  <span className="cerca-pagine__sub">{pg.sub}</span>
                </a>
              ))}
            </div>
          </>
        )}

        {trSquadre.length > 0 && (
          <>
            <h3 style={titoloSez}>Squadre</h3>
            {trSquadre.length > 1 && (
              <button className="filter-btn" style={{ marginBottom: "0.5rem" }} onClick={() => seguiSquadra("~" + q.trim())}>Segui tutte le squadre “{q.trim()}”</button>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {trSquadre.map((s) => {
                const pr = prossima(s.nome);
                return (
                  <div key={s.nome} style={box}>
                    <div style={{ flex: "1 1 220px" }}>
                      <div style={{ fontWeight: 700 }}>{s.nome}</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--text-dim)" }}>{[...s.cats].join(" · ")}</div>
                      {pr && <div style={{ fontSize: "0.78rem", marginTop: "0.2rem" }}>Prossima: {dataBreve(pr.data)}{pr.ora ? ` ore ${pr.ora}` : ""} — {pr.casa} vs {pr.ospite}</div>}
                    </div>
                    <button className="filter-btn filter-btn--active" onClick={() => seguiSquadra(s.nome)}>Segui</button>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {trSocieta.length > 0 && (
          <>
            <h3 style={titoloSez}>Società e palazzetti</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {trSocieta.map((s) => (
                <a key={s.id} href="/mappa" style={box}>
                  <div><div style={{ fontWeight: 700 }}>{s.nome}</div>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-dim)" }}>{[s.citta, s.palazzetto].filter(Boolean).join(" · ")}</div></div>
                  <span style={{ color: "var(--gold)", fontSize: "0.8rem" }}>Mappa →</span>
                </a>
              ))}
            </div>
          </>
        )}

        {trAllenatori.length > 0 && (
          <>
            <h3 style={titoloSez}>Allenatori</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {trAllenatori.map((c) => (
                <a key={c.id} href="/allenatori" style={box}>
                  <div><div style={{ fontWeight: 700 }}>{c.name}</div><div style={{ fontSize: "0.75rem", color: "var(--text-dim)" }}>{c.team}</div></div>
                  <span style={{ color: "var(--gold)", fontSize: "0.8rem" }}>Vai →</span>
                </a>
              ))}
            </div>
          </>
        )}

        {trNews.length > 0 && (
          <>
            <h3 style={titoloSez}>Notizie</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {trNews.map((p, i) => {
                const anteprima = (p.excerpt || "").replace(/<[^>]*>/g, "").trim();
                const mostra = anteprima && !/^Fonte:/i.test(anteprima);
                return (
                  <a key={(p.id || p.permalink || "") + i} href={p.interno ? p.permalink : (subscribed ? p.permalink : "/iscrizione")} target={!p.interno && subscribed ? "_blank" : undefined} rel="noopener noreferrer" onClick={p.interno ? (e) => { e.preventDefault(); navigateTo(p.permalink.replace(/^\//, "")); window.scrollTo(0, 0); } : undefined} style={{ ...box, flexWrap: "nowrap", alignItems: "flex-start", justifyContent: "flex-start" }}>
                    {(fotoPropria(p.image) || temaNotizia((p.title || "") + " " + (p.excerpt || ""))) ? <img src={fotoPropria(p.image) || temaNotizia((p.title || "") + " " + (p.excerpt || ""))} alt="" loading="lazy" style={{ width: "96px", height: "72px", objectFit: "cover", borderRadius: "8px", flex: "0 0 auto" }} /> : <div style={{ width: "96px", height: "72px", borderRadius: "8px", background: "var(--border)", flex: "0 0 auto" }} />}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: "0.7rem", color: "var(--gold)", fontWeight: 700, textTransform: "uppercase" }}>{p.source || p.fonte}{dataNews(p) ? " · " + new Date(dataNews(p)).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" }) : ""}</div>
                      <div style={{ fontWeight: 700, fontSize: "0.92rem", margin: "0.15rem 0" }} dangerouslySetInnerHTML={{ __html: p.title }} />
                      {mostra && <div style={{ fontSize: "0.8rem", color: "var(--text-dim)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{anteprima}</div>}
                    </div>
                  </a>
                );
              })}
            </div>
          </>
        )}

        {trGloss.length > 0 && (
          <>
            <h3 style={titoloSez}>Glossario</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {trGloss.map((g) => (
                <a key={g.termine} href="/glossario" style={{ ...box, display: "block" }}>
                  <div style={{ fontWeight: 700 }}>{g.termine}</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-dim)" }}>{truncate(g.definizione, 140)}</div>
                </a>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
}


// Generatore del post del weekend (testo + grafica): si usa dentro l'area riservata /modera
function GeneraPostWeekend() {
  const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const nome = (s) => (s || "").toLowerCase().replace(/(^|[\s\-'])(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/ (Di|Da|Del|Della)(?= )/g, (m) => m.toLowerCase()).replace(/\s+A S D$/, "");
  const macro = (c) => (/^Serie C/.test(c || "") ? 0 : /^Serie D/.test(c || "") ? 1 : 2);
  const dm = (d) => d.slice(8, 10) + "/" + d.slice(5, 7);
  const giornoMese = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" });
  const giornoSett = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long" });

  const oggi = new Date();
  oggi.setHours(12, 0, 0, 0);
  const dow = oggi.getDay();
  const [modo, setModo] = useState(dow === 0 || dow === 1 || dow === 2 ? "risultati" : "anteprima");
  const [giov, setGiov] = useState(true);
  const [copiato, setCopiato] = useState(false);
  const [scelte, setScelte] = useState([]);
  const areaRef = useRef(null);


  const tutte = Object.values(calendarioRegionaliData.partite || {}).flat();
  const filtraGiov = (p) => giov || macro(p.campionato) < 2;
  let righe = [];
  let titolo = "";
  let coda = "";
  // Dati per la grafica del post: date, numero di partite e alcune partite in evidenza
  const intervallo = (d1, d2) => {
    const a = new Date(d1 + "T12:00:00"), b = new Date(d2 + "T12:00:00");
    if (d1 === d2) return a.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
    const fine = b.toLocaleDateString("it-IT", { day: "numeric", month: "long" });
    return (a.getMonth() === b.getMonth() ? a.getDate() : a.toLocaleDateString("it-IT", { day: "numeric", month: "long" })) + " – " + fine;
  };
  const scegliEvidenza = (lista) => {
    const ord = lista.slice().sort((a, b) => macro(a.campionato) - macro(b.campionato) || (a.data + (a.ora || "")).localeCompare(b.data + (b.ora || "")));
    const mie = ord.filter((p) => scelte.includes(p.id));
    const sceltePost = [], visti = new Set();
    if (mie.length) mie.slice(0, 4).forEach((p) => sceltePost.push(p));
    else {
      ord.forEach((p) => { if (sceltePost.length < 5 && !visti.has(p.campionato)) { visti.add(p.campionato); sceltePost.push(p); } });
      ord.forEach((p) => { if (sceltePost.length < 5 && !sceltePost.includes(p)) sceltePost.push(p); });
    }
    return sceltePost.map((p) => ({
      campionato: p.campionato, casa: p.casa.replace(/\s+A S D$/i, ""), ospite: p.ospite.replace(/\s+A S D$/i, ""), risultato: p.risultato,
      quando: new Date(p.data + "T12:00:00").toLocaleDateString("it-IT", { weekday: "short" }).replace(".", "") + "|" + (p.ora || "").slice(0, 5),
    }));
  };
  let grafica = null;
  let candidate = [];

  if (modo === "risultati") {
    const da = new Date(oggi); da.setDate(oggi.getDate() - 6);
    const dai = iso(da), aai = iso(oggi);
    const lista = tutte.filter((p) => p.risultato && p.data >= dai && p.data <= aai && filtraGiov(p));
    candidate = lista;
    const date = lista.map((p) => p.data).sort();
    const fineSett = date.some((d) => { const g = new Date(d + "T12:00:00").getDay(); return g === 0 || g === 6; });
    const etic = fineSett ? "RISULTATI DEL WEEKEND IN UMBRIA" : "ULTIMI RISULTATI IN UMBRIA";
    if (date.length) {
      titolo = "\u{1F3D0} " + etic + " (" + dm(date[0]) + (date[date.length - 1] !== date[0] ? "-" + dm(date[date.length - 1]) : "") + ")";
    } else {
      titolo = "\u{1F3D0} " + etic;
    }
    const gruppi = {};
    lista.forEach((p) => { (gruppi[p.campionato] = gruppi[p.campionato] || []).push(p); });
    Object.keys(gruppi)
      .sort((a, b) => macro(a) - macro(b) || a.localeCompare(b))
      .forEach((c) => {
        righe.push("");
        righe.push("\u{1F539} " + c);
        gruppi[c].sort((a, b) => (a.data + (a.ora || "")).localeCompare(b.data + (b.ora || "")))
          .forEach((p) => righe.push(nome(p.casa) + "  " + p.risultato.replace(/\s/g, "") + "  " + nome(p.ospite)));
      });
    if (!lista.length) righe.push("", "(nessun risultato disponibile negli ultimi giorni)");
    if (lista.length) grafica = { modo, date: intervallo(date[0], date[date.length - 1]), totale: lista.length, nCampionati: new Set(lista.map((p) => p.campionato)).size, evidenza: scegliEvidenza(lista) };
    coda = "\u{1F449} Tutti i risultati e le classifiche su www.pallavolleyamo.it";
  } else {
    const off = (6 - dow + 7) % 7;
    const sab = new Date(oggi); sab.setDate(oggi.getDate() + off);
    const ven = new Date(sab); ven.setDate(sab.getDate() - 1);
    const dom = new Date(sab); dom.setDate(sab.getDate() + 1);
    const giorni = [iso(ven), iso(sab), iso(dom)];
    const lista = tutte.filter((p) => giorni.includes(p.data) && !p.risultato && filtraGiov(p));
    candidate = lista;
    titolo = "\u{1F3D0} IL WEEKEND DEL VOLLEY IN UMBRIA (" + dm(giorni[0]) + "-" + dm(giorni[2]) + ")";
    giorni.forEach((g) => {
      const del = lista.filter((p) => p.data === g).sort((a, b) => macro(a.campionato) - macro(b.campionato) || (a.ora || "").localeCompare(b.ora || ""));
      if (!del.length) return;
      righe.push("");
      righe.push("\u{1F4C5} " + giornoSett(g).toUpperCase() + " " + giornoMese(g));
      del.forEach((p) => righe.push((p.ora || "") + " " + nome(p.casa) + " - " + nome(p.ospite) + " (" + p.campionato.replace(/ Girone.*$/, "") + ")"));
    });
    if (!lista.length) righe.push("", "(nessuna partita in programma)");
    if (lista.length) {
      const dateP = lista.map((p) => p.data).sort();
      grafica = { modo, date: intervallo(dateP[0], dateP[dateP.length - 1]), totale: lista.length, nCampionati: new Set(lista.map((p) => p.campionato)).size, evidenza: scegliEvidenza(lista) };
    }
    coda = "\u{1F449} Il programma completo su www.pallavolleyamo.it/weekend-umbria";
  }

  const testo = [titolo].concat(righe).concat(["", coda, "#pallavolleyamo #pallavolo #umbria #volleyumbria"]).join("\n");

  async function copia() {
    const v = areaRef.current ? areaRef.current.value : testo;
    try { await navigator.clipboard.writeText(v); }
    catch (e) { if (areaRef.current) { areaRef.current.select(); document.execCommand("copy"); } }
    setCopiato(true);
    setTimeout(() => setCopiato(false), 2500);
  }

  const chip = (attivo) => ({
    padding: "0.35rem 0.9rem", borderRadius: "999px", cursor: "pointer", fontSize: "0.85rem",
    border: "1px solid " + (attivo ? "var(--gold)" : "var(--border)"),
    background: attivo ? "var(--gold)" : "transparent",
    color: attivo ? "#000" : "inherit",
  });

  return (
    <>
        <p className="state" style={{ margin: "0 0 1rem", padding: 0, textAlign: "left", fontSize: "0.88rem" }}>Testo pronto da copiare e grafica da allegare per il post Facebook del weekend: anteprima delle partite (giovedì–venerdì) o risultati (lunedì).</p>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.9rem" }}>
          <button onClick={() => setModo("risultati")} style={chip(modo === "risultati")}>Risultati</button>
          <button onClick={() => setModo("anteprima")} style={chip(modo === "anteprima")}>Anteprima weekend</button>
        </div>
        <label style={{ display: "block", fontSize: "0.88rem", marginBottom: "0.9rem" }}>
          <input type="checkbox" checked={giov} onChange={(e) => setGiov(e.target.checked)} /> Includi i campionati giovanili
        </label>
        {candidate.length > 0 && (
          <details style={{ marginBottom: "0.9rem", fontSize: "0.88rem" }}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>
              Partite in evidenza nella grafica {scelte.filter((id) => candidate.some((p) => p.id === id)).length > 0 ? "(" + scelte.filter((id) => candidate.some((p) => p.id === id)).length + " scelte)" : "(automatiche)"}
            </summary>
            <p className="state" style={{ margin: "0.5rem 0", padding: 0, textAlign: "left", fontSize: "0.82rem" }}>Spunta fino a 4 partite: nel post quadrato se ne vedono 3, nella storia 4. Se non scegli niente, le sceglie il sito.</p>
            <div style={{ maxHeight: "260px", overflowY: "auto", border: "1px solid var(--border)", borderRadius: "8px", padding: "0.5rem 0.7rem" }}>
              {candidate.slice().sort((x, y) => macro(x.campionato) - macro(y.campionato) || (x.data + (x.ora || "")).localeCompare(y.data + (y.ora || ""))).map((p) => {
                const attiva = scelte.includes(p.id);
                const piene = scelte.filter((id) => candidate.some((q) => q.id === id)).length >= 4;
                return (
                  <label key={p.id} style={{ display: "block", padding: "0.2rem 0", opacity: !attiva && piene ? 0.5 : 1 }}>
                    <input type="checkbox" checked={attiva} disabled={!attiva && piene}
                      onChange={() => setScelte((x) => (x.includes(p.id) ? x.filter((i) => i !== p.id) : [...x, p.id]))} />{" "}
                    {nome(p.casa)} - {nome(p.ospite)} <span style={{ color: "var(--text-dim)" }}>({p.campionato.replace(/ Girone.*$/, "")}, {giornoSett(p.data).slice(0, 3)} {(p.ora || "").slice(0, 5)}{p.risultato ? ", " + p.risultato : ""})</span>
                  </label>
                );
              })}
            </div>
            {scelte.length > 0 && <button type="button" className="filter-btn" style={{ marginTop: "0.5rem" }} onClick={() => setScelte([])}>Rimetti automatiche</button>}
          </details>
        )}
        <textarea
          key={modo + String(giov) + testo.length}
          ref={areaRef}
          defaultValue={testo}
          rows={18}
          style={{ width: "100%", maxWidth: "720px", fontSize: "0.9rem", lineHeight: 1.5, padding: "0.8rem", borderRadius: "10px", border: "1px solid var(--border)", background: "transparent", color: "inherit", fontFamily: "inherit" }}
        />
        <div style={{ marginTop: "0.9rem", display: "flex", gap: "0.7rem", alignItems: "center", flexWrap: "wrap" }}>
          <button onClick={copia} style={{ ...chip(true), padding: "0.5rem 1.2rem", fontWeight: 600 }}>Copia testo</button>
          <PulsanteGraficaWeekend dati={grafica} stile={{ ...chip(false), padding: "0.5rem 1.2rem", fontWeight: 600, borderColor: "var(--gold)", color: "var(--gold)" }} />
          {copiato && <span style={{ color: "var(--gold)", fontSize: "0.9rem" }}>Copiato! Ora incollalo su Facebook.</span>}
        </div>
    </>
  );
}

function WeekendUmbriaPage() {
  const [filtro, setFiltro] = useState("Tutte");
  const [cerca, setCerca] = useState("");
  const [giornoSel, setGiornoSel] = useState("");
  const [mostraTutte, setMostraTutte] = useState(false);
  const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const nome = (s) => (s || "").toLowerCase().replace(/(^|[\s\-'])(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/ (Di|Da|Del|Della)(?= )/g, (m) => m.toLowerCase());
  const macro = (c) => (/^Serie C/.test(c || "") ? "Serie C" : /^Serie D/.test(c || "") ? "Serie D" : "Giovanili");

  const base = new Date();
  base.setHours(12, 0, 0, 0);
  const dow = base.getDay();
  const offset = dow === 0 ? -1 : dow === 1 ? -2 : 6 - dow;
  const sab = new Date(base);
  sab.setDate(base.getDate() + offset);
  const ven = new Date(sab); ven.setDate(sab.getDate() - 1);
  const dom = new Date(sab); dom.setDate(sab.getDate() + 1);
  const giorni = [iso(ven), iso(sab), iso(dom)];
  const concluso = dow === 1;

  const tuttoIlCalendario = React.useMemo(() => tuttePartiteSquadre(), []);
  const cronacaDi = (p) => {
    const m = tuttoIlCalendario.find((x) => x.id === p.id);
    return m && m.ris ? cronacaPartita(m, tuttoIlCalendario) : "";
  };
  const tutte = Object.values(calendarioRegionaliData.partite || {}).flat()
    .filter((p) => p.data && giorni.includes(p.data));
  const q = normSq(cerca);
  const filtriAttivi = q.length >= 2 || filtro !== "Tutte" || giornoSel !== "" || mostraTutte;
  const visibili = tutte.filter((p) => {
    if (filtro !== "Tutte" && macro(p.campionato) !== filtro) return false;
    if (giornoSel && p.data !== giornoSel) return false;
    if (q.length >= 2) {
      const testo = normSq([p.casa, p.ospite, p.campionato].join(" "));
      return q.split(" ").every((w) => testo.includes(w));
    }
    return true;
  });
  const conteggio = (f) => tutte.filter((p) => f === "Tutte" || macro(p.campionato) === f).length;
  const nomeGiorno = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "short" });
  const reset = () => { setCerca(""); setFiltro("Tutte"); setGiornoSel(""); setMostraTutte(false); };

  const etichetta = (d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  const periodo = new Date(giorni[0] + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" })
    + " – " + new Date(giorni[2] + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });

  const chip = (attivo) => ({
    padding: "0.35rem 0.9rem", borderRadius: "999px", cursor: "pointer", fontSize: "0.85rem",
    border: "1px solid " + (attivo ? "var(--gold)" : "var(--border)"),
    background: attivo ? "var(--gold)" : "transparent",
    color: attivo ? "#000" : "inherit",
  });

  return (
    <main>
      <CampionatiHero titolo="Il weekend in Umbria" />
      <section className="section">
        <h2 className="feed-heading">{concluso ? "Il weekend appena concluso" : "Le partite del weekend"}</h2>
        <CondividiBar titolo="Il weekend in Umbria" percorso="weekend-umbria" />
        <p style={{ color: "var(--gold)", fontSize: "0.85rem", margin: "0 0 0.5rem" }}>{periodo}</p>
        <p style={{ fontSize: "0.93rem", lineHeight: 1.6, maxWidth: "62ch", margin: "0 0 1rem" }}>
          Tutte le gare di Serie C, Serie D e dei campionati giovanili FIPAV Umbria in programma tra venerdì e domenica.
          Il calendario e i risultati si aggiornano automaticamente durante il giorno.
        </p>
        <div className="wk-cerca">
          <input
            type="search"
            className="wk-cerca__campo"
            placeholder="Cerca squadra o campionato (es. Amerina)"
            value={cerca}
            onChange={(e) => setCerca(e.target.value)}
            aria-label="Cerca nelle partite del weekend"
          />
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.6rem" }}>
          {["Tutte", "Serie C", "Serie D", "Giovanili"].map((f) => (
            <button key={f} onClick={() => { setFiltro(f); setMostraTutte(false); }} style={chip(filtro === f)}>{f} <span style={{ opacity: 0.7 }}>({conteggio(f)})</span></button>
          ))}
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1rem" }}>
          {giorni.map((g) => (
            <button key={g} onClick={() => setGiornoSel(giornoSel === g ? "" : g)} style={{ ...chip(giornoSel === g), textTransform: "capitalize" }}>{nomeGiorno(g)}</button>
          ))}
          {filtriAttivi && <button onClick={reset} style={{ ...chip(false), borderStyle: "dashed" }}>Azzera</button>}
        </div>
        {!filtriAttivi && (
          <div className="wk-invito">
            <p style={{ margin: "0 0 0.7rem" }}>
              Ci sono <strong>{tutte.length} partite</strong> in questo weekend. Scrivi il nome di una squadra, scegli un campionato o un giorno e trovi subito le sue partite.
            </p>
            <button onClick={() => setMostraTutte(true)} style={{ ...chip(false), borderColor: "var(--gold)", color: "var(--gold)" }}>Mostra tutte le {tutte.length} partite</button>
          </div>
        )}
        {filtriAttivi && <p style={{ color: "var(--text-dim)", fontSize: "0.85rem", margin: "0 0 1rem" }}>{visibili.length} {visibili.length === 1 ? "partita trovata" : "partite trovate"}</p>}
        {filtriAttivi && !concluso && visibili.some((p) => !p.risultato) && (
          <VicinoATe
            partite={visibili}
            nome={nome}
            etichettaGiorno={(d) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "short" })}
          />
        )}
        {filtriAttivi && visibili.length === 0 && (
          <p style={{ color: "var(--text-dim)" }}>
            Nessuna partita trovata{q ? " per \u201c" + cerca + "\u201d" : ""}{filtro !== "Tutte" ? " in " + filtro : ""}. Il calendario si aggiorna ogni due ore.
          </p>
        )}
        {filtriAttivi && giorni.map((g) => {
          const dellGiorno = visibili
            .filter((p) => p.data === g)
            .sort((a, b) => (a.ora || "").localeCompare(b.ora || ""));
          if (dellGiorno.length === 0) return null;
          if (concluso) {
            const ordine = { "Serie C": 0, "Serie D": 1, "Giovanili": 2 };
            dellGiorno.sort((a, b) => (ordine[macro(a.campionato)] - ordine[macro(b.campionato)]) || (a.ora || "").localeCompare(b.ora || ""));
          }
          const Contenitore = concluso ? "details" : "div";
          const Titolo = concluso ? "summary" : "div";
          return (
            <Contenitore key={g} open={concluso ? (q.length >= 2 || giornoSel ? true : false) : undefined} style={{ marginBottom: "2rem", maxWidth: "720px" }}>
              <Titolo style={{ cursor: concluso ? "pointer" : "default", listStyle: concluso ? "revert" : "none", margin: "0 0 0.6rem" }}>
              <h3 style={{ display: "inline", color: "var(--gold)", fontSize: "1.05rem", textTransform: "capitalize", margin: 0 }}>
                {etichetta(g)} <span style={{ color: "var(--text-dim)", fontSize: "0.8rem" }}>({dellGiorno.length} partite)</span>
              </h3>
              </Titolo>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginTop: "0.6rem" }}>
                {dellGiorno.map((p) => (
                  <div key={p.id} style={{ display: "flex", gap: "0.9rem", alignItems: "flex-start", border: "1px solid var(--border)", borderRadius: "10px", padding: "0.65rem 0.9rem" }}>
                    <div style={{ minWidth: "3.2rem", fontWeight: 700, fontSize: "0.95rem" }}>{p.ora || "—"}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: "0.92rem", lineHeight: 1.4 }}>
                        {nome(p.casa)} <span style={{ color: "var(--text-dim)", fontWeight: 400 }}>–</span> {nome(p.ospite)}
                        {p.risultato && <span style={{ color: "var(--gold)", marginLeft: "0.6rem" }}>{typeof p.risultato === "string" ? p.risultato : ""}</span>}
                        {p.risultato && <ParzialiSet parziali={p.parziali} stile={{ marginLeft: "0.5rem" }} />}
                      </div>
                      <div style={{ color: "var(--text-dim)", fontSize: "0.76rem" }}>
                        {p.campionato}{p.giornata ? " · giornata " + p.giornata : ""}
                      </div>
                      {cronacaDi(p) && <p style={{ fontSize: "0.85rem", lineHeight: 1.5, margin: "0.4rem 0 0" }}>{cronacaDi(p)}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </Contenitore>
          );
        })}
      </section>
    </main>
  );
}

// Riquadro che chiude un contenuto riservato agli iscritti
function ContinuaConIscrizione({ titolo, testo, ritorno }) {
  return (
    <div className="continua-iscr">
      <div className="continua-iscr__sfuma" aria-hidden="true" />
      <div className="continua-iscr__box">
        <p className="continua-iscr__titolo">{titolo}</p>
        <p className="continua-iscr__testo">{testo}</p>
        <a className="continua-iscr__btn" href="/iscrizione"
          onClick={() => { try { sessionStorage.setItem("pva_dopo_iscrizione", ritorno || ""); } catch (e) {} }}>
          Iscriviti gratis e continua a leggere
        </a>
        <p className="continua-iscr__nota">Bastano nome ed email. Nessun costo.</p>
      </div>
    </div>
  );
}

// Immagine fissa dei quadrati de La Settimana Volley: una per sezione, al posto delle foto
function IconaSezioneSettimana({ titolo }) {
  const t = (titolo || "").toLowerCase();
  let marchio = null;
  if (t.includes("superlega")) marchio = "SL";
  else if (t.includes("a2") || t.includes("a3") || t.includes("serie b")) marchio = "A·B";
  else if (t.includes("serie c")) marchio = "C";
  else if (t.includes("serie d")) marchio = "D";
  const svg = { width: 26, height: 26, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  let corpo;
  if (marchio) corpo = <span className="sv-quadro__marchio">{marchio}</span>;
  else if (t.includes("calendario") || t.includes("segnare")) corpo = (<svg {...svg}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>);
  else corpo = (<svg {...svg}><circle cx="12" cy="12" r="9" /><path d="M12 3c2.5 3 2.5 15 0 18M3.5 9c5 1.5 12 1.5 17 0M3.5 15c5-1.5 12-1.5 17 0" /></svg>);
  return <span className="sv-quadro__icona">{corpo}</span>;
}

function PallavoloUmbriaPage() {
  const dati = pallavoloUmbriaData || {};
  const { subscribed: iscritto } = useSubscribed();
  // Chi non e' iscritto legge titolo, occhiello e la prima parte; il resto dopo l'iscrizione gratuita
  const sezioniVisibili = iscritto ? (dati.sezioni || []) : (dati.sezioni || []).slice(0, 1);
  const squadre = dati.squadre || [];
  const derby = dati.derby || null;
  const serieCD = dati.serieCD || {};
  const partiteCD = serieCD.partite || [];
  const archivio = dati.archivio || [];
  const [filtro, setFiltro] = useState("Tutte");
  const [articoloAperto, setArticoloAperto] = useState(null);
  useEffect(() => {
    if (!articoloAperto) return undefined;
    const chiudi = (e) => { if (e.key === "Escape") setArticoloAperto(null); };
    document.addEventListener("keydown", chiudi);
    const prima = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", chiudi); document.body.style.overflow = prima; };
  }, [articoloAperto]);

  const squadreVisibili = squadre.filter((s) =>
    filtro === "Tutte" ? true : filtro === "Femminile" ? s.genere === "F" : s.genere === "M"
  );

  function fmtData(iso) {
    if (!iso) return "";
    return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", {
      weekday: "long", day: "numeric", month: "long",
    });
  }

  function RigaPartita({ p }) {
    return (
      <div style={{ fontSize: "0.88rem", lineHeight: 1.5 }}>
        <div style={{ fontWeight: 600 }}>
          {p.casa} <span style={{ color: "var(--text-dim)" }}>vs</span> {p.ospite}
        </div>
        <div style={{ color: "var(--text-dim)", fontSize: "0.78rem" }}>
          {fmtData(p.quando)}{p.ora ? `, ore ${p.ora}` : ""}
          {p.giornata ? ` (giornata ${p.giornata})` : ""}
        </div>
        {p.impianto && (
          <div style={{ color: "var(--text-dim)", fontSize: "0.78rem" }}>{p.impianto}</div>
        )}
      </div>
    );
  }

  const cardStyle = {
    border: "1px solid var(--border)",
    borderRadius: "10px",
    padding: "1rem 1.1rem",
  };

  return (
    <main>
      <CampionatiHero titolo="La settimana Volley" />
      <section className="section">
        <h2 className="feed-heading">La settimana</h2>
        {dati.settimana && (
          <p style={{ color: "var(--gold)", fontSize: "0.85rem", marginBottom: "0.5rem" }}>
            {dati.settimana}
          </p>
        )}
        {dati.titolo && (
          <h3 style={{ fontSize: "1.3rem", lineHeight: 1.25, margin: "0 0 0.75rem", maxWidth: "26ch" }}>{dati.titolo}</h3>
        )}
        {dati.occhiello && (
          <p style={{ fontSize: "1rem", lineHeight: 1.6, fontWeight: 500, maxWidth: "62ch", margin: "0 0 1.75rem", paddingLeft: "0.9rem", borderLeft: "3px solid var(--gold)" }}>{dati.occhiello}</p>
        )}
        <CondividiBar titolo={dati.titolo} percorso="pallavolo-umbria" />
        {dati.sezioni && dati.sezioni.length > 0 ? (
          <>
            {sezioniVisibili.filter((s) => !s.titolo).map((s, i) => (
              <div key={"intro" + i} style={{ maxWidth: "66ch", marginBottom: "1.5rem" }}>
                {(s.testo || []).map((p, j) => (
                  <p key={j} style={{ fontSize: "0.93rem", lineHeight: 1.7, margin: "0 0 0.85rem" }}>{p}</p>
                ))}
              </div>
            ))}
            {sezioniVisibili.some((s) => s.titolo) && (
              <div className="sv-griglia">
                {sezioniVisibili.filter((s) => s.titolo).map((s, i) => {
                  const anteprima = (s.testo && s.testo[0]) || (s.elenco || []).slice(0, 3).join(" · ");
                  return (
                    <button key={i} type="button" className="sv-quadro" onClick={() => setArticoloAperto(s)}>
                      <IconaSezioneSettimana titolo={s.titolo} />
                      <span className="sv-quadro__titolo">{s.titolo}</span>
                      <span className="sv-quadro__testo">{anteprima}</span>
                      <span className="sv-quadro__leggi">Leggi →</span>
                    </button>
                  );
                })}
              </div>
            )}
            {articoloAperto && (
              <div className="sv-modal" role="dialog" aria-modal="true" aria-label={articoloAperto.titolo} onClick={() => setArticoloAperto(null)}>
                <div className="sv-modal__box" onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="sv-modal__chiudi" onClick={() => setArticoloAperto(null)} aria-label="Chiudi">×</button>
                  <img className="sv-modal__logo" src="/PVALOGOpiccolo.png" alt="PallaVolleyAmo" />
                  <h3 className="sv-modal__titolo">{articoloAperto.titolo}</h3>
                  {(articoloAperto.testo || []).map((p, j) => (
                    <p key={j} style={{ fontSize: "0.95rem", lineHeight: 1.7, margin: "0 0 0.85rem" }}>{p}</p>
                  ))}
                  {articoloAperto.elenco && articoloAperto.elenco.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: "1.2rem", display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                      {articoloAperto.elenco.map((e, k) => (
                        <li key={k} style={{ fontSize: "0.95rem", lineHeight: 1.6 }}>{e}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          dati.commento && (
            <p style={{ lineHeight: 1.75, maxWidth: "66ch", marginBottom: "1.75rem", whiteSpace: "pre-line" }}>{iscritto ? dati.commento : dati.commento.split(/\n\s*\n/)[0]}</p>
          )
        )}

        {!iscritto && (
          <ContinuaConIscrizione
            titolo="Il resto della settimana è per gli iscritti"
            testo="Continua a leggere il commento completo, i derby, le partite da segnare squadra per squadra, Serie C e D e l'archivio delle settimane precedenti."
            ritorno="pallavolo-umbria"
          />
        )}

        {iscritto && derby && (
          <div style={{ ...cardStyle, borderColor: "var(--gold)", background: "rgba(212,175,55,0.07)", marginBottom: "1.75rem" }}>
            <h3 style={{ color: "var(--gold)", fontSize: "1.05rem", margin: "0 0 0.3rem" }}>{derby.titolo}</h3>
            {derby.nota && (
              <p style={{ color: "var(--text-dim)", fontSize: "0.82rem", margin: "0 0 0.85rem" }}>{derby.nota}</p>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
              {(derby.partite || []).map((p, i) => <RigaPartita key={i} p={p} />)}
            </div>
          </div>
        )}

        {iscritto && (<>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.25rem" }}>
          {["Tutte", "Femminile", "Maschile"].map((f) => (
            <button key={f}
              className={`filter-btn ${filtro === f ? "filter-btn--active" : ""}`}
              onClick={() => setFiltro(f)}>
              {f}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "1rem", marginBottom: "2rem" }}>
          {squadreVisibili.map((s) => (
            <div key={s.id} style={cardStyle}>
              <h3 style={{ fontSize: "1.05rem", margin: "0 0 0.15rem" }}>{s.nome}</h3>
              <p style={{ color: "var(--gold)", fontSize: "0.8rem", margin: "0 0 0.85rem" }}>
                {s.categoria}, {s.genere === "F" ? "femminile" : "maschile"}
              </p>

              {s.ultimo && (
                <div style={{ marginBottom: "0.85rem" }}>
                  <div style={{ color: "var(--text-dim)", fontSize: "0.78rem" }}>Ultimo risultato, {s.ultimo.quando}</div>
                  <div style={{ fontWeight: 600, fontSize: "0.92rem" }}>
                    {s.ultimo.casa}{" "}
                    <span style={{ color: "var(--gold)" }}>{s.ultimo.risultato}</span>{" "}
                    {s.ultimo.ospite}
                  </div>
                  {s.ultimo.parziali && s.ultimo.parziali.length > 0 && (
                    <div style={{ color: "var(--text-dim)", fontSize: "0.78rem" }}>
                      {s.ultimo.parziali.join(", ")}
                    </div>
                  )}
                </div>
              )}

              {s.prossima && (
                <div style={{ marginBottom: s.commento ? "0.85rem" : 0 }}>
                  <div style={{ color: "var(--text-dim)", fontSize: "0.78rem", marginBottom: "0.15rem" }}>Prossima partita</div>
                  <RigaPartita p={s.prossima} />
                </div>
              )}

              {s.commento && (
                <p style={{ margin: 0, fontSize: "0.85rem", lineHeight: 1.5, borderLeft: "3px solid var(--gold)", paddingLeft: "0.75rem" }}>
                  {s.commento}
                </p>
              )}
            </div>
          ))}
        </div>

        {(serieCD.commento || partiteCD.length > 0) && (
          <div style={{ marginBottom: "2rem" }}>
            <h3 style={{ color: "var(--gold)", fontSize: "1.05rem", marginBottom: "0.5rem" }}>Serie C e D</h3>
            {serieCD.commento && (
              <p style={{ lineHeight: 1.6, maxWidth: "70ch", marginBottom: "0.85rem" }}>{serieCD.commento}</p>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
              {partiteCD.map((p, i) => (
                <div key={i} style={cardStyle}>
                  {p.categoria && (
                    <div style={{ color: "var(--gold)", fontSize: "0.78rem", marginBottom: "0.2rem" }}>{p.categoria}</div>
                  )}
                  <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                    {p.casa}{" "}
                    {p.risultato
                      ? <span style={{ color: "var(--gold)" }}>{p.risultato}</span>
                      : <span style={{ color: "var(--text-dim)" }}>vs</span>}{" "}
                    {p.ospite}
                  </div>
                  {p.quando && (
                    <div style={{ color: "var(--text-dim)", fontSize: "0.78rem" }}>
                      {fmtData(p.quando)}{p.ora ? `, ore ${p.ora}` : ""}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {archivio.length > 0 && (
          <div>
            <h3 style={{ fontSize: "1.05rem", marginBottom: "0.75rem" }}>Settimane precedenti</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
              {archivio.map((a, i) => (
                <div key={i} style={cardStyle}>
                  <details><summary style={{ cursor: "pointer", color: "var(--gold)", fontSize: "0.8rem", marginBottom: "0.25rem" }}>{a.settimana} · leggi</summary>
                  <p style={{ margin: "0.5rem 0 0", fontSize: "0.85rem", lineHeight: 1.5, whiteSpace: "pre-line" }}>{a.commento}</p></details>
                </div>
              ))}
            </div>
          </div>
        )}
        </>)}
      </section>
    </main>
  );
}

export default function App() {
const route = useRoute();
// SEO_PAGINE: titolo, descrizione e canonical per ogni pagina
useEffect(() => {
  const SITO = "https://www.pallavolleyamo.it";
  const SEO = {
    "weekend-umbria": ["Il weekend in Umbria: partite di Serie C, D e giovanili | PallaVolleyAmo", "Tutte le partite di pallavolo del weekend in Umbria: Serie C, Serie D e campionati giovanili FIPAV, con orari e risultati aggiornati."],
    "mia-squadra": ["La mia squadra: partite e risultati | PallaVolleyAmo", "Scegli la tua squadra di pallavolo: prossime partite, risultati e calendario da salvare sul telefono."],
    "cerca": ["Cerca nel sito | PallaVolleyAmo", "Cerca squadre, società, allenatori, notizie e termini della pallavolo umbra."],
    "home": ["PallaVolleyAmo — Volley Umbria", "Il sito di riferimento per la pallavolo in Umbria: risultati, classifiche, notizie e campionati FIPAV aggiornati ogni giorno."],
    "squadre-iscritte": ["Squadre iscritte ai campionati di pallavolo in Umbria | PallaVolleyAmo", "Le squadre iscritte ai campionati FIPAV Umbria di Serie C, Serie D e Prima Divisione, con le palestre dove giocano."],
    "headtohead": ["Testa a testa tra squadre di pallavolo umbre | PallaVolleyAmo", "Confronta due squadre umbre: precedenti, risultati e classifica."],
    "mental-coach": ["Mental coach per la pallavolo | PallaVolleyAmo", "Allenare la mente nella pallavolo: concentrazione, gestione della pressione e fiducia."],
    "rosa": ["Invia la rosa della squadra | PallaVolleyAmo", "Le società umbre possono inviare la rosa delle loro squadre di pallavolo."],
    "sponsor": ["Diventa sponsor di PallaVolleyAmo | PallaVolleyAmo", "Come sostenere PallaVolleyAmo, il portale della pallavolo umbra, e farsi vedere da squadre, atleti e famiglie."],
    "iscrizione": ["Iscriviti gratis a PallaVolleyAmo | PallaVolleyAmo", "Iscriviti gratis: tutte le notizie della pallavolo umbra, La Settimana Volley completa e il calendario della tua squadra."],
    "il-punto": ["Il Punto di PallaVolleyAmo: i commenti sul volley umbro | PallaVolleyAmo", "I commenti della redazione di PallaVolleyAmo sulle notizie della pallavolo umbra e nazionale."],
    "pallavolo-umbria": ["La Settimana Volley — commenti e notizie | PallaVolleyAmo", "Il commento settimanale sulla pallavolo umbra: squadre, derby, campionati nazionali e regionali, con le partite da non perdere."],
    "regionali": ["Campionati regionali di pallavolo in Umbria | PallaVolleyAmo", "Serie C, Serie D e campionati giovanili FIPAV Umbria: calendari, risultati e classifiche aggiornati."],
    "nazionale": ["Pallavolo nazionale: notizie e risultati | PallaVolleyAmo", "Le ultime notizie e i risultati della pallavolo italiana: Nazionale, SuperLega e Serie A."],
    "nazionali": ["Campionati nazionali di pallavolo | PallaVolleyAmo", "Serie A, Serie B e campionati nazionali: le squadre umbre e i risultati della settimana."],
    "terni": ["Pallavolo a Terni e provincia | PallaVolleyAmo", "Notizie, risultati e squadre di pallavolo di Terni, Narni e della provincia."],
    "perugia": ["Pallavolo a Perugia e provincia | PallaVolleyAmo", "Notizie, risultati e squadre di pallavolo di Perugia e della provincia."],
    "risultati": ["Risultati pallavolo Umbria | PallaVolleyAmo", "Tutti i risultati delle partite di pallavolo in Umbria, dalla Serie C ai campionati giovanili."],
    "calendario": ["Calendario partite pallavolo Umbria | PallaVolleyAmo", "Il calendario delle prossime partite dei campionati di pallavolo in Umbria."],
    "classifica": ["Classifiche pallavolo Umbria | PallaVolleyAmo", "Le classifiche aggiornate dei campionati di pallavolo umbri, maschili e femminili."],
    "dirette": ["Pallavolo in diretta | PallaVolleyAmo", "Le partite di pallavolo da seguire in diretta."],
    "mercato": ["Mercato pallavolo Umbria: cerco e offro | PallaVolleyAmo", "Il mercato della pallavolo umbra: giocatori, allenatori e squadre che cercano e offrono."],
    "palestra": ["La palestra del volley: tecnica, fisico, mente | PallaVolleyAmo", "Impara e allenati: i fondamentali, la preparazione fisica, il mental coach e le schede di allenamento per la pallavolo."],
    "fondamentali": ["I fondamentali della pallavolo | PallaVolleyAmo", "Battuta, ricezione, palleggio, attacco, muro e difesa: i fondamentali della pallavolo spiegati."],
    "palloni": ["Palloni in ordine, il gioco | PallaVolleyAmo", "Scegli la tua squadra e metti in ordine i palloni contro il tempo. Il primo livello è libero."],
    "archivio-riservato": ["Archivio riservato | PallaVolleyAmo", "Pagina privata."],
    "allenatore-virtuale": ["Allenatore virtuale | PallaVolleyAmo", "Fai una domanda sulla pallavolo: tecnica, mentalità, allenamento, regole e partite. Trovi la risposta nelle schede del sito."],
    "glossario": ["Glossario della pallavolo | PallaVolleyAmo", "Il glossario dei termini della pallavolo, dalla A alla Z."],
    "schede": ["Schede tecniche per allenatori di pallavolo | PallaVolleyAmo", "Schede tecniche ed esercizi per allenatori di pallavolo."],
    "velasco": ["Julio Velasco: pensieri e insegnamenti | PallaVolleyAmo", "Le frasi e gli insegnamenti di Julio Velasco per allenatori e giocatori."],
    "pillole": ["Pillole di pallavolo | PallaVolleyAmo", "Ogni giorno una pillola di pallavolo: consigli, tecnica e curiosità."],
    "squadre-top": ["Squadre top di pallavolo | PallaVolleyAmo", "Le squadre di vertice della pallavolo italiana e umbra."],
    "preparazione-fisica": ["Preparazione fisica per la pallavolo | PallaVolleyAmo", "Esercizi di preparazione fisica per pallavolisti: core, gambe, spalle e pliometria."],
    "camp": ["Camp di pallavolo | PallaVolleyAmo", "I camp di pallavolo estivi e invernali per giovani atleti."],
    "agenda": ["Agenda eventi di pallavolo | PallaVolleyAmo", "Gli eventi, i tornei e gli appuntamenti della pallavolo umbra."],
    "mappa": ["Mappa delle società di pallavolo in Umbria | PallaVolleyAmo", "La mappa delle società e dei palazzetti di pallavolo in Umbria."],
    "chi-siamo": ["Chi siamo | PallaVolleyAmo", "PallaVolleyAmo, il portale dedicato alla pallavolo umbra."],
    "per-le-societa": ["Per le società di pallavolo | PallaVolleyAmo", "Cosa offre PallaVolleyAmo alle società umbre: visibilità, risultati, cronache, notizie e come partecipare. Gratis."],
    "invia-articolo": ["Invia il tuo articolo | PallaVolleyAmo", "Le società di pallavolo umbre possono inviare comunicati, risultati ed eventi: compaiono nelle notizie di Terni e Perugia."],
    "allenatori2": ["Allenatori di pallavolo | PallaVolleyAmo", "Gli allenatori della pallavolo umbra e i loro consigli."]
  };
  const info = SEO[route] || SEO["home"];
  document.title = info[0];
  const metaNome = (attr, nome, valore) => {
    let el = document.head.querySelector(`meta[${attr}="${nome}"]`);
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, nome);
      document.head.appendChild(el);
    }
    el.setAttribute("content", valore);
  };
  metaNome("name", "description", info[1]);
  metaNome("property", "og:title", info[0]);
  metaNome("property", "og:description", info[1]);
  let link = document.head.querySelector("link[rel=canonical]");
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", route === "home" ? SITO + "/" : SITO + "/" + route);
}, [route]);
useEffect(() => {
  // Link interni normali ("/risultati"): si cambia pagina senza ricaricare il sito.
  // Le pagine statiche (/squadra/..., /s/..., /hubvolley-demo/) e i file si aprono normalmente.
  function handleClick(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest("a[href]");
    if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
    let href = link.getAttribute("href");
    if (href.startsWith("#/")) href = href.slice(1);
    const m = href.match(/^\/([a-z0-9-]*)(\?[^#]*)?$/i);
    if (!m) return;
    e.preventDefault();
    navigateTo((m[1] || "home") + (m[2] || ""));
  }
  document.addEventListener("click", handleClick);
  return () => document.removeEventListener("click", handleClick);
}, []);
  const { subscribed, subscribe, unsubscribe } = useSubscribed();
useEffect(() => {
  if (subscribed) return;
  let ultimo = 0;
  try { ultimo = Number(localStorage.getItem("pva_banner_chiuso") || 0); } catch (e) {}
  if (Date.now() - ultimo < 7 * 24 * 3600 * 1000) return;
  const t = setTimeout(() => setShowBannerIscrizione(true), 30000);
  return () => clearTimeout(t);
}, [subscribed]);
  const [showSplash, setShowSplash] = useState(true);
  const [showPillola, setShowPillola] = useState(false);
  useEffect(() => {
    const oggi = new Date().toISOString().slice(0, 10);
    let visto = null;
    try { visto = localStorage.getItem("pva_pillola_data"); } catch (e) {}
    if (visto === oggi) return;
    const t = setTimeout(() => {
      setShowPillola(true);
      try { localStorage.setItem("pva_pillola_data", oggi); } catch (e) {}
    }, 8000);
    return () => clearTimeout(t);
  }, []);
  const [showBannerIscrizione, setShowBannerIscrizione] = useState(false);
  const pilloleList = pilloleData.pillole || [];
  const pillolaDiOggi = pilloleList[(new Date().getDate() - 1) % pilloleList.length];
  const [darkMode, setDarkMode] = useState(false);

  const allPosts = [
    ...(nazionaleData.posts || []),
    ...(nazionaliData.posts || []),
    ...(regionaliData.posts || []),
  ];

  const latestFive = [...(newsGeneraliData.posts || [])]
    .sort((a, b) => parseDate(b) - parseDate(a))
    .slice(0, 5);

  useEffect(() => {
    document.body.classList.toggle("light-mode", darkMode);
  }, [darkMode]);

  if (showSplash) return <SplashScreen onDone={() => setShowSplash(false)} />;

  return (
    <>
    {showPillola && <PillolaToast pillola={pillolaDiOggi} onClose={() => setShowPillola(false)} />}
      <Masthead latestFive={[...(regionaliData.posts || [])].sort((a, b) => parseDate(b) - parseDate(a)).slice(0, 5)} darkMode={darkMode} toggleDark={() => setDarkMode((d) => !d)} subscribed={subscribed} />
      <Breadcrumb route={route} />
      <div className="page-layout">
        <SidebarLeft localNews={SECTIONS[route] ? [] : [...(terniData.posts || []), ...(perugiaData.posts || [])].sort((a, b) => parseDate(b) - parseDate(a)).slice(0, 5)} />

        <div className="page-content">
          {route === "home" && <HomePage latestNews={latestFive} />}
          {route === "chi-siamo" && <ChiSiamoPage />}
          {route === "privacy" && <PrivacyPage />}
          {route === "pallavolo-umbria" && <PallavoloUmbriaPage />}
          {route === "notizie" && <VaiA pagina="regionali" />}
          {route === "il-punto" && <IlPuntoPage />}
          {route === "weekend-umbria" && <WeekendUmbriaPage />}
          {route === "post-facebook" && <ModeraPage tabIniziale="weekend" />}
          {!["home","notizie","il-punto","nazionale","nazionali","regionali","atleta-settimana","squadra-settimana","palestra","per-le-societa","risultati-seriec", "risultati-seried", "risultati-1div", "risultati-2div","giovanili","terni","mappa","perugia","preparazione-fisica","risultati","rosa","calendario","classifica","andamento","headtohead","campi","fondamentali","glossario","allenatore-virtuale","archivio-riservato","palloni","pillole","schede","velasco","allenatori2","sponsor","commenti","chi-siamo","nostri-sponsor","agenda","articoli-societa","invia-articolo","squadre-top","dirette","iscrizione","squadre-iscritte","privacy","calendario-regionale","mental-coach","pallavolo-umbria","weekend-umbria","post-facebook","mia-squadra","allenatori","redazione","cerca","modera"].includes(route) && <NotFoundPage />}
          {route === "nostri-sponsor" && <NostriSponsorPage />}
          {route === "sponsor" && <SponsorPage />}
          {route === "iscrizione" && (
            <IscrizionePage subscribed={subscribed} subscribe={subscribe} unsubscribe={unsubscribe} />
          )}
          {route === "redazione" && <RedazionePage />}
          {route === "velasco" && <VelascoPage />}
          {route === "glossario" && <GlossarioPage />}
          {route === "allenatore-virtuale" && <AllenatoreVirtualePage />}
          {route === "archivio-riservato" && <ArchivioRiservatoPage />}
          {route === "palloni" && <PalloniPage />}
          {route === "atleta-settimana" && <VaiA pagina="squadra-settimana" />}
          {route === "squadra-settimana" && <SquadraSettimanaPage />}
          {route === "mappa" && <MappaPage />}
          {route === "agenda" && <VaiA pagina="risultati" />}
          {route === "schede" && <SchedePage />}
          {route === "squadre-top" && <SquadreTopPage />}
          {route === "pillole" && <PillolePage />}
          {route === "palestra" && <PalestraPage />}
          {route === "per-le-societa" && <PerLeSocietaPage />}
          {route === "fondamentali" && <FondamentaliPage />}
          {route === "mental-coach" && <MentalCoachPage />}
          {route === "preparazione-fisica" && <PreparazioneFisicaPage />}
          {route === "articoli-societa" && <VaiAlleNotizie />}
          {route === "invia-articolo" && <InviaArticoloPage subscribed={subscribed} />}
          {route === "allenatori2" && <Allenatori2Page />}
          {route === "campi" && <CampiPage />}
          {route === "andamento" && <AndamentoPage />}
          {route === "headtohead" && <HeadToHeadPage />}
          {route === "classifica" && <ClassificaPage />}
          {route === "dirette" && <DiretteLivePage />}
          {route === "squadre-iscritte" && <SquadreIscrittePage />}
          {route === "mia-squadra" && <MiaSquadraPage />}
          {route === "cerca" && <CercaPage subscribed={subscribed} />}
          {route === "modera" && <ModeraPage />}
          {route === "risultati" && <CalendarioCompletoPage />}
          {route === "risultati-seriec" && <RisultatiPage cat="Serie C" />}
          {route === "risultati-seried" && <RisultatiPage cat="Serie D" />}
          {route === "risultati-1div" && <RisultatiPage cat="1 Divisione" />}
          {route === "risultati-2div" && <RisultatiPage cat="2 Divisione" />}
          {route === "calendario" && <CalendarioCompletoPage modo="calendario" />}
          {route === "rosa" && <RosaPage />}
          {route === "allenatori" && <VaiA pagina="allenatori2" />}
          {route === "giovanili" && <GiovaniliPage />}
          {SECTIONS[route] && <SectionPage slug={route} subscribed={subscribed} />}
        </div>
        <SidebarRight />
      </div>

      <Footer />
      {showBannerIscrizione && !subscribed && (
        <BannerIscrizione onClose={() => { setShowBannerIscrizione(false); try { localStorage.setItem("pva_banner_chiuso", String(Date.now())); } catch (e) {} }} />
      )}
      <Analytics />
    </>
  );
}

function formatDateTime(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleString("it-IT", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function LastUpdated() {
  const timestamps = [
    nazionaleData.generatedAt,
    nazionaliData.generatedAt,
    regionaliData.generatedAt,
    terniData.generatedAt,
    perugiaData.generatedAt,
    risultatiData.generatedAt,
  ].filter(Boolean);

  if (timestamps.length === 0) return null;

  const latest = timestamps.sort().slice(-1)[0];
  const formatted = formatDateTime(latest);
  if (!formatted) return null;

  return (
    <p className="visit-counter">
      Ultimo aggiornamento completo: <strong>{formatted}</strong>
      <br />
      <span style={{ fontSize: "0.85em", opacity: 0.85 }}>I risultati si controllano ogni 2 ore</span>
    </p>
  );
}

function VisitCounter() {
  // Contatore visite tramite badge immagine (servizio gratuito
  // hits.sh) - non genera errori in console anche se il servizio
  // esterno e' irraggiungibile, perche' un'immagine che non carica
  // semplicemente non appare, senza interrompere il resto del sito.
  return (
    <p className="visit-counter">
      <img
        src="https://hits.sh/pallavolleyamo.it.svg?style=flat-square&label=visite&color=d4af37&labelColor=0b0b0c"
        alt="Contatore visite"
        className="visit-counter__badge"
      />
    </p>
  );
}
function PrivacyPage() {
  return (
    <main className="page-content">
      <h1 className="page-title">Privacy Policy</h1>
      <p style={{ color: "var(--text-dim)", fontSize: "0.85rem", marginBottom: "2rem" }}>
        Ultimo aggiornamento: Settembre 2026
      </p>

      <section style={{ marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.1rem", color: "var(--gold)", marginBottom: "0.75rem" }}>Titolare del trattamento</h2>
        <p>
          Il titolare del trattamento dei dati raccolti tramite il sito PallaVolleyAmo (pallavolleyamo.it) è
          il gestore del sito. Per qualsiasi richiesta relativa alla privacy è possibile contattarci tramite
          il modulo presente nella sezione "Chi Siamo" del sito.
        </p>
      </section>

      <section style={{ marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.1rem", color: "var(--gold)", marginBottom: "0.75rem" }}>Quali dati raccogliamo</h2>
        <p style={{ marginBottom: "0.75rem" }}>
          PallaVolleyAmo raccoglie un numero limitato di dati, esclusivamente per il funzionamento del sito:
        </p>
        <ul style={{ paddingLeft: "1.2rem", lineHeight: 1.8 }}>
          <li><strong>Indirizzo email</strong>, quando ti iscrivi al sito o invii un articolo/una rosa tramite i moduli dedicati (gestiti dal servizio esterno Formspree).</li>
          <li><strong>Dati di navigazione anonimi</strong>, tramite il contatore di visite (servizio esterno hits.sh), che può registrare l'indirizzo IP in forma aggregata per conteggiare gli accessi al sito.</li>
          <li><strong>Preferenza di iscrizione</strong>, salvata localmente nel tuo browser (localStorage) per ricordare se hai sbloccato i contenuti riservati. Questo dato resta sul tuo dispositivo e non viene trasmesso ai nostri server.</li>
          <li><strong>Cookie pubblicitari e di profilazione</strong>, gestiti da Google AdSense per mostrare annunci pubblicitari, anche personalizzati in base ai tuoi interessi (vedi sezione dedicata sotto).</li>
        </ul>
      </section>

      <section style={{ marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.1rem", color: "var(--gold)", marginBottom: "0.75rem" }}>Come usiamo i tuoi dati</h2>
        <ul style={{ paddingLeft: "1.2rem", lineHeight: 1.8 }}>
          <li>L'email raccolta tramite iscrizione viene usata unicamente per riconoscerti come utente iscritto e, se hai acconsentito, per comunicazioni relative al sito.</li>
          <li>I dati inviati tramite i moduli "Articoli Società" e "Invia Rosa" vengono usati esclusivamente per pubblicare i contenuti richiesti sul sito.</li>
          <li>Non vendiamo, condividiamo o cediamo i tuoi dati a terzi per scopi diversi da quelli sopra indicati, salvo quanto necessario al funzionamento dei servizi terzi utilizzati (Formspree, Google AdSense, hits.sh).</li>
        </ul>
      </section>

      <section style={{ marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.1rem", color: "var(--gold)", marginBottom: "0.75rem" }}>Google AdSense e cookie pubblicitari</h2>
        <p style={{ marginBottom: "0.75rem" }}>
          Questo sito utilizza Google AdSense per mostrare pubblicità. Google, in qualità di fornitore terzo,
          utilizza cookie per pubblicare annunci basati sulle precedenti visite dell'utente a questo o ad altri siti web.
          L'utilizzo di cookie di profilazione da parte di Google consente a Google e ai suoi partner di pubblicare
          annunci basati sulla visita dell'utente al presente sito e/o ad altri siti Internet.
        </p>
        <p>
          Per gli utenti dello Spazio economico europeo, del Regno Unito e della Svizzera il consenso ai cookie pubblicitari viene richiesto tramite il messaggio di Google (piattaforma di gestione del consenso certificata, conforme allo standard IAB TCF), che puoi riaprire in qualsiasi momento per cambiare la tua scelta. Puoi disattivare la pubblicità personalizzata visitando le
          {" "}<a href="https://adssettings.google.com/" target="_blank" rel="noreferrer" style={{ color: "var(--gold)" }}>
            Impostazioni annunci di Google
          </a>. In alternativa, puoi visitare
          {" "}<a href="https://www.aboutads.info/choices/" target="_blank" rel="noreferrer" style={{ color: "var(--gold)" }}>
            www.aboutads.info
          </a> per disattivare l'uso dei cookie per la pubblicità comportamentale da parte di terzi fornitori.
        </p>
      </section>

      <section style={{ marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.1rem", color: "var(--gold)", marginBottom: "0.75rem" }}>Servizi terzi utilizzati</h2>
        <ul style={{ paddingLeft: "1.2rem", lineHeight: 1.8 }}>
          <li><strong>Formspree</strong> — gestisce l'invio dei moduli del sito (iscrizione, articoli società, rosa squadre, mercato). Consulta la <a href="https://formspree.io/legal/privacy-policy/" target="_blank" rel="noreferrer" style={{ color: "var(--gold)" }}>privacy policy di Formspree</a>.</li>
          <li><strong>Google AdSense</strong> — gestisce la pubblicità sul sito. Consulta la <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" style={{ color: "var(--gold)" }}>privacy policy di Google</a>.</li>
          <li><strong>hits.sh</strong> — fornisce il contatore di visite visibile nel footer del sito.</li>
          <li><strong>Vercel</strong> — fornisce l'hosting del sito.</li>
        </ul>
      </section>

      <section style={{ marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.1rem", color: "var(--gold)", marginBottom: "0.75rem" }}>I tuoi diritti</h2>
        <p>
          In qualsiasi momento hai il diritto di chiedere l'accesso, la rettifica o la cancellazione dei tuoi dati
          personali, nonché di opporti al loro trattamento, contattandoci tramite il modulo nella sezione
          "Chi Siamo". Puoi inoltre cancellare in autonomia la tua iscrizione al sito eliminando i dati
          salvati localmente dal tuo browser.
        </p>
      </section>

      <section>
        <h2 style={{ fontSize: "1.1rem", color: "var(--gold)", marginBottom: "0.75rem" }}>Modifiche a questa policy</h2>
        <p>
          Questa informativa può essere aggiornata periodicamente per riflettere cambiamenti nei servizi utilizzati
          dal sito. Ti invitiamo a consultarla periodicamente.
        </p>
      </section>
    </main>
  );
}
