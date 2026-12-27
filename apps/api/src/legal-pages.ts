import { page, publisher } from "./page.js";

const UPDATED = { it: "27 dicembre 2026", en: "27 December 2026" };
const ML_KIT = "https://developers.google.com/ml-kit/android-data-disclosure";

/** Le due pagine chieste dagli store. Restano spente finche' mancano titolare e contatto. */
export const privacyPage = page({
  title: { it: "Informativa sulla privacy", en: "Privacy policy" },
  body: (lang) => {
    const who = publisher();
    if (!who) return null;
    const mail = `<a href="mailto:${who.email}">${who.email}</a>`;
    return lang === "it"
      ? `<h1>Informativa sulla privacy di Koollector</h1>
<p>Titolare: ${who.name}. Contatto: ${mail}. Ultimo aggiornamento: ${UPDATED.it}.</p>
<h2>Senza account</h2>
<p>Puoi usare l'app senza registrarti. Carte e mazzi restano solo sul tuo dispositivo e noi non li riceviamo. Disinstallando l'app si cancellano.</p>
<h2>Con un account: dati salvati online</h2>
<ul>
<li><strong>Account:</strong> nome, email e identificativo che Google fornisce quando accedi. Servono a riconoscerti.</li>
<li><strong>Collezione e mazzi:</strong> carte, edizioni, quantità e liste, con un identificativo casuale del dispositivo. Servono a ritrovarli su ogni dispositivo.</li>
<li><strong>Condivisioni:</strong> chi può vedere un tuo mazzo e quando ha accettato l'invito.</li>
</ul>
<p>Non c'è pubblicità, non ci sono strumenti di profilazione e i dati non si vendono.</p>
<h2>Chi vede i tuoi dati</h2>
<p>Nell'app, solo tu. Se condividi un mazzo, la persona invitata vede il mazzo e il nome del tuo account, non l'email né la collezione. Se accetti un invito, chi ti ha invitato vede il tuo nome.</p>
<p>Se crei un accesso alla collezione per un programma o un assistente, chi ha il codice legge le tue carte e, solo se lo hai permesso, le modifica o legge i tuoi mazzi: non vede nome o email. Dura 90 giorni e puoi revocarlo dall'app. Conserviamo il nome che gli dai, la data dell'ultimo uso e, ora per ora, quante richieste fa, di che tipo e con quale esito: non il codice né le carte o i mazzi richiesti.</p>
<h2>Dati che restano sul telefono</h2>
<p>Una copia di collezione e mazzi, per usarli senza rete. Le foto della scansione si leggono sul telefono e poi si cancellano: non le riceviamo. La lettura usa ML Kit di Google, che può inviare a Google <a href="${ML_KIT}">dati tecnici sul funzionamento della libreria</a>.</p>
<h2>Servizi esterni</h2>
<ul>
<li><strong>Supabase</strong> (database) e <strong>Vercel</strong> (server) trattano i dati per nostro conto. Vercel registra dati tecnici delle richieste, come l'indirizzo IP.</li>
<li><strong>Scryfall</strong> fornisce dati e immagini delle carte. Riceve i nomi cercati e l'indirizzo IP, non il tuo nome né la tua email.</li>
<li><strong>Google</strong> gestisce l'accesso, se scegli di accedere.</li>
</ul>
<h2>Conservazione ed eliminazione</h2>
<p>I dati restano finché esiste l'account. Puoi <a href="/elimina-account">eliminare l'account</a> in ogni momento.</p>
<h2>I tuoi diritti</h2>
<p>Puoi chiedere accesso, correzione, copia o eliminazione dei tuoi dati a ${mail}, e rivolgerti all'autorità garante del tuo Paese.</p>`
      : `<h1>Koollector privacy policy</h1>
<p>Data controller: ${who.name}. Contact: ${mail}. Last updated: ${UPDATED.en}.</p>
<h2>Without an account</h2>
<p>You can use the app without signing up. Cards and decks stay only on your device and we never receive them. Uninstalling the app deletes them.</p>
<h2>With an account: data stored online</h2>
<ul>
<li><strong>Account:</strong> the name, email and identifier Google provides when you sign in. We use them to recognise you.</li>
<li><strong>Collection and decks:</strong> cards, printings, quantities and lists, with a random device identifier. We use them to keep your devices in sync.</li>
<li><strong>Sharing:</strong> who can view one of your decks and when they accepted the invite.</li>
</ul>
<p>There are no ads and no profiling tools, and your data is not sold.</p>
<h2>Who can see your data</h2>
<p>In the app, only you. If you share a deck, the person you invite sees the deck and your account name, not your email or your collection. If you accept an invite, the person who invited you sees your name.</p>
<p>If you create a collection access for a program or an assistant, whoever has the code can read your cards and, only if you allowed it, change them or read your decks. They can’t see your name or email. It lasts 90 days and you can revoke it in the app. We keep the name you give it, the date it was last used and, hour by hour, how many requests it makes, of what kind and with what result: not the code or the cards and decks requested.</p>
<h2>Data that stays on your phone</h2>
<p>A copy of your collection and decks, for offline use. Scan photos are read on the phone and then deleted: we never receive them. Reading uses Google's ML Kit, which may send Google <a href="${ML_KIT}">technical data about how the library works</a>.</p>
<h2>External services</h2>
<ul>
<li><strong>Supabase</strong> (database) and <strong>Vercel</strong> (server) process data on our behalf. Vercel logs technical request data, such as the IP address.</li>
<li><strong>Scryfall</strong> provides card data and images. It receives the names you search and your IP address, not your name or email.</li>
<li><strong>Google</strong> handles sign-in, if you choose to sign in.</li>
</ul>
<h2>Retention and deletion</h2>
<p>Data is kept while your account exists. You can <a href="/elimina-account">delete your account</a> at any time.</p>
<h2>Your rights</h2>
<p>You can ask for access, correction, a copy or deletion of your data at ${mail}, and contact your national data protection authority.</p>`;
  },
});

export const deleteAccountPage = page({
  title: { it: "Eliminare l'account", en: "Delete your account" },
  body: (lang) => {
    const who = publisher();
    if (!who) return null;
    const subject = lang === "it" ? "Elimina il mio account Koollector" : "Delete my Koollector account";
    const link = `mailto:${who.email}?subject=${encodeURIComponent(subject)}`;
    return lang === "it"
      ? `<h1>Eliminare l'account Koollector</h1>
<h2>Dall'app</h2>
<p>Apri <strong>Profilo</strong>, tocca <strong>Elimina l'account</strong> e conferma. L'eliminazione è immediata.</p>
<h2>Senza l'app</h2>
<p>Scrivi dall'indirizzo email con cui accedi. Eliminiamo l'account entro 30 giorni.</p>
<p><a class="button" href="${link}">Chiedi l'eliminazione</a></p>
<p>Indirizzo: ${who.email}</p>
<h2>Che cosa si elimina</h2>
<p>Nome, email, collezione, mazzi, inviti e condivisioni. Chi vedeva i tuoi mazzi non li vedrà più. Non si può annullare. Le copie rimaste su altri tuoi dispositivi si cancellano disinstallando l'app.</p>
<p>I dati tecnici delle richieste al server scadono da soli.</p>`
      : `<h1>Delete your Koollector account</h1>
<h2>In the app</h2>
<p>Open <strong>Profile</strong>, tap <strong>Delete account</strong> and confirm. Deletion is immediate.</p>
<h2>Without the app</h2>
<p>Write from the email address you sign in with. We delete the account within 30 days.</p>
<p><a class="button" href="${link}">Request deletion</a></p>
<p>Address: ${who.email}</p>
<h2>What is deleted</h2>
<p>Name, email, collection, decks, invites and shares. People who could view your decks will no longer see them. This cannot be undone. Copies left on your other devices go away when you uninstall the app.</p>
<p>Technical server request logs expire on their own.</p>`;
  },
});
