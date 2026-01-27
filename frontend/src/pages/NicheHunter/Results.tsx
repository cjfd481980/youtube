import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Filter, ChevronLeft, Play, Eye, X, BrainCircuit } from 'lucide-react';
import VideoAnalysis from '../ReverseEngineer/VideoAnalysis';


interface YouTubeVideo {
    video_id: string;
    title: string;
    thumbnail: string;
    published_at: string;
    duration: string;
    duration_sec: number;
    views: number;
    channel_title: string;
    channel_id: string;
    subscribers: number;
    viral_ratio: number;
    outlier_score: number;
}

const Results = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { keywords, videoType } = location.state || { keywords: [], videoType: 'TODOS' };

    const [results, setResults] = useState<YouTubeVideo[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedVideo, setSelectedVideo] = useState<string | null>(null);
    const [analyzingVideo, setAnalyzingVideo] = useState<string | null>(null);

    useEffect(() => {
        if (keywords.length === 0) {
            navigate('/niches');
            return;
        }

        const fetchResults = async () => {
            setLoading(true);
            try {
                const res = await fetch('http://localhost:8000/niches/search', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ keywords, video_type: videoType.toLowerCase() }),
                });
                const data = await res.json();
                setResults(data.results);
            } catch (error) {
                console.error(error);
            } finally {
                setLoading(false);
            }
        };

        fetchResults();
    }, [keywords, videoType, navigate]);

    const formatNumber = (num: number) => {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num.toString();
    };

    const handleSavePanel = async () => {
        try {
            const res = await fetch('http://localhost:8000/niches/save-panel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: `Research: ${keywords.join(', ')}`,
                    keywords: keywords,
                    results: results.slice(0, 10) // Save top 10 results
                }),
            });
            if (res.ok) alert('¡Panel guardado con éxito!');
        } catch (error) {
            console.error(error);
        }
    };

    return (
        <div className="pt-6 px-6 pb-20">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => navigate('/niches')}
                        className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 transition-colors"
                    >
                        <ChevronLeft size={24} />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold text-white flex items-center gap-3">
                            Resultados
                        </h1>
                        <div className="flex gap-2 mt-1">
                            {keywords.map((k: string) => (
                                <span key={k} className="text-[10px] text-gray-500 uppercase font-bold tracking-wider">{k}</span>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="flex gap-3">
                    <button className="flex items-center gap-2 bg-gray-800/50 hover:bg-gray-800 text-gray-400 px-4 py-2 rounded-xl border border-gray-700 transition-all text-sm font-medium">
                        <Filter size={16} /> Filtros
                    </button>
                    <button
                        onClick={handleSavePanel}
                        className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-2 rounded-xl text-sm font-bold shadow-lg shadow-blue-600/20 transition-all"
                    >
                        Guardar Panel
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center h-[60vh]">
                    <div className="animate-spin h-12 w-12 border-4 border-blue-600 border-t-transparent rounded-full mb-4" />
                    <p className="text-gray-400 animate-pulse">Analizando el mercado de YouTube...</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {results.map((video) => (
                        <div
                            key={video.video_id}
                            className="bg-[#1a1a2e] rounded-3xl border border-gray-800 overflow-hidden hover:border-blue-500/50 transition-all group"
                        >
                            {/* Thumbnail Container */}
                            <div className="relative aspect-video overflow-hidden">
                                <img
                                    src={video.thumbnail}
                                    alt={video.title}
                                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                                />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    <button
                                        onClick={() => setSelectedVideo(video.video_id)}
                                        className="bg-white text-black p-3 rounded-full shadow-xl transform translate-y-4 group-hover:translate-y-0 transition-transform"
                                    >
                                        <Play fill="black" size={24} />
                                    </button>
                                </div>
                                {/* Duration Badge */}
                                <div className="absolute bottom-3 right-3 bg-black/80 px-2 py-0.5 rounded text-[10px] font-bold text-white border border-white/20">
                                    {video.duration.replace('PT', '').replace('S', 's').replace('M', ':')}
                                </div>
                                {/* Outlier Badge */}
                                {video.outlier_score > 70 && (
                                    <div className="absolute top-3 left-3 bg-red-600 bg-opacity-90 text-white px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1 shadow-lg animate-pulse">
                                        🚀 OUTLIER {video.outlier_score}
                                    </div>
                                )}
                            </div>

                            {/* Content */}
                            <div className="p-5">
                                <h3 className="text-white font-bold leading-tight mb-3 line-clamp-2 min-h-[40px] group-hover:text-blue-400 transition-colors">
                                    {video.title}
                                </h3>

                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex flex-col">
                                        <span className="text-gray-400 text-xs truncate max-w-[120px]">{video.channel_title}</span>
                                        <span className="text-blue-400 text-[10px] font-bold">{formatNumber(video.subscribers)} subs</span>
                                    </div>
                                    <div className="text-right">
                                        <div className="flex items-center gap-1.5 text-gray-300">
                                            <Eye size={14} className="text-gray-500" />
                                            <span className="text-sm font-bold">{formatNumber(video.views)}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3 pt-4 border-t border-gray-800">
                                    <div className="bg-blue-600/10 rounded-xl p-2 border border-blue-600/20 text-center">
                                        <p className="text-gray-500 text-[9px] uppercase font-bold mb-1">Vistas/H</p>
                                        <p className="text-blue-400 text-sm font-black">~{formatNumber(Math.floor(video.views / 24))}h</p>
                                    </div>
                                    <div className="bg-purple-600/10 rounded-xl p-2 border border-purple-600/20 text-center">
                                        <p className="text-gray-500 text-[9px] uppercase font-bold mb-1">Viral Ratio</p>
                                        <p className="text-purple-400 text-sm font-black">{video.viral_ratio}x</p>
                                    </div>
                                </div>

                                <button
                                    onClick={() => setAnalyzingVideo(video.video_id)}
                                    className="w-full mt-5 flex items-center justify-center gap-2 py-3 bg-gray-800/50 hover:bg-gray-800 text-white rounded-xl text-xs font-bold border border-gray-700 transition-all hover:border-blue-500/30"
                                >
                                    <BrainCircuit size={14} /> Ingeniería Inversa
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Analysis Sidebar Wrapper */}
            {analyzingVideo && (
                <>
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 animate-in fade-in duration-300"
                        onClick={() => setAnalyzingVideo(null)}
                    />
                    {/* Sidebar */}
                    <div className="fixed inset-y-0 right-0 w-full max-w-lg z-[60] shadow-2xl animate-in slide-in-from-right duration-500">
                        <VideoAnalysis
                            videoId={analyzingVideo}
                            onClose={() => setAnalyzingVideo(null)}
                        />
                    </div>
                </>
            )}

            {/* Video Modal */}
            {selectedVideo && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm">
                    <div className="relative w-full max-w-5xl aspect-video bg-black rounded-3xl overflow-hidden shadow-2xl border border-white/10">
                        <button
                            onClick={() => setSelectedVideo(null)}
                            className="absolute top-4 right-4 z-10 p-2 bg-black/50 hover:bg-white/10 rounded-full text-white transition-colors"
                        >
                            <X size={24} />
                        </button>
                        <iframe
                            src={`https://www.youtube.com/embed/${selectedVideo}?autoplay=1`}
                            className="w-full h-full"
                            allow="autoplay; encrypted-media"
                            allowFullScreen
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default Results;
