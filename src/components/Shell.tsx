import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Presentation,
  Table2,
  Repeat2,
  FilePenLine,
  ScanText,
  HardDrive,
  Menu,
  Settings2,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import Logo from './Logo';
import AppearanceButton from './AppearanceButton';
import { PanelLeft } from 'lucide-react';
export default function Shell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        navigate('/?search=1');
        window.setTimeout(() => document.getElementById('file-search')?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);
  return (
    <div className="app-shell" data-compact={compact}>
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="side-top">
          <Logo />
          <button
            className="icon-button mobile-close"
            aria-label="Close menu"
            title="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav aria-label="Primary navigation">
          <NavLink to="/" end onClick={() => setMenuOpen(false)}>
            <HardDrive size={18} /> All files
          </NavLink>
          <NavLink to="/starred" onClick={() => setMenuOpen(false)}>
            <Star size={18} /> Starred
          </NavLink>
          <NavLink to="/slides/" onClick={() => setMenuOpen(false)}>
            <Presentation size={18} /> Slides
          </NavLink>
          <NavLink to="/sheets/" onClick={() => setMenuOpen(false)}>
            <Table2 size={18} /> Sheets
          </NavLink>
          <NavLink to="/convert/" onClick={() => setMenuOpen(false)}>
            <Repeat2 size={18} /> Converter
          </NavLink>
          <NavLink to="/writer/" onClick={() => setMenuOpen(false)}>
            <FilePenLine size={18} /> Writer
          </NavLink>
          <NavLink to="/ocr" onClick={() => setMenuOpen(false)}>
            <ScanText size={18} /> OCR Studio
          </NavLink>
          <NavLink to="/settings" onClick={() => setMenuOpen(false)}>
            <Settings2 size={18} /> Settings
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-mark">
            <ShieldCheck size={19} />
            <div>
              <strong>Private by design</strong>
              <span>Files stay on this device</span>
            </div>
          </div>
          <div className="sidebar-foot">OPEN SOURCE · LOCAL FIRST</div>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <button
            className="icon-button menu-button"
            aria-label="Open menu"
            title="Open menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={21} />
          </button>
          <button
            className="icon-button navigation-toggle"
            aria-label="Toggle sidebar"
            title="Toggle sidebar"
            aria-pressed={compact}
            onClick={() => setCompact(!compact)}
          >
            <PanelLeft size={19} />
          </button>
          <div className="breadcrumbs">
            Workspace <span>/</span>{' '}
            <strong>
              {pathname.replace(/\/$/, '') === '/slides'
                ? 'Slides'
                : pathname.replace(/\/$/, '') === '/sheets'
                  ? 'Sheets'
                  : pathname.replace(/\/$/, '') === '/convert'
                    ? 'Converter'
                    : pathname.replace(/\/$/, '') === '/writer'
                      ? 'Writer'
                      : pathname.replace(/\/$/, '') === '/ocr'
                        ? 'OCR Studio'
                        : pathname === '/settings'
                          ? 'Settings'
                          : pathname === '/starred'
                            ? 'Starred'
                            : pathname.startsWith('/file/')
                              ? 'Document'
                              : 'All files'}
            </strong>
          </div>
          <AppearanceButton />
          <span className="topbar-badge">
            <span className="status-dot" /> Offline ready
          </span>
        </header>
        <main>{children}</main>
      </div>
      {menuOpen && (
        <button
          className="menu-overlay"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
    </div>
  );
}
