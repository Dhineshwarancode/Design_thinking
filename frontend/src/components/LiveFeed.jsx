import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Video, VideoOff, Users, UserCheck, Activity, AlertCircle, Scan, Zap } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const API_URL = ''; // Hits Vite proxy

function LiveFeed({ liveData, socket }) {
    const [isStreaming, setIsStreaming] = useState(false);
    const [sessionId, setSessionId] = useState(null);
    const [error, setError] = useState(null);
    const [metrics, setMetrics] = useState({
        peopleCount: 0,
        maleCount: 0,
        femaleCount: 0,
        engagementScore: 0
    });
    const [chartData, setChartData] = useState([]);
    const [detections, setDetections] = useState([]); // Live detection details

    const videoRef = useRef(null);
    const canvasRef = useRef(null);     // Hidden capture canvas
    const overlayRef = useRef(null);    // Visible overlay canvas
    const streamRef = useRef(null);
    const loopRef = useRef(null);
    const intervalRef = useRef(null);   // For simulation interval
    const isStreamingRef = useRef(false);
    const isProcessingRef = useRef(false);

    // Sync Ref with State to avoid stale closures in setTimeout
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

        // Condition: Video must be playing and we shouldn't be busy
        if (video.readyState === video.HAVE_ENOUGH_DATA && !isProcessingRef.current) {
            isProcessingRef.current = true;

            const ctx = canvas.getContext('2d');
            const overlayCtx = overlay.getContext('2d');

            if (ctx && overlayCtx && video.videoWidth > 0) {
                try {
                    // Sync canvas sizes
                    if (canvas.width !== video.videoWidth) {
                        canvas.width = video.videoWidth;
                        canvas.height = video.videoHeight;
                        overlay.width = video.videoWidth;
                        overlay.height = video.videoHeight;
                    }

                    // 1. Capture current frame
                    ctx.drawImage(video, 0, 0);
                    const frameData = canvas.toDataURL('image/jpeg', 0.5);

                    // 2. Send to AI proxy
                    const response = await fetch(`${API_URL}/process/frame`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            sessionId: sessionId,
                            frameData,
                            timestamp: new Date().toISOString()
                        })
                    });

                    if (response.ok) {
                        const result = await response.json();
                        // AI returns { success: true, data: { people_count, detections, ... } }
                        const frameResult = result.data || result;

                        // 3. Clear and Draw Overlay with green/red bounding boxes
                        overlayCtx.clearRect(0, 0, overlay.width, overlay.height);
                        const currentDetections = frameResult.detections || [];

                        currentDetections.forEach(det => {
                            const [x1, y1, x2, y2] = det.bbox;
                            const isEngaged = det.is_engaged;
                            const boxColor = isEngaged ? '#22C55E' : '#EF4444';
                            const bgColor = isEngaged ? 'rgba(34, 197, 94, 0.85)' : 'rgba(239, 68, 68, 0.85)';

                            // Bounding box with glow effect
                            overlayCtx.save();
                            overlayCtx.shadowColor = boxColor;
                            overlayCtx.shadowBlur = 8;
                            overlayCtx.strokeStyle = boxColor;
                            overlayCtx.lineWidth = 3;
                            overlayCtx.strokeRect(x1, y1, x2 - x1, y2 - y1);
                            overlayCtx.restore();

                            // Corner accents
                            const cornerLen = 12;
                            overlayCtx.strokeStyle = boxColor;
                            overlayCtx.lineWidth = 4;
                            // Top-left
                            overlayCtx.beginPath();
                            overlayCtx.moveTo(x1, y1 + cornerLen); overlayCtx.lineTo(x1, y1); overlayCtx.lineTo(x1 + cornerLen, y1);
                            overlayCtx.stroke();
                            // Top-right
                            overlayCtx.beginPath();
                            overlayCtx.moveTo(x2 - cornerLen, y1); overlayCtx.lineTo(x2, y1); overlayCtx.lineTo(x2, y1 + cornerLen);
                            overlayCtx.stroke();
                            // Bottom-left
                            overlayCtx.beginPath();
                            overlayCtx.moveTo(x1, y2 - cornerLen); overlayCtx.lineTo(x1, y2); overlayCtx.lineTo(x1 + cornerLen, y2);
                            overlayCtx.stroke();
                            // Bottom-right
                            overlayCtx.beginPath();
                            overlayCtx.moveTo(x2 - cornerLen, y2); overlayCtx.lineTo(x2, y2); overlayCtx.lineTo(x2, y2 - cornerLen);
                            overlayCtx.stroke();

                            // Label background
                            const classification = det.classification || (isEngaged ? 'Engaged' : 'Viewing');
                            const label = `#${det.id} ${det.gender || '?'} ${det.age || '?'}y`;
                            const statusLabel = classification;
                            overlayCtx.font = 'bold 11px Inter, system-ui, sans-serif';
                            const labelW = Math.max(
                                overlayCtx.measureText(label).width,
                                overlayCtx.measureText(statusLabel).width
                            ) + 16;

                            // Top label bar
                            overlayCtx.fillStyle = bgColor;
                            overlayCtx.beginPath();
                            overlayCtx.roundRect(x1, y1 - 36, labelW, 34, [6, 6, 0, 0]);
                            overlayCtx.fill();

                            overlayCtx.fillStyle = '#fff';
                            overlayCtx.fillText(label, x1 + 8, y1 - 21);
                            overlayCtx.font = '10px Inter, system-ui, sans-serif';
                            overlayCtx.fillText(statusLabel, x1 + 8, y1 - 7);

                            // Engaged indicator dot
                            if (isEngaged) {
                                overlayCtx.fillStyle = '#22C55E';
                                overlayCtx.shadowColor = '#22C55E';
                                overlayCtx.shadowBlur = 6;
                                overlayCtx.beginPath();
                                overlayCtx.arc(x2 - 8, y1 - 20, 4, 0, Math.PI * 2);
                                overlayCtx.fill();
                                overlayCtx.shadowBlur = 0;
                            }
                        });

                        // 4. Update detections list for sidebar
                        setDetections(currentDetections);

                        // 5. Update Stats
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
                            engaged: engaged
                        }].slice(-20));
                    } else {
                        // AI service returned an error
                        overlayCtx.clearRect(0, 0, overlay.width, overlay.height);
                        overlayCtx.fillStyle = 'rgba(239, 68, 68, 0.8)';
                        overlayCtx.beginPath();
                        overlayCtx.roundRect(overlay.width / 2 - 150, 20, 300, 36, 8);
                        overlayCtx.fill();
                        overlayCtx.fillStyle = '#fff';
                        overlayCtx.font = 'bold 13px Inter, system-ui, sans-serif';
                        overlayCtx.textAlign = 'center';
                        overlayCtx.fillText('⚠ AI Service Error — Restart AI Service', overlay.width / 2, 43);
                        overlayCtx.textAlign = 'start';
                    }
                } catch (err) {
                    console.error("Frame Loop Error:", err);
                    // Show connection error on overlay
                    if (overlayCtx) {
                        overlayCtx.clearRect(0, 0, overlay.width, overlay.height);
                        overlayCtx.fillStyle = 'rgba(239, 68, 68, 0.8)';
                        overlayCtx.beginPath();
                        overlayCtx.roundRect(overlay.width / 2 - 160, 20, 320, 36, 8);
                        overlayCtx.fill();
                        overlayCtx.fillStyle = '#fff';
                        overlayCtx.font = 'bold 12px Inter, system-ui, sans-serif';
                        overlayCtx.textAlign = 'center';
                        overlayCtx.fillText('⚠ Cannot reach AI Service — Check port 5001', overlay.width / 2, 43);
                        overlayCtx.textAlign = 'start';
                    }
                } finally {
                    isProcessingRef.current = false;
                }
            } else {
                isProcessingRef.current = false;
            }
        }

        // Schedule next frame
        if (isStreamingRef.current) {
            loopRef.current = setTimeout(processFrame, 500); // 2 FPS
        }
    }, [sessionId]);

    // Effect to kick off the loop when session starts
    useEffect(() => {
        if (isStreaming && sessionId && !sessionId.startsWith('sim-')) {
            const timer = setTimeout(processFrame, 1000); // Start after 1s warmup
            return () => clearTimeout(timer);
        }
    }, [isStreaming, sessionId, processFrame]);

    const startCamera = async () => {
        try {
            setError(null);
            setDetections([]);
            setChartData([]);
            if (!navigator.mediaDevices?.getUserMedia) {
                setError('Browser does not support camera access.');
                return;
            }

            const stream = await navigator.mediaDevices.getUserMedia({
                video: true
            });

            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                streamRef.current = stream;
                await videoRef.current.play().catch(e => console.warn("Video play failed:", e));
            }

            const sid = `live-${Date.now()}`;
            setSessionId(sid);
            setIsStreaming(true);

        } catch (err) {
            console.error('Camera Error:', err);
            setError(err.name === 'NotAllowedError' ? 'Permission denied.' : `Camera error: ${err.message}`);
        }
    };

    const startSimulation = () => {
        setError(null);
        setDetections([]);
        setChartData([]);
        const sid = `sim-${Date.now()}`;
        setSessionId(sid);
        setIsStreaming(true);

        const overlay = overlayRef.current;
        const overlayCtx = overlay?.getContext('2d');

        const genders = ['Male', 'Female'];
        const classifications = ['Glance', 'Viewing', 'Engaged', 'Highly Engaged'];

        const simInterval = setInterval(() => {
            if (!isStreamingRef.current) {
                clearInterval(simInterval);
                return;
            }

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
                    const boxColor = isEngaged ? '#22C55E' : '#EF4444';
                    const bgColor = isEngaged ? 'rgba(34, 197, 94, 0.85)' : 'rgba(239, 68, 68, 0.85)';
                    const gender = genders[Math.floor(Math.random() * 2)];
                    const age = Math.floor(Math.random() * 35) + 15;
                    const cls = isEngaged
                        ? classifications[2 + Math.floor(Math.random() * 2)]
                        : classifications[Math.floor(Math.random() * 2)];

                    // Bounding box
                    overlayCtx.save();
                    overlayCtx.shadowColor = boxColor;
                    overlayCtx.shadowBlur = 8;
                    overlayCtx.strokeStyle = boxColor;
                    overlayCtx.lineWidth = 3;
                    overlayCtx.strokeRect(x, y, w, h);
                    overlayCtx.restore();

                    // Corner accents
                    const cornerLen = 10;
                    overlayCtx.strokeStyle = boxColor;
                    overlayCtx.lineWidth = 4;
                    overlayCtx.beginPath(); overlayCtx.moveTo(x, y + cornerLen); overlayCtx.lineTo(x, y); overlayCtx.lineTo(x + cornerLen, y); overlayCtx.stroke();
                    overlayCtx.beginPath(); overlayCtx.moveTo(x + w - cornerLen, y); overlayCtx.lineTo(x + w, y); overlayCtx.lineTo(x + w, y + cornerLen); overlayCtx.stroke();
                    overlayCtx.beginPath(); overlayCtx.moveTo(x, y + h - cornerLen); overlayCtx.lineTo(x, y + h); overlayCtx.lineTo(x + cornerLen, y + h); overlayCtx.stroke();
                    overlayCtx.beginPath(); overlayCtx.moveTo(x + w - cornerLen, y + h); overlayCtx.lineTo(x + w, y + h); overlayCtx.lineTo(x + w, y + h - cornerLen); overlayCtx.stroke();

                    // Label
                    const label = `#${i + 1} ${gender} ${age}y`;
                    overlayCtx.font = 'bold 11px Inter, system-ui, sans-serif';
                    const labelW = overlayCtx.measureText(label).width + 16;
                    overlayCtx.fillStyle = bgColor;
                    overlayCtx.beginPath();
                    overlayCtx.roundRect(x, y - 28, labelW, 26, [6, 6, 0, 0]);
                    overlayCtx.fill();
                    overlayCtx.fillStyle = '#fff';
                    overlayCtx.fillText(label, x + 8, y - 10);

                    simDetections.push({
                        id: i + 1,
                        bbox: [Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h)],
                        gender,
                        age,
                        age_group: age < 18 ? '13-18' : age < 26 ? '19-25' : age < 36 ? '26-35' : '36-50',
                        is_engaged: isEngaged,
                        classification: cls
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
                people: count,
                engaged
            }].slice(-20));
        }, 1500);

        intervalRef.current = simInterval;
    };

    const stopCamera = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(t => t.stop());
            streamRef.current = null;
        }
        if (loopRef.current) clearTimeout(loopRef.current);
        if (intervalRef.current) clearInterval(intervalRef.current);

        setIsStreaming(false);
        setSessionId(null);
        setDetections([]);
        isProcessingRef.current = false;

        if (overlayRef.current) {
            const ctx = overlayRef.current.getContext('2d');
            ctx?.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-text-dark flex items-center gap-2">
                    <Activity className="text-primary" /> Live Crowd Analysis
                </h2>
                {isStreaming && (
                    <div className="flex items-center gap-2 text-red-500 animate-pulse">
                        <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                        <span className="text-xs font-bold uppercase tracking-widest">Live</span>
                    </div>
                )}
            </div>

            {/* Main grid: Video + Details Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Video Feed — takes 2 cols */}
                <div className="lg:col-span-2 glass rounded-3xl p-6 shadow-2xl relative overflow-hidden bg-white/40">
                    <div className="relative aspect-video bg-slate-900 rounded-2xl overflow-hidden group shadow-inner">
                        {/* Always render video so ref is never null when starting camera */}
                        <video 
                            ref={videoRef} 
                            autoPlay 
                            playsInline 
                            muted 
                            className={`w-full h-full object-cover ${sessionId?.startsWith('sim-') ? 'hidden' : ''}`} 
                        />
                        
                        {!isStreaming && (
                            <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center text-slate-500 space-y-4 z-20">
                                <VideoOff size={64} className="opacity-20" />
                                <p className="font-medium tracking-tight">Camera in Standby Mode</p>
                                <p className="text-xs text-slate-400">Click Start Stream or Mock to begin</p>
                            </div>
                        )}
                        
                        {sessionId?.startsWith('sim-') ? (
                            <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-800 z-10">
                                <canvas ref={overlayRef} className="absolute inset-0 w-full h-full" />
                                <div className="absolute top-4 left-4 z-20">
                                    <div className="glass-dark rounded-xl px-4 py-2 backdrop-blur-xl border border-white/10">
                                        <div className="flex items-center gap-2 text-white">
                                            <Zap size={14} className="text-yellow-400" />
                                            <span className="text-xs font-bold uppercase tracking-widest">Simulation</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <canvas ref={overlayRef} className="absolute inset-0 w-full h-full pointer-events-none z-10" />
                        )}

                        {isStreaming && (
                            <div className="absolute bottom-4 left-4 glass-dark rounded-xl px-4 py-2 z-20 backdrop-blur-xl border border-white/10">
                                <div className="flex items-center gap-3 text-white">
                                    <Users size={18} className="text-primary" />
                                    <span className="text-sm font-bold tracking-tight">{metrics.peopleCount} Detected</span>
                                    <span className="text-slate-400">|</span>
                                    <span className="text-sm text-green-400 font-bold">{metrics.engagementScore}% Engaged</span>
                                </div>
                            </div>
                        )}
                    </div>

                    <canvas ref={canvasRef} className="hidden" />

                    <div className="mt-6 flex gap-3 justify-center">
                        {!isStreaming ? (
                            <>
                                <button onClick={startCamera} className="btn-primary px-8 flex items-center gap-2 group">
                                    <Video size={18} className="group-hover:rotate-12 transition-transform" /> Start Stream
                                </button>
                                <button onClick={startSimulation} className="bg-slate-800 hover:bg-slate-700 text-white font-bold py-3 px-8 rounded-2xl transition-all flex items-center gap-2">
                                    <Activity size={18} /> Mock
                                </button>
                            </>
                        ) : (
                            <button onClick={stopCamera} className="bg-red-500 hover:bg-red-600 text-white font-bold py-3 px-8 rounded-2xl transition-all shadow-lg shadow-red-500/30 flex items-center gap-2">
                                <VideoOff size={18} /> Terminate
                            </button>
                        )}
                    </div>

                    {error && (
                        <div className="mt-4 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-center gap-3 text-red-600 animate-slide-up">
                            <AlertCircle size={20} /> <span className="text-sm font-semibold">{error}</span>
                        </div>
                    )}
                </div>

                {/* Detection Details Sidebar — 1 col */}
                <div className="space-y-4">
                    {/* Summary Metrics */}
                    <div className="grid grid-cols-2 gap-3">
                        <MetricCard value={metrics.peopleCount} label="Total People" icon={<Users />} color="bg-primary" />
                        <MetricCard value={`${metrics.engagementScore}%`} label="Engaged" icon={<Activity />} color="bg-green-500" />
                        <MetricCard value={metrics.maleCount} label="Male" icon={<UserCheck />} color="bg-indigo-500" />
                        <MetricCard value={metrics.femaleCount} label="Female" icon={<UserCheck />} color="bg-pink-500" />
                    </div>

                    {/* Person Details List */}
                    <div className="glass rounded-3xl p-5 shadow-xl bg-white/50 border border-white">
                        <div className="flex items-center gap-2 mb-4">
                            <Scan size={16} className="text-primary" />
                            <p className="text-xs font-black uppercase text-slate-400 tracking-widest">Detected Persons</p>
                        </div>
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                            {detections.length === 0 ? (
                                <div className="text-center py-8 text-slate-400">
                                    <Users size={32} className="mx-auto mb-2 opacity-30" />
                                    <p className="text-xs">No detections yet</p>
                                </div>
                            ) : (
                                detections.map((det, i) => (
                                    <PersonCard key={det.id || i} detection={det} />
                                ))
                            )}
                        </div>
                    </div>

                    {/* Live Chart */}
                    <div className="glass rounded-3xl p-5 shadow-xl bg-white/50 border border-white">
                        <p className="text-xs font-black uppercase text-slate-400 tracking-widest mb-3">Traffic Momentum</p>
                        <div className="h-36">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={chartData}>
                                    <CartesianGrid strokeDasharray="5 5" vertical={false} stroke="#f1f5f9" />
                                    <XAxis dataKey="time" hide />
                                    <YAxis hide domain={[0, 'auto']} />
                                    <Tooltip contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)' }} />
                                    <Line type="monotone" dataKey="people" stroke="#F15A4A" strokeWidth={3} dot={false} animationDuration={400} name="People" />
                                    <Line type="monotone" dataKey="engaged" stroke="#22C55E" strokeWidth={3} dot={false} animationDuration={400} name="Engaged" />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

/** Individual person detection card */
function PersonCard({ detection }) {
    const isEngaged = detection.is_engaged;
    const borderColor = isEngaged ? 'border-l-green-500' : 'border-l-red-400';
    const dotColor = isEngaged ? 'bg-green-500' : 'bg-red-400';
    const statusText = detection.classification || (isEngaged ? 'Engaged' : 'Viewing');

    return (
        <div className={`flex items-center gap-3 p-3 rounded-xl bg-white/70 border-l-4 ${borderColor} transition-all hover:shadow-md`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-black ${isEngaged ? 'bg-green-500' : 'bg-red-400'}`}>
                {detection.id}
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-800">{detection.gender || '—'}</span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs text-slate-500">{detection.age || '?'}y</span>
                    {detection.age_group && (
                        <>
                            <span className="text-xs text-slate-400">•</span>
                            <span className="text-xs text-slate-500">{detection.age_group}</span>
                        </>
                    )}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`}></span>
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${isEngaged ? 'text-green-600' : 'text-red-500'}`}>
                        {statusText}
                    </span>
                </div>
            </div>
        </div>
    );
}

/** Small metric card */
function MetricCard({ value, label, icon, color }) {
    return (
        <div className="glass rounded-2xl p-4 flex items-center gap-3 border border-white bg-white/30 backdrop-blur-md">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-lg ${color}`}>
                {React.cloneElement(icon, { size: 16 })}
            </div>
            <div>
                <p className="text-xl font-black text-slate-800 tracking-tight leading-none">{value}</p>
                <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest leading-none mt-1">{label}</p>
            </div>
        </div>
    );
}

export default LiveFeed;
