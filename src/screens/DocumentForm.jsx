// Formulaire commun aux devis et aux factures (DV-1, DV-2, FA-1, FA-2).
// Les totaux sont recalculés à chaque frappe par `computeTotals`.

import { useMemo, useState } from 'react';
import { Modal, Button, Field, Input, Select, Textarea } from '../components/Bits.jsx';
import { IconPlus, IconTrash } from '../components/Icons.jsx';
import { computeTotals, formatXOF, lineAmount } from '../lib/money.js';
import { newLineItem, newDocumentDraft, STATUS_LABELS, QUOTE_STATUSES, INVOICE_STATUSES } from '../lib/storage.js';
import { KIND } from '../lib/documents.js';

export default function DocumentForm({ kind, document: existing, clients, defaultClientId, onSave, onClose }) {
  const isQuote = kind === KIND.QUOTE;
  const isEdit = Boolean(existing);

  const [draft, setDraft] = useState(
    () => existing || newDocumentDraft(kind, defaultClientId ? { clientId: defaultClientId } : {}),
  );
  const [errors, setErrors] = useState({});

  const totals = useMemo(() => computeTotals(draft), [draft]);
  const statuses = isQuote ? QUOTE_STATUSES : INVOICE_STATUSES;

  const set = (key, value) => setDraft((d) => ({ ...d, [key]: value }));

  const setItem = (id, key, value) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((item) => (item.id === id ? { ...item, [key]: value } : item)),
    }));

  const addItem = () => setDraft((d) => ({ ...d, items: [...d.items, newLineItem()] }));

  const removeItem = (id) =>
    setDraft((d) => ({
      ...d,
      items: d.items.length > 1 ? d.items.filter((item) => item.id !== id) : d.items,
    }));

  const submit = () => {
    const next = {};
    if (!draft.clientId) next.clientId = 'Sélectionnez un client.';
    const filled = draft.items.filter((item) => String(item.designation).trim());
    if (!filled.length) next.items = 'Ajoutez au moins une prestation avec une désignation.';
    setErrors(next);
    if (Object.keys(next).length) return;

    onSave({
      ...draft,
      items: filled.map((item) => ({
        ...item,
        designation: String(item.designation).trim(),
        quantity: Number(item.quantity) || 0,
        unitPrice: Number(item.unitPrice) || 0,
      })),
      discountRate: Number(draft.discountRate) || 0,
      taxRate: Number(draft.taxRate) || 0,
    });
  };

  const title = isEdit
    ? `Modifier ${isQuote ? 'le devis' : 'la facture'} ${draft.number}`
    : isQuote ? 'Nouveau devis' : 'Nouvelle facture';

  return (
    <Modal
      title={title}
      subtitle={isEdit ? undefined : 'Le numéro est attribué automatiquement à l’enregistrement.'}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <div className="small muted" style={{ marginRight: 'auto' }}>
            Total : <strong className="tabular" style={{ color: 'var(--color-ink)' }}>{formatXOF(totals.total)}</strong>
          </div>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" onClick={submit}>{isEdit ? 'Enregistrer' : 'Créer'}</Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Client *" error={errors.clientId} htmlFor="doc-client" span>
          <Select id="doc-client" value={draft.clientId} onChange={(e) => set('clientId', e.target.value)}>
            <option value="">— Sélectionner un client —</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Date d'émission" htmlFor="doc-issue">
          <Input id="doc-issue" type="date" value={draft.issueDate} onChange={(e) => set('issueDate', e.target.value)} />
        </Field>
        <Field label={isQuote ? 'Valable jusqu’au' : 'Échéance'} htmlFor="doc-due">
          <Input id="doc-due" type="date" value={draft.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
        </Field>
        <Field label="Statut" htmlFor="doc-status">
          <Select id="doc-status" value={draft.status} onChange={(e) => set('status', e.target.value)}>
            {statuses.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </Select>
        </Field>
      </div>

      <div>
        <div className="row row--between" style={{ marginBottom: 'var(--space-3)' }}>
          <p className="party__label" style={{ margin: 0 }}>Prestations</p>
          <Button size="sm" icon={<IconPlus />} onClick={addItem}>Ajouter une ligne</Button>
        </div>

        {errors.items && <p className="field__error" style={{ marginBottom: 'var(--space-2)' }}>{errors.items}</p>}

        <div className="items">
          <div className="items__head">
            <span>Désignation</span>
            <span>Qté</span>
            <span>Prix unitaire</span>
            <span>Montant</span>
            <span />
          </div>

          {draft.items.map((item) => (
            <div className="items__row" key={item.id}>
              <Input
                value={item.designation}
                onChange={(e) => setItem(item.id, 'designation', e.target.value)}
                placeholder="Prestation ou produit"
                aria-label="Désignation"
              />
              <Input
                type="number" min="0" step="0.01" inputMode="decimal"
                value={item.quantity}
                onChange={(e) => setItem(item.id, 'quantity', e.target.value)}
                style={{ textAlign: 'right' }}
                aria-label="Quantité"
              />
              <Input
                type="number" min="0" step="1" inputMode="numeric"
                value={item.unitPrice}
                onChange={(e) => setItem(item.id, 'unitPrice', e.target.value)}
                style={{ textAlign: 'right' }}
                aria-label="Prix unitaire"
              />
              <span className="items__amount">{formatXOF(lineAmount(item))}</span>
              <Button
                size="sm" variant="ghost" icon={<IconTrash />}
                onClick={() => removeItem(item.id)}
                disabled={draft.items.length === 1}
                aria-label="Supprimer la ligne"
                title="Supprimer la ligne"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="form-grid">
        <Field label="Remise (%)" htmlFor="doc-discount">
          <Input id="doc-discount" type="number" min="0" max="100" step="0.1" value={draft.discountRate} onChange={(e) => set('discountRate', e.target.value)} />
        </Field>
        <Field label="Taxe (%)" hint="0 si non assujetti" htmlFor="doc-tax">
          <Input id="doc-tax" type="number" min="0" max="100" step="0.1" value={draft.taxRate} onChange={(e) => set('taxRate', e.target.value)} />
        </Field>
      </div>

      <div className="totals-box">
        <div className="items__total-row"><span>Sous-total</span><strong>{formatXOF(totals.subtotal)}</strong></div>
        {totals.discountRate > 0 && (
          <div className="items__total-row"><span>Remise ({totals.discountRate} %)</span><strong>-{formatXOF(totals.discount)}</strong></div>
        )}
        {totals.taxRate > 0 && (
          <div className="items__total-row"><span>Taxe ({totals.taxRate} %)</span><strong>{formatXOF(totals.tax)}</strong></div>
        )}
        <div className="items__total-row items__total-row--grand"><span>Total</span><strong>{formatXOF(totals.total)}</strong></div>
      </div>

      <div className="form-grid form-grid--full">
        <Field label="Conditions de règlement" htmlFor="doc-terms">
          <Textarea id="doc-terms" value={draft.terms} onChange={(e) => set('terms', e.target.value)} />
        </Field>
        <Field label="Notes" htmlFor="doc-notes">
          <Textarea id="doc-notes" value={draft.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Visible sur le document" />
        </Field>
      </div>
    </Modal>
  );
}
