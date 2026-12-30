import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Wand2, Mic2, Save, Play, ChevronLeft, Sparkles, ImagePlus, Zap, Eye, X, Volume2, Loader2, AlertCircle } from 'lucide-react';

const ScriptEditor = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { script: initialScript, topic, analysisData, project_id: initialProjectId } = location.state || {};

    const [scriptData, setScriptData] = useState({
        script: initialScript?.script || [],
        project_id: initialProjectId || initialScript?.project_id || null,
        estimated_duration: initialScript?.estimated_duration || '0:45'
    });
    const [generating, setGenerating] = useState(false);
    const [saving, setSaving] = useState(false);
    const [voice, setVoice] = useState('pNInz6obpg8ndclQU7Rc'); // Adam
    const [notifications, setNotifications] = useState<{ id: number, msg: string, type: 'success' | 'info' | 'error' }[]>([]);
    const [previewImage, setPreviewImage] = useState<string | null>(null);
    const [sceneLoading, setSceneLoading] = useState<{ [key: number]: { audio: boolean, image: boolean } }>({});

    // Debounced Auto-save
    React.useEffect(() => {
        if (!scriptData.project_id || scriptData.script.length === 0) return;

        const timer = setTimeout(async () => {
            console.log('Auto-saving project...');
            try {
                await fetch('http://localhost:8000/automation/save', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        project_id: scriptData.project_id,
                        script: scriptData.script,
                        topic: topic,
                        keywords: analysisData?.keywords || []
                    }),
                });
            } catch (error) {
                console.error('Auto-save error:', error);
            }
        }, 3000); // 3 seconds of inactivity

        return () => clearTimeout(timer);
    }, [scriptData, topic, analysisData]);

    const addNotification = (msg: string, type: 'success' | 'info' | 'error' = 'success') => {
        const id = Date.now();
        setNotifications(prev => [...prev, { id, msg, type }]);
        setTimeout(() => {
            setNotifications(prev => prev.filter(n => n.id !== id));
        }, 3000);
    };

    const handleTextChange = (index: number, field: 'text' | 'visual_prompt', newValue: string) => {
        const newScript = [...scriptData.script];
        newScript[index][field] = newValue;
        setScriptData({ ...scriptData, script: newScript });
    };

    const handleFileUpload = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            addNotification(`Imagen subida para Escena ${index + 1}: ${file.name}`, 'success');
            // In a real scenario, we'd upload to Supabase Storage and update the script object
        }
    };

    const handleGenerateAssets = async () => {
        setGenerating(true);
        try {
            const res = await fetch('http://localhost:8000/automation/generate-full-content', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project_id: scriptData.project_id,
                    analysis_data: analysisData,
                    topic: topic,
                    script: scriptData.script,
                    keywords: analysisData?.keywords || []
                }),
            });
            const data = await res.json();
            if (res.ok) {
                addNotification('¡Activos listos! Pasando al editor de tiempo...', 'success');
                const nextData = {
                    script: data.script,
                    project_id: data.project_id,
                    estimated_duration: data.estimated_duration || scriptData.estimated_duration
                };
                setScriptData(nextData);

                // Redirect after a small delay to show success
                setTimeout(() => {
                    navigate(`/automation/timeline/${data.project_id}`, {
                        state: {
                            script: nextData,
                            topic: topic,
                            project_id: data.project_id
                        }
                    });
                }, 1000);
            } else {
                addNotification(data.detail || 'Error al generar activos', 'error');
            }
        } catch (error) {
            console.error(error);
            addNotification('Error conexión servidor', 'error');
        } finally {
            setGenerating(false);
        }
    };

    const handleSaveBorrador = async () => {
        if (!scriptData.project_id) {
            addNotification('Primero genera el guion para crear un proyecto.', 'info');
            return;
        }
        setSaving(true);
        try {
            const res = await fetch('http://localhost:8000/automation/save', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project_id: scriptData.project_id,
                    script: scriptData.script,
                    topic: topic,
                    keywords: analysisData?.keywords || []
                }),
            });
            if (res.ok) {
                addNotification('Borrador guardado correctamente.', 'success');
            } else {
                addNotification('Error al guardar el borrador.', 'error');
            }
        } catch (error) {
            console.error(error);
            addNotification('Error conexión servidor', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleVoicePreview = () => {
        addNotification(`Reproduciendo vista previa de voz (${voice === 'pNInz6obpg8ndclQU7Rc' ? 'Adam' : 'Narrador'})...`, 'info');
    };

    const handleGenerateSceneAsset = async (index: number, type: 'image' | 'audio') => {
        const scene = scriptData.script[index];
        const iterations = scene.image_iteration || 0;

        if (type === 'image' && iterations >= 5) {
            addNotification('Límite de 5 generaciones alcanzado para esta escena.', 'error');
            return;
        }

        // Set local scene loading state
        setSceneLoading(prev => ({
            ...prev,
            [index]: { ...prev[index], [type]: true }
        }));

        try {
            const res = await fetch('http://localhost:8000/automation/generate-scene-asset', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project_id: scriptData.project_id || 'temp_id',
                    scene_index: index,
                    text: scene.text,
                    visual_prompt: scene.visual_prompt,
                    asset_type: type,
                    iteration: type === 'image' ? iterations + 1 : 0
                }),
            });
            const data = await res.json();
            if (res.ok) {
                addNotification(`${type === 'image' ? 'Imagen' : 'Audio'} listo para Escena ${index + 1}`, 'success');
                const newScript = [...scriptData.script];
                if (type === 'audio') newScript[index].audio_path = data.path;
                if (type === 'image') {
                    newScript[index].image_path = data.path;
                    newScript[index].image_iteration = iterations + 1;
                }
                setScriptData({ ...scriptData, script: newScript });
            } else {
                addNotification(`Error: ${data.detail || 'Fallo en generación'}`, 'error');
            }
        } catch (error) {
            console.error(error);
            addNotification('Error al contactar con el generador de activos', 'error');
        } finally {
            setSceneLoading(prev => ({
                ...prev,
                [index]: { ...prev[index], [type]: false }
            }));
        }
    };

    const handlePlayAudio = (path: string) => {
        if (!path) return;
        const audio = new Audio(`http://localhost:8000/temp/${scriptData.project_id}/${path}`);
        audio.play().catch(e => {
            console.error('Playback error:', e);
            addNotification('Error al reproducir el audio.', 'error');
        });
    };

    if (!scriptData.script.length) {
        return (
            <div className="flex flex-col items-center justify-center h-[80vh] text-gray-500">
                <ChevronLeft className="mb-4 cursor-pointer hover:text-white" onClick={() => navigate(-1)} />
                <p>No hay guion para editar. Inicia desde Investigación.</p>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto pt-8 px-6 pb-20">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                    <button onClick={() => navigate(-1)} className="p-2 hover:bg-gray-800 rounded-lg text-gray-400">
                        <ChevronLeft size={24} />
                    </button>
                    <div>
                        <h1 className="text-2xl font-black text-white">Editor de Guion Viral</h1>
                        <p className="text-blue-400 text-xs font-bold uppercase tracking-widest mt-1">
                            Tema: {topic}
                        </p>
                    </div>
                </div>

                <div className="flex gap-3">
                    <button
                        onClick={handleSaveBorrador}
                        disabled={saving}
                        className="flex items-center gap-2 bg-gray-800 hover:bg-gray-700 text-white px-4 py-2.5 rounded-xl border border-gray-700 transition-all text-sm font-bold"
                    >
                        {saving ? <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" /> : <Save size={18} />}
                        Guardar Borrador
                    </button>
                    <button
                        onClick={handleGenerateAssets}
                        disabled={generating}
                        className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-2.5 rounded-xl text-sm font-black shadow-lg shadow-blue-600/20 transition-all flex items-center gap-2"
                    >
                        {generating ? <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" /> : <Wand2 size={18} />}
                        Pasar al Editor de Línea de Tiempo
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Editor Section */}
                <div className="lg:col-span-2 space-y-4">
                    {scriptData.script.map((scene: any, index: number) => (
                        <div key={index} className="bg-[#1a1a2e] rounded-2xl border border-gray-800 p-6 hover:border-blue-500/30 transition-all group">
                            <div className="flex items-center justify-between mb-4">
                                <span className="text-[10px] font-black text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded uppercase">Escena {index + 1}</span>
                                <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                    {!scene.image_path && !sceneLoading[index]?.image && (
                                        <div className="flex items-center gap-1.5 px-2 py-0.5 bg-red-500/10 border border-red-500/20 rounded text-[9px] text-red-500 font-black uppercase">
                                            <AlertCircle size={10} /> Requiere Imagen
                                        </div>
                                    )}
                                    {scene.image_path && (
                                        <button
                                            onClick={() => setPreviewImage(`http://localhost:8000/temp/${scriptData.project_id}/${scene.image_path}?t=${Date.now()}`)}
                                            className="p-1.5 hover:bg-gray-800 rounded text-blue-400"
                                            title="Ver imagen"
                                        >
                                            <Eye size={14} />
                                        </button>
                                    )}
                                    <button
                                        onClick={() => handleGenerateSceneAsset(index, 'image')}
                                        disabled={sceneLoading[index]?.image}
                                        className={`p-1.5 hover:bg-gray-800 rounded transition-colors ${scene.image_iteration >= 5 ? 'text-gray-600 cursor-not-allowed' : 'text-purple-400 hover:text-purple-300'}`}
                                        title={`Generar IA (Intento ${scene.image_iteration || 0}/5)`}
                                    >
                                        {sceneLoading[index]?.image ? (
                                            <Loader2 size={14} className="animate-spin" />
                                        ) : (
                                            <Zap size={14} className={scene.image_iteration > 0 ? 'fill-current' : ''} />
                                        )}
                                    </button>
                                    <label className="p-1.5 hover:bg-gray-800 rounded text-gray-500 hover:text-white cursor-pointer" title="Subir propia imagen">
                                        <ImagePlus size={14} />
                                        <input type="file" className="hidden" onChange={(e) => handleFileUpload(index, e)} accept="image/*" />
                                    </label>
                                    <button
                                        onClick={() => handleGenerateSceneAsset(index, 'audio')}
                                        disabled={sceneLoading[index]?.audio}
                                        className="p-1.5 hover:bg-gray-800 rounded text-yellow-400 hover:text-yellow-300"
                                        title="Generar Audio (Usa texto actual)"
                                    >
                                        {sceneLoading[index]?.audio ? (
                                            <Loader2 size={14} className="animate-spin" />
                                        ) : (
                                            <Mic2 size={14} />
                                        )}
                                    </button>
                                    {scene.audio_path && !sceneLoading[index]?.audio && (
                                        <button
                                            onClick={() => handlePlayAudio(scene.audio_path)}
                                            className="p-1.5 hover:bg-gray-800 rounded text-green-400 hover:text-green-300"
                                            title="Escuchar audio"
                                        >
                                            <Volume2 size={14} />
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div
                                contentEditable
                                suppressContentEditableWarning
                                className="w-full bg-transparent border-none text-gray-200 text-lg leading-relaxed focus:outline-none min-h-[60px] cursor-text"
                                onBlur={(e) => handleTextChange(index, 'text', e.currentTarget.textContent || '')}
                            >
                                {scene.text}
                            </div>
                            <div className="mt-4 pt-4 border-t border-gray-800/50 flex items-center justify-between">
                                <div className="flex items-center gap-3 w-full">
                                    <div className="w-8 h-8 rounded bg-gray-800 flex items-center justify-center text-xs text-blue-500 shrink-0">AI</div>
                                    <div
                                        contentEditable
                                        suppressContentEditableWarning
                                        className="text-[11px] text-gray-500 italic focus:outline-none focus:text-blue-400 w-full cursor-text"
                                        onBlur={(e) => handleTextChange(index, 'visual_prompt', e.currentTarget.textContent || '')}
                                    >
                                        {scene.visual_prompt || "Describe lo que se debe ver en esta escena..."}
                                    </div>
                                </div>
                                <span className="text-[10px] text-gray-600 font-bold shrink-0">{scene.text.split(' ').length} palabras</span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Sidebar Settings */}
                <div className="space-y-6">
                    <div className="bg-[#1a1a2e] rounded-3xl border border-gray-800 p-6">
                        <h3 className="text-white font-bold mb-6 flex items-center gap-2">
                            <Mic2 size={18} className="text-blue-500" /> Configuración de Voz
                        </h3>

                        <div className="space-y-4">
                            <div>
                                <label className="text-[10px] font-black text-gray-500 uppercase block mb-2">Narrador (ElevenLabs)</label>
                                <select
                                    className="w-full bg-[#0f0f1a] border border-gray-700 rounded-xl py-3 px-4 text-white text-sm focus:outline-none focus:border-blue-500"
                                    value={voice}
                                    onChange={(e) => setVoice(e.target.value)}
                                >
                                    <option value="pNInz6obpg8ndclQU7Rc">Adam (Corporativo)</option>
                                    <option value="ErXwobaYiN019vR2hcN0">Antoni (Narración)</option>
                                    <option value="Lcf7eeY9S7sqvO6YVjYc">Gigi (Entusiasta)</option>
                                </select>
                            </div>

                            <div className="pt-4 flex items-center justify-between">
                                <span className="text-sm text-gray-400">Vista previa de voz</span>
                                <button
                                    onClick={handleVoicePreview}
                                    className="p-2 bg-blue-600/20 text-blue-400 rounded-full hover:bg-blue-600 hover:text-white transition-all shadow-lg active:scale-95"
                                >
                                    <Play size={16} fill="currentColor" />
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="bg-gradient-to-br from-blue-600/10 to-purple-600/10 rounded-3xl border border-blue-500/20 p-6">
                        <div className="flex items-center gap-2 text-white font-bold mb-4">
                            <Sparkles size={18} className="text-yellow-400" /> Stats del Proyecto
                        </div>
                        <div className="space-y-3">
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-400">Escenas</span>
                                <span className="text-white">{scriptData.script.length}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-400">Palabras</span>
                                <span className="text-white">{scriptData.script.reduce((acc: any, s: any) => acc + s.text.split(' ').length, 0)}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-400">Duración est.</span>
                                <span className="text-white">{scriptData.estimated_duration || '~45s'}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Notifications Container */}
            <div className="fixed bottom-8 right-8 z-[100] space-y-3">
                {notifications.map(n => (
                    <div
                        key={n.id}
                        className={`px-6 py-4 rounded-2xl shadow-2xl border text-sm font-bold flex items-center gap-3 animate-in slide-in-from-right duration-300 ${n.type === 'error' ? 'bg-red-500/10 border-red-500/50 text-red-500' :
                            n.type === 'info' ? 'bg-blue-500/10 border-blue-500/50 text-blue-500' :
                                'bg-green-500/10 border-green-500/50 text-green-500'
                            }`}
                    >
                        {n.type === 'success' && <Sparkles size={16} />}
                        {n.msg}
                    </div>
                ))}
            </div>

            {/* Image Preview Modal */}
            {previewImage && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/95 backdrop-blur-md" onClick={() => setPreviewImage(null)}>
                    <div className="relative max-w-4xl w-full aspect-[9/16] max-h-[90vh] bg-black rounded-3xl overflow-hidden shadow-2xl border border-white/10" onClick={e => e.stopPropagation()}>
                        <button
                            onClick={() => setPreviewImage(null)}
                            className="absolute top-6 right-6 z-10 p-2 bg-black/50 hover:bg-white/10 rounded-full text-white transition-colors"
                        >
                            <X size={24} />
                        </button>
                        <img
                            src={previewImage}
                            alt="Preview"
                            className="w-full h-full object-contain"
                            onError={() => {
                                addNotification('No se pudo cargar la imagen. Es posible que aún se esté subiendo o no exista.', 'error');
                                setPreviewImage(null);
                            }}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default ScriptEditor;
