import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Video, VideoOff, Users, UserCheck, Activity, AlertCircle, Scan, Zap } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const API_URL = '';

function LiveFeed({ liveData, socket }) {
    const [isStreaming, setIsStreaming] = useState(false);
    const [sessionId, setSessionId] = useState(null);
    const [error, setError] = useState(null);
    const [metrics, setMetrics] = useState({
        peopleCount: 0, maleCount: 0, femaleCount: 0, engagementScore: 0
    });
    const [chartData, setChartData] = useState([]);
    const [detections, setDetections] = useState([]);

    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const overlayRef = useRef(null);
    const streamRef = useRef(null);
    const loopRef = useRef(null);
    const intervalRef = useRef(null);
    const isStreamingRef = useRef(false);
    const isProcessingRef = useRef(false);

    useEffect(() => {
        isStreamingRef.current = isStreaming;
        if (!isStreaming) {
            isProcessingRef.current = false;
            if (loopRef.current) clearTimeout(loopRef.current);
        }
    }, [isStreaming]);

    const processFrame = useCallback(async () => {
        if (!isStreamingRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const overlay = overlayRef.current;
        if (!video || !canvas || !overlay) return;

        if (video.readyState === video.HAVE_ENOUGH_DATA && !isProcessingRef.current) {
            isProcessingRef.current = true;
            const ctx = canvas.getContext('2d');
            const overlayCtx = overlay.getContext('2d');

            if (ctx && overlayCtx && video.videoWidth > 0) {
                try {
                    if (canvas.width !== video.videoWidth) {
                        canvas.width = video.videoWidth;
                        canvas.height = video.videoHeight;
                        overlay.width = video.videoWidth;
                        overlay.height = video.videoHeight;
                    }
                    ctx.drawImage(video, 0, 0);
                    const frameData = canvas.toDataURL('image/jpeg', 0.5);

                    const response = await fetch(`${API_URL}/process/frame`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ sessionId, frameData, timestamp: new Date().toISOString() })
                    });

                    if (response.ok) {
                        const result = await response.json();
                        const frameResult = result.data || result;
                        overlayCtx.clearRect(0, 0, overlay.width, overlay.height);
                        const currentDetections = frameResult.detections || [];

                        currentDetections.forEach(det => {
                            const [x1, y1, x2, y2] = det.bbox;
                            const isEngaged = det.is_engaged;
                            const boxColor = isEngaged ? '#2d66f6' : '#f8543f';
                            const bgColor = isEngaged ? 'rgba(45, 102, 246, 0.95)' : 'rgba(248, 84, 63, 0.95)';

                            overlayCtx.strokeStyle = boxColor;
                            overlayCtx.lineWidth = 3;
                            overlayCtx.strokeRect(x1, y1, x2 - x1, y2 - y1);

                            const classification = det.classification || (isEngaged ? 'Engaged' : 'Viewing');
                            const label = `#${det.id} ${det.gender || '?'} ${det.age || '?'}y`;
                            overlayCtx.font = '700 12px Outfit, system-ui, sans-serif';
                            const labelW = Math.max(
                                overlayCtx.measureText(label).width,
                                overlayCtx.measureText(classification).width
                            ) + 16;

                            overlayCtx.fillStyle = bgColor;
                            overlayCtx.fillRect(x1, y1 - 36, labelW, 34);
                            overlayCtx.fillStyle = '#ffffff';
                            overlayCtx.fillText(label, x1 + 8, y1 - 21);
                            overlayCtx.font = '500 10px Outfit, system-ui, sans-serif';
                            overlayCtx.fillText(classification, x1 + 8, y1 - 7);
                        });

                        setDetections(currentDetections);
                        const engaged = currentDetections.filter(d => d.is_engaged).length;
                        const total = currentDetections.length;
                        setMetrics({
                            peopleCount: frameResult.people_count || total,
                            maleCount: frameResult.male_count || 0,
                            femaleCount: frameResult.female_count || 0,
                            engagementScore: total > 0 ? Math.round((engaged / total) * 100) : 0
                        });
                        setChartData(prev => [...prev, {
                            time: new Date().toLocaleTimeString().split(' ')[0],
                            people: frameResult.people_count || total,
                            engaged
                        }].slice(-20));
                    }
                } catch (err) {
                    console.error("Frame Loop Error:", err);
                } finally {
                    isProcessingRef.current = false;
                }
            } else {
                isProcessingRef.current = false;
            }
        }

        if (isStreamingRef.current) {
            loopRef.current = setTimeout(processFrame, 500);
        }
    }, [sessionId]);

    useEffect(() => {
        if (isStreaming && sessionId && !sessionId.startsWith('sim-')) {
            const timer = setTimeout(processFrame, 1000);
            return () => clearTimeout(timer);
        }
    }, [isStreaming, sessionId, processFrame]);

    const startCamera = async () => {
        try {
            setError(null); setDetections([]); setChartData([]);
            if (!navigator.mediaDevices?.getUserMedia) {
                setError('Browser does not support camera access.'); return;
            }
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                streamRef.current = stream;
                await videoRef.current.play().catch(e => console.warn("Video play:", e));
            }
            setSessionId(`live-${Date.now()}`);
            setIsStreaming(true);
        } catch (err) {
            setError(err.name === 'NotAllowedError' ? 'Permission denied.' : `Camera error: ${err.message}`);
        }
    };

    const startSimulation = () => {
        setError(null); setDetections([]); setChartData([]);
        const sid = `sim-${Date.now()}`;
        setSessionId(sid); setIsStreaming(true);

        const overlay = overlayRef.current;
        const overlayCtx = overlay?.getContext('2d');
        const genders = ['Male', 'Female'];
        const classifications = ['Glance', 'Viewing', 'Engaged', 'Highly Engaged'];

        const simInterval = setInterval(() => {
            if (!isStreamingRef.current) { clearInterval(simInterval); return; }
            const count = Math.floor(Math.random() * 5) + 2;
            const simDetections = [];

            if (overlay && overlayCtx) {
                overlay.width = 640; overlay.height = 480;
                overlayCtx.clearRect(0, 0, 640, 480);

                for (let i = 0; i < count; i++) {
                    const x = 50 + Math.random() * 380;
                    const y = 60 + Math.random() * 180;
                    const w = 80 + Math.random() * 40;
                    const h = 120 + Math.random() * 60;
                    const isEngaged = Math.random() > 0.4;
                    const boxColor = isEngaged ? '#2d66f6' : '#f8543f';
                    const bgColor = isEngaged ? 'rgba(45, 102, 246, 0.95)' : 'rgba(248, 84, 63, 0.95)';
                    const gender = genders[Math.floor(Math.random() * 2)];
                    const age = Math.floor(Math.random() * 35) + 15;
                    const cls = isEngaged ? classifications[2 + Math.floor(Math.random() * 2)] : classifications[Math.floor(Math.random() * 2)];

                    overlayCtx.strokeStyle = boxColor;
                    overlayCtx.lineWidth = 3;
                    overlayCtx.strokeRect(x, y, w, h);

                    const label = `#${i + 1} ${gender} ${age}y`;
                    overlayCtx.font = '700 11px Outfit, system-ui, sans-serif';
                    const labelW = overlayCtx.measureText(label).width + 16;
                    overlayCtx.fillStyle = bgColor;
                    overlayCtx.fillRect(x, y - 28, labelW, 26);
                    overlayCtx.fillStyle = '#ffffff';
                    overlayCtx.fillText(label, x + 8, y - 10);

                    simDetections.push({
                        id: i + 1, bbox: [Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h)],
                        gender, age,
                        age_group: age < 18 ? '13-18' : age < 26 ? '19-25' : age < 36 ? '26-35' : '36-50',
                        is_engaged: isEngaged, classification: cls
                    });
                }
            }

            setDetections(simDetections);
            const engaged = simDetections.filter(d => d.is_engaged).length;
            setMetrics({
                peopleCount: count,
                maleCount: simDetections.filter(d => d.gender === 'Male').length,
                femaleCount: simDetections.filter(d => d.gender === 'Female').length,
                engagementScore: count > 0 ? Math.round((engaged / count) * 100) : 0
            });
            setChartData(prev => [...prev, {
                time: new Date().toLocaleTimeString().split(' ')[0],
                people: count, engaged
            }].slice(-20));
        }, 1500);

        intervalRef.current = simInterval;
    };

    const stopCamera = () => {
        if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
        if (loopRef.current) clearTimeout(loopRef.current);
        if (intervalRef.current) clearInterval(intervalRef.current);
        setIsStreaming(false); setSessionId(null); setDetections([]);
        isProcessingRef.current = false;
        if (overlayRef.current) { const ctx = overlayRef.current.getContext('2d'); ctx?.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height); }
    };

    const tooltipStyle = {
        backgroundColor: '#ffffff', borderRadius: '12px', border: '2px solid #121212',
        boxShadow: '3px 3px 0px #121212', color: '#121212', padding: '8px 12px',
        fontFamily: 'Outfit', fontWeight: 600, fontSize: '13px',
    };

    return (
        <div className="space-y-10 max-w-[1400px] mx-auto w-full pb-12" style={{ marginTop: '24px' }}>
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-black uppercase tracking-wide flex items-center gap-3" style={{ color: 'var(--ink)' }}>
                    <div className="w-10 h-10 rounded-full flex items-center justify-center"
                        style={{ backgroundColor: 'var(--bauhaus-blue)', border: 'var(--border-heavy)' }}>
                        <Activity size={20} className="text-white" />
                    </div>
                    Live Analysis
                </h2>
                {isStreaming && (
                    <div className="badge-bauhaus badge-red">
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
                        LIVE
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Video Feed */}
                <div className="lg:col-span-2 card-bauhaus p-5 flex flex-col">
                    <div className="relative aspect-video rounded-xl overflow-hidden"
                        style={{ backgroundColor: 'var(--ink)', border: 'var(--border-heavy)' }}>
                        <video ref={videoRef} autoPlay playsInline muted
                            className={`w-full h-full object-cover ${sessionId?.startsWith('sim-') ? 'hidden' : ''}`}
                        />

                        {!isStreaming && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center space-y-4 z-20"
                                style={{ backgroundColor: 'var(--bg-cream)' }}>
                                <div className="w-20 h-20 rounded-full flex items-center justify-center"
                                    style={{ backgroundColor: 'var(--bg-white)', border: 'var(--border-heavy)' }}>
                                    <VideoOff size={36} style={{ color: 'var(--ink-muted)' }} />
                                </div>
                                <p className="text-lg font-bold uppercase tracking-wider" style={{ color: 'var(--ink)' }}>Offline</p>
                                <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>Start stream or simulator</p>
                            </div>
                        )}

                        {sessionId?.startsWith('sim-') ? (
                            <div className="absolute inset-0 z-10" style={{ backgroundColor: '#1a1a2e' }}>
                                <canvas ref={overlayRef} className="absolute inset-0 w-full h-full" />
                                <div className="absolute top-4 left-4 z-20 badge-bauhaus badge-yellow">
                                    <Zap size={12} /> SIMULATOR
                                </div>
                            </div>
                        ) : (
                            <canvas ref={overlayRef} className="absolute inset-0 w-full h-full pointer-events-none z-10" />
                        )}

                        {isStreaming && (
                            <div className="absolute bottom-4 left-4 right-4 z-20 p-3 rounded-xl"
                                style={{ backgroundColor: 'rgba(255,255,255,0.95)', border: 'var(--border-heavy)' }}>
                                <div className="flex justify-between items-center" style={{ color: 'var(--ink)' }}>
                                    <div className="flex items-center gap-2">
                                        <Users size={16} style={{ color: 'var(--bauhaus-blue)' }} />
                                        <span className="text-sm font-bold">{metrics.peopleCount} Detected</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Activity size={16} style={{ color: 'var(--bauhaus-red)' }} />
                                        <span className="text-sm font-bold">{metrics.engagementScore}% Engaged</span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <canvas ref={canvasRef} className="hidden" />

                    <div className="mt-6 flex gap-3 justify-end">
                        {!isStreaming ? (
                            <>
                                <button onClick={startSimulation} className="btn-bauhaus-outline">
                                    <Activity size={16} /> Mock
                                </button>
                                <button onClick={startCamera} className="btn-bauhaus-blue">
                                    <Video size={16} /> Start
                                </button>
                            </>
                        ) : (
                            <button onClick={stopCamera} className="btn-bauhaus-red">
                                <VideoOff size={16} /> Stop
                            </button>
                        )}
                    </div>

                    {error && (
                        <div className="mt-4 p-3 rounded-xl flex items-center gap-2"
                            style={{ backgroundColor: 'var(--bauhaus-red)', border: 'var(--border-heavy)' }}>
                            <AlertCircle size={16} className="text-white" />
                            <span className="text-sm font-bold text-white">{error}</span>
                        </div>
                    )}
                </div>

                {/* Sidebar */}
                <div className="space-y-6">
                    {/* Metric Cards */}
                    <div className="grid grid-cols-2 gap-4">
                        <MetricCard value={metrics.peopleCount} label="Detected" color="var(--bauhaus-blue)" />
                        <MetricCard value={`${metrics.engagementScore}%`} label="Engaged" color="var(--bauhaus-red)" />
                        <MetricCard value={metrics.maleCount} label="Males" color="var(--bauhaus-yellow)" />
                        <MetricCard value={metrics.femaleCount} label="Females" color="var(--ink)" />
                    </div>

                    {/* Person List */}
                    <div className="card-bauhaus flex flex-col" style={{ height: '300px' }}>
                        <div className="p-4 flex items-center gap-2" style={{ borderBottom: 'var(--border-heavy)' }}>
                            <Scan size={16} style={{ color: 'var(--ink)' }} />
                            <h3 className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--ink)' }}>Detections</h3>
                        </div>
                        <div className="p-3 overflow-y-auto flex-grow">
                            {detections.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-center">
                                    <Users size={28} style={{ color: 'var(--ink-muted)' }} />
                                    <p className="text-xs font-bold mt-2 uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>Awaiting data...</p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {detections.map((det, i) => <PersonCard key={det.id || i} detection={det} />)}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Live Chart */}
                    <div className="card-bauhaus overflow-hidden">
                        <div className="p-4 flex items-center gap-2" style={{ borderBottom: 'var(--border-heavy)' }}>
                            <Activity size={16} style={{ color: 'var(--bauhaus-blue)' }} />
                            <h3 className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--ink)' }}>Momentum</h3>
                        </div>
                        <div className="h-36 p-4">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={chartData}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e4df" />
                                    <XAxis dataKey="time" hide />
                                    <YAxis hide domain={[0, 'auto']} />
                                    <Tooltip contentStyle={tooltipStyle} />
                                    <Line type="monotone" dataKey="people" stroke="#121212" strokeWidth={2.5} dot={false} name="Total" />
                                    <Line type="monotone" dataKey="engaged" stroke="#2d66f6" strokeWidth={2.5} dot={false} name="Engaged" />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function PersonCard({ detection }) {
    const isEngaged = detection.is_engaged;
    const dotColor = isEngaged ? '#2d66f6' : '#f8543f';
    const statusText = detection.classification || (isEngaged ? 'Engaged' : 'Viewing');

    return (
        <div className="flex items-center gap-3 p-3 rounded-xl" style={{ backgroundColor: 'var(--bg-cream)', border: '1.5px solid var(--ink)' }}>
            <div className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center font-black text-xs text-white"
                style={{ backgroundColor: dotColor }}>
                {detection.id}
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 font-bold text-sm" style={{ color: 'var(--ink)' }}>
                    <span>{detection.gender || '—'}</span>
                    <span style={{ color: 'var(--ink-muted)' }}>•</span>
                    <span>{detection.age || '?'}y</span>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: dotColor }}>{statusText}</span>
            </div>
        </div>
    );
}

function MetricCard({ value, label, color }) {
    return (
        <div className="card-bauhaus p-4">
            <div className="flex items-center justify-between mb-2">
                <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--ink-muted)' }}>{label}</p>
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color, border: '1.5px solid var(--ink)' }}></div>
            </div>
            <p className="text-2xl font-black leading-none" style={{ color: 'var(--ink)' }}>{value}</p>
        </div>
    );
}

export default LiveFeed;
