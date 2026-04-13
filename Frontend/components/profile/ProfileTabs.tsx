import React from 'react';

interface ProfileTabsProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const tabs = [
  'Overview',
  'Follow-up',
  'Course AI',
  'Class / Test',
  'Payment',
  'Documents',
  'Application',
  'Activity Logs',
  'Visits & Calls',
  'Notes',
];

const ProfileTabs: React.FC<ProfileTabsProps> = ({ activeTab, setActiveTab }) => {
  return (
    <div className="overflow-x-auto rounded-[1.4rem] border border-slate-200 bg-white p-1 shadow-[var(--ds-shadow-soft)]">
      <div className="flex min-w-max gap-1">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`shrink-0 rounded-[1rem] px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === tab
                ? 'bg-slate-950 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
            type="button"
          >
            {tab}
          </button>
        ))}
      </div>
    </div>
  );
};

export default ProfileTabs;
