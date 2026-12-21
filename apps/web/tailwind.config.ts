import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-plus-jakarta)', 'system-ui', 'sans-serif'],
      },
      colors: {
        canvas: '#FAF9F6',
        ink: '#1E293B',
        butter: '#FDE047',
        lime: '#A3E635',
        mint: '#4ADE80',
        coral: '#FB7185',
        sky: '#38BDF8',
        amber: '#FBBF24',
      },
      boxShadow: {
        brutal: '3px 3px 0px #1E293B',
        'brutal-sm': '2px 2px 0px #1E293B',
        'brutal-lg': '5px 5px 0px #1E293B',
        'brutal-pressed': '1px 1px 0px #1E293B',
      },
    },
  },
  plugins: [],
};

export default config;
