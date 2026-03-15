import React from 'react';
import { TrendingUp, Users, Eye } from 'lucide-react';

function Hero() {
    return (
        <section className="gradient-hero pt-24 pb-32 relative overflow-hidden">
            {/* Background decoration */}
            <div className="absolute inset-0 overflow-hidden">
                <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary/20 rounded-full blur-3xl"></div>
                <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-accent-blue/20 rounded-full blur-3xl"></div>
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                <div className="text-center">
                    {/* Headline */}
                    <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white mb-6 animate-fade-in">
                        Billboard Analytics
                        <span className="block text-primary mt-2">Like Never Before</span>
                    </h1>

                    {/* Subtitle */}
                    <p className="text-lg sm:text-xl text-white/80 max-w-3xl mx-auto mb-10 animate-slide-up">
                        Get TV TRP-like insights for your outdoor advertising campaigns.
                        Know exactly who watched, when they watched, and how they engaged
                        with your billboards.
                    </p>

                    {/* CTA Buttons */}
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-slide-up">
                        <button className="btn-primary text-lg px-8 py-4 flex items-center gap-2">
                            <Eye size={20} />
                            Start Analyzing
                        </button>
                        <button className="bg-white/10 text-white font-semibold py-4 px-8 rounded-full hover:bg-white/20 transition-all duration-300 flex items-center gap-2">
                            <TrendingUp size={20} />
                            View Demo
                        </button>
                    </div>

                    {/* Stats */}
                    <div className="mt-16 grid grid-cols-1 sm:grid-cols-3 gap-8 max-w-3xl mx-auto">
                        <div className="text-center">
                            <div className="flex items-center justify-center mb-2">
                                <Users className="text-primary mr-2" size={24} />
                                <span className="text-3xl font-bold text-white">1M+</span>
                            </div>
                            <p className="text-white/60 text-sm">Viewers Analyzed</p>
                        </div>
                        <div className="text-center">
                            <div className="flex items-center justify-center mb-2">
                                <Eye className="text-primary mr-2" size={24} />
                                <span className="text-3xl font-bold text-white">95%</span>
                            </div>
                            <p className="text-white/60 text-sm">Detection Accuracy</p>
                        </div>
                        <div className="text-center">
                            <div className="flex items-center justify-center mb-2">
                                <TrendingUp className="text-primary mr-2" size={24} />
                                <span className="text-3xl font-bold text-white">Real-time</span>
                            </div>
                            <p className="text-white/60 text-sm">Live Analytics</p>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

export default Hero;
