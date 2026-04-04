import React, { useState } from 'react';
import {
    FileVideo, Clock, Users, TrendingUp,
    ChevronDown, ChevronUp, Search
} from 'lucide-react';

function HistoryTable({ analytics }) {
    const [expandedRow, setExpandedRow] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [sortField, setSortField] = useState('createdAt');
    const [sortOrder, setSortOrder] = useState('desc');

    const handleSort = (field) => {
        if (sortField === field) {
            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortOrder('desc');
        }
    };

    const formatDate = (dateString) => {
        if (!dateString) return 'N/A';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric', month: 'short', day: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    };

    const getStatusBadge = (status) => {
        const badges = {
            completed: 'badge-green',
            processing: 'badge-blue',
            queued: 'badge-yellow',
            error: 'badge-red'
        };
        return (
            <span className={`badge-bauhaus ${badges[status?.toLowerCase()] || 'badge-neutral'} capitalize`}>
                {status}
            </span>
        );
    };

    const filteredData = analytics
        .filter(item => {
            const searchLower = searchTerm.toLowerCase();
            return (
                item.videoName?.toLowerCase().includes(searchLower) ||
                item.videoId?.toLowerCase().includes(searchLower)
            );
        })
        .sort((a, b) => {
            let aVal = a[sortField];
            let bVal = b[sortField];
            if (sortField === 'createdAt') {
                aVal = new Date(aVal || 0).getTime();
                bVal = new Date(bVal || 0).getTime();
            } else if (sortField === 'totalPeople') {
                aVal = a.summary?.totalPeople || 0;
                bVal = b.summary?.totalPeople || 0;
            } else if (sortField === 'engagementRate') {
                aVal = a.summary?.engagementRate || 0;
                bVal = b.summary?.engagementRate || 0;
            }
            return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
        });

    const SortIcon = ({ field }) => {
        if (sortField !== field) return null;
        return sortOrder === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />;
    };

    return (
        <div className="card-bauhaus overflow-hidden max-w-[1400px] mx-auto w-full" style={{ marginTop: '40px' }}>
            {/* Header */}
            <div className="p-6" style={{ borderBottom: 'var(--border-heavy)' }}>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <h3 className="text-lg font-bold uppercase tracking-wider flex items-center gap-3" style={{ color: 'var(--ink)' }}>
                        <div className="w-10 h-10 rounded-full flex items-center justify-center"
                            style={{ backgroundColor: 'var(--bauhaus-red)', border: 'var(--border-heavy)' }}>
                            <FileVideo size={18} className="text-white" />
                        </div>
                        Analytics History
                    </h3>

                    <div className="relative">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2" size={16} style={{ color: 'var(--ink-muted)' }} />
                        <input
                            type="text"
                            placeholder="Search videos..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-10 pr-4 py-2.5 rounded-full text-sm w-full sm:w-72 outline-none font-bold"
                            style={{
                                backgroundColor: 'var(--bg-cream)',
                                border: 'var(--border-heavy)',
                                color: 'var(--ink)',
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
                <table className="w-full min-w-[800px] text-left border-collapse">
                    <thead>
                        <tr style={{ backgroundColor: 'var(--bg-cream)', borderBottom: 'var(--border-heavy)' }}>
                            <th className="px-6 py-4 text-xs font-black uppercase tracking-widest" style={{ color: 'var(--ink)' }}>Video</th>
                            <th className="px-6 py-4 text-xs font-black uppercase tracking-widest cursor-pointer" style={{ color: 'var(--ink)' }}
                                onClick={() => handleSort('createdAt')}>
                                <div className="flex items-center gap-2">
                                    <Clock size={14} /> Date <SortIcon field="createdAt" />
                                </div>
                            </th>
                            <th className="px-6 py-4 text-xs font-black uppercase tracking-widest cursor-pointer" style={{ color: 'var(--ink)' }}
                                onClick={() => handleSort('totalPeople')}>
                                <div className="flex items-center gap-2">
                                    <Users size={14} /> Footfall <SortIcon field="totalPeople" />
                                </div>
                            </th>
                            <th className="px-6 py-4 text-xs font-black uppercase tracking-widest cursor-pointer" style={{ color: 'var(--ink)' }}
                                onClick={() => handleSort('engagementRate')}>
                                <div className="flex items-center gap-2">
                                    <TrendingUp size={14} /> Engagement <SortIcon field="engagementRate" />
                                </div>
                            </th>
                            <th className="px-6 py-4 text-xs font-black uppercase tracking-widest" style={{ color: 'var(--ink)' }}>Status</th>
                            <th className="px-6 py-4"></th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredData.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="text-center py-16">
                                    <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center"
                                        style={{ backgroundColor: 'var(--bg-cream)', border: 'var(--border-heavy)' }}>
                                        <FileVideo size={28} style={{ color: 'var(--ink-muted)' }} />
                                    </div>
                                    <p className="text-base font-bold uppercase" style={{ color: 'var(--ink)' }}>No data yet</p>
                                    <p className="text-sm mt-1" style={{ color: 'var(--ink-muted)' }}>Upload a video to see results</p>
                                </td>
                            </tr>
                        ) : (
                            filteredData.map((item) => (
                                <React.Fragment key={item.videoId}>
                                    <tr className="transition-colors hover:bg-cream" style={{ borderBottom: '1px solid var(--ink)' }}>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                                                    style={{ backgroundColor: 'var(--bauhaus-blue)', border: 'var(--border-heavy)' }}>
                                                    <FileVideo size={18} className="text-white" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-bold text-sm truncate max-w-[200px]" style={{ color: 'var(--ink)' }}>
                                                        {item.videoName || 'Untitled Video'}
                                                    </p>
                                                    <p className="text-xs truncate max-w-[200px]" style={{ color: 'var(--ink-muted)' }}>
                                                        {item.videoId}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-sm font-medium" style={{ color: 'var(--ink-light)' }}>
                                            {formatDate(item.createdAt)}
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="text-lg font-black" style={{ color: 'var(--ink)' }}>
                                                {item.summary?.totalPeople?.toLocaleString() || 0}
                                            </span>
                                            <span className="text-xs ml-1 font-bold uppercase" style={{ color: 'var(--ink-muted)' }}>ppl</span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <span className="text-sm font-black w-12" style={{ color: 'var(--ink)' }}>
                                                    {item.summary?.engagementRate?.toFixed(1) || 0}%
                                                </span>
                                                <div className="progress-bauhaus w-24">
                                                    <div className="progress-bauhaus-fill" style={{ width: `${item.summary?.engagementRate || 0}%` }} />
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            {getStatusBadge(item.status)}
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <button
                                                onClick={() => setExpandedRow(expandedRow === item.videoId ? null : item.videoId)}
                                                className="p-2 rounded-full transition-all"
                                                style={{ border: 'var(--border-heavy)', backgroundColor: 'var(--bg-white)' }}
                                            >
                                                {expandedRow === item.videoId ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                                            </button>
                                        </td>
                                    </tr>

                                    {expandedRow === item.videoId && item.summary && (
                                        <tr key={`${item.videoId}-details`}>
                                            <td colSpan={6} className="px-6 py-6" style={{ backgroundColor: 'var(--bg-cream)', borderBottom: 'var(--border-heavy)' }}>
                                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                                    <div className="card-bauhaus p-4">
                                                        <p className="text-[10px] font-bold mb-1 uppercase tracking-widest" style={{ color: 'var(--ink-muted)' }}>Engaged</p>
                                                        <p className="text-2xl font-black" style={{ color: 'var(--bauhaus-blue)' }}>
                                                            {item.summary.engagedPeople?.toLocaleString() || 0}
                                                        </p>
                                                    </div>
                                                    <div className="card-bauhaus p-4">
                                                        <p className="text-[10px] font-bold mb-1 uppercase tracking-widest" style={{ color: 'var(--ink-muted)' }}>Age Group</p>
                                                        <p className="text-2xl font-black" style={{ color: 'var(--ink)' }}>
                                                            {item.summary.dominantAgeGroup || 'N/A'}
                                                        </p>
                                                    </div>
                                                    <div className="card-bauhaus p-4">
                                                        <p className="text-[10px] font-bold mb-1 uppercase tracking-widest" style={{ color: 'var(--ink-muted)' }}>M/F Ratio</p>
                                                        <p className="text-2xl font-black" style={{ color: 'var(--ink)' }}>
                                                            <span style={{ color: 'var(--bauhaus-blue)' }}>{item.summary.malePercentage || 0}%</span>
                                                            <span style={{ color: 'var(--ink-muted)' }}> / </span>
                                                            <span style={{ color: 'var(--bauhaus-red)' }}>{item.summary.femalePercentage || 0}%</span>
                                                        </p>
                                                    </div>
                                                    <div className="card-bauhaus p-4">
                                                        <p className="text-[10px] font-bold mb-1 uppercase tracking-widest" style={{ color: 'var(--ink-muted)' }}>Dwell Time</p>
                                                        <p className="text-2xl font-black" style={{ color: 'var(--bauhaus-yellow)' }}>
                                                            {item.summary.avgDwellTime?.toFixed(1) || 0}s
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

export default HistoryTable;
