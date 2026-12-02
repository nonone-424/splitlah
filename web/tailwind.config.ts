import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#2545E0",
        cream: "#FFFDF0",
        tint: "#E4E9FB",
      },
    },
  },
  plugins: [],
};

export default config;
