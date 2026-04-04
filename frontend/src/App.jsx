import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { BrowserRouter, Routes, Route, useNavigate, useParams } from 'react-router-dom';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import TabNavigation from './components/TabNavigation';
import VideoUpload from './components/VideoUpload';
import LiveFeed from './components/LiveFeed';
import Dashboard from './components/Dashboard';
import HistoryTable from './components/HistoryTable';
import VideoDetail from './pages/VideoDetail';
import Chatbot from './components/Chatbot';


const API_URL = '';

function AppContent() {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [socket, setSocket] = useState(null);
    const [analytics, setAnalytics] = useState([]);
    const [jobs, setJobs] = useState([]);
    const [liveData, setLiveData] = useState(null);

    console.log('🔗 App: Current Path:', window.location.pathname);

    useEffect(() => {
        const newSocket = io({
            path: '/socket.io',
            transports: ['websocket', 'polling'],
            timeout: 10000,
        });

        newSocket.on('connect', () => {
            console.log('🔌 Connected to server');
        });

        newSocket.on('jobs:list', (data) => {
            setJobs(data);
        });

        newSocket.on('job:created', (job) => {
            setJobs(prev => [...prev, job]);
        });

        newSocket.on('job:status', (update) => {
            setJobs(prev => prev.map(j =>
                j.videoId === update.videoId ? { ...j, ...update } : j
            ));
        });

        newSocket.on('job:progress', (update) => {
            setJobs(prev => prev.map(j =>
                j.videoId === update.videoId ? { ...j, progress: update.progress } : j
            ));
        });

        newSocket.on('analytics:update', (data) => {
            fetchAnalytics();
        });

        newSocket.on('livefeed:update', (data) => {
            setLiveData(data);
        });

        setSocket(newSocket);

        return () => newSocket.close();
    }, []);

    const fetchAnalytics = async () => {
        try {
            const response = await fetch(`${API_URL}/api/analytics`);
            const result = await response.json();
            if (result.success) {
                setAnalytics(result.data);
            }
        } catch (error) {
            console.error('Failed to fetch analytics:', error);
        }
    };

    useEffect(() => {
        fetchAnalytics();
    }, []);

    const renderTabs = () => (
        <>
            <TabNavigation activeTab={activeTab} setActiveTab={setActiveTab} />
            <div className="w-full mt-16 animate-fade-in" style={{ marginTop: '64px' }}>
                {(() => {
                    switch (activeTab) {
                        case 'upload':
                            return <VideoUpload jobs={jobs} onUploadComplete={fetchAnalytics} />;
                        case 'live':
                            return <LiveFeed liveData={liveData} socket={socket} />;
                        case 'history':
                            return <HistoryTable analytics={analytics} />;
                        case 'dashboard':
                        default:
                            return <Dashboard analytics={analytics} />;
                    }
                })()}
            </div>
        </>
    );

    return (
        <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-cream)', color: 'var(--ink)' }}>
            <Navbar />
            <Hero />

            <div className="w-full mx-auto flex-grow" style={{ maxWidth: '1400px', padding: '0 6vw' }}>
                <main className="py-10 relative z-10 w-full">
                    <Routes>
                        <Route path="/" element={renderTabs()} />
                        <Route path="/video/:id" element={<VideoDetail />} />
                    </Routes>
                </main>
            </div>

            {/* Footer */}
            <footer className="py-8 mt-16" style={{ borderTop: 'var(--border-heavy)' }}>
                <div className="w-full mx-auto text-center" style={{ maxWidth: '1400px', padding: '0 6vw' }}>
                    <p className="text-sm font-bold uppercase tracking-widest" style={{ color: 'var(--ink-muted)' }}>
                        <span style={{ color: 'var(--ink)' }}>AdVision</span>
                        {' '}Analytics © {new Date().getFullYear()}
                    </p>
                </div>
            </footer>
            
            <Chatbot />
        </div>
    );
}

function App() {
    return (
        <BrowserRouter>
            <AppContent />
        </BrowserRouter>
    );
}

export default App;
