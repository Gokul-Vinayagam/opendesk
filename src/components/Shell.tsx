import { usePreferences } from '../lib/store';
import { useWords } from '../lib/locale';
import { onIntent, studiosOnDemand } from '../app/intent';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Folders, HardDrive, Menu, Settings2, ShieldCheck, Star, X } from 'lucide-react';
import { studios, studioKeys } from './studios';
import Logo from './Logo';
import AppearanceButton from './AppearanceButton';
import { PanelLeft } from 'lucide-react';
export default function Shell({ children }: { children: ReactNode }) {
  const t = useWords(),
    locale = usePreferences((s) => s.locale);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const tools = pathname === '/' && new URLSearchParams(search).has('tools');
  const studio = studioKeys.find((key) => pathname.startsWith('/' + key));
  useEffect(() => {
    if (menuOpen) close.current?.focus();
  }, [menuOpen]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        trigger.current?.focus();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setMenuOpen(false);
        navigate('/?search=1');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, menuOpen]);
  return (
    <div className="app-shell" data-compact={compact} data-language={locale}>
      <button
        className="skip-content"
        lang={locale}
        onClick={() => document.getElementById('workspace-main')?.focus()}
      >
        {t('Skip to content')}
      </button>
      <aside id="workspace-menu" className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="side-top">
          <Logo />
          <button
            ref={close}
            className="icon-button mobile-close"
            aria-label={t('Close menu')}
            title={t('Close menu')}
            onClick={() => setMenuOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="nav-caption">{t('WORKSPACE')}</div>
        <nav lang={locale} aria-label="Primary navigation">
          <NavLink to="/" end onClick={() => setMenuOpen(false)}>
            <HardDrive size={18} /> {t('All files')}
          </NavLink>
          <NavLink
            {...onIntent(() => import('../features/collections/Collections'))}
            to="/collections/"
            onClick={() => setMenuOpen(false)}
          >
            <Folders size={18} /> {t('Collections')}
          </NavLink>
          <NavLink
            {...onIntent(() => import('../features/files/Home'))}
            to="/starred"
            onClick={() => setMenuOpen(false)}
          >
            <Star size={18} /> {t('Starred')}
          </NavLink>
          <div className="nav-caption">{t('APPS')}</div>
          {studioKeys.map((key) => {
            const [title, , Icon] = studios[key];
            return (
              <NavLink
                key={key}
                {...onIntent(studiosOnDemand[key])}
                to={'/' + key + '/'}
                onClick={() => setMenuOpen(false)}
              >
                <Icon size={18} />
                {t(title)}
              </NavLink>
            );
          })}
          <NavLink
            {...onIntent(() => import('../features/settings/Settings'))}
            to="/settings"
            onClick={() => setMenuOpen(false)}
          >
            <Settings2 size={18} /> {t('Settings')}
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-mark">
            <ShieldCheck size={19} />
            <div>
              <strong>Private by design</strong>
              <span>Local storage by default</span>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <button
            ref={trigger}
            aria-expanded={menuOpen}
            aria-controls="workspace-menu"
            className="icon-button menu-button"
            aria-label={t('Open menu')}
            title={t('Open menu')}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={21} />
          </button>
          <button
            className="icon-button navigation-toggle"
            aria-label={t('Toggle sidebar')}
            title={t('Toggle sidebar')}
            aria-pressed={compact}
            onClick={() => setCompact(!compact)}
          >
            <PanelLeft size={19} />
          </button>
          <div className="breadcrumbs">
            {t('Workspace')} <span>/</span>{' '}
            <strong>
              {tools
                ? t('Workbench')
                : pathname.startsWith('/collections')
                  ? t('Collections')
                  : studio
                    ? studios[studio][0]
                    : pathname === '/settings'
                      ? t('Settings')
                      : pathname === '/starred'
                        ? t('Starred')
                        : pathname.startsWith('/file/')
                          ? 'Document'
                          : t('All files')}
            </strong>
          </div>
          <AppearanceButton />
          <span className="topbar-badge">
            <span className="status-dot" />{' '}
            <span className="device-label">{t('On this device')}</span>
          </span>
        </header>
        <main id="workspace-main" tabIndex={-1}>
          {children}
        </main>
      </div>
      {menuOpen && (
        <button
          className="menu-overlay"
          aria-label={t('Close menu')}
          onClick={() => setMenuOpen(false)}
        />
      )}
    </div>
  );
}
