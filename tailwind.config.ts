import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        // Two families, no more. IBM Plex Sans for everything readable,
        // JetBrains Mono for data only — scores, counts, IDs, dates in
        // tables — never for headings or buttons.
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        // The design system's type scale. Names are semantic: the source
        // design called the 36px and 28px steps "serif-lg" and
        // "serif-md", which was a lie — no serif is loaded or allowed.
        'display-lg':        ['56px', { lineHeight: '62px', letterSpacing: '-1.5px',  fontWeight: '300' }],
        'display-lg-mobile': ['32px', { lineHeight: '38px', letterSpacing: '-0.8px',  fontWeight: '300' }],
        'page-title':        ['36px', { lineHeight: '44px', letterSpacing: '-0.3px',  fontWeight: '400' }],
        'page-title-mobile': ['28px', { lineHeight: '34px', letterSpacing: '-0.2px',  fontWeight: '400' }],
        'section-title':     ['28px', { lineHeight: '34px', letterSpacing: '-0.2px',  fontWeight: '400' }],
        'headline-lg':       ['32px', { lineHeight: '40px', letterSpacing: '-0.5px',  fontWeight: '500' }],
        'headline-lg-mobile':['24px', { lineHeight: '30px', letterSpacing: '-0.3px',  fontWeight: '500' }],
        'title-lg':          ['18px', { lineHeight: '26px', letterSpacing: '-0.1px',  fontWeight: '600' }],
        'title-md':          ['15px', { lineHeight: '22px', letterSpacing: '0px',     fontWeight: '600' }],
        'body-lg':           ['16px', { lineHeight: '24px', letterSpacing: '0px',     fontWeight: '400' }],
        'body-md':           ['14px', { lineHeight: '20px', letterSpacing: '0px',     fontWeight: '400' }],
        'body-sm':           ['12px', { lineHeight: '16px', letterSpacing: '0px',     fontWeight: '400' }],
        'label-lg':          ['14px', { lineHeight: '20px', letterSpacing: '0px',     fontWeight: '500' }],
        'label-md':          ['13px', { lineHeight: '18px', letterSpacing: '0px',     fontWeight: '500' }],
        'mono-kpi':          ['28px', { lineHeight: '34px', letterSpacing: '-0.5px',  fontWeight: '500' }],
        'mono-kpi-mobile':   ['22px', { lineHeight: '28px', letterSpacing: '-0.25px', fontWeight: '500' }],
        'mono-score':        ['13px', { lineHeight: '18px', letterSpacing: '0px',     fontWeight: '400' }],
      },
      colors: {
        // ── Design system palette ──────────────────────────────────────
        // Added alongside shadcn's keys, never replacing them. `border`
        // and `muted` already belong to shadcn and resolve through
        // hsl(var(--…)); the hairline and muted-text equivalents are
        // named differently here for that reason.
        canvas: '#F9F9F9',
        surface: '#FFFFFF',
        'surface-subtle': '#F4F4F4',
        ink: '#000000',
        // Alias so class lists can be lifted from the reference HTML
        // unchanged. Two of its names CANNOT be copied verbatim:
        //   text-muted  -> text-muted-foreground  (shadcn owns `muted`
        //                  as a background token; copying it literally
        //                  renders text in near-white #F4F4F4)
        //   font-label  -> drop it (every family in the reference
        //                  resolves to IBM Plex Sans, which is the
        //                  default here already)
        'on-surface': '#000000',
        'on-surface-variant': '#646464',
        'dark-gray': '#333333',
        'text-muted': '#646464',
        'light-gray': '#A7A7A7',
        hairline: '#E6E6E6',
        onyx: '#141414',
        charcoal: '#2B2B2B',

        student: '#E85002',
        'on-student': '#000000',
        'student-tint': '#FFE9DB',
        'student-deep': '#C10801',
        'student-mid': '#F16001',
        'student-warm': '#D9C3AB',

        employer: '#00638E',
        'on-employer': '#FFFFFF',
        'employer-deep': '#004A6B',
        'employer-mid': '#8CB9CC',
        'employer-tint': '#BFD8E3',

        attention: '#B45309',
        'attention-bg': '#FEF3C7',
        'attention-border': '#F59E0B',

        // Role-neutral aliases. A component styled with these works in
        // both portals; the shell's data-portal decides which accent
        // they resolve to.
        portal: 'var(--portal-accent)',
        'on-portal': 'var(--portal-on-accent)',
        'portal-tint': 'var(--portal-tint)',
        'portal-text': 'var(--portal-text)',
        'portal-mid': 'var(--portal-mid)',
        'portal-warm': 'var(--portal-warm)',
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        metric: {
          green: "hsl(var(--metric-green))",
          orange: "hsl(var(--metric-orange))",
          purple: "hsl(var(--metric-purple))",
          cyan: "hsl(var(--metric-cyan))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
          light: "hsl(var(--warning-light))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
          light: "hsl(var(--success-light))",
        },
        danger: {
          DEFAULT: "hsl(var(--danger))",
          foreground: "hsl(var(--danger-foreground))",
          light: "hsl(var(--danger-light))",
        },
        authentic: "hsl(var(--authentic))",
        suspicious: "hsl(var(--suspicious))",
        flagged: "hsl(var(--flagged))",
      },
      borderRadius: {
        // shadcn's three keys stay bound to --radius so its primitives
        // keep behaving as they do today.
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        // The design system's radii are role-calibrated and named for
        // what they wrap, which is why they are separate keys rather
        // than a single scale.
        cta: "8px",       // landing call-to-action buttons
        input: "14px",    // inputs, selects, inset blocks
        card: "20px",     // app cards
        sidebar: "28px",  // floating sidebar and main panel
        hero: "36px",     // mobile hero header bottom corners
      },
      spacing: {
        xs: "4px",
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "32px",
        "2xl": "48px",
        sidebar: "256px",
        topbar: "64px",
      },
      backgroundImage: {
        // One featured card per screen, plus the mobile hero and the
        // canvas wash. Gradients appear nowhere else.
        'portal-feature': 'var(--portal-feature)',
        'portal-wash': 'var(--portal-wash)',
      },
      transitionDuration: {
        'state-change': '150ms',
      },
      transitionTimingFunction: {
        'state-change': 'ease-out',
      },
      zIndex: {
        // Defined once so nothing has to reach for z-[999] to win.
        content: '0',
        topbar: '20',
        sidebar: '30',
        bottombar: '40',
        popover: '50',
        drawer: '60',
        toast: '70',
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "score-reveal": {
          from: { opacity: "0", transform: "scale(0.8)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        "stagger-in": {
          from: { opacity: "0", transform: "translateY(16px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "score-reveal": "score-reveal 0.8s cubic-bezier(0.25, 1, 0.5, 1) forwards",
        "stagger-in": "stagger-in 0.5s cubic-bezier(0.25, 1, 0.5, 1) forwards",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
