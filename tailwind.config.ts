import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ocean: "#0A0E17",
        land: "#1B2536",
        "land-hover": "#26334A",
        gold: "#C9A24B",
        cyan: "#3FC6C0",
        ink: "#EDEFF3",
        muted: "#8B94A7",
        panel: "#111826",
        "panel-border": "#243146",
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      boxShadow: {
        panel: "0 12px 40px rgba(0,0,0,0.45)",
        float: "0 4px 24px rgba(0,0,0,0.35)",
      },
      keyframes: {
        "claim-pulse": {
          "0%": { opacity: "0.9" },
          "50%": { opacity: "0.35" },
          "100%": { opacity: "0.9" },
        },
        "slide-in-right": {
          "0%": { transform: "translateX(100%)", opacity: "0" },
          "100%": { transform: "translateX(0)", opacity: "1" },
        },
        "slide-up": {
          "0%": { transform: "translateY(100%)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        "claim-pulse": "claim-pulse 1.2s ease-in-out 3",
        "slide-in-right": "slide-in-right 0.28s ease-out",
        "slide-up": "slide-up 0.28s ease-out",
        "fade-in": "fade-in 0.2s ease-out",
      },
    },
  },
  plugins: [],
};
export default config;
