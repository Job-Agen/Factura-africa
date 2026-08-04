// Liste des devis (DV) et des factures (FA) — un seul écran pour les deux types.

import { useMemo, useState } from 'react';
import { Card, Button, SearchInput, EmptyState, StatusBadge, Select } from '../components/Bits.jsx';
import {
  IconPlus, IconEdit, IconTrash, IconCopy, IconQuote, IconInvoice, IconConvert,
} from '../components/Icons.jsx';
import { formatDateShort } from '../lib/format.js';
import { computeTotals, formatXOF } from '../lib/money.js';
import { STATUS_LABELS, QUOTE_STATUSES, INVOICE_STATUSES } from '../lib/storage.js';
import { KIND, documentsOf } from '../lib/documents.js';
import { filterDocuments } from '../lib/selectors.js';

export default function DocumentsScreen({
  db, kind, onNew, onEdit, onOpen, onDuplicate, onDelete, onConvert, onStatusChange,
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('tous');

  const isQuote = kind === KIND.QUOTE;
  const statuses = isQuote ? QUOTE_STATUSES : INVOICE_STATUSES;
  const clientName = (id) => db.clients.find((c) => c.id === id)?.name || 'Client supprimé';

  const documents = documentsOf(db, kind);
  const results = useMemo(
    () => filterDocuments(documents, { query, status, clientName }).sort(
      (a, b) => String(b.issueDate).localeCompare(String(a.issueDate)),
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [documents, query, status, db.clients],
  );

  const totalValue = results.reduce((sum, doc) => sum + computeTotals(doc).total, 0);

  return (
    <div className="stack">
      <Card flush>
        <div style={{ padding: 'var(--space-4)', borderBottom: '1px solid var(--color-line)' }}>
          <div className="row">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder={isQuote ? 'Rechercher un devis (numéro, client)…' : 'Rechercher une facture (numéro, client)…'}
            />
            <Select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 'auto', minWidth: 150 }} aria-label="Filtrer par statut">
              <option value="tous">Tous les statuts</option>
              {statuses.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </Select>
            <Button variant="primary" icon={<IconPlus />} onClick={onNew}>
              {isQuote ? 'Nouveau devis' : 'Nouvelle facture'}
            </Button>
          </div>
          {results.length > 0 && (
            <p className="small muted" style={{ marginTop: 'var(--space-3)' }}>
              {results.length} document{results.length > 1 ? 's' : ''} • total {formatXOF(totalValue)}
            </p>
          )}
        </div>

        {results.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Numéro</th>
                  <th>Client</th>
                  <th>Émission</th>
                  <th>Échéance</th>
                  <th className="num">Montant</th>
                  <th>Statut</th>
                  <th className="actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {results.map((doc) => (
                  <tr key={doc.id} className="is-clickable" onClick={() => onOpen(kind, doc.id)}>
                    <td className="strong">{doc.number}</td>
                    <td>{clientName(doc.clientId)}</td>
                    <td>{formatDateShort(doc.issueDate)}</td>
                    <td>{formatDateShort(doc.dueDate)}</td>
                    <td className="num strong">{formatXOF(computeTotals(doc).total)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {/* FA-3 : statut modifiable directement depuis la liste */}
                      <Select
                        value={doc.status}
                        onChange={(e) => onStatusChange(kind, doc.id, e.target.value)}
                        aria-label={`Statut de ${doc.number}`}
                        style={{ width: 'auto', minWidth: 128, padding: '5px 8px', fontSize: 'var(--text-sm)' }}
                      >
                        {statuses.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                      </Select>
                    </td>
                    <td className="actions" onClick={(e) => e.stopPropagation()}>
                      {isQuote && (
                        <Button
                          size="sm" variant="ghost" icon={<IconConvert />}
                          onClick={() => onConvert(doc.id)}
                          title={doc.convertedInvoiceId ? 'Voir la facture liée' : 'Convertir en facture'}
                          aria-label={`Convertir ${doc.number} en facture`}
                        />
                      )}
                      <Button size="sm" variant="ghost" icon={<IconEdit />} onClick={() => onEdit(kind, doc.id)} title="Modifier" aria-label={`Modifier ${doc.number}`} />
                      <Button size="sm" variant="ghost" icon={<IconCopy />} onClick={() => onDuplicate(kind, doc.id)} title="Dupliquer" aria-label={`Dupliquer ${doc.number}`} />
                      <Button size="sm" variant="ghost" icon={<IconTrash />} onClick={() => onDelete(kind, doc.id)} title="Supprimer" aria-label={`Supprimer ${doc.number}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={isQuote ? <IconQuote /> : <IconInvoice />}
            title={query || status !== 'tous' ? 'Aucun résultat' : isQuote ? 'Aucun devis' : 'Aucune facture'}
            text={
              query || status !== 'tous'
                ? 'Modifiez la recherche ou le filtre de statut.'
                : isQuote
                  ? 'Créez un devis, puis convertissez-le en facture une fois accepté.'
                  : 'Créez une facture et partagez-la à votre client par WhatsApp.'
            }
            action={
              query || status !== 'tous'
                ? <Button onClick={() => { setQuery(''); setStatus('tous'); }}>Réinitialiser</Button>
                : <Button variant="primary" icon={<IconPlus />} onClick={onNew}>{isQuote ? 'Nouveau devis' : 'Nouvelle facture'}</Button>
            }
          />
        )}
      </Card>
    </div>
  );
}
