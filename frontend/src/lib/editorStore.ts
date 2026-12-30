import { create } from 'zustand';

export interface Clip {
    id: string;
    start: number; // Start time in the timeline (ms)
    end: number;   // End time in the timeline (ms)
    duration: number;
    type: 'video' | 'audio' | 'overlay' | 'text';
    content: any; // Path to file or metadata
    name: string;
}

export interface Track {
    id: string;
    type: 'video' | 'audio' | 'overlay' | 'text' | 'scene';
    clips: Clip[];
    name?: string; // Track name (e.g., "Escena 1")
    sceneIndex?: number; // For scene tracks
}

interface EditorState {
    tracks: Track[];
    currentTime: number;
    zoom: number;
    selectedClipId: string | null;
    isPlaying: boolean;

    // Actions
    setTracks: (tracks: Track[]) => void;
    setCurrentTime: (time: number | ((prev: number) => number)) => void;
    setZoom: (zoom: number) => void;
    setSelectedClipId: (id: string | null) => void;
    setIsPlaying: (isPlaying: boolean) => void;
    updateClip: (trackId: string, clipId: string, updates: Partial<Clip>) => void;
    splitClip: (trackId: string, clipId: string, time: number) => void;
}

export const useEditorStore = create<EditorState>((set) => ({
    tracks: [
        { id: 'video-track', type: 'video', clips: [] },
        { id: 'overlay-track', type: 'overlay', clips: [] },
        { id: 'audio-track', type: 'audio', clips: [] },
        { id: 'text-track', type: 'text', clips: [] },
    ],
    currentTime: 0,
    zoom: 1,
    selectedClipId: null,
    isPlaying: false,

    setTracks: (tracks) => set({ tracks }),
    setCurrentTime: (time) => set((state) => ({
        currentTime: typeof time === 'function' ? time(state.currentTime) : time
    })),
    setZoom: (zoom) => set({ zoom }),
    setSelectedClipId: (selectedClipId) => set({ selectedClipId }),
    setIsPlaying: (isPlaying) => set({ isPlaying }),

    updateClip: (trackId, clipId, updates) => set((state) => ({
        tracks: state.tracks.map((t) =>
            t.id === trackId
                ? { ...t, clips: t.clips.map((c) => c.id === clipId ? { ...c, ...updates } : c) }
                : t
        )
    })),

    splitClip: (trackId, clipId, time) => set((state) => {
        const track = state.tracks.find(t => t.id === trackId);
        if (!track) return state;

        const clipIndex = track.clips.findIndex(c => c.id === clipId);
        if (clipIndex === -1) return state;

        const clip = track.clips[clipIndex];
        if (time <= clip.start || time >= clip.end) return state;

        const firstHalf: Clip = {
            ...clip,
            id: `${clip.id}-1`,
            end: time,
            duration: time - clip.start,
        };

        const secondHalf: Clip = {
            ...clip,
            id: `${clip.id}-2`,
            start: time,
            duration: clip.end - time,
        };

        const newClips = [...track.clips];
        newClips.splice(clipIndex, 1, firstHalf, secondHalf);

        return {
            tracks: state.tracks.map(t => t.id === trackId ? { ...t, clips: newClips } : t)
        };
    }),
}));
