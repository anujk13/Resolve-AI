/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'Oxygen',
          'Ubuntu',
          'Cantarell',
          'sans-serif',
        ],
      },
      colors: {
        surface: '#F8FAFC',
        brand: {
          50: '#EEF2FF',
          100: '#E0E7FF',
          500: '#6366F1',
          600: '#4F46E5',
          700: '#4338CA',
        },
        ai: {
          50: '#F5F3FF',
          100: '#EDE9FE',
          200: '#DDD6FE',
          600: '#7C3AED',
          700: '#6D28D9',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04)',
        elevated: '0 4px 12px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)',
        composer: '0 -1px 0 rgba(226, 232, 240, 0.8), 0 8px 24px -12px rgba(15, 23, 42, 0.14)',
      },
    },
  },
  plugins: [],
};
