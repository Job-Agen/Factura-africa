// Calculs de montants et formatage XOF.
// Implémentation unique : l'écran et le PDF appellent tous deux ces fonctions
// (exigence PDF-5), il ne doit jamais y avoir de second calcul ailleurs.

export const CURRENCY = 'XOF';
export const CURRENCY_LABEL = 'FCFA';

// XOF n'a pas de sous-unité : tout montant affiché est un entier.
const round = (n) => Math.round((Number(n) || 0) + Number.EPSILON);

export function lineAmount(item) {
  const q = Number(item?.quantity) || 0;
  const p = Number(item?.unitPrice) || 0;
  return q * p;
}

/**
 * Totaux d'un document.
 * sousTotal → remise → base imposable → taxe → total (voir PRD §3).
 */
export function computeTotals(doc) {
  const items = Array.isArray(doc?.items) ? doc.items : [];
  const subtotal = items.reduce((sum, item) => sum + lineAmount(item), 0);

  const discountRate = Number(doc?.discountRate) || 0;
  const taxRate = Number(doc?.taxRate) || 0;

  const discount = (subtotal * discountRate) / 100;
  const taxable = subtotal - discount;
  const tax = (taxable * taxRate) / 100;
  const total = taxable + tax;

  return {
    subtotal: round(subtotal),
    discountRate,
    discount: round(discount),
    taxable: round(taxable),
    taxRate,
    tax: round(tax),
    total: round(total),
  };
}

/** `1 234 567 FCFA` — séparateur : espace insécable (DEV-1). */
export function formatXOF(amount, { withCurrency = true } = {}) {
  const value = round(amount);
  const sign = value < 0 ? '-' : '';
  const digits = String(Math.abs(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return withCurrency ? `${sign}${digits} ${CURRENCY_LABEL}` : `${sign}${digits}`;
}

/** Variante ASCII pour le PDF : les polices standard n'encodent pas l'espace insécable. */
export function formatXOFPlain(amount, options) {
  return formatXOF(amount, options).replace(/ /g, ' ');
}
