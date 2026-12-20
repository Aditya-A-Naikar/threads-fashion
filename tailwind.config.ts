import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#F5F2EC',
        bone: '#EAE5DC',
        ink: '#171717',
        charcoal: '#30302E',
        muted: '#898680',
        cherry: '#6E2530',
        'cherry-dark': '#521A23',
        hairline: '#D8D1C5',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Manrope"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      letterSpacing: {
        editorial: '0.14em',
        wideLabel: '0.2em',
      },
      maxWidth: {
        editorial: '1440px',
      },
    },
  },
  plugins: [],
} satisfies Config;
