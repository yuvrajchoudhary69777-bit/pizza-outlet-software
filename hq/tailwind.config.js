/** @type {import('tailwindcss').Config} */
// Pizza Peddler brand colours:
//   Red #D91E2A, Cream #EEDFC5, Olive #556B2F, Golden yellow #EFBF04, Charcoal #242424
// The screens were written with dark-theme class names (neutral-950 = page, neutral-100 = text, amber = accent).
// Instead of rewriting every screen, the scales below are re-mapped to a light cream theme.
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        brand: { red: "#D91E2A", cream: "#EEDFC5", olive: "#556B2F", gold: "#EFBF04", charcoal: "#242424" },
        neutral: {
          50: "#FBF6EA", 100: "#242424", 200: "#352F23", 300: "#4A402B", 400: "#5A4E36", 500: "#6B5D42",
          600: "#8F7C57", 700: "#C4AE84", 800: "#D8C6A1", 900: "#F7EEDB", 950: "#EEDFC5"
        },
        amber: {
          200: "#5C4700", 300: "#6B5300", 400: "#D91E2A", 500: "#556B2F", 700: "#C99E00",
          900: "#E8CB55", 950: "#F8EBB0"
        },
        red: {
          200: "#8F141D", 300: "#A3151F", 400: "#C41B26", 500: "#D91E2A", 600: "#B81822",
          700: "#E39A9F", 900: "#EDB6B9", 950: "#F7D9DA"
        },
        emerald: {
          200: "#34431B", 300: "#3F5120", 400: "#556B2F", 600: "#556B2F", 700: "#9BAE72",
          800: "#B7C894", 950: "#DCE5C6"
        },
        sky: { 300: "#34495C", 400: "#4A6A85", 950: "#E3E1D3" }
      }
    }
  },
  plugins: []
};
