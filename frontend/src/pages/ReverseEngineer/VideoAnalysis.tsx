import React, { useState } from 'react';
import { BrainCircuit, Copy, Wand2, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface AnalysisProps {
    videoId: string;
    onClose: () => void;
}

const VideoAnalysis: React.FC<AnalysisProps> = ({ videoId, onClose }) => {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState<any>(null);
    const [selectedVariation, setSelectedVariation] = useState<number | null>(null);

    const handleAnalyze = async () => {
        setLoading(true);
        try {
            const res = await fetch('http://localhost:8000/analysis/reverse-engineer', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ video_id: videoId, target_niche: "general" }),
            });
            const result = await res.json();
            if (res.ok) {
                setData(result);
            } else {
                console.error('API Error:', result.detail || 'Unknown error');
                alert(`Error: ${result.detail || 'No se pudo analizar el video'}`);
            }
        } catch (error) {
            console.error('Fetch Error:', error);
            alert('Error de conexión con el servidor');
        } finally {
            setLoading(false);
        }
    };

    const handleMagicScript = async () => {
        if (!data) return;
        setLoading(true);

        // Use selected variation context if available
        const variationContext = selectedVariation !== null && data.variations ? data.variations[selectedVariation] : null;
        const finalTopic = variationContext
            ? `Topic: ${variationContext.title}. Context Hook: ${variationContext.hook}`
            : `Niche: Short Documentary or Entertainment`;

        try {
            const res = await fetch('http://localhost:8000/automation/generate-script', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    analysis_data: data,
                    topic: finalTopic
                }),
            });
            const scriptData = await res.json();
            if (res.ok) {
                navigate('/automation', {
                    state: {
                        script: scriptData, // This is now { "title": "...", "script": [...], "estimated_duration": "..." }
                        topic: variationContext?.title || 'Short Documentary',
                        analysisData: data
                    }
                });
            } else {
                alert(`Error al generar guion: ${scriptData.detail || 'Error desconocido'}`);
            }
        } catch (error) {
            console.error(error);
            alert('Error al conectar con el servicio de automatización');
        } finally {
            setLoading(false);
        }
    };

    if (!data && !loading) {
        return (
            <div className="p-8 text-center bg-[#0f0f1a] h-full flex flex-col justify-center relative border-l border-gray-800">
                <button
                    onClick={onClose}
                    className="absolute top-6 right-6 text-gray-500 hover:text-white transition-colors"
                >
                    ✕
                </button>
                <BrainCircuit size={48} className="mx-auto text-blue-500 mb-4 opacity-50" />
                <h3 className="text-xl font-bold text-white mb-2">Ingeniería Inversa AI</h3>
                <p className="text-gray-400 text-sm mb-6">Analiza la estructura ganadora de este video para replicarla.</p>
                <button
                    onClick={handleAnalyze}
                    className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-3 rounded-2xl font-bold shadow-lg transition-all active:scale-95 flex items-center gap-2 mx-auto"
                >
                    <Wand2 size={18} /> Iniciar Análisis
                </button>
            </div>
        );
    }

    return (
        <div className="bg-[#0b0b14] h-full flex flex-col border-l border-gray-800 overflow-y-auto">
            <div className="p-6 border-b border-gray-800 flex items-center justify-between sticky top-0 bg-[#0b0b14]/80 backdrop-blur-md z-10">
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                    <BrainCircuit className="text-blue-500" /> DECONSTRUCCIÓN
                </h2>
                <button onClick={onClose} className="text-gray-500 hover:text-white">✕</button>
            </div>

            {loading ? (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                    <div className="animate-spin h-10 w-10 border-4 border-blue-600 border-t-transparent rounded-full mb-4" />
                    <p className="text-blue-400 font-bold animate-pulse">Escaneando estructura psicológica...</p>
                </div>
            ) : (
                <div className="p-6 space-y-8 animate-in fade-in slide-in-from-right duration-500">
                    {/* Structural Breakdown */}
                    {data?.breakdown ? (
                        <div className="space-y-4">
                            <Section title="Gancho (Hook)" content={data.breakdown.hook} icon="🪝" color="text-yellow-400" />
                            <Section title="Retención (Retention)" content={data.breakdown.retention} icon="📈" color="text-green-400" />
                            <Section title="Cierre (CTA)" content={data.breakdown.cta} icon="📣" color="text-blue-400" />
                        </div>
                    ) : (
                        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">
                            No se pudo cargar el desglose estructural.
                        </div>
                    )}

                    <div className="pt-8 border-t border-gray-800">
                        <h3 className="text-sm font-black text-gray-500 uppercase tracking-widest mb-6 flex items-center gap-2">
                            <Wand2 size={16} className="text-purple-500" /> Variaciones Sugeridas
                        </h3>

                        <div className="space-y-4">
                            {data?.variations?.map((v: any, i: number) => (
                                <div
                                    key={i}
                                    onClick={() => setSelectedVariation(i)}
                                    className={`bg-[#16162a] p-4 rounded-2xl border transition-all cursor-pointer group relative ${selectedVariation === i
                                        ? 'border-blue-500 ring-1 ring-blue-500/50 shadow-[0_0_15px_rgba(59,130,246,0.2)]'
                                        : 'border-gray-800 hover:border-purple-500/30'
                                        }`}
                                >
                                    {selectedVariation === i && (
                                        <div className="absolute -top-2 -right-2 bg-blue-500 text-white rounded-full p-1 shadow-lg">
                                            <Sparkles size={10} fill="currentColor" />
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between mb-2">
                                        <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${selectedVariation === i ? 'bg-blue-500 text-white' : 'bg-purple-400/10 text-purple-400'
                                            }`}>
                                            Variación {i + 1}
                                        </span>
                                        <Copy size={14} className={`${selectedVariation === i ? 'text-blue-400' : 'text-gray-600'} group-hover:text-white`} />
                                    </div>
                                    <h4 className={`font-bold text-sm mb-2 ${selectedVariation === i ? 'text-blue-200' : 'text-white'}`}>{v.title}</h4>
                                    <p className="text-gray-400 text-xs leading-relaxed italic">"{v.hook}..."</p>
                                </div>
                            )) || (
                                    <p className="text-gray-500 text-xs italic">No hay variaciones disponibles.</p>
                                )}
                        </div>
                    </div>
                    <div className="p-6 bg-gradient-to-br from-blue-600/20 to-purple-600/20 rounded-2xl border border-blue-500/30 flex items-center justify-between">
                        <div>
                            <h4 className="text-white font-bold flex items-center gap-2">
                                <Sparkles size={16} className="text-yellow-400" /> ¡Estructura capturada!
                            </h4>
                            <p className="text-[10px] text-gray-400 mt-1 uppercase tracking-wider">Úsala para crear tu propio video viral</p>
                        </div>
                        <button
                            onClick={handleMagicScript}
                            disabled={!data || !data.breakdown}
                            className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-black shadow-lg transition-all disabled:opacity-50 flex items-center gap-2"
                        >
                            {selectedVariation !== null ? <Sparkles size={14} className="animate-pulse" /> : <Wand2 size={14} />}
                            {selectedVariation !== null ? 'Generar con Selección' : 'Generar Guion Mágico'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

const Section = ({ title, content, icon, color }: any) => (
    <div className="bg-[#1a1a2e] p-5 rounded-2xl border border-gray-800 hover:border-blue-500/20 transition-all">
        <div className="flex items-center gap-2 mb-2">
            <span className="text-lg">{icon}</span>
            <h4 className={`text-xs font-black uppercase tracking-wider ${color}`}>{title}</h4>
        </div>
        <p className="text-gray-300 text-sm leading-relaxed">{content || "No se pudo extraer información específica."}</p>
    </div>
);

export default VideoAnalysis;
