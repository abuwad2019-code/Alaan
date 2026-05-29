import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DynamicFirebaseProvider } from './contexts/DynamicFirebaseContext';
import './index.css';

import { settingsService } from './services/SettingsService';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);

settingsService.init().then(() => {
  root.render(
    <React.StrictMode>
      <ErrorBoundary>
        <DynamicFirebaseProvider>
          <App />
        </DynamicFirebaseProvider>
      </ErrorBoundary>
    </React.StrictMode>
  );
}).catch(err => {
  console.error("Failed to initialize settings:", err);
  root.render(
    <React.StrictMode>
      <ErrorBoundary>
        <DynamicFirebaseProvider>
          <App />
        </DynamicFirebaseProvider>
      </ErrorBoundary>
    </React.StrictMode>
  );
});