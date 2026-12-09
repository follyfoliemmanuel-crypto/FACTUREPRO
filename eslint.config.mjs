// Next.js 16 : `next lint` est supprimé ; ESLint s'exécute directement
// avec la configuration « flat » de eslint-config-next.
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "public/pdfjs/**", "public/pdf.worker.min.js", "db/**"]),
]);
