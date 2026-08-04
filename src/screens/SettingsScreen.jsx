// Paramètres : entreprise, logo (PDF-1) et comptes Mobile Money (MM-1, MM-2).

import { useRef, useState } from 'react';
import { Card, Button, Field, Input, Select, Modal, EmptyState } from '../components/Bits.jsx';
import { IconPlus, IconEdit, IconTrash, IconWallet } from '../components/Icons.jsx';
import { MOMO_OPERATORS, getOperator, operatorName } from '../lib/mobileMoney.js';
import { CURRENCY, CURRENCY_LABEL } from '../lib/money.js';
import { uid } from '../lib/format.js';

const MAX_LOGO_BYTES = 400 * 1024;

function MomoModal({ account, onSave, onClose }) {
  const [draft, setDraft] = useState(
    () => account || { id: uid('mm'), operator: 'orange', label: '', number: '', holder: '', isDefault: false },
  );
  const [error, setError] = useState('');
  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));

  const submit = () => {
    if (!String(draft.number).trim()) {
      setError('Le numéro du compte est obligatoire.');
      return;
    }
    onSave({ ...draft, number: String(draft.number).trim() });
  };

  return (
    <Modal
      title={account ? 'Modifier le compte Mobile Money' : 'Nouveau compte Mobile Money'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" onClick={submit}>Enregistrer</Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Opérateur" htmlFor="momo-op">
          <Select id="momo-op" value={draft.operator} onChange={set('operator')}>
            {MOMO_OPERATORS.map((op) => <option key={op.id} value={op.id}>{op.name}</option>)}
          </Select>
        </Field>
        <Field label="Numéro *" error={error} htmlFor="momo-number">
          <Input id="momo-number" value={draft.number} onChange={set('number')} placeholder="+228 90 12 34 56" invalid={Boolean(error)} autoFocus />
        </Field>
        <Field label="Titulaire" htmlFor="momo-holder">
          <Input id="momo-holder" value={draft.holder} onChange={set('holder')} placeholder="Nom figurant sur le compte" />
        </Field>
        <Field label="Libellé interne" hint="Ex. « Compte principal »" htmlFor="momo-label">
          <Input id="momo-label" value={draft.label} onChange={set('label')} />
        </Field>
        <Field span>
          <label className="row" style={{ gap: 'var(--space-2)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(draft.isDefault)}
              onChange={(e) => setDraft((d) => ({ ...d, isDefault: e.target.checked }))}
            />
            <span className="small">Compte par défaut — c’est celui qui alimente le QR Code et le message WhatsApp</span>
          </label>
        </Field>
      </div>
    </Modal>
  );
}

export default function SettingsScreen({ db, onSaveCompany, onSaveMomo, onDeleteMomo, onResetData }) {
  const [company, setCompany] = useState(db.company);
  const [saved, setSaved] = useState(false);
  const [momoModal, setMomoModal] = useState(null);
  const [logoError, setLogoError] = useState('');
  const fileInput = useRef(null);

  const set = (key) => (e) => {
    setCompany((c) => ({ ...c, [key]: e.target.value }));
    setSaved(false);
  };

  const onLogoPicked = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setLogoError('');
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError('Image trop lourde (400 Ko maximum).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCompany((c) => ({ ...c, logo: String(reader.result) }));
      setSaved(false);
    };
    reader.onerror = () => setLogoError('Lecture du fichier impossible.');
    reader.readAsDataURL(file);
  };

  const submit = () => {
    onSaveCompany(company);
    setSaved(true);
  };

  return (
    <div className="stack">
      <Card
        title="Informations de l’entreprise"
        subtitle="Ces informations figurent en en-tête de vos devis et factures."
        action={<Button variant="primary" onClick={submit}>{saved ? 'Enregistré' : 'Enregistrer'}</Button>}
      >
        <div className="stack">
          <div className="row" style={{ alignItems: 'flex-start' }}>
            {company.logo
              ? <img src={company.logo} alt="Logo de l’entreprise" className="logo-preview" />
              : <div className="logo-preview" style={{ display: 'grid', placeItems: 'center', color: 'var(--color-subtle)' }}>—</div>}
            <div>
              <p className="field__label">Logo</p>
              <p className="field__hint" style={{ marginBottom: 'var(--space-2)' }}>
                PNG ou JPEG, 400 Ko maximum. Sans logo, un monogramme est utilisé sur le PDF.
              </p>
              <div className="row" style={{ gap: 'var(--space-2)' }}>
                <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={onLogoPicked} style={{ display: 'none' }} />
                <Button size="sm" onClick={() => fileInput.current?.click()}>Choisir une image</Button>
                {company.logo && (
                  <Button size="sm" variant="ghost" onClick={() => { setCompany((c) => ({ ...c, logo: null })); setSaved(false); }}>
                    Retirer
                  </Button>
                )}
              </div>
              {logoError && <p className="field__error" style={{ marginTop: 'var(--space-2)' }}>{logoError}</p>}
            </div>
          </div>

          <div className="form-grid">
            <Field label="Raison sociale" htmlFor="co-name" span>
              <Input id="co-name" value={company.name} onChange={set('name')} placeholder="Kodjo Digital Services" />
            </Field>
            <Field label="Forme juridique" htmlFor="co-form">
              <Input id="co-form" value={company.legalForm} onChange={set('legalForm')} placeholder="SARL U" />
            </Field>
            <Field label="Identifiant fiscal" htmlFor="co-tax">
              <Input id="co-tax" value={company.taxId} onChange={set('taxId')} />
            </Field>
            <Field label="Téléphone" htmlFor="co-phone">
              <Input id="co-phone" value={company.phone} onChange={set('phone')} />
            </Field>
            <Field label="E-mail" htmlFor="co-email">
              <Input id="co-email" type="email" value={company.email} onChange={set('email')} />
            </Field>
            <Field label="Adresse" htmlFor="co-address" span>
              <Input id="co-address" value={company.address} onChange={set('address')} />
            </Field>
            <Field label="Ville" htmlFor="co-city">
              <Input id="co-city" value={company.city} onChange={set('city')} />
            </Field>
            <Field label="Pays" htmlFor="co-country">
              <Input id="co-country" value={company.country} onChange={set('country')} />
            </Field>
            <Field label="Site web" htmlFor="co-web">
              <Input id="co-web" value={company.website} onChange={set('website')} />
            </Field>
            <Field label="Devise" hint="Seule devise prise en charge par le MVP">
              <Input value={`${CURRENCY} — ${CURRENCY_LABEL}`} disabled readOnly />
            </Field>
          </div>
        </div>
      </Card>

      {/* MM-1, MM-2 */}
      <Card
        title="Comptes Mobile Money"
        subtitle="Orange Money, MTN Mobile Money, Moov Money et Airtel Money. Autant de comptes que nécessaire."
        action={<Button variant="primary" icon={<IconPlus />} onClick={() => setMomoModal({ account: null })}>Ajouter un compte</Button>}
      >
        {db.company.momoAccounts.length ? (
          <div className="stack" style={{ gap: 'var(--space-2)' }}>
            {db.company.momoAccounts.map((account) => {
              const op = getOperator(account.operator);
              return (
                <div className="momo-card" key={account.id}>
                  <span className="momo-card__dot" style={{ background: op.color, color: op.textOn }}>
                    {op.short.slice(0, 3).toUpperCase()}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <p className="momo-card__name">
                      {operatorName(account.operator)}
                      {account.isDefault && <span className="badge badge--success" style={{ marginLeft: 8 }}>Par défaut</span>}
                    </p>
                    <p className="momo-card__meta">
                      {account.number}
                      {account.holder ? ` — ${account.holder}` : ''}
                      {account.label ? ` • ${account.label}` : ''}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" icon={<IconEdit />} onClick={() => setMomoModal({ account })} title="Modifier" aria-label={`Modifier ${operatorName(account.operator)}`} />
                  <Button size="sm" variant="ghost" icon={<IconTrash />} onClick={() => onDeleteMomo(account.id)} title="Supprimer" aria-label={`Supprimer ${operatorName(account.operator)}`} />
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<IconWallet />}
            title="Aucun compte Mobile Money"
            text="Ajoutez au moins un compte : il apparaîtra sur vos PDF, dans le QR Code et dans le message WhatsApp."
            action={<Button variant="primary" icon={<IconPlus />} onClick={() => setMomoModal({ account: null })}>Ajouter un compte</Button>}
          />
        )}
      </Card>

      <Card title="Données" subtitle="Les données sont enregistrées dans ce navigateur.">
        <div className="row row--between">
          <p className="small muted" style={{ maxWidth: 520 }}>
            Réinitialiser efface vos clients, devis, factures et le journal, puis restaure le jeu de démonstration.
          </p>
          <Button variant="danger" onClick={onResetData}>Réinitialiser les données</Button>
        </div>
      </Card>

      {momoModal && (
        <MomoModal
          account={momoModal.account}
          onClose={() => setMomoModal(null)}
          onSave={(account) => { onSaveMomo(account); setMomoModal(null); }}
        />
      )}
    </div>
  );
}
