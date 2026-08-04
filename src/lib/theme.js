// Pont entre les tokens CSS et les rendus non-CSS (PDF, QR).
//
// `styles/tokens.css` est l'unique source de vérité des couleurs. Ce module les
// relit à l'exécution et les convertit au format attendu par jsPDF (triplets RGB)
// et par la bibliothèque QR (hexadécimal).
//
// Conséquence : remplacer tokens.css par ceux d'un design system suffit à
// répercuter la charte sur les documents générés, sans toucher à pdf.js.

// Valeurs de repli — utilisées hors navigateur (tests Node) ou si un token manque.
const FALLBACK = {
  '--color-primary-600': '#0e7c66',
  '--color-primary-700': '#095a4a',
  '--color-ink': '#101828',
  '--color-muted': '#667085',
  '--color-line': '#e4e7ec',
  '--color-surface-alt': '#f8fafb',
  '--color-accent-500': '#f59e0b',
  '--color-on-primary': '#ffffff',
};

/** Lit un token CSS, avec repli si l'on n'est pas dans un navigateur. */
export function readToken(name) {
  if (typeof document !== 'undefined' && document.documentElement) {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    if (value) return value;
  }
  return FALLBACK[name] || '#000000';
}

/** Accepte `#abc`, `#aabbcc`, `rgb(…)` et `rgba(…)`. */
export function toRGB(color) {
  const value = String(color).trim();

  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const digits = hex[1].length === 3
      ? hex[1].split('').map((c) => c + c).join('')
      : hex[1];
    return [
      parseInt(digits.slice(0, 2), 16),
      parseInt(digits.slice(2, 4), 16),
      parseInt(digits.slice(4, 6), 16),
    ];
  }

  const rgb = /^rgba?\(([^)]+)\)$/i.exec(value);
  if (rgb) {
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3);
    if (parts.length === 3) return parts.map((n) => Math.round(Number(n)) || 0);
  }

  return [0, 0, 0];
}

export function toHex(color) {
  const [r, g, b] = toRGB(color);
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

/** Palette du PDF, dérivée des tokens (PDF-8). */
export function pdfPalette() {
  const rgb = (token) => toRGB(readToken(token));
  return {
    primary: rgb('--color-primary-600'),
    primaryDark: rgb('--color-primary-700'),
    ink: rgb('--color-ink'),
    muted: rgb('--color-muted'),
    line: rgb('--color-line'),
    zebra: rgb('--color-surface-alt'),
    accent: rgb('--color-accent-500'),
    onPrimary: rgb('--color-on-primary'),
  };
}

/** Couleurs du QR Code, dérivées des mêmes tokens. */
export function qrColors() {
  return {
    dark: toHex(readToken('--color-ink')),
    light: toHex(readToken('--color-on-primary')),
  };
}
