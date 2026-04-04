import React, { useState, useEffect } from 'react';
import {
    Users, UserCheck, TrendingUp, Target, Eye,
    BarChart2, PieChart as PieIcon, AlertTriangle
} from 'lucide-react';
import {
    LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { useNavigate } from 'react-router-dom';

const API_URL = '';
const BAUHAUS_CHART_COLORS = ['#2d66f6', '#f8543f', '#ffd024', '#121212', '#22c55e', '#6b6b6b'];

function Dashboard({ analytics }) {
    const [summary, setSummary] = useState({
        totalVideosAnalyzed: 0,
        totalFootfall: 0,
        totalEngaged: 0,
        avgEngagementRate: '0',
        outdoorTRP: '0',
        totalMiscellaneous: 0
    });
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    console.log('🔗 Current Path:', window.location.pathname);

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

    const prepareTimeSeriesData = () => {
        if (!analytics || analytics.length === 0) return generateDemoData();
        return analytics
            .filter(a => a.summary)
            .slice(0, 10)
            .map((a, i) => ({
                id: a.videoId,
                name: `Vid ${i + 1}`,
                footfall: a.summary?.totalPeople || 0,
                engaged: a.summary?.engagedPeople || 0
            }));
    };

    const prepareAgeData = () => {
        const ageGroups = { '0-12': 0, '13-18': 0, '19-25': 0, '26-35': 0, '36-50': 0, '50+': 0 };
        analytics.forEach(a => {
            if (a.summary?.ageDistribution) {
                Object.entries(a.summary.ageDistribution).forEach(([group, count]) => {
                    if (ageGroups[group] !== undefined) ageGroups[group] += count;
                });
            }
        });
        const total = Object.values(ageGroups).reduce((a, b) => a + b, 0);
        if (total === 0) return generateDemoAgeData();
        return Object.entries(ageGroups).map(([name, value]) => ({ name, value }));
    };

    const prepareEngagementData = () => {
        const distribution = {
            'No Interaction': 0, 'Glance': 0, 'Viewed': 0,
            'Engaged': 0, 'Highly Engaged': 0
        };
        analytics.forEach(a => {
            if (a.summary?.engagementDistribution) {
                Object.entries(a.summary.engagementDistribution).forEach(([type, count]) => {
                    if (distribution[type] !== undefined) distribution[type] += count;
                });
            }
        });
        const total = Object.values(distribution).reduce((a, b) => a + b, 0);
        if (total === 0) return generateDemoEngagementData();
        return Object.entries(distribution).map(([name, value]) => ({ name, value }));
    };

    const generateDemoData = () => [
        { id: 'vid-mon', name: 'Mon', footfall: 120, engaged: 45 },
        { id: 'vid-tue', name: 'Tue', footfall: 150, engaged: 62 },
        { id: 'vid-wed', name: 'Wed', footfall: 180, engaged: 78 },
        { id: 'vid-thu', name: 'Thu', footfall: 140, engaged: 55 },
        { id: 'vid-fri', name: 'Fri', footfall: 200, engaged: 95 },
        { id: 'vid-sat', name: 'Sat', footfall: 280, engaged: 140 },
        { id: 'vid-sun', name: 'Sun', footfall: 220, engaged: 110 }
    ];

    const generateDemoAgeData = () => [
        { name: '0-12', value: 8 }, { name: '13-18', value: 15 },
        { name: '19-25', value: 28 }, { name: '26-35', value: 30 },
        { name: '36-50', value: 12 }, { name: '50+', value: 7 }
    ];

    const generateDemoEngagementData = () => [
        { name: 'Glance', value: 35 }, { name: 'Viewed', value: 25 },
        { name: 'Engaged', value: 20 }, { name: 'Highly Engaged', value: 15 },
        { name: 'No Interaction', value: 5 }
    ];

    const chartData = prepareTimeSeriesData();
    const ageData = prepareAgeData();

    const tooltipStyle = {
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        border: '2px solid #121212',
        boxShadow: '3px 3px 0px #121212',
        color: '#121212',
        padding: '12px 16px',
        fontFamily: 'Outfit, system-ui, sans-serif',
        fontWeight: '600',
    };

    const axisColor = '#e5e4df';
    const labelColor = '#6b6b6b';

    const statCards = [
        { label: 'Total Footfall', value: (summary.totalFootfall || 0).toLocaleString(), icon: Users, color: 'var(--bauhaus-blue)' },
        { label: 'Engaged Viewers', value: (summary.totalEngaged || 0).toLocaleString(), icon: UserCheck, color: 'var(--bauhaus-red)' },
        { label: 'TRP Score', value: `${summary.outdoorTRP || 0}`, icon: Target, color: 'var(--bauhaus-yellow)' },
        { label: 'Engagement Rate', value: `${summary.avgEngagementRate || 0}%`, icon: TrendingUp, color: 'var(--bauhaus-blue)' },
        { label: 'Videos Analyzed', value: summary.totalVideosAnalyzed || 0, icon: Eye, color: 'var(--ink)' },
        { label: 'Miscellaneous', value: (summary.totalMiscellaneous || 0).toLocaleString(), icon: AlertTriangle, color: '#6b6b6b' },
    ];

    return (
        <div className="space-y-12 max-w-[1400px] mx-auto w-full pb-12" style={{ marginTop: '24px' }}>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-8">
                {statCards.map((card, i) => {
                    const Icon = card.icon;
                    return (
                        <div key={i} className="card-bauhaus p-5">
                            <div className="flex flex-col items-center justify-center w-full min-h-[120px]">
                                <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3"
                                    style={{ backgroundColor: card.color, border: 'var(--border-heavy)' }}>
                                    <Icon size={22} className="text-white" style={{ color: card.color === 'var(--bauhaus-yellow)' ? 'var(--ink)' : '#fff' }} />
                                </div>
                                <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--ink-muted)' }}>
                                    {card.label}
                                </p>
                                <p className="text-2xl sm:text-3xl font-black tracking-tight leading-none" style={{ color: 'var(--ink)' }}>
                                    {card.value}
                                </p>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Bar Chart */}
                <div className="card-bauhaus p-6">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center"
                            style={{ backgroundColor: 'var(--bauhaus-blue)', border: 'var(--border-heavy)' }}>
                            <BarChart2 size={16} className="text-white" />
                        </div>
                        <h3 className="text-base font-bold uppercase tracking-wider" style={{ color: 'var(--ink)' }}>
                            Footfall vs Engagement
                        </h3>
                    </div>
                    <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData} barGap={4} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={axisColor} />
                                <XAxis dataKey="name" tick={{ fontSize: 11, fill: labelColor, fontFamily: 'Outfit', fontWeight: 600 }} axisLine={false} tickLine={false} tickMargin={12} />
                                <YAxis tick={{ fontSize: 11, fill: labelColor, fontFamily: 'Outfit', fontWeight: 600 }} axisLine={false} tickLine={false} tickMargin={12} />
                                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(0,0,0,0.03)' }} />
                                <Legend wrapperStyle={{ paddingTop: '16px', fontFamily: 'Outfit', fontWeight: 700, textTransform: 'uppercase', fontSize: '11px' }} iconType="square" />
                                <Bar 
                                    dataKey="footfall" 
                                    fill="#121212" 
                                    radius={[6, 6, 0, 0]} 
                                    name="Footfall" 
                                    maxBarSize={36} 
                                    onClick={(data) => {
                                        console.log('📊 Bar clicked:', data);
                                        if (data && data.id) {
                                            navigate(`/video/${data.id}`);
                                        }
                                    }}
                                    style={{ cursor: 'pointer' }}
                                />
                                <Bar 
                                    dataKey="engaged" 
                                    fill="#2d66f6" 
                                    radius={[6, 6, 0, 0]} 
                                    name="Engaged" 
                                    maxBarSize={36} 
                                    onClick={(data) => {
                                        console.log('📊 Bar clicked:', data);
                                        if (data && data.id) {
                                            navigate(`/video/${data.id}`);
                                        }
                                    }}
                                    style={{ cursor: 'pointer' }}
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Pie Chart */}
                <div className="card-bauhaus p-6">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center"
                            style={{ backgroundColor: 'var(--bauhaus-red)', border: 'var(--border-heavy)' }}>
                            <PieIcon size={16} className="text-white" />
                        </div>
                        <h3 className="text-base font-bold uppercase tracking-wider" style={{ color: 'var(--ink)' }}>
                            Age Distribution
                        </h3>
                    </div>
                    <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={ageData}
                                    cx="50%" cy="50%"
                                    innerRadius={60} outerRadius={100}
                                    paddingAngle={2} dataKey="value"
                                    stroke="#121212" strokeWidth={2}
                                >
                                    {ageData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={BAUHAUS_CHART_COLORS[index % BAUHAUS_CHART_COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip contentStyle={tooltipStyle} />
                                <Legend
                                    layout="vertical" verticalAlign="middle" align="right"
                                    wrapperStyle={{ paddingLeft: '16px', fontSize: '12px', fontFamily: 'Outfit', fontWeight: 700 }}
                                    iconType="square"
                                />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Trend Analysis */}
            <div className="card-bauhaus p-6">
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center"
                        style={{ backgroundColor: 'var(--bauhaus-yellow)', border: 'var(--border-heavy)' }}>
                        <TrendingUp size={16} style={{ color: 'var(--ink)' }} />
                    </div>
                    <h3 className="text-base font-bold uppercase tracking-wider" style={{ color: 'var(--ink)' }}>
                        Trend Analysis
                    </h3>
                </div>
                <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={axisColor} />
                            <XAxis dataKey="name" tick={{ fontSize: 11, fill: labelColor, fontFamily: 'Outfit', fontWeight: 600 }} axisLine={false} tickLine={false} tickMargin={12} />
                            <YAxis tick={{ fontSize: 11, fill: labelColor, fontFamily: 'Outfit', fontWeight: 600 }} axisLine={false} tickLine={false} tickMargin={12} />
                            <Tooltip contentStyle={tooltipStyle} />
                            <Legend wrapperStyle={{ paddingTop: '16px', fontFamily: 'Outfit', fontWeight: 700, textTransform: 'uppercase', fontSize: '11px' }} iconType="square" />
                            <Line type="monotone" dataKey="footfall" stroke="#121212" strokeWidth={3} dot={{ fill: '#121212', strokeWidth: 2, r: 5 }} activeDot={{ r: 7 }} name="Footfall" />
                            <Line type="monotone" dataKey="engaged" stroke="#2d66f6" strokeWidth={3} dot={{ fill: '#2d66f6', strokeWidth: 2, r: 5 }} activeDot={{ r: 7 }} name="Engaged" />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </div>
    );
}

export default Dashboard;
