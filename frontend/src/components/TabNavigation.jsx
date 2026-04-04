import React from 'react';
import { LayoutDashboard, Upload, Video, History } from 'lucide-react';

function TabNavigation({ activeTab, setActiveTab }) {
    const tabs = [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'upload', label: 'Upload', icon: Upload },
        { id: 'live', label: 'Live Feed', icon: Video },
        { id: 'history', label: 'History', icon: History },
    ];

    return (
        <div className="card-bauhaus-flat p-1.5 max-w-3xl mx-auto" style={{ borderRadius: '9999px' }}>
            <div className="flex flex-col sm:flex-row gap-1.5 justify-center">
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;

                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className="flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-bold uppercase tracking-wider transition-all flex-1"
                            style={{
                                borderRadius: '9999px',
                                backgroundColor: isActive ? 'var(--ink)' : 'transparent',
                                color: isActive ? '#ffffff' : 'var(--ink-muted)',
                                border: isActive ? 'none' : 'none',
                            }}
                        >
                            <Icon size={16} />
                            <span className="whitespace-nowrap">{tab.label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export default TabNavigation;
