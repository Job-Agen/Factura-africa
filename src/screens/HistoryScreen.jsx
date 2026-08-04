// Journal des actions (HI-1, HI-2).

import { useMemo, useState } from 'react';
import { Card, EmptyState, Button } from '../components/Bits.jsx';
import { IconHistory, IconClock } from '../components/Icons.jsx';
import { formatDateTime, formatRelative } from '../lib/format.js';
import { ACTION_LABELS, ENTITY_LABELS } from '../lib/storage.js';
import { filterHistory } from '../lib/selectors.js';

const ACTION_TONE = {
  creation: { background: 'var(--color-success-bg)', color: 'var(--color-success-fg)' },
  modification: { background: 'var(--color-info-bg)', color: 'var(--color-info-fg)' },
  suppression: { background: 'var(--color-danger-bg)', color: 'var(--color-danger-fg)' },
  telechargement: { background: 'var(--color-neutral-bg)', color: 'var(--color-neutral-fg)' },
  partage: { background: 'var(--color-primary-50)', color: 'var(--color-primary-600)' },
  duplication: { background: 'var(--color-neutral-bg)', color: 'var(--color-neutral-fg)' },
  conversion: { background: 'var(--color-warning-bg)', color: 'var(--color-warning-fg)' },
  changement_statut: { background: 'var(--color-warning-bg)', color: 'var(--color-warning-fg)' },
};

export default function HistoryScreen({ db }) {
  const [action, setAction] = useState('toutes');
  const [entity, setEntity] = useState('toutes');

  const entries = useMemo(
    () => filterHistory(db.history, { action, entity })
      .slice()
      .sort((a, b) => String(b.at).localeCompare(String(a.at))),
    [db.history, action, entity],
  );

  return (
    <Card
      title="Journal des actions"
      subtitle={`${entries.length} entrée${entries.length > 1 ? 's' : ''}`}
    >
      <div className="stack" style={{ gap: 'var(--space-3)' }}>
        <div>
          <p className="party__label">Type d’action</p>
          <div className="chip-row">
            <button type="button" className={`chip${action === 'toutes' ? ' chip--active' : ''}`} onClick={() => setAction('toutes')}>Toutes</button>
            {Object.entries(ACTION_LABELS).map(([key, label]) => (
              <button key={key} type="button" className={`chip${action === key ? ' chip--active' : ''}`} onClick={() => setAction(key)}>{label}</button>
            ))}
          </div>
        </div>

        <div>
          <p className="party__label">Type d’élément</p>
          <div className="chip-row">
            <button type="button" className={`chip${entity === 'toutes' ? ' chip--active' : ''}`} onClick={() => setEntity('toutes')}>Tous</button>
            {Object.entries(ENTITY_LABELS).map(([key, label]) => (
              <button key={key} type="button" className={`chip${entity === key ? ' chip--active' : ''}`} onClick={() => setEntity(key)}>{label}</button>
            ))}
          </div>
        </div>

        {entries.length ? (
          <div className="timeline">
            {entries.map((item) => (
              <div className="timeline__item" key={item.id}>
                <span className="timeline__dot" style={ACTION_TONE[item.action] || ACTION_TONE.modification}>
                  <IconClock size={15} />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p className="timeline__label">
                    {ACTION_LABELS[item.action] || item.action} — {item.label}
                  </p>
                  <p className="timeline__meta">
                    {ENTITY_LABELS[item.entity] || item.entity}
                    {item.detail ? ` • ${item.detail}` : ''} • {formatDateTime(item.at)} ({formatRelative(item.at)})
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<IconHistory />}
            title="Aucune entrée"
            text="Aucune action ne correspond à ces filtres."
            action={<Button onClick={() => { setAction('toutes'); setEntity('toutes'); }}>Réinitialiser</Button>}
          />
        )}
      </div>
    </Card>
  );
}
