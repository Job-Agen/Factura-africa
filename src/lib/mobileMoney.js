// Catalogue des opérateurs Mobile Money supportés par le MVP (MM-1).

export const MOMO_OPERATORS = [
  { id: 'orange', name: 'Orange Money', short: 'Orange', color: '#FF7900', textOn: '#FFFFFF' },
  { id: 'mtn', name: 'MTN Mobile Money', short: 'MTN', color: '#FFCC00', textOn: '#1A1A1A' },
  { id: 'moov', name: 'Moov Money', short: 'Moov', color: '#0066B3', textOn: '#FFFFFF' },
  { id: 'airtel', name: 'Airtel Money', short: 'Airtel', color: '#E40000', textOn: '#FFFFFF' },
];

export function getOperator(id) {
  return MOMO_OPERATORS.find((o) => o.id === id) || MOMO_OPERATORS[0];
}

export function operatorName(id) {
  return getOperator(id).name;
}

/** Compte par défaut, sinon le premier enregistré (MM-2). */
export function defaultAccount(accounts) {
  const list = Array.isArray(accounts) ? accounts : [];
  return list.find((a) => a.isDefault) || list[0] || null;
}
