import { useState, useEffect, useRef, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Play, Pause, Save, ChevronLeft, Layers, Music, Type, Wand2, Download, AlertCircle, Loader2, Sparkles, Clock } from 'lucide-react';

const TimelineEditor = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { script: scriptData, topic, project_id } = location.state || {};

    const [scenes] = useState(scriptData?.script || []);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [rendering, setRendering] = useState(false);
    const [videoUrl, setVideoUrl] = useState<string | null>(null);
    const [progress, setProgress] = useState(0);
    const [subStyle, setSubStyle] = useState({
        color: '#ffff00',
        fontSize: 70,
        fontFamily: 'arial',
        hasShadow: true,
        backgroundColor: '#000000',
        backgroundOpacity: 0.5,
        position: 'bottom', // top, center, bottom
        syncWords: false
    });
    const [activeSidebar, setActiveSidebar] = useState('properties'); // properties or styles
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const currentAudioIdx = useRef<number | null>(null);
    const timelineRef = useRef<HTMLDivElement>(null);

    // Stable waveform data for simulation
    const waveformHeights = useMemo(() =>
        Array.from({ length: 100 }).map(() => Math.random() * 80 + 10),
        []);

    // Playback logic based on real audio duration
    useEffect(() => {
        if (!isPlaying) {
            if (audioRef.current) audioRef.current.pause();
            return;
        }

        const playScene = (index: number) => {
            if (index >= scenes.length) {
                setIsPlaying(false);
                setProgress(100);
                return;
            }

            const scene = scenes[index];
            if (!scene.audio_path) {
                // Fallback for scenes without audio (stay 3 seconds)
                setTimeout(() => playScene(index + 1), 3000);
                return;
            }

            const audio = new Audio(`http://localhost:8000/temp/${project_id}/${scene.audio_path}`);
            audioRef.current = audio;
            currentAudioIdx.current = index;
            setCurrentIndex(index);

            audio.play().catch(e => console.error("Audio error:", e));

            audio.onended = () => {
                playScene(index + 1);
            };

            // Update progress while audio plays
            audio.ontimeupdate = () => {
                const totalScenes = scenes.length;
                const baseProgress = (index / totalScenes) * 100;
                const sceneProgress = (audio.currentTime / audio.duration) * (100 / totalScenes);
                setProgress(baseProgress + sceneProgress);
            };
        };

        playScene(currentIndex >= scenes.length ? 0 : currentIndex);

        return () => {
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current.onended = null;
                audioRef.current.ontimeupdate = null;
            }
        };
    }, [isPlaying, scenes, project_id]);

    const handleTimelineClick = (e: React.MouseEvent) => {
        if (!timelineRef.current) return;
        const rect = timelineRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const p = (x / rect.width) * 100;
        const capped = Math.min(100, Math.max(0, p));

        setProgress(capped);
        setIsPlaying(false);

        // Sync preview frame
        const sceneIdx = Math.floor((capped / 100) * scenes.length);
        if (sceneIdx < scenes.length) setCurrentIndex(sceneIdx);
    };

    const handleRender = async () => {
        setRendering(true);
        try {
            const res = await fetch(`http://localhost:8000/automation/render?project_id=${project_id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ style: subStyle })
            });
            const data = await res.json();
            if (res.ok) {
                setVideoUrl(data.video_url);
                console.log("Video available at:", data.video_url);
                alert('¡Renderizado completado! Ahora puedes descargar tu video.');
            } else {
                alert(`Error: ${data.detail || 'Fallo en renderizado'}`);
            }
        } catch (error) {
            console.error(error);
            alert('Error al conectar con el motor de video.');
        } finally {
            setRendering(false);
        }
    };

    const currentScene = scenes[currentIndex];

    return (
        <div className="flex flex-col h-screen bg-[#0a0a0f] text-gray-300 overflow-hidden">
            {/* Top Navigation */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 bg-[#0f0f1a]">
                <div className="flex items-center gap-4">
                    <button onClick={() => navigate(-1)} className="p-2 hover:bg-white/5 rounded-lg transition-colors">
                        <ChevronLeft size={20} />
                    </button>
                    <div>
                        <h1 className="text-sm font-black text-white uppercase tracking-tighter">Timeline Editor</h1>
                        <p className="text-[10px] text-blue-400 font-bold uppercase">{topic}</p>
                    </div>
                </div>

                <div className="flex gap-3">
                    <button className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl text-xs font-bold transition-all border border-white/5">
                        <Save size={16} /> Guardar
                    </button>
                    {videoUrl ? (
                        <a
                            href={`http://localhost:8000/automation/download/${project_id}`}
                            download
                            className="flex items-center gap-2 px-6 py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl text-xs font-black transition-all shadow-lg shadow-green-600/20"
                        >
                            <Download size={16} /> Descargar MP4
                        </a>
                    ) : (
                        <button
                            onClick={handleRender}
                            disabled={rendering}
                            className="flex items-center gap-2 px-6 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-black transition-all shadow-lg shadow-blue-600/20"
                        >
                            {rendering ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                            {rendering ? 'Exportando...' : 'Exportar MP4'}
                        </button>
                    )}
                </div>
            </div>

            {/* Main Editor Area */}
            <div className="flex-1 flex min-h-0">
                {/* Tools Sidebar */}
                <div className="w-16 border-r border-white/5 flex flex-col items-center py-6 gap-8 bg-[#0f0f1a]">
                    <button
                        onClick={() => setActiveSidebar('properties')}
                        className={`p-3 rounded-xl transition-all ${activeSidebar === 'properties' ? 'text-blue-500 bg-blue-500/10' : 'text-gray-500 hover:text-white'}`}
                    >
                        <Layers size={20} />
                    </button>
                    <button
                        onClick={() => setActiveSidebar('styles')}
                        className={`p-3 rounded-xl transition-all ${activeSidebar === 'styles' ? 'text-blue-500 bg-blue-500/10' : 'text-gray-500 hover:text-white'}`}
                    >
                        <Type size={20} />
                    </button>
                    <button className="p-3 text-gray-500 hover:text-white rounded-xl transition-all"><Music size={20} /></button>
                    <button className="p-3 text-gray-500 hover:text-white rounded-xl transition-all"><Sparkles size={20} /></button>
                </div>

                {/* Preview & Canvas */}
                <div className="flex-1 flex flex-col items-center justify-center p-8 relative overflow-hidden">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.05)_0%,transparent_70%)]" />

                    {/* Vertical Player Canvas (Shorts) */}
                    <div className="relative aspect-[9/16] h-full max-h-[600px] bg-black rounded-[40px] shadow-[0_0_100px_rgba(0,0,0,0.5)] border-[8px] border-[#1a1a2e] overflow-hidden group">
                        {currentScene?.image_path ? (
                            <img
                                src={`http://localhost:8000/temp/${project_id}/${currentScene.image_path}`}
                                className="w-full h-full object-cover"
                                alt="Scene"
                            />
                        ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-gray-700 bg-[#0a0a0f]">
                                <AlertCircle size={40} />
                                <span className="text-xs font-bold uppercase">Sin Activos</span>
                            </div>
                        )}

                        {/* Caption Overlay Simulation */}
                        <div
                            className="absolute inset-x-8 pointer-events-none transition-all duration-500 ease-in-out"
                            style={{
                                top: subStyle.position === 'top' ? '15%' : subStyle.position === 'center' ? '50%' : '75%',
                                transform: 'translateY(-50%)',
                                textAlign: 'center'
                            }}
                        >
                            <div
                                className="inline-block px-4 py-2 rounded-xl transition-all duration-300"
                                style={{
                                    color: subStyle.color,
                                    fontSize: `${subStyle.fontSize / 3}px`,
                                    fontFamily: subStyle.fontFamily,
                                    backgroundColor: subStyle.backgroundOpacity > 0 ? `${subStyle.backgroundColor}${Math.round(subStyle.backgroundOpacity * 255).toString(16).padStart(2, '0')}` : 'transparent',
                                    textShadow: subStyle.hasShadow ? '2px 2px 0px #000, -1px -1px 0px #000, 1px -1px 0px #000, -1px 1px 0px #000, 0px 1px 0px #000' : 'none',
                                    fontWeight: '900',
                                    fontStyle: 'italic',
                                    textTransform: 'uppercase',
                                    lineHeight: '1.2'
                                }}
                            >
                                {subStyle.syncWords ? (() => {
                                    const words = currentScene?.text.split(' ') || [];
                                    const sceneProgress = (progress % (100 / scenes.length)) / (100 / scenes.length);
                                    const wordIdx = Math.floor(sceneProgress * words.length);
                                    return words[wordIdx] || words[words.length - 1];
                                })() : currentScene?.text}
                            </div>
                        </div>

                        {/* Player Controls Overlay */}
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/20 backdrop-blur-[2px]">
                            <button
                                onClick={() => setIsPlaying(!isPlaying)}
                                className="w-20 h-20 flex items-center justify-center bg-white text-black rounded-full shadow-2xl transform transition-transform hover:scale-110 active:scale-95"
                            >
                                {isPlaying ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" />}
                            </button>
                        </div>
                    </div>
                </div>

                <div className="w-72 border-l border-white/5 bg-[#0f0f1a] p-6 hidden xl:block overflow-y-auto">
                    {activeSidebar === 'properties' ? (
                        <div className="space-y-6">
                            <h3 className="text-xs font-black text-white uppercase tracking-widest mb-6">Propiedades de Clip</h3>
                            <section>
                                <label className="text-[10px] font-black text-gray-600 uppercase block mb-3">Duración de Escena</label>
                                <div className="flex items-center gap-4 bg-[#0a0a0f] p-3 rounded-xl border border-white/5">
                                    <Clock size={16} className="text-blue-500" />
                                    <span className="text-sm font-bold text-white">Auto (Audio)</span>
                                </div>
                            </section>

                            <section>
                                <label className="text-[10px] font-black text-gray-600 uppercase block mb-3">Subtítulos</label>
                                <textarea
                                    className="w-full h-32 bg-[#0a0a0f] border border-white/5 rounded-xl p-4 text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                                    defaultValue={currentScene?.text}
                                />
                            </section>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            <h3 className="text-xs font-black text-white uppercase tracking-widest mb-6">Estilo de Subtítulos</h3>
                            <section>
                                <label className="text-[10px] font-black text-gray-600 uppercase block mb-3">Estilo Visual</label>
                                <div className="space-y-3">
                                    <div className="bg-[#0a0a0f] p-3 rounded-lg border border-white/5">
                                        <label className="text-[10px] text-gray-500 uppercase block mb-2">Fuente</label>
                                        <select
                                            value={subStyle.fontFamily}
                                            onChange={(e) => setSubStyle({ ...subStyle, fontFamily: e.target.value })}
                                            className="w-full bg-[#0f0f1a] border border-white/10 rounded p-1.5 text-xs text-white outline-none"
                                        >
                                            <option value="arial">Arial (Basic)</option>
                                            <option value="impact">Impact (Viral)</option>
                                            <option value="verdana">Verdana</option>
                                            <option value="georgia">Georgia</option>
                                            <option value="tahoma">Tahoma</option>
                                        </select>
                                    </div>

                                    <div className="flex items-center justify-between bg-[#0a0a0f] p-2 rounded-lg border border-white/5">
                                        <span className="text-[10px] text-gray-400">Color Texto</span>
                                        <input
                                            type="color"
                                            value={subStyle.color}
                                            onChange={(e) => setSubStyle({ ...subStyle, color: e.target.value })}
                                            className="w-8 h-8 bg-transparent border-none cursor-pointer p-0"
                                        />
                                    </div>

                                    <div className="bg-[#0a0a0f] p-3 rounded-lg border border-white/5 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] text-gray-400 font-bold uppercase">Ubicación</span>
                                            <div className="flex bg-[#0f0f1a] rounded-lg p-1 gap-1">
                                                {['top', 'center', 'bottom'].map((pos) => (
                                                    <button
                                                        key={pos}
                                                        onClick={() => setSubStyle({ ...subStyle, position: pos })}
                                                        className={`px-2 py-1 rounded text-[10px] font-bold uppercase transition-all ${subStyle.position === pos ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}
                                                    >
                                                        {pos === 'top' ? 'Arriba' : pos === 'center' ? 'Centro' : 'Abajo'}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bg-[#0a0a0f] p-3 rounded-lg border border-white/5 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] text-gray-400 font-bold uppercase">Sincro Palabra x Palabra</span>
                                            <button
                                                onClick={() => setSubStyle({ ...subStyle, syncWords: !subStyle.syncWords })}
                                                className={`w-12 h-6 rounded-full transition-all relative ${subStyle.syncWords ? 'bg-blue-600' : 'bg-gray-800'}`}
                                            >
                                                <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${subStyle.syncWords ? 'left-7' : 'left-1'}`} />
                                            </button>
                                        </div>
                                    </div>

                                    <div className="bg-[#0a0a0f] p-3 rounded-lg border border-white/5 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] text-gray-400 font-bold uppercase">Fondo</span>
                                            <input
                                                type="color"
                                                value={subStyle.backgroundColor}
                                                onChange={(e) => setSubStyle({ ...subStyle, backgroundColor: e.target.value })}
                                                className="w-6 h-6 bg-transparent border-none cursor-pointer"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[8px] text-gray-500 uppercase">
                                                <span>Opacidad</span>
                                                <span>{Math.round(subStyle.backgroundOpacity * 100)}%</span>
                                            </div>
                                            <input
                                                type="range" min="0" max="1" step="0.1"
                                                value={subStyle.backgroundOpacity}
                                                onChange={(e) => setSubStyle({ ...subStyle, backgroundOpacity: parseFloat(e.target.value) })}
                                                className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between bg-[#0a0a0f] p-2 rounded-lg border border-white/5">
                                        <span className="text-[10px] text-gray-400">Tamaño Fuente</span>
                                        <input
                                            type="range" min="40" max="140"
                                            value={subStyle.fontSize}
                                            onChange={(e) => setSubStyle({ ...subStyle, fontSize: parseInt(e.target.value) })}
                                            className="w-32 accent-blue-500"
                                        />
                                    </div>

                                    <button
                                        onClick={() => setSubStyle({ ...subStyle, hasShadow: !subStyle.hasShadow })}
                                        className={`w-full py-2 rounded-lg text-xs font-black border transition-all ${subStyle.hasShadow ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/30' : 'bg-white/5 border-white/10 text-gray-400'}`}
                                    >
                                        Sombras {subStyle.hasShadow ? 'ON' : 'OFF'}
                                    </button>
                                </div>
                            </section>
                        </div>
                    )}
                </div>
            </div>

            {/* Timeline Area */}
            <div className="h-72 border-t border-white/10 bg-[#0a0a0f] flex flex-col">
                {/* Timeline Toolbar */}
                <div className="flex items-center justify-between px-6 py-3 border-b border-white/5">
                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black text-white px-2 py-1 bg-white/5 rounded">00:00:{Math.floor(progress * 0.1).toString().padStart(2, '0')}</span>
                            <span className="text-[10px] text-gray-600">/ 00:00:32</span>
                        </div>
                        <div className="flex gap-1">
                            <button className="p-1.5 hover:bg-white/5 rounded text-gray-500 transition-colors"><Wand2 size={14} /></button>
                            <button className="p-1.5 hover:bg-white/5 rounded text-gray-500 transition-colors"><Layers size={14} /></button>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <input type="range" className="w-32 h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-blue-500" />
                    </div>
                </div>

                {/* Timeline Tracks */}
                <div className="flex-1 overflow-x-auto overflow-y-hidden custom-scrollbar">
                    <div
                        ref={timelineRef}
                        onClick={handleTimelineClick}
                        className="relative mx-auto h-full p-6"
                        style={{ width: `${Math.max(100, scenes.length * 12)}%`, maxWidth: '100vw' }}
                    >
                        {/* Playhead Indicator - Centered over tracks */}
                        <div
                            className="absolute top-0 bottom-0 w-[2px] bg-blue-500 z-10 pointer-events-none"
                            style={{ left: `${progress}%` }}
                        >
                            <div className="w-3 h-3 bg-blue-500 rounded-full -ml-[5px] -mt-[6px] shadow-[0_0_10px_rgba(59,130,246,0.5)]" />
                        </div>

                        {/* Tracks Rendering */}
                        <div className="flex flex-col gap-2 w-full pt-4 h-full pointer-events-none">
                            {/* Scene Clips Track */}
                            <div className="flex gap-1 h-24">
                                {scenes.map((scene: any, idx: number) => (
                                    <div
                                        key={idx}
                                        className={`relative h-full rounded-xl overflow-hidden border border-white/5 flex-1 ${currentIndex === idx ? 'ring-2 ring-blue-500' : 'opacity-80'}`}
                                    >
                                        {scene.image_path && (
                                            <img
                                                src={`http://localhost:8000/temp/${project_id}/${scene.image_path}`}
                                                className="w-full h-full object-cover"
                                                alt="Scene"
                                            />
                                        )}
                                        <div className="absolute inset-0 bg-blue-500/10" />
                                        <div className="absolute bottom-2 left-2 text-[8px] font-black px-1.5 py-0.5 bg-black/60 rounded backdrop-blur-sm text-white">
                                            C{idx + 1}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Audio Waveform Simulation - Matches Scene tracks width */}
                            <div className="h-10 w-full bg-blue-500/5 rounded-lg flex items-center gap-[2px] px-2 overflow-hidden">
                                {waveformHeights.map((h, i) => (
                                    <div
                                        key={i}
                                        className="flex-1 bg-blue-600/30 rounded-full"
                                        style={{ height: `${h}%` }}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Global Post Processing & Rendering Progress Overlay */}
            {rendering && (
                <div className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-black/90 backdrop-blur-xl">
                    <div className="relative">
                        <div className="w-32 h-32 rounded-full border-4 border-blue-600/20 border-t-blue-500 animate-spin" />
                        <div className="absolute inset-0 flex items-center justify-center">
                            <Download size={32} className="text-blue-500 animate-bounce" />
                        </div>
                    </div>
                    <div className="mt-8 text-center space-y-2">
                        <h2 className="text-xl font-black text-white uppercase tracking-tighter">Renderizando Video Viral</h2>
                        <p className="text-gray-500 text-sm max-w-xs">AutoViral está fusionando clips, audio y subtítulos de alta retención...</p>
                        <div className="mt-6 w-64 h-2 bg-gray-800 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500 animate-pulse" style={{ width: '67%' }} />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TimelineEditor;
