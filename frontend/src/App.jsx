import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import TabNavigation from './components/TabNavigation';
import VideoUpload from './components/VideoUpload';
import LiveFeed from './components/LiveFeed';
import Dashboard from './components/Dashboard';
import HistoryTable from './components/HistoryTable';

const API_URL = ''; // Use relative path for Vite proxy

function App() {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [socket, setSocket] = useState(null);
    const [analytics, setAnalytics] = useState([]);
    const [jobs, setJobs] = useState([]);
    const [liveData, setLiveData] = useState(null);

    // Initialize Socket.IO connection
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

    // Fetch analytics data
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

    const renderContent = () => {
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
    };

    return (
        <div className="min-h-screen bg-bg-light">
            <Navbar />
            <Hero />

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 -mt-16 relative z-10">
                <TabNavigation activeTab={activeTab} setActiveTab={setActiveTab} />

                <div className="tab-content mt-6">
                    {renderContent()}
                </div>
            </main>

            <footer className="bg-dark-overlay text-white py-8 mt-16">
                <div className="max-w-7xl mx-auto px-4 text-center">
                    <p className="text-sm opacity-70">
                        Crowd-Based Outdoor Advertising Analytics © 2026 |
                        Advertiser-Grade Insights Like TV TRP
                    </p>
                </div>
            </footer>
        </div>
    );
}

export default App;
