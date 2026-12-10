
import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { FolderOpen, FileText, Clapperboard, Users, MapPin, Package, Rows3, CalendarDays, ClipboardList, Settings, Grid3x3, UserRound, Cloud, CloudOff } from 'lucide-react';
import { getCloud, subscribeCloud } from '../services/cloudState';
import { useTranslation } from '../services/i18n';
import { SettingsModal } from './SettingsModal';

interface LayoutProps {
  children: React.ReactNode;
}

type NavKey = Parameters<ReturnType<typeof useTranslation>['t']>[0];

const NAV: { path: string; label: NavKey; short?: NavKey; icon: React.ElementType; mobile?: boolean }[] = [
  { path: '/projects', label: 'nav_projects', icon: FolderOpen, mobile: true },
  { path: '/script', label: 'nav_script', icon: FileText },
  { path: '/scenes', label: 'nav_scenes', icon: Clapperboard, mobile: true },
  { path: '/characters', label: 'nav_cast', icon: Users },
  { path: '/locations', label: 'nav_locations', icon: MapPin },
  { path: '/props', label: 'nav_props', icon: Package },
  { path: '/stripboard', label: 'nav_stripboard', short: 'nav_stripboard_short', icon: Rows3, mobile: true },
  { path: '/dood', label: 'nav_dood', icon: Grid3x3 },
  { path: '/calendar', label: 'nav_calendar', icon: CalendarDays, mobile: true },
  { path: '/odg', label: 'nav_odg', short: 'nav_odg_short', icon: ClipboardList, mobile: true },
];

/** Three stacked strips: the SmartSet stripboard mark. */
const Logo = () => (
  <span className="flex flex-col gap-[3px]" aria-hidden="true">
    <span className="block w-[26px] h-1.5 rounded-sm bg-blue-600" />
    <span className="block w-[26px] h-1.5 rounded-sm bg-[#F2C230]" />
    <span className="block w-[26px] h-1.5 rounded-sm bg-gray-900 dark:bg-gray-100" />
  </span>
);

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [showSettings, setShowSettings] = useState(false);
  const [cloud, setCloud] = useState(getCloud);
  React.useEffect(() => subscribeCloud(setCloud), []);

  // Apply theme on mount and listen for changes
  React.useEffect(() => {
    const applyTheme = () => {
      const storedTheme = localStorage.getItem('smartset_theme');
      const isDark = storedTheme === 'dark'; // Default: light (Carta)

      if (isDark) {
        document.documentElement.classList.add('dark');
        document.documentElement.classList.remove('light');
      } else {
        document.documentElement.classList.add('light');
        document.documentElement.classList.remove('dark');
      }
    };

    applyTheme();
    window.addEventListener('theme-change', applyTheme);
    return () => window.removeEventListener('theme-change', applyTheme);
  }, []);

  const sideItem = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 min-h-10 py-2 px-3 rounded-lg text-sm text-left leading-tight transition-colors ${
      isActive
        ? 'bg-blue-50 dark:bg-gray-800 text-gray-900 dark:text-white font-bold'
        : 'text-gray-600 dark:text-gray-400 font-medium hover:bg-gray-100 dark:hover:bg-gray-800/60 hover:text-gray-900 dark:hover:text-white'
    }`;

  return (
    <div className="min-h-screen bg-paper dark:bg-gray-950 text-gray-900 dark:text-gray-100 flex flex-col pb-16 md:pb-0 md:pl-[216px] transition-colors duration-300">
      {/* Desktop side nav */}
      <nav aria-label="Sezioni" className="hidden md:flex flex-col fixed left-0 top-0 h-full w-[216px] bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 z-50 px-3.5 py-5 gap-1">
        <button type="button" onClick={() => navigate('/')} className="flex items-center gap-2.5 px-2 pt-1 pb-5 text-left" title="SmartSet">
          <Logo />
          <span className="flex flex-col leading-tight">
            <span className="font-extrabold text-sm tracking-tight">Scheduling Pro</span>
            <span className="text-[11px] text-gray-500 dark:text-gray-400">SmartSet</span>
          </span>
        </button>
        {NAV.map(({ path, label, icon: Icon }) => (
          <NavLink key={path} to={path} className={sideItem}>
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
            {t(label)}
          </NavLink>
        ))}
        <div className="flex-1" />
        <NavLink to="/account" className={sideItem} title={cloud.error || undefined}>
          {cloud.status === 'guest' ? <UserRound size={18} strokeWidth={1.8} aria-hidden="true" />
            : cloud.status === 'error' ? <CloudOff size={18} strokeWidth={1.8} className="text-red-600" aria-hidden="true" />
            : <Cloud size={18} strokeWidth={1.8} className="text-blue-600" aria-hidden="true" />}
          <span className="truncate">{cloud.status === 'guest' ? 'Accedi' : cloud.email}</span>
        </NavLink>
        <button type="button" onClick={() => setShowSettings(true)} className={sideItem({ isActive: false })}>
          <Settings size={18} strokeWidth={1.8} aria-hidden="true" />
          {t('nav_settings')}
        </button>
      </nav>

      <main className="flex-1 w-full max-w-7xl mx-auto p-4 md:p-8 relative">
        {children}
      </main>

      {/* Mobile bottom nav */}
      <nav aria-label="Sezioni" className="md:hidden fixed bottom-0 left-0 w-full bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 z-50 pb-safe">
        <div className="grid grid-cols-5 h-16">
          {NAV.filter(n => n.mobile).map(({ path, label, short, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[11px] ${isActive ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-gray-500 dark:text-gray-400 font-medium'}`
              }
            >
              <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
              {t(short ?? label)}
            </NavLink>
          ))}
        </div>
      </nav>

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </div>
  );
};
