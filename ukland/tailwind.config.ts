import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F1ECDC",      // OS Explorer map paper
        ink: "#1C2B33",        // deep survey-ink navy
        survey: "#D9622B",     // ordnance survey orange
        claimed: "#3F6B4E",    // held-territory green
        contested: "#A5342A",  // deed-red for expensive/contested
        gridline: "#C9C0A4",
      },
      fontFamily: {
        display: ["'Special Elite'", "monospace"],
        body: ["'IBM Plex Sans'", "sans-serif"],
        mono: ["'IBM Plex Mono'", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
