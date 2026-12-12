/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          900: "#120c1a",
          800: "#171020",
          700: "#1e1529",
          600: "#271c35",
          500: "#332544",
          400: "#443354",
        },
        cream: {
          50: "#fff9ea",
          100: "#f8edcf",
          200: "#f0ddb3",
          300: "#ddc597",
          400: "#c3a87c",
          500: "#9e8460",
        },
        ember: {
          300: "#ffd27d",
          400: "#ffc857",
          500: "#f0a93b",
          600: "#d68a27",
        },
        tomato: {
          400: "#f07a6e",
          500: "#e4574f",
          600: "#c33e3b",
        },
        sage: {
          300: "#b7d9a8",
          400: "#8fbf7f",
          500: "#6da160",
          600: "#527e49",
        },
        tide: {
          300: "#a5e6e0",
          400: "#6cc7c3",
          500: "#43a5a3",
          600: "#2d7f80",
        },
        plum: {
          300: "#d5b6e8",
          400: "#b07acc",
          500: "#8f5aa9",
        },
        wood: {
          300: "#d2a173",
          400: "#b07b50",
          500: "#8a5b38",
          600: "#68412d",
          700: "#4b2e22",
        },
      },
      fontFamily: {
        body: ['"Nunito"', "ui-sans-serif", "system-ui", "sans-serif"],
        pixel: ['"Pixelify Sans"', '"Trebuchet MS"', "monospace"],
        arcade: ['"Press Start 2P"', "monospace"],
      },
      opacity: {
        8: "0.08",
        12: "0.12",
        15: "0.15",
        18: "0.18",
        22: "0.22",
        35: "0.35",
        45: "0.45",
        55: "0.55",
        65: "0.65",
        85: "0.85",
        88: "0.88",
        92: "0.92",
        98: "0.98",
      },
      boxShadow: {
        pixel: "0 4px 0 0 rgba(0,0,0,0.45)",
        "pixel-sm": "0 2px 0 0 rgba(0,0,0,0.45)",
        "pixel-inset":
          "inset 0 2px 0 0 rgba(255,255,255,0.08), inset 0 -3px 0 0 rgba(0,0,0,0.28)",
        glow: "0 0 0 2px rgba(255,200,87,0.28), 0 0 20px rgba(255,200,87,0.18)",
      },
    },
  },
  plugins: [],
};
