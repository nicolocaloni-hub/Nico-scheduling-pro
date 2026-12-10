
import React, { Component, ErrorInfo, ReactNode, Suspense, lazy } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const ScriptImport = lazy(() => import('./pages/ScriptImport').then(m => ({ default: m.ScriptImport })));
const StripboardView = lazy(() => import('./pages/Stripboard').then(m => ({ default: m.StripboardView })));
const CalendarPage = lazy(() => import('./pages/CalendarPage').then(m => ({ default: m.CalendarPage })));

const ScenesPage = lazy(() => import('./pages/ScenesPage').then(m => ({ default: m.ScenesPage })));
const CharactersPage = lazy(() => import('./pages/CharactersPage').then(m => ({ default: m.CharactersPage })));
const LocationsPage = lazy(() => import('./pages/LocationsPage').then(m => ({ default: m.LocationsPage })));
const PropsPage = lazy(() => import('./pages/PropsPage').then(m => ({ default: m.PropsPage })));
const ManualStripboardCreate = lazy(() => import('./pages/ManualStripboardCreate').then(m => ({ default: m.ManualStripboardCreate })));
const LandingPage = lazy(() => import('./pages/LandingPage').then(m => ({ default: m.LandingPage })));
const ODGPage = lazy(() => import('./pages/ODGPage').then(m => ({ default: m.ODGPage })));
const DoodPage = lazy(() => import('./pages/DoodPage').then(m => ({ default: m.DoodPage })));
const AccountPage = lazy(() => import('./pages/AccountPage').then(m => ({ default: m.AccountPage })));
import { AnalysisProvider } from './contexts/AnalysisContext';
import { DialogHost } from './components/DialogHost';

class ErrorBoundary extends Component<{children: ReactNode}, {hasError: boolean, error: Error | null}> {
  constructor(props: {children: ReactNode}) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-900 text-white p-4">
          <div className="bg-red-900/50 p-6 rounded-xl border border-red-500 max-w-lg w-full">
            <h2 className="text-xl font-bold mb-4">Qualcosa è andato storto</h2>
            <p className="text-sm text-red-200 mb-4">{this.state.error?.message}</p>
            <button 
              onClick={() => window.location.reload()} 
              className="bg-red-600 px-4 py-2 rounded font-bold hover:bg-red-500"
            >
              Ricarica App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <AnalysisProvider>
        <HashRouter>
          <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-gray-900" />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/projects" element={<Layout><Dashboard /></Layout>} />
            <Route path="/odg" element={<Layout><ODGPage /></Layout>} />
            
            <Route path="/script" element={<Layout><ScriptImport /></Layout>} />
            <Route path="/stripboard" element={<Layout><StripboardView /></Layout>} />
            <Route path="/stripboard/manual/create" element={<Layout><ManualStripboardCreate /></Layout>} />
            <Route path="/calendar" element={<Layout><CalendarPage /></Layout>} />
            <Route path="/dood" element={<Layout><DoodPage /></Layout>} />
            <Route path="/scenes" element={<Layout><ScenesPage /></Layout>} />
            <Route path="/characters" element={<Layout><CharactersPage /></Layout>} />
            <Route path="/locations" element={<Layout><LocationsPage /></Layout>} />
            <Route path="/props" element={<Layout><PropsPage /></Layout>} />
            <Route path="/account" element={<Layout><AccountPage /></Layout>} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
          </Suspense>
        </HashRouter>
        <DialogHost />
      </AnalysisProvider>
    </ErrorBoundary>
  );
};

export default App;
