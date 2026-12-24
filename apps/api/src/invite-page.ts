import type { RequestHandler } from "express";

/**
 * Pagina del link d'invito. Le app di messaggistica rendono toccabili solo gli indirizzi https:
 * da qui il pulsante apre l'app. Il segreto sta dopo «#», che il browser non manda al server:
 * non finisce nei log ne' nelle anteprime dei messaggi.
 */
const PAGE = `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta property="og:title" content="Un mazzo condiviso con te su Koollector">
<title>Invito — Koollector</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 18px/1.5 system-ui, sans-serif; margin: 0; padding: 48px 24px; }
  main { max-width: 480px; margin: 0 auto; }
  h1 { font-size: 28px; line-height: 1.2; }
  a { display: inline-block; margin: 8px 0 16px; padding: 14px 28px; border-radius: 28px;
      background: #6a1b3f; color: #fff; font-weight: 600; text-decoration: none; }
  [hidden] { display: none; }
</style>
</head>
<body>
<main>
  <h1>Un mazzo condiviso con te</h1>
  <div id="ok" hidden>
    <p>Qualcuno ti ha invitato a vedere un suo mazzo su Koollector. Aprilo nell'app, accedi e accetta l'invito.</p>
    <a id="open" href="#">Apri in Koollector</a>
    <p>Non succede nulla? Serve l'app Koollector sul telefono: chiedila a chi ti ha invitato, poi torna su questo link.</p>
  </div>
  <p id="bad">Questo link non è completo. Chiedi a chi ti ha invitato di mandartelo di nuovo.</p>
</main>
<script>
  function show() {
    var token = location.hash.slice(1), ok = /^[\\w-]{43}$/.test(token);
    document.getElementById("ok").hidden = !ok;
    document.getElementById("bad").hidden = ok;
    if (ok) document.getElementById("open").href = "koollector://invite?token=" + token;
  }
  show();
  addEventListener("hashchange", show);
</script>
</body>
</html>`;

export const invitePage: RequestHandler = (_req, res) => {
  res
    .set({
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "public, max-age=300",
    })
    .type("html")
    .send(PAGE);
};
