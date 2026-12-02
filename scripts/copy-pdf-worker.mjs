// Copie le worker pdf.js de la version INSTALLÉE vers public/ (exécuté après npm install).
// Indépendant du bundler (Turbopack ou webpack) et toujours aligné sur la version de pdfjs-dist.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
let source;
try {
  source = join(dirname(require.resolve("pdfjs-dist/package.json")), "build", "pdf.worker.min.js");
} catch {
  console.warn("[copy-pdf-worker] pdfjs-dist n'est pas installé : copie ignorée.");
  process.exit(0);
}
if (!existsSync(source)) {
  console.error(`[copy-pdf-worker] worker introuvable : ${source}`);
  process.exit(1);
}
mkdirSync("public", { recursive: true });
copyFileSync(source, join("public", "pdf.worker.min.js"));
console.log("[copy-pdf-worker] public/pdf.worker.min.js mis à jour");
