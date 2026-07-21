/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#1B6B4A',
          50: '#E8F5EE',
          100: '#C2E3D1',
          200: '#9CD1B4',
          300: '#75BF97',
          400: '#4FAD7A',
          500: '#1B6B4A',
          600: '#15563B',
          700: '#10402C',
          800: '#0B2B1D',
          900: '#05150F',
        },
        gold: { DEFAULT: '#D4A843' },
        surface: { DEFAULT: '#FAFAF8', variant: '#F0F0EE' },
      },
      borderRadius: {
        DEFAULT: '0.5rem',
        lg: '1rem',
        xl: '1.5rem',
        '2xl': '2rem',
        full: '9999px',
      },
      fontFamily: {
        headline: ['"Plus Jakarta Sans"', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 2px 8px rgba(0,0,0,0.06)',
        card: '0 4px 20px rgba(0,0,0,0.08)',
      },
    },
  },
  plugins: [],
}
