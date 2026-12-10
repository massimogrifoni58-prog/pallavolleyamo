import React, { useEffect, useRef, useState } from "react";

// Grafico animato della pagina "Andamento Stagione" (solo SVG e CSS).
// dati: [{ label, avversario, risultato, pts, totale, posizione, totSquadre, vinta }]
// Due viste: posizione in classifica e punti accumulati. Toccando un punto si vede la partita.

function senzaAnimazioni() {
  return typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Numero che sale da 0 al valore finale
function Conta({ valore, durata = 900 }) {
  const [n, setN] = useState(senzaAnimazioni() ? valore : 0);
  useEffect(() => {
    if (senzaAnimazioni()) { setN(valore); return; }
    let raf, inizio;
    const passo = (t) => {
      if (!inizio) inizio = t;
      const k = Math.min(1, (t - inizio) / durata);
      setN(Math.round(valore * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [valore, durata]);
  return <>{n}</>;
}

function giornataCorta(label, i) {
  const m = String(label || "").match(/\d+/);
  return "G" + (m ? m[0] : i + 1);
}

// "VOLLEY CLUB A.S.D. ROMA" -> "Volley Club Roma"
function nomeBello(n) {
  return String(n || "").replace(/\b[Aa]\.?\s?[Ss]\.?\s?[Dd]\.?(?=\s|$)/g, "").replace(/\s+/g, " ").trim()
    .toLowerCase().replace(/(^|[\s\-'])(\S)/g, (m, a, b) => a + b.toUpperCase());
}

export default function AndamentoAnimato({ dati, squadra, nomeSq = nomeBello }) {
  const boxRef = useRef(null);
  const [W, setW] = useState(600);
  const [vista, setVista] = useState("posizione");
  const [sel, setSel] = useState(null);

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

  useEffect(() => { setSel(null); }, [squadra]);

  const n = dati.length;
  if (!n) return null;

  const ultimo = dati[n - 1];
  const vinte = dati.filter((p) => p.vinta).length;
  const miglior = Math.min(...dati.map((p) => p.posizione));
  const maxSq = Math.max(...dati.map((p) => p.totSquadre), 2);
  const maxTot = Math.max(...dati.map((p) => p.totale), 3);

  const stretto = W < 500;
  const H = stretto ? 230 : 270;
  const m = { s: 36, d: 18, a: 22, b: 28 };
  const x = (i) => m.s + (n === 1 ? (W - m.s - m.d) / 2 : (i / (n - 1)) * (W - m.s - m.d));
  const yPos = (p) => m.a + ((p - 1) / (maxSq - 1)) * (H - m.a - m.b);
  const yPts = (v) => H - m.b - (v / maxTot) * (H - m.a - m.b);
  const y = (p) => (vista === "posizione" ? yPos(p.posizione) : yPts(p.totale));
  const base = H - m.b;

  const linea = dati.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(" ");
  const area = `${linea} L${x(n - 1).toFixed(1)},${base} L${x(0).toFixed(1)},${base} Z`;

  const passoX = Math.ceil(n / (stretto ? 6 : 12));
  const tacche = vista === "posizione"
    ? [...new Set([1, Math.ceil(maxSq / 2), maxSq])]
    : [...new Set([0, Math.round(maxTot / 2), maxTot])];
  const larghBarra = Math.max(4, Math.min(22, ((W - m.s - m.d) / Math.max(n, 1)) * 0.45));

  const p = sel !== null ? dati[sel] : null;
  const chiave = squadra + "|" + vista; // cambiando squadra o vista il grafico si ridisegna da capo

  return (
    <div className="aa">
      <div className="aa-tessere">
        <div className="aa-tessera aa-tessera--oro">
          <small>Posizione</small>
          <b><Conta valore={ultimo.posizione} />°</b>
          <span>su {ultimo.totSquadre}</span>
        </div>
        <div className="aa-tessera">
          <small>Punti</small>
          <b><Conta valore={ultimo.totale} /></b>
          <span>in {n} {n === 1 ? "partita" : "partite"}</span>
        </div>
        <div className="aa-tessera">
          <small>Vinte / perse</small>
          <b><span className="aa-v"><Conta valore={vinte} /></span> / <span className="aa-p"><Conta valore={n - vinte} /></span></b>
          <span>{Math.round((vinte / n) * 100)}% di vittorie</span>
        </div>
        <div className="aa-tessera">
          <small>Miglior posto</small>
          <b><Conta valore={miglior} />°</b>
          <span>in stagione</span>
        </div>
      </div>

      <div className="aa-barra">
        <div className="ci-vista" role="tablist" aria-label="Cosa mostrare">
          {[["posizione", "Posizione"], ["punti", "Punti"]].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={vista === k}
              className={"ci-vista__btn" + (vista === k ? " is-on" : "")}
              onClick={() => { setVista(k); setSel(null); }}>{l}</button>
          ))}
        </div>
        <span className="aa-leggenda"><i className="is-v" /> vinta <i className="is-p" /> persa</span>
      </div>

      <div className="aa-grafico" ref={boxRef}>
        <svg key={chiave} viewBox={`0 0 ${W} ${H}`} className="aa-svg" role="img"
          aria-label={`Andamento di ${nomeSq(squadra)}: ${ultimo.posizione}° posto con ${ultimo.totale} punti`}
          onClick={() => setSel(null)}>
          <defs>
            <linearGradient id="aa-sfumatura" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#d4af37" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#d4af37" stopOpacity="0" />
            </linearGradient>
          </defs>

          {tacche.map((t) => {
            const yy = vista === "posizione" ? yPos(t) : yPts(t);
            return (
              <g key={t}>
                <line x1={m.s} x2={W - m.d} y1={yy} y2={yy} className="gc-griglia" />
                <text x={m.s - 8} y={yy + 4} className="gc-asse" textAnchor="end">{vista === "posizione" ? t + "°" : t}</text>
              </g>
            );
          })}
          {dati.map((d, i) => (i % passoX === 0 || i === n - 1) && (
            <text key={i} x={x(i)} y={H - 8} className="gc-asse" textAnchor="middle">{giornataCorta(d.label, i)}</text>
          ))}

          {/* Nella vista punti: i punti presi a ogni partita come colonnine */}
          {vista === "punti" && dati.map((d, i) => {
            const h = (d.pts / maxTot) * (H - m.a - m.b);
            return (
              <rect key={"b" + i} x={x(i) - larghBarra / 2} y={base - h} width={larghBarra} height={h} rx="2"
                className={"aa-col " + (d.vinta ? "is-v" : "is-p")} style={{ animationDelay: `${0.15 + i * 0.06}s` }} />
            );
          })}

          <path d={area} className="aa-area" />
          <path d={linea} pathLength="1" className="aa-linea" />

          {dati.map((d, i) => (
            <g key={i} className="aa-pt" style={{ animationDelay: `${0.3 + (i / Math.max(1, n - 1)) * 1.2}s` }}
              onClick={(e) => { e.stopPropagation(); setSel(sel === i ? null : i); }}>
              <circle cx={x(i)} cy={y(d)} r="14" className="aa-pt__tocco" />
              <circle cx={x(i)} cy={y(d)} r={sel === i ? 7.5 : 5} className={"aa-pt__cerchio " + (d.vinta ? "is-v" : "is-p")} />
            </g>
          ))}

          {/* Ultimo punto: un alone che pulsa per dire "oggi siamo qui" */}
          <circle cx={x(n - 1)} cy={y(ultimo)} r="5" className="aa-alone" />
        </svg>

        {p && (
          <div className="aa-tip" style={{
            left: Math.min(Math.max(x(sel), 95), W - 95),
            top: y(p) > H / 2 ? y(p) - 92 : y(p) + 16,
          }}>
            <div className="aa-tip__g">{p.label} · {p.vinta ? "vinta" : "persa"} {p.risultato}</div>
            <div className="aa-tip__avv">contro {nomeSq(p.avversario)}</div>
            <div className="aa-tip__num">+{p.pts} punti · totale {p.totale} · {p.posizione}° posto</div>
          </div>
        )}
      </div>
      <p className="ci-nota">Tocca un punto del grafico per vedere la partita.</p>
    </div>
  );
}
