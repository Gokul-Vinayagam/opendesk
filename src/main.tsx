import { consumeLaunch } from './lib/launch';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import App from './app/App';
import './styles/index.css';
import './styles/tokens.css';
import './components/components.css';
import './features/files/files.css';
import './features/editor/editor.css';
import './features/settings/settings.css';
import './features/pdf/pdf.css';

const router = createBrowserRouter([{ path: '*', element: <App /> }], {
  basename: import.meta.env.BASE_URL.replace(/\/$/, ''),
  future: { v7_relativeSplatPath: true },
});
consumeLaunch((url) => void router.navigate(url));
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} future={{ v7_startTransition: true }} />
  </React.StrictMode>,
);
import './components/suite.css';
import './components/editors.css';
import './styles/graphite.css';
import './features/files/dashboard.css';
import './features/files/dashboard-layout.css';
import './styles/actions.css';
import './styles/imports.css';
