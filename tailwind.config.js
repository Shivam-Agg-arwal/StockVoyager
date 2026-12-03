/** @type {import('tailwindcss').Config} */
// Original palette kept as-is (legacy screens use it). New semantic tokens read CSS
// variables from src/index.css so light/dark mode switch in one place.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    colors: {
      transparent: "transparent",
      current: "currentColor",
      // legacy palette
      theme: "#006BED",
      white: "#fefffe",
      light: "#F5F6FA",
      black: "#000814",
      blue: "#0096FF",
      grey: "#7393B3",
      btnyellow: "#fd0",
      superred: "#008000",
      red: "#FF0000",
      green: "#2AAA8A",
      bgWhite: "#f4f6fb",
      btnBlue: "#007aff",
      settingBlack: "#9b9ca6",
      // semantic tokens (theme-aware)
      page: v("page"),
      surface: v("surface"),
      sunken: v("sunken"),
      ink: v("ink"),
      muted: v("muted"),
      faint: v("faint"),
      line: v("line"),
      soft: v("soft"),
      accent: v("accent"),
      up: v("up"),
      down: v("down"),
      upsoft: v("upsoft"),
      downsoft: v("downsoft"),
      gold: v("gold"),
      goldsoft: v("goldsoft"),
    },
    extend: {
      fontFamily: {
        sans: ['"Geist"', "Inter", "system-ui", "sans-serif"],
        mono: ['"Geist Mono"', "ui-monospace", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 0 rgb(10 22 40 / 0.02), 0 12px 32px -20px rgb(0 60 140 / 0.25)",
        pop: "0 16px 48px -12px rgb(0 30 80 / 0.28)",
        btn: "inset 0 1px 0 rgb(255 255 255 / 0.25), 0 6px 14px -8px rgb(0 107 237 / 0.7)",
      },
      keyframes: {
        pulseDot: { "0%,100%": { opacity: 1 }, "50%": { opacity: 0.35 } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        fadeUp: { from: { opacity: 0, transform: "translateY(6px)" }, to: { opacity: 1, transform: "none" } },
      },
      animation: {
        pulseDot: "pulseDot 1.6s ease-in-out infinite",
        fadeUp: "fadeUp .25s ease-out both",
      },
    },
  },
  plugins: [],
};
