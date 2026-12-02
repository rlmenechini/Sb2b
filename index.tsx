import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { TenantProvider, useTenant } from './src/contexts/TenantContext';

const TenantBootstrap: React.FC = () => {
  const { isLoadingTenant, tenantError, refreshTenant } = useTenant();

  if (isLoadingTenant) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-4">
        <div className="w-10 h-10 border-4 border-slate-200 border-t-[#002b5c] rounded-full animate-spin" />
        <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
          Carregando ambiente...
        </p>
      </div>
    );
  }

  if (tenantError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm space-y-4">
          <h1 className="text-lg font-black text-slate-900">Ambiente indisponível</h1>
          <p className="text-sm text-slate-500">{tenantError}</p>
          <button
            onClick={() => refreshTenant()}
            className="px-5 py-2.5 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider hover:bg-[#001f42] transition-colors"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  return <App />;
};

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <TenantProvider>
      <TenantBootstrap />
    </TenantProvider>
  </React.StrictMode>
);
