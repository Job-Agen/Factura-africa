// Composants de base partagés par tous les écrans.

import { useEffect } from 'react';
import { IconClose, IconSearch, IconAlert } from './Icons.jsx';
import { STATUS_LABELS } from '../lib/storage.js';

export function Button({ variant = 'secondary', size, block, icon, children, ...props }) {
  const classes = ['btn', `btn--${variant}`];
  if (size === 'sm') classes.push('btn--sm');
  if (!children && icon) classes.push('btn--icon');
  if (block) classes.push('btn--block');
  return (
    <button type="button" className={classes.join(' ')} {...props}>
      {icon}
      {children}
    </button>
  );
}

export function Card({ title, subtitle, action, flush, children }) {
  return (
    <section className="card">
      {(title || action) && (
        <header className="card__header">
          <div>
            {title && <h2 className="card__title">{title}</h2>}
            {subtitle && <p className="card__subtitle">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={flush ? 'card__body card__body--flush' : 'card__body'}>{children}</div>
    </section>
  );
}

const STATUS_TONE = {
  brouillon: 'neutral',
  envoye: 'info',
  envoyee: 'info',
  accepte: 'success',
  payee: 'success',
  refuse: 'danger',
  en_attente: 'warning',
};

export function StatusBadge({ status }) {
  return (
    <span className={`badge badge--${STATUS_TONE[status] || 'neutral'}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function Field({ label, hint, error, htmlFor, children, span }) {
  return (
    <div className={span ? 'field col-span-2' : 'field'}>
      {label && <label className="field__label" htmlFor={htmlFor}>{label}</label>}
      {children}
      {error ? <span className="field__error">{error}</span> : hint ? <span className="field__hint">{hint}</span> : null}
    </div>
  );
}

export function Input({ invalid, ...props }) {
  return <input className={invalid ? 'input input--invalid' : 'input'} {...props} />;
}

export function Textarea(props) {
  return <textarea className="textarea" {...props} />;
}

export function Select({ children, ...props }) {
  return <select className="select" {...props}>{children}</select>;
}

export function SearchInput({ value, onChange, placeholder = 'Rechercher…', ...props }) {
  return (
    <div className="search">
      <span className="search__icon"><IconSearch /></span>
      <input
        type="search"
        className="input input--search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        {...props}
      />
    </div>
  );
}

export function Modal({ title, subtitle, size, onClose, footer, children }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const sizeClass = size === 'lg' ? ' modal--lg' : size === 'sm' ? ' modal--sm' : '';

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={`modal${sizeClass}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal__header">
          <div>
            <h2 className="modal__title">{title}</h2>
            {subtitle && <p className="modal__subtitle">{subtitle}</p>}
          </div>
          <Button variant="ghost" icon={<IconClose />} onClick={onClose} aria-label="Fermer" />
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__footer">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = 'Supprimer', danger = true, blocked, onConfirm, onClose }) {
  return (
    <Modal
      title={title}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{blocked ? 'Fermer' : 'Annuler'}</Button>
          {!blocked && (
            <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button>
          )}
        </>
      }
    >
      <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap', gap: 'var(--space-3)' }}>
        {blocked && <span style={{ color: 'var(--color-danger-fg)', flexShrink: 0, marginTop: 2 }}><IconAlert /></span>}
        <p className="small" style={{ color: 'var(--color-body)' }}>{message}</p>
      </div>
    </Modal>
  );
}

export function EmptyState({ icon, title, text, action }) {
  return (
    <div className="empty">
      {icon && <div className="empty__icon">{icon}</div>}
      <p className="empty__title">{title}</p>
      {text && <p className="empty__text">{text}</p>}
      {action}
    </div>
  );
}

export function Stat({ label, value, hint, icon, tone = 'primary' }) {
  const tones = {
    primary: { background: 'var(--color-primary-50)', color: 'var(--color-primary-600)' },
    warning: { background: 'var(--color-warning-bg)', color: 'var(--color-warning-fg)' },
    info: { background: 'var(--color-info-bg)', color: 'var(--color-info-fg)' },
    neutral: { background: 'var(--color-neutral-bg)', color: 'var(--color-neutral-fg)' },
  };
  return (
    <article className="stat">
      <div className="stat__top">
        <span className="stat__label">{label}</span>
        {icon && <span className="stat__icon" style={tones[tone]}>{icon}</span>}
      </div>
      <span className="stat__value">{value}</span>
      {hint && <span className="stat__hint">{hint}</span>}
    </article>
  );
}

export function Toasts({ items, onDismiss }) {
  useEffect(() => {
    if (!items.length) return undefined;
    const timers = items.map((t) => setTimeout(() => onDismiss(t.id), 4200));
    return () => timers.forEach(clearTimeout);
  }, [items, onDismiss]);

  if (!items.length) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast${t.tone ? ` toast--${t.tone}` : ''}`}>
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
