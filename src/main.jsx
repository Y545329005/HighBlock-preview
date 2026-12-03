import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { LanguageProvider } from './i18n';
import { initTheme } from './theme';
import './styles.css';
import './admin/admin.css';

// 渲染前应用持久化主题，避免首帧闪肤
initTheme();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </StrictMode>
);
