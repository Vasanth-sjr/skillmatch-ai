// Self-hosted fonts.
//
// These were loaded from the Google Fonts CDN, which cost a round trip to
// a third party before any text could render and leaked every visitor's
// IP to it. Bundling them removes both problems and lets Vite fingerprint
// and cache the files.
//
// Only the weights the design system names are imported, and only the
// Latin subset of each. Importing the bare weight files pulled in every
// subset — Cyrillic, Greek, Vietnamese — and shipped 66 font files for a
// product whose interface is entirely English.

// IBM Plex Sans — 300 landing hero, 400 body and page titles,
// 500 buttons and navigation, 600 card titles.
import "@fontsource/ibm-plex-sans/latin-300.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";

// JetBrains Mono — data only: 400 table cells and scores, 500 KPIs.
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
