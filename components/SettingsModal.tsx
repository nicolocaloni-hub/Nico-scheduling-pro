import React, { useState, useEffect, useRef } from 'react';
import { confirmDialog } from '../services/dialogs';
import { Button } from './Button';
import { useTranslation } from '../services/i18n';
import { db } from '../services/store';

interface SettingsModalProps {
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const [darkMode, setDarkMode] = useState(false);
  const [language, setLanguage] = useState<'it' | 'en'>('it');
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const exportBackup = () => {
    const blob = new Blob([db.exportBackup()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nico-scheduling-pro-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg({ ok: true, text: 'Backup scaricato.' });
  };

  const importBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!await confirmDialog({ title: 'Ripristinare il backup?', message: 'Il ripristino sostituisce TUTTI i progetti presenti su questo dispositivo con quelli del backup.', confirmText: 'Ripristina', danger: true })) return;
    try {
      db.importBackup(await file.text());
      window.location.reload();
    } catch (err) {
      setBackupMsg({ ok: false, text: err instanceof Error ? err.message : 'Ripristino non riuscito.' });
    }
  };

  useEffect(() => {
    // Check local storage or system preference, default to dark
    const storedTheme = localStorage.getItem('smartset_theme');
    const isDark = storedTheme === 'dark'; // Default: light (Carta)
    setDarkMode(isDark);

    const storedLang = localStorage.getItem('smartset_lang') as 'it' | 'en';
    if (storedLang) setLanguage(storedLang);
  }, []);

  const toggleTheme = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    const theme = newMode ? 'dark' : 'light';
    localStorage.setItem('smartset_theme', theme);
    
    if (newMode) {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    }
    
    // Dispatch a custom event so other components can react if needed
    window.dispatchEvent(new Event('theme-change'));
  };

  const toggleLanguage = () => {
    const newLang = language === 'it' ? 'en' : 'it';
    setLanguage(newLang);
    localStorage.setItem('smartset_lang', newLang);
    // Dispatch event for language change (to be handled by i18n system later)
    window.dispatchEvent(new Event('language-change'));
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-gray-900/40" onClick={onClose}>
      <div 
        className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl w-full max-w-sm p-6 shadow-2xl transition-colors duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{t('settings_title')}</h3>
        
        <div className="space-y-4">
          {/* Theme Toggle */}
          <div className="flex items-center justify-between">
            <span className="text-gray-600 dark:text-gray-300">
              {darkMode ? t('dark_theme') : t('light_theme')}
            </span>
            <button 
              onClick={toggleTheme}
              className={`w-12 h-6 rounded-full p-1 transition-colors ${darkMode ? 'bg-primary-600' : 'bg-gray-300 dark:bg-gray-600'}`}
            >
              <div className={`w-4 h-4 rounded-full bg-white transition-transform ${darkMode ? 'translate-x-6' : ''}`}></div>
            </button>
          </div>

          {/* Language Toggle */}
          <div className="flex items-center justify-between">
            <span className="text-gray-600 dark:text-gray-300">
              {t('language_label')}: {language === 'it' ? 'Italiano' : 'English'}
            </span>
            <button 
              onClick={toggleLanguage}
              className={`w-12 h-6 rounded-full p-1 transition-colors ${language === 'en' ? 'bg-primary-600' : 'bg-gray-300 dark:bg-gray-600'}`}
            >
              <div className={`w-4 h-4 rounded-full bg-white transition-transform ${language === 'en' ? 'translate-x-6' : ''}`}></div>
            </button>
          </div>

          {/* Backup */}
          <div className="pt-4 border-t border-gray-200 dark:border-gray-700 space-y-2">
            <span className="block text-gray-600 dark:text-gray-300">Backup dati</span>
            <div className="flex gap-2">
              <button type="button" onClick={exportBackup}
                className="flex-1 py-2 rounded-lg text-sm font-semibold bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white hover:bg-gray-200 dark:hover:bg-gray-700">
                Esporta
              </button>
              <button type="button" onClick={() => fileInput.current?.click()}
                className="flex-1 py-2 rounded-lg text-sm font-semibold bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white hover:bg-gray-200 dark:hover:bg-gray-700">
                Ripristina
              </button>
              <input ref={fileInput} type="file" accept=".json,application/json" className="hidden" onChange={importBackup} />
            </div>
            {backupMsg && (
              <p role="status" className={`text-xs ${backupMsg.ok ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>{backupMsg.text}</p>
            )}
          </div>
        </div>

        <div className="mt-6">
          <Button onClick={onClose} className="w-full">{t('close')}</Button>
        </div>
      </div>
    </div>
  );
};
