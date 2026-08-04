// Gestion des clients (CL-1 à CL-5).

import { useMemo, useState } from 'react';
import {
  Card, Button, SearchInput, EmptyState, Modal, Field, Input, Textarea, StatusBadge,
} from '../components/Bits.jsx';
import { IconPlus, IconEdit, IconTrash, IconUsers, IconClock } from '../components/Icons.jsx';
import { formatRelative, formatDateShort } from '../lib/format.js';
import { computeTotals, formatXOF } from '../lib/money.js';
import { newClient, ACTION_LABELS } from '../lib/storage.js';
import { clientDocuments } from '../lib/actions.js';
import { filterClients } from '../lib/selectors.js';

// --- Formulaire (CL-1, CL-2) -------------------------------------------------

export function ClientFormModal({ client, onSave, onClose }) {
  const [draft, setDraft] = useState(() => client || newClient());
  const [error, setError] = useState('');

  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));
  const isEdit = Boolean(client);

  const submit = () => {
    if (!draft.name.trim()) {
      setError('Le nom du client est obligatoire.');
      return;
    }
    onSave({ ...draft, name: draft.name.trim() });
  };

  return (
    <Modal
      title={isEdit ? 'Modifier le client' : 'Nouveau client'}
      subtitle={isEdit ? draft.name : 'Renseignez au minimum le nom.'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" onClick={submit}>{isEdit ? 'Enregistrer' : 'Créer le client'}</Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Nom du client *" error={error} htmlFor="client-name" span>
          <Input id="client-name" value={draft.name} onChange={set('name')} invalid={Boolean(error)} placeholder="Boulangerie La Palme" autoFocus />
        </Field>
        <Field label="Personne de contact" htmlFor="client-contact">
          <Input id="client-contact" value={draft.contactName} onChange={set('contactName')} placeholder="Afi Mensah" />
        </Field>
        <Field label="Téléphone" hint="Utilisé pour le partage WhatsApp" htmlFor="client-phone">
          <Input id="client-phone" value={draft.phone} onChange={set('phone')} placeholder="+228 91 22 33 44" />
        </Field>
        <Field label="E-mail" htmlFor="client-email">
          <Input id="client-email" type="email" value={draft.email} onChange={set('email')} placeholder="contact@exemple.tg" />
        </Field>
        <Field label="Identifiant fiscal" htmlFor="client-tax">
          <Input id="client-tax" value={draft.taxId} onChange={set('taxId')} />
        </Field>
        <Field label="Adresse" htmlFor="client-address" span>
          <Input id="client-address" value={draft.address} onChange={set('address')} placeholder="15 avenue de la Libération" />
        </Field>
        <Field label="Ville" htmlFor="client-city">
          <Input id="client-city" value={draft.city} onChange={set('city')} placeholder="Lomé" />
        </Field>
        <Field label="Pays" htmlFor="client-country">
          <Input id="client-country" value={draft.country} onChange={set('country')} />
        </Field>
        <Field label="Notes" htmlFor="client-notes" span>
          <Textarea id="client-notes" value={draft.notes} onChange={set('notes')} placeholder="Conditions particulières, préférences de paiement…" />
        </Field>
      </div>
    </Modal>
  );
}

// --- Fiche client (CL-5) -----------------------------------------------------

export function ClientDetailModal({ db, client, onClose, onEdit, onOpenDocument }) {
  const { quotes, invoices } = clientDocuments(db, client.id);
  const history = db.history.filter((h) => h.entityId === client.id);

  const documents = [
    ...quotes.map((d) => ({ ...d, kind: 'devis' })),
    ...invoices.map((d) => ({ ...d, kind: 'facture' })),
  ].sort((a, b) => String(b.issueDate).localeCompare(String(a.issueDate)));

  const billed = invoices
    .filter((i) => i.status === 'payee')
    .reduce((sum, i) => sum + computeTotals(i).total, 0);

  return (
    <Modal
      title={client.name}
      subtitle={[client.contactName, client.city].filter(Boolean).join(' • ')}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Fermer</Button>
          <Button variant="primary" icon={<IconEdit />} onClick={() => onEdit(client)}>Modifier</Button>
        </>
      }
    >
      <div className="detail-parties">
        <div>
          <p className="party__label">Coordonnées</p>
          {client.phone && <p className="party__line">{client.phone}</p>}
          {client.email && <p className="party__line">{client.email}</p>}
          {client.address && <p className="party__line">{client.address}</p>}
          {(client.city || client.country) && (
            <p className="party__line">{[client.city, client.country].filter(Boolean).join(', ')}</p>
          )}
          {client.taxId && <p className="party__line">NIF {client.taxId}</p>}
        </div>
        <div>
          <p className="party__label">Encaissé</p>
          <p className="detail-number" style={{ fontSize: 'var(--text-xl)' }}>{formatXOF(billed)}</p>
          <p className="party__line">{quotes.length} devis • {invoices.length} facture{invoices.length > 1 ? 's' : ''}</p>
        </div>
      </div>

      {client.notes && (
        <div>
          <p className="party__label">Notes</p>
          <p className="small">{client.notes}</p>
        </div>
      )}

      <div>
        <p className="party__label">Documents</p>
        {documents.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Numéro</th>
                  <th>Date</th>
                  <th className="num">Montant</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc.id} className="is-clickable" onClick={() => onOpenDocument(doc.kind, doc.id)}>
                    <td>{doc.kind === 'devis' ? 'Devis' : 'Facture'}</td>
                    <td className="strong">{doc.number}</td>
                    <td>{formatDateShort(doc.issueDate)}</td>
                    <td className="num strong">{formatXOF(computeTotals(doc).total)}</td>
                    <td><StatusBadge status={doc.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="small muted">Aucun devis ni facture pour ce client.</p>
        )}
      </div>

      <div>
        <p className="party__label">Historique</p>
        {history.length ? (
          <div className="timeline">
            {history.slice(0, 12).map((item) => (
              <div className="timeline__item" key={item.id}>
                <span className="timeline__dot" style={{ background: 'var(--color-neutral-bg)', color: 'var(--color-neutral-fg)' }}>
                  <IconClock size={14} />
                </span>
                <div>
                  <p className="timeline__label">{ACTION_LABELS[item.action] || item.action}</p>
                  <p className="timeline__meta">{formatRelative(item.at)}{item.detail ? ` • ${item.detail}` : ''}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="small muted">Aucune action enregistrée.</p>
        )}
      </div>
    </Modal>
  );
}

// --- Écran -------------------------------------------------------------------

export default function ClientsScreen({ db, onNew, onEdit, onDelete, onOpen }) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => filterClients(db.clients, query), [db.clients, query]);

  return (
    <div className="stack">
      <Card flush>
        <div style={{ padding: 'var(--space-4)', borderBottom: '1px solid var(--color-line)' }}>
          <div className="row">
            <SearchInput value={query} onChange={setQuery} placeholder="Rechercher un client (nom, contact, téléphone, e-mail, ville)…" />
            <Button variant="primary" icon={<IconPlus />} onClick={onNew}>Nouveau client</Button>
          </div>
        </div>

        {results.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Contact</th>
                  <th>Téléphone</th>
                  <th>Ville</th>
                  <th className="num">Documents</th>
                  <th className="actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {results.map((client) => {
                  const { quotes, invoices } = clientDocuments(db, client.id);
                  return (
                    <tr key={client.id} className="is-clickable" onClick={() => onOpen(client)}>
                      <td className="strong">{client.name}</td>
                      <td>{client.contactName || <span className="muted">—</span>}</td>
                      <td>{client.phone || <span className="muted">—</span>}</td>
                      <td>{client.city || <span className="muted">—</span>}</td>
                      <td className="num">{quotes.length + invoices.length}</td>
                      <td className="actions" onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" variant="ghost" icon={<IconEdit />} onClick={() => onEdit(client)} aria-label={`Modifier ${client.name}`} title="Modifier" />
                        <Button size="sm" variant="ghost" icon={<IconTrash />} onClick={() => onDelete(client)} aria-label={`Supprimer ${client.name}`} title="Supprimer" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<IconUsers />}
            title={query ? 'Aucun client trouvé' : 'Aucun client'}
            text={query ? `Aucun résultat pour « ${query} ».` : 'Ajoutez vos clients pour établir des devis et des factures à leur nom.'}
            action={query ? <Button onClick={() => setQuery('')}>Effacer la recherche</Button> : <Button variant="primary" icon={<IconPlus />} onClick={onNew}>Nouveau client</Button>}
          />
        )}
      </Card>
    </div>
  );
}
