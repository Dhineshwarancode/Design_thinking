import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
    ChevronLeft, Users, UserCheck, TrendingUp, Clock, 
    BarChart2, Shield, Info, AlertCircle, Lightbulb, Target
} from 'lucide-react';
import {
    XAxis, YAxis, CartesianGrid, Tooltip, 
    ResponsiveContainer, Legend, AreaChart, Area
} from 'recharts';

const API_URL = '';

function VideoDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        console.log('📦 VideoDetail: Mounted for ID:', id);
        fetchVideoData();
    }, [id]);

    const fetchVideoData = async () => {
        try {
            setLoading(true);
            const response = await fetch(`${API_URL}/api/videos/${id}`);
            const result = await response.json();
            if (result.success) {
                setData(result.data);
            } else {
                setError(result.error || 'Failed to fetch video data');
            }
        } catch (err) {
            setError('Network error. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const generateInsights = (intervalData) => {
        if (!intervalData || intervalData.length === 0) return [];
        
        const insights = [];
        
        // Find Peak Footfall (Handling both people_count and count)
        const sorted = [...intervalData].sort((a, b) => 
            ((b.count || b.people_count || 0)) - ((a.count || a.people_count || 0))
        );
        const peak = sorted[0];
        const peakVal = peak.count || peak.people_count || 0;
        const peakTime = peak.time !== undefined ? peak.time : peak.video_time;

        if (peakVal > 0) {
            insights.push(`Peak crowd of ${peakVal} people detected at ${Math.round(peakTime)}s.`);
        }

        // Find Highest Engagement Period
        const highEngagement = intervalData.filter(d => {
            const rate = d.engagementRate || (d.people_count > 0 ? (d.engaged_count / d.people_count) * 100 : 0);
            return rate > 30;
        });
        
        if (highEngagement.length > 0) {
            const start = Math.round(highEngagement[0].time !== undefined ? highEngagement[0].time : highEngagement[0].video_time);
            const end = Math.round(highEngagement[highEngagement.length - 1].time !== undefined ? highEngagement[highEngagement.length - 1].time : highEngagement[highEngagement.length - 1].video_time);
            insights.push(`Maximum stickiness (>30%) observed between ${start}s and ${end}s.`);
        }

        if (data?.summary?.avgDwellTime > 1.5) {
            insights.push(`Average dwell time of ${data.summary.avgDwellTime.toFixed(1)}s suggests high visual impact.`);
        }

        return insights.length ? insights : ["Collecting behavioral patterns...", "Waiting for demographic trends..."];
    };

    const generateSuggestions = () => {
        if (!data?.summary) return [];
        const suggestions = [];
        const { engagementRate, avgDwellTime, dominantAgeGroup, malePercentage } = data.summary;

        if (engagementRate < 25) {
            suggestions.push("Consider high-contrast visuals to capture attention in the first 3 seconds.");
        }
        if (avgDwellTime < 5) {
            suggestions.push("Text elements may be too small or moving too fast for natural readability.");
        }
        if (dominantAgeGroup === '26-35') {
            suggestions.push("Content aligns well with Millennial viewing habits. Maintain vibrant styling.");
        }
        if (malePercentage > 60) {
            suggestions.push("Try incorporating more sport or tech-related secondary themes to maximize engagement.");
        }

        return suggestions.length ? suggestions : ["Keep monitoring for AI suggestions..."];
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
                <div className="w-16 h-16 border-4 border-black border-t-bauhaus-blue rounded-full animate-spin"></div>
                <p className="font-bold uppercase tracking-widest text-sm animate-pulse">Analyzing...</p>
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="card-bauhaus p-12 text-center space-y-6">
                <div className="w-20 h-20 bg-bauhaus-red rounded-full flex items-center justify-center mx-auto border-heavy shadow-flat">
                    <Shield size={40} className="text-white" />
                </div>
                <h2 className="text-3xl font-black">Something went wrong</h2>
                <p className="text-ink-muted font-medium">{error || "Video data not found."}</p>
                <button onClick={() => navigate('/')} className="btn-bauhaus">
                    Back to Dashboard
                </button>
            </div>
        );
    }

    const insights = generateInsights(data.intervalData);
    const suggestions = generateSuggestions();

    // MAP DATA FIELDS FOR RECHARTS
    const chartData = (data.intervalData || []).map(d => ({
        time: d.time !== undefined ? d.time : d.video_time,
        count: d.count !== undefined ? d.count : d.people_count,
        engagedCount: d.engagedCount !== undefined ? d.engagedCount : d.engaged_count
    }));

    const stats = [
        { label: 'Total Footfall', value: data.summary?.totalPeople || 0, icon: Users, color: 'var(--bauhaus-blue)' },
        { label: 'Total Engaged', value: data.summary?.engagedPeople || 0, icon: UserCheck, color: 'var(--bauhaus-red)' },
        { label: 'Engagement Rate', value: `${(data.summary?.engagementRate || 0).toFixed(1)}%`, icon: TrendingUp, color: 'var(--bauhaus-yellow)' },
        { label: 'Avg Dwell Time', value: `${(data.summary?.avgDwellTime || 0).toFixed(1)}s`, icon: Clock, color: 'var(--ink)' },
    ];

    const tooltipStyle = {
        backgroundColor: '#ffffff',
        borderRadius: '12px',
        border: '2px solid #121212',
        boxShadow: '3px 3px 0px #121212',
        padding: '12px',
        fontFamily: 'Outfit',
        fontWeight: 'bold'
    };

    return (
        <div className="space-y-10 animate-fade-in pb-20">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <button 
                        onClick={() => navigate('/')}
                        className="w-12 h-12 rounded-full border-heavy flex items-center justify-center bg-white hover:bg-cream transition-colors shadow-flat-sm active:translate-y-0.5"
                    >
                        <ChevronLeft size={24} />
                    </button>
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="badge-bauhaus badge-blue">Upload Source</span>
                            <span className="text-sm font-bold opacity-50 uppercase tracking-tighter">ID: {id.slice(0, 8)}</span>
                        </div>
                        <h1 className="text-4xl font-black tracking-tighter truncate max-w-md">{data.videoName || 'Untitled Video'}</h1>
                    </div>
                </div>
                <div className="flex gap-3">
                    <button className="btn-bauhaus-outline hidden sm:flex">Export PDF</button>
                    <button className="btn-bauhaus">Share Report</button>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
                
                {/* Video Player & Chart Column */}
                <div className="xl:col-span-8 space-y-8">
                    <div className="card-bauhaus overflow-hidden bg-black relative aspect-video flex items-center justify-center shadow-flat-hover">
                        {data.videoUrl ? (
                            <video 
                                src={data.videoUrl} 
                                className="w-full h-full object-contain"
                                controls
                                poster="/api/placeholder/1280/720"
                            />
                        ) : (
                            <div className="text-white text-center p-12 bg-ink/90 w-full h-full flex flex-col items-center justify-center">
                                <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-6">
                                    <AlertCircle size={32} className="text-bauhaus-red" />
                                </div>
                                <h4 className="text-xl font-black uppercase mb-2">Video File Missing</h4>
                                <p className="text-sm font-medium opacity-60 max-w-sm mx-auto">
                                    The original video file was not found on the server. Analytics data matches the last processed session.
                                </p>
                                <div className="mt-8 px-4 py-2 bg-white/5 rounded-lg border border-white/10 text-[10px] font-mono break-all opacity-50">
                                    {data.videoPath || 'PATH_UNKNOWN'}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Engagement Timeline Chart */}
                    <div className="card-bauhaus p-8">
                        <div className="flex items-center justify-between mb-8">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-bauhaus-blue border-heavy flex items-center justify-center shadow-flat-sm text-white">
                                    <BarChart2 size={20} />
                                </div>
                                <h3 className="text-xl font-bold uppercase">Engagement Timeline</h3>
                            </div>
                            <div className="hidden sm:flex items-center gap-4 text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                                <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-ink"></div> Footfall</div>
                                <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-bauhaus-blue"></div> Engaged</div>
                            </div>
                        </div>
                        <div className="h-80 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData}>
                                    <defs>
                                        <linearGradient id="colorFootfall" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#121212" stopOpacity={0.1}/>
                                            <stop offset="95%" stopColor="#121212" stopOpacity={0}/>
                                        </linearGradient>
                                        <linearGradient id="colorEngaged" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#2d66f6" stopOpacity={0.1}/>
                                            <stop offset="95%" stopColor="#2d66f6" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e4df" />
                                    <XAxis 
                                        dataKey="time" 
                                        name="Time" 
                                        unit="s"
                                        tick={{ fontFamily: 'Outfit', fontWeight: 600, fontSize: 12 }}
                                        axisLine={false}
                                        tickLine={false}
                                        interval="preserveStartEnd"
                                    />
                                    <YAxis 
                                        tick={{ fontFamily: 'Outfit', fontWeight: 600, fontSize: 12 }}
                                        axisLine={false}
                                        tickLine={false}
                                    />
                                    <Tooltip contentStyle={tooltipStyle} />
                                    <Area 
                                        type="monotone" 
                                        dataKey="count" 
                                        name="Footfall" 
                                        stroke="#121212" 
                                        strokeWidth={3}
                                        fillOpacity={1} 
                                        fill="url(#colorFootfall)" 
                                    />
                                    <Area 
                                        type="monotone" 
                                        dataKey="engagedCount" 
                                        name="Engaged" 
                                        stroke="#2d66f6" 
                                        strokeWidth={3}
                                        fillOpacity={1} 
                                        fill="url(#colorEngaged)" 
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>

                {/* Sidebar Column */}
                <div className="xl:col-span-4 flex flex-col gap-8">
                    {/* Stats Grid */}
                    <div className="grid grid-cols-2 gap-4">
                        {stats.map((stat, i) => (
                            <div key={i} className="card-bauhaus bg-white p-6 flex flex-col items-center justify-center text-center shadow-flat-sm">
                                <div className="w-10 h-10 rounded-full border-heavy mb-3 flex items-center justify-center shrink-0" style={{ backgroundColor: stat.color }}>
                                    <stat.icon size={18} className={stat.color === 'var(--bauhaus-yellow)' ? 'text-black' : 'text-white'} />
                                </div>
                                <p className="text-[9px] font-black uppercase tracking-widest text-ink-muted mb-1">{stat.label}</p>
                                <p className="text-xl font-black">{stat.value}</p>
                            </div>
                        ))}
                    </div>

                    {/* AI Insights Section */}
                    <div className="card-bauhaus bg-white p-8 relative overflow-hidden flex flex-col gap-8 min-h-[420px] shadow-flat">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-bauhaus-yellow -mr-12 -mt-12 rounded-full border-heavy opacity-20 pointer-events-none"></div>
                        
                        <div className="relative z-10 flex flex-col h-full">
                            <div className="flex items-center gap-3 mb-6">
                                <Target size={22} className="text-ink" fill="var(--bauhaus-yellow)" fillOpacity={0.2} />
                                <h3 className="text-xl font-black uppercase tracking-tight">AI Insights</h3>
                            </div>
                            <div className="space-y-4 flex-grow">
                                {insights.map((insight, i) => (
                                    <div key={i} className="flex gap-4 p-4 bg-cream/30 rounded-xl border-heavy border-dashed">
                                        <div className="w-6 h-6 rounded-full bg-ink text-white flex-shrink-0 flex items-center justify-center text-[10px] font-bold shadow-flat-sm">
                                            {i + 1}
                                        </div>
                                        <p className="text-xs font-bold leading-relaxed">{insight}</p>
                                    </div>
                                ))}
                            </div>

                            <div className="mt-8 pt-8 border-t-2 border-ink/10">
                                <div className="flex items-center gap-3 mb-4">
                                    <Lightbulb size={22} className="text-bauhaus-blue" />
                                    <h3 className="text-xl font-black uppercase tracking-tight">Growth Ops</h3>
                                </div>
                                <div className="space-y-3">
                                    {suggestions.map((sug, i) => (
                                        <div key={i} className="flex gap-3 p-4 bg-white border-heavy rounded-xl border-dashed">
                                            <div className="w-2 h-2 rounded-full bg-bauhaus-red mt-1.5 shrink-0"></div>
                                            <p className="text-[11px] font-bold text-ink-muted leading-snug">{sug}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Target Audience & Demographic */}
                    <div className="card-bauhaus p-6 bg-bauhaus-yellow flex flex-col justify-center gap-4 shadow-flat shadow-black/10">
                        <div className="flex items-center gap-3">
                            <div className="p-1.5 bg-white rounded-full border-heavy">
                                <Info size={14} className="text-ink" />
                            </div>
                            <h3 className="text-[10px] font-black uppercase tracking-widest text-ink">Audience Profile</h3>
                        </div>
                        <div className="flex items-center justify-between bg-white p-4 rounded-xl border-heavy">
                            <div className="flex flex-col">
                                <span className="text-[8px] font-black opacity-40 uppercase mb-1">Dominant</span>
                                <span className="text-sm font-black">{data.summary?.dominantAgeGroup || 'N/A'} Demo</span>
                            </div>
                            <div className="h-8 w-px bg-ink/10"></div>
                            <div className="flex flex-col items-end">
                                <span className="text-[8px] font-black opacity-40 uppercase mb-1">Sentiment</span>
                                <span className="text-sm font-black">{Math.round(data.summary?.malePercentage || 0)}% MALE</span>
                            </div>
                        </div>
                    </div>

                    {/* Engagement Index Card */}
                    <div className="card-bauhaus p-8 bg-bauhaus-red text-white flex flex-col justify-between min-h-[240px] shadow-flat shadow-black/20 relative overflow-hidden group">
                        <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full group-hover:scale-110 transition-transform duration-500"></div>
                        <div className="relative z-10">
                            <h3 className="text-xl font-black uppercase mb-1">Impact Score</h3>
                            <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">Engagement Velocity</p>
                        </div>
                        <div className="relative z-10 flex items-center justify-center bg-black/5 rounded-2xl py-6 my-2 border border-white/10">
                            <span className="text-8xl font-black leading-none tracking-tighter text-white drop-shadow-[4px_4px_0px_rgba(0,0,0,0.2)]">
                                {(data.summary?.engagementRate || 0).toFixed(0)}
                            </span>
                            <span className="text-3xl font-black ml-1 mt-6 opacity-90">%</span>
                        </div>
                        <p className="relative z-10 text-[10px] font-black uppercase tracking-widest text-center py-2 bg-white/10 rounded-full border border-white/10">
                            {(data.summary?.engagementRate > 25 ? 'Above' : 'Below')} Benchmark
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default VideoDetail;
