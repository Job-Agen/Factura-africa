import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Les tokens sont importés avant l'application : les modules qui les relisent
// (lib/theme.js, et donc le PDF et le QR) trouvent ainsi des valeurs appliquées.
import './styles/tokens.css';
import './styles/app.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
