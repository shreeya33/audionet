/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        abyss: "#0E1420",   // page base
        hull: "#161E2E",    // panel surface
        line: "#26324A",    // hairlines
        ink: "#E8EDF6",
        dim: "#8C9AB5",
        sonar: "#5EE1D4",   // RX / peers / online
        signal: "#F5B85C",  // TX / alerts
        danger: "#F2708A",
      },
      fontFamily: {
        display: ["Space Grotesk", "system-ui", "sans-serif"],
        body: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
