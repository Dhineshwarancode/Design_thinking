import React from 'react';
import { TrendingUp, Users, Eye, Zap } from 'lucide-react';

function Hero() {
    return (
        <section className="relative overflow-hidden" style={{ 
            backgroundColor: 'var(--bg-cream)', 
            paddingTop: '180px', 
            paddingBottom: '80px',
            borderTop: '4px solid var(--bauhaus-yellow)' 
        }}>
            <div className="w-full mx-auto relative z-10" style={{ maxWidth: '1400px', padding: '0 6vw' }}>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
                    
                    {/* Left: Typography */}
                    <div className="flex flex-col items-start animate-slide-up">
                        {/* Badge */}
                        <div className="badge-bauhaus badge-blue mb-8">
                            <Zap size={12} />
                            AI-Powered
                        </div>

                        {/* Headline */}
                        <h1 className="text-5xl sm:text-6xl lg:text-7xl font-black uppercase leading-[0.9] tracking-tight mb-6"
                            style={{ color: 'var(--ink)' }}>
                            Billboard
                            <br />
                            Analytics
                            <br />
                            <span style={{ color: 'var(--bauhaus-blue)' }}>Like Never</span>
                            <br />
                            <span style={{ color: 'var(--bauhaus-red)' }}>Before</span>
                        </h1>

                        {/* Subtitle */}
                        <p className="text-base sm:text-lg max-w-md mb-10 leading-relaxed" style={{ color: 'var(--ink-light)' }}>
                            Get TV TRP-like insights for your outdoor
                            advertising campaigns. Know exactly who watched,
                            when they watched, and how they engaged.
                        </p>

                        {/* CTA Buttons */}
                        <div className="flex flex-col sm:flex-row gap-4">
                            <button className="btn-bauhaus text-base px-8 py-4">
                                <Eye size={18} /> Start →
                            </button>
                            <button className="btn-bauhaus-outline text-base px-8 py-4">
                                <TrendingUp size={18} /> Demo
                            </button>
                        </div>
                    </div>

                    {/* Right: Geometric Art */}
                    <div className="relative hidden lg:flex items-center justify-center" style={{ minHeight: '420px' }}>
                        {/* Large Blue Circle */}
                        <div className="absolute animate-float" style={{
                            width: '240px', height: '240px',
                            backgroundColor: 'var(--bauhaus-blue)',
                            borderRadius: '50%',
                            border: 'var(--border-heavy)',
                            top: '10px', right: '40px',
                            zIndex: 2,
                        }}></div>

                        {/* Red Half-Circle */}
                        <div className="absolute" style={{
                            width: '180px', height: '90px',
                            backgroundColor: 'var(--bauhaus-red)',
                            borderRadius: '180px 180px 0 0',
                            border: 'var(--border-heavy)',
                            borderBottom: 'none',
                            bottom: '40px', left: '20px',
                            zIndex: 3,
                        }}></div>

                        {/* Yellow Rectangle */}
                        <div className="absolute" style={{
                            width: '120px', height: '160px',
                            backgroundColor: 'var(--bauhaus-yellow)',
                            border: 'var(--border-heavy)',
                            borderRadius: '12px',
                            top: '60px', left: '80px',
                            zIndex: 1,
                            transform: 'rotate(-6deg)',
                        }}></div>

                        {/* Black Square */}
                        <div className="absolute" style={{
                            width: '100px', height: '100px',
                            backgroundColor: 'var(--ink)',
                            borderRadius: '16px',
                            bottom: '20px', right: '80px',
                            zIndex: 4,
                        }}></div>

                        {/* Small Blue Circle */}
                        <div className="absolute animate-float" style={{
                            width: '60px', height: '60px',
                            backgroundColor: 'var(--bauhaus-blue)',
                            borderRadius: '50%',
                            border: 'var(--border-heavy)',
                            top: '280px', right: '160px',
                            zIndex: 5,
                            animationDelay: '1.5s',
                        }}></div>
                    </div>
                </div>

                {/* Stats Row */}
                <div className="mt-16 grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-4xl">
                    <div className="card-bauhaus p-6 text-center animate-slide-up" style={{ animationDelay: '0.1s' }}>
                        <div className="flex items-center justify-center gap-3 mb-2">
                            <Users size={24} style={{ color: 'var(--bauhaus-blue)' }} />
                            <span className="text-3xl font-black" style={{ color: 'var(--ink)' }}>1M+</span>
                        </div>
                        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--ink-muted)' }}>Viewers Analyzed</p>
                    </div>

                    <div className="card-bauhaus p-6 text-center animate-slide-up" style={{ animationDelay: '0.2s' }}>
                        <div className="flex items-center justify-center gap-3 mb-2">
                            <Eye size={24} style={{ color: 'var(--bauhaus-red)' }} />
                            <span className="text-3xl font-black" style={{ color: 'var(--ink)' }}>95%</span>
                        </div>
                        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--ink-muted)' }}>Detection Accuracy</p>
                    </div>

                    <div className="card-bauhaus p-6 text-center animate-slide-up" style={{ animationDelay: '0.3s' }}>
                        <div className="flex items-center justify-center gap-3 mb-2">
                            <TrendingUp size={24} style={{ color: 'var(--bauhaus-yellow)' }} />
                            <span className="text-3xl font-black" style={{ color: 'var(--ink)' }}>Real-time</span>
                        </div>
                        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--ink-muted)' }}>Live Analytics</p>
                    </div>
                </div>
            </div>
        </section>
    );
}

export default Hero;
