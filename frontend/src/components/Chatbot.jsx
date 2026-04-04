import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, X, Send, Bot, User } from 'lucide-react';

const Chatbot = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    { id: 1, text: "Hi! I'm your Billboard Insights AI. Ask me about today's performance, yesterday's stats, or general suggestions for your ads!", sender: 'bot' }
  ]);
  const [inputVal, setInputVal] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!inputVal.trim()) return;

    const userMessage = { id: Date.now(), text: inputVal, sender: 'user' };
    setMessages(prev => [...prev, userMessage]);
    setInputVal('');
    setIsTyping(true);

    try {
      const PORT = 5000;
      const API_URL = `http://localhost:${PORT}/api/chat`;
      
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage.text })
      });

      const data = await res.json();
      
      if (data.reply) {
        setMessages(prev => [...prev, { id: Date.now() + 1, text: data.reply, sender: 'bot' }]);
      } else {
        setMessages(prev => [...prev, { id: Date.now() + 1, text: "Sorry, I couldn't reach the server.", sender: 'bot' }]);
      }
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, { id: Date.now() + 1, text: "Error connecting to AI service.", sender: 'bot' }]);
    } finally {
      setIsTyping(false);
    }
  };

  const formatMessageString = (text) => {
    const parts = text.split(/(\*\*.*?\*\*|- .*?\n)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-semibold text-purple-300" style={{ fontWeight: 600 }}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('- ')) {
        return <li key={i} style={{ marginLeft: '12px', listStyleType: 'disc' }} className="mb-1">{part.substring(2)}</li>;
      }
      return <span key={i}>{part}</span>;
    });
  };

  return (
    <div style={{ position: 'fixed', bottom: '32px', right: '32px', zIndex: 99999, display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.95 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            style={{ 
              marginBottom: '20px',
              width: '380px',
              borderRadius: '20px',
              overflow: 'hidden',
              background: 'linear-gradient(145deg, #130f30 0%, #2b2656 50%, #1c1c30 100%)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.6), 0 0 20px rgba(138, 43, 226, 0.25)',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            {/* Header */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(10px)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'rgba(168,85,247,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(168,85,247,0.4)', boxShadow: '0 0 10px rgba(168,85,247,0.4)' }}>
                  <Bot size={20} color="#d8b4fe" />
                </div>
                <div>
                  <h3 style={{ fontWeight: 'bold', color: 'white', fontSize: '15px', margin: '0 0 2px 0', lineHeight: 1.1 }}>Billboard Insights AI</h3>
                  <p style={{ color: '#4ade80', fontSize: '11px', margin: 0, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#22c55e', display: 'inline-block' }} className="animate-pulse"></span> Online
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsOpen(false)}
                style={{ background: 'rgba(255,255,255,0.05)', border: 'none', borderRadius: '50%', padding: '6px', cursor: 'pointer', color: 'rgba(255,255,255,0.6)', transition: 'all 0.2s' }}
                onMouseOver={(e) => { e.currentTarget.style.color = 'white'; e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; }}
                onMouseOut={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.6)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Messages Area */}
            <div className="custom-scrollbar" style={{ padding: '20px', height: '400px', maxHeight: 'calc(100vh - 240px)', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px', backgroundColor: 'rgba(0,0,0,0.15)' }}>
              {messages.map((msg) => (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={msg.id} 
                  style={{ 
                    display: 'flex', 
                    justifyContent: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                    alignItems: 'flex-start',
                    gap: '10px'
                  }}
                >
                  {msg.sender === 'bot' && (
                    <div style={{ flexShrink: 0, width: '28px', height: '28px', borderRadius: '50%', backgroundColor: 'rgba(168,85,247,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(168,85,247,0.3)', marginTop: '2px' }}>
                      <Bot size={14} color="#d8b4fe" />
                    </div>
                  )}
                  
                  <div 
                    style={{
                      maxWidth: '75%',
                      borderRadius: '16px',
                      padding: '12px 16px',
                      fontSize: '13.5px',
                      lineHeight: '1.6',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                      whiteSpace: 'pre-line',
                      ...(msg.sender === 'user' 
                        ? { 
                            background: 'linear-gradient(135deg, #9333ea 0%, #4f46e5 100%)', 
                            color: 'white', 
                            borderTopRightRadius: '4px' 
                          } 
                        : { 
                            backgroundColor: 'rgba(255,255,255,0.08)', 
                            color: '#e5e7eb', 
                            borderTopLeftRadius: '4px',
                            border: '1px solid rgba(255,255,255,0.1)',
                            backdropFilter: 'blur(4px)'
                          })
                    }}
                  >
                    {msg.sender === 'bot' ? formatMessageString(msg.text) : msg.text}
                  </div>
                </motion.div>
              ))}
              
              {isTyping && (
                <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', gap: '10px' }}>
                  <div style={{ flexShrink: 0, width: '28px', height: '28px', borderRadius: '50%', backgroundColor: 'rgba(168,85,247,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(168,85,247,0.3)' }}>
                    <Bot size={14} color="#d8b4fe" />
                  </div>
                  <div style={{ backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: '16px', borderTopLeftRadius: '4px', padding: '12px 16px', display: 'flex', gap: '6px', alignItems: 'center', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 2px 6px rgba(0,0,0,0.1)' }}>
                    <motion.div animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0 }} style={{ width: '6px', height: '6px', backgroundColor: '#c084fc', borderRadius: '50%' }} />
                    <motion.div animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.15 }} style={{ width: '6px', height: '6px', backgroundColor: '#c084fc', borderRadius: '50%' }} />
                    <motion.div animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.3 }} style={{ width: '6px', height: '6px', backgroundColor: '#c084fc', borderRadius: '50%' }} />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} style={{ height: '4px' }} />
            </div>

            {/* Input Area */}
            <form onSubmit={handleSend} style={{ padding: '16px', backgroundColor: 'rgba(0,0,0,0.4)', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', gap: '12px', alignItems: 'center', backdropFilter: 'blur(12px)' }}>
              <div style={{ position: 'relative', flexGrow: 1 }}>
                <input
                  type="text"
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                  placeholder="Ask about your metrics..."
                  style={{ width: '100%', backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '24px', padding: '12px 20px', fontSize: '13px', color: 'white', outline: 'none', transition: 'all 0.2s', boxSizing: 'border-box' }}
                  onFocus={(e) => { e.target.style.borderColor = 'rgba(168,85,247,0.6)'; e.target.style.boxShadow = '0 0 0 1px rgba(168,85,247,0.6)'; }}
                  onBlur={(e) => { e.target.style.borderColor = 'rgba(255,255,255,0.1)'; e.target.style.boxShadow = 'none'; }}
                />
              </div>
              <button 
                type="submit"
                disabled={!inputVal.trim()}
                style={{ 
                  width: '42px', height: '42px', borderRadius: '50%', background: 'linear-gradient(135deg, #a855f7 0%, #4f46e5 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', border: 'none', cursor: inputVal.trim() ? 'pointer' : 'not-allowed', opacity: inputVal.trim() ? 1 : 0.5, transition: 'all 0.2s', flexShrink: 0
                }}
                onMouseOver={(e) => inputVal.trim() && (e.currentTarget.style.boxShadow = '0 0 15px rgba(168,85,247,0.6)')}
                onMouseOut={(e) => (e.currentTarget.style.boxShadow = 'none')}
              >
                <Send size={18} style={{ marginLeft: '2px' }} />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'linear-gradient(135deg, #9333ea 0%, #4338ca 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', border: '1px solid rgba(192,132,252,0.4)', cursor: 'pointer', zIndex: 99999, position: 'relative', boxShadow: '0 10px 25px rgba(139,92,246,0.5)' }}
      >
        {isOpen ? <X size={28} /> : <MessageSquare size={28} />}
        {!isOpen && (
           <span className="animate-pulse" style={{ position: 'absolute', top: 0, right: 0, width: '14px', height: '14px', backgroundColor: '#ef4444', borderRadius: '50%', border: '2px solid #312e81' }}></span>
        )}
      </motion.button>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 5px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: rgba(0,0,0,0.15); border-radius: 10px; margin: 5px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.3); }
        input::placeholder { color: rgba(255,255,255,0.4); }
      `}} />
    </div>
  );
};

export default Chatbot;
