import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
    Sparkles, Download, AlertCircle, Loader2,
    Scissors, MousePointer2, Monitor, Smartphone, Square, Play, Pause, Save, ChevronLeft, Layers, Music, Type,
    ImagePlus, Mic2, Eye, Video as VideoIcon, Check, RefreshCw, X as XIcon
} from 'lucide-react';
import { Timeline } from '@xzdarcy/react-timeline-editor';
import '@xzdarcy/react-timeline-editor/dist/react-timeline-editor.css';
import { useEditorStore } from '../../lib/editorStore';
import type { Track, Clip } from '../../lib/editorStore';

const TimelineEditor = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { project_id: urlProjectId } = useParams<{ project_id: string }>();
    const { script: scriptDataState, topic: topicState, project_id: stateProjectId } = location.state || {};

    // Determine the working project ID and metadata
    const project_id = urlProjectId || stateProjectId;
    const [projectMeta, setProjectMeta] = useState<any>(scriptDataState || null);
    const [projectTopic, setProjectTopic] = useState<string>(topicState || '');

    // Global Store
    const {
        tracks, setTracks, currentTime, setCurrentTime,
        isPlaying, setIsPlaying, splitClip, selectedClipId, setSelectedClipId
    } = useEditorStore();

    // Video refs for playback control
    const videoRef = useRef<HTMLVideoElement>(null);
    const overlayVideoRef = useRef<HTMLVideoElement>(null);

    const [rendering, setRendering] = useState(false);
    const [subStyle] = useState({
        color: '#ffff00',
        fontSize: 70,
        fontFamily: 'arial',
        hasShadow: true,
        backgroundColor: '#000000',
        backgroundOpacity: 0.5,
        position: 'bottom',
        syncWords: false
    });
    const [activeSidebar, setActiveSidebar] = useState('properties');
    const [tool, setTool] = useState<'select' | 'blade'>('select');
    const [aspectRatio, setAspectRatio] = useState<'9:16' | '16:9' | '4:3' | '1:1'>('9:16');
    const [sceneLoading, setSceneLoading] = useState<{ [key: number]: { audio: boolean, image: boolean, video: boolean } }>({});
    const [previewPopup, setPreviewPopup] = useState<{ type: 'image' | 'video' | null, url: string | null }>({ type: null, url: null });
    const [selectedSceneTrackId, setSelectedSceneTrackId] = useState<string | null>(null);

    // Initial load: Map scenes to tracks or load existing tracks
    useEffect(() => {
        if (!project_id || !projectMeta) return;
        // Initialize...
    }, [project_id, projectMeta]);

    // Auto-advance time during playback
    useEffect(() => {
        if (!isPlaying) return;

        const frameRate = 30; // 30 FPS
        const interval = 1000 / frameRate;

        const timer = setInterval(() => {
            setCurrentTime(prev => {
                const sceneTracks = tracks.filter(t => t.type === 'scene');
                if (sceneTracks.length === 0) return prev;

                // Calculate total duration
                const lastTrack = sceneTracks[sceneTracks.length - 1];
                const totalDuration = lastTrack?.clips[0]?.end || 0;

                const newTime = prev + interval;

                // Loop back to start if we reach the end
                if (newTime >= totalDuration) {
                    setIsPlaying(false);
                    return 0;
                }

                return newTime;
            });
        }, interval);

        return () => clearInterval(timer);
    }, [isPlaying, tracks]);

    // Keyboard controls: spacebar to play/pause
    useEffect(() => {
        const handleKeyPress = (e: KeyboardEvent) => {
            if (e.code === 'Space' && e.target === document.body) {
                e.preventDefault();
                setIsPlaying(prev => !prev);
            }
        };

        window.addEventListener('keydown', handleKeyPress);
        return () => window.removeEventListener('keydown', handleKeyPress);
    }, []);

    // Calculate active scene for preview based on currentTime
    // In CapCut-style, each scene is in its own track but positioned sequentially
    const activeClips = useMemo(() => {
        const sceneTracks = tracks.filter(t => t.type === 'scene');

        // Find which scene track contains a clip at currentTime
        for (const track of sceneTracks) {
            const clip = track.clips.find(c => currentTime >= c.start && currentTime < c.end);
            if (clip) {
                return [{ type: 'scene', clip, trackId: track.id, sceneIndex: track.sceneIndex }];
            }
        }

        // Fallback to old logic for legacy tracks
        return tracks.map(track => {
            const clip = track.clips.find(c => currentTime >= c.start && currentTime < c.end);
            return { type: track.type, clip, trackId: track.id };
        }).filter(t => t.clip);
    }, [tracks, currentTime]);

    const videoLayer = activeClips.find(t => t.type === 'video' || t.type === 'scene')?.clip;
    const overlayLayer = activeClips.find(t => t.type === 'overlay')?.clip;
    const textLayer = activeClips.find(t => t.type === 'text')?.clip;
    const activeTrackId = activeClips.find(t => t.type === 'scene')?.trackId;

    // Calculate optimal scale width for timeline display
    const scaleWidth = useMemo(() => {
        const sceneTracks = tracks.filter(t => t.type === 'scene');
        if (sceneTracks.length === 0) return 160;

        const lastTrack = sceneTracks[sceneTracks.length - 1];
        const totalDurationMs = lastTrack?.clips[0]?.end || 0;
        const totalDurationSeconds = totalDurationMs / 1000;

        const availableWidth = window.innerWidth * 0.7;
        const pixelsPerSecond = availableWidth / totalDurationSeconds;

        return Math.max(60, Math.min(pixelsPerSecond, 160));
    }, [tracks]);

    // Move timeline cursor programmatically
    useEffect(() => {
        // Try multiple selectors just in case the class name logic is tricky
        const cursorElement = document.querySelector('.timeline-editor-cursor') as HTMLElement;

        if (!cursorElement) {
            // Try searching inside the timeline container if global selector fails
            const container = document.querySelector('.timeline-editor-container');
            if (container) {
                // Sometimes the cursor is a direct child or nested differently
            }
            // For now, if we don't find it, we can't move it. 
            // But let's log once to know if we are failing to find it.
            return;
        }

        const timeInSeconds = currentTime / 1000;
        const positionInPixels = (timeInSeconds * scaleWidth) + 20; // +20px for startLeft padding

        cursorElement.style.left = `${positionInPixels}px`;
        // console.log(`📍 Cursor moved to ${positionInPixels}px (${timeInSeconds}s)`);
    }, [currentTime, scaleWidth]);


    // Control video playback based on isPlaying state
    useEffect(() => {
        const playOrPause = async () => {
            try {
                if (isPlaying) {
                    console.log('▶️ Attempting to play video...');
                    await videoRef.current?.play();
                    await overlayVideoRef.current?.play();
                } else {
                    console.log('⏸️ Pausing video...');
                    videoRef.current?.pause();
                    overlayVideoRef.current?.pause();
                }
            } catch (err) {
                console.error('❌ Video playback error:', err);
            }
        };
        playOrPause();
    }, [isPlaying]); // ONLY isPlaying - removed currentTime to prevent infinite loop

    // Seek video to currentTime when cursor is moved manually (NOT during playback)
    useEffect(() => {
        if (isPlaying) return; // Don't seek during playback

        // Calculate relative time for the current clip
        const clipStart = videoLayer?.start || 0;
        const relativeTimeInSeconds = Math.max(0, (currentTime - clipStart) / 1000); // Ensure non-negative

        if (videoRef.current && !isNaN(relativeTimeInSeconds)) {
            videoRef.current.currentTime = relativeTimeInSeconds;
        }
        if (overlayVideoRef.current && !isNaN(relativeTimeInSeconds)) {
            overlayVideoRef.current.currentTime = relativeTimeInSeconds;
        }
    }, [currentTime, isPlaying, videoLayer]); // Added videoLayer dependency

    // Sync currentTime from video playback
    useEffect(() => {
        if (!isPlaying || !videoRef.current) return;

        const handleTimeUpdate = () => {
            if (videoRef.current && isPlaying) {
                // Convert video relative time back to timeline absolute time
                const clipStart = videoLayer?.start || 0;
                const absoluteTime = clipStart + (videoRef.current.currentTime * 1000);
                setCurrentTime(absoluteTime);
            }
        };

        const video = videoRef.current;
        video.addEventListener('timeupdate', handleTimeUpdate);

        return () => {
            video.removeEventListener('timeupdate', handleTimeUpdate);
        };
    }, [isPlaying, setCurrentTime, videoLayer]); // Added videoLayer dependency

    // Force video reload when scene changes
    useEffect(() => {
        const videoElement = videoRef.current;
        const overlayElement = overlayVideoRef.current;

        if (videoElement) {
            console.log('🔄 Reloading video source:', videoLayer?.content?.video_path);
            videoElement.load(); // Force reload of new src

            if (isPlaying) {
                // If it was already playing, resume playback on the new clip
                videoElement.play().catch(e => console.error("Auto-resume error:", e));
            } else {
                // Seek to relative time after load
                const handleLoaded = () => {
                    const clipStart = videoLayer?.start || 0;
                    const relativeTimeInSeconds = Math.max(0, (currentTime - clipStart) / 1000);
                    if (!isNaN(relativeTimeInSeconds)) {
                        videoElement.currentTime = relativeTimeInSeconds;
                    }
                };
                videoElement.addEventListener('loadedmetadata', handleLoaded, { once: true });
            }
        }

        if (overlayElement) {
            overlayElement.load();
            if (isPlaying) {
                overlayElement.play().catch(e => console.error("Overlay auto-resume error:", e));
            } else {
                const handleLoaded = () => {
                    const clipStart = videoLayer?.start || 0; // Use videoLayer start for overlay too (assuming synchronized)
                    const relativeTimeInSeconds = Math.max(0, (currentTime - clipStart) / 1000);
                    if (!isNaN(relativeTimeInSeconds)) {
                        overlayElement.currentTime = relativeTimeInSeconds;
                    }
                };
                overlayElement.addEventListener('loadedmetadata', handleLoaded, { once: true });
            }
        }
    }, [videoLayer?.content?.video_path, overlayLayer?.content?.video_path, activeTrackId]); // Added activeTrackId to ensure update on track switch

    useEffect(() => {
        const fetchProject = async () => {
            if (!project_id) return;
            try {
                const res = await fetch(`http://localhost:8000/automation/${project_id}`);
                const data = await res.json();

                setProjectTopic(data.name || topicState || 'Proyecto sin título');
                setProjectMeta(data);

                // Load aspect ratio if exists in metadata
                if (data.metadata?.aspect_ratio) {
                    setAspectRatio(data.metadata.aspect_ratio);
                }

                const dbTracks = data.tracks || [];
                const hasValidClips = dbTracks.some((t: any) => t.clips && t.clips.length > 0);

                if (hasValidClips) {
                    setTracks(dbTracks);
                } else if (data.script && data.script.length > 0) {
                    // CapCut-style: Create ONE TRACK PER SCENE
                    // Each scene gets its own horizontal row (track) stacked vertically
                    // BUT positioned sequentially in time for proper playback
                    console.log(`🎬 Initializing ${data.script.length} scenes`);

                    let currentPos = 0;
                    const sceneTracks: Track[] = data.script.map((scene: any, idx: number) => {
                        // Use dynamic duration from backend (in seconds), convert to ms
                        // Priority: video_duration > audio_duration > 3s fallback
                        const duration = scene.video_duration
                            ? scene.video_duration * 1000  // Convert seconds to ms
                            : scene.audio_duration
                                ? scene.audio_duration * 1000
                                : 3000; // Fallback to 3s if no duration info

                        console.log(`🎬 Scene ${idx}: duration=${duration}ms (video=${scene.video_duration}s, audio=${scene.audio_duration}s)`);

                        const clip: Clip = {
                            id: `scene-${idx}-${Date.now()}-${Math.random()}`,
                            start: currentPos, // Sequential positioning
                            end: currentPos + duration,
                            duration: duration,
                            type: 'video',
                            name: `Scene ${idx + 1}`,
                            content: scene
                        };

                        currentPos += duration; // Advance time for next scene

                        // Create a dedicated track for this scene
                        return {
                            id: `scene-track-${idx}`,
                            type: 'scene',
                            name: `Escena ${idx + 1}`,
                            clips: [clip],
                            sceneIndex: idx
                        } as Track;
                    });

                    console.log(`✅ Created ${sceneTracks.length} tracks:`, sceneTracks.map(t => ({ id: t.id, sceneIndex: t.sceneIndex })));

                    setTracks(sceneTracks);
                }
            } catch (err) {
                console.error("Error loading project:", err);
            }
        };

        fetchProject();
    }, [project_id, setTracks, topicState]);

    // Timeline mapping for the library
    const timelineData = useMemo(() => {
        return tracks.map(track => ({
            id: track.id,
            sceneIndex: track.sceneIndex, // Pass scene index for color styling
            actions: track.clips.map(clip => ({
                id: clip.id,
                start: clip.start / 1000,
                end: clip.end / 1000,
                effectId: track.type,
                name: clip.name,
                data: { sceneIndex: track.sceneIndex } // Custom data for rendering
            }))
        }));
    }, [tracks]);

    // Inject data-scene attributes for color styling
    useEffect(() => {
        // Wait for timeline to render first
        const timer = setTimeout(() => {
            // Try multiple selectors as the library might use different class names
            const selectors = ['.timeline-editor-row', '.timeline-list-item', '[class*="row"]', '[class*="track"]'];

            for (const selector of selectors) {
                const timelineRows = document.querySelectorAll(selector);
                if (timelineRows.length > 0) {
                    console.log(`🎨 Found ${timelineRows.length} timeline rows with selector: ${selector}`);
                    timelineRows.forEach((row, index) => {
                        const track = tracks[index];
                        if (track?.sceneIndex !== undefined) {
                            (row as HTMLElement).setAttribute('data-scene', String(track.sceneIndex));
                            console.log(`  ✅ Set data-scene="${track.sceneIndex}" on row ${index}`);
                        }
                    });
                    break; // Stop after first successful selector
                } else {
                    console.log(`❌ No elements found with selector: ${selector}`);
                }
            }
        }, 500); // Increased timeout
        return () => clearTimeout(timer);
    }, [tracks]);

    const handleTimelineChange = useCallback((data: any) => {
        // Update store based on timeline movements (Simplified for now)
        const newTracks = tracks.map(track => {
            const row = data.find((r: any) => r.id === track.id);
            if (!row) return track;
            return {
                ...track,
                clips: track.clips.map(clip => {
                    const action = row.actions.find((a: any) => a.id === clip.id);
                    if (!action) return clip;
                    return {
                        ...clip,
                        start: action.start * 1000,
                        end: action.end * 1000,
                        duration: (action.end - action.start) * 1000
                    };
                })
            };
        });
        setTracks(newTracks);
    }, [tracks, setTracks]);

    const handleActionClick = (_e: any, { action }: any) => {
        setSelectedClipId(action.id);
        if (tool === 'blade') {
            const trackId = tracks.find(t => t.clips.some(c => c.id === action.id))?.id;
            if (trackId) splitClip(trackId, action.id, currentTime);
        }
    };

    const handleSave = async () => {
        try {
            const res = await fetch(`http://localhost:8000/automation/save`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project_id,
                    topic: projectTopic,
                    script: projectMeta?.script || [],
                    keywords: projectMeta?.keywords || [],
                    tracks: tracks,
                    metadata: {
                        ...(projectMeta?.metadata || {}),
                        aspect_ratio: aspectRatio
                    }
                })
            });
            if (res.ok) alert('Progreso guardado correctamente.');
        } catch (error) {
            console.error(error);
            alert('Error al guardar.');
        }
    };

    const handleRender = async () => {
        setRendering(true);
        try {
            const res = await fetch(`http://localhost:8000/automation/render?project_id=${project_id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    style: {
                        ...subStyle,
                        aspect_ratio: aspectRatio
                    },
                    tracks: tracks // Send full track data to backend
                })
            });
            const data = await res.json();
            if (res.ok) {
                console.log("Video URL:", data.video_url);
                alert('¡Renderizado completado!');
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

    // Asset generation for individual scenes
    const handleGenerateSceneAsset = async (sceneIndex: number, type: 'image' | 'audio' | 'video') => {
        if (!project_id) return;

        const videoTrack = tracks.find(t => t.type === 'video');
        const scene = videoTrack?.clips[sceneIndex]?.content;
        if (!scene) return;

        const iterations = scene.image_iteration || 0;
        if (type === 'image' && iterations >= 5) {
            alert('Límite de 5 generaciones de imagen alcanzado para esta escena.');
            return;
        }

        setSceneLoading(prev => ({
            ...prev,
            [sceneIndex]: { ...prev[sceneIndex], [type]: true }
        }));

        try {
            const endpoint = type === 'video'
                ? 'http://localhost:8000/automation/generate-video-preview'
                : 'http://localhost:8000/automation/generate-scene-asset';

            const body = type === 'video'
                ? { project_id, scene_index: sceneIndex }
                : {
                    project_id,
                    scene_index: sceneIndex,
                    text: scene.text,
                    visual_prompt: scene.visual_prompt,
                    asset_type: type,
                    iteration: type === 'image' ? iterations : 0
                };

            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            const data = await res.json();
            if (res.ok) {
                alert(`${type === 'image' ? 'Imagen' : type === 'audio' ? 'Audio' : 'Video'} generado para Escena ${sceneIndex + 1}`);

                // Update the clip content
                const newTracks = [...tracks];
                const videoTrackIdx = newTracks.findIndex(t => t.type === 'video');
                if (videoTrackIdx !== -1 && newTracks[videoTrackIdx].clips[sceneIndex]) {
                    if (type === 'audio') {
                        newTracks[videoTrackIdx].clips[sceneIndex].content.audio_path = data.path;
                    } else if (type === 'image') {
                        newTracks[videoTrackIdx].clips[sceneIndex].content.image_path = data.path;
                        newTracks[videoTrackIdx].clips[sceneIndex].content.image_iteration = iterations + 1;
                    } else if (type === 'video') {
                        newTracks[videoTrackIdx].clips[sceneIndex].content.video_path = data.video_path;
                    }
                    setTracks(newTracks);
                }
            } else {
                alert(`Error: ${data.detail || 'Fallo en generación'}`);
            }
        } catch (error) {
            console.error(error);
            alert('Error al contactar con el servidor.');
        } finally {
            setSceneLoading(prev => ({
                ...prev,
                [sceneIndex]: { ...prev[sceneIndex], [type]: false }
            }));
        }
    };

    const handleSceneTextChange = (sceneIndex: number, field: 'text' | 'visual_prompt', value: string) => {
        const newTracks = [...tracks];
        const videoTrackIdx = newTracks.findIndex(t => t.type === 'video');
        if (videoTrackIdx !== -1 && newTracks[videoTrackIdx].clips[sceneIndex]) {
            newTracks[videoTrackIdx].clips[sceneIndex].content[field] = value;
            setTracks(newTracks);
        }
    };

    const handlePlayAudio = (path: string) => {
        if (!path) return;
        const audio = new Audio(`http://localhost:8000/temp/${project_id}/${path}`);
        audio.play().catch(e => {
            console.error('Playback error:', e);
            alert('Error al reproducir el audio.');
        });
    };


    // Calculate proportional subtitle size based on aspect ratio
    const getSubtitleSize = () => {
        const baseSize = 90; // Base font size
        switch (aspectRatio) {
            case '9:16': return baseSize * 0.5; // Smaller for vertical
            case '16:9': return baseSize * 0.8; // Medium for horizontal
            case '4:3': return baseSize * 0.7;
            case '1:1': return baseSize * 0.6;
            default: return baseSize * 0.5;
        }
    };

    // Scene track colors (pastel palette for better visibility)
    const getTrackColor = (index: number) => {
        const colors = ['#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#ef4444', '#14b8a6', '#6366f1'];
        return colors[index % colors.length];
    };

    // Handle track click to select scene (independent of time indicator)
    const handleTrackClick = (trackId: string) => {
        setSelectedSceneTrackId(trackId);

        // Find the track and move time indicator to scene start
        const track = tracks.find(t => t.id === trackId);
        if (track && track.clips && track.clips.length > 0) {
            const sceneStartTime = track.clips[0].start;
            setCurrentTime(sceneStartTime);
        }
    };

    // Custom track label renderer for scene info
    const getSceneLabel = (track: Track) => {
        if (track.type !== 'scene' || !track.clips || track.clips.length === 0) return null;

        const scene = track.clips[0].content;
        const sceneIndex = track.sceneIndex ?? 0;
        const color = getTrackColor(sceneIndex);

        return (
            <div
                className="flex items-center gap-2 px-2 py-1 rounded-lg cursor-pointer hover:bg-white/5 transition-colors"
                style={{ borderLeft: `3px solid ${color}` }}
                onClick={() => handleTrackClick(track.id)}
            >
                {scene?.image_path ? (
                    <img
                        src={`http://localhost:8000/temp/${project_id}/${scene.image_path}`}
                        alt={`Scene ${sceneIndex + 1}`}
                        className="w-12 h-8 object-cover rounded border border-white/10"
                    />
                ) : (
                    <div className="w-12 h-8 bg-gradient-to-br from-blue-600/20 to-purple-600/20 rounded border border-white/10 flex items-center justify-center">
                        <Type size={12} className="text-blue-400" />
                    </div>
                )}
                <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-black text-white truncate">
                        Escena {sceneIndex + 1}
                    </p>
                    <p className="text-[9px] text-gray-400 truncate max-w-[120px]">
                        {scene?.text?.substring(0, 30) || 'Sin texto'}
                    </p>
                </div>
            </div>
        );
    };

    return (
        <div className="flex flex-col h-screen bg-[#0a0a0f] text-gray-300 overflow-hidden">
            {/* Preview Popup Modal */}
            {previewPopup.type && previewPopup.url && (
                <div
                    className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-8"
                    onClick={() => setPreviewPopup({ type: null, url: null })}
                >
                    <div
                        className="relative max-w-4xl max-h-[90vh] bg-[#0f0f1a] rounded-2xl border border-white/10 overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between p-4 border-b border-white/5">
                            <h3 className="text-sm font-black text-white uppercase">
                                {previewPopup.type === 'image' ? 'Vista Previa - Imagen' : 'Vista Previa - Video'}
                            </h3>
                            <button
                                onClick={() => setPreviewPopup({ type: null, url: null })}
                                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                            >
                                <XIcon size={18} className="text-gray-400" />
                            </button>
                        </div>
                        <div className="p-6 flex items-center justify-center bg-black/50">
                            {previewPopup.type === 'image' ? (
                                <img
                                    src={previewPopup.url}
                                    alt="Preview"
                                    className="max-w-full max-h-[70vh] object-contain rounded-lg"
                                />
                            ) : (
                                <video
                                    src={previewPopup.url}
                                    controls
                                    autoPlay
                                    className="max-w-full max-h-[70vh] rounded-lg"
                                />
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Top Navigation */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 bg-[#0f0f1a]">
                <div className="flex items-center gap-4">
                    <button onClick={() => navigate(-1)} className="p-2 hover:bg-white/5 rounded-lg transition-colors">
                        <ChevronLeft size={20} />
                    </button>
                    <div>
                        <h1 className="text-sm font-black text-white uppercase tracking-tighter">AutoViral Editor Pro</h1>
                        <p className="text-[10px] text-blue-400 font-bold uppercase">{projectTopic}</p>
                    </div>
                </div>

                <div className="flex items-center gap-2 bg-white/5 p-1 rounded-xl border border-white/5">
                    <button
                        onClick={() => setAspectRatio('9:16')}
                        className={`p-2 rounded-lg transition-all flex items-center gap-2 text-[10px] font-bold ${aspectRatio === '9:16' ? 'bg-blue-600 text-white' : 'hover:bg-white/5 text-gray-400'}`}
                        title="9:16 (Shorts/TikTok)"
                    >
                        <Smartphone size={14} /> 9:16
                    </button>
                    <button
                        onClick={() => setAspectRatio('16:9')}
                        className={`p-2 rounded-lg transition-all flex items-center gap-2 text-[10px] font-bold ${aspectRatio === '16:9' ? 'bg-blue-600 text-white' : 'hover:bg-white/5 text-gray-400'}`}
                        title="16:9 (YouTube)"
                    >
                        <Monitor size={14} /> 16:9
                    </button>
                    <button
                        onClick={() => setAspectRatio('4:3')}
                        className={`p-2 rounded-lg transition-all flex items-center gap-2 text-[10px] font-bold ${aspectRatio === '4:3' ? 'bg-blue-600 text-white' : 'hover:bg-white/5 text-gray-400'}`}
                        title="4:3 (Traditional TV)"
                    >
                        <Monitor size={14} className="opacity-70" /> 4:3
                    </button>
                    <button
                        onClick={() => setAspectRatio('1:1')}
                        className={`p-2 rounded-lg transition-all flex items-center gap-2 text-[10px] font-bold ${aspectRatio === '1:1' ? 'bg-blue-600 text-white' : 'hover:bg-white/5 text-gray-400'}`}
                        title="1:1 (Instagram)"
                    >
                        <Square size={14} /> 1:1
                    </button>
                </div>

                <div className="flex gap-3">
                    <button
                        onClick={handleSave}
                        className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl text-xs font-bold transition-all border border-white/5"
                    >
                        <Save size={16} /> Guardar
                    </button>
                    <button
                        onClick={handleRender}
                        disabled={rendering}
                        className="flex items-center gap-2 px-6 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-black transition-all shadow-lg shadow-blue-600/20"
                    >
                        {rendering ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                        {rendering ? 'Exportando...' : 'Exportar MP4'}
                    </button>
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
                <div className="flex-1 flex flex-col items-center justify-center p-12 relative overflow-hidden bg-[#07070a]">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.03)_0%,transparent_75%)]" />
                    <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-10 pointer-events-none" />

                    {/* Dynamic Player Canvas */}
                    <div
                        className={`relative bg-black overflow-hidden group border border-white/5 transition-all duration-500 ease-in-out`}
                        style={{
                            aspectRatio: aspectRatio.replace(':', '/'),
                            height: '100%',
                            maxHeight: '750px', // Increased from 650px
                            borderRadius: '12px'
                        }}
                    >
                        {/* Background Video/Image Layer */}
                        <div className="absolute inset-0 z-0">
                            {videoLayer?.content?.video_path ? (
                                <video
                                    ref={videoRef}
                                    src={`http://localhost:8000/temp/${project_id}/${videoLayer.content.video_path}`}
                                    className="w-full h-full object-cover"
                                    muted
                                    playsInline
                                    loop
                                    key={videoLayer.content.video_path}
                                />
                            ) : videoLayer?.content?.image_path ? (
                                <img
                                    src={`http://localhost:8000/temp/${project_id}/${videoLayer.content.image_path}`}
                                    className="w-full h-full object-cover"
                                    alt="Scene"
                                />
                            ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-gray-800 bg-[#0a0a0f]">
                                    <AlertCircle size={40} strokeWidth={1} />
                                    <span className="text-[10px] font-black uppercase tracking-widest opacity-50">Empty Canvas</span>
                                </div>
                            )}
                        </div>

                        {/* Overlay Layer */}
                        {overlayLayer && (
                            <div className="absolute inset-0 z-10 pointer-events-none">
                                {overlayLayer.content?.video_path && (
                                    <video
                                        ref={overlayVideoRef}
                                        src={`http://localhost:8000/temp/${project_id}/${overlayLayer.content.video_path}`}
                                        className="w-full h-full object-contain"
                                        muted
                                        playsInline
                                        loop
                                    />
                                )}
                            </div>
                        )}

                        {/* Text/Subtitle Layer */}
                        <div
                            className="absolute inset-x-10 pointer-events-none transition-all duration-500 ease-in-out z-10"
                            style={{
                                top: subStyle.position === 'top' ? '15%' : subStyle.position === 'center' ? '50%' : '80%',
                                transform: 'translateY(-50%)',
                                textAlign: 'center'
                            }}
                        >
                            {(textLayer?.content?.text || videoLayer?.content?.text) && (
                                <div
                                    className="inline-block px-6 py-3 rounded-2xl transition-all duration-300 backdrop-blur-sm"
                                    style={{
                                        color: subStyle.color,
                                        fontSize: `${getSubtitleSize() / 3}px`, // Proportional sizing
                                        fontFamily: subStyle.fontFamily,
                                        backgroundColor: subStyle.backgroundOpacity > 0 ? `${subStyle.backgroundColor}${Math.round(subStyle.backgroundOpacity * 255).toString(16).padStart(2, '0')}` : 'transparent',
                                        textShadow: subStyle.hasShadow ? '0 2px 10px rgba(0,0,0,0.5), 0 0 20px rgba(0,0,0,0.3)' : 'none',
                                        fontWeight: '900',
                                        lineHeight: '1.1',
                                        letterSpacing: '-0.02em',
                                        transform: 'scale(1.05)'
                                    }}
                                >
                                    {textLayer?.content?.text || videoLayer?.content?.text}
                                </div>
                            )}
                        </div>

                        {/* Modern Enhanced Player Controls */}
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 bg-black/40 backdrop-blur-[2px] z-30">
                            <button
                                onClick={() => setIsPlaying(!isPlaying)}
                                className="w-24 h-24 flex items-center justify-center bg-white/10 hover:bg-white/20 text-white rounded-full transition-all border border-white/20 backdrop-blur-md shadow-2xl group/btn"
                            >
                                <div className="p-4 bg-white text-black rounded-full transition-transform group-hover/btn:scale-110">
                                    {isPlaying ? <Pause size={32} fill="currentColor" /> : <Play size={32} className="ml-1" fill="currentColor" />}
                                </div>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Right Sidebar - Scene Editor */}
                <div className="w-72 border-l border-white/5 bg-[#0f0f1a] p-6 hidden xl:block overflow-y-auto">
                    {activeSidebar === 'properties' ? (
                        <div className="space-y-6">
                            <h3 className="text-xs font-black text-white uppercase tracking-widest mb-6">Editor de Escena</h3>
                            {(() => {
                                // Prioritize manually selected track, fallback to playing track
                                const displayTrackId = selectedSceneTrackId || activeTrackId;
                                const displayTrack = tracks.find(t => t.id === displayTrackId);
                                const sceneIndex = displayTrack?.sceneIndex ?? -1;
                                const scene = displayTrack?.clips[0]?.content;

                                if (sceneIndex === -1 || !scene) return <p className="text-xs text-gray-500 italic">Escena no encontrada</p>;

                                return (
                                    <>
                                        {/* Scene Number */}
                                        <section className="bg-[#0a0a0f] p-4 rounded-xl border border-white/5">
                                            <div className="text-center">
                                                <p className="text-[10px] text-gray-500 uppercase tracking-widest font-black">Escena</p>
                                                <p className="text-3xl font-black text-blue-500">{sceneIndex + 1}</p>
                                            </div>
                                        </section>

                                        {/* Text Content */}
                                        <section>
                                            <label className="text-[10px] font-black text-gray-400 uppercase block mb-3">Texto de la Escena</label>
                                            <textarea
                                                className="w-full h-32 bg-[#0a0a0f] border border-white/5 rounded-xl p-4 text-xs focus:ring-1 focus:ring-blue-500 outline-none resize-none text-white"
                                                value={scene?.text || ''}
                                                onChange={(e) => handleSceneTextChange(sceneIndex, 'text', e.target.value)}
                                                placeholder="Texto narrado en esta escena..."
                                            />
                                        </section>

                                        {/* Visual Prompt */}
                                        <section>
                                            <label className="text-[10px] font-black text-gray-400 uppercase block mb-3">Prompt Visual</label>
                                            <textarea
                                                className="w-full h-24 bg-[#0a0a0f] border border-white/5 rounded-xl p-4 text-xs focus:ring-1 focus:ring-blue-500 outline-none resize-none text-white"
                                                value={scene?.visual_prompt || ''}
                                                onChange={(e) => handleSceneTextChange(sceneIndex, 'visual_prompt', e.target.value)}
                                                placeholder="Descripción de la imagen..."
                                            />
                                        </section>

                                        {/* Asset Status */}
                                        <section className="space-y-2">
                                            <label className="text-[10px] font-black text-gray-400 uppercase block mb-3">Assets</label>

                                            {/* Image */}
                                            <div className="flex items-center justify-between bg-[#0a0a0f] p-3 rounded-lg border border-white/5">
                                                <div className="flex items-center gap-2">
                                                    <ImagePlus size={14} className={scene?.image_path ? 'text-green-500' : 'text-gray-600'} />
                                                    <span className="text-xs text-gray-300">Imagen</span>
                                                    {scene?.image_iteration > 0 && (
                                                        <span className="text-[10px] text-gray-500">v{scene.image_iteration}</span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    {scene?.image_path && (
                                                        <>
                                                            <button
                                                                onClick={() => setPreviewPopup({
                                                                    type: 'image',
                                                                    url: `http://localhost:8000/temp/${project_id}/${scene.image_path}`
                                                                })}
                                                                className="p-1 hover:bg-white/10 rounded"
                                                                title="Ver imagen"
                                                            >
                                                                <Eye size={14} className="text-green-500" />
                                                            </button>
                                                            <Check size={14} className="text-green-500" />
                                                        </>
                                                    )}
                                                    <button
                                                        onClick={() => handleGenerateSceneAsset(sceneIndex, 'image')}
                                                        disabled={sceneLoading[sceneIndex]?.image}
                                                        className="p-1 hover:bg-white/10 rounded disabled:opacity-50"
                                                        title="Generar imagen"
                                                    >
                                                        {sceneLoading[sceneIndex]?.image ? (
                                                            <Loader2 size={14} className="animate-spin text-blue-500" />
                                                        ) : (
                                                            <RefreshCw size={14} className="text-gray-400" />
                                                        )}
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Audio */}
                                            <div className="flex items-center justify-between bg-[#0a0a0f] p-3 rounded-lg border border-white/5">
                                                <div className="flex items-center gap-2">
                                                    <Mic2 size={14} className={scene?.audio_path ? 'text-green-500' : 'text-gray-600'} />
                                                    <span className="text-xs text-gray-300">Audio</span>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    {scene?.audio_path && (
                                                        <>
                                                            <button
                                                                onClick={() => handlePlayAudio(scene.audio_path)}
                                                                className="p-1 hover:bg-white/10 rounded"
                                                                title="Reproducir audio"
                                                            >
                                                                <Eye size={14} className="text-green-500" />
                                                            </button>
                                                            <Check size={14} className="text-green-500" />
                                                        </>
                                                    )}
                                                    <button
                                                        onClick={() => handleGenerateSceneAsset(sceneIndex, 'audio')}
                                                        disabled={sceneLoading[sceneIndex]?.audio}
                                                        className="p-1 hover:bg-white/10 rounded disabled:opacity-50"
                                                        title="Generar audio"
                                                    >
                                                        {sceneLoading[sceneIndex]?.audio ? (
                                                            <Loader2 size={14} className="animate-spin text-blue-500" />
                                                        ) : (
                                                            <RefreshCw size={14} className="text-gray-400" />
                                                        )}
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Video Preview */}
                                            <div className="flex items-center justify-between bg-[#0a0a0f] p-3 rounded-lg border border-white/5">
                                                <div className="flex items-center gap-2">
                                                    <VideoIcon size={14} className={scene?.video_path ? 'text-green-500' : 'text-gray-600'} />
                                                    <span className="text-xs text-gray-300">Video</span>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    {scene?.video_path && (
                                                        <>
                                                            <button
                                                                onClick={() => setPreviewPopup({
                                                                    type: 'video',
                                                                    url: `http://localhost:8000/temp/${project_id}/${scene.video_path}`
                                                                })}
                                                                className="p-1 hover:bg-white/10 rounded"
                                                                title="Ver video"
                                                            >
                                                                <Eye size={14} className="text-green-500" />
                                                            </button>
                                                            <Check size={14} className="text-green-500" />
                                                        </>
                                                    )}
                                                    <button
                                                        onClick={() => handleGenerateSceneAsset(sceneIndex, 'video')}
                                                        disabled={sceneLoading[sceneIndex]?.video || !scene?.image_path}
                                                        className="p-1 hover:bg-white/10 rounded disabled:opacity-50"
                                                        title={scene?.image_path ? "Generar video preview" : "Primero genera la imagen"}
                                                    >
                                                        {sceneLoading[sceneIndex]?.video ? (
                                                            <Loader2 size={14} className="animate-spin text-blue-500" />
                                                        ) : (
                                                            <RefreshCw size={14} className="text-gray-400" />
                                                        )}
                                                    </button>
                                                </div>
                                            </div>
                                        </section>

                                        {/* Quick Actions */}
                                        <section className="pt-4 border-t border-white/5">
                                            <button
                                                onClick={handleSave}
                                                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white py-2.5 rounded-xl text-xs font-black transition-all"
                                            >
                                                <Save size={14} /> Guardar Cambios
                                            </button>
                                        </section>
                                    </>
                                )
                            })()}
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {/* Stylist content same as before but adapted */}
                            <h3 className="text-xs font-black text-white uppercase tracking-widest mb-6">Estilo de Subtítulos</h3>
                            {/* ... (Subtitle style UI components) */}
                        </div>
                    )}
                </div>
            </div>

            {/* Timeline Area (CapCut Style) */}
            <div className="h-[350px] border-t border-white/10 bg-[#07070a] flex flex-col">
                {/* Timeline Toolbar */}
                <div className="flex items-center justify-between px-6 py-2 border-b border-white/5 bg-[#0a0a14]">
                    <div className="flex items-center gap-4">
                        <div className="flex bg-[#1a1a2e] rounded-lg p-1 border border-white/5">
                            <button
                                onClick={() => setTool('select')}
                                className={`p-1.5 rounded ${tool === 'select' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}
                            >
                                <MousePointer2 size={16} />
                            </button>
                            <button
                                onClick={() => setTool('blade')}
                                className={`p-1.5 rounded ${tool === 'blade' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}
                            >
                                <Scissors size={16} />
                            </button>
                        </div>
                        <div className="h-4 w-[1px] bg-white/10 mx-2" />
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono text-blue-400">
                                {(() => {
                                    const totalSeconds = Math.floor(currentTime / 1000);
                                    const minutes = Math.floor(totalSeconds / 60);
                                    const seconds = totalSeconds % 60;
                                    const ms = Math.floor((currentTime % 1000) / 10);
                                    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
                                })()}
                            </span>
                        </div>
                    </div>
                </div>

                {/* The Real Timeline Component */}
                <div className="flex-1 w-full overflow-hidden relative flex">
                    {/* Scene Labels Column */}
                    <div className="w-48 border-r border-white/10 flex flex-col overflow-y-auto bg-[#0a0a14]">
                        <div className="h-[40px] flex items-center px-3 border-b border-white/5 bg-[#0a0a14] sticky top-0 z-10">
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Escenas</p>
                        </div>
                        {(() => {
                            const sceneTracks = tracks.filter(t => t.type === 'scene');
                            return sceneTracks.map((track, index) => {
                                const scene = track.clips[0]?.content;
                                const color = getTrackColor(index);
                                const isSelected = selectedSceneTrackId === track.id;

                                return (
                                    <div
                                        key={track.id}
                                        className={`h-[32px] flex items-center gap-2 px-3 border-b border-white/5 cursor-pointer hover:bg-white/5 transition-colors ${isSelected ? 'bg-white/10' : ''
                                            }`}
                                        style={{ borderLeft: `4px solid ${color}` }}
                                        onClick={() => handleTrackClick(track.id)}
                                    >
                                        {scene?.image_path ? (
                                            <img
                                                src={`http://localhost:8000/temp/${project_id}/${scene.image_path}`}
                                                alt={`Scene ${index + 1}`}
                                                className="w-12 h-6 object-cover rounded border border-white/10 flex-shrink-0"
                                            />
                                        ) : (
                                            <div className="w-12 h-6 bg-gradient-to-br from-blue-600/20 to-purple-600/20 rounded border border-white/10 flex items-center justify-center flex-shrink-0">
                                                <Type size={10} className="text-blue-400" />
                                            </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                            <p className="text-[10px] font-black text-white truncate">
                                                Escena {index + 1}
                                            </p>
                                            <p className="text-[8px] text-gray-400 truncate">
                                                {scene?.text?.substring(0, 25) || 'Sin texto'}...
                                            </p>
                                        </div>
                                    </div>
                                );
                            });
                        })()}
                    </div>

                    {/* Timeline Area */}
                    <div className="flex-1 overflow-hidden">
                        <style>{`
                        .timeline-editor {
                            background: transparent !important;
                            width: 100% !important;
                            user-select: none !important;
                            height: 100% !important;
                            border: none !important;
                        }
                        .timeline-editor-container {
                            width: 100% !important;
                        }
                        .timeline-editor-edit-area {
                            background: transparent !important;
                        }
                        .timeline-editor-action {
                            border-radius: 6px !important;
                            border: 1px solid rgba(255,255,255,0.1) !important;
                        }
                        .timeline-editor-action-selected {
                            border: 2px solid #fff !important;
                            background: #3b82f6 !important;
                        }
                        .timeline-editor-cursor {
                            background: #ef4444 !important;
                            width: 2px !important;
                        }
                        /* Force timeline row height to match scene labels */
                        .timeline-editor-row {
                            height: 32px !important;
                            min-height: 32px !important;
                        }
                        .timeline-editor-action {
                            height: 28px !important; /* Slightly smaller for padding */
                        }
                        /* Color each scene track by data attribute */
                        [data-scene="0"] .timeline-editor-action { background: #10b981 !important; }
                        [data-scene="1"] .timeline-editor-action { background: #3b82f6 !important; }
                        [data-scene="2"] .timeline-editor-action { background: #8b5cf6 !important; }
                        [data-scene="3"] .timeline-editor-action { background: #ec4899 !important; }
                        [data-scene="4"] .timeline-editor-action { background: #f59e0b !important; }
                        [data-scene="5"] .timeline-editor-action { background: #ef4444 !important; }
                        [data-scene="6"] .timeline-editor-action { background: #14b8a6 !important; }
                        [data-scene="7"] .timeline-editor-action { background: #6366f1 !important; }
                    `}</style>
                        <Timeline
                            onChange={handleTimelineChange}
                            editorData={timelineData}
                            effects={{
                                video: { id: 'video', name: 'Video' },
                                audio: { id: 'audio', name: 'Audio' },
                                overlay: { id: 'overlay', name: 'Overlay' },
                                text: { id: 'text', name: 'Text' }
                            }}
                            autoScroll={true}
                            onClickAction={handleActionClick}
                            onCursorDrag={(time: number) => setCurrentTime(time * 1000)}
                            // @ts-ignore
                            getRowLabel={getSceneLabel}
                            scaleWidth={scaleWidth}
                            scale={1}
                            startLeft={20}
                        />
                    </div>
                </div>
            </div>

            {/* Render Overlay */}
            {rendering && (
                <div className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-black/90 backdrop-blur-xl">
                    {/* ... Loading UI ... */}
                </div>
            )}
        </div>
    );
};

export default TimelineEditor;
