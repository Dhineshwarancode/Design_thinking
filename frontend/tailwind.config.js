/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                cream: '#f5f4ef',
                ink: '#121212',
                'ink-light': '#3a3a3a',
                'ink-muted': '#6b6b6b',
                'bauhaus-blue': '#2d66f6',
                'bauhaus-red': '#f8543f',
                'bauhaus-yellow': '#ffd024',
            },
            fontFamily: {
                sans: ['Outfit', 'system-ui', 'sans-serif'],
                display: ['Outfit', 'system-ui', 'sans-serif'],
            },
            boxShadow: {
                'flat': '4px 4px 0px #121212',
                'flat-sm': '3px 3px 0px #121212',
                'flat-hover': '6px 6px 0px #121212',
                'flat-press': '1px 1px 0px #121212',
            },
            borderRadius: {
                'bauhaus': '16px',
            },
            animation: {
                'fade-in': 'fadeIn 0.4s ease-out',
                'slide-up': 'slideUp 0.5s ease-out forwards',
                'float': 'float 4s ease-in-out infinite',
            },
            keyframes: {
                fadeIn: {
                    '0%': { opacity: '0' },
                    '100%': { opacity: '1' },
                },
                slideUp: {
                    '0%': { opacity: '0', transform: 'translateY(16px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                float: {
                    '0%, 100%': { transform: 'translateY(0)' },
                    '50%': { transform: 'translateY(-8px)' },
                },
            },
        },
    },
    plugins: [],
}
