import type { Request, RequestHandler } from "express";

export type Lang = "it" | "en";

export const langOf = (req: Request): Lang =>
  req.acceptsLanguages("it", "en") === "it" ? "it" : "en";

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Pagina semplice, uguale per tutte: niente risorse esterne, niente cookie. */
export function page(options: {
  title: Record<Lang, string>;
  body: (lang: Lang) => string | null;
  head?: (lang: Lang) => string;
  hasScript?: boolean;
}): RequestHandler {
  return (req, res) => {
    const lang = langOf(req);
    const body = options.body(lang);
    res.set({
      "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; ${options.hasScript ? "script-src 'unsafe-inline'; " : ""}frame-ancestors 'none'; base-uri 'none'`,
      "Referrer-Policy": "no-referrer",
      Vary: "Accept-Language",
      "Cache-Control": body === null ? "no-store" : "public, max-age=300",
    });
    if (body === null) {
      res.status(503).type("text").send("Not available yet");
      return;
    }
    res.type("html").send(`<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${options.head?.(lang) ?? ""}
<title>${options.title[lang]} — Koollector</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 18px/1.5 system-ui, sans-serif; margin: 0; padding: 48px 24px; }
  main { max-width: 640px; margin: 0 auto; overflow-wrap: anywhere; }
  h1 { font-size: 28px; line-height: 1.2; }
  h2 { font-size: 21px; margin-top: 32px; }
  .button { display: inline-block; margin: 8px 0 16px; padding: 14px 28px; border-radius: 28px;
      background: #6a1b3f; color: #fff; font-weight: 600; text-decoration: none; }
  [hidden] { display: none; }
</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>`);
  };
}

/** Titolare e contatto pubblici. Stanno nelle variabili d'ambiente: il repository e' pubblico. */
export function publisher(): { name: string; email: string } | null {
  const name = process.env.PUBLISHER_NAME?.trim();
  const email = process.env.CONTACT_EMAIL?.trim();
  return name && email ? { name: escape(name), email: escape(email) } : null;
}
