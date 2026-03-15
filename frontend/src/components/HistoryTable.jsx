import React, { useState } from 'react';
import {
    FileVideo, Clock, Users, TrendingUp,
    ChevronDown, ChevronUp, Eye, Search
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
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const getStatusBadge = (status) => {
        const badges = {
            completed: 'badge-success',
            processing: 'badge-processing',
            queued: 'badge-warning',
            error: 'badge-error'
        };
        return (
            <span className={`badge ${badges[status] || 'badge-info'} capitalize`}>
                {status}
            </span>
        );
    };

    // Filter and sort data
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
        <div className="glass rounded-2xl shadow-lg overflow-hidden">
            {/* Header */}
            <div className="p-6 border-b border-gray-100">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <h3 className="text-lg font-semibold text-text-dark flex items-center gap-2">
                        <FileVideo size={20} className="text-primary" />
                        Analytics History
                    </h3>

                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                        <input
                            type="text"
                            placeholder="Search videos..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary w-full sm:w-64"
                        />
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="table-scroll">
                <table className="w-full min-w-[700px]">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="text-left p-4 text-sm font-semibold text-gray-600">Video</th>
                            <th
                                className="text-left p-4 text-sm font-semibold text-gray-600 cursor-pointer hover:text-primary"
                                onClick={() => handleSort('createdAt')}
                            >
                                <div className="flex items-center gap-1">
                                    <Clock size={14} />
                                    Date
                                    <SortIcon field="createdAt" />
                                </div>
                            </th>
                            <th
                                className="text-left p-4 text-sm font-semibold text-gray-600 cursor-pointer hover:text-primary"
                                onClick={() => handleSort('totalPeople')}
                            >
                                <div className="flex items-center gap-1">
                                    <Users size={14} />
                                    Footfall
                                    <SortIcon field="totalPeople" />
                                </div>
                            </th>
                            <th
                                className="text-left p-4 text-sm font-semibold text-gray-600 cursor-pointer hover:text-primary"
                                onClick={() => handleSort('engagementRate')}
                            >
                                <div className="flex items-center gap-1">
                                    <TrendingUp size={14} />
                                    Engagement
                                    <SortIcon field="engagementRate" />
                                </div>
                            </th>
                            <th className="text-left p-4 text-sm font-semibold text-gray-600">Status</th>
                            <th className="p-4"></th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredData.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="text-center py-12 text-gray-500">
                                    <FileVideo size={48} className="mx-auto mb-4 opacity-30" />
                                    <p>No analytics data yet</p>
                                    <p className="text-sm">Upload a video to get started</p>
                                </td>
                            </tr>
                        ) : (
                            filteredData.map((item) => (
                                <React.Fragment key={item.videoId}>
                                    <tr
                                        className="border-t border-gray-100 hover:bg-gray-50 transition-colors"
                                    >
                                        <td className="p-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center">
                                                    <FileVideo size={18} className="text-gray-400" />
                                                </div>
                                                <div>
                                                    <p className="font-medium text-text-dark text-sm">
                                                        {item.videoName || 'Untitled Video'}
                                                    </p>
                                                    <p className="text-xs text-gray-400">
                                                        {item.videoId?.slice(0, 12)}...
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4 text-sm text-gray-600">
                                            {formatDate(item.createdAt)}
                                        </td>
                                        <td className="p-4">
                                            <span className="font-semibold text-text-dark">
                                                {item.summary?.totalPeople || 0}
                                            </span>
                                            <span className="text-xs text-gray-400 ml-1">people</span>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-2">
                                                <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full gradient-primary"
                                                        style={{ width: `${item.summary?.engagementRate || 0}%` }}
                                                    />
                                                </div>
                                                <span className="text-sm font-medium text-primary">
                                                    {item.summary?.engagementRate?.toFixed(1) || 0}%
                                                </span>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            {getStatusBadge(item.status)}
                                        </td>
                                        <td className="p-4">
                                            <button
                                                onClick={() => setExpandedRow(
                                                    expandedRow === item.videoId ? null : item.videoId
                                                )}
                                                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                                            >
                                                {expandedRow === item.videoId ? (
                                                    <ChevronUp size={18} className="text-gray-400" />
                                                ) : (
                                                    <ChevronDown size={18} className="text-gray-400" />
                                                )}
                                            </button>
                                        </td>
                                    </tr>

                                    {/* Expanded Details */}
                                    {expandedRow === item.videoId && item.summary && (
                                        <tr key={`${item.videoId}-details`}>
                                            <td colSpan={6} className="bg-gray-50 p-6">
                                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                                    <div className="bg-white rounded-lg p-4">
                                                        <p className="text-xs text-gray-500 mb-1">Engaged Viewers</p>
                                                        <p className="text-xl font-bold text-accent-blue">
                                                            {item.summary.engagedPeople || 0}
                                                        </p>
                                                    </div>
                                                    <div className="bg-white rounded-lg p-4">
                                                        <p className="text-xs text-gray-500 mb-1">Dominant Age Group</p>
                                                        <p className="text-xl font-bold text-text-dark">
                                                            {item.summary.dominantAgeGroup || 'N/A'}
                                                        </p>
                                                    </div>
                                                    <div className="bg-white rounded-lg p-4">
                                                        <p className="text-xs text-gray-500 mb-1">Gender Ratio (M/F)</p>
                                                        <p className="text-xl font-bold text-text-dark">
                                                            {item.summary.malePercentage || 0}% / {item.summary.femalePercentage || 0}%
                                                        </p>
                                                    </div>
                                                    <div className="bg-white rounded-lg p-4">
                                                        <p className="text-xs text-gray-500 mb-1">Avg Dwell Time</p>
                                                        <p className="text-xl font-bold text-green-600">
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
