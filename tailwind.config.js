/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#4f7cff",
          dark: "#3b5fd9",
          soft: "#eef2ff",
        },
        income: {
          DEFAULT: "#16a34a",
          soft: "#eafaef",
        },
        expense: {
          DEFAULT: "#e11d48",
          soft: "#fff1f4",
        },
        ink: {
          DEFAULT: "#1e293b",
          soft: "#475569",
        },
        muted: "#94a3b8",
        canvas: "#f5f7fb",
        line: "#eef1f6",
      },
      borderRadius: {
        card: "16px",
      },
    },
  },
  plugins: [],
};
