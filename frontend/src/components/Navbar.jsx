import React, { useState } from 'react';
import { BarChart3, Menu, X } from 'lucide-react';

function Navbar() {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    return (
        <nav className="fixed top-0 left-0 right-0 z-[100]" style={{
            backgroundColor: 'var(--bg-cream)',
            borderBottom: 'var(--border-heavy)'
        }}>
            <div className="w-full mx-auto" style={{ maxWidth: '1400px', padding: '0 6vw' }}>
                <div className="flex items-center justify-between h-20">
                    {/* Logo */}
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center"
                            style={{ backgroundColor: 'var(--bauhaus-blue)', border: 'var(--border-heavy)' }}>
                            <BarChart3 className="h-5 w-5 text-white" />
                        </div>
                        <span className="font-black text-xl tracking-tight uppercase hidden sm:block"
                            style={{ color: 'var(--ink)' }}>
                            AdVision
                        </span>
                    </div>

                    {/* Desktop Navigation */}
                    <div className="hidden md:flex flex-row items-center gap-8">
                        <a href="#" className="text-sm font-bold uppercase tracking-wider hover:underline decoration-2 underline-offset-4 transition-all"
                            style={{ color: 'var(--ink)' }}>
                            Features
                        </a>
                        <a href="#" className="text-sm font-bold uppercase tracking-wider hover:underline decoration-2 underline-offset-4 transition-all"
                            style={{ color: 'var(--ink)' }}>
                            Pricing
                        </a>
                        <a href="#" className="text-sm font-bold uppercase tracking-wider hover:underline decoration-2 underline-offset-4 transition-all"
                            style={{ color: 'var(--ink)' }}>
                            Docs
                        </a>

                        <button className="btn-bauhaus">
                            Start →
                        </button>
                    </div>

                    {/* Mobile Menu Toggle */}
                    <div className="md:hidden">
                        <button
                            className="p-2 rounded-xl"
                            style={{ border: 'var(--border-heavy)', backgroundColor: 'var(--bg-white)' }}
                            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        >
                            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
                        </button>
                    </div>
                </div>

                {/* Mobile Navigation */}
                {mobileMenuOpen && (
                    <div className="md:hidden pb-6 animate-fade-in">
                        <div className="flex flex-col gap-3 pt-4" style={{ borderTop: 'var(--border-heavy)' }}>
                            <a href="#" className="text-sm font-bold uppercase tracking-wider py-2"
                                style={{ color: 'var(--ink)' }}>Features</a>
                            <a href="#" className="text-sm font-bold uppercase tracking-wider py-2"
                                style={{ color: 'var(--ink)' }}>Pricing</a>
                            <a href="#" className="text-sm font-bold uppercase tracking-wider py-2"
                                style={{ color: 'var(--ink)' }}>Docs</a>
                            <button className="btn-bauhaus w-full mt-2">
                                Start →
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </nav>
    );
}

export default Navbar;
