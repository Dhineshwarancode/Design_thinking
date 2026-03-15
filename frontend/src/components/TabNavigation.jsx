import React from 'react';
import { LayoutDashboard, Upload, Video, History } from 'lucide-react';

function TabNavigation({ activeTab, setActiveTab }) {
    const tabs = [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'upload', label: 'Video Upload', icon: Upload },
        { id: 'live', label: 'Live Feed', icon: Video },
        { id: 'history', label: 'History', icon: History },
    ];

    return (
        <div className="glass rounded-2xl p-2 shadow-lg">
            <div className="flex flex-col sm:flex-row gap-2">
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;

                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`
                flex items-center justify-center sm:justify-start gap-2 px-4 py-3 rounded-xl 
                font-medium transition-all duration-300 flex-1
                ${isActive
                                    ? 'gradient-primary text-white shadow-lg'
                                    : 'text-text-dark hover:bg-gray-100'
                                }
              `}
                        >
                            <Icon size={18} />
                            <span className="whitespace-nowrap">{tab.label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export default TabNavigation;
