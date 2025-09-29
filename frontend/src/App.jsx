// *** ADD THESE IMPORTS AT THE TOP ***
import Login from "./Login";
import Signup from "./Signup";
import React, { useEffect, useState, useRef, useMemo } from "react";
import "./App.css";
import * as pdfjsLib from "pdfjs-dist/build/pdf";

// --- PDF.js worker setup for Vite ---
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.2.67/pdf.worker.min.js';

// --- NEW: Sidebar styles ---
const sidebarStyles = `
.sidebar {
  position: fixed;
  top: 0;
  left: 0;
  width: 270px;
  height: 100vh;
  background: #f7f9fa;
  border-right: 1px solid #e0e0e0;
  z-index: 1200;
  padding: 0;
  display: flex;
  flex-direction: column;
  transition: transform 0.2s;
}
.sidebar.closed {
  transform: translateX(-100%);
}
.sidebar-header {
  padding: 22px 20px 10px 20px;
  font-weight: bold;
  font-size: 1.1rem;
  color: #333;
  border-bottom: 1px solid #e0e0e0;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.sidebar-list {
  flex: 1;
  overflow-y: auto;
  padding: 0 0 10px 0;
  margin: 0;
  list-style: none;
}
.sidebar-item {
  padding: 14px 20px;
  border-bottom: 1px solid #f0f0f0;
  cursor: pointer;
  font-size: 0.97rem;
  color: #222;
  background: none;
  text-align: left;
  transition: background 0.15s;
}
.sidebar-item:hover {
  background: #e8f0fe;
}
.sidebar-empty {
  color: #888;
  padding: 20px;
  text-align: center;
  font-size: 0.95rem;
}
.sidebar-toggle-btn {
  position: fixed;
  top: 18px;
  left: 18px;
  z-index: 1300;
  background: #fff;
  border: 1px solid #e0e0e0;
  border-radius: 50%;
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0,0,0,0.04);
  font-size: 1.3rem;
}
@media (max-width: 700px) {
  .sidebar { width: 90vw; }
  .sidebar-toggle-btn { left: 8px; }
}
`;

function App() {
  // *** ADD THIS NEW STATE TO MANAGE WHICH MODAL IS OPEN ***
  const [authMode, setAuthMode] = useState(null); // Can be 'login', 'signup', or null

  // --- NEW: Track logged-in user (store email) ---
  const [user, setUser] = useState(null);

  // --- NEW: Sidebar state and history ---
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [history, setHistory] = useState([]);

  const [activeMode, setActiveMode] = useState("AI Mode");

  // ... (all your other existing state and useEffect hooks remain unchanged)
  const [placeholder, setPlaceholder] = useState("How can I help you today?");
  const [expanded, setExpanded] = useState(false);
  const [response, setResponse] = useState("");
  const [promptValue, setPromptValue] = useState("");

  const autosizePrompt = (el) => {
    if (!el) return;
    el.style.height = "auto";
    const max = parseInt(
      getComputedStyle(el).getPropertyValue("--prompt-max-height") || 180,
      10
    );
    const newH = Math.min(max, el.scrollHeight);
    el.style.height = newH + "px";
    el.style.overflowY = el.scrollHeight > newH ? "auto" : "hidden";
  };

  // [AI Mode] — isolated state
  const [aiQuery, setAiQuery] = useState("");
  const [aiExpanded, setAiExpanded] = useState(false);
  const [aiSelectedDisease, setAiSelectedDisease] = useState(null);
  const [aiAvailableSymptoms, setAiAvailableSymptoms] = useState([]);
  const [aiSelectedSymptoms, setAiSelectedSymptoms] = useState([]);
  const [aiShowOtherInput, setAiShowOtherInput] = useState(false);
  const [aiOtherValue, setAiOtherValue] = useState("");
  const [aiSymptomDetails, setAiSymptomDetails] = useState({});
  const [aiHistoryMode, setAiHistoryMode] = useState(null);
  const [aiHistoryText, setAiHistoryText] = useState("");
  const [aiUploadedFileName, setAiUploadedFileName] = useState("");
  const [aiPhase, setAiPhase] = useState("input");

  // States for API Communication
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [analysisResult, setAnalysisResult] = useState({ report: "", confidence: null });

  const navbarRef = useRef(null);
  const searchInputRef = useRef(null);
  const intervalRef = useRef(null);
  
  const [diseasesData, setDiseasesData] = useState([]);

  useEffect(() => {
    const fetchDiseases = async () => {
        try {
          const response = await fetch('/diseases.json');
            if (!response.ok) {
                throw new Error('Network response was not ok');
            }
            const data = await response.json();
            setDiseasesData(data);
        } catch (error) {
            console.error('Failed to fetch diseases:', error);
        }
    };
    fetchDiseases();
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      navbarRef.current?.classList.toggle("scrolled", window.scrollY > 50);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const texts = [
      "How can I help you today?", "Ask about drug interactions...",
      "Explore treatment options...", "Analyze symptom patterns...",
      "Get evidence-based insights...",
    ];
    let index = 0;
    const intervalId = setInterval(() => {
      index = (index + 1) % texts.length;
      setPlaceholder(texts[index]);
    }, 3000);
    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (activeMode !== "Prompt") {
      setExpanded(false);
      setResponse("");
    }
    if (activeMode !== "AI Mode") {
        resetAIState();
    }
  }, [activeMode]);

  useEffect(() => {
    if (activeMode === "Prompt") {
      autosizePrompt(searchInputRef.current);
    }
  }, [activeMode, promptValue]);

  const resetAIState = () => {
    setAiQuery("");
    setAiExpanded(false);
    setAiSelectedDisease(null);
    setAiAvailableSymptoms([]);
    setAiSelectedSymptoms([]);
    setAiShowOtherInput(false);
    setAiOtherValue("");
    setAiSymptomDetails({});
    setAiHistoryMode(null);
    setAiHistoryText("");
    setAiUploadedFileName("");
    setAiPhase("input");
    clearAllResponses(); // Also clear API results
  };

  const clearAllResponses = () => {
    setAnalysisResult({ report: "", confidence: null });
    setError("");
  };

  const callAnalyzeAPI = async (description) => {
    clearAllResponses();
    setIsLoading(true);
    setExpanded(true);
    setAiExpanded(true);
    
    try {
      const apiResponse = await fetch("http://127.0.0.1:5000/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ case_description: description }),
      });
      const data = await apiResponse.json();
      if (!apiResponse.ok) {
        throw new Error(data.error || "An unknown error occurred.");
      }
      return data;
    } catch (err) {
      console.error("API Error:", err);
      setError(err.message);
      return null;
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleSearch = async (e) => {
    e.preventDefault();
    const query = promptValue.trim();
    if (!query || isLoading) return;

    const result = await callAnalyzeAPI(query);
    if (result) {
        setAnalysisResult(result);
        addPromptHistory(query, result); // <-- Add to history
        setPromptValue("");
        if (searchInputRef.current) {
            searchInputRef.current.style.height = "";
            searchInputRef.current.style.overflowY = "hidden";
        }
    }
  };

  const diseaseSuggestions = useMemo(() => {
    const q = aiQuery.trim().toLowerCase();
    if (!q || !diseasesData) return [];
    return diseasesData.filter((d) => d && d.name && d.name.toLowerCase().includes(q)).slice(0, 7);
  }, [aiQuery, diseasesData]);

  const customSymptoms = useMemo(
    () => aiSelectedSymptoms.filter((s) => !aiAvailableSymptoms.includes(s)),
    [aiSelectedSymptoms, aiAvailableSymptoms]
  );
  
  const handleSelectDisease = (disease) => {
    setAiSelectedDisease(disease);
    setAiQuery(disease.name);
    setAiExpanded(true);
    setAiPhase("input");
    clearAllResponses();
    setAiAvailableSymptoms(disease.symptoms || []);
  };

  const toggleSymptom = (sym) => {
    setAiSelectedSymptoms((prev) => {
      const exists = prev.includes(sym);
      const next = exists ? prev.filter((s) => s !== sym) : [...prev, sym];
      if (exists) {
        setAiSymptomDetails((details) => {
          const cp = { ...details };
          delete cp[sym];
          return cp;
        });
      }
      return next;
    });
  };

  const addCustomSymptom = () => {
    const val = aiOtherValue.trim();
    if (!val) return;
    setAiSelectedSymptoms((prev) => (prev.includes(val) ? prev : [...prev, val]));
    setAiOtherValue("");
    setAiShowOtherInput(false);
  };

  const updateSymptomDetail = (sym, value) => {
    setAiSymptomDetails((prev) => ({ ...prev, [sym]: value }));
  };

  const [pdfExtracting, setPdfExtracting] = useState(false); // NEW: PDF extraction loading state

  // --- IMPROVED: onFileChange for robust PDF extraction ---
  const onFileChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.type !== "application/pdf") {
      alert("Please upload a PDF file only.");
      return;
    }
    setAiUploadedFileName(file.name);
    setAiHistoryMode("upload");
    setPdfExtracting(true);
    setAiHistoryText(""); // Clear previous

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let fullText = "";
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        // Only join string items (sometimes pdfjs returns non-string items)
        const pageText = content.items
          .map((item) => (typeof item.str === "string" ? item.str : ""))
          .join(" ");
        fullText += pageText + "\n";
      }
      fullText = fullText.trim();
      if (!fullText) {
        alert("No readable text found in this PDF. Please try another file.");
        setAiHistoryText("");
      } else {
        setAiHistoryText(fullText);
      }
    } catch (err) {
      alert("Failed to extract text from PDF. Please try another file.");
      setAiHistoryText("");
    } finally {
      setPdfExtracting(false);
    }
  };

  const handleAISubmit = async () => {
    if (!aiSelectedDisease || isLoading) return;

    let description = `Analyze the case for a patient with a primary diagnosis of ${aiSelectedDisease.name}.`;
    if (aiSelectedSymptoms.length > 0) {
      description += ` They present with symptoms: ${aiSelectedSymptoms.map(s => `${s}${aiSymptomDetails[s] ? ` (details: ${aiSymptomDetails[s]})` : ''}`).join(', ')}.`;
    }
    const historyText = aiHistoryMode === "text"
      ? aiHistoryText
      : aiUploadedFileName
      ? `Medical history provided via uploaded file: ${aiUploadedFileName}`
      : "";
    if (historyText) {
      description += ` Relevant medical history: ${historyText}.`;
    }

    setAiPhase("analysis");
    const result = await callAnalyzeAPI(description);
    if (result) {
      setAnalysisResult(result);
      addAIHistory(
        {
          disease: aiSelectedDisease.name,
          symptoms: [...aiSelectedSymptoms],
          details: { ...aiSymptomDetails },
          historyMode: aiHistoryMode,
          historyText: aiHistoryText,
          uploadedFile: aiUploadedFileName,
        },
        result
      );
    }
  };

  const isPromptMode = activeMode === "Prompt";
  const isAIMode = activeMode === "AI Mode";

  const formatLineToHtml = (line) => {
    return line.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  };

  // --- NEW: Logout handler ---
  const handleLogout = () => {
    setUser(null);
    setAuthMode(null);
    setSidebarOpen(false);
    window.location.reload(); // <-- Refresh page on logout
  };

  // --- NEW: Load history from localStorage when user logs in ---
  useEffect(() => {
    if (user) {
      const key = `history_${user}`;
      const stored = localStorage.getItem(key);
      setHistory(stored ? JSON.parse(stored) : []);
    } else {
      setHistory([]);
    }
  }, [user]);

  // --- NEW: Save history to localStorage when it changes ---
  useEffect(() => {
    if (user) {
      const key = `history_${user}`;
      localStorage.setItem(key, JSON.stringify(history));
    }
  }, [history, user]);

  // --- NEW: Add to history after analysis (Prompt mode) ---
  const addPromptHistory = (input, result) => {
    if (!user) return;
    setHistory((prev) => [
      { type: "prompt", input, result, ts: Date.now() },
      ...prev.slice(0, 49), // limit to 50
    ]);
  };

  // --- NEW: Add to history after analysis (AI mode) ---
  const addAIHistory = (aiData, result) => {
    if (!user) return;
    setHistory((prev) => [
      { type: "ai", aiData, result, ts: Date.now() },
      ...prev.slice(0, 49),
    ]);
  };

  // --- NEW: Click handler for sidebar items ---
  const handleHistoryClick = (item) => {
    setSidebarOpen(false);
    if (item.type === "prompt") {
      setActiveMode("Prompt");
      setPromptValue(item.input);
      setAnalysisResult(item.result);
      setExpanded(true);
    } else if (item.type === "ai") {
      setActiveMode("AI Mode");
      // Restore AI state
      setAiSelectedDisease({ name: item.aiData.disease, symptoms: [] });
      setAiQuery(item.aiData.disease);
      setAiAvailableSymptoms(item.aiData.symptoms || []);
      setAiSelectedSymptoms(item.aiData.symptoms || []);
      setAiSymptomDetails(item.aiData.details || {});
      setAiHistoryMode(item.aiData.historyMode || null);
      setAiHistoryText(item.aiData.historyText || "");
      setAiUploadedFileName(item.aiData.uploadedFile || "");
      setAiPhase("analysis");
      setAnalysisResult(item.result);
      setAiExpanded(true);
    }
  };

  // --- NEW: Format date/time for sidebar ---
  const formatTime = (ts) => {
    const d = new Date(ts);
    return d.toLocaleString([], { dateStyle: "short", timeStyle: "short" });
  };

  // --- NEW: Reset all search/AI state on user change ---
  useEffect(() => {
    if (user) {
      // Reset all search, response, and AI state when a new user logs in or signs up
      setPromptValue("");
      setExpanded(false);
      setResponse("");
      setAnalysisResult({ report: "", confidence: null });
      setError("");
      setActiveMode("AI Mode");
      resetAIState();
    }
    // Do not reset user on logout here (handled by logout)
    // eslint-disable-next-line
  }, [user]);

  return (
    <div>
      <style>{sidebarStyles}</style>
      {/* --- NEW: Sidebar toggle button --- */}
      {user && (
        <button
          className="sidebar-toggle-btn"
          style={{ left: sidebarOpen ? 278 : 18 }}
          onClick={() => setSidebarOpen((v) => !v)}
          aria-label={sidebarOpen ? "Close history sidebar" : "Open history sidebar"}
        >
          {sidebarOpen ? "←" : "☰"}
        </button>
      )}
      {/* --- NEW: Sidebar --- */}
      {user && (
        <aside className={`sidebar${sidebarOpen ? "" : " closed"}`}>
          <div className="sidebar-header">
            <span>🕑 History</span>
            <button
              style={{
                background: "none",
                border: "none",
                fontSize: "1.2rem",
                cursor: "pointer",
                color: "#888",
                marginLeft: 8,
              }}
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
            >
              ×
            </button>
          </div>
          <ul className="sidebar-list">
            {history.length === 0 && (
              <li className="sidebar-empty">No analysis yet.</li>
            )}
            {history.map((item, idx) => (
              <li
                key={item.ts}
                className="sidebar-item"
                onClick={() => handleHistoryClick(item)}
                title={item.type === "prompt"
                  ? item.input
                  : `Disease: ${item.aiData.disease}\nSymptoms: ${item.aiData.symptoms?.join(", ") || ""}`
                }
              >
                <div>
                  <span style={{ fontWeight: 500 }}>
                    {item.type === "prompt"
                      ? "Prompt"
                      : item.aiData.disease}
                  </span>
                  <span style={{ float: "right", color: "#888", fontSize: "0.85em" }}>
                    {formatTime(item.ts)}
                  </span>
                </div>
                <div style={{ color: "#555", fontSize: "0.93em", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {item.type === "prompt"
                    ? item.input
                    : (item.aiData.symptoms?.join(", ") || "")}
                </div>
              </li>
            ))}
          </ul>
        </aside>
      )}
      <div className="animated-bg"></div>
      <nav className="navbar" ref={navbarRef} style={user && sidebarOpen ? { marginLeft: 270 } : {}}>
        <div className="nav-content">
          <a href="#" className="logo">Comorbid Copilot</a>
          <div className="nav-buttons">
            {/* --- CHANGED: Show user email and logout if logged in, else show login/signup --- */}
            {user ? (
              <>
                <span className="nav-user">👤 {user}</span>
                <button onClick={handleLogout} className="nav-btn logout-btn">Logout</button>
              </>
            ) : (
              <>
                <button onClick={() => setAuthMode('login')} className="nav-btn login-btn">Login</button>
                <button onClick={() => setAuthMode('signup')} className="nav-btn signup-btn"><span>Sign Up</span></button>
              </>
            )}
          </div>
        </div>
      </nav>
      <main className="main-container" style={user && sidebarOpen ? { marginLeft: 270 } : {}}>
        {/* ... (all your other main content remains unchanged) */}
        <div className="hero-section">
          <div className="mode-selector">
            {["AI Mode", "Prompt"].map((mode) => (
              <button key={mode} className={`mode-btn ${activeMode === mode ? "active" : ""}`} onClick={() => setActiveMode(mode)} type="button">
                {mode}
              </button>
            ))}
          </div>
          <h1 className="title">
            Your AI Medical <span className="highlight">Assistant</span>
          </h1>
          <p className="subtitle">
            Get instant, evidence-based medical insights and support for complex comorbidity management.
          </p>
          
          {error && <div className="ai-error"><strong>Error:</strong> {error}</div>}

          {isPromptMode && (
            <div className={`search-container ${expanded || isLoading ? "expanded" : ""}`}>
              <form className="search-wrapper" onSubmit={handleSearch}>
                <textarea
                  className="search-input multiline" ref={searchInputRef} placeholder={placeholder}
                  rows={1} value={promptValue} disabled={isLoading}
                  onChange={(e) => {
                    setPromptValue(e.target.value);
                    autosizePrompt(e.target);
                  }}
                />
                <button type="submit" className="search-btn" disabled={isLoading}>
                  {isLoading ? "..." : "→"}
                </button>
              </form>
              { (expanded || isLoading) && (analysisResult.report || isLoading) && (
                <div className="search-response">
                  {isLoading ? "Analyzing..." : (
                    <>
                      <div dangerouslySetInnerHTML={{ __html: formatLineToHtml(analysisResult.report) }} />
                      {analysisResult.confidence !== null && (
                        <div className="confidence-score">
                          <strong>Confidence Score:</strong> {analysisResult.confidence}%
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {isAIMode && (
            <div className={`search-container ${aiExpanded || isLoading ? "expanded" : ""} ${diseaseSuggestions.length > 0 && !aiSelectedDisease ? "has-suggest" : ""}`}>
              <div className="search-wrapper ai-wrapper">
                <input
                  type="text" className="search-input" placeholder="Search a disease (e.g., Hypertension)"
                  value={aiQuery}
                  onChange={(e) => {
                    setAiQuery(e.target.value);
                    if (aiSelectedDisease) {
                      resetAIState();
                      setAiQuery(e.target.value);
                    }
                  }}
                />
                {diseaseSuggestions.length > 0 && !aiSelectedDisease && (
                  <ul className="ai-suggest">
                    {diseaseSuggestions.map((d) => (
                      <li key={d.name} className="ai-suggest-item" onClick={() => handleSelectDisease(d)}>
                        {d.name}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              
              {aiSelectedDisease && (
                <div className="ai-views">
                  <div className={`ai-input-view ${aiPhase === "analysis" ? "collapsed" : "visible"}`}>
                    <div className="ai-disease-head">
                      <div className="ai-disease-title">{aiSelectedDisease.name}</div>
                      <button className="ai-change-btn" onClick={resetAIState} type="button">
                        Change
                      </button>
                    </div>
                    
                    <div className="ai-section">
                      <div className="ai-section-title">Select common associated symptoms</div>
                      <div className="ai-bubbles">
                        {[...new Set([...aiAvailableSymptoms, ...customSymptoms])].map((sym) => {
                          const selected = aiSelectedSymptoms.includes(sym);
                          const isCustom = !aiAvailableSymptoms.includes(sym);
                          return (
                            <button key={sym} className={`ai-bubble ${selected ? "selected" : ""} ${isCustom ? "custom" : ""}`} onClick={() => toggleSymptom(sym)} type="button">
                              {sym}
                              {isCustom && (<span className="ai-remove">×</span>)}
                            </button>
                          );
                        })}
                        <button className={`ai-bubble other ${aiShowOtherInput ? "active" : ""}`} onClick={() => setAiShowOtherInput((v) => !v)} type="button">
                          Other +
                        </button>
                      </div>
                      {aiShowOtherInput && (
                        <div className="ai-other-row">
                          <input className="ai-other-input" placeholder="Type custom symptom and press Enter" value={aiOtherValue} onChange={(e) => setAiOtherValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustomSymptom(); } }} />
                          <button className="ai-add-btn" onClick={addCustomSymptom} type="button">Add</button>
                        </div>
                      )}
                    </div>
                    
                    <div className="ai-section">
                      <div className="ai-section-title">Describe selected symptoms</div>
                      {aiSelectedSymptoms.length === 0 ? (
                        <div className="ai-empty">No symptoms selected yet.</div>
                      ) : (
                        <div className="ai-details-list">
                          {aiSelectedSymptoms.map((sym) => (
                            <div key={sym} className="ai-detail-item">
                              <div className="ai-detail-label">
                                {sym}
                                <button className="ai-remove-btn" onClick={() => toggleSymptom(sym)} aria-label={`Remove ${sym}`} type="button">×</button>
                              </div>
                              <input className="ai-detail-input" placeholder={`${sym}: describe values/nature/duration...`} value={aiSymptomDetails[sym] || ""} onChange={(e) => updateSymptomDetail(sym, e.target.value)} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="ai-section">
                      <div className="ai-section-title">Medical history</div>
                      <div className="ai-history-tiles">
                        <button className={`ai-history-tile ${aiHistoryMode === "text" ? "active" : ""}`} onClick={() => setAiHistoryMode("text")} type="button">
                          <div className="ai-history-icon">📝</div>
                          <div className="ai-history-title">Fill in text</div>
                        </button>
                        <label className={`ai-history-tile ${aiHistoryMode === "upload" ? "active" : ""}`}>
                          <input type="file" className="ai-file" accept="application/pdf" onChange={onFileChange} />
                          <div className="ai-history-icon">📄</div>
                          <div className="ai-history-title">Upload document</div>
                          {aiUploadedFileName && (<div className="ai-file-name">{aiUploadedFileName}</div>)}
                        </label>
                      </div>
                      {aiHistoryMode === "text" && (<textarea className="ai-history-textarea" placeholder="Type relevant medical history..." value={aiHistoryText} onChange={(e) => setAiHistoryText(e.target.value)} />)}
                      {aiHistoryMode === "upload" && (
                        <div className="ai-upload-info">
                          {pdfExtracting
                            ? <div>Extracting text from PDF...</div>
                            : aiUploadedFileName
                            ? (<div>Uploaded: {aiUploadedFileName}</div>)
                            : (<div className="ai-upload-prompt">Select a file to attach.</div>)
                          }
                        </div>
                      )}
                    </div>

                    <div className="ai-submit-row">
                      <button className="ai-submit-btn" onClick={handleAISubmit} disabled={!aiSelectedDisease || aiSelectedSymptoms.length === 0 || isLoading || pdfExtracting} type="button">
                        {isLoading ? "Analyzing..." : "Analyze"}
                      </button>
                    </div>
                  </div>
                  
                  <div className={`ai-response-view ${aiPhase === "analysis" ? "visible" : "collapsed"}`}>
                    {isLoading && <div className="search-response">Analyzing...</div>}
                    {!isLoading && error && <div className="ai-error" style={{textAlign:'left'}}><strong>Error:</strong> {error}</div>}
                    {!isLoading && analysisResult.report && (
                      <div className="ai-analysis">
                        <div className="ai-chat">
                          <div className="ai-msg ai-msg-assistant">
                            <div dangerouslySetInnerHTML={{ __html: formatLineToHtml(analysisResult.report) }} />
                          </div>
                        </div>
                        {analysisResult.confidence !== null && (
                          <div className="confidence-score">
                            <strong>Confidence Score:</strong> {analysisResult.confidence}%
                          </div>
                        )}
                        <div className="ai-analysis-actions">
                          <button
                            type="button"
                            className="ai-change-btn"
                            onClick={() => setAiPhase("input")}
                            title="Go back and edit inputs"
                          >
                            Edit inputs
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon">🔬</div>
              <h3 className="feature-title"> Interaction Analysis</h3>
              <p className="feature-desc">Our system checks proposed treatments against a patient's health information to flag potential conflicts.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">📊</div>
              <h3 className="feature-title">FDA-Grounded Evidence</h3>
              <p className="feature-desc">All insights are based on authoritative, evidence-based data from the latest official FDA drug labels.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">📋</div>
              <h3 className="feature-title">Actionable Clinical Reports</h3>
              <p className="feature-desc">Get a concise report with conflict analysis, risks, and treatment recommendations for fast clinical decisions.</p>
            </div>
          </div>
        </div>
      </main>

      {/* *** ADD THIS SECTION: Conditionally render the modals based on the authMode state *** */}
      {authMode === 'login' && <Login onClose={() => setAuthMode(null)} onLogin={setUser} />}
      {authMode === 'signup' && <Signup onClose={() => setAuthMode(null)} onSignup={setUser} />}
    </div>
  );
}

export default App;