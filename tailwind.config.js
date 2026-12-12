/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#3B2417",
        tea: { DEFAULT: "#8B5E3C", deep: "#6E4528", mute: "#80664F" },
        milk: { DEFAULT: "#F5ECE1", light: "#FFFBF6", line: "#E8D9C6" },
        leaf: { DEFAULT: "#47703F", soft: "#E4EEDC" },
        honey: { DEFAULT: "#8F5A08", soft: "#FBEBCB" },
      },
      fontFamily: { round: ["Huninn", "PingFang TC", "Noto Sans TC", "sans-serif"] },
    },
  },
  plugins: [],
};
