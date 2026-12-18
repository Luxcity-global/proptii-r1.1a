import { useMemo, useState, type ReactNode } from 'react';
import type { UserProfile } from '../App';
import { AgentPageHeader } from './AgentPageHeader';

type Tab = 'profile' | 'branch' | 'compliance' | 'notifications';

export type AgentSettingsPatch = Partial<UserProfile> & {
  companyProfile?: Record<string, unknown>;
};

interface AgentSettingsPageProps {
  userProfile: UserProfile | null;
  onSaveProfile?: (patch: AgentSettingsPatch) => Promise<void> | void;
}

export function AgentSettingsPage({ userProfile, onSaveProfile }: AgentSettingsPageProps) {
  const company = (userProfile?.companyProfile || {}) as Record<string, any>;
  const [tab, setTab] = useState<Tab>('profile');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: userProfile?.name || '',
    email: userProfile?.email || '',
    phone: userProfile?.phone || '',
    companyName: company.companyName || company.name || '',
    branchName: company.branchName || company.branch || '',
    companyNumber: company.companyNumber || company.registrationNumber || '',
    redressScheme: company.redressScheme || '',
    redressNumber: company.redressNumber || '',
    cmpProvider: company.cmpProvider || '',
    cmpNumber: company.cmpNumber || '',
  });

  const tabs: { id: Tab; label: string }[] = useMemo(
    () => [
      { id: 'profile', label: 'Profile' },
      { id: 'branch', label: 'Branch' },
      { id: 'compliance', label: 'Compliance' },
      { id: 'notifications', label: 'Notifications' },
    ],
    [],
  );

  const setField = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (!onSaveProfile) return;
    setSaving(true);
    setMessage(null);
    try {
      await onSaveProfile({
        name: form.name,
        email: form.email,
        phone: form.phone,
        companyName: form.companyName,
        companyProfile: {
          ...company,
          companyName: form.companyName,
          branchName: form.branchName,
          companyNumber: form.companyNumber,
          registrationNumber: form.companyNumber,
          redressScheme: form.redressScheme,
          redressNumber: form.redressNumber,
          cmpProvider: form.cmpProvider,
          cmpNumber: form.cmpNumber,
        },
      });
      setMessage('Settings saved.');
    } catch {
      setMessage('Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full font-nunito-sans bg-[#F4F6FB] min-h-full">
      <AgentPageHeader
        title="Settings"
        subtitle="Agency profile, branch details, and compliance numbers."
        actions={
          onSaveProfile ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] disabled:opacity-60 text-white font-archivo text-xs sm:text-sm font-semibold"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          ) : null
        }
      />
      <div className="agent-page-inset space-y-4">
        <div className="inline-flex flex-wrap bg-white rounded-2xl border border-[#E2E8F0] p-1.5 gap-1.5 shadow-sm">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold ${
                tab === t.id ? 'bg-[#136C9E] text-white' : 'text-[#475569] hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {message ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#136C9E]">
            {message}
          </div>
        ) : null}

        {tab === 'profile' && (
          <SettingsCard title="Your profile">
            <Field label="Full name" value={form.name} onChange={(v) => setField('name', v)} />
            <Field label="Email" value={form.email} onChange={(v) => setField('email', v)} />
            <Field label="Phone" value={form.phone} onChange={(v) => setField('phone', v)} />
          </SettingsCard>
        )}

        {tab === 'branch' && (
          <SettingsCard title="Branch & company">
            <Field
              label="Company name"
              value={form.companyName}
              onChange={(v) => setField('companyName', v)}
            />
            <Field
              label="Branch name"
              value={form.branchName}
              onChange={(v) => setField('branchName', v)}
            />
            <Field
              label="Company number"
              value={form.companyNumber}
              onChange={(v) => setField('companyNumber', v)}
            />
          </SettingsCard>
        )}

        {tab === 'compliance' && (
          <SettingsCard title="Redress & client money">
            <Field
              label="Redress scheme"
              value={form.redressScheme}
              onChange={(v) => setField('redressScheme', v)}
            />
            <Field
              label="Redress membership number"
              value={form.redressNumber}
              onChange={(v) => setField('redressNumber', v)}
            />
            <Field
              label="Client Money Protect provider"
              value={form.cmpProvider}
              onChange={(v) => setField('cmpProvider', v)}
            />
            <Field
              label="CMP number"
              value={form.cmpNumber}
              onChange={(v) => setField('cmpNumber', v)}
            />
          </SettingsCard>
        )}

        {tab === 'notifications' && (
          <SettingsCard title="Notifications">
            <p className="text-sm text-[#64748B] m-0 md:col-span-2">
              Email and in-app alert preferences for viewings, contracts, and compliance will be
              configurable here. Defaults remain on for safety and e-sign events.
            </p>
          </SettingsCard>
        )}
      </div>
    </div>
  );
}

function SettingsCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm space-y-4">
      <h2 className="font-archivo text-base font-bold text-[#1E293B] m-0">{title}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="text-[#64748B] font-medium">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[#1E293B]"
      />
    </label>
  );
}

export default AgentSettingsPage;
