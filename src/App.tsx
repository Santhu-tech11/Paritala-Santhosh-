/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Scale, 
  FileText, 
  History, 
  LayoutDashboard, 
  LogOut, 
  User as UserIcon, 
  Plus, 
  ChevronRight, 
  Download, 
  Copy, 
  AlertCircle,
  Loader2,
  Moon,
  Sun,
  Gavel,
  MessageSquare,
  Send,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { jsPDF } from 'jspdf';
import { Toaster, toast } from 'sonner';
import { generateLegalArguments, LegalArgumentResult } from './services/geminiService';
import { User, LegalCase } from './types';
import { cn } from './lib/utils';

export default function App() {
  const [view, setView] = useState<'landing' | 'generator'>('landing');
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [cases, setCases] = useState<LegalCase[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [caseTitle, setCaseTitle] = useState('');
  const [facts, setFacts] = useState('');
  const [jurisdiction, setJurisdiction] = useState('India');
  const [areaOfLaw, setAreaOfLaw] = useState('Criminal');
  const [side, setSide] = useState('Both');
  const [currentResult, setCurrentResult] = useState<LegalArgumentResult | null>(null);
  const [chatQuery, setChatQuery] = useState('');
  const [chatResponse, setChatResponse] = useState('');
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [apiStatus, setApiStatus] = useState<'checking' | 'ok' | 'error' | null>(null);

  useEffect(() => {
    checkApi();
    const savedCases = localStorage.getItem('legal_cases');
    if (savedCases) {
      setCases(JSON.parse(savedCases));
    }
  }, []);

  const checkApi = async (retries = 3) => {
    setApiStatus('checking');
    for (let i = 0; i < retries; i++) {
      try {
        console.log(`Checking backend health (attempt ${i + 1})...`);
        const res = await fetch('/api/health');
        if (res.ok) {
          const data = await res.json();
          console.log("Backend is online:", data);
          setApiStatus('ok');
          return;
        }
        console.warn(`Backend returned status: ${res.status} ${res.statusText}`);
        if (res.status === 404) {
          console.error("404 Error: The backend route /api/health was not found. This might mean the server is not running the express app or is serving static files instead.");
        }
      } catch (e) {
        console.error(`Health check attempt ${i + 1} failed:`, e);
      }
      // Wait before retry
      if (i < retries - 1) await new Promise(r => setTimeout(r, 1000));
    }
    setApiStatus('error');
  };

  const handleChat = async () => {
    if (!chatQuery) return;
    setIsChatLoading(true);
    try {
      const ai = new (await import('@google/genai')).GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });
      const result = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `You are a legal expert. Answer the following query concisely and professionally: ${chatQuery}`
      });
      setChatResponse(result.text || "No response generated.");
    } catch (e) {
      setChatResponse("Sorry, I couldn't process that query.");
    } finally {
      setIsChatLoading(false);
    }
  };
  const handleGenerate = async () => {
    if (!caseTitle || !facts) {
      setError("Please fill in the case title and facts.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await generateLegalArguments(facts, jurisdiction, areaOfLaw, side);
      setCurrentResult(result);
      
      const newCase: LegalCase = {
        id: Date.now().toString(),
        userId: 'guest',
        title: caseTitle,
        facts,
        issues: result.issues,
        jurisdiction,
        areaOfLaw,
        side,
        result,
        createdAt: new Date().toISOString(),
      };
      
      const updatedCases = [newCase, ...cases];
      setCases(updatedCases);
      localStorage.setItem('legal_cases', JSON.stringify(updatedCases));
    } catch (e: any) {
      console.error("Generation error:", e);
      const message = e.message || "";
      if (message.includes("GEMINI_API_KEY")) {
        setError("API Key Missing: Please set your GEMINI_API_KEY in the Settings menu.");
      } else {
        setError("Failed to generate arguments. Please ensure your API key is configured correctly.");
      }
      toast.error("Generation failed. Check console for details.");
    } finally {
      setLoading(false);
    }
  };

  const downloadPDF = async () => {
    if (!currentResult) return;
    
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const margin = 20;
    const contentWidth = pageWidth - (margin * 2);
    let y = 20;

    // Helper to add text and handle page breaks
    const addText = (text: string, fontSize: number, isBold: boolean = false, spacing: number = 7) => {
      pdf.setFontSize(fontSize);
      pdf.setFont('helvetica', isBold ? 'bold' : 'normal');
      
      const lines = pdf.splitTextToSize(text, contentWidth);
      
      lines.forEach((line: string) => {
        if (y > 270) {
          pdf.addPage();
          y = 20;
        }
        pdf.text(line, margin, y);
        y += spacing;
      });
      y += 2; // Extra gap after paragraph
    };

    // Title
    pdf.setFontSize(22);
    pdf.setTextColor(99, 102, 241); // Indigo color
    pdf.text("LegalCase AI Analysis", margin, y);
    y += 15;

    // Case Info
    pdf.setTextColor(0, 0, 0);
    addText(`Case Title: ${caseTitle}`, 16, true);
    addText(`Jurisdiction: ${jurisdiction}`, 12, false);
    addText(`Area of Law: ${areaOfLaw}`, 12, false);
    y += 5;

    // Summary
    addText("CASE SUMMARY", 14, true);
    addText(currentResult.summary, 11, false);
    y += 5;

    // Issues
    addText("LEGAL ISSUES", 14, true);
    currentResult.issues.forEach((issue, i) => {
      addText(`${i + 1}. ${issue}`, 11, false);
    });
    y += 5;

    // Arguments
    addText("PLAINTIFF ARGUMENTS (IRAC)", 14, true);
    addText(currentResult.plaintiffArguments.replace(/#/g, ''), 11, false);
    y += 5;

    addText("DEFENDANT ARGUMENTS (IRAC)", 14, true);
    addText(currentResult.defendantArguments.replace(/#/g, ''), 11, false);
    y += 5;

    // Case Laws
    addText("RELEVANT CASE LAWS & PROVISIONS", 14, true);
    currentResult.caseLaws.forEach((law) => {
      addText(`• ${law}`, 11, false);
    });
    y += 5;

    // Prediction
    pdf.setFillColor(245, 243, 255);
    pdf.rect(margin - 2, y - 5, contentWidth + 4, 25, 'F');
    pdf.setTextColor(67, 56, 202);
    addText("JUDGMENT PREDICTION", 12, true);
    addText(currentResult.judgmentPrediction, 12, false);

    pdf.save(`${caseTitle.replace(/\s+/g, '_')}_Legal_Analysis.pdf`);
  };

  const loadSample = () => {
    setCaseTitle("Smith v. Johnson - Contract Dispute");
    setFacts("The plaintiff (Smith) entered into a written contract with the defendant (Johnson) for the sale of a vintage automobile for $50,000. Smith paid a deposit of $5,000. On the date of delivery, Johnson refused to hand over the car, claiming he had received a better offer from a third party. Smith is suing for specific performance and damages for breach of contract.");
    setJurisdiction("California, USA");
    setAreaOfLaw("Contract Law");
    setSide("Plaintiff");
    setView('generator');
    toast.info("Sample case loaded. Click 'Generate' to see analysis.");
  };

  const copyToClipboard = async () => {
    if (!currentResult) return;
    const text = `
Case: ${caseTitle}
Summary: ${currentResult.summary}
Issues: ${currentResult.issues.join(', ')}

Plaintiff Arguments:
${currentResult.plaintiffArguments}

Defendant Arguments:
${currentResult.defendantArguments}

Case Laws:
${currentResult.caseLaws.join('\n')}

Judgment Prediction:
${currentResult.judgmentPrediction}
    `;
    
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        toast.success("Copied to clipboard!");
      } else {
        // Fallback for non-secure contexts
        const textArea = document.createElement("textarea");
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
        toast.success("Copied to clipboard (fallback)!");
      }
    } catch (err) {
      console.error("Failed to copy: ", err);
      toast.error("Failed to copy to clipboard.");
    }
  };

  const clearHistory = () => {
    if (window.confirm("Are you sure you want to clear all case history?")) {
      setCases([]);
      localStorage.removeItem('legal_cases');
      toast.info("History cleared.");
    }
  };

  const SidebarItem = ({ icon: Icon, label, active, onClick }: any) => (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 px-4 py-3 w-full rounded-xl transition-all duration-200",
        active 
          ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20" 
          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
      )}
    >
      <Icon size={20} />
      <span className="font-medium">{label}</span>
    </button>
  );

  return (
    <div className={cn("min-h-screen flex flex-col", isDarkMode && "dark")}>
      <Toaster position="top-center" richColors />
      {/* Navigation */}
      <nav className="sticky top-0 z-50 bg-background/80 backdrop-blur-md border-b border-border px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-2 cursor-pointer group" onClick={() => setView('landing')}>
          <div className="bg-gradient-to-br from-indigo-600 to-violet-600 p-2 rounded-xl text-primary-foreground shadow-lg group-hover:scale-110 transition-transform">
            <Scale size={24} />
          </div>
          <h1 className="text-xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-violet-600">LegalCase AI</h1>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary/50 border border-border">
            <div className={cn(
              "w-2 h-2 rounded-full",
              apiStatus === 'ok' ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" : 
              apiStatus === 'error' ? "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]" : 
              "bg-amber-500 animate-pulse"
            )} />
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              {apiStatus === 'ok' ? "Backend Online" : apiStatus === 'error' ? "Backend Offline" : "Connecting..."}
            </span>
            {apiStatus === 'error' && (
              <button 
                onClick={() => checkApi()}
                className="p-1 hover:bg-rose-500/20 rounded-full transition-colors"
                title="Retry Connection"
              >
                <RefreshCw size={10} className="text-rose-500" />
              </button>
            )}
          </div>
          <button 
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-2 rounded-full hover:bg-secondary transition-colors"
          >
            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </nav>

      <main className="flex-1 flex overflow-hidden">
        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 bg-background">
          <AnimatePresence mode="wait">
            {view === 'landing' && (
              <motion.div 
                key="landing"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="max-w-4xl mx-auto text-center py-20 relative"
              >
                {/* Decorative blobs */}
                <div className="absolute -top-20 -left-20 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl animate-pulse" />
                <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-violet-500/10 rounded-full blur-3xl animate-pulse delay-700" />

                <h2 className="text-5xl md:text-7xl font-bold mb-6 leading-tight">
                  Precision Legal Arguments <br />
                  <span className="bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 via-violet-600 to-amber-500 italic">Powered by AI</span>
                </h2>
                <p className="text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
                  Generate structured, IRAC-compliant legal arguments for any jurisdiction. 
                  Designed for lawyers, law students, and researchers.
                </p>
                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  <button 
                    onClick={() => setView('generator')}
                    className="px-8 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 text-primary-foreground rounded-2xl text-lg font-bold shadow-xl shadow-indigo-500/30 hover:scale-105 transition-transform"
                  >
                    Start Generating Now
                  </button>
                  <button 
                    onClick={loadSample}
                    className="px-8 py-4 border-2 border-indigo-100 dark:border-indigo-900 rounded-2xl text-lg font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950 transition-colors"
                  >
                    View Sample Output
                  </button>
                </div>
                
                <div className="mt-24 grid grid-cols-1 md:grid-cols-3 gap-8 text-left">
                  {[
                    { icon: Gavel, title: "IRAC Framework", desc: "Structured output following Issue, Rule, Application, and Conclusion.", color: "bg-amber-100 text-amber-600" },
                    { icon: FileText, title: "Case Law Integration", desc: "Automatically references landmark judgments and relevant legal provisions.", color: "bg-indigo-100 text-indigo-600" },
                    { icon: Download, title: "Professional Export", desc: "Download arguments as polished PDF documents ready for review.", color: "bg-emerald-100 text-emerald-600" }
                  ].map((feature, i) => (
                    <div key={i} className="p-8 rounded-3xl bg-card border border-border hover:shadow-2xl hover:-translate-y-1 transition-all duration-300">
                      <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center mb-6 shadow-sm", feature.color)}>
                        <feature.icon size={28} />
                      </div>
                      <h3 className="text-xl font-bold mb-3">{feature.title}</h3>
                      <p className="text-muted-foreground leading-relaxed">{feature.desc}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {view === 'generator' && (
              <motion.div 
                key="generator"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="max-w-6xl mx-auto"
              >
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* History Sidebar (Local) */}
                  <div className="lg:col-span-1 space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-bold">Recent Cases</h3>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => {
                            setCaseTitle('');
                            setFacts('');
                            setCurrentResult(null);
                          }}
                          className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 hover:bg-indigo-100 dark:hover:bg-indigo-900 transition-colors"
                          title="New Case"
                        >
                          <Plus size={20} />
                        </button>
                        <button 
                          onClick={clearHistory}
                          className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900 transition-colors"
                          title="Clear History"
                        >
                          <History size={20} />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
                      {cases.map((c, idx) => (
                        <div 
                          key={c.id} 
                          onClick={() => {
                            setCaseTitle(c.title);
                            setFacts(c.facts);
                            setJurisdiction(c.jurisdiction);
                            setAreaOfLaw(c.areaOfLaw);
                            setSide(c.side);
                            setCurrentResult(c.result);
                          }}
                          className={cn(
                            "p-4 rounded-2xl border-2 cursor-pointer transition-all hover:shadow-md",
                            caseTitle === c.title 
                              ? "bg-indigo-50 dark:bg-indigo-950 border-indigo-500 shadow-sm" 
                              : "bg-card border-border hover:border-indigo-300"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <div className={cn(
                              "w-2 h-2 rounded-full",
                              idx % 4 === 0 ? "bg-amber-500" : 
                              idx % 4 === 1 ? "bg-indigo-500" :
                              idx % 4 === 2 ? "bg-emerald-500" : "bg-rose-500"
                            )} />
                            <h4 className="font-bold text-sm line-clamp-1">{c.title}</h4>
                          </div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mt-2 ml-5">{new Date(c.createdAt).toLocaleDateString()}</p>
                        </div>
                      ))}
                      {cases.length === 0 && (
                        <p className="text-sm text-muted-foreground italic text-center py-8">No history yet.</p>
                      )}
                    </div>
                  </div>

                  {/* Form Side */}
                  <div className="lg:col-span-2 space-y-6">
                    <div>
                      <h2 className="text-3xl font-bold mb-2">Argument Generator</h2>
                      <p className="text-muted-foreground">Input case details to generate structured legal reasoning.</p>
                    </div>

                    <div className="space-y-4 bg-card p-8 rounded-[2rem] border-2 border-indigo-50 dark:border-indigo-900/30 shadow-xl shadow-indigo-500/5">
                      <div>
                        <label className="block text-xs font-black mb-2 uppercase tracking-widest text-indigo-600 dark:text-indigo-400">Case Title</label>
                        <input 
                          type="text" 
                          value={caseTitle}
                          onChange={(e) => setCaseTitle(e.target.value)}
                          className="w-full px-5 py-4 rounded-2xl border-2 border-border bg-background focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-medium"
                          placeholder="e.g., State vs. Sharma (Property Dispute)"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-6">
                        <div>
                          <label className="block text-xs font-black mb-2 uppercase tracking-widest text-indigo-600 dark:text-indigo-400">Jurisdiction</label>
                          <select 
                            value={jurisdiction}
                            onChange={(e) => setJurisdiction(e.target.value)}
                            className="w-full px-5 py-4 rounded-2xl border-2 border-border bg-background focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-medium appearance-none"
                          >
                            <option>India</option>
                            <option>USA</option>
                            <option>UK</option>
                            <option>Australia</option>
                            <option>Canada</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-black mb-2 uppercase tracking-widest text-indigo-600 dark:text-indigo-400">Area of Law</label>
                          <select 
                            value={areaOfLaw}
                            onChange={(e) => setAreaOfLaw(e.target.value)}
                            className="w-full px-5 py-4 rounded-2xl border-2 border-border bg-background focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all font-medium appearance-none"
                          >
                            <option>Criminal</option>
                            <option>Civil</option>
                            <option>Constitutional</option>
                            <option>Contract</option>
                            <option>Tort</option>
                            <option>Family</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-black mb-2 uppercase tracking-widest text-indigo-600 dark:text-indigo-400">Facts of the Case</label>
                        <textarea 
                          value={facts}
                          onChange={(e) => setFacts(e.target.value)}
                          rows={8}
                          className="w-full px-5 py-4 rounded-2xl border-2 border-border bg-background focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 outline-none transition-all resize-none font-medium leading-relaxed"
                          placeholder="Describe the facts, events, and parties involved..."
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-black mb-2 uppercase tracking-widest text-indigo-600 dark:text-indigo-400">Analyze Side</label>
                        <div className="grid grid-cols-3 gap-3">
                          {['Plaintiff', 'Defendant', 'Both'].map((s) => (
                            <button
                              key={s}
                              onClick={() => setSide(s)}
                              className={cn(
                                "py-3 rounded-xl border-2 transition-all font-bold text-sm",
                                side === s 
                                  ? "bg-indigo-600 text-white border-indigo-600 shadow-lg shadow-indigo-500/20" 
                                  : "bg-background border-border hover:border-indigo-300 text-muted-foreground"
                              )}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button 
                        onClick={handleGenerate}
                        disabled={loading}
                        className="w-full py-5 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-2xl font-black uppercase tracking-widest flex items-center justify-center gap-3 hover:opacity-90 transition-all disabled:opacity-50 shadow-xl shadow-indigo-500/30 hover:-translate-y-0.5"
                      >
                        {loading ? <Loader2 className="animate-spin" size={24} /> : "Generate Arguments"}
                      </button>
                    </div>
                  </div>

                  {/* Result Side */}
                  <div className="lg:col-span-3 relative">
                    {loading ? (
                      <div className="h-full flex flex-col items-center justify-center bg-secondary/20 rounded-3xl border border-dashed border-border p-12 text-center">
                        <Loader2 className="animate-spin text-primary mb-4" size={48} />
                        <h3 className="text-2xl font-bold mb-2">Analyzing Case...</h3>
                        <p className="text-muted-foreground">Our AI is researching relevant laws and drafting structured arguments. This may take a few seconds.</p>
                      </div>
                    ) : currentResult ? (
                      <div id="argument-result" className="h-full bg-card border border-border rounded-3xl overflow-hidden flex flex-col shadow-xl">
                          <div className="p-6 border-b border-border bg-secondary/30 flex justify-between items-center">
                            <h3 className="text-xl font-bold">Analysis Result</h3>
                            <div className="flex gap-2">
                              <button 
                                onClick={copyToClipboard} 
                                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-card border-2 border-border hover:border-indigo-500 transition-all text-xs font-bold"
                                title="Copy Text"
                              >
                                <Copy size={16} />
                                <span>Copy</span>
                              </button>
                              <button 
                                onClick={downloadPDF} 
                                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition-all text-xs font-bold shadow-lg shadow-indigo-500/20"
                                title="Download PDF"
                              >
                                <Download size={16} />
                                <span>Download PDF</span>
                              </button>
                            </div>
                          </div>
                        <div className="flex-1 overflow-y-auto p-8 space-y-8">
                          <section>
                            <h4 className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-3">Case Summary</h4>
                            <p className="text-lg leading-relaxed">{currentResult.summary}</p>
                          </section>

                          <section>
                            <h4 className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-3">Legal Issues</h4>
                            <ul className="space-y-2">
                              {currentResult.issues.map((issue, i) => (
                                <li key={i} className="flex gap-3 items-start">
                                  <div className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 mt-0.5 text-xs font-bold">{i+1}</div>
                                  <span>{issue}</span>
                                </li>
                              ))}
                            </ul>
                          </section>

                          <div className="grid grid-cols-1 gap-6">
                            <section className="p-8 rounded-3xl bg-indigo-50/50 dark:bg-indigo-950/20 border-2 border-indigo-100 dark:border-indigo-900/30">
                              <h4 className="text-xs font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-6 flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-indigo-600" />
                                Plaintiff Arguments (IRAC)
                              </h4>
                              <div className="prose prose-sm dark:prose-invert max-w-none prose-indigo">
                                <ReactMarkdown>{currentResult.plaintiffArguments}</ReactMarkdown>
                              </div>
                            </section>

                            <section className="p-8 rounded-3xl bg-amber-50/50 dark:bg-amber-950/20 border-2 border-amber-100 dark:border-amber-900/30">
                              <h4 className="text-xs font-black uppercase tracking-widest text-amber-600 dark:text-amber-400 mb-6 flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-amber-600" />
                                Defendant Arguments (IRAC)
                              </h4>
                              <div className="prose prose-sm dark:prose-invert max-w-none prose-amber">
                                <ReactMarkdown>{currentResult.defendantArguments}</ReactMarkdown>
                              </div>
                            </section>
                          </div>

                          <section>
                            <h4 className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-4">Case Laws & Provisions</h4>
                            <div className="flex flex-wrap gap-3">
                              {currentResult.caseLaws.map((law, i) => (
                                <span key={i} className={cn(
                                  "px-4 py-2 rounded-xl text-sm font-bold border-2 transition-all hover:scale-105",
                                  i % 3 === 0 ? "bg-indigo-50 text-indigo-600 border-indigo-100" :
                                  i % 3 === 1 ? "bg-amber-50 text-amber-600 border-amber-100" :
                                  "bg-emerald-50 text-emerald-600 border-emerald-100"
                                )}>
                                  {law}
                                </span>
                              ))}
                            </div>
                          </section>

                          <section className="p-8 rounded-[2rem] bg-gradient-to-br from-indigo-600 to-violet-700 text-white shadow-xl shadow-indigo-500/20">
                            <h4 className="text-xs font-black uppercase tracking-widest opacity-70 mb-4">Judgment Prediction</h4>
                            <p className="text-xl font-serif italic leading-relaxed">"{currentResult.judgmentPrediction}"</p>
                          </section>
                        </div>
                      </div>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center bg-secondary/20 rounded-3xl border border-dashed border-border p-12 text-center">
                        <Scale className="text-muted-foreground mb-4" size={48} />
                        <h3 className="text-2xl font-bold mb-2">Ready to Analyze</h3>
                        <p className="text-muted-foreground">Fill in the case details and click "Generate Arguments" to see the AI-powered legal analysis here.</p>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* Removed history view as it's now integrated into generator */}
          </AnimatePresence>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border px-6 py-8 bg-card text-center text-muted-foreground text-sm">
        <p>© 2026 LegalCase AI. For educational and research purposes only. Not a substitute for professional legal advice.</p>
      </footer>

      {/* Chatbot */}
      <div className="fixed bottom-8 right-8 z-[100]">
        <AnimatePresence>
          {isChatOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-card border-2 border-indigo-100 dark:border-indigo-900/30 shadow-2xl rounded-[2rem] w-96 mb-6 overflow-hidden"
            >
              <div className="p-6 bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-black uppercase tracking-widest text-xs flex justify-between items-center shadow-md">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Legal Assistant AI</span>
                </div>
                <button onClick={() => setIsChatOpen(false)} className="hover:rotate-90 transition-transform">
                  <Plus className="rotate-45" size={20} />
                </button>
              </div>
              <div className="p-6 h-80 overflow-y-auto text-sm space-y-4 custom-scrollbar bg-indigo-50/10 dark:bg-indigo-950/5">
                {chatResponse ? (
                  <div className="bg-white dark:bg-indigo-900/40 p-5 rounded-2xl shadow-sm border border-indigo-50 dark:border-indigo-800/30 leading-relaxed prose prose-sm dark:prose-invert prose-indigo">
                    <ReactMarkdown>{chatResponse}</ReactMarkdown>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-center space-y-4">
                    <div className="w-16 h-16 bg-indigo-100 dark:bg-indigo-900/30 rounded-full flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                      <Scale size={32} />
                    </div>
                    <p className="text-muted-foreground italic max-w-[200px]">Ask me any legal question, procedure, or case law...</p>
                  </div>
                )}
                {isChatLoading && (
                  <div className="flex justify-center py-4">
                    <Loader2 className="animate-spin text-indigo-600" size={24} />
                  </div>
                )}
              </div>
              <div className="p-6 border-t border-border flex gap-3 bg-white dark:bg-card">
                <input 
                  type="text" 
                  value={chatQuery}
                  onChange={(e) => setChatQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleChat()}
                  placeholder="Ask your legal query..."
                  className="flex-1 px-5 py-3 rounded-xl border-2 border-border bg-background text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all font-medium"
                />
                <button 
                  onClick={handleChat}
                  disabled={isChatLoading}
                  className="p-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-all shadow-lg shadow-indigo-500/20 hover:-translate-y-0.5"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <button 
          onClick={() => setIsChatOpen(!isChatOpen)}
          className="w-16 h-16 bg-gradient-to-br from-indigo-600 to-violet-600 text-white rounded-2xl shadow-2xl flex items-center justify-center hover:scale-110 transition-all group hover:rotate-6"
        >
          <MessageSquare size={28} className="group-hover:scale-110 transition-transform" />
        </button>
      </div>
    </div>
  );
}
