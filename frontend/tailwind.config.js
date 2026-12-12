/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#e11d2e', dark: '#9f0f1c', glow: '#ff3b4a', soft: '#ff6b76' },
        ink: { 950: '#050507', 900: '#0a0a0e', 800: '#121217', 700: '#1b1b22', 600: '#26262f', 500: '#3a3a46' },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        red: '0 10px 30px -10px rgba(225, 29, 46, 0.65)',
        card: '0 18px 40px -16px rgba(0, 0, 0, 0.9)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: { shimmer: 'shimmer 1.6s infinite' },
    },
  },
  plugins: [],
};
