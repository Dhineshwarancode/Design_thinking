import { BarChart3, Menu, X } from 'lucide-react';
import React, { useState } from 'react';

function Navbar() {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    return (
        <nav className="glass-dark fixed top-0 left-0 right-0 z-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-16">
                    {/* Logo */}
                    <div className="flex items-center space-x-3">
                        <div className="gradient-primary p-2 rounded-lg">
                            <BarChart3 className="h-6 w-6 text-white" />
                        </div>
                        <span className="text-white font-bold text-lg hidden sm:block">
                            AdVision Analytics
                        </span>
                    </div>

                    {/* Desktop Navigation */}
                    <div className="hidden md:flex items-center space-x-6">
                        <a href="#" className="text-white/80 hover:text-white transition-colors text-sm font-medium">
                            Features
                        </a>
                        <a href="#" className="text-white/80 hover:text-white transition-colors text-sm font-medium">
                            Pricing
                        </a>
                        <a href="#" className="text-white/80 hover:text-white transition-colors text-sm font-medium">
                            Documentation
                        </a>
                        <button className="btn-primary text-sm py-2 px-4">
                            Get Started
                        </button>
                    </div>

                    {/* Mobile menu button */}
                    <button
                        className="md:hidden text-white p-2"
                        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                    >
                        {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
                    </button>
                </div>

                {/* Mobile Navigation */}
                {mobileMenuOpen && (
                    <div className="md:hidden pb-4 animate-fade-in">
                        <div className="flex flex-col space-y-3">
                            <a href="#" className="text-white/80 hover:text-white transition-colors text-sm font-medium py-2">
                                Features
                            </a>
                            <a href="#" className="text-white/80 hover:text-white transition-colors text-sm font-medium py-2">
                                Pricing
                            </a>
                            <a href="#" className="text-white/80 hover:text-white transition-colors text-sm font-medium py-2">
                                Documentation
                            </a>
                            <button className="btn-primary text-sm py-2 px-4 w-full">
                                Get Started
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </nav>
    );
}

export default Navbar;
