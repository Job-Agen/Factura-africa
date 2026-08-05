// Détail d'un devis ou d'une facture : aperçu, QR (QR-1), PDF (PDF-*),
// téléchargement (PA-1) et partage WhatsApp (PA-2).

import { useEffect, useState } from 'react';
import { Modal, Button, StatusBadge, Select } from '../components/Bits.jsx';
import {
  IconDownload, IconWhatsApp, IconEdit, IconCopy, IconConvert, IconQr,
} from '../components/Icons.jsx';
import { computeTotals, formatXOF, lineAmount } from '../lib/money.js';
import { formatDateShort } from '../lib/format.js';
import { STATUS_LABELS, QUOTE_STATUSES, INVOICE_STATUSES } from '../lib/storage.js';
import { KIND } from '../lib/documents.js';
import { documentQRDataURL, buildQRPayload } from '../lib/qr.js';
import { getOperator, operatorName } from '../lib/mobileMoney.js';

export default function DocumentDetail({
  db, kind, document: doc, onClose, onEdit, onDuplicate, onConvert, onStatusChange,
  onDownload, onShare, busy,
}) {
  const isQuote = kind === KIND.QUOTE;
  const client = db.clients.find((c) => c.id === doc.clientId) || null;
  const company = db.company;
  const totals = computeTotals(doc);
  const statuses = isQuote ? QUOTE_STATUSES : INVOICE_STATUSES;

  const [qr, setQr] = useState(null);

  // QR-1 : généré automatiquement à l'ouverture, sans action de l'utilisateur.
  useEffect(() => {
    let alive = true;
    documentQRDataURL({ kind, doc, client, company })
      .then((url) => { if (alive) setQr(url); })
      .catch(() => { if (alive) setQr(null); });
    return () => { alive = false; };
  }, [kind, doc, client, company]);

  const linkedInvoice = isQuote && doc.convertedInvoiceId
    ? db.invoices.find((i) => i.id === doc.convertedInvoiceId)
    : null;
  const sourceQuote = !isQuote && doc.sourceQuoteId
    ? db.quotes.find((q) => q.id === doc.sourceQuoteId)
    : null;

  return (
    <Modal
      title={`${isQuote ? 'Devis' : 'Facture'} ${doc.number}`}
      subtitle={client?.name || 'Client supprimé'}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button icon={<IconEdit />} onClick={() => onEdit(kind, doc.id)}>Modifier</Button>
          <Button icon={<IconCopy />} onClick={() => onDuplicate(kind, doc.id)}>Dupliquer</Button>
          {isQuote && (
            <Button icon={<IconConvert />} onClick={() => onConvert(doc.id)}>
              {linkedInvoice ? 'Voir la facture' : 'Convertir en facture'}
            </Button>
          )}
          <Button icon={<IconDownload />} onClick={() => onDownload(kind, doc)} disabled={busy}>
            {busy ? 'Génération…' : 'Télécharger le PDF'}
          </Button>
          <Button variant="primary" icon={<IconWhatsApp />} onClick={() => onShare(kind, doc)} disabled={busy}>
            {busy ? 'Préparation…' : 'Partager'}
          </Button>
        </>
      }
    >
      <div className="detail-head">
        <div>
          <p className="detail-number">{formatXOF(totals.total)}</p>
          <p className="small muted">
            Émis le {formatDateShort(doc.issueDate)} • {isQuote ? 'Valable jusqu’au' : 'Échéance'} {formatDateShort(doc.dueDate)}
          </p>
        </div>
        <div className="row" style={{ gap: 'var(--space-2)' }}>
          <StatusBadge status={doc.status} />
          {/* FA-3 / statut du devis modifiable depuis le détail */}
          <Select
            value={doc.status}
            onChange={(e) => onStatusChange(kind, doc.id, e.target.value)}
            aria-label="Changer le statut"
            style={{ width: 'auto', minWidth: 140 }}
          >
            {statuses.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </Select>
        </div>
      </div>

      {(linkedInvoice || sourceQuote) && (
        <p className="small muted">
          {linkedInvoice
            ? `Ce devis a été converti en facture ${linkedInvoice.number}.`
            : `Cette facture est issue du devis ${sourceQuote.number}.`}
        </p>
      )}

      <div className="detail-parties">
        <div>
          <p className="party__label">Émetteur</p>
          <p className="party__name">{company.name || '—'}</p>
          {company.address && <p className="party__line">{company.address}</p>}
          {(company.city || company.country) && (
            <p className="party__line">{[company.city, company.country].filter(Boolean).join(', ')}</p>
          )}
          {company.phone && <p className="party__line">{company.phone}</p>}
          {company.email && <p className="party__line">{company.email}</p>}
        </div>
        <div>
          <p className="party__label">Facturé à</p>
          <p className="party__name">{client?.name || 'Client supprimé'}</p>
          {client?.contactName && <p className="party__line">{client.contactName}</p>}
          {client?.address && <p className="party__line">{client.address}</p>}
          {client && (client.city || client.country) && (
            <p className="party__line">{[client.city, client.country].filter(Boolean).join(', ')}</p>
          )}
          {client?.phone && <p className="party__line">{client.phone}</p>}
        </div>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Désignation</th>
              <th className="num">Qté</th>
              <th className="num">Prix unitaire</th>
              <th className="num">Montant</th>
            </tr>
          </thead>
          <tbody>
            {doc.items.map((item) => (
              <tr key={item.id}>
                <td>{item.designation}</td>
                <td className="num">{item.quantity}</td>
                <td className="num">{formatXOF(item.unitPrice)}</td>
                <td className="num strong">{formatXOF(lineAmount(item))}</td>
              </tr>
            ))}
          </tbody>
        </table>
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

      <div>
        <p className="party__label"><IconQr size={13} /> QR Code de paiement</p>
        <div className="qr-panel">
          {qr
            ? <img src={qr} alt={`QR Code du document ${doc.number}`} />
            : <div className="qr-panel" style={{ width: 132, height: 132, display: 'grid', placeItems: 'center', border: '1px dashed var(--color-line-strong)', borderRadius: 'var(--radius-md)' }}><span className="small muted">…</span></div>}
          <div style={{ minWidth: 0, flex: 1 }}>
            <p className="small muted" style={{ marginBottom: 'var(--space-2)' }}>
              Scanné par le client, ce code affiche le numéro du document, le montant, l’échéance
              et vos coordonnées Mobile Money.
            </p>
            <pre className="small muted" style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)', fontSize: 11, margin: 0 }}>
              {buildQRPayload({ kind, doc, client, company })}
            </pre>
          </div>
        </div>
      </div>

      <div>
        <p className="party__label">Paiement Mobile Money</p>
        {company.momoAccounts.length ? (
          <div className="stack" style={{ gap: 'var(--space-2)' }}>
            {company.momoAccounts.map((account) => {
              const op = getOperator(account.operator);
              return (
                <div className="momo-card" key={account.id}>
                  <span className="momo-card__dot" style={{ background: op.color, color: op.textOn }}>
                    {op.short.slice(0, 3).toUpperCase()}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <p className="momo-card__name">
                      {operatorName(account.operator)}
                      {account.isDefault && <span className="badge badge--success" style={{ marginLeft: 8 }}>Par défaut</span>}
                    </p>
                    <p className="momo-card__meta">{account.number}{account.holder ? ` — ${account.holder}` : ''}</p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="small muted">Aucun compte enregistré. Ajoutez-en un dans Paramètres pour qu’il apparaisse sur vos documents.</p>
        )}
      </div>

      {(doc.terms || doc.notes) && (
        <div className="detail-parties">
          {doc.terms && (
            <div>
              <p className="party__label">Conditions de règlement</p>
              <p className="small">{doc.terms}</p>
            </div>
          )}
          {doc.notes && (
            <div>
              <p className="party__label">Notes</p>
              <p className="small">{doc.notes}</p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
