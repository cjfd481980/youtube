import React, { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { Search, Loader2, TrendingUp, Users, ExternalLink, Save } from 'lucide-react'

const NicheHunter: React.FC = () => {
    const [keyword, setKeyword] = useState('')
    const [loading, setLoading] = useState(false)
    const [results, setResults] = useState<any[]>([])
    const [session, setSession] = useState<any>(null)

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => setSession(session))
    }, [])

    const handleSearch = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!keyword) return
        setLoading(true)

        try {
            const response = await fetch('http://localhost:8000/niches/search', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    keyword,
                    user_id: session?.user?.id
                })
            })
            const data = await response.json()
            setResults(data.results)
        } catch (error) {
            console.error('Search failed:', error)
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="p-8">
            <div className="mb-10">
                <h1 className="text-3xl font-bold mb-2">Niche Hunter</h1>
                <p className="text-gray-400">Discover "Hidden Gems" - small channels with massive viral potential.</p>
            </div>

            <form onSubmit={handleSearch} className="flex gap-4 mb-10 max-w-2xl">
                <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={20} />
                    <input
                        type="text"
                        placeholder="Search keyword (e.g., Space Curiosities, Tech Tips)"
                        className="w-full bg-secondary border border-gray-800 rounded-2xl py-4 pl-12 pr-4 text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                    />
                </div>
                <button
                    type="submit"
                    disabled={loading}
                    className="bg-primary hover:bg-blue-600 text-white font-semibold px-8 py-4 rounded-2xl transition-all flex items-center gap-2 disabled:opacity-50"
                >
                    {loading ? <Loader2 className="animate-spin" size={20} /> : <TrendingUp size={20} />}
                    {loading ? 'Analyzing...' : 'Hunt Niches'}
                </button>
            </form>

            {results.length > 0 && (
                <div className="grid gap-6">
                    <div className="overflow-x-auto bg-secondary border border-gray-800 rounded-2xl shadow-xl">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="border-b border-gray-800 text-gray-400 text-sm uppercase">
                                    <th className="px-6 py-4">Channel</th>
                                    <th className="px-6 py-4">Subscribers</th>
                                    <th className="px-6 py-4">Viral Ratio</th>
                                    <th className="px-6 py-4">Best Short</th>
                                    <th className="px-6 py-4 text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-800">
                                {results.map((item, index) => (
                                    <tr key={index} className="hover:bg-gray-800/50 transition-colors group">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <img src={item.thumbnail} alt="" className="w-10 h-10 rounded-full" />
                                                <div>
                                                    <p className="font-semibold text-white">{item.channel_name}</p>
                                                    <p className="text-xs text-gray-500">ID: {item.channel_id.substring(0, 10)}...</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2">
                                                <Users size={16} className="text-gray-500" />
                                                <span>{item.subscribers.toLocaleString()}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`px-3 py-1 rounded-full text-xs font-bold ${item.viral_ratio > 10 ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'
                                                }`}>
                                                {item.viral_ratio}x
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <a
                                                href={`https://youtube.com/shorts/${item.viral_shorts[0].video_id}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="flex items-center gap-2 text-primary hover:underline text-sm"
                                            >
                                                {item.viral_shorts[0].views.toLocaleString()} views
                                                <ExternalLink size={14} />
                                            </a>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <button className="p-2 hover:bg-primary/20 hover:text-primary rounded-lg transition-colors text-gray-500">
                                                <Save size={20} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {!loading && results.length === 0 && keyword && (
                <div className="text-center py-20 bg-secondary rounded-2xl border border-dashed border-gray-800">
                    <p className="text-gray-500">No results yet. Try a different keyword!</p>
                </div>
            )}
        </div>
    )
}

export default NicheHunter
