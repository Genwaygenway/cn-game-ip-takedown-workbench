import React, { useState } from 'react';
import {
  Award,
  FileText,
  FolderKanban,
  Globe,
  Languages,
  LayoutDashboard,
  Radar,
  Scale,
  Settings,
} from 'lucide-react';
import { SUPPORTED_LOCALES, useI18n, type Locale, type TranslationKeys } from './i18n';
import { AssetsPage } from './pages/AssetsPage';
import { CasesPage } from './pages/CasesPage';
import { CatalogPage } from './pages/CatalogPage';
import { ComplaintDetailPage } from './pages/ComplaintDetailPage';
import { DiscoveryPage } from './pages/DiscoveryPage';
import { SettingsPage } from './pages/SettingsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { WorkbenchPage } from './pages/WorkbenchPage';

type NavTab = 'workbench' | 'discovery' | 'catalog' | 'assets' | 'cases' | 'templates' | 'settings' | 'complaint';

const NAV_ITEMS: Array<{ id: NavTab; labelKey: TranslationKeys; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'workbench', labelKey: 'nav.workbench', icon: LayoutDashboard },
  { id: 'discovery', labelKey: 'nav.discovery', icon: Radar },
  { id: 'catalog', labelKey: 'nav.catalog', icon: Globe },
  { id: 'assets', labelKey: 'nav.assets', icon: Award },
  { id: 'cases', labelKey: 'nav.cases', icon: FolderKanban },
  { id: 'templates', labelKey: 'nav.templates', icon: FileText },
  { id: 'settings', labelKey: 'nav.settings', icon: Settings },
];

export function App() {
  const { locale, setLocale, t } = useI18n();
  const [activeTab, setActiveTab] = useState<NavTab>('workbench');
  const [selectedComplaintId, setSelectedComplaintId] = useState<string>('');

  const handleNavigate = (tab: string, complaintId?: string) => {
    if (tab === 'complaint' && complaintId) {
      setSelectedComplaintId(complaintId);
      setActiveTab('complaint');
      return;
    }
    setActiveTab(tab as NavTab);
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Dark sidebar navigation */}
      <aside className="w-64 shrink-0 bg-slate-900 text-slate-200 flex flex-col border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
              <Scale className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-white leading-tight truncate">{t('app.brand')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">{t('app.subtitle')}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id || (activeTab === 'complaint' && item.id === 'cases');
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer text-left ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{t(item.labelKey)}</span>
              </button>
            );
          })}
        </nav>

        {/* Language switcher */}
        <div className="px-4 py-3 border-t border-slate-800 space-y-1.5">
          <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Languages className="w-3.5 h-3.5 text-indigo-400" />
            {t('app.lang.label')}
          </label>
          <select
            aria-label={t('app.lang.label')}
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 text-slate-100 text-xs px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
          >
            {SUPPORTED_LOCALES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.nativeName}
              </option>
            ))}
          </select>
        </div>

        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
          <div>{t('app.footer.local')}</div>
          <div>{t('app.footer.crypto')}</div>
        </div>
      </aside>

      {/* Main workspace */}
      <main className="flex-1 min-w-0 p-6 lg:p-8 overflow-y-auto">
        <div className="max-w-7xl mx-auto">
          {activeTab === 'workbench' && <WorkbenchPage onNavigate={handleNavigate} />}
          {activeTab === 'discovery' && <DiscoveryPage onGoToCases={() => setActiveTab('cases')} />}
          {activeTab === 'catalog' && <CatalogPage />}
          {activeTab === 'assets' && <AssetsPage />}
          {activeTab === 'cases' && (
            <CasesPage
              onOpenComplaint={(cid) => {
                setSelectedComplaintId(cid);
                setActiveTab('complaint');
              }}
            />
          )}
          {activeTab === 'complaint' && selectedComplaintId && (
            <ComplaintDetailPage
              complaintId={selectedComplaintId}
              onBack={() => setActiveTab('cases')}
            />
          )}
          {activeTab === 'templates' && <TemplatesPage />}
          {activeTab === 'settings' && <SettingsPage />}
        </div>
      </main>
    </div>
  );
}
