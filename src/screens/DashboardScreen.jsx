// Tableau de bord (TB-1 à TB-4).

import { useMemo } from 'react';
import { Card, Stat, StatusBadge, EmptyState, Button } from '../components/Bits.jsx';
import {
  IconWallet, IconClock, IconQuote, IconUsers, IconPlus, IconInvoice,
  IconArrowRight, IconTrendUp,
} from '../components/Icons.jsx';
import { computeTotals, formatXOF } from '../lib/money.js';
import { formatRelative } from '../lib/format.js';
import { ACTION_LABELS, ENTITY_LABELS } from '../lib/storage.js';
import { KIND } from '../lib/documents.js';
import { computeStats } from '../lib/selectors.js';

const byCreatedDesc = (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''));

function DocumentPreviewList({ kind, documents, clientName, onOpen, onCreate }) {
  const isQuote = kind === KIND.QUOTE;
  if (!documents.length) {
    return (
      <EmptyState
        icon={isQuote ? <IconQuote /> : <IconInvoice />}
        title={isQuote ? 'Aucun devis' : 'Aucune facture'}
        text={isQuote ? 'Créez votre premier devis pour le retrouver ici.' : 'Créez votre première facture pour la retrouver ici.'}
        action={<Button variant="primary" icon={<IconPlus />} onClick={onCreate}>{isQuote ? 'Nouveau devis' : 'Nouvelle facture'}</Button>}
      />
    );
  }
  return (
    <div className="table-wrap">
      <table className="table table--compact">
        <thead>
          <tr>
            <th>Numéro</th>
            <th>Client</th>
            <th className="num">Montant</th>
            <th>Statut</th>
          </tr>
        </thead>
        <tbody>
          {documents.map((doc) => (
            <tr key={doc.id} className="is-clickable" onClick={() => onOpen(kind, doc.id)}>
              <td className="strong">{doc.number}</td>
              <td>{clientName(doc.clientId)}</td>
              <td className="num strong">{formatXOF(computeTotals(doc).total)}</td>
              <td><StatusBadge status={doc.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DashboardScreen({ db, onOpenDocument, onNavigate, onNewQuote, onNewInvoice, onNewClient }) {
  const stats = useMemo(() => computeStats(db), [db]);

  const clientName = (id) => db.clients.find((c) => c.id === id)?.name || 'Client supprimé';
  const recentQuotes = useMemo(() => [...db.quotes].sort(byCreatedDesc).slice(0, 5), [db.quotes]);
  const recentInvoices = useMemo(() => [...db.invoices].sort(byCreatedDesc).slice(0, 5), [db.invoices]);
  const recentActivity = useMemo(
    () => [...db.history].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 8),
    [db.history],
  );

  return (
    <div className="stack">
      {/* TB-2 */}
      <div className="stat-grid">
        <Stat
          label="Chiffre d'affaires encaissé"
          value={formatXOF(stats.revenue)}
          hint={`${stats.paidCount} facture${stats.paidCount > 1 ? 's' : ''} payée${stats.paidCount > 1 ? 's' : ''}`}
          icon={<IconTrendUp />}
          tone="primary"
        />
        <Stat
          label="En attente d'encaissement"
          value={formatXOF(stats.pending)}
          hint={`${stats.pendingCount} facture${stats.pendingCount > 1 ? 's' : ''} à recouvrer`}
          icon={<IconClock />}
          tone="warning"
        />
        <Stat
          label="Devis en cours"
          value={String(stats.openQuotes)}
          hint={`${formatXOF(stats.openQuotesValue)} potentiels`}
          icon={<IconQuote />}
          tone="info"
        />
        <Stat
          label="Clients"
          value={String(stats.clients)}
          hint="Portefeuille actif"
          icon={<IconUsers />}
          tone="neutral"
        />
      </div>

      {/* TB-4 */}
      <Card title="Actions rapides">
        <div className="quick-actions">
          <button type="button" className="quick-action" onClick={onNewQuote}>
            <span className="quick-action__icon"><IconQuote /></span>
            Nouveau devis
          </button>
          <button type="button" className="quick-action" onClick={onNewInvoice}>
            <span className="quick-action__icon"><IconInvoice /></span>
            Nouvelle facture
          </button>
          <button type="button" className="quick-action" onClick={onNewClient}>
            <span className="quick-action__icon"><IconUsers /></span>
            Nouveau client
          </button>
          <button type="button" className="quick-action" onClick={() => onNavigate('parametres')}>
            <span className="quick-action__icon"><IconWallet /></span>
            Comptes Mobile Money
          </button>
        </div>
      </Card>

      {/* TB-1 */}
      <div className="grid-2">
        <Card
          title="Devis récents"
          action={<Button size="sm" variant="ghost" icon={<IconArrowRight />} onClick={() => onNavigate('devis')}>Tout voir</Button>}
          flush
        >
          <DocumentPreviewList kind={KIND.QUOTE} documents={recentQuotes} clientName={clientName} onOpen={onOpenDocument} onCreate={onNewQuote} />
        </Card>

        <Card
          title="Factures récentes"
          action={<Button size="sm" variant="ghost" icon={<IconArrowRight />} onClick={() => onNavigate('factures')}>Tout voir</Button>}
          flush
        >
          <DocumentPreviewList kind={KIND.INVOICE} documents={recentInvoices} clientName={clientName} onOpen={onOpenDocument} onCreate={onNewInvoice} />
        </Card>
      </div>

      {/* TB-3 */}
      <Card
        title="Activités récentes"
        action={<Button size="sm" variant="ghost" icon={<IconArrowRight />} onClick={() => onNavigate('historique')}>Tout voir</Button>}
      >
        {recentActivity.length ? (
          <div className="timeline">
            {recentActivity.map((item) => (
              <div className="timeline__item" key={item.id}>
                <span className="timeline__dot" style={{ background: 'var(--color-primary-50)', color: 'var(--color-primary-600)' }}>
                  <IconClock size={15} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <p className="timeline__label">
                    {ACTION_LABELS[item.action] || item.action} — {item.label}
                  </p>
                  <p className="timeline__meta">
                    {ENTITY_LABELS[item.entity] || item.entity}
                    {item.detail ? ` • ${item.detail}` : ''} • {formatRelative(item.at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={<IconClock />} title="Aucune activité" text="Les actions réalisées dans l'application apparaîtront ici." />
        )}
      </Card>
    </div>
  );
}
