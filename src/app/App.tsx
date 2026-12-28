import { lazy, Suspense, useEffect } from 'react';
import { Link, Route, Routes, useSearchParams } from 'react-router-dom';
import Shell from '../components/Shell';
import ErrorBoundary from '../components/ErrorBoundary';
import StoredFileRoute from '../components/StoredFileRoute';
import LegacyDocumentRoute from '../components/LegacyDocumentRoute';
import { usePreferences } from '../lib/store';
const SlidesStudio = lazy(() => import('../features/slides/SlidesStudio'));
const SheetsStudio = lazy(() => import('../features/sheets/SheetsStudio'));
const ConverterStudio = lazy(() => import('../features/converter/ConverterStudio'));
const WriterStudio = lazy(() => import('../features/writer/WriterStudio'));
const OcrStudio = lazy(() => import('../features/ocr/OcrStudio'));
const Workbench = lazy(() => import('../features/workbench/Workbench'));
const Home = lazy(() => import('../features/files/Home'));
const Document = lazy(() => import('../features/editor/Document'));
const Settings = lazy(() => import('../features/settings/Settings'));
const PdfLibrary = lazy(() => import('../features/pdf/PdfLibrary'));
const PdfStudio = lazy(() => import('../features/pdf/PdfStudio'));
export default function App() {
  const [params] = useSearchParams();
  const { theme, accent, hydrate } = usePreferences();
  useEffect(() => {
    void hydrate();
  }, [hydrate]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.accent = accent;
    const chrome = document.querySelector('meta[name="theme-color"]');
    chrome?.setAttribute(
      'content',
      { light: '#f5f5f3', dark: '#0e0e0e', amoled: '#000000', contrast: '#ffffff' }[theme],
    );
  }, [theme, accent]);
  return (
    <ErrorBoundary>
      <Shell>
        <Suspense
          fallback={
            <div className="content" role="status">
              Opening workspace…
            </div>
          }
        >
          <Routes>
            <Route path="/" element={params.has('tools') ? <Workbench /> : <Home />} />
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
