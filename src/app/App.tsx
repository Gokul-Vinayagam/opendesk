import { editors, studiosOnDemand } from './intent';
import { lazy, Suspense, useEffect } from 'react';
import { Link, Route, Routes, useSearchParams, useLocation } from 'react-router-dom';
import Shell from '../components/Shell';
import ErrorBoundary from '../components/ErrorBoundary';
import StoredFileRoute from '../components/StoredFileRoute';
import LegacyDocumentRoute from '../components/LegacyDocumentRoute';
import { usePreferences } from '../lib/store';
const SlidesStudio = lazy(studiosOnDemand.slides);
const SheetsStudio = lazy(studiosOnDemand.sheets);
const ConverterStudio = lazy(studiosOnDemand.convert);
const WriterStudio = lazy(studiosOnDemand.writer);
const OcrStudio = lazy(studiosOnDemand.ocr);
const Collections = lazy(() => import('../features/collections/Collections'));
const Workbench = lazy(() => import('../features/workbench/Workbench'));
const Home = lazy(() => import('../features/files/Home'));
const Document = lazy(() => import('../features/editor/Document'));
const Settings = lazy(() => import('../features/settings/Settings'));
const PdfLibrary = lazy(studiosOnDemand.pdf);
const PdfStudio = lazy(editors.pdf);
export default function App() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const { theme, accent, hydrate, locale } = usePreferences();
  useEffect(() => {
    void hydrate();
  }, [hydrate]);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.accent = accent;
    const chrome = document.querySelector('meta[name="theme-color"]');
    chrome?.setAttribute(
      'content',
      { light: '#f5f5f3', dark: '#0e0e0e', amoled: '#000000', contrast: '#ffffff' }[theme],
    );
  }, [theme, accent, locale]);
  return (
    <ErrorBoundary>
      <Shell>
        <Suspense
          key={
            pathname +
            String(params.has('tools')) +
            String(!pathname.startsWith('/ocr') && params.has('id'))
          }
          fallback={
            <div className="content opening-workspace" role="status">
              Opening workspace…
            </div>
          }
        >
          <Routes>
            <Route path="/" element={params.has('tools') ? <Workbench /> : <Home />} />
            <Route path="/collections" element={<Collections />} />
            <Route path="/starred" element={<Home starredOnly />} />
            <Route path="/slides" element={<SlidesStudio />} />
            <Route path="/sheets" element={<SheetsStudio />} />
            <Route path="/convert" element={<ConverterStudio />} />
            <Route path="/writer" element={<WriterStudio />} />
            <Route path="/ocr" element={<OcrStudio />} />
            <Route path="/settings" element={<Settings />} />
            <Route
              path="/file"
              element={
                <StoredFileRoute>
                  {(file) => <Document key={file.id} initialFile={file} />}
                </StoredFileRoute>
              }
            />
            <Route path="/file/:id" element={<LegacyDocumentRoute kind="file" />} />
            <Route
              path="/pdf"
              element={
                !params.has('id') ? (
                  <PdfLibrary />
                ) : (
                  <StoredFileRoute>
                    {(file) => <PdfStudio key={file.id} initialFile={file} />}
                  </StoredFileRoute>
                )
              }
            />
            <Route path="/pdf/:id" element={<LegacyDocumentRoute kind="pdf" />} />
            <Route
              path="*"
              element={
                <div className="content">
                  <h1>Page not found</h1>
                  <Link to="/">Back to files</Link>
                </div>
              }
            />
          </Routes>
        </Suspense>
      </Shell>
    </ErrorBoundary>
  );
}
