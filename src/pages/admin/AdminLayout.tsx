import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Outlet, Navigate, Link, useLocation, useNavigate } from "react-router-dom";
import {
  ExternalLink,
  FileText,
  History,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import {
  getCurrentAdmin,
  onAdminAuthChange,
  monitorStaffSession,
  signOutAdmin,
  type AdminProfile,
} from "../../security/auth";
import {
  clearSaveError,
  loadAllContent,
  loadContentRevisions,
  useContentStatus,
  type ContentRevision,
} from "../../content/store";
import { Alert, Button, ConfirmDialog, Modal, Spinner } from "./ui";
import { AdminChromeContext, formatDateTime } from "./editor";

const CONTENT_LABELS: Record<string, string> = {
  news: "Actualités",
  publications: "Publications",
  formations: "Formations",
  concours: "Concours",
  stats: "Chiffres clés",
  vigie: "Bulletin VIGIE",
  notes: "Notes d'éclairage",
  missions: "Missions",
  cooperation: "Coopération",
  infra: "Infrastructures",
  texts: "Textes éditoriaux",
  partners: "Partenaires",
  documents: "Documents",
  timeline: "Chronologie",
  formations_fondamental: "Enseignement fondamental",
  formations_thematique: "Enseignement thématique",
  home_gallery: "Galerie d'accueil",
  home_videos: "Vidéos d'accueil",
  home_pillars: "Piliers d'action",
  org_board: "Conseil d'administration",
};

const PAGE_META: Record<string, { title: string; description: string }> = {
  "/admin": {
    title: "Tableau de bord",
    description: "Vue d'ensemble des contenus, des messages et de l'activité récente.",
  },
  "/admin/contenu": {
    title: "Contenus du site",
    description: "Modifiez les textes et les contenus publiés sur le site public.",
  },
  "/admin/medias": {
    title: "Médiathèque",
    description: "Gérez les fichiers du site et choisissez ceux qui apparaissent dans la galerie publique.",
  },
  "/admin/messages": {
    title: "Messages & formulaires",
    description: "Consultez les demandes de contact, les signalements et les abonnés à la lettre d'information.",
  },
  "/admin/utilisateurs": {
    title: "Utilisateurs & rôles",
    description: "Attribuez un rôle aux comptes autorisés à accéder à l'administration.",
  },
};

type GuardIntent = { kind: "navigate"; path: string } | { kind: "logout" };

function getInitials(profile: AdminProfile): string {
  const base = (profile.username || profile.email || "AD").replace(/[^A-Za-zÀ-ÿ0-9]+/g, " ").trim();
  if (!base) return "AD";
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function FullScreenLoader({ label }: { label: string }) {
  return (
    <div
      className="adm-scope flex min-h-screen items-center justify-center bg-[#f6f7f9] px-4"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#e5e8ee] bg-white p-1.5 shadow-sm">
          <img src="/logo.png" alt="" className="h-full w-full object-contain" />
        </div>
        <div className="flex items-center gap-2 text-[13px] text-ink-600">
          <Spinner className="h-4 w-4 text-[#1739aa]" />
          <span>{label}</span>
        </div>
      </div>
    </div>
  );
}

function SidebarContent({
  profile,
  pathname,
  onNavigate,
  onLogout,
  hideHome,
  onClose,
}: {
  profile: AdminProfile;
  pathname: string;
  onNavigate: (event: ReactMouseEvent<HTMLAnchorElement>, path: string) => void;
  onLogout: () => void;
  hideHome: boolean;
  onClose?: () => void;
}) {
  const navItems = [
    { name: "Tableau de bord", path: "/admin", icon: LayoutDashboard },
    { name: "Contenus du site", path: "/admin/contenu", icon: FileText },
    { name: "Médiathèque", path: "/admin/medias", icon: ImageIcon },
    { name: "Messages & formulaires", path: "/admin/messages", icon: Inbox },
    ...(profile.role === "admin"
      ? [{ name: "Utilisateurs & rôles", path: "/admin/utilisateurs", icon: Users }]
      : []),
  ];

  return (
    <>
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/[0.07] px-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white p-1">
          <img src="/logo.png" alt="" className="h-full w-full object-contain" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-semibold leading-tight tracking-[-0.01em] text-white">EIFORCES</div>
          <div className="mt-0.5 text-[12px] leading-tight text-ink-400">Administration du site</div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-300 transition-colors hover:bg-white/[0.06] hover:text-white"
            aria-label="Fermer le menu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav aria-label="Navigation de l'administration" className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-[12px] font-medium text-ink-400">Gestion</p>
        <ul className="space-y-0.5">
          {navItems.map((item) => {
            const active =
              item.path === "/admin"
                ? pathname === "/admin"
                : pathname === item.path || pathname.startsWith(`${item.path}/`);
            return (
              <li key={item.path}>
                <Link
                  to={item.path}
                  aria-current={active ? "page" : undefined}
                  onClick={(event) => onNavigate(event, item.path)}
                  className={`group flex items-center gap-3 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors ${
                    active
                      ? "bg-white/[0.09] text-white"
                      : "text-ink-300 hover:bg-white/[0.05] hover:text-white"
                  }`}
                >
                  <item.icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-[#a7bdff]" : "text-ink-400 group-hover:text-ink-200"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="shrink-0 border-t border-white/[0.07] p-3">
        <div className="flex items-center gap-3 px-2 py-2">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-[12px] font-semibold text-white"
            aria-hidden="true"
          >
            {getInitials(profile)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-white">
              {profile.username || profile.email || "Administrateur"}
            </p>
            <p className="truncate text-[12px] text-ink-400">
              {profile.role === "admin" ? "Administrateur" : "Éditeur"}
              {profile.username && profile.email ? ` · ${profile.email}` : ""}
            </p>
          </div>
        </div>
        <div className="mt-1 flex items-center gap-1">
          {!hideHome && <Link
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2.5 py-2 text-[12.5px] font-medium text-ink-300 transition-colors hover:bg-white/[0.05] hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Voir le site public</span>
          </Link>}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-300 transition-colors hover:bg-white/[0.05] hover:text-white"
            aria-label="Se déconnecter"
            title="Se déconnecter"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );
}

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [checking, setChecking] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [guardIntent, setGuardIntent] = useState<GuardIntent | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [revisions, setRevisions] = useState<ContentRevision[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const contentStatus = useContentStatus();
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const chromeValue = useMemo(() => ({ setDirty, setPreview }), []);

  const openHistory = async () => {
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const rows = await loadContentRevisions(40);
      setRevisions(rows);
    } catch {
      setHistoryError("Impossible de charger l'historique des modifications. Vérifiez votre connexion puis réessayez.");
      setRevisions([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (profile) return monitorStaffSession(profile.id, () => setProfile(null));
  }, [profile]);

  const pathname = location.pathname.replace(/\/+$/, "") || "/";

  useEffect(() => {
    let active = true, changed = false;
    void getCurrentAdmin().then((current) => {
      if (!active || changed) return;
      setProfile(current);
      setChecking(false);
    });
    const unsubscribe = onAdminAuthChange((next) => {
      if (!active) return;
      changed = true;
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

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const drawer = mobileDrawerRef.current;
    const getFocusable = () =>
      drawer
        ? Array.from(drawer.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'))
        : [];

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = getFocusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const focusTimer = window.setTimeout(() => getFocusable()[0]?.focus(), 20);
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  const handleLogout = async () => {
    try { await signOutAdmin(); }
    finally {
      setProfile(null);
      setDirty(false);
      navigate("/admin/login", { replace: true });
    }
  };

  const requestLogout = () => {
    if (dirty) setGuardIntent({ kind: "logout" });
    else void handleLogout();
  };

  const handleNavigate = (event: ReactMouseEvent<HTMLAnchorElement>, path: string) => {
    setMobileOpen(false);
    if (dirty && pathname !== path) {
      event.preventDefault();
      setGuardIntent({ kind: "navigate", path });
    }
  };

  const confirmGuard = () => {
    const intent = guardIntent;
    if (!intent) return;
    setGuardIntent(null);
    setDirty(false);
    if (intent.kind === "navigate") navigate(intent.path);
    else void handleLogout();
  };

  if (checking) {
    return <FullScreenLoader label="Vérification de la session…" />;
  }

  const isLoginPage = pathname === "/admin/login";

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

  if (pathname.toLowerCase() === "/admin/utilisateurs" && profile.role !== "admin") {
    return <Navigate to="/admin" replace />;
  }

  if (!contentStatus.ready && !contentStatus.error) {
    return <FullScreenLoader label="Chargement des contenus du site…" />;
  }

  if (contentStatus.error && !contentStatus.ready) {
    return (
      <div className="adm-scope flex min-h-screen items-center justify-center bg-[#f6f7f9] px-4 py-10">
        <div className="adm-panel w-full max-w-md p-6 text-center">
          <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-[#fef2f2] text-[#b91c1c]">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-ink-900">
            Impossible de charger les contenus
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
            La connexion aux données a échoué. Vérifiez votre connexion réseau, puis réessayez.
          </p>
          {contentStatus.error && (
            <p className="mt-3 break-words rounded-md border border-[#e5e8ee] bg-[#f6f7f9] px-3 py-2 text-left text-[12px] text-ink-600">
              {contentStatus.error}
            </p>
          )}
          <div className="mt-5 flex flex-col-reverse justify-center gap-2 sm:flex-row">
            <Button variant="secondary" icon={<LogOut />} onClick={() => { void handleLogout(); }}>
              Se déconnecter
            </Button>
            <Button variant="primary" icon={<RefreshCw />} onClick={() => { void loadAllContent(true); }}>
              Réessayer
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const meta = PAGE_META[pathname] ?? { title: "Administration", description: "" };

  return (
    <AdminChromeContext.Provider value={chromeValue}>
      <div className="adm-scope min-h-screen bg-[#f6f7f9]">
        {/* Barre latérale fixe (bureau) */}
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-white/[0.06] bg-[#101423] lg:w-64 md:flex">
          <SidebarContent
            profile={profile}
            pathname={pathname}
            onNavigate={handleNavigate}
            hideHome={pathname === "/admin/contenu" && preview === "/"}
            onLogout={requestLogout}
          />
        </aside>

        {/* Tiroir de navigation (mobile et tablette) */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <div
              className="adm-fade-in absolute inset-0 bg-[#0d0f18]/55"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={mobileDrawerRef}
              id="admin-mobile-nav"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation de l'administration"
              className="adm-fade-in absolute inset-y-0 left-0 flex w-72 max-w-[86vw] flex-col bg-[#101423] shadow-xl"
            >
              <SidebarContent
                profile={profile}
                pathname={pathname}
                onNavigate={handleNavigate}
                hideHome={pathname === "/admin/contenu" && preview === "/"}
                onLogout={requestLogout}
                onClose={() => setMobileOpen(false)}
              />
            </div>
          </div>
        )}

        <div className="flex min-h-screen min-w-0 flex-col md:pl-60 lg:pl-64">
          <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-[#e5e8ee] bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="adm-icon-btn adm-menu-toggle -ml-1.5"
              aria-label="Ouvrir le menu de navigation"
              aria-expanded={mobileOpen}
              aria-controls="admin-mobile-nav"
            >
              <Menu />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[22px] font-semibold leading-[1.15] tracking-[-0.015em] text-ink-900">
                {meta.title}
              </h1>
              {meta.description && (
                <p className="mt-0.5 hidden truncate text-[12.5px] leading-tight text-ink-500 sm:block">
                  {meta.description}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {dirty && pathname !== "/admin/contenu" && (
                <span className="hidden items-center gap-2 rounded-md border border-[#fde68a] bg-[#fffbeb] px-2.5 py-1 text-[12px] font-medium text-[#92400e] lg:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#d97706]" aria-hidden="true" />
                  Modifications non enregistrées
                </span>
              )}
              {pathname === "/admin/medias" ? (
                <Link
                  to="/mediatheque"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="adm-btn adm-btn-secondary adm-btn-sm"
                  aria-label="Voir la galerie publique"
                >
                  <ExternalLink aria-hidden="true" />
                  <span className="hidden min-[365px]:inline">Voir la galerie</span>
                </Link>
              ) : (
                <button
                  type="button"
                  className="adm-btn adm-btn-secondary adm-btn-sm"
                  aria-label="Historique des modifications"
                  onClick={() => { void openHistory(); }}
                >
                  <History aria-hidden="true" />
                  <span className="hidden sm:inline">Historique</span>
                </button>
              )}
            </div>
          </header>

          <main className="min-w-0 flex-1">
            <div className="mx-auto w-full max-w-[1480px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
              {contentStatus.lastSaveError && (
                <Alert variant="error" className="mb-5" onDismiss={clearSaveError}>
                  {contentStatus.lastSaveError}
                </Alert>
              )}
              <Outlet context={profile} />
            </div>
          </main>
        </div>

        <Modal
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          title="Historique des modifications"
          description="Dernières modifications enregistrées sur le site et leur auteur."
          size="lg"
          footer={
            <Button variant="secondary" onClick={() => setHistoryOpen(false)}>
              Fermer
            </Button>
          }
        >
          {historyLoading ? (
            <div className="flex items-center gap-2 py-6 text-[13px] text-ink-500" role="status">
              <Spinner className="h-4 w-4 text-[#1739aa]" /> Chargement de l'historique…
            </div>
          ) : historyError ? (
            <Alert variant="error">{historyError}</Alert>
          ) : revisions.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-ink-500">
              Aucune modification enregistrée pour le moment.
            </p>
          ) : (
            <ul className="adm-history-list max-h-[60vh] divide-y divide-[#eef1f5] overflow-y-auto">
              {revisions.map((revision) => (
                <li key={revision.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-ink-900">
                      {CONTENT_LABELS[revision.content_key] || revision.content_key}
                    </p>
                    <p className="mt-0.5 text-[12px] text-ink-500">
                      {revision.author_name || revision.author_email || "Auteur non renseigné"}
                      {revision.author_name && revision.author_email ? ` · ${revision.author_email}` : ""}
                    </p>
                  </div>
                  <time className="shrink-0 text-[12px] text-ink-500" dateTime={revision.created_at}>
                    {formatDateTime(revision.created_at)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Modal>

        <ConfirmDialog
          open={guardIntent !== null}
          title="Modifications non enregistrées"
          description="Les modifications de la page en cours n'ont pas été enregistrées. Si vous quittez maintenant, elles seront définitivement perdues."
          confirmLabel="Quitter sans enregistrer"
          cancelLabel="Rester sur la page"
          tone="danger"
          onConfirm={confirmGuard}
          onCancel={() => setGuardIntent(null)}
        />
      </div>
    </AdminChromeContext.Provider>
  );
}
