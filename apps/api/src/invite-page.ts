import { page } from "./page.js";

const TEXT = {
  it: {
    title: "Un mazzo condiviso con te",
    social: "Un mazzo condiviso con te su Koollector",
    intro:
      "Qualcuno ti ha invitato a vedere un suo mazzo su Koollector. Aprilo nell'app, accedi e accetta l'invito.",
    open: "Apri in Koollector",
    help: "Non succede nulla? Serve l'app Koollector sul telefono: chiedila a chi ti ha invitato, poi torna su questo link.",
    bad: "Questo link non è completo. Chiedi a chi ti ha invitato di mandartelo di nuovo.",
  },
  en: {
    title: "A deck shared with you",
    social: "A deck shared with you on Koollector",
    intro:
      "Someone invited you to view one of their decks on Koollector. Open it in the app, sign in and accept the invite.",
    open: "Open in Koollector",
    help: "Nothing happens? You need the Koollector app on your phone: ask the person who invited you, then come back to this link.",
    bad: "This link is incomplete. Ask the person who invited you to send it again.",
  },
};

/**
 * Pagina del link d'invito. Le app di messaggistica rendono toccabili solo gli indirizzi https:
 * da qui il pulsante apre l'app. Il segreto sta dopo «#», che il browser non manda al server:
 * non finisce nei log ne' nelle anteprime dei messaggi.
 */
export const invitePage = page({
  title: { it: "Invito", en: "Invite" },
  hasScript: true,
  head: (lang) => `<meta name="robots" content="noindex">
<meta property="og:title" content="${TEXT[lang].social}">`,
  body: (lang) => {
    const t = TEXT[lang];
    return `  <h1>${t.title}</h1>
  <div id="ok" hidden>
    <p>${t.intro}</p>
    <a id="open" class="button" href="#">${t.open}</a>
    <p>${t.help}</p>
  </div>
  <p id="bad">${t.bad}</p>
<script>
  function show() {
    var token = location.hash.slice(1), ok = /^[\\w-]{43}$/.test(token);
    document.getElementById("ok").hidden = !ok;
    document.getElementById("bad").hidden = ok;
    if (ok) document.getElementById("open").href = "koollector://invite?token=" + token;
  }
  show();
  addEventListener("hashchange", show);
</script>`;
  },
});
