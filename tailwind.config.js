/** @type {import('tailwindcss').Config} */
// "Carta" palette: warm neutrals + one blue accent. Remapping the scales restyles
// every existing gray-*/blue-*/primary-* class at once.
const gray = {
  50: '#FAF9F6', 100: '#F6F5F1', 200: '#E4E2DB', 300: '#D6D3CA', 400: '#7D7A72',
  500: '#5E6169', 600: '#4A4D55', 700: '#3B3E45', 800: '#24262B', 850: '#1D1F23', 900: '#16181D', 950: '#0E0F12',
};
const blue = {
  50: '#EEF1FF', 100: '#E4EAFF', 200: '#C9D4FF', 300: '#9FB3FB', 400: '#6F8BF5', 500: '#3D5CF0',
  600: '#2346E0', 700: '#1A35AD', 800: '#172C8A', 900: '#14266E', 950: '#0D1A4D',
};
export default {
  darkMode: 'class',
  content: ['./index.html', './*.tsx', './{pages,components,contexts,hooks,services,lib}/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        gray, blue, primary: blue,
        paper: '#F6F5F1',
        ink: '#16181D',
        // Industry-standard strip colours (Movie Magic convention)
        strip: {
          'int-day': '#FFFFFF', 'int-day-b': '#D6D3CA',
          'ext-day': '#FFE58A', 'ext-day-b': '#E9C94A',
          'int-night': '#C9D8FF', 'int-night-b': '#9FB6F2',
          'ext-night': '#BDE6C8', 'ext-night-b': '#8CCB9E',
        },
      },
    },
  },
  plugins: [],
};
