import nextVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextVitals,
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "var/**",
      "next-env.d.ts",
      "fixtures/**",
    ],
  },
];

export default config;
