import React, { useEffect, useMemo, useRef, useState } from "react";
import { calcola, numGiornata } from "./ClassificaInterattiva.jsx";

// Grafici animati della pagina Classifiche, solo SVG e CSS (nessuna libreria).
// Tre viste: "Corsa ai punti" (la classifica giornata per giornata, con Play),
// "Andamento" (la posizione di ogni squadra nel tempo) e "Vinte e perse".
// Questo file viene caricato solo quando serve, per non appesantire il sito.

const RIGA = 30; // altezza di una riga nella corsa ai punti, in pixel

function senzaAnimazioni() {
  return typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Diventa true la prima volta che l'elemento entra nello schermo
function useVisibile(ref) {
  const [vis, setVis] = useState(false);
  useEffect(() => {
    if (vis || !ref.current) return;
    if (typeof IntersectionObserver === "undefined") { setVis(true); return; }
    const io = new IntersectionObserver((voci) => {
      if (voci.some((v) => v.isIntersecting)) { setVis(true); io.disconnect(); }
    }, { threshold: 0.25 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, vis]);
  return vis;
}

// Diventa true subito dopo il primo disegno: serve per far partire le barre da zero
function useMontato() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setOk(true)));
    return () => cancelAnimationFrame(r);
  }, []);
  return ok;
}

function nomeCorto(n) {
  return n.length > 22 ? n.slice(0, 20).replace(/[\s.\-]+$/, "") + "\u2026" : n;
}

export default function GraficiClassifica({ partite, nomeSq = (n) => n }) {
  const boxRef = useRef(null);
  const visibile = useVisibile(boxRef);

  // Elenco delle giornate giocate e classifica dopo ciascuna
  const giornate = useMemo(() => {
    const s = new Set();
    partite.forEach((m) => { const g = numGiornata(m); if (g !== null) s.add(g); });
    return [...s].sort((a, b) => a - b);
  }, [partite]);

  const storico = useMemo(
    () => giornate.map((g) => calcola(partite.filter((m) => { const n = numGiornata(m); return n !== null && n <= g; }))),
    [partite, giornate]
  );
  const finale = useMemo(() => calcola(partite), [partite]);
  const conStorico = giornate.length >= 2;

  const [vista, setVista] = useState(conStorico ? "corsa" : "vp");
  const [scelta, setScelta] = useState(null);

  if (finale.length < 2) return null;

  const viste = [
    conStorico && ["corsa", "Corsa ai punti"],
    conStorico && ["andamento", "Andamento"],
    ["vp", "Vinte e perse"],
  ].filter(Boolean);

  const sel = scelta && finale.some((s) => s.nome === scelta) ? scelta : null;
  const datiSel = sel ? finale.find((s) => s.nome === sel) : null;

  return (
    <div className="gc" ref={boxRef}>
      <div className="gc-testa">
        <h4 className="gc-titolo">Il campionato in movimento</h4>
        <div className="ci-vista gc-schede" role="tablist" aria-label="Tipo di grafico">
          {viste.map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={vista === k}
              className={"ci-vista__btn" + (vista === k ? " is-on" : "")}
              onClick={() => setVista(k)}>{l}</button>
          ))}
        </div>
      </div>

      {vista === "corsa" && (
        <CorsaPunti storico={storico} giornate={giornate} finale={finale} nomeSq={nomeSq}
          visibile={visibile} sel={sel} onSel={setScelta} />
      )}
      {vista === "andamento" && (
        <Andamento storico={storico} giornate={giornate} finale={finale} nomeSq={nomeSq}
          sel={sel} onSel={setScelta} />
      )}
      {vista === "vp" && (
        <VintePerse finale={finale} nomeSq={nomeSq} visibile={visibile} sel={sel} onSel={setScelta} />
      )}

      <div className="gc-info" aria-live="polite">
        {datiSel ? (
          <>
            <span className={"classifica-pos" + (datiSel.pos <= 3 ? " classifica-pos--" + datiSel.pos : "")}>{datiSel.pos}</span>
            <strong>{nomeSq(datiSel.nome)}</strong>
            <span>{datiSel.pts} punti · {datiSel.v} {datiSel.v === 1 ? "vinta" : "vinte"} · {datiSel.p} {datiSel.p === 1 ? "persa" : "perse"} · set {datiSel.sv}-{datiSel.sp}</span>
          </>
        ) : (
          <span className="gc-info__vuoto">Tocca una squadra nel grafico per vederne i numeri.</span>
        )}
      </div>
    </div>
  );
}

// ---------- 1. Corsa ai punti ----------
function CorsaPunti({ storico, giornate, finale, nomeSq, visibile: vis, sel, onSel }) {
  const montato = useMontato();
  const visibile = vis && montato;
  const ultimo = giornate.length - 1;
  const [idx, setIdx] = useState(senzaAnimazioni() ? ultimo : 0);
  const [play, setPlay] = useState(false);
  const partito = useRef(false);

  // Parte da sola la prima volta che il grafico si vede
  useEffect(() => {
    if (visibile && !partito.current && !senzaAnimazioni()) {
      partito.current = true;
      setIdx(0);
      setPlay(true);
    }
  }, [visibile]);

  useEffect(() => {
    if (!play) return;
    if (idx >= ultimo) { setPlay(false); return; }
    const t = setTimeout(() => setIdx((i) => Math.min(ultimo, i + 1)), idx === 0 ? 700 : 1000);
    return () => clearTimeout(t);
  }, [play, idx, ultimo]);

  const righe = storico[Math.min(idx, ultimo)] || [];
  const posDi = {};
  const datiDi = {};
  righe.forEach((s) => { posDi[s.nome] = s.pos; datiDi[s.nome] = s; });
  const maxPts = Math.max(1, ...finale.map((s) => s.pts));
  // Ordine fisso degli elementi: React non li ricrea, e cosi' si possono muovere con una transizione
  const nomi = useMemo(() => finale.map((s) => s.nome).sort(), [finale]);
  const n = finale.length;

  function avvia() {
    if (play) { setPlay(false); return; }
    if (idx >= ultimo) setIdx(0);
    setPlay(true);
  }

  return (
    <div className="gc-corsa">
      <div className="gc-corsa__comandi">
        <button type="button" className={"gc-play" + (play ? " is-on" : "")} onClick={avvia}
          aria-label={play ? "Ferma" : "Rivivi il campionato giornata per giornata"}>
          {play ? <IconaPausa /> : <IconaPlay />}
          <span>{play ? "Pausa" : idx >= ultimo ? "Rivivi il campionato" : "Riprendi"}</span>
        </button>
        <div className="gc-giornata" key={idx}>
          <small>Giornata</small><b>{giornate[Math.min(idx, ultimo)]}</b>
        </div>
      </div>

      <div className="gc-corsa__piano" style={{ height: n * RIGA }}>
        {nomi.map((nome) => {
          const s = datiDi[nome];
          const pos = posDi[nome] || n;
          const pts = s ? s.pts : 0;
          const larg = (pts / maxPts) * 100;
          const cls = "gc-barra" + (pos <= 3 && s ? " gc-barra--" + pos : "") + (sel === nome ? " is-sel" : "") + (sel && sel !== nome ? " is-spenta" : "");
          return (
            <button type="button" key={nome} className={cls}
              style={{ transform: `translateY(${(pos - 1) * RIGA}px)` }}
              onClick={() => onSel(sel === nome ? null : nome)}
              aria-label={`${nomeSq(nome)}: ${pos}° posto, ${pts} punti`}>
              <span className="gc-barra__pos">{s ? pos : ""}</span>
              <span className="gc-barra__nome">{nomeCorto(nomeSq(nome))}</span>
              <span className="gc-barra__pista">
                <span className="gc-barra__riemp" style={{ width: (visibile ? larg : 0) + "%" }} />
                <span className="gc-barra__pts">{pts}</span>
              </span>
            </button>
          );
        })}
      </div>

      <input type="range" className="gc-cursore" min={0} max={ultimo} value={Math.min(idx, ultimo)}
        onChange={(e) => { setPlay(false); setIdx(Number(e.target.value)); }}
        aria-label="Scegli la giornata" />
      <div className="gc-cursore__etichette"><span>G{giornate[0]}</span><span>G{giornate[ultimo]}</span></div>
    </div>
  );
}

function IconaPlay() {
  return <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>;
}
function IconaPausa() {
  return <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor" /></svg>;
}

// ---------- 2. Andamento della posizione ----------
function Andamento({ storico, giornate, finale, nomeSq, sel, onSel }) {
  const n = finale.length;
  const boxRef = useRef(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const misura = () => setW(Math.max(280, Math.round(el.clientWidth)));
    misura();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(misura);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = Math.max(220, n * (W < 500 ? 20 : 24) + 40);
  const m = { s: 34, d: 16, a: 14, b: 26 };
  const x = (i) => m.s + (giornate.length === 1 ? 0 : (i / (giornate.length - 1)) * (W - m.s - m.d));
  const y = (p) => m.a + ((p - 1) / Math.max(1, n - 1)) * (H - m.a - m.b);
  const [punto, setPunto] = useState(null);

  // Percorso di ogni squadra (le squadre senza partite in una giornata restano fuori da quel punto)
  const linee = useMemo(() => finale.map((sq) => {
    const pts = [];
    storico.forEach((righe, i) => {
      const r = righe.find((s) => s.nome === sq.nome);
      if (r) pts.push({ i, pos: r.pos, pts: r.pts });
    });
    return { nome: sq.nome, posFin: sq.pos, pts };
  }), [storico, finale]);

  const attiva = sel || (finale[0] && finale[0].nome);
  const ordinate = [...linee].sort((a, b) => (a.nome === attiva) - (b.nome === attiva) || b.posFin - a.posFin);
  const passoX = Math.ceil(giornate.length / (W < 500 ? 6 : 12));
  const passoY = n > 12 ? 2 : 1;

  function colore(l) {
    if (l.nome === attiva) return "var(--gold-bright)";
    if (l.posFin === 1) return "#d4af37";
    if (l.posFin === 2) return "#b9bcc4";
    if (l.posFin === 3) return "#b07a45";
    return "#5b5966";
  }

  return (
    <div className="gc-and" ref={boxRef}>
      <svg viewBox={`0 0 ${W} ${H}`} className="gc-and__svg" role="img"
        aria-label={`Andamento in classifica di ${nomeSq(attiva)} giornata per giornata`}>
        {Array.from({ length: n }, (_, k) => k + 1).filter((p) => p === 1 || p === n || (p - 1) % passoY === 0).map((p) => (
          <g key={p}>
            <line x1={m.s} x2={W - m.d} y1={y(p)} y2={y(p)} className="gc-griglia" />
            <text x={m.s - 8} y={y(p) + 4} className="gc-asse" textAnchor="end">{p}°</text>
          </g>
        ))}
        {giornate.map((g, i) => (i % passoX === 0 || i === giornate.length - 1) && (
          <text key={g} x={x(i)} y={H - 6} className="gc-asse" textAnchor="middle">G{g}</text>
        ))}
        {ordinate.map((l) => {
          const d = l.pts.map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.pos).toFixed(1)}`).join(" ");
          const on = l.nome === attiva;
          return (
            <g key={l.nome + (on ? "-on" : "")} className={"gc-linea" + (on ? " is-on" : "")} onClick={() => onSel(l.nome)}>
              <path d={d} className="gc-linea__tocco" />
              <path d={d} pathLength="1" className="gc-linea__tratto" style={{ stroke: colore(l) }} />
              {on && l.pts.map((p, k) => (
                <circle key={k} cx={x(p.i)} cy={y(p.pos)} r={punto && punto.i === p.i ? 7 : 4.5}
                  className="gc-punto" style={{ animationDelay: `${0.25 + (k / Math.max(1, l.pts.length)) * 1.1}s` }}
                  onClick={(e) => { e.stopPropagation(); setPunto(punto && punto.i === p.i ? null : p); }} />
              ))}
            </g>
          );
        })}
        {punto && (() => {
          const tx = Math.min(Math.max(x(punto.i), m.s + 60), W - m.d - 60);
          const ty = y(punto.pos) > H / 2 ? y(punto.pos) - 44 : y(punto.pos) + 14;
          return (
            <g className="gc-tip" pointerEvents="none">
              <rect x={tx - 60} y={ty} width="120" height="32" rx="6" />
              <text x={tx} y={ty + 14} textAnchor="middle" className="gc-tip__a">Giornata {giornate[punto.i]}</text>
              <text x={tx} y={ty + 27} textAnchor="middle" className="gc-tip__b">{punto.pos}° posto · {punto.pts} punti</text>
            </g>
          );
        })()}
      </svg>
      <div className="gc-and__scelte">
        {finale.map((s) => (
          <button key={s.nome} type="button" className={"gc-chip" + (s.nome === attiva ? " is-on" : "")}
            onClick={() => { setPunto(null); onSel(s.nome); }}>
            {s.pos}. {nomeCorto(nomeSq(s.nome))}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- 3. Vinte e perse ----------
function VintePerse({ finale, nomeSq, visibile: vis, sel, onSel }) {
  const montato = useMontato();
  const visibile = vis && montato;
  const maxG = Math.max(1, ...finale.map((s) => Math.max(s.v, s.p)));
  return (
    <div className="gc-vp">
      <div className="gc-vp__leggenda"><span className="is-p">Perse</span><span className="is-v">Vinte</span></div>
      {finale.map((s, i) => (
        <button type="button" key={s.nome}
          className={"gc-vp__riga" + (sel === s.nome ? " is-sel" : "") + (sel && sel !== s.nome ? " is-spenta" : "")}
          onClick={() => onSel(sel === s.nome ? null : s.nome)}
          aria-label={`${nomeSq(s.nome)}: ${s.v} vinte, ${s.p} perse`}>
          <span className="gc-vp__nome">{s.pos}. {nomeCorto(nomeSq(s.nome))}</span>
          <span className="gc-vp__lato gc-vp__lato--p">
            <span className="gc-vp__num">{s.p || ""}</span>
            <span className="gc-vp__barra is-p" style={{ width: (visibile ? (s.p / maxG) * 100 : 0) + "%", transitionDelay: `${i * 45}ms` }} />
          </span>
          <span className="gc-vp__lato gc-vp__lato--v">
            <span className="gc-vp__barra is-v" style={{ width: (visibile ? (s.v / maxG) * 100 : 0) + "%", transitionDelay: `${i * 45}ms` }} />
            <span className="gc-vp__num">{s.v || ""}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
