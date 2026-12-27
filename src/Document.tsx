import type { ParentProps } from "solid-js";
import { getRequestEvent } from "@solidjs/web";
import geist from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import geistMono from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";

import temporal from "../node_modules/temporal-polyfill/global.js?url";
import { HEAD_SCRIPT } from "./head-script";

const BASE = import.meta.env.BASE_URL;
/** Of the previews' addresses. The container fills in its own at each start. */
const SITE = (import.meta.env.VITE_SITE_URL ?? "").replace(/\/$/, "");

/** What a chat shows of a link. Its reader runs no script and never sees the hash. */
const PREVIEWS = {
  home: {
    address: "/",
    title: "Zeiteisen",
    description: "Stundenplan-Kombinationen ausprobieren",
    picture: "/og.png",
    alt: "Zeiteisen: Gruppen kombinieren, Stundenplan ausprobieren",
  },
  shared: {
    address: "/s/",
    title: "Stundenplan geteilt · Zeiteisen",
    description: "Öffnen, um die Gruppen anzusehen",
    picture: "/og-share.png",
    alt: "Zeiteisen: ein geteilter Stundenplan",
  },
};

function Preview(props: { of: (typeof PREVIEWS)["home"] }) {
  const tags = () => ({
    "og:type": "website",
    "og:site_name": "Zeiteisen",
    "og:locale": "de_DE",
    "og:url": SITE + props.of.address,
    "og:title": props.of.title,
    "og:description": props.of.description,
    "og:image": SITE + props.of.picture,
    "og:image:width": "1200",
    "og:image:height": "630",
    "og:image:alt": props.of.alt,
  });
  return (
    <>
      <title>{props.of.title}</title>
      <meta name="description" content={props.of.description} />
      {Object.entries(tags()).map(([property, content]) => (
        <meta property={property} content={content} />
      ))}
      <meta name="twitter:card" content="summary_large_image" />
    </>
  );
}

/** The page `/`, and `/s/`, where links lead: the same app with another preview */
export default function Document(props: ParentProps) {
  const isShared = getRequestEvent()?.request.url.endsWith("/s/");
  return (
    <html lang="de">
      <head>
        <meta charset="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-visual"
        />
        <meta name="color-scheme" content="light dark" />
        <script data-temporal={temporal} innerHTML={HEAD_SCRIPT} />
        <link
          rel="preload"
          href={geist}
          as="font"
          type="font/woff2"
          crossorigin="anonymous"
        />
        <link
          rel="preload"
          href={geistMono}
          as="font"
          type="font/woff2"
          crossorigin="anonymous"
        />
        <meta
          name="theme-color"
          content="#ffffff"
          media="(prefers-color-scheme: light)"
        />
        <meta
          name="theme-color"
          content="#000000"
          media="(prefers-color-scheme: dark)"
        />
        <meta name="format-detection" content="telephone=no" />
        <meta name="apple-mobile-web-app-title" content="Zeiteisen" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <Preview of={isShared ? PREVIEWS.shared : PREVIEWS.home} />
        <link rel="manifest" href={`${BASE}manifest.webmanifest`} />
        {/* Safari before 26 draws none from an SVG. */}
        <link
          rel="icon"
          type="image/png"
          sizes="192x192"
          href={`${BASE}icon-192.png`}
        />
        <link
          rel="icon"
          type="image/svg+xml"
          sizes="any"
          href={`${BASE}favicon.svg`}
        />
        <link rel="apple-touch-icon" href={`${BASE}apple-touch-icon.png`} />
      </head>
      <body>
        <noscript>
          <p>Zeiteisen braucht JavaScript.</p>
          <p lang="en">Zeiteisen needs JavaScript.</p>
        </noscript>
        {props.children}
      </body>
    </html>
  );
}
