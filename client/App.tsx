import React, { useState } from 'react';
import {
  Award,
  FileText,
  FolderKanban,
  Globe,
  LayoutDashboard,
  Radar,
  Scale,
  Settings,
} from 'lucide-react';
import { AssetsPage } from './pages/AssetsPage';
import { CasesPage } from './pages/CasesPage';
import { CatalogPage } from './pages/CatalogPage';
import { ComplaintDetailPage } from './pages/ComplaintDetailPage';
import { DiscoveryPage } from './pages/DiscoveryPage';
import { SettingsPage } from './pages/SettingsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { WorkbenchPage } from './pages/WorkbenchPage';

type NavTab = 'workbench' | 'discovery' | 'catalog' | 'assets' | 'cases' | 'templates' | 'settings' | 'complaint';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'workbench', label: '工作台总览', icon: LayoutDashboard },
  { id: 'discovery', label: '浅层合规排查', icon: Radar },
  { id: 'catalog', label: '境内渠道目录', icon: Globe },
  { id: 'assets', label: '权利与游戏档案', icon: Award },
  { id: 'cases', label: '案件与取证拆组', icon: FolderKanban },
  { id: 'templates', label: '模板与法条库', icon: FileText },
  { id: 'settings', label: 'SMTP 与安全备份', icon: Settings },
];

export function App() {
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
      {/* 左侧深色专业导航栏 */}
      <aside className="w-60 shrink-0 bg-slate-900 text-slate-200 flex flex-col border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm text-white leading-tight">游戏维权工作台</div>
              <div className="text-[11px] text-slate-400 mt-0.5">CN Game IP Takedown</div>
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
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
          <div>本机离线优先 · 127.0.0.1</div>
          <div>SQLite + SHA-256 证据隔离</div>
        </div>
      </aside>

      {/* 右侧主内容区 */}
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
