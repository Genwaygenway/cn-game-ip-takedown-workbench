import React, { useEffect, useState } from 'react';
import { BookOpen, FileText, Save } from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';

const AVAILABLE_VARS = [
  '{{game_name}}',
  '{{platform_group_name}}',
  '{{route_service_name}}',
  '{{complaint_no}}',
  '{{platform_ticket_no}}',
  '{{case_no}}',
  '{{date_cn}}',
  '{{complainant_name}}',
  '{{complainant_id_no}}',
  '{{contact_name}}',
  '{{contact_phone}}',
  '{{contact_email}}',
  '{{rights_list}}',
  '{{targets_list}}',
  '{{targets_comparison}}',
  '{{requested_measures}}',
  '{{legal_clauses_text}}',
  '{{attachments_list}}',
];

export function TemplatesPage() {
  const { t, enumLabel } = useI18n();
  const [templates, setTemplates] = useState<any[]>([]);
  const [clauses, setClauses] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [subjectTpl, setSubjectTpl] = useState('');
  const [bodyTpl, setBodyTpl] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const load = async () => {
    const [tpls, lc] = await Promise.all([api.get('/api/templates'), api.get('/api/legal-clauses')]);
    setTemplates(tpls);
    setClauses(lc);
    if (!selected && tpls[0]) {
      setSelected(tpls[0]);
      setSubjectTpl(tpls[0].subject_template);
      setBodyTpl(tpls[0].body_template);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async () => {
    if (!selected) return;
    const updated = await api.patch(`/api/templates/${selected.id}`, {
      subject_template: subjectTpl,
      body_template: bodyTpl,
    });
    setSelected(updated);
    setSavedMsg(t('templates.saved', { version: updated.version }));
    setTimeout(() => setSavedMsg(''), 3000);
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">{t('templates.title')}</h1>
        <p className="text-sm text-slate-500 mt-0.5">{t('templates.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-indigo-600" />
            {t('templates.listTitle')}
          </div>
          <div className="divide-y divide-slate-100">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                onClick={() => {
                  setSelected(tpl);
                  setSubjectTpl(tpl.subject_template);
                  setBodyTpl(tpl.body_template);
                }}
                className={`p-3.5 cursor-pointer ${selected?.id === tpl.id ? 'bg-indigo-50/70' : 'hover:bg-slate-50'}`}
              >
                <div className="font-semibold text-sm text-slate-900">{tpl.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {enumLabel('template', tpl.category)} · v{tpl.version}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card xl:col-span-2 p-5 space-y-4">
          {selected && (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-base text-slate-900">{selected.name}</h2>
                  <div className="text-xs text-slate-500">{t('templates.currentVersion', { version: selected.version })}</div>
                </div>
                <button onClick={handleSave} className="btn-primary">
                  <Save className="w-4 h-4" />
                  {t('templates.btn.save')}
                </button>
              </div>
              {savedMsg && <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">{savedMsg}</div>}
              <div>
                <div className="text-xs text-slate-500 mb-1.5">{t('templates.varsHint')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {AVAILABLE_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setBodyTpl((prev) => prev + v)}
                      className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-100 text-slate-700 cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label">{t('templates.subjectLabel')}</label>
                <input className="input font-mono text-xs" value={subjectTpl} onChange={(e) => setSubjectTpl(e.target.value)} />
              </div>
              <div>
                <label className="label">{t('templates.bodyLabel')}</label>
                <textarea className="input font-mono text-xs h-80 leading-relaxed" value={bodyTpl} onChange={(e) => setBodyTpl(e.target.value)} />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Versioned legal clauses */}
      <div className="card p-5 space-y-3">
        <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
          <BookOpen className="w-4 h-4 text-indigo-600" />
          {t('templates.lawsTitle')}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {clauses.map((lc) => (
            <div key={lc.id} className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">{lc.title}</span>
                <span className="font-mono text-[11px] text-slate-400 shrink-0">
                  {t('templates.effective')} {lc.effective_date}
                </span>
              </div>
              <div className="text-slate-600 leading-relaxed">{lc.clause_text}</div>
              {lc.caution_note && (
                <div className="text-amber-800 bg-amber-50 rounded px-2 py-1">
                  {t('templates.caution')} {lc.caution_note}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
