// Orchestrateur : état global, navigation et branchement des actions métier.

import { useCallback, useMemo, useState } from 'react';
import { Button, ConfirmDialog, Toasts } from './components/Bits.jsx';
import {
  IconDashboard, IconUsers, IconQuote, IconInvoice, IconHistory, IconSettings, IconPlus,
} from './components/Icons.jsx';

import DashboardScreen from './screens/DashboardScreen.jsx';
import ClientsScreen, { ClientFormModal, ClientDetailModal } from './screens/ClientsScreen.jsx';
import DocumentsScreen from './screens/DocumentsScreen.jsx';
import DocumentForm from './screens/DocumentForm.jsx';
import DocumentDetail from './screens/DocumentDetail.jsx';
import HistoryScreen from './screens/HistoryScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';

import { load, reset } from './lib/storage.js';
import { KIND, findDocument } from './lib/documents.js';
import {
  saveClient, deleteClient, canDeleteClient,
  saveDocument, deleteDocument, duplicateDocument, convertQuoteToInvoice, setDocumentStatus,
  saveCompany, saveMomoAccount, deleteMomoAccount, logDownload, logShare,
} from './lib/actions.js';
import { downloadDocumentPDF, documentPDFFile } from './lib/pdf.js';
import { shareDocument, ShareCancelled } from './lib/share.js';
import { uid } from './lib/format.js';

const ROUTES = [
  { id: 'tableau-de-bord', label: 'Tableau de bord', icon: IconDashboard, title: 'Tableau de bord', subtitle: 'Vue d’ensemble de votre activité' },
  { id: 'clients', label: 'Clients', icon: IconUsers, title: 'Clients', subtitle: 'Votre portefeuille client' },
  { id: 'devis', label: 'Devis', icon: IconQuote, title: 'Devis', subtitle: 'Propositions commerciales' },
  { id: 'factures', label: 'Factures', icon: IconInvoice, title: 'Factures', subtitle: 'Documents à encaisser' },
  { id: 'historique', label: 'Historique', icon: IconHistory, title: 'Historique', subtitle: 'Journal des actions' },
  { id: 'parametres', label: 'Paramètres', icon: IconSettings, title: 'Paramètres', subtitle: 'Entreprise et Mobile Money' },
];

export default function App() {
  const [db, setDb] = useState(load);
  const [route, setRoute] = useState('tableau-de-bord');
  const [modal, setModal] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [busy, setBusy] = useState(false);

  const notify = useCallback((message, tone) => {
    setToasts((list) => [...list, { id: uid('t'), message, tone }]);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const current = ROUTES.find((r) => r.id === route) || ROUTES[0];
  const counts = useMemo(() => ({
    clients: db.clients.length,
    devis: db.quotes.length,
    factures: db.invoices.length,
  }), [db]);

  // --- Clients ---------------------------------------------------------------

  const handleSaveClient = (client) => {
    const isNew = !db.clients.some((c) => c.id === client.id);
    setDb(saveClient(db, client));
    setModal(null);
    notify(isNew ? `Client « ${client.name} » créé.` : `Client « ${client.name} » mis à jour.`, 'success');
  };

  const askDeleteClient = (client) => {
    const check = canDeleteClient(db, client.id);
    setModal({
      type: 'confirm',
      title: check.ok ? 'Supprimer ce client ?' : 'Suppression impossible',
      message: check.ok
        ? `« ${client.name} » sera définitivement supprimé. Cette action est irréversible.`
        : check.reason,
      blocked: !check.ok,
      onConfirm: () => {
        setDb(deleteClient(db, client.id));
        setModal(null);
        notify(`Client « ${client.name} » supprimé.`);
      },
    });
  };

  // --- Devis et factures -----------------------------------------------------

  const openDocument = (kind, id) => setModal({ type: 'doc-detail', kind, id });

  const newDocument = (kind, defaultClientId) => {
    if (!db.clients.length) {
      notify('Créez d’abord un client pour établir un document.', 'error');
      setRoute('clients');
      return;
    }
    setModal({ type: 'doc-form', kind, document: null, defaultClientId });
  };

  const editDocument = (kind, id) =>
    setModal({ type: 'doc-form', kind, document: findDocument(db, kind, id) });

  const handleSaveDocument = (kind, doc) => {
    const isNew = !findDocument(db, kind, doc.id);
    const next = saveDocument(db, kind, doc);
    setDb(next);
    setModal(null);
    const saved = next[kind === KIND.QUOTE ? 'quotes' : 'invoices'].find((d) => d.id === doc.id);
    notify(
      isNew
        ? `${kind === KIND.QUOTE ? 'Devis' : 'Facture'} ${saved?.number} créé${kind === KIND.QUOTE ? '' : 'e'}.`
        : `${kind === KIND.QUOTE ? 'Devis' : 'Facture'} ${saved?.number} mis${kind === KIND.QUOTE ? '' : 'e'} à jour.`,
      'success',
    );
  };

  const handleDuplicate = (kind, id) => {
    const { db: next, id: copyId } = duplicateDocument(db, kind, id);
    setDb(next);
    if (!copyId) return;
    const copy = findDocument(next, kind, copyId);
    notify(`Copie créée : ${copy.number}.`, 'success');
    setModal({ type: 'doc-detail', kind, id: copyId });
  };

  const askDeleteDocument = (kind, id) => {
    const doc = findDocument(db, kind, id);
    if (!doc) return;
    setModal({
      type: 'confirm',
      title: `Supprimer ${kind === KIND.QUOTE ? 'le devis' : 'la facture'} ${doc.number} ?`,
      message: 'Ce document sera définitivement supprimé. Son numéro ne sera pas réattribué.',
      onConfirm: () => {
        setDb(deleteDocument(db, kind, id));
        setModal(null);
        notify(`${doc.number} supprimé${kind === KIND.QUOTE ? '' : 'e'}.`);
      },
    });
  };

  const handleConvert = (quoteId) => {
    const { db: next, invoiceId, alreadyConverted } = convertQuoteToInvoice(db, quoteId);
    if (!invoiceId) return;
    setDb(next);
    const invoice = findDocument(next, KIND.INVOICE, invoiceId);
    notify(
      alreadyConverted
        ? `Ce devis a déjà été converti — facture ${invoice.number}.`
        : `Facture ${invoice.number} créée à partir du devis.`,
      alreadyConverted ? undefined : 'success',
    );
    setModal({ type: 'doc-detail', kind: KIND.INVOICE, id: invoiceId });
  };

  const handleStatusChange = (kind, id, status) => {
    setDb(setDocumentStatus(db, kind, id, status));
  };

  // --- PDF et partage --------------------------------------------------------

  const context = (kind, doc) => ({
    kind,
    doc,
    client: db.clients.find((c) => c.id === doc.clientId) || null,
    company: db.company,
  });

  const handleDownload = async (kind, doc) => {
    setBusy(true);
    try {
      await downloadDocumentPDF(context(kind, doc));
      setDb(logDownload(db, kind, doc));
      notify(`PDF de ${doc.number} téléchargé.`, 'success');
    } catch (err) {
      notify(`Génération du PDF impossible : ${err?.message || err}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async (kind, doc) => {
    const ctx = context(kind, doc);
    setBusy(true);
    try {
      // Le PDF est joint quand le navigateur le permet ; sinon seul le message part.
      let file = null;
      try {
        file = await documentPDFFile(ctx);
      } catch {
        file = null;
      }

      const channel = await shareDocument(ctx, file);
      setDb(logShare(db, kind, doc, channel));
      notify(
        channel === 'WhatsApp'
          ? `${doc.number} partagé via WhatsApp.`
          : `${doc.number} partagé avec le PDF en pièce jointe.`,
        'success',
      );
    } catch (err) {
      if (err instanceof ShareCancelled) return; // annulation : rien à signaler
      notify(`Partage impossible : ${err?.message || err}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  // --- Paramètres ------------------------------------------------------------

  const handleResetData = () => {
    setModal({
      type: 'confirm',
      title: 'Réinitialiser les données ?',
      message: 'Vos clients, devis, factures et le journal seront effacés, puis le jeu de démonstration sera restauré.',
      confirmLabel: 'Réinitialiser',
      onConfirm: () => {
        setDb(reset());
        setModal(null);
        setRoute('tableau-de-bord');
        notify('Données réinitialisées.');
      },
    });
  };

  // --- Rendu -----------------------------------------------------------------

  const screen = () => {
    switch (route) {
      case 'clients':
        return (
          <ClientsScreen
            db={db}
            onNew={() => setModal({ type: 'client-form', client: null })}
            onEdit={(client) => setModal({ type: 'client-form', client })}
            onDelete={askDeleteClient}
            onOpen={(client) => setModal({ type: 'client-detail', client })}
          />
        );
      case 'devis':
      case 'factures': {
        const kind = route === 'devis' ? KIND.QUOTE : KIND.INVOICE;
        return (
          <DocumentsScreen
            db={db}
            kind={kind}
            onNew={() => newDocument(kind)}
            onEdit={editDocument}
            onOpen={openDocument}
            onDuplicate={handleDuplicate}
            onDelete={askDeleteDocument}
            onConvert={handleConvert}
            onStatusChange={handleStatusChange}
          />
        );
      }
      case 'historique':
        return <HistoryScreen db={db} />;
      case 'parametres':
        return (
          <SettingsScreen
            db={db}
            onSaveCompany={(company) => { setDb(saveCompany(db, company)); notify('Informations enregistrées.', 'success'); }}
            onSaveMomo={(account) => { setDb(saveMomoAccount(db, account)); notify('Compte Mobile Money enregistré.', 'success'); }}
            onDeleteMomo={(id) => { setDb(deleteMomoAccount(db, id)); notify('Compte Mobile Money supprimé.'); }}
            onResetData={handleResetData}
          />
        );
      default:
        return (
          <DashboardScreen
            db={db}
            onOpenDocument={openDocument}
            onNavigate={setRoute}
            onNewQuote={() => newDocument(KIND.QUOTE)}
            onNewInvoice={() => newDocument(KIND.INVOICE)}
            onNewClient={() => setModal({ type: 'client-form', client: null })}
          />
        );
    }
  };

  const headerAction = () => {
    if (route === 'clients') return <Button variant="primary" icon={<IconPlus />} onClick={() => setModal({ type: 'client-form', client: null })}>Nouveau client</Button>;
    if (route === 'devis') return <Button variant="primary" icon={<IconPlus />} onClick={() => newDocument(KIND.QUOTE)}>Nouveau devis</Button>;
    if (route === 'factures') return <Button variant="primary" icon={<IconPlus />} onClick={() => newDocument(KIND.INVOICE)}>Nouvelle facture</Button>;
    return null;
  };

  const detailDoc = modal?.type === 'doc-detail' ? findDocument(db, modal.kind, modal.id) : null;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand__mark">FA</span>
          <div>
            <p className="brand__name">Factura Africa</p>
            <p className="brand__tag">Devis · Factures · Mobile Money</p>
          </div>
        </div>

        <nav className="nav" aria-label="Navigation principale">
          {ROUTES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav__item${route === id ? ' nav__item--active' : ''}`}
              onClick={() => setRoute(id)}
              aria-current={route === id ? 'page' : undefined}
            >
              <Icon />
              {label}
              {counts[id] !== undefined && <span className="nav__count">{counts[id]}</span>}
            </button>
          ))}
        </nav>

        <p className="sidebar__footer">{db.company.name || 'Entreprise non configurée'}</p>
      </aside>

      <div className="main">
        <header className="header">
          <div>
            <h1 className="header__title">{current.title}</h1>
            <p className="header__subtitle">{current.subtitle}</p>
          </div>
          <div className="header__actions">{headerAction()}</div>
        </header>

        <main className="content">{screen()}</main>
      </div>

      <nav className="bottombar" aria-label="Navigation mobile">
        {ROUTES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`bottombar__item${route === id ? ' bottombar__item--active' : ''}`}
            onClick={() => setRoute(id)}
          >
            <Icon size={19} />
            {label}
          </button>
        ))}
      </nav>

      {modal?.type === 'client-form' && (
        <ClientFormModal
          client={modal.client}
          onSave={handleSaveClient}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.type === 'client-detail' && (
        <ClientDetailModal
          db={db}
          client={db.clients.find((c) => c.id === modal.client.id) || modal.client}
          onClose={() => setModal(null)}
          onEdit={(client) => setModal({ type: 'client-form', client })}
          onOpenDocument={openDocument}
        />
      )}

      {modal?.type === 'doc-form' && (
        <DocumentForm
          kind={modal.kind}
          document={modal.document}
          defaultClientId={modal.defaultClientId}
          clients={db.clients}
          onSave={(doc) => handleSaveDocument(modal.kind, doc)}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.type === 'doc-detail' && detailDoc && (
        <DocumentDetail
          db={db}
          kind={modal.kind}
          document={detailDoc}
          busy={busy}
          onClose={() => setModal(null)}
          onEdit={editDocument}
          onDuplicate={handleDuplicate}
          onConvert={handleConvert}
          onStatusChange={handleStatusChange}
          onDownload={handleDownload}
          onShare={handleShare}
        />
      )}

      {modal?.type === 'confirm' && (
        <ConfirmDialog
          title={modal.title}
          message={modal.message}
          confirmLabel={modal.confirmLabel}
          blocked={modal.blocked}
          onConfirm={modal.onConfirm}
          onClose={() => setModal(null)}
        />
      )}

      <Toasts items={toasts} onDismiss={dismissToast} />
    </div>
  );
}
