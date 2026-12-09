/**
 * ============================================================================
 *  DESIGN TEMPLATE — LOCKED
 *  Do NOT change colors, fonts, spacing, or any style values in this file
 *  without explicit approval from the organization owner.
 *  All visual design is governed by the values below.
 * ============================================================================
 * @type {import('tailwindcss').Config}
 */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1E5A8C',
          50: '#E6EEF5',
          100: '#C2D4E8',
          200: '#9BB8D9',
          300: '#749CC9',
          400: '#5783BE',
          500: '#1E5A8C',
          600: '#1A4D7A',
          700: '#153F66',
          800: '#103252',
          900: '#0B2439',
        },
        secondary: {
          DEFAULT: '#2E8B82',
          50: '#E9F5F3',
          100: '#C8E6E2',
          200: '#A4D6CF',
          300: '#80C6BB',
          400: '#61B7AA',
          500: '#2E8B82',
          600: '#277570',
          700: '#205F5D',
          800: '#19494A',
          900: '#123337',
        },
        accent: {
          DEFAULT: '#D4942E',
          50: '#F9F3E5',
          100: '#F1E4C5',
          200: '#E8D3A1',
          300: '#DEC17D',
          400: '#D6B25E',
          500: '#D4942E',
          600: '#B87D24',
          700: '#93661A',
          800: '#6E4E11',
          900: '#4A350A',
        },
        background: '#F7F4EE',
        foreground: '#2B2B2B',
        success: {
          DEFAULT: '#6B9080',
          50: '#EDF3F0',
          100: '#D4E4DD',
          200: '#B7D4C6',
          300: '#9AC3AF',
          400: '#85B59E',
          500: '#6B9080',
          600: '#577A6C',
          700: '#456359',
          800: '#334D46',
          900: '#213733',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      spacing: {
        18: '4.5rem',
        22: '5.5rem',
      },
    },
  },
  plugins: [],
};
