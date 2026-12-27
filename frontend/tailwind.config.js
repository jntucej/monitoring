/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./app.jsx",
    "./index.jsx"
  ],
  theme: {
    extend: {
      colors: {
        twiggy: {
          50: '#fff7ed',
          500: '#f97316',
          600: '#ea580c',
          700: '#c2410c',
          900: '#7c2d12'
        }
      }
    },
  },
  plugins: [],
}
