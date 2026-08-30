import type { Config } from 'tailwindcss';

/**
 * ConGen design system.
 * Dark, cinematic, glass. Near-black canvas, a single electric-violet accent
 * with a warm gold secondary for "reel / film" energy. Everything is driven by
 * CSS variables (see globals.css) so we get one coherent system.
 */
const config: Config = {
  darkMode: 'class',
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Canvas / surfaces (near-black, layered)
        ink: {
          950: '#050509',
          900: '#0a0a10',
          850: '#0e0e16',
          800: '#12121c',
          700: '#181824',
          600: '#20202e',
        },
        line: 'rgba(255,255,255,0.08)',
        'line-strong': 'rgba(255,255,255,0.14)',
        // Electric violet accent
        accent: {
          50: '#f3f0ff',
          100: '#e9e3ff',
          200: '#d5c8ff',
          300: '#b9a3ff',
          400: '#9a76ff',
          500: '#7c4dff',
          600: '#6a2ff5',
          700: '#5a1fd6',
          800: '#4a1bac',
          900: '#3d1a89',
        },
        // Warm gold — cinematic/reel highlight
        gold: {
          300: '#ffe08a',
          400: '#ffd24c',
          500: '#f5b83d',
        },
        success: { DEFAULT: '#34d399', soft: 'rgba(52,211,153,0.14)' },
        warn: { DEFAULT: '#fbbf24', soft: 'rgba(251,191,36,0.14)' },
        danger: { DEFAULT: '#f87171', soft: 'rgba(248,113,113,0.14)' },
        info: { DEFAULT: '#60a5fa', soft: 'rgba(96,165,250,0.14)' },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.04em' }],
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(124,77,255,0.35), 0 0 40px -8px rgba(124,77,255,0.55)',
        'glow-soft': '0 0 60px -20px rgba(124,77,255,0.45)',
        card: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 20px 40px -24px rgba(0,0,0,0.8)',
        'card-hover':
          '0 1px 0 0 rgba(255,255,255,0.06) inset, 0 30px 60px -24px rgba(0,0,0,0.9)',
        pop: '0 24px 60px -12px rgba(0,0,0,0.7)',
      },
      backgroundImage: {
        'grid-faint':
          'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
        'accent-gradient':
          'linear-gradient(135deg, #7c4dff 0%, #b9a3ff 50%, #ffd24c 120%)',
        'accent-sheen':
          'linear-gradient(135deg, rgba(124,77,255,0.9), rgba(106,47,245,0.9))',
      },
      backdropBlur: {
        xs: '2px',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(124,77,255,0.5)' },
          '70%': { boxShadow: '0 0 0 10px rgba(124,77,255,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(124,77,255,0)' },
        },
        float: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.4s ease-out both',
        shimmer: 'shimmer 1.6s infinite',
        'pulse-ring': 'pulse-ring 2s infinite',
        float: 'float 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
