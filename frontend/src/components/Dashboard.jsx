import React, { useState, useEffect } from 'react';
import {
    Users, UserCheck, TrendingUp, Clock, Target, Eye,
    BarChart2, PieChart as PieIcon
} from 'lucide-react';
import {
    LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';

const API_URL = ''; // Use relative path for Vite proxy

const COLORS = ['#F15A4A', '#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'];

function Dashboard({ analytics }) {
    const [summary, setSummary] = useState({
        totalVideosAnalyzed: 0,
        totalFootfall: 0,
        totalEngaged: 0,
        avgEngagementRate: '0',
        outdoorTRP: '0'
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchDashboardSummary();
    }, [analytics]);

    const fetchDashboardSummary = async () => {
        try {
            const response = await fetch(`${API_URL}/api/dashboard/summary`);
            const result = await response.json();
            if (result.success) {
                setSummary(result.data);
            }
        } catch (error) {
            console.error('Failed to fetch summary:', error);
        } finally {
            setLoading(false);
        }
    };

    // Prepare chart data from analytics
    const prepareTimeSeriesData = () => {
        if (!analytics || analytics.length === 0) {
            return generateDemoData();
        }

        return analytics
            .filter(a => a.summary)
            .slice(0, 10)
            .map((a, i) => ({
                name: `Video ${i + 1}`,
                footfall: a.summary?.totalPeople || 0,
                engaged: a.summary?.engagedPeople || 0
            }));
    };

    const prepareAgeData = () => {
        const ageGroups = { '0-12': 0, '13-18': 0, '19-25': 0, '26-35': 0, '36-50': 0, '50+': 0 };

        analytics.forEach(a => {
            if (a.summary?.ageDistribution) {
                Object.entries(a.summary.ageDistribution).forEach(([group, count]) => {
                    if (ageGroups[group] !== undefined) {
                        ageGroups[group] += count;
                    }
                });
            }
        });

        const total = Object.values(ageGroups).reduce((a, b) => a + b, 0);
        if (total === 0) return generateDemoAgeData();

        return Object.entries(ageGroups).map(([name, value]) => ({ name, value }));
    };

    const prepareEngagementData = () => {
        const distribution = {
            'No Interaction': 0,
            'Glance': 0,
            'Viewed': 0,
            'Engaged': 0,
            'Highly Engaged': 0
        };

        analytics.forEach(a => {
            if (a.summary?.engagementDistribution) {
                Object.entries(a.summary.engagementDistribution).forEach(([type, count]) => {
                    if (distribution[type] !== undefined) {
                        distribution[type] += count;
                    }
                });
            }
        });

        const total = Object.values(distribution).reduce((a, b) => a + b, 0);
        if (total === 0) return generateDemoEngagementData();

        return Object.entries(distribution).map(([name, value]) => ({ name, value }));
    };

    // Demo data generators
    const generateDemoData = () => [
        { name: 'Mon', footfall: 120, engaged: 45 },
        { name: 'Tue', footfall: 150, engaged: 62 },
        { name: 'Wed', footfall: 180, engaged: 78 },
        { name: 'Thu', footfall: 140, engaged: 55 },
        { name: 'Fri', footfall: 200, engaged: 95 },
        { name: 'Sat', footfall: 280, engaged: 140 },
        { name: 'Sun', footfall: 220, engaged: 110 }
    ];

    const generateDemoAgeData = () => [
        { name: '0-12', value: 8 },
        { name: '13-18', value: 15 },
        { name: '19-25', value: 28 },
        { name: '26-35', value: 30 },
        { name: '36-50', value: 12 },
        { name: '50+', value: 7 }
    ];

    const generateDemoEngagementData = () => [
        { name: 'Glance', value: 35 },
        { name: 'Viewed', value: 25 },
        { name: 'Engaged', value: 20 },
        { name: 'Highly Engaged', value: 15 },
        { name: 'No Interaction', value: 5 }
    ];

    const chartData = prepareTimeSeriesData();
    const ageData = prepareAgeData();
    const engagementData = prepareEngagementData();

    return (
        <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="glass rounded-xl p-5 card-hover">
                    <div className="flex items-start justify-between">
                        <div>
                            <p className="text-sm text-gray-500 mb-1">Total Footfall</p>
                            <p className="text-2xl font-bold text-text-dark">
                                {summary.totalFootfall.toLocaleString()}
                            </p>
                        </div>
                        <div className="w-10 h-10 rounded-lg gradient-primary flex items-center justify-center">
                            <Users size={20} className="text-white" />
                        </div>
                    </div>
                </div>

                <div className="glass rounded-xl p-5 card-hover">
                    <div className="flex items-start justify-between">
                        <div>
                            <p className="text-sm text-gray-500 mb-1">Engaged Viewers</p>
                            <p className="text-2xl font-bold text-text-dark">
                                {summary.totalEngaged.toLocaleString()}
                            </p>
                        </div>
                        <div className="w-10 h-10 rounded-lg gradient-blue flex items-center justify-center">
                            <UserCheck size={20} className="text-white" />
                        </div>
                    </div>
                </div>

                <div className="glass rounded-xl p-5 card-hover">
                    <div className="flex items-start justify-between">
                        <div>
                            <p className="text-sm text-gray-500 mb-1">Outdoor TRP</p>
                            <p className="text-2xl font-bold text-primary">
                                {summary.outdoorTRP}%
                            </p>
                        </div>
                        <div className="w-10 h-10 rounded-lg bg-green-500 flex items-center justify-center">
                            <Target size={20} className="text-white" />
                        </div>
                    </div>
                </div>

                <div className="glass rounded-xl p-5 card-hover">
                    <div className="flex items-start justify-between">
                        <div>
                            <p className="text-sm text-gray-500 mb-1">Engagement Rate</p>
                            <p className="text-2xl font-bold text-text-dark">
                                {summary.avgEngagementRate}%
                            </p>
                        </div>
                        <div className="w-10 h-10 rounded-lg bg-purple-500 flex items-center justify-center">
                            <TrendingUp size={20} className="text-white" />
                        </div>
                    </div>
                </div>

                <div className="glass rounded-xl p-5 card-hover">
                    <div className="flex items-start justify-between">
                        <div>
                            <p className="text-sm text-gray-500 mb-1">Videos Analyzed</p>
                            <p className="text-2xl font-bold text-text-dark">
                                {summary.totalVideosAnalyzed}
                            </p>
                        </div>
                        <div className="w-10 h-10 rounded-lg bg-amber-500 flex items-center justify-center">
                            <Eye size={20} className="text-white" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Footfall vs Engagement Chart */}
                <div className="glass rounded-2xl p-6 shadow-lg">
                    <div className="flex items-center gap-2 mb-6">
                        <BarChart2 size={20} className="text-primary" />
                        <h3 className="text-lg font-semibold text-text-dark">Footfall vs Engagement</h3>
                    </div>
                    <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                                <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="#9ca3af" />
                                <YAxis tick={{ fontSize: 12 }} stroke="#9ca3af" />
                                <Tooltip
                                    contentStyle={{
                                        backgroundColor: 'rgba(255,255,255,0.95)',
                                        borderRadius: '8px',
                                        border: 'none',
                                        boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                                    }}
                                />
                                <Legend />
                                <Bar dataKey="footfall" fill="#0F2A3D" radius={[4, 4, 0, 0]} name="Total Footfall" />
                                <Bar dataKey="engaged" fill="#F15A4A" radius={[4, 4, 0, 0]} name="Engaged" />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Age Distribution Pie Chart */}
                <div className="glass rounded-2xl p-6 shadow-lg">
                    <div className="flex items-center gap-2 mb-6">
                        <PieIcon size={20} className="text-primary" />
                        <h3 className="text-lg font-semibold text-text-dark">Age Distribution</h3>
                    </div>
                    <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={ageData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={60}
                                    outerRadius={100}
                                    paddingAngle={2}
                                    dataKey="value"
                                    label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                                    labelLine={false}
                                >
                                    {ageData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Engagement Breakdown */}
            <div className="glass rounded-2xl p-6 shadow-lg">
                <div className="flex items-center gap-2 mb-6">
                    <TrendingUp size={20} className="text-primary" />
                    <h3 className="text-lg font-semibold text-text-dark">Engagement Breakdown</h3>
                </div>
                <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                            <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="#9ca3af" />
                            <YAxis tick={{ fontSize: 12 }} stroke="#9ca3af" />
                            <Tooltip
                                contentStyle={{
                                    backgroundColor: 'rgba(255,255,255,0.95)',
                                    borderRadius: '8px',
                                    border: 'none',
                                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                                }}
                            />
                            <Legend />
                            <Line
                                type="monotone"
                                dataKey="footfall"
                                stroke="#0F2A3D"
                                strokeWidth={2}
                                dot={{ fill: '#0F2A3D' }}
                                name="Footfall"
                            />
                            <Line
                                type="monotone"
                                dataKey="engaged"
                                stroke="#F15A4A"
                                strokeWidth={2}
                                dot={{ fill: '#F15A4A' }}
                                name="Engaged"
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </div>
    );
}

export default Dashboard;
