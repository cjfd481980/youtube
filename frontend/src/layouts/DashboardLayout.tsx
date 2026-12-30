import React from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import {
    Search,
    LogOut,
    Zap,
    Folder,
    LayoutGrid
} from 'lucide-react'
import { supabase } from '../lib/supabase'

const DashboardLayout: React.FC = () => {
    const navigate = useNavigate()
    const location = useLocation()

    const handleLogout = async () => {
        await supabase.auth.signOut()
        navigate('/login')
    }

    const menuItems = [
        { icon: <Search size={20} />, label: 'Investigación', path: '/niches' },
        { icon: <Zap size={20} />, label: 'Automatización', path: '/automation' },
        { icon: <Folder size={20} />, label: 'Mis Proyectos', path: '/projects' },
        { icon: <LayoutGrid size={20} />, label: 'Librería', path: '/library' },
    ]

    return (
        <div className="flex h-screen bg-background">
            {/* Sidebar */}
            <aside className="w-64 bg-secondary border-r border-gray-800 flex flex-col">
                <div className="p-6 flex items-center gap-3">
                    <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                        <Zap size={18} className="text-white fill-current" />
                    </div>
                    <span className="text-xl font-bold bg-gradient-to-r from-white to-gray-500 bg-clip-text text-transparent">
                        AutoViral
                    </span>
                </div>

                <nav className="flex-1 px-4 py-6 space-y-2">
                    {menuItems.map((item) => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            className={({ isActive }) =>
                                `flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${isActive
                                    ? 'bg-primary text-white shadow-lg shadow-primary/20'
                                    : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                                }`
                            }
                        >
                            {item.icon}
                            <span className="font-medium">{item.label}</span>
                        </NavLink>
                    ))}
                </nav>

                <div className="p-4 border-t border-gray-800">
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-3 w-full px-4 py-3 text-gray-400 hover:bg-gray-800 hover:text-red-400 rounded-xl transition-colors"
                    >
                        <LogOut size={20} />
                        <span className="font-medium">Logout</span>
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className={`flex-1 flex flex-col min-w-0 ${location.pathname.includes('/automation/timeline') ? 'h-screen overflow-hidden' : 'overflow-y-auto'}`}>
                {!location.pathname.includes('/automation/timeline') && (
                    <header className="h-16 border-b border-gray-800 flex items-center justify-between px-8 bg-background/50 backdrop-blur-md sticky top-0 z-10 shrink-0">
                        <h2 className="text-lg font-semibold">Dashboard</h2>
                        <div className="flex items-center gap-4">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-primary to-accent" />
                        </div>
                    </header>
                )}

                <div className={`flex-1 min-h-0 ${location.pathname.includes('/automation/timeline') ? "w-full" : "max-w-7xl mx-auto w-full"}`}>
                    <Outlet />
                </div>
            </main>
        </div>
    )
}

export default DashboardLayout
