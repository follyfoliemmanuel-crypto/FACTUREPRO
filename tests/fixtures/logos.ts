/**
 * Logos de test générés en SVG puis rasterisés par sharp.
 * Couvre les 7 cas exigés : monochrome, multicolore, transparent, fond blanc,
 * très clair, sombre, très détaillé.
 */
import sharp from "sharp";

export interface TestLogo {
  id: string;
  label: string;
  svg: string;
}

const W = 240;
const H = 160;
const wrap = (body: string, bg = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bg}${body}</svg>`;
const white = `<rect width="${W}" height="${H}" fill="#ffffff"/>`;

function detailed(): string {
  let s = `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
  s += `<defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#5b21b6"/><stop offset="1" stop-color="#9333ea"/></linearGradient></defs>`;
  s += `<rect x="20" y="20" width="200" height="120" rx="16" fill="url(#g)"/>`;
  // Nombreux petits détails : points, traits fins, texte
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 140; i++) {
    const colors = ["#fbbf24", "#f472b6", "#ffffff", "#22d3ee"];
    s += `<circle cx="${30 + rnd() * 180}" cy="${30 + rnd() * 100}" r="${0.6 + rnd() * 1.8}" fill="${colors[i % 4]}"/>`;
  }
  for (let i = 0; i < 12; i++) s += `<line x1="${25 + i * 16}" y1="30" x2="${35 + i * 16}" y2="130" stroke="#c4b5fd" stroke-width="0.6"/>`;
  return wrap(s);
}

export const TEST_LOGOS: TestLogo[] = [
  {
    id: "monochrome",
    label: "Logo monochrome (noir, fond transparent)",
    svg: wrap(`<rect x="30" y="40" width="80" height="80" fill="#111111"/><circle cx="170" cy="80" r="40" fill="#111111"/>`),
  },
  {
    id: "multicolore",
    label: "Logo multicolore (fond blanc)",
    svg: wrap(
      `<rect x="10" y="20" width="70" height="120" fill="#d62828"/><rect x="85" y="20" width="70" height="120" fill="#1d4ed8"/><rect x="160" y="20" width="35" height="120" fill="#f6c90e"/><rect x="200" y="20" width="30" height="120" fill="#15803d"/>`,
      white,
    ),
  },
  {
    id: "transparent",
    label: "Logo transparent (orange)",
    svg: wrap(`<circle cx="120" cy="80" r="60" fill="#f97316"/><rect x="95" y="65" width="50" height="30" fill="#7c2d12"/>`),
  },
  {
    id: "fond-blanc",
    label: "Logo bleu marine sur fond blanc",
    svg: wrap(`<rect x="40" y="50" width="160" height="60" rx="10" fill="#1e3a8a"/>`, white),
  },
  {
    id: "tres-clair",
    label: "Logo très clair (pastels sur blanc)",
    svg: wrap(`<circle cx="80" cy="80" r="55" fill="#fdf3b0"/><circle cx="160" cy="80" r="55" fill="#fbd5e0"/>`, white),
  },
  {
    id: "sombre",
    label: "Logo sombre (fond noir-bleu, texte or)",
    svg: wrap(
      `<rect x="40" y="55" width="160" height="22" fill="#d4a017"/><rect x="70" y="90" width="100" height="12" fill="#d4a017"/>`,
      `<rect width="${W}" height="${H}" fill="#0b1324"/>`,
    ),
  },
  { id: "detaille", label: "Logo très détaillé (dégradé + motifs)", svg: detailed() },
];

export async function rasterize(logo: TestLogo) {
  const { data, info } = await sharp(Buffer.from(logo.svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height, channels: 4 as const };
}

export async function toPng(logo: TestLogo): Promise<Buffer> {
  return sharp(Buffer.from(logo.svg)).png().toBuffer();
}
