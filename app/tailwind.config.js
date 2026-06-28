/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/renderer/index.html", "./src/renderer/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Cool-slate surfaces (distinct from Redact's flat near-black)
        ink: {
          900: "#0b0f14",
          850: "#0f141b",
          800: "#131a22",
          700: "#1a232e",
          600: "#243140",
          500: "#33445a"
        },
        // Teal/emerald brand + iris secondary (distinct from Redact's blue)
        brand: {
          400: "#2dd4bf",
          500: "#14b8a6",
          600: "#0d9488"
        },
        iris: {
          400: "#a78bfa",
          500: "#8b5cf6",
          600: "#7c3aed"
        },
        accent: {
          green: "#34d399",
          blue: "#38bdf8",
          gray: "#64748b",
          red: "#fb7185",
          amber: "#fbbf24"
        }
      },
      boxShadow: {
        card: "0 1px 0 0 rgba(255,255,255,0.03) inset, 0 8px 24px -12px rgba(0,0,0,0.6)"
      }
    }
  },
  plugins: []
};
