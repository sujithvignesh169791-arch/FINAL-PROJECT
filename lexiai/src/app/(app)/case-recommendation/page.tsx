"use client";

import { motion } from "framer-motion";
import { ChevronRight, Gavel, Scale, Loader2, Search, Landmark, BookOpen } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiFetch, getAuthToken } from "@/lib/api";

interface PrecedentItem {
  id?: string;
  name?: string;
  title?: string;
  court?: string;
  year?: string | number;
  citation?: string;
  filename?: string;
  desc?: string;
  match?: string;
  relevance_score?: number;
  match_rationale?: string;
  statutory_sections?: string[];
}

interface CaseDataResponse {
  active_document: { id: string; filename: string } | null;
  legal_context: string;
  matter_type: string;
  available_documents: Array<{ id: string; filename: string }>;
  precedents: PrecedentItem[];
}

interface CorpusItem {
  id: string;
  title: string;
  corpus_type: string;
  citation?: string;
  court?: string;
  court_or_jurisdiction?: string;
  decision_date?: string;
  contract_type?: string;
  preview_text?: string;
  year?: string | number;
  source_filename?: string;
  summary?: string;
}

interface HighCourtItem {
  court_code: string;
  court_name: string;
  established_year: number | string;
  state?: string;
  state_name?: string;
  jurisdiction?: string;
  benches_count?: number;
  bench_count?: number;
  case_types_count?: number;
  principal_seat?: string;
}

export default function CaseRecommendationPage() {
  const [activeTab, setActiveTab] = useState<"precedents" | "corpus" | "highcourts">("precedents");
  const [loading, setLoading] = useState(true);
  const [caseData, setCaseData] = useState<CaseDataResponse>({
    active_document: null,
    legal_context: "Loading legal context from database...",
    matter_type: "Corporate & Judicial",
    available_documents: [],
    precedents: []
  });
  const [selectedDocId, setSelectedDocId] = useState<string>("");

  // Public Corpus Explorer State
  const [publicCorpus, setPublicCorpus] = useState<CorpusItem[]>([]);
  const [corpusSearch, setCorpusSearch] = useState("");
  const [corpusFilter, setCorpusFilter] = useState<string>("all");
  const [loadingCorpus, setLoadingCorpus] = useState(false);

  // High Courts Explorer State
  const [highCourts, setHighCourts] = useState<HighCourtItem[]>([]);
  const [courtSearch, setCourtSearch] = useState("");
  const [loadingCourts, setLoadingCourts] = useState(false);

  const fetchRecommendations = useCallback(async (docId?: string) => {
    setLoading(true);
    const token = getAuthToken();
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const endpoint = docId ? `/api/v1/cases/recommendations?doc_id=${docId}` : `/api/v1/cases/recommendations`;
      const res = await apiFetch(endpoint);
      if (res.ok) {
        const data: CaseDataResponse = await res.json();
        setCaseData(data);
        if (data.active_document && !selectedDocId) {
          setSelectedDocId(data.active_document.id);
        }
      }
    } catch (err) {
      console.error("Failed to load case recommendations:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedDocId]);

  const fetchPublicCorpus = useCallback(async (query = "", filter = "all") => {
    setLoadingCorpus(true);
    try {
      let url = "/api/v1/cases/public-corpus?limit=40";
      if (query.trim()) url += `&q=${encodeURIComponent(query.trim())}`;
      if (filter !== "all") url += `&corpus_type=${encodeURIComponent(filter)}`;
      const res = await apiFetch(url);
      if (res.ok) {
        const data: CorpusItem[] = await res.json();
        setPublicCorpus(data);
      }
    } catch (err) {
      console.error("Public corpus fetch error:", err);
    } finally {
      setLoadingCorpus(false);
    }
  }, []);

  const fetchHighCourts = useCallback(async (query = "") => {
    setLoadingCourts(true);
    try {
      const url = query.trim() ? `/api/v1/cases/high-courts?q=${encodeURIComponent(query.trim())}` : `/api/v1/cases/high-courts`;
      const res = await apiFetch(url);
      if (res.ok) {
        const data: HighCourtItem[] = await res.json();
        setHighCourts(data);
      }
    } catch (err) {
      console.error("High courts fetch error:", err);
    } finally {
      setLoadingCourts(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    const init = async () => {
      await Promise.resolve();
      if (!ignore) {
        await fetchRecommendations();
      }
    };
    void init();
    return () => { ignore = true; };
  }, [fetchRecommendations]);

  useEffect(() => {
    let ignore = false;
    const loadTab = async () => {
      await Promise.resolve();
      if (ignore) return;
      if (activeTab === "corpus" && publicCorpus.length === 0) {
        await fetchPublicCorpus(corpusSearch, corpusFilter);
      } else if (activeTab === "highcourts" && highCourts.length === 0) {
        await fetchHighCourts(courtSearch);
      }
    };
    void loadTab();
    return () => { ignore = true; };
  }, [activeTab, corpusFilter, corpusSearch, courtSearch, fetchHighCourts, fetchPublicCorpus, highCourts.length, publicCorpus.length]);

  const handleDocChange = (id: string) => {
    setSelectedDocId(id);
    void fetchRecommendations(id);
  };

  return (
    <div className="space-y-6 pb-10 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-serif font-semibold text-ivory mb-2">Legal Precedents & Jurisdictions</h1>
          <p className="text-white/50 text-sm">
            AI-matched legal precedents, Indian Supreme Court holdings, CUAD commercial contracts, and High Court registries.
          </p>
        </div>

        {activeTab === "precedents" && caseData.available_documents?.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-white/40">Matter:</span>
            <select
              value={selectedDocId}
              onChange={(e) => handleDocChange(e.target.value)}
              className="px-3 py-2 rounded-lg bg-charcoal/80 border border-white/10 text-ivory text-sm focus:outline-none focus:ring-1 focus:ring-gold max-w-[220px] truncate"
            >
              {caseData.available_documents.map((d) => (
                <option key={d.id} value={d.id} className="bg-charcoal text-ivory">
                  {d.filename}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-white/10 gap-6 text-sm">
        <button
          onClick={() => setActiveTab("precedents")}
          className={`pb-3 font-medium flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === "precedents" 
              ? "border-gold text-gold" 
              : "border-transparent text-white/50 hover:text-ivory"
          }`}
        >
          <Gavel className="w-4 h-4" />
          Precedent Recommendations
        </button>
        <button
          onClick={() => setActiveTab("corpus")}
          className={`pb-3 font-medium flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === "corpus" 
              ? "border-gold text-gold" 
              : "border-transparent text-white/50 hover:text-ivory"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Public Research Corpus ({caseData.precedents?.length > 0 ? "50+ Holdings" : "Corpus"})
        </button>
        <button
          onClick={() => setActiveTab("highcourts")}
          className={`pb-3 font-medium flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === "highcourts" 
              ? "border-gold text-gold" 
              : "border-transparent text-white/50 hover:text-ivory"
          }`}
        >
          <Landmark className="w-4 h-4" />
          High Court Registries
        </button>
      </div>

      {/* TAB 1: PRECEDENTS */}
      {activeTab === "precedents" && (
        <>
          {loading ? (
            <div className="p-12 glass rounded-2xl border border-white/5 flex flex-col items-center justify-center space-y-3">
              <Loader2 className="w-8 h-8 text-gold animate-spin" />
              <p className="text-sm text-white/50">Matching database matter with judicial precedents...</p>
            </div>
          ) : (
            <>
              <div className="glass p-6 rounded-2xl border border-white/5 bg-white/5 mb-8">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                  <h3 className="text-lg font-medium text-ivory">
                    Context: {caseData.active_document ? caseData.active_document.filename : "Active Legal Matter"}
                  </h3>
                  <span className="text-xs font-medium bg-gold/10 text-gold px-3 py-1 rounded-full border border-gold/20">
                    {caseData.matter_type}
                  </span>
                </div>
                <p className="text-sm text-white/60 leading-relaxed max-w-3xl">
                  {caseData.legal_context}
                </p>
              </div>

              <h3 className="text-xl font-serif font-semibold text-ivory mb-4">Recommended Precedents & Authorities</h3>

              <div className="space-y-4">
                {caseData.precedents?.length === 0 ? (
                  <div className="p-8 text-center text-white/50 border border-white/5 rounded-xl">
                    No precedent matches available. Upload relevant legal documents to populate recommendations.
                  </div>
                ) : (
                  caseData.precedents.map((precedent, i: number) => (
                    <motion.div 
                      key={i}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="glass p-5 rounded-xl border border-white/5 bg-white/5 hover:bg-white/10 transition-colors group cursor-pointer"
                    >
                      <div className="flex flex-col md:flex-row justify-between gap-4">
                        <div className="flex items-start gap-4">
                          <div className="mt-1 w-10 h-10 rounded-full bg-navy border border-white/10 flex items-center justify-center shrink-0">
                            <Gavel className="w-5 h-5 text-gold/70" />
                          </div>
                          <div>
                            <h4 className="text-lg font-medium text-ivory group-hover:text-gold transition-colors">{precedent.name}</h4>
                            <div className="flex items-center gap-3 text-xs text-white/40 mt-1 mb-2 flex-wrap">
                              <span className="flex items-center gap-1"><Scale className="w-3 h-3" /> {precedent.court}</span>
                              <span>&bull;</span>
                              <span>{precedent.year}</span>
                              {precedent.citation && (
                                <>
                                  <span>&bull;</span>
                                  <span className="text-gold/90 font-mono text-[11px] bg-gold/10 px-2 py-0.5 rounded border border-gold/20">{precedent.citation}</span>
                                </>
                              )}
                              {precedent.filename && (
                                <>
                                  <span>&bull;</span>
                                  <span className="text-white/30 text-[11px] truncate max-w-xs">{precedent.filename}</span>
                                </>
                              )}
                            </div>
                            <p className="text-sm text-white/60">{precedent.desc}</p>
                          </div>
                        </div>
                        
                        <div className="flex md:flex-col items-center justify-between md:justify-center md:items-end md:w-32 shrink-0 border-t md:border-t-0 md:border-l border-white/10 pt-4 md:pt-0 md:pl-4 mt-2 md:mt-0">
                          <div className="text-center">
                            <span className="block text-2xl font-bold text-ivory">{precedent.match}</span>
                            <span className="text-[10px] text-white/50 uppercase tracking-wider">Match</span>
                          </div>
                          <ChevronRight className="w-5 h-5 text-white/30 group-hover:text-ivory md:mt-2 transition-colors" />
                        </div>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* TAB 2: PUBLIC RESEARCH CORPUS */}
      {activeTab === "corpus" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
              <input
                type="text"
                placeholder="Search case titles, citations, parties, or contract types..."
                value={corpusSearch}
                onChange={(e) => {
                  setCorpusSearch(e.target.value);
                  fetchPublicCorpus(e.target.value, corpusFilter);
                }}
                className="w-full bg-charcoal/60 border border-white/10 rounded-lg py-2 pl-9 pr-4 text-sm text-ivory placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-gold"
              />
            </div>

            <div className="flex items-center gap-2 p-1 rounded-lg bg-charcoal/60 border border-white/10 text-xs">
              <button
                onClick={() => { setCorpusFilter("all"); fetchPublicCorpus(corpusSearch, "all"); }}
                className={`px-3 py-1 rounded-md transition-colors ${
                  corpusFilter === "all" ? "bg-white/10 text-gold font-semibold" : "text-white/50 hover:text-ivory"
                }`}
              >
                All Documents
              </button>
              <button
                onClick={() => { setCorpusFilter("INDIAN_SUPREME_COURT"); fetchPublicCorpus(corpusSearch, "INDIAN_SUPREME_COURT"); }}
                className={`px-3 py-1 rounded-md transition-colors ${
                  corpusFilter === "INDIAN_SUPREME_COURT" ? "bg-gold/20 text-gold font-semibold" : "text-white/50 hover:text-ivory"
                }`}
              >
                Supreme Court Judgments
              </button>
              <button
                onClick={() => { setCorpusFilter("CUAD_CONTRACT"); fetchPublicCorpus(corpusSearch, "CUAD_CONTRACT"); }}
                className={`px-3 py-1 rounded-md transition-colors ${
                  corpusFilter === "CUAD_CONTRACT" ? "bg-cyan-500/20 text-cyan-400 font-semibold" : "text-white/50 hover:text-ivory"
                }`}
              >
                CUAD Contracts
              </button>
            </div>
          </div>

          {loadingCorpus ? (
            <div className="p-12 glass rounded-2xl border border-white/5 flex flex-col items-center justify-center space-y-3">
              <Loader2 className="w-8 h-8 text-gold animate-spin" />
              <p className="text-sm text-white/50">Searching public legal research corpus...</p>
            </div>
          ) : publicCorpus.length === 0 ? (
            <div className="p-12 text-center text-white/40 glass rounded-2xl border border-white/5">
              No public corpus records matched your query.
            </div>
          ) : (
            <div className="space-y-3">
              {publicCorpus.map((doc, idx) => (
                <div key={idx} className="glass p-5 rounded-xl border border-white/5 bg-white/5 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-ivory text-base">{doc.title}</span>
                    <span className={`text-[11px] px-2.5 py-0.5 rounded-full border font-mono ${
                      doc.corpus_type === "INDIAN_SUPREME_COURT" 
                        ? "bg-gold/10 text-gold border-gold/20" 
                        : "bg-cyan-500/10 text-cyan-400 border-cyan-500/20"
                    }`}>
                      {doc.corpus_type === "INDIAN_SUPREME_COURT" ? "Supreme Court Precedent" : "CUAD Commercial Contract"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-white/40 flex-wrap">
                    <span>{doc.court_or_jurisdiction || "Jurisdiction Standard"}</span>
                    <span>&bull;</span>
                    <span>Year: {doc.year || "Cataloged"}</span>
                    {doc.citation && (
                      <>
                        <span>&bull;</span>
                        <span className="text-gold/90 font-mono text-[11px]">{doc.citation}</span>
                      </>
                    )}
                    <span>&bull;</span>
                    <span className="text-white/30 text-[11px]">File: {doc.source_filename}</span>
                  </div>
                  <p className="text-sm text-white/70 leading-relaxed">{doc.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: HIGH COURTS EXPLORER */}
      {activeTab === "highcourts" && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
            <input
              type="text"
              placeholder="Search High Courts by state, court code, or bench..."
              value={courtSearch}
              onChange={(e) => {
                setCourtSearch(e.target.value);
                fetchHighCourts(e.target.value);
              }}
              className="w-full bg-charcoal/60 border border-white/10 rounded-lg py-2 pl-9 pr-4 text-sm text-ivory placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-gold"
            />
          </div>

          {loadingCourts ? (
            <div className="p-12 glass rounded-2xl border border-white/5 flex flex-col items-center justify-center space-y-3">
              <Loader2 className="w-8 h-8 text-gold animate-spin" />
              <p className="text-sm text-white/50">Loading verified Indian High Court registries...</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {highCourts.map((court, idx) => (
                <div key={idx} className="glass p-5 rounded-xl border border-white/5 bg-white/5 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-ivory text-base">{court.court_name}</h4>
                    <span className="text-xs font-mono text-gold bg-gold/10 px-2 py-0.5 rounded border border-gold/20">
                      {court.court_code}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-white/50 pt-2 border-t border-white/5">
                    <span>State: <strong className="text-ivory font-normal">{court.state_name}</strong></span>
                    <span>Benches: <strong className="text-ivory font-normal">{court.bench_count}</strong></span>
                    <span>Case Types: <strong className="text-ivory font-normal">{court.case_types_count}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
