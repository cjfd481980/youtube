import React, { useState } from 'react';
import { Sparkles, X, Search, PlayCircle, Lightbulb } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const Investigation = () => {
    const [prompt, setPrompt] = useState('');
    const [keywords, setKeywords] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [suggestionsLoading, setSuggestionsLoading] = useState(false);
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [videoType, setVideoType] = useState('TODOS');
    const navigate = useNavigate();

    const handleAiKeywords = async () => {
        if (!prompt) return;
        setLoading(true);
        try {
            const res = await fetch('http://localhost:8000/niches/generate-keywords', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prompt }),
            });
            const data = await res.json();
            if (res.ok && data.keywords) {
                setKeywords(data.keywords);
            } else {
                console.error('API Error:', data.detail || 'Unknown error');
            }
        } catch (error) {
            console.error('Fetch Error:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSuggestNiches = async () => {
        if (!prompt) return;
        setSuggestionsLoading(true);
        try {
            const res = await fetch('http://localhost:8000/niches/suggest-keywords', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prompt }),
            });
            const data = await res.json();
            if (res.ok && data.suggestions) {
                setSuggestions(data.suggestions);
            } else {
                console.error('API Error:', data.detail || 'Unknown error');
            }
        } catch (error) {
            console.error('Fetch Error:', error);
        } finally {
            setSuggestionsLoading(false);
        }
    };

    const addKeyword = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        const newKey = formData.get('manualKey') as string;
        if (newKey && !keywords.includes(newKey)) {
            setKeywords([...keywords, newKey]);
        }
        e.currentTarget.reset();
    };

    const removeKeyword = (key: string) => {
        setKeywords(keywords.filter(k => k !== key));
    };

    const runSearch = () => {
        if (keywords.length === 0) return;
        navigate('/niches/results', { state: { keywords, videoType } });
    };

    return (
        <div className="max-w-4xl mx-auto pt-10 px-6">
            <div className="text-center mb-12">
                <h1 className="text-4xl font-bold text-white mb-2">Nueva Investigación</h1>
                <p className="text-gray-400 text-lg">Define tus temáticas y encuentra tu próximo video viral</p>
            </div>

            <div className="bg-[#1a1a2e] rounded-3xl border border-blue-500/20 p-8 shadow-2xl relative overflow-hidden">
                {/* Background Glow */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-blue-600/10 blur-[100px] pointer-events-none" />

                {/* AI Input */}
                <div className="relative mb-8">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-blue-400">
                        <PlayCircle size={28} />
                    </div>
                    <input
                        type="text"
                        placeholder="¿Qué tipo de videos quieres encontrar?..."
                        className="w-full bg-[#0f0f1a] border border-gray-700/50 rounded-2xl py-5 pl-14 pr-16 text-white text-lg focus:outline-none focus:border-blue-500 transition-all shadow-inner"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAiKeywords()}
                    />
                    <button
                        onClick={handleAiKeywords}
                        disabled={loading}
                        className="absolute right-3 top-1/2 -translate-y-1/2 bg-blue-600 hover:bg-blue-500 text-white p-3 rounded-xl transition-all active:scale-95 disabled:opacity-50"
                    >
                        {loading ? <div className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full" /> : <Search size={20} />}
                    </button>
                </div>

                <div className="flex items-center justify-center gap-4 mb-8 text-sm">
                    <div className="flex items-center gap-2 text-blue-400">
                        <Sparkles size={16} />
                        <span>Búsqueda Mágica</span>
                    </div>
                    <button
                        onClick={handleSuggestNiches}
                        disabled={suggestionsLoading || !prompt}
                        className="flex items-center gap-2 text-purple-400 hover:text-purple-300 transition-colors disabled:opacity-50"
                    >
                        <Lightbulb size={16} />
                        <span>Sugerir Micro-nichos</span>
                    </button>
                </div>

                {/* Suggestions List */}
                {suggestions.length > 0 && (
                    <div className="mb-8 p-6 bg-[#0f0f1a]/80 rounded-2xl border border-purple-500/20 animate-in fade-in slide-in-from-top duration-500">
                        <h3 className="text-xs font-black text-purple-400 uppercase tracking-widest mb-4 flex items-center justify-between">
                            Sugerencias de Alta Oportunidad (CPM 🔥)
                            <button onClick={() => setSuggestions([])} className="text-gray-500 hover:text-white">✕</button>
                        </h3>
                        <div className="flex flex-wrap gap-2">
                            {suggestions.map((s: string) => (
                                <button
                                    key={s}
                                    onClick={() => {
                                        if (!keywords.includes(s)) setKeywords([...keywords, s]);
                                    }}
                                    className="text-[11px] bg-purple-600/10 hover:bg-purple-600/30 text-purple-300 px-3 py-1.5 rounded-lg border border-purple-600/20 transition-all font-medium"
                                >
                                    + {s}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Keywords Display */}
                {keywords.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-8 items-center justify-center min-h-[100px] p-6 bg-[#0f0f1a]/50 rounded-2xl border border-dashed border-gray-700">
                        {keywords.map((key: string) => (
                            <span key={key} className="flex items-center gap-2 bg-blue-600/20 text-blue-300 px-4 py-2 rounded-full border border-blue-600/30 text-sm animate-in fade-in zoom-in duration-300">
                                {key}
                                <button onClick={() => removeKeyword(key)} className="hover:text-white transition-colors">
                                    <X size={14} />
                                </button>
                            </span>
                        ))}
                        {keywords.length > 0 && (
                            <button
                                onClick={() => setKeywords([])}
                                className="text-red-400 text-xs hover:underline ml-4"
                            >
                                Borrar todo
                            </button>
                        )}
                    </div>
                )}

                {/* Manual Add */}
                <form onSubmit={addKeyword} className="flex gap-2 mb-12 max-w-lg mx-auto">
                    <input
                        name="manualKey"
                        type="text"
                        placeholder="Añadir manualmente..."
                        className="flex-1 bg-[#0f0f1a] border border-gray-700/50 rounded-xl py-3 px-4 text-white text-sm focus:outline-none focus:border-blue-500 transition-all"
                    />
                    <button type="submit" className="bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white px-6 py-2 rounded-xl border border-blue-600/30 transition-all font-medium">
                        Añadir
                    </button>
                </form>

                {/* Video Type Selector */}
                <div className="text-center mb-10">
                    <p className="text-gray-500 text-xs font-bold uppercase tracking-widest mb-4">Tipo de Video</p>
                    <div className="inline-flex bg-[#0f0f1a] p-1.5 rounded-2xl border border-gray-700/50">
                        {['TODOS', 'NORMAL', 'SHORTS'].map(type => (
                            <button
                                key={type}
                                onClick={() => setVideoType(type)}
                                className={`px-8 py-2.5 rounded-xl text-sm font-semibold transition-all ${videoType === type
                                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                                    : 'text-gray-500 hover:text-gray-300'
                                    }`}
                            >
                                {type}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Launch Button */}
                <div className="text-center">
                    <button
                        onClick={runSearch}
                        disabled={keywords.length === 0}
                        className="w-full max-w-sm py-5 bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white rounded-2xl font-bold text-lg shadow-xl shadow-blue-600/20 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed group"
                    >
                        Lanzar Investigación
                        <span className="inline-block ml-2 group-hover:translate-x-1 transition-transform">→</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default Investigation;
