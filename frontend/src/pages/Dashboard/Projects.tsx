import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Video, Trash2, ExternalLink, Play, Clock, Sparkles, Layers } from 'lucide-react';

interface Project {
    id: string;
    name: string;
    created_at: string;
    status: 'ready' | 'processing';
    video_url?: string;
}

const Projects = () => {
    const navigate = useNavigate();
    const [projects, setProjects] = useState<Project[]>([]);
    const [playingProject, setPlayingProject] = useState<Project | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchProjects = async () => {
            setLoading(true);
            try {
                const res = await fetch('http://localhost:8000/automation/');
                const data = await res.json();
                if (res.ok) {
                    setProjects(data);
                }
            } catch (error) {
                console.error('Error fetching projects:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchProjects();
    }, []);

    const handleDelete = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!confirm('¿Estás seguro de que deseas eliminar este proyecto?')) return;

        try {
            const res = await fetch(`http://localhost:8000/automation/${id}`, {
                method: 'DELETE'
            });
            if (res.ok) {
                setProjects(prev => prev.filter(p => p.id !== id));
            }
        } catch (error) {
            console.error('Error deleting project:', error);
        }
    };

    const handleOpenProject = (project: any) => {
        navigate('/automation', {
            state: {
                script: { script: project.script },
                topic: project.name,
                project_id: project.id
            }
        });
    };

    return (
        <div className="pt-6 px-6 pb-20">
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-2xl font-black text-white flex items-center gap-3">
                        <Video className="text-blue-500" /> Mis Proyectos
                    </h1>
                    <p className="text-gray-500 text-sm mt-1">Gestiona y descarga tus creaciones virales.</p>
                </div>
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center h-[50vh]">
                    <div className="animate-spin h-10 w-10 border-4 border-blue-600 border-t-transparent rounded-full mb-4" />
                    <p className="text-gray-500 animate-pulse font-bold">Cargando biblioteca...</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {projects.map(p => (
                        <div key={p.id} className="bg-[#1a1a2e] rounded-3xl border border-gray-800 p-6 hover:border-blue-500/30 transition-all group">
                            <div className="aspect-video bg-[#0f0f1a] rounded-2xl mb-4 flex items-center justify-center border border-gray-800 group-hover:bg-blue-600/5 transition-colors relative overflow-hidden">
                                {p.status === 'ready' ? (
                                    <Play size={48} className="text-blue-500 opacity-20 group-hover:opacity-100 transition-opacity" />
                                ) : (
                                    <div className="flex flex-col items-center">
                                        <div className="animate-spin h-8 w-8 border-3 border-purple-500 border-t-transparent rounded-full mb-2" />
                                        <span className="text-[10px] text-purple-400 font-black uppercase">Renderizando...</span>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-black text-gray-500 flex items-center gap-2">
                                        <Clock size={12} /> {new Date(p.created_at).toLocaleDateString()}
                                    </span>
                                    <span className="text-[10px] font-black text-green-400 bg-green-400/10 px-2 py-0.5 rounded uppercase flex items-center gap-1">
                                        <Sparkles size={10} /> LISTO
                                    </span>
                                </div>
                                <h3 className="text-white font-bold group-hover:text-blue-400 transition-colors">{p.name}</h3>

                                <div className="pt-4 flex items-center gap-2">
                                    <button
                                        onClick={() => navigate(`/automation/timeline/${p.id}`)}
                                        className="flex-1 bg-blue-600 hover:bg-blue-500 text-white py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2"
                                    >
                                        <Layers size={14} /> Editor
                                    </button>
                                    <button
                                        onClick={() => setPlayingProject(p)}
                                        className="flex-1 bg-white/5 hover:bg-white/10 text-white py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border border-white/5"
                                    >
                                        <Play size={14} fill="white" /> Ver
                                    </button>
                                    <button
                                        onClick={(e) => handleDelete(p.id, e)}
                                        className="p-2 bg-gray-800 hover:bg-red-500/20 hover:text-red-500 text-gray-500 rounded-xl transition-all"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                    <button
                                        onClick={() => handleOpenProject(p)}
                                        className="p-2 bg-gray-800 hover:bg-white/10 text-gray-500 rounded-xl transition-all"
                                        title="Abrir investigación / Guion"
                                    >
                                        <ExternalLink size={16} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}

                    {/* Add New Project Placeholder */}
                    <div
                        onClick={() => navigate('/niches')}
                        className="border-2 border-dashed border-gray-800 rounded-3xl p-6 flex flex-col items-center justify-center gap-4 hover:border-blue-500/20 transition-all cursor-pointer group min-h-[300px]"
                    >
                        <div className="w-16 h-16 rounded-full bg-gray-800/50 flex items-center justify-center text-gray-600 group-hover:text-blue-500 group-hover:bg-blue-600/10 transition-all">
                            <Video size={32} />
                        </div>
                        <p className="text-gray-500 font-bold text-center">Inicia una nueva investigación<br /><span className="text-xs font-normal">para ver tus videos aquí.</span></p>
                    </div>
                </div>
            )}

            {/* Playback Simulation Overlay */}
            {playingProject && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/95 backdrop-blur-md">
                    <div className="relative w-full max-w-4xl aspect-video bg-[#0a0a1a] rounded-3xl overflow-hidden shadow-2xl border border-white/10 flex flex-col items-center justify-center">
                        <button
                            onClick={() => setPlayingProject(null)}
                            className="absolute top-6 right-6 z-10 p-2 bg-white/5 hover:bg-white/10 rounded-full text-white transition-colors"
                        >
                            <Sparkles size={24} className="rotate-45" /> {/* Close icon substitute */}
                        </button>

                        <div className="flex flex-col items-center gap-6 p-4 w-full h-full text-center">
                            {playingProject.video_url ? (
                                <video
                                    src={`http://localhost:8000${playingProject.video_url}`}
                                    controls
                                    autoPlay
                                    className="w-full h-full max-h-[500px] rounded-2xl shadow-2xl"
                                />
                            ) : (
                                <div className="flex flex-col items-center gap-6 p-12">
                                    <div className="w-20 h-20 rounded-full bg-blue-600/20 flex items-center justify-center text-blue-500 animate-pulse">
                                        <Play size={40} fill="currentColor" />
                                    </div>
                                    <div>
                                        <h2 className="text-2xl font-black text-white mb-2">{playingProject.name}</h2>
                                        <p className="text-gray-400">Simulando reproducción de video viral...</p>
                                    </div>
                                    <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden max-w-md">
                                        <div className="h-full bg-blue-600 animate-progress" style={{ width: '45%' }} />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Projects;
