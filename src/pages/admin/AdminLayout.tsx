import { useEffect, useState } from "react";
import { Outlet, Navigate, Link, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Image as ImageIcon, FileText, ShieldAlert, Users, LayoutDashboard, Inbox, RefreshCw } from "lucide-react";
import {
  getCurrentAdmin,
  onAdminAuthChange,
  signOutAdmin,
  type AdminProfile,
} from "../../security/auth";
import { loadAllContent, useContentStatus } from "../../content/store";

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [checking, setChecking] = useState(true);
  const contentStatus = useContentStatus();

  useEffect(() => {
    let active = true;
    void getCurrentAdmin().then((current) => {
      if (!active) return;
      setProfile(current);
      setChecking(false);
    });
    const unsubscribe = onAdminAuthChange((next) => {
      if (!active) return;
      setProfile(next);
      setChecking(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (profile) void loadAllContent();
  }, [profile]);

  const handleLogout = async () => {
    await signOutAdmin();
    setProfile(null);
    navigate("/admin/login", { replace: true });
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-gray-50 grid place-items-center text-sm text-gray-500">
        Vérification de la session…
      </div>
    );
  }

  const isLoginPage = location.pathname === "/admin/login";

  if (!profile && !isLoginPage) {
    return <Navigate to="/admin/login" replace />;
  }

  if (profile && isLoginPage) {
    return <Navigate to="/admin" replace />;
  }

  if (isLoginPage) {
    return <Outlet />;
  }

  if (!profile) {
    return null;
  }

  if (!contentStatus.ready && !contentStatus.error) {
    return (
      <div className="min-h-screen bg-gray-50 grid place-items-center">
        <div className="text-center text-sm text-gray-500">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-3 text-blue-600" />
          Chargement du contenu depuis Supabase…
        </div>
      </div>
    );
  }

  if (contentStatus.error && !contentStatus.ready) {
    return (
      <div className="min-h-screen bg-gray-50 grid place-items-center p-4">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-xl p-6 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-red-500 mx-auto" />
          <div>
            <h1 className="font-bold text-gray-900">Impossible de charger le contenu</h1>
            <p className="text-sm text-gray-500 mt-1 break-words">{contentStatus.error}</p>
          </div>
          <div className="flex justify-center gap-3">
            <button
              onClick={() => { void loadAllContent(true); }}
              className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition"
            >
              Réessayer
            </button>
            <button
              onClick={() => { void handleLogout(); }}
              className="px-4 py-2 rounded-md border border-gray-300 text-gray-700 text-sm font-semibold hover:bg-gray-50 transition"
            >
              Déconnexion
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    { name: "Tableau de bord", path: "/admin", icon: LayoutDashboard },
    { name: "Contenus & Textes", path: "/admin/contenu", icon: FileText },
    { name: "Médiathèque", path: "/admin/medias", icon: ImageIcon },
    { name: "Messages & formulaires", path: "/admin/messages", icon: Inbox },
    ...(profile.role === "admin" ? [{ name: "Utilisateurs", path: "/admin/utilisateurs", icon: Users }] : []),
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-gray-900 text-white shrink-0 md:min-h-screen border-r border-gray-800 flex flex-col">
        <div className="p-5 border-b border-gray-800">
          <Link to="/" className="flex items-center gap-2 mb-2" target="_blank" rel="noopener noreferrer" title="Voir le site public">
            <ShieldAlert className="w-6 h-6 text-blue-500" />
            <span className="font-display font-bold text-lg">EIFORCES Admin</span>
          </Link>
          <div className="text-[10px] text-gray-500 uppercase tracking-widest font-mono">Portail Community Manager</div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.name}
                to={item.path}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                  isActive ? "bg-blue-600 text-white" : "text-gray-400 hover:text-white hover:bg-gray-800"
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-gray-800">
          <button
            onClick={() => { void handleLogout(); }}
            className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800 transition-colors w-full text-left"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-x-hidden">
        <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-800 font-display">
            {navItems.find((i) => i.path === location.pathname)?.name || "Administration"}
          </h1>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-semibold text-gray-700">{profile.email || profile.username || "Administrateur"}</div>
              <div className="text-[10px] uppercase tracking-wider text-gray-400">{profile.role === "admin" ? "Administrateur" : "Éditeur"}</div>
            </div>
            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs uppercase">
              {(profile.username || profile.email || "CM").slice(0, 2)}
            </div>
          </div>
        </header>
        <div className="p-6">
          {contentStatus.lastSaveError && (
            <div role="alert" className="mb-4 rounded-md bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">
              {contentStatus.lastSaveError}
            </div>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  );
}
