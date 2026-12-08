import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
import 'leaflet/dist/leaflet.css';

// Vecchi indirizzi con "#/" (link condivisi, nuove schede): portano alla pagina giusta
if (window.location.hash.startsWith("#/")) {
  const pagina = window.location.hash.slice(2);
  window.history.replaceState({}, "", "/" + pagina);
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
