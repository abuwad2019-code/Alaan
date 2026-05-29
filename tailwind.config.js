/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Tajawal', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          light: '#f8fafc',
          dark: '#0f172a',
          surface: '#1e293b',
          lightSurface: '#f1f5f9',
          accent: '#10b981',
          danger: '#f43f5e',
          muted: '#94a3b8',
          text: '#f8fafc',
          textDark: '#0f172a',
        }
      }
    },
  },
  plugins: [],
}
