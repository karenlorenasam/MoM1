import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Play,
  Upload,
  FileText,
  Settings,
  Sparkles,
  ArrowRight,
  Menu,
  X,
  Volume2,
  ListRestart,
  CheckCircle2,
  Clock,
  ChevronRight,
  Shield,
  Layers,
  Sparkle,
  FileDown
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'upload' | 'live' | 'templates'>('upload');
  
  // Interactive Simulator States
  const [simState, setSimState] = useState<'idle' | 'uploading' | 'processing' | 'done'>('idle');
  const [liveState, setLiveState] = useState<'idle' | 'streaming' | 'completed'>('idle');
  const [liveTranscript, setLiveTranscript] = useState<Array<{ speaker: string; text: string; timestamp: string }>>([]);
  const [liveSummary, setLiveSummary] = useState<string[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<'senate' | 'executive' | 'board'>('senate');
  const [audioFile, setAudioFile] = useState<string | null>(null);
  
  // For live stream simulation interval
  const liveIntervalRef = useRef<any>(null);

  // Form Concierge Access
  const [conciergeName, setConciergeName] = useState('');
  const [conciergeEmail, setConciergeEmail] = useState('');
  const [conciergeOrg, setConciergeOrg] = useState('');
  const [conciergeStatus, setConciergeStatus] = useState<'idle' | 'sending' | 'success'>('idle');

  // Smooth scroll helper
  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Handle entering app
  const handleEnterWorkspace = () => {
    if (user) {
      if (user.role === 'Admin') navigate('/admin');
      else if (user.role === 'Meeting Organizer') navigate('/organizer');
      else navigate('/participant');
    } else {
      navigate('/login');
    }
  };

  // Simulate Audio Upload
  const triggerAudioUpload = () => {
    setSimState('uploading');
    setAudioFile("board_meeting_q2_raw.mp3");
    
    setTimeout(() => {
      setSimState('processing');
      setTimeout(() => {
        setSimState('done');
      }, 3000);
    }, 1500);
  };

  // Reset Audio Upload Simulator
  const resetUploadSim = () => {
    setSimState('idle');
    setAudioFile(null);
  };

  // Simulate Live WebSocket Stream
  const startLiveMeetingSim = () => {
    if (liveIntervalRef.current) clearInterval(liveIntervalRef.current);
    
    setLiveState('streaming');
    setLiveTranscript([]);
    setLiveSummary([]);
    
    const statements = [
      { speaker: "Dr. Joyce (Chair)", text: "Good morning colleagues. Let us begin the Senatus Review for the academic curriculum update.", timestamp: "11:15:02" },
      { speaker: "Prof. Rahul", text: "I have reviewed the syllabus proposals. Computer Science modules require 12 hours of practical lab additions.", timestamp: "11:15:20" },
      { speaker: "Dean Sarah", text: "We have the budget allocated for the lab hours, but we need scheduling approval from the administration.", timestamp: "11:15:45" },
      { speaker: "Dr. Joyce (Chair)", text: "Understood. Let's record a resolution to approve the curriculum subject to scheduling confirmation by June 15th.", timestamp: "11:16:10" }
    ];

    const summaries = [
      "Curriculum review initiated by Dr. Joyce.",
      "Prof. Rahul requested 12 practical lab hours for Computer Science.",
      "Dean Sarah confirmed budget availability, pending scheduling approval.",
      "Resolution approved conditionally, target deadline: June 15th."
    ];

    let index = 0;
    liveIntervalRef.current = setInterval(() => {
      if (index < statements.length) {
        setLiveTranscript(prev => [...prev, statements[index]]);
        setLiveSummary(prev => [...prev, summaries[index]]);
        index++;
      } else {
        setLiveState('completed');
        if (liveIntervalRef.current) clearInterval(liveIntervalRef.current);
      }
    }, 2000);
  };

  // Clean up interval
  useEffect(() => {
    return () => {
      if (liveIntervalRef.current) clearInterval(liveIntervalRef.current);
    };
  }, []);

  // Concierge Form submission
  const handleConciergeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setConciergeStatus('sending');
    setTimeout(() => {
      setConciergeStatus('success');
      setConciergeName('');
      setConciergeEmail('');
      setConciergeOrg('');
      setTimeout(() => setConciergeStatus('idle'), 4000);
    }, 2000);
  };

  return (
    <div className="min-h-screen bg-luxury-cream text-luxury-charcoal font-sans selection:bg-luxury-terracotta selection:text-white overflow-x-hidden">
      
      {/* 1. ELEGANT NAVBAR */}
      <nav className="fixed top-0 left-0 w-full z-50 transition-all duration-300 glass-nav">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 py-5 flex items-center justify-between">
          
          {/* Logo brand monogram */}
          <button onClick={() => scrollToSection('hero')} className="flex items-center space-x-3 cursor-pointer group">
            <span className="w-10 h-10 rounded-full flex items-center justify-center bg-luxury-navy border-[0.5px] border-luxury-gold text-luxury-cream font-serif text-lg font-bold shadow-md group-hover:border-luxury-terracotta transition-colors duration-300">
              M
            </span>
            <span className="font-serif text-2xl font-bold tracking-tight text-luxury-navy group-hover:text-luxury-charcoal transition-colors duration-300">
              Meeting<span className="text-luxury-terracotta">Mind</span>
            </span>
          </button>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center space-x-10 text-sm font-medium tracking-wide">
            <button onClick={() => scrollToSection('manifesto')} className="hover:text-luxury-terracotta transition-colors duration-200">Manifesto</button>
            <button onClick={() => scrollToSection('simulator')} className="hover:text-luxury-terracotta transition-colors duration-200">Interactive Tour</button>
            <button onClick={() => scrollToSection('features')} className="hover:text-luxury-terracotta transition-colors duration-200">The Vault</button>
            <button onClick={() => scrollToSection('templates-section')} className="hover:text-luxury-terracotta transition-colors duration-200">Bespoke Templates</button>
            <button onClick={() => scrollToSection('concierge')} className="hover:text-luxury-terracotta transition-colors duration-200">Concierge</button>
          </div>

          {/* Action CTA */}
          <div className="hidden md:flex items-center space-x-4">
            <button 
              onClick={() => navigate('/login')}
              className="text-sm font-medium hover:text-luxury-terracotta transition-colors duration-200 px-3 py-2"
            >
              Sign In
            </button>
            <button
              onClick={handleEnterWorkspace}
              className="px-6 py-2.5 bg-luxury-navy hover:bg-luxury-terracotta text-luxury-cream font-medium text-sm rounded-lg border-[0.5px] border-luxury-gold hover:border-transparent transition-all duration-300 shadow-md transform hover:-translate-y-0.5 active:translate-y-0"
            >
              Enter Workspace
            </button>
          </div>

          {/* Mobile menu trigger */}
          <div className="md:hidden flex items-center">
            <button 
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)} 
              className="text-luxury-navy hover:text-luxury-terracotta transition-colors duration-200"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>

        {/* Mobile menu drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden absolute top-[74px] left-0 w-full bg-luxury-navy text-luxury-cream border-b border-luxury-gold/20 py-8 px-8 flex flex-col space-y-6 shadow-xl animate-fade-in-up">
            <button onClick={() => scrollToSection('manifesto')} className="text-left text-lg font-medium hover:text-luxury-gold transition-colors duration-200">Manifesto</button>
            <button onClick={() => scrollToSection('simulator')} className="text-left text-lg font-medium hover:text-luxury-gold transition-colors duration-200">Interactive Tour</button>
            <button onClick={() => scrollToSection('features')} className="text-left text-lg font-medium hover:text-luxury-gold transition-colors duration-200">The Vault</button>
            <button onClick={() => scrollToSection('templates-section')} className="text-left text-lg font-medium hover:text-luxury-gold transition-colors duration-200">Bespoke Templates</button>
            <button onClick={() => scrollToSection('concierge')} className="text-left text-lg font-medium hover:text-luxury-gold transition-colors duration-200">Concierge</button>
            <div className="border-t border-luxury-gold/10 pt-6 flex flex-col space-y-4">
              <button 
                onClick={() => { setMobileMenuOpen(false); navigate('/login'); }} 
                className="w-full text-center py-2.5 border border-luxury-gold/30 hover:border-luxury-gold rounded-lg text-sm font-medium"
              >
                Sign In
              </button>
              <button 
                onClick={() => { setMobileMenuOpen(false); handleEnterWorkspace(); }} 
                className="w-full text-center py-2.5 bg-luxury-terracotta hover:bg-luxury-gold text-luxury-navy font-bold rounded-lg text-sm transition-all duration-300"
              >
                Enter Workspace
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* 2. HERO SECTION */}
      <section id="hero" className="relative pt-32 pb-24 md:pt-40 md:pb-36 px-6 lg:px-12 max-w-7xl mx-auto overflow-hidden">
        {/* Subtle radial gradients for atmosphere */}
        <div className="absolute top-1/4 right-0 w-[500px] h-[500px] bg-luxury-gold/5 rounded-full blur-3xl pointer-events-none -z-10" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-luxury-terracotta/5 rounded-full blur-3xl pointer-events-none -z-10" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-center">
          
          {/* Hero Content */}
          <div className="lg:col-span-6 space-y-8 animate-fade-in-up">
            
            {/* Elegant tiny badge */}
            <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-luxury-navy/5 border border-luxury-gold/30 text-xs font-semibold tracking-wider text-luxury-navy uppercase">
              <Sparkles size={12} className="text-luxury-terracotta" />
              <span>Executive Grade AI</span>
            </div>

            {/* Editorial Title */}
            <h1 className="font-serif text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-luxury-navy leading-[1.08] lg:leading-[1.05]">
              Aesthetics <br />
              <span className="italic font-light text-luxury-terracotta">of Order.</span> <br />
              Meetings, Refined.
            </h1>

            {/* High-end description */}
            <p className="text-luxury-charcoal/80 text-base md:text-lg leading-relaxed max-w-xl font-light">
              An elite digital environment designed for administrative boardrooms, academic senates, and professional partnerships. Transcribe with pure clarity, organize speaker records, and synthesize perfect Minutes of Meeting.
            </p>

            {/* Dual Actions */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-4">
              <button
                onClick={handleEnterWorkspace}
                className="px-8 py-4 bg-luxury-navy hover:bg-luxury-terracotta text-luxury-cream text-sm font-semibold rounded-lg border-[0.5px] border-luxury-gold hover:border-transparent transition-all duration-300 shadow-lg flex items-center justify-center space-x-3 group"
              >
                <span>Launch Application</span>
                <ArrowRight size={16} className="transform group-hover:translate-x-1 transition-transform" />
              </button>
              
              <button
                onClick={() => scrollToSection('concierge')}
                className="px-8 py-4 bg-transparent border border-luxury-charcoal/30 hover:border-luxury-navy rounded-lg text-sm font-semibold hover:text-luxury-navy transition-all duration-300 text-center"
              >
                Request Concierge Access
              </button>
            </div>

            {/* Subtle proof features */}
            <div className="pt-8 border-t border-luxury-gold/20 grid grid-cols-3 gap-6 text-xs tracking-wider uppercase text-luxury-charcoal/60">
              <div className="space-y-1">
                <span className="block font-bold text-luxury-navy text-lg">99.2%</span>
                <span>Accuracy Rate</span>
              </div>
              <div className="space-y-1">
                <span className="block font-bold text-luxury-navy text-lg">&lt; 3 Sec</span>
                <span>Live Latency</span>
              </div>
              <div className="space-y-1">
                <span className="block font-bold text-luxury-navy text-lg">AES-256</span>
                <span>Data Security</span>
              </div>
            </div>

          </div>

          {/* Hero Image Showcase */}
          <div className="lg:col-span-6 relative">
            <div className="relative rounded-2xl overflow-hidden border-[0.5px] border-luxury-gold/40 shadow-2xl p-2 bg-luxury-cream/80 backdrop-blur-sm">
              <div className="absolute inset-0 border border-luxury-gold/20 rounded-2xl pointer-events-none m-4" />
              <img 
                src="/luxury_meeting_space.png" 
                alt="Executive board room styling representing the luxury aesthetic" 
                className="w-full h-auto rounded-xl object-cover object-center shadow-inner filter brightness-95 contrast-105 hover:scale-[1.01] transition-transform duration-700 ease-out"
                onError={(e) => {
                  // Fallback if image isn't built yet
                  e.currentTarget.src = "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80";
                }}
              />
            </div>
            
            {/* Elegant overlay badge */}
            <div className="absolute -bottom-6 -left-6 bg-luxury-navy text-luxury-cream border-[0.5px] border-luxury-gold px-6 py-4 rounded-xl shadow-xl hidden md:flex items-center space-x-4 max-w-[240px]">
              <div className="w-10 h-10 rounded-full bg-luxury-terracotta flex items-center justify-center text-white shrink-0">
                <Sparkle size={18} />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs text-luxury-gold font-semibold uppercase tracking-wider">Premium Standard</p>
                <p className="font-serif text-sm font-semibold">Tailored for High Offices</p>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* 3. BRAND MANIFESTO SECTION */}
      <section id="manifesto" className="bg-luxury-navy text-luxury-cream py-24 px-6 lg:px-12 border-y-[0.5px] border-luxury-gold/30">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-start">
            
            <div className="lg:col-span-4 space-y-6">
              <span className="text-xs uppercase tracking-widest text-luxury-gold font-bold block">The Philosophy</span>
              <h2 className="font-serif text-4xl md:text-5xl font-bold tracking-tight text-white leading-tight">
                Refining raw voices into executive decisions.
              </h2>
              <div className="w-20 h-[1px] bg-luxury-terracotta" />
            </div>

            <div className="lg:col-span-8 space-y-8 font-light text-luxury-cream/80 text-lg leading-relaxed">
              <p className="font-serif italic text-2xl md:text-3xl text-luxury-gold font-normal leading-normal">
                "In the digital noise of business administration, clarity is the ultimate luxury. True decisions are not made in raw transcriptions, but in the structured analysis of minutes."
              </p>
              <p className="text-base">
                MeetingMind was established to serve councils, administrative cabinets, and corporate leadership who require precise records. We replace the generic, chaotic transcription box with a calm, beautiful layout designed with meticulous typographical hierarchy.
              </p>

              {/* TRANSCRIPT REFINEMENT SLIDER */}
              <div className="pt-8">
                <p className="text-xs uppercase tracking-wider text-luxury-gold font-bold mb-4">Refinement in Action</p>
                <div className="bg-luxury-charcoal/40 rounded-xl border border-luxury-gold/20 p-6 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    
                    {/* Raw Input */}
                    <div className="space-y-3 opacity-60">
                      <div className="flex items-center justify-between text-xs tracking-wider uppercase text-white/50 border-b border-white/10 pb-2">
                        <span>Raw Transcription Stream</span>
                        <span className="text-red-400">Chaotic</span>
                      </div>
                      <p className="text-xs font-mono bg-black/20 p-3 rounded leading-relaxed text-gray-300">
                        [11:02:14] speaker_1: Uh, so basically, yeah, we need to think about the budget for the, you know, the Senatus event, maybe, like, $10,000? Or wait, Dr. Joyce said $12,000, let's just go with that because the catering is expensive, and we need, uh, a projector as well. Let's write that down...
                      </p>
                    </div>

                    {/* Curated Output */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs tracking-wider uppercase text-luxury-gold border-b border-luxury-gold/20 pb-2">
                        <span>MeetingMind Curated Minutes</span>
                        <span className="text-green-400 flex items-center space-x-1"><Sparkles size={10} /> <span>Refined</span></span>
                      </div>
                      <div className="p-3 bg-luxury-navy/60 rounded border border-luxury-gold/15">
                        <p className="font-serif text-sm font-semibold text-white mb-1">§ 1.2 Administrative Allocations</p>
                        <ul className="text-xs list-disc pl-4 space-y-1 text-luxury-cream/90">
                          <li><strong className="text-luxury-gold">Budget:</strong> Confirmed allocation of <strong className="text-white">$12,000</strong> for the upcoming Senatus Conference.</li>
                          <li><strong className="text-luxury-gold">Action:</strong> Dr. Joyce to oversee catering logistics and presentation system acquisition.</li>
                        </ul>
                      </div>
                    </div>

                  </div>
                </div>
              </div>

            </div>

          </div>
        </div>
      </section>

      {/* 4. INTERACTIVE SIMULATOR (THE SKETCH WORKSPACE) */}
      <section id="simulator" className="py-24 px-6 lg:px-12 max-w-7xl mx-auto">
        <div className="text-center space-y-4 mb-16">
          <span className="text-xs uppercase tracking-widest text-luxury-terracotta font-bold block">Digital Workspace Mockup</span>
          <h2 className="font-serif text-3xl md:text-5xl font-bold tracking-tight text-luxury-navy">
            Interactive Product Tour
          </h2>
          <p className="text-luxury-charcoal/70 text-sm md:text-base max-w-xl mx-auto">
            Experience the workflow directly. This interactive board replicates our core platform layout, rendering beautiful MoM outlines.
          </p>
        </div>

        {/* MOCKUP CONDUIT CARD */}
        <div className="bg-luxury-navy rounded-2xl border border-luxury-gold/45 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
          
          {/* SIMULATOR SIDEBAR (Matching the sketch layout) */}
          <div className="lg:col-span-4 bg-luxury-charcoal/20 border-r border-luxury-gold/20 p-6 flex flex-col justify-between">
            
            <div className="space-y-8">
              {/* Sidebar Header */}
              <div className="pb-4 border-b border-luxury-gold/10">
                <p className="font-serif text-xl font-bold text-white tracking-wide flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-luxury-terracotta inline-block" />
                  <span>MoM</span>
                </p>
                <p className="text-[10px] uppercase tracking-wider text-luxury-gold/60 mt-1">minutes of the meeting</p>
              </div>

              {/* History List */}
              <div className="space-y-3">
                <p className="text-xs uppercase tracking-widest text-luxury-cream/40 font-semibold">History</p>
                
                <div className="space-y-1.5">
                  <button className="w-full text-left px-3 py-2 rounded bg-luxury-navy/40 border-l-2 border-luxury-terracotta text-white text-xs font-medium transition-colors">
                    MoM - 2
                  </button>
                  <button className="w-full text-left px-3 py-2 rounded hover:bg-luxury-navy/20 text-luxury-cream/60 hover:text-white text-xs transition-colors flex items-center justify-between">
                    <span>Senatus - 9/4/2026</span>
                    <span className="text-[9px] bg-luxury-navy px-1.5 py-0.5 rounded border border-luxury-gold/20 text-luxury-gold">Senate</span>
                  </button>
                  <button className="w-full text-left px-3 py-2 rounded hover:bg-luxury-navy/20 text-luxury-cream/40 text-xs flex items-center space-x-2">
                    <Clock size={12} />
                    <span>Executive Board Q1</span>
                  </button>
                  <button className="w-full text-left px-3 py-2 rounded hover:bg-luxury-navy/20 text-luxury-cream/40 text-xs flex items-center space-x-2">
                    <Clock size={12} />
                    <span>Curriculum Review</span>
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2">
                <button 
                  onClick={() => alert("This mockup demo has 10 pre-loaded historical slots in the full app.")}
                  className="w-full py-2 bg-transparent hover:bg-white/5 border border-luxury-gold/20 hover:border-luxury-gold/40 text-luxury-gold text-xs rounded transition-all flex items-center justify-center space-x-2"
                >
                  <span className="text-sm font-semibold">+</span>
                  <span>Ten More Records</span>
                </button>
              </div>
            </div>

            {/* Sidebar Bottom (Settings) */}
            <div className="pt-4 border-t border-luxury-gold/10 space-y-2">
              <div className="flex items-center space-x-3 text-luxury-cream/70 hover:text-white transition-colors py-1 cursor-pointer">
                <Settings size={14} className="text-luxury-gold" />
                <span className="text-xs font-semibold uppercase tracking-wider">Settings</span>
              </div>
              <div className="pl-6 space-y-1 border-l border-luxury-gold/15">
                <button 
                  onClick={() => navigate('/login')}
                  className="block text-[11px] text-luxury-cream/50 hover:text-luxury-terracotta transition-colors text-left"
                >
                  Change Password
                </button>
                <button 
                  onClick={() => navigate('/login')}
                  className="block text-[11px] text-luxury-cream/50 hover:text-red-400 transition-colors text-left"
                >
                  Sign Out
                </button>
              </div>
            </div>

          </div>

          {/* SIMULATOR MAIN CONTENT */}
          <div className="lg:col-span-8 p-8 flex flex-col justify-between bg-luxury-navy/40">
            
            {/* Main Header */}
            <div className="flex items-center justify-between border-b border-luxury-gold/20 pb-4 mb-6">
              <div>
                <h3 className="font-serif text-2xl font-bold text-white">Dashboard</h3>
                <p className="text-xs text-luxury-gold/80 mt-0.5">Automated Roster & Action Item Synthesizer</p>
              </div>
              
              {/* Simulator Tabs */}
              <div className="flex space-x-1.5 bg-luxury-charcoal/40 p-1 rounded-lg border border-luxury-gold/20">
                <button 
                  onClick={() => { setActiveTab('upload'); resetUploadSim(); }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${activeTab === 'upload' ? 'bg-luxury-navy text-luxury-gold shadow-sm' : 'text-luxury-cream/60 hover:text-white'}`}
                >
                  Upload Audio
                </button>
                <button 
                  onClick={() => { setActiveTab('live'); startLiveMeetingSim(); }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${activeTab === 'live' ? 'bg-luxury-navy text-luxury-gold shadow-sm' : 'text-luxury-cream/60 hover:text-white'}`}
                >
                  Live Meeting
                </button>
                <button 
                  onClick={() => setActiveTab('templates')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${activeTab === 'templates' ? 'bg-luxury-navy text-luxury-gold shadow-sm' : 'text-luxury-cream/60 hover:text-white'}`}
                >
                  Templates
                </button>
              </div>
            </div>

            {/* TAB CONTAINER AREA */}
            <div className="flex-grow flex flex-col justify-center min-h-[300px]">
              
              {/* TAB 1: UPLOAD AUDIO */}
              {activeTab === 'upload' && (
                <div className="text-center space-y-6">
                  {simState === 'idle' && (
                    <div className="max-w-md mx-auto space-y-4">
                      <div className="w-16 h-16 rounded-full bg-luxury-navy border border-luxury-gold/40 flex items-center justify-center mx-auto text-luxury-gold">
                        <Upload size={24} />
                      </div>
                      <div>
                        <h4 className="text-base font-semibold text-white">Refine Recorded Meeting</h4>
                        <p className="text-xs text-luxury-cream/60 mt-1">Upload meeting MP3, WAV, or MP4 audio. Our system extracts vocal IDs and drafts structured minutes.</p>
                      </div>
                      <button 
                        onClick={triggerAudioUpload}
                        className="px-6 py-2.5 bg-luxury-terracotta hover:bg-luxury-gold text-white hover:text-luxury-navy rounded-lg text-xs font-semibold transition-all shadow-md inline-flex items-center space-x-2"
                      >
                        <Volume2 size={14} />
                        <span>Select Audio File</span>
                      </button>
                    </div>
                  )}

                  {simState === 'uploading' && (
                    <div className="space-y-4 max-w-sm mx-auto">
                      <div className="flex items-center justify-between text-xs text-luxury-gold">
                        <span>Uploading {audioFile}...</span>
                        <span>45%</span>
                      </div>
                      <div className="w-full bg-luxury-charcoal/50 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-luxury-terracotta h-full animate-[draw-line_1.5s_ease-out_infinite]" style={{ width: '45%' }} />
                      </div>
                      <p className="text-xs text-luxury-cream/40">Securing data pipeline connection...</p>
                    </div>
                  )}

                  {simState === 'processing' && (
                    <div className="space-y-6 max-w-sm mx-auto">
                      <div className="flex justify-center">
                        <div className="relative w-12 h-12">
                          <div className="absolute inset-0 rounded-full border-2 border-luxury-gold/20" />
                          <div className="absolute inset-0 rounded-full border-2 border-t-luxury-terracotta animate-spin" />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-sm font-semibold text-white">Synthesizing Meeting Minutes</h4>
                        <div className="text-[11px] text-luxury-gold flex flex-col space-y-1 pt-2 font-mono">
                          <span className="animate-pulse">✓ Audio transcription complete</span>
                          <span className="animate-pulse">✓ Separation of 3 speaker streams done</span>
                          <span className="animate-pulse">⚡ Curating agenda & action vectors...</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {simState === 'done' && (
                    <div className="space-y-6 text-left max-w-2xl mx-auto bg-luxury-navy border border-luxury-gold/25 p-5 rounded-xl">
                      <div className="flex items-center justify-between border-b border-luxury-gold/15 pb-2.5">
                        <div className="flex items-center space-x-2">
                          <CheckCircle2 size={16} className="text-green-400" />
                          <span className="text-xs font-semibold tracking-wide text-white uppercase font-serif">Executive MoM Generated</span>
                        </div>
                        <span className="text-[10px] text-luxury-gold/60">{audioFile}</span>
                      </div>

                      <div className="space-y-4 pt-1">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-luxury-gold font-bold">Roster & Quorum</p>
                          <p className="text-xs text-luxury-cream/80 mt-0.5">3 Participants Identified: Dr. Joyce (HOD), Prof. Rahul, Dean Sarah.</p>
                        </div>
                        <div className="space-y-2">
                          <p className="text-[10px] uppercase tracking-wider text-luxury-gold font-bold">Refined Resolutions & Actions</p>
                          <div className="space-y-1.5 text-xs text-luxury-cream/90 font-serif">
                            <p><strong>Resolution 1:</strong> The Board finalized the Q2 budget allocation of $12,000 for curriculum updates.</p>
                            <p><strong>Action Item (Rahul):</strong> Draft the specific module schedule requirement spreadsheet by June 10th.</p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-luxury-gold/10">
                        <button 
                          onClick={resetUploadSim}
                          className="text-[11px] text-luxury-cream/40 hover:text-white transition-colors flex items-center space-x-1"
                        >
                          <ListRestart size={12} />
                          <span>Process Another File</span>
                        </button>
                        <button 
                          onClick={() => alert("PDF download simulated. In the live SaaS, custom premium PDF layouts are created instantly.")}
                          className="px-4 py-1.5 bg-luxury-terracotta hover:bg-luxury-gold text-white hover:text-luxury-navy rounded text-xs font-semibold transition-all flex items-center space-x-1.5"
                        >
                          <FileDown size={12} />
                          <span>Export PDF</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: LIVE STREAM MEETING */}
              {activeTab === 'live' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    
                    {/* Live Transcript Stream */}
                    <div className="md:col-span-7 bg-luxury-navy/60 border border-luxury-gold/15 p-4 rounded-xl space-y-3">
                      <div className="flex items-center justify-between border-b border-luxury-gold/10 pb-2">
                        <div className="flex items-center space-x-2">
                          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                          <span className="text-[10px] tracking-wider uppercase text-white font-semibold">Live WebSocket Link</span>
                        </div>
                        <span className="text-[10px] text-luxury-gold/80 font-mono">Stream Active</span>
                      </div>

                      <div className="h-44 overflow-y-auto space-y-3 pr-2 scrollbar-thin scrollbar-thumb-luxury-gold">
                        {liveTranscript.length === 0 ? (
                          <div className="h-full flex items-center justify-center text-xs text-luxury-cream/30 italic">
                            Waiting for meeting activation...
                          </div>
                        ) : (
                          liveTranscript.map((item, i) => (
                            <div key={i} className="text-xs space-y-0.5 animate-fade-in-up">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-luxury-gold">{item.speaker}</span>
                                <span className="text-[9px] text-luxury-cream/40 font-mono">{item.timestamp}</span>
                              </div>
                              <p className="text-luxury-cream/90 leading-relaxed pl-2 border-l border-luxury-terracotta/40 font-light">{item.text}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Live Summary Board */}
                    <div className="md:col-span-5 bg-luxury-navy/60 border border-luxury-gold/15 p-4 rounded-xl flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center space-x-1.5 border-b border-luxury-gold/10 pb-2 text-[10px] tracking-wider uppercase text-luxury-gold font-bold">
                          <Sparkles size={11} />
                          <span>Real-Time Synthesizer</span>
                        </div>
                        
                        <div className="space-y-2 h-32 overflow-y-auto pr-1">
                          {liveSummary.length === 0 ? (
                            <p className="text-xs text-luxury-cream/30 italic pt-6 text-center">Summary vectors appear as speakers present...</p>
                          ) : (
                            liveSummary.map((sum, i) => (
                              <div key={i} className="flex items-start space-x-2 text-[11px] text-luxury-cream/90 animate-fade-in-up">
                                <span className="text-luxury-terracotta mt-0.5 font-bold">•</span>
                                <p className="leading-tight">{sum}</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-luxury-gold/10 flex justify-end">
                        {liveState === 'idle' && (
                          <button 
                            onClick={startLiveMeetingSim}
                            className="px-4 py-2 bg-luxury-terracotta hover:bg-luxury-gold text-white hover:text-luxury-navy rounded text-xs font-semibold transition-all flex items-center space-x-1.5"
                          >
                            <Play size={10} />
                            <span>Activate Meeting Stream</span>
                          </button>
                        )}
                        {liveState === 'streaming' && (
                          <span className="text-xs text-luxury-gold font-medium animate-pulse flex items-center space-x-1">
                            <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-ping" />
                            <span>Synthesizing live audio...</span>
                          </span>
                        )}
                        {liveState === 'completed' && (
                          <button 
                            onClick={startLiveMeetingSim}
                            className="text-[11px] text-luxury-gold hover:text-white transition-colors flex items-center space-x-1"
                          >
                            <ListRestart size={12} />
                            <span>Restart Simulation</span>
                          </button>
                        )}
                      </div>

                    </div>

                  </div>
                </div>
              )}

              {/* TAB 3: CUSTOMIZABLE TEMPLATES */}
              {activeTab === 'templates' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-3 gap-3">
                    <button 
                      onClick={() => setSelectedTemplate('senate')}
                      className={`p-3 rounded-lg border text-left transition-all ${selectedTemplate === 'senate' ? 'bg-luxury-navy border-luxury-gold text-white' : 'bg-luxury-navy/40 border-luxury-gold/10 text-luxury-cream/50 hover:border-luxury-gold/30'}`}
                    >
                      <p className="text-xs font-bold text-luxury-gold font-serif">Senate Format</p>
                      <p className="text-[10px] mt-1 leading-tight">Formal resolution layout with formal academic terminology.</p>
                    </button>
                    <button 
                      onClick={() => setSelectedTemplate('executive')}
                      className={`p-3 rounded-lg border text-left transition-all ${selectedTemplate === 'executive' ? 'bg-luxury-navy border-luxury-gold text-white' : 'bg-luxury-navy/40 border-luxury-gold/10 text-luxury-cream/50 hover:border-luxury-gold/30'}`}
                    >
                      <p className="text-xs font-bold text-luxury-gold font-serif">Executive Briefing</p>
                      <p className="text-[10px] mt-1 leading-tight">Sleek summary grids detailing high-level deliverables & timelines.</p>
                    </button>
                    <button 
                      onClick={() => setSelectedTemplate('board')}
                      className={`p-3 rounded-lg border text-left transition-all ${selectedTemplate === 'board' ? 'bg-luxury-navy border-luxury-gold text-white' : 'bg-luxury-navy/40 border-luxury-gold/10 text-luxury-cream/50 hover:border-luxury-gold/30'}`}
                    >
                      <p className="text-xs font-bold text-luxury-gold font-serif">Trustees Review</p>
                      <p className="text-[10px] mt-1 leading-tight">Standard quorum logs with formal voting indexes and actions.</p>
                    </button>
                  </div>

                  {/* Template Visual Preview */}
                  <div className="bg-luxury-navy/80 border border-luxury-gold/20 p-5 rounded-xl space-y-3 font-serif">
                    <div className="flex justify-between items-center border-b border-luxury-gold/10 pb-2">
                      <span className="text-[10px] uppercase tracking-wider text-luxury-gold font-semibold font-sans">Active Template Preview</span>
                      <span className="text-[9px] bg-luxury-terracotta text-white px-2 py-0.5 rounded uppercase font-sans">
                        {selectedTemplate === 'senate' ? 'Academic Senate' : selectedTemplate === 'executive' ? 'Corporate Board' : 'Trustees Council'}
                      </span>
                    </div>

                    {selectedTemplate === 'senate' && (
                      <div className="space-y-2 text-xs text-luxury-cream/90 leading-relaxed">
                        <p className="text-center font-bold italic tracking-wide">MINUTES OF THE ACADEMIC SENATE (RESOLUTIONS)</p>
                        <p className="border-b border-luxury-gold/10 pb-1 text-[10px] font-sans text-luxury-cream/50">Session IX.IV.MMXXVI — Dr. Joyce Presiding</p>
                        <p><strong>Item I. Approval:</strong> On proposal by Professor Rahul, the committee unanimously resolved to recommend a practical lab adjustment of twelve additional hours.</p>
                        <p><strong>Item II. Quorum:</strong> Attended by Dr. Joyce (HOD Organizer), Professor Rahul (CS), and Dean Sarah.</p>
                      </div>
                    )}

                    {selectedTemplate === 'executive' && (
                      <div className="space-y-3 text-xs font-sans text-luxury-cream/90">
                        <p className="text-center font-serif text-sm font-bold text-white tracking-wide">EXECUTIVE BRIEFING REPORT</p>
                        <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-bold tracking-wider text-luxury-gold border-y border-luxury-gold/10 py-1 bg-black/10">
                          <div>AGENDA FIELD</div>
                          <div>OWNER</div>
                          <div>DEADLINE</div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-[10px] border-b border-luxury-gold/5 pb-1">
                          <div className="font-semibold text-white">CS Syllabus Upgrades</div>
                          <div>Prof. Rahul</div>
                          <div className="font-mono text-luxury-terracotta">June 10, 2026</div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-[10px]">
                          <div className="font-semibold text-white">Lab Hours Scheduling</div>
                          <div>Dean Sarah</div>
                          <div className="font-mono text-luxury-terracotta">June 15, 2026</div>
                        </div>
                      </div>
                    )}

                    {selectedTemplate === 'board' && (
                      <div className="space-y-2 text-xs text-luxury-cream/90 leading-relaxed">
                        <p className="text-center font-bold text-white uppercase tracking-wider">BOARD OF TRUSTEES SUMMATION</p>
                        <p className="text-[10px] italic text-luxury-gold/70 text-center">Official Archive Record - Quorum Logged</p>
                        <div className="border-l-2 border-luxury-gold pl-3 space-y-1">
                          <p><strong>VOTING RECORD:</strong> Syllabus approval budget motion passed with 3 AYES, 0 NAYS, 0 ABSTAIN.</p>
                          <p><strong>RECORD TRUSTEE:</strong> Secretary Dr. Joyce confirmed digital audit trail successfully signed.</p>
                        </div>
                      </div>
                    )}

                  </div>
                </div>
              )}

            </div>

          </div>

        </div>
      </section>

      {/* 5. SERVICE VAULT SECTION (FEATURES GRID) */}
      <section id="features" className="py-24 px-6 lg:px-12 bg-luxury-cream border-t border-luxury-gold/20">
        <div className="max-w-7xl mx-auto">
          
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-16">
            <div className="space-y-4">
              <span className="text-xs uppercase tracking-widest text-luxury-terracotta font-bold block">The Vault</span>
              <h2 className="font-serif text-3xl md:text-5xl font-bold tracking-tight text-luxury-navy">
                Systemic Features
              </h2>
            </div>
            <p className="text-luxury-charcoal/70 text-sm md:text-base max-w-md mt-4 md:mt-0 font-light">
              Meticulous engineering tailored for administration offices. Built for absolute precision and premium usability.
            </p>
          </div>

          {/* Minimal borders grid design */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-[0.5px] border-luxury-gold/30 rounded-xl overflow-hidden bg-luxury-cream">
            
            {/* Feature 1 */}
            <div className="p-8 border-[0.5px] border-luxury-gold/30 hover:bg-luxury-navy hover:text-luxury-cream transition-all duration-500 group space-y-6">
              <div className="w-12 h-12 rounded-lg bg-luxury-navy/5 group-hover:bg-luxury-terracotta border border-luxury-gold/30 group-hover:border-transparent flex items-center justify-center text-luxury-navy group-hover:text-white transition-colors duration-300">
                <Volume2 size={20} />
              </div>
              <div className="space-y-3">
                <h3 className="font-serif text-xl font-bold transition-colors group-hover:text-white text-luxury-navy">
                  Vocal Isolation & Diarization
                </h3>
                <p className="text-sm font-light leading-relaxed group-hover:text-luxury-cream/80 text-luxury-charcoal/80">
                  Separates and tags speakers automatically, even during overlap, preserving administrative hierarchy in vocal reports.
                </p>
              </div>
            </div>

            {/* Feature 2 */}
            <div className="p-8 border-[0.5px] border-luxury-gold/30 hover:bg-luxury-navy hover:text-luxury-cream transition-all duration-500 group space-y-6">
              <div className="w-12 h-12 rounded-lg bg-luxury-navy/5 group-hover:bg-luxury-terracotta border border-luxury-gold/30 group-hover:border-transparent flex items-center justify-center text-luxury-navy group-hover:text-white transition-colors duration-300">
                <Sparkles size={20} />
              </div>
              <div className="space-y-3">
                <h3 className="font-serif text-xl font-bold transition-colors group-hover:text-white text-luxury-navy">
                  Bespoke MoM Structuring
                </h3>
                <p className="text-sm font-light leading-relaxed group-hover:text-luxury-cream/80 text-luxury-charcoal/80">
                  Adapts transcription tone instantly. Choose academic, board, or corporate layouts to meet legislative standard layouts.
                </p>
              </div>
            </div>

            {/* Feature 3 */}
            <div className="p-8 border-[0.5px] border-luxury-gold/30 hover:bg-luxury-navy hover:text-luxury-cream transition-all duration-500 group space-y-6">
              <div className="w-12 h-12 rounded-lg bg-luxury-navy/5 group-hover:bg-luxury-terracotta border border-luxury-gold/30 group-hover:border-transparent flex items-center justify-center text-luxury-navy group-hover:text-white transition-colors duration-300">
                <FileText size={20} />
              </div>
              <div className="space-y-3">
                <h3 className="font-serif text-xl font-bold transition-colors group-hover:text-white text-luxury-navy">
                  Audit-Ready Archives
                </h3>
                <p className="text-sm font-light leading-relaxed group-hover:text-luxury-cream/80 text-luxury-charcoal/80">
                  Maintains timestamped audio-to-text linkages, allowing administrators to click any resolution word and hear verified audio.
                </p>
              </div>
            </div>

            {/* Feature 4 */}
            <div className="p-8 border-[0.5px] border-luxury-gold/30 hover:bg-luxury-navy hover:text-luxury-cream transition-all duration-500 group space-y-6">
              <div className="w-12 h-12 rounded-lg bg-luxury-navy/5 group-hover:bg-luxury-terracotta border border-luxury-gold/30 group-hover:border-transparent flex items-center justify-center text-luxury-navy group-hover:text-white transition-colors duration-300">
                <Shield size={20} />
              </div>
              <div className="space-y-3">
                <h3 className="font-serif text-xl font-bold transition-colors group-hover:text-white text-luxury-navy">
                  Administrative Governance
                </h3>
                <p className="text-sm font-light leading-relaxed group-hover:text-luxury-cream/80 text-luxury-charcoal/80">
                  Role-based dashboards (Admin, Organizer, Participant) enforce protocol bounds, restricting edit privileges to authorized members.
                </p>
              </div>
            </div>

            {/* Feature 5 */}
            <div className="p-8 border-[0.5px] border-luxury-gold/30 hover:bg-luxury-navy hover:text-luxury-cream transition-all duration-500 group space-y-6">
              <div className="w-12 h-12 rounded-lg bg-luxury-navy/5 group-hover:bg-luxury-terracotta border border-luxury-gold/30 group-hover:border-transparent flex items-center justify-center text-luxury-navy group-hover:text-white transition-colors duration-300">
                <Layers size={20} />
              </div>
              <div className="space-y-3">
                <h3 className="font-serif text-xl font-bold transition-colors group-hover:text-white text-luxury-navy">
                  Multi-Format Compiling
                </h3>
                <p className="text-sm font-light leading-relaxed group-hover:text-luxury-cream/80 text-luxury-charcoal/80">
                  Generate polished PDFs, Word files, or markdown summaries instantly to share with board members or trustees.
                </p>
              </div>
            </div>

            {/* Feature 6 */}
            <div className="p-8 border-[0.5px] border-luxury-gold/30 hover:bg-luxury-navy hover:text-luxury-cream transition-all duration-500 group space-y-6">
              <div className="w-12 h-12 rounded-lg bg-luxury-navy/5 group-hover:bg-luxury-terracotta border border-luxury-gold/30 group-hover:border-transparent flex items-center justify-center text-luxury-navy group-hover:text-white transition-colors duration-300">
                <ArrowRight size={20} className="transform group-hover:translate-x-1.5 transition-transform duration-300" />
              </div>
              <div className="space-y-3">
                <h3 className="font-serif text-xl font-bold transition-colors group-hover:text-white text-luxury-navy">
                  Concierge Service
                </h3>
                <p className="text-sm font-light leading-relaxed group-hover:text-luxury-cream/80 text-luxury-charcoal/80">
                  Custom installation setups, dedicated server pathways, and security compliance training for legislative staff.
                </p>
              </div>
            </div>

          </div>

        </div>
      </section>

      {/* 6. BESPOKE TEMPLATES SHOWCASE SECTION */}
      <section id="templates-section" className="py-24 px-6 lg:px-12 bg-luxury-navy text-luxury-cream border-t border-luxury-gold/20">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-16 items-center">
          
          <div className="lg:col-span-5 space-y-6">
            <span className="text-xs uppercase tracking-widest text-luxury-gold font-bold block">Document Standards</span>
            <h2 className="font-serif text-3xl md:text-5xl font-bold tracking-tight text-white leading-tight">
              Bespoke layouts for every protocol.
            </h2>
            <p className="text-sm text-luxury-cream/70 leading-relaxed font-light">
              We design specific editorial formatting systems for different regulatory guidelines. Your meeting outputs look like beautifully typed administrative documents rather than generic transcripts.
            </p>
            <div className="space-y-4 pt-4 text-xs font-semibold tracking-wider text-luxury-gold">
              <div className="flex items-center space-x-3">
                <CheckCircle2 size={16} className="text-luxury-terracotta shrink-0" />
                <span>MEETS BRASSERIE & ROBERT’S RULES STANDARDS</span>
              </div>
              <div className="flex items-center space-x-3">
                <CheckCircle2 size={16} className="text-luxury-terracotta shrink-0" />
                <span>VOTE TRACKING & RESOLUTION HIGHLIGHTS</span>
              </div>
              <div className="flex items-center space-x-3">
                <CheckCircle2 size={16} className="text-luxury-terracotta shrink-0" />
                <span>PDF METADATA ENCRYPTION COMPLIANT</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            
            {/* Template Card 1 */}
            <div className="bg-luxury-charcoal/30 border border-luxury-gold/15 rounded-xl p-6 hover:border-luxury-gold transition-all duration-300 space-y-4">
              <span className="px-2.5 py-1 rounded bg-luxury-terracotta/20 border border-luxury-terracotta/40 text-[9px] font-bold text-luxury-terracotta uppercase">
                Senate Meeting
              </span>
              <h3 className="font-serif text-lg font-bold text-white">University Curriculum Format</h3>
              <p className="text-xs text-luxury-cream/70 leading-normal font-light">
                Features formal senate motion indices, resolution counts, and standard academic department tags.
              </p>
              <div className="h-[1px] bg-luxury-gold/10 pt-2" />
              <span className="text-xs text-luxury-gold flex items-center space-x-1 cursor-pointer hover:text-white transition-colors">
                <span>View Template Structure</span>
                <ChevronRight size={12} />
              </span>
            </div>

            {/* Template Card 2 */}
            <div className="bg-luxury-charcoal/30 border border-luxury-gold/15 rounded-xl p-6 hover:border-luxury-gold transition-all duration-300 space-y-4">
              <span className="px-2.5 py-1 rounded bg-luxury-gold/15 border border-luxury-gold/40 text-[9px] font-bold text-luxury-gold uppercase">
                Board Minutes
              </span>
              <h3 className="font-serif text-lg font-bold text-white">Executive Action briefing</h3>
              <p className="text-xs text-luxury-cream/70 leading-normal font-light">
                Condensed summary layout highlighting owner responsibilities, timeline milestones, and deliverables.
              </p>
              <div className="h-[1px] bg-luxury-gold/10 pt-2" />
              <span className="text-xs text-luxury-gold flex items-center space-x-1 cursor-pointer hover:text-white transition-colors">
                <span>View Template Structure</span>
                <ChevronRight size={12} />
              </span>
            </div>

            {/* Template Card 3 */}
            <div className="bg-luxury-charcoal/30 border border-luxury-gold/15 rounded-xl p-6 hover:border-luxury-gold transition-all duration-300 space-y-4">
              <span className="px-2.5 py-1 rounded bg-white/5 border border-white/20 text-[9px] font-bold text-white uppercase">
                Public Cabinet
              </span>
              <h3 className="font-serif text-lg font-bold text-white">Quorum & Roster Summation</h3>
              <p className="text-xs text-luxury-cream/70 leading-normal font-light">
                Designed for legislative councils, detailing formal attendance checkmarks and public session records.
              </p>
              <div className="h-[1px] bg-luxury-gold/10 pt-2" />
              <span className="text-xs text-luxury-gold flex items-center space-x-1 cursor-pointer hover:text-white transition-colors">
                <span>View Template Structure</span>
                <ChevronRight size={12} />
              </span>
            </div>

            {/* Template Card 4 */}
            <div className="bg-luxury-charcoal/30 border border-luxury-gold/15 rounded-xl p-6 hover:border-luxury-gold transition-all duration-300 space-y-4">
              <span className="px-2.5 py-1 rounded bg-luxury-terracotta/20 border border-luxury-terracotta/40 text-[9px] font-bold text-luxury-terracotta uppercase">
                Bespoke Design
              </span>
              <h3 className="font-serif text-lg font-bold text-white">Custom Agency Layouts</h3>
              <p className="text-xs text-luxury-cream/70 leading-normal font-light">
                Upload your organization's unique branding style and colors, automatically wrapping generated outputs.
              </p>
              <div className="h-[1px] bg-luxury-gold/10 pt-2" />
              <span className="text-xs text-luxury-gold flex items-center space-x-1 cursor-pointer hover:text-white transition-colors">
                <span>Request Custom Layout</span>
                <ChevronRight size={12} />
              </span>
            </div>

          </div>

        </div>
      </section>

      {/* 7. THE CONCIERGE / ACCESS REQUEST FORM */}
      <section id="concierge" className="py-24 px-6 lg:px-12 max-w-7xl mx-auto">
        <div className="bg-luxury-navy text-luxury-cream rounded-3xl border border-luxury-gold/40 shadow-2xl p-8 md:p-16 relative overflow-hidden">
          
          {/* Subtle gold line aesthetic decoration */}
          <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-luxury-gold/5 rounded-full blur-3xl pointer-events-none" />
          
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative z-10">
            
            <div className="lg:col-span-6 space-y-6">
              <span className="text-xs uppercase tracking-widest text-luxury-gold font-bold block">Exclusive Access</span>
              <h2 className="font-serif text-4xl md:text-5xl font-bold tracking-tight text-white leading-tight">
                Partner with us. <br />
                Refine your records.
              </h2>
              <p className="text-sm text-luxury-cream/70 leading-relaxed font-light max-w-md">
                We accept limited organizational clients each month to ensure dedicated server routing and custom layout design onboarding. Fill in the concierge inquiry, and our support representatives will coordinate.
              </p>
              <div className="border-t border-luxury-gold/20 pt-6 flex items-center space-x-4">
                <div className="w-10 h-10 rounded-full bg-luxury-charcoal flex items-center justify-center text-luxury-gold border border-luxury-gold/30">
                  <Shield size={16} />
                </div>
                <div className="text-xs">
                  <p className="font-bold text-white uppercase">HIPAA & GDPR Compliant</p>
                  <p className="text-luxury-cream/50 mt-0.5">All meeting transcripts are private, sandboxed, and secure.</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="bg-luxury-charcoal/30 border border-luxury-gold/20 rounded-2xl p-8">
                
                {conciergeStatus === 'success' ? (
                  <div className="text-center py-12 space-y-4 animate-fade-in-up">
                    <div className="w-16 h-16 bg-luxury-terracotta rounded-full flex items-center justify-center mx-auto text-white">
                      <CheckCircle2 size={32} />
                    </div>
                    <h3 className="font-serif text-xl font-bold text-white">Inquiry Received Successfully</h3>
                    <p className="text-xs text-luxury-cream/65 max-w-sm mx-auto">
                      Thank you. A MeetingMind concierge coordinator has been assigned to your organization. We will reach out within 24 hours.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleConciergeSubmit} className="space-y-6">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase tracking-wider text-luxury-gold font-bold block">Full Name</label>
                      <input 
                        type="text" 
                        required
                        value={conciergeName}
                        onChange={(e) => setConciergeName(e.target.value)}
                        placeholder="Dr. Joyce Senatus" 
                        className="w-full bg-luxury-navy/60 border border-luxury-gold/30 rounded-lg px-4 py-3 text-xs text-white placeholder-luxury-cream/30 focus:border-luxury-terracotta focus:ring-1 focus:ring-luxury-terracotta outline-none transition-colors"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-wider text-luxury-gold font-bold block">Work Email</label>
                        <input 
                          type="email" 
                          required
                          value={conciergeEmail}
                          onChange={(e) => setConciergeEmail(e.target.value)}
                          placeholder="organizer@college.edu" 
                          className="w-full bg-luxury-navy/60 border border-luxury-gold/30 rounded-lg px-4 py-3 text-xs text-white placeholder-luxury-cream/30 focus:border-luxury-terracotta focus:ring-1 focus:ring-luxury-terracotta outline-none transition-colors"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-wider text-luxury-gold font-bold block">Organization</label>
                        <input 
                          type="text" 
                          required
                          value={conciergeOrg}
                          onChange={(e) => setConciergeOrg(e.target.value)}
                          placeholder="Faculty Senate Administration" 
                          className="w-full bg-luxury-navy/60 border border-luxury-gold/30 rounded-lg px-4 py-3 text-xs text-white placeholder-luxury-cream/30 focus:border-luxury-terracotta focus:ring-1 focus:ring-luxury-terracotta outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <button 
                      type="submit"
                      disabled={conciergeStatus === 'sending'}
                      className="w-full py-4 bg-luxury-terracotta hover:bg-luxury-gold text-white hover:text-luxury-navy text-xs font-bold uppercase tracking-wider rounded-lg transition-colors duration-300 flex items-center justify-center space-x-2"
                    >
                      {conciergeStatus === 'sending' ? (
                        <span>Submitting Inquiry...</span>
                      ) : (
                        <>
                          <span>Submit Request</span>
                          <ArrowRight size={14} />
                        </>
                      )}
                    </button>
                  </form>
                )}

              </div>
            </div>

          </div>

        </div>
      </section>

      {/* 8. LUXURY FOOTER */}
      <footer className="bg-luxury-charcoal text-luxury-cream/70 py-16 px-6 lg:px-12 border-t-[0.5px] border-luxury-gold/20">
        <div className="max-w-7xl mx-auto">
          
          <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-12 border-b border-luxury-gold/10">
            
            {/* Footer Brand Info */}
            <div className="md:col-span-5 space-y-6">
              <div className="flex items-center space-x-3">
                <span className="w-8 h-8 rounded-full flex items-center justify-center bg-luxury-navy border-[0.5px] border-luxury-gold text-luxury-cream font-serif text-sm font-bold">
                  M
                </span>
                <span className="font-serif text-xl font-bold tracking-tight text-white">
                  Meeting<span className="text-luxury-gold">Mind</span>
                </span>
              </div>
              <p className="text-xs font-light leading-relaxed max-w-sm">
                Bespoke meeting transcription, diarization, and formatting architectures designed for administrative boardrooms, academic senates, and councils.
              </p>
              <div className="text-[10px] text-luxury-gold/80 font-mono flex flex-col space-y-1">
                <span>Server Endpoint Status: Online</span>
                <span>Version 1.0.0 (Luxury Edition)</span>
              </div>
            </div>

            {/* Link Columns */}
            <div className="md:col-span-7 grid grid-cols-3 gap-6">
              
              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-white">Platform</p>
                <div className="flex flex-col space-y-2 text-xs font-light">
                  <button onClick={() => scrollToSection('manifesto')} className="hover:text-luxury-gold transition-colors text-left">Manifesto</button>
                  <button onClick={() => scrollToSection('simulator')} className="hover:text-luxury-gold transition-colors text-left">Interactive Tour</button>
                  <button onClick={() => scrollToSection('features')} className="hover:text-luxury-gold transition-colors text-left">The Vault</button>
                </div>
              </div>

              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-white">Documents</p>
                <div className="flex flex-col space-y-2 text-xs font-light">
                  <button onClick={() => scrollToSection('templates-section')} className="hover:text-luxury-gold transition-colors text-left">Senate Outlines</button>
                  <button onClick={() => scrollToSection('templates-section')} className="hover:text-luxury-gold transition-colors text-left">Executive Grids</button>
                  <button onClick={() => scrollToSection('templates-section')} className="hover:text-luxury-gold transition-colors text-left">Trustees Summations</button>
                </div>
              </div>

              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-white">Membership</p>
                <div className="flex flex-col space-y-2 text-xs font-light">
                  <button onClick={() => scrollToSection('concierge')} className="hover:text-luxury-gold transition-colors text-left">Request Access</button>
                  <button onClick={() => navigate('/login')} className="hover:text-luxury-gold transition-colors text-left">Enter Workspace</button>
                  <a href="mailto:concierge@meetingmind.ai" className="hover:text-luxury-gold transition-colors text-left">Direct Inquiry</a>
                </div>
              </div>

            </div>

          </div>

          {/* Bottom Copyright */}
          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-[11px] font-light">
            <p>© {new Date().getFullYear()} MeetingMind AI. All rights reserved. Crafted for Executive Offices.</p>
            <div className="flex space-x-6 mt-4 sm:mt-0 font-mono tracking-wider text-[10px] text-luxury-gold">
              <a href="#" className="hover:text-white transition-colors">SECURITY ENCRYPTION PROFILE</a>
              <a href="#" className="hover:text-white transition-colors">PRIVACY CODE</a>
            </div>
          </div>

        </div>
      </footer>

    </div>
  );
};
