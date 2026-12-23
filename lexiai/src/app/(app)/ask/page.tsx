"use client";

import { motion } from "framer-motion";
import {
  Bot,
  Send,
  Loader2,
  FileText,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  HelpCircle,
  Plus,
  Copy,
  Check,
  RotateCcw,
  Sparkles,
  History,
  ExternalLink
} from "lucide-react";
import Link from "next/link";
import { useState, useEffect, useRef, Fragment, type ReactNode } from "react";
import { apiFetch, formatApiError, getAuthToken } from "@/lib/api";

interface SourceItem {
  document_id: string;
  document_name: string;
  page_number?: number | null;
  chunk_index?: number | null;
  excerpt: string;
  score?: number | null;
}

interface ChatMessageState {
  role: "user" | "assistant";
  content: string;
  sources?: SourceItem[];
}

interface ChatSessionItem {
  id: string;
  title: string;
  document_id?: string | null;
  created_at?: string | null;
  messages: Array<{
    id: string;
    session_id: string;
    role: "user" | "assistant";
    content: string;
    created_at?: string | null;
  }>;
}

const QUICK_PROMPTS = [
  "Summarize the key terms and parties",
  "What are the termination and notice clauses?",
  "List payment terms and financial obligations",
  "Highlight key legal risks or penalties"
];

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-ivory">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1.5" />;
        }
        if (/^#{1,3}\s+/.test(line)) {
          const heading = line.replace(/^#{1,3}\s+/, "");
          return (
            <p key={idx} className="font-semibold text-gold pt-1">
              {renderInlineFormatting(heading)}
            </p>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          const item = line.replace(/^[-*•]\s+/, "");
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="text-gold shrink-0">•</span>
              <span className="flex-1">{renderInlineFormatting(item)}</span>
            </div>
          );
        }
        const numberedMatch = line.match(/^(\d+\.)\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="text-gold font-medium shrink-0">{numberedMatch[1]}</span>
              <span className="flex-1">{renderInlineFormatting(numberedMatch[2])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

const WELCOME_MESSAGE: ChatMessageState = {
  role: "assistant",
  content:
    "Hello! I am LEXIAI. Ask me questions about your uploaded legal documents, contracts, or court filings. I will ground my answers strictly in verified document evidence."
};

export default function AskPage() {
  const [messages, setMessages] = useState<ChatMessageState[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ChatSessionItem[]>([]);
  const [documents, setDocuments] = useState<Array<{ id: string; filename: string; file_type?: string; upload_status: string }>>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>("all");
  const [includePublicCorpus, setIncludePublicCorpus] = useState<boolean>(false);
  const [expandedSources, setExpandedSources] = useState<Record<number, boolean>>({});
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  const loadSessions = async () => {
    const token = getAuthToken();
    if (!token) return;
    try {
      const res = await apiFetch("/api/v1/chat/sessions");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setSessions(data);
        }
      }
    } catch (err) {
      console.error("Failed to load chat sessions:", err);
    }
  };

  // Load available documents, recent sessions, and parse docId query param
  useEffect(() => {
    const fetchInitialData = async () => {
      const token = getAuthToken();
      if (!token) return;

      try {
        const [docsRes, sessionsRes] = await Promise.all([
          apiFetch("/api/v1/documents"),
          apiFetch("/api/v1/chat/sessions")
        ]);

        if (docsRes.ok) {
          const data = await docsRes.json();
          if (Array.isArray(data)) {
            setDocuments(data);

            if (typeof window !== "undefined") {
              const params = new URLSearchParams(window.location.search);
              const paramDocId = params.get("docId");
              if (paramDocId && data.some((d) => d.id === paramDocId)) {
                setSelectedDocId(paramDocId);
              }
            }
          }
        }

        if (sessionsRes.ok) {
          const sessData = await sessionsRes.json();
          if (Array.isArray(sessData)) {
            setSessions(sessData);
          }
        }
      } catch (err) {
        console.error("Failed to load chat workspace data:", err);
      }
    };

    fetchInitialData();
  }, []);

  const handleDocChange = (docId: string) => {
    setSelectedDocId(docId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (docId && docId !== "all") {
        url.searchParams.set("docId", docId);
      } else {
        url.searchParams.delete("docId");
      }
      window.history.replaceState({}, "", url.toString());
    }
  };

  const handleSelectSession = (targetSessionId: string) => {
    if (!targetSessionId) {
      handleNewChat();
      return;
    }
    const found = sessions.find((s) => s.id === targetSessionId);
    if (!found) return;
    setSessionId(found.id);
    setError(null);
    setLastFailedQuestion(null);
    setExpandedSources({});
    if (found.document_id && documents.some((d) => d.id === found.document_id)) {
      handleDocChange(found.document_id);
    } else if (!found.document_id) {
      handleDocChange("all");
    }
    const restored: ChatMessageState[] = (found.messages || []).map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.content
    }));
    setMessages(restored.length > 0 ? restored : [WELCOME_MESSAGE]);
  };

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const token = getAuthToken();
    if (!token) {
      setError("Please sign in first to query your legal documents.");
      return;
    }

    setError(null);
    setLastFailedQuestion(null);
    setInput("");

    const newMessages: ChatMessageState[] = [
      ...messages,
      { role: "user", content: trimmed }
    ];
    setMessages(newMessages);
    setLoading(true);

    try {
      const payload: {
        question: string;
        document_id?: string;
        session_id?: string;
        include_public_corpus: boolean;
      } = {
        question: trimmed,
        include_public_corpus: includePublicCorpus
      };

      if (selectedDocId && selectedDocId !== "all") {
        payload.document_id = selectedDocId;
      }

      if (sessionId) {
        payload.session_id = sessionId;
      }

      const res = await apiFetch("/api/v1/chat/query", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(formatApiError(errData, "Failed to retrieve grounded answer."));
      }

      const data = await res.json();
      if (data.session_id) {
        setSessionId(data.session_id);
      }

      const assistantIndex = newMessages.length;
      setMessages([
        ...newMessages,
        {
          role: "assistant",
          content: data.answer,
          sources: data.sources || []
        }
      ]);
      if (Array.isArray(data.sources) && data.sources.length > 0 && data.sources.length <= 3) {
        setExpandedSources((prev) => ({ ...prev, [assistantIndex]: true }));
      }
      loadSessions();
    } catch (err: unknown) {
      console.error("Chat error:", err);
      const msg = err instanceof Error ? err.message : "An error occurred while answering.";
      setError(msg);
      setLastFailedQuestion(trimmed);
      setMessages([
        ...newMessages,
        {
          role: "assistant",
          content: `Unable to complete that request: ${msg}`
        }
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleSend = () => {
    void sendQuestion(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const toggleSources = (index: number) => {
    setExpandedSources(prev => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  const handleCopy = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((curr) => (curr === idx ? null : curr)), 2000);
    } catch {
      // Clipboard write unavailable in non-HTTPS contexts
    }
  };

  const handleNewChat = () => {
    setSessionId(null);
    setExpandedSources({});
    setLastFailedQuestion(null);
    setMessages([
      {
        role: "assistant",
        content:
          "Starting a new conversation. What would you like to inquire about in your legal documents?"
      }
    ]);
    setError(null);
    inputRef.current?.focus();
  };

  const completedDocs = documents.filter((d) => d.upload_status === "completed");
  const showQuickPrompts = messages.length === 1 && !loading;

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col max-w-4xl mx-auto">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-serif font-semibold text-ivory mb-1">Ask LEXIAI</h1>
          <p className="text-white/50 text-sm">
            Chat with your AI legal assistant grounded strictly in verified document evidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Public Corpus Research Toggle */}
          <button
            onClick={() => setIncludePublicCorpus(prev => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
              includePublicCorpus 
                ? "bg-gold/20 text-gold border-gold/40 shadow-sm"
                : "bg-white/5 text-white/50 border-white/10 hover:text-white/80"
            }`}
            title="Include verified Indian Supreme Court judgments & CUAD contracts in search"
          >
            <span className={`w-2 h-2 rounded-full ${includePublicCorpus ? "bg-gold" : "bg-white/30"}`} />
            Public Research Corpus
          </button>

          {/* Document Scope Selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-white/50 uppercase tracking-wider hidden sm:inline">Scope:</span>
            <select
              value={selectedDocId}
              onChange={(e) => handleDocChange(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-charcoal/80 border border-white/10 text-ivory text-xs focus:outline-none focus:ring-1 focus:ring-gold max-w-[200px] truncate"
            >
              <option value="all">
                All Uploaded Documents ({completedDocs.length})
              </option>
              {documents.map((d) => (
                <option key={d.id} value={d.id} className="bg-charcoal text-ivory">
                  {d.filename}{d.upload_status !== "completed" ? ` (${d.upload_status})` : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Recent Chat Sessions */}
          {sessions.length > 0 && (
            <div className="flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-white/40 hidden sm:inline" />
              <select
                value={sessionId || ""}
                onChange={(e) => handleSelectSession(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-charcoal/80 border border-white/10 text-ivory text-xs focus:outline-none focus:ring-1 focus:ring-gold max-w-[160px] truncate"
                title="Load a previous conversation"
              >
                <option value="">Recent Chats</option>
                {sessions.slice(0, 15).map((s) => (
                  <option key={s.id} value={s.id} className="bg-charcoal text-ivory">
                    {s.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={handleNewChat}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-medium text-ivory transition-colors"
            title="Start New Chat Session"
          >
            <Plus className="w-3.5 h-3.5 text-gold" />
            New Chat
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-3 p-3 rounded-lg bg-burgundy/10 border border-burgundy/30 text-ivory text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-burgundy shrink-0" />
            <span>{error}</span>
          </div>
          {lastFailedQuestion && !loading && (
            <button
              onClick={() => void sendQuestion(lastFailedQuestion)}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-gold text-[11px] font-medium shrink-0 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Retry
            </button>
          )}
        </div>
      )}

      {/* Chat Area */}
      <div className="flex-1 glass rounded-2xl border border-white/5 bg-white/5 flex flex-col overflow-hidden relative">
        <div className="absolute top-0 right-0 w-[50%] h-[50%] bg-gold/5 rounded-full blur-[100px] pointer-events-none" />

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.map((msg, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex gap-4 max-w-[85%] ${
                msg.role === "user" ? "ml-auto flex-row-reverse" : ""
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  msg.role === "assistant"
                    ? "bg-gold text-charcoal font-bold"
                    : "bg-navy border border-gold/30 text-gold text-xs font-bold"
                }`}
              >
                {msg.role === "assistant" ? <Bot className="w-5 h-5" /> : "YOU"}
              </div>

              <div className="space-y-2 flex-1 min-w-0">
                <div
                  className={`p-4 rounded-2xl text-sm leading-relaxed relative group ${
                    msg.role === "assistant"
                      ? "bg-charcoal/80 border border-white/10 text-ivory rounded-tl-sm"
                      : "bg-gold/10 border border-gold/20 text-ivory rounded-tr-sm whitespace-pre-line"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <>
                      <FormattedMessage content={msg.content} />
                      <button
                        onClick={() => void handleCopy(msg.content, i)}
                        className="mt-2 inline-flex items-center gap-1 text-[11px] text-white/40 hover:text-gold transition-colors"
                        title="Copy answer"
                      >
                        {copiedIdx === i ? (
                          <>
                            <Check className="w-3 h-3 text-gold" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </>
                  ) : (
                    msg.content
                  )}
                </div>

                {/* Grounded Evidence Sources Dropdown */}
                {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2 text-xs">
                    <button
                      onClick={() => toggleSources(i)}
                      className="flex items-center gap-1.5 text-gold/80 hover:text-gold transition-colors font-medium py-1"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{msg.sources.length} Verified Evidence Source{msg.sources.length > 1 ? "s" : ""}</span>
                      {expandedSources[i] ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {expandedSources[i] && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="mt-2 space-y-2 border-l-2 border-gold/40 pl-3 py-1"
                      >
                        {msg.sources.map((s, idx) => {
                          const isUserDoc = documents.some((d) => d.id === s.document_id);
                          return (
                            <div
                              key={idx}
                              className="p-2.5 rounded-lg bg-charcoal/60 border border-white/5 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2 text-white/50 text-[11px]">
                                <span className="font-semibold text-ivory truncate">
                                  {s.document_name}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                  {typeof s.score === "number" && (
                                    <span className="text-gold/80">
                                      {Math.round(s.score * 100)}% match
                                    </span>
                                  )}
                                  <span>
                                    {s.page_number ? `Page ${s.page_number}` : "Full Document"}
                                  </span>
                                  {isUserDoc && (
                                    <Link
                                      href={`/analysis?docId=${encodeURIComponent(s.document_id)}`}
                                      className="inline-flex items-center gap-0.5 text-gold hover:underline"
                                      title="Open full document analysis"
                                    >
                                      <span>Analysis</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </Link>
                                  )}
                                </div>
                              </div>
                              <p className="text-white/70 italic text-[11px] leading-relaxed line-clamp-3 hover:line-clamp-none">
                                &ldquo;{s.excerpt}&rdquo;
                              </p>
                            </div>
                          );
                        })}
                      </motion.div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          ))}

          {showQuickPrompts && (
            <div className="pl-12 flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  onClick={() => void sendQuestion(qp)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-charcoal/70 border border-white/10 hover:border-gold/40 hover:text-gold text-xs text-white/75 transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-gold shrink-0" />
                  <span>{qp}</span>
                </button>
              ))}
            </div>
          )}

          {loading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex gap-4 max-w-[85%]"
            >
              <div className="w-8 h-8 rounded-full bg-gold text-charcoal flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="p-4 rounded-2xl bg-charcoal/80 border border-white/10 text-ivory rounded-tl-sm flex items-center gap-3">
                <Loader2 className="w-4 h-4 text-gold animate-spin" />
                <span className="text-sm text-white/70">
                  Retrieving relevant clauses & drafting grounded answer...
                </span>
              </div>
            </motion.div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 border-t border-white/5 bg-charcoal/50">
          <div className="relative flex items-end gap-2 bg-charcoal border border-white/10 rounded-xl p-2 focus-within:ring-1 focus-within:ring-gold/50 transition-colors text-ivory">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                completedDocs.length > 0 || includePublicCorpus
                  ? "Ask a question about your legal documents... (Enter to send, Shift+Enter for new line)"
                  : "Upload a document or enable Public Research Corpus above to ask legal questions..."
              }
              className="flex-1 bg-transparent border-none placeholder:text-white/30 focus:outline-none resize-none py-2 px-2 max-h-32 text-sm"
              rows={1}
              disabled={loading}
            />
            <button
              onClick={handleSend}
              disabled={loading || !input.trim()}
              className="p-2.5 bg-gold text-charcoal rounded-lg hover:bg-gold/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              title="Send Message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-2 text-center flex items-center justify-center gap-1.5">
            <HelpCircle className="w-3 h-3 text-white/30" />
            <span className="text-[10px] text-white/30 uppercase tracking-widest">
              Grounded AI retrieval. Answers require independent legal verification.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
