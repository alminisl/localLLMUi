/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        // Custom font will be added here later
        // 'custom': ['YourFontName', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
