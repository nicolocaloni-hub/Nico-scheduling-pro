/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './*.tsx', './{pages,components,contexts,hooks,services,lib}/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        gray: { 850: '#1f2937', 900: '#111827', 950: '#030712' },
        primary: { 500: '#3b82f6', 600: '#2563eb' },
        strip: { int: '#ffffff', ext: '#fef3c7', night: '#1e3a8a', day: '#ffffff' },
      },
    },
  },
  plugins: [],
};
