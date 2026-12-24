import { useCallback, useEffect, useState, type ComponentType } from "react";
import {
  Activity,
  ArrowUpRight,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  Inbox,
  Mail,
  RefreshCw,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { Alert, Button, EmptyState, Skeleton } from "./ui";
import { formatDateTime } from "./editor";

type ActivityRow = {
  id: number;
  action: string;
  target: string;
  created_at: string;
};

type DashboardData = {
  contentItems: number;
  mediaFiles: number;
  messagesTotal: number;
  messagesUnread: number;
  subscribers: number;
  activity: ActivityRow[];
};

const EMPTY: DashboardData = {
  contentItems: 0,
  mediaFiles: 0,
  messagesTotal: 0,
  messagesUnread: 0,
  subscribers: 0,
  activity: [],
};

function formatActionLabel(action: string): string {
  const raw = (action || "").trim();
  const normalised = raw.toLowerCase();
  if (!normalised) return "Action enregistrée";
  if (normalised.includes("update") || normalised.includes("modif")) return "Mise à jour";
  if (normalised.includes("insert") || normalised.includes("create") || normalised.includes("ajout")) return "Ajout";
  if (normalised.includes("delete") || normalised.includes("remove") || normalised.includes("suppr")) return "Suppression";
  if (normalised.includes("login") || normalised.includes("connexion")) return "Connexion";
  if (normalised.includes("reset") || normalised.includes("réinit")) return "Réinitialisation";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export default function AdminDashboard() {
  const [data, setData] = useState<DashboardData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      setError("La connexion aux données n'est pas configurée : les statistiques ne peuvent pas être chargées.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [contentRes, messagesRes, subscribersRes, mediaRes, activityRes] = await Promise.all([
        supabase.from("site_content").select("key,data"),
        supabase.from("contact_messages").select("id,status"),
        supabase.from("newsletter_subscribers").select("id,status"),
        supabase.from("media_assets").select("id,status"),
        supabase
          .from("activity_log")
          .select("id,action,target,created_at")
          .order("created_at", { ascending: false })
          .limit(5),
      ]);

      const firstError =
        contentRes.error || messagesRes.error || subscribersRes.error || mediaRes.error || activityRes.error;
      if (firstError) throw new Error(firstError.message);

      const contentRows = (contentRes.data ?? []) as { key: string; data: unknown }[];
      const contentItems = contentRows.reduce((total, row) => {
        if (Array.isArray(row.data)) return total + row.data.length;
        if (row.data && typeof row.data === "object") return total + 1;
        return total;
      }, 0);
      const mediaAssets = (mediaRes.data ?? []) as { id: string; status: string }[];
      const mediaFiles = mediaAssets.filter((asset) => asset.status === "active").length;
      const messages = (messagesRes.data ?? []) as { id: string; status: string }[];
      const subscribers = (subscribersRes.data ?? []) as { id: string; status: string }[];

      setData({
        contentItems,
        mediaFiles,
        messagesTotal: messages.length,
        messagesUnread: messages.filter((message) => message.status === "new").length,
        subscribers: subscribers.filter((subscriber) => subscriber.status === "subscribed").length,
        activity: (activityRes.data ?? []) as ActivityRow[],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Le tableau de bord n'a pas pu être chargé.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const unavailable = Boolean(error) && !loading;
  const display = (value: number) => (unavailable ? "—" : String(value));

  const statCells: {
    title: string;
    icon: ComponentType<{ className?: string }>;
    value: string;
    detail: string;
    link: string;
  }[] = [
    {
      title: "Contenus publiés",
      icon: FileText,
      value: display(data.contentItems),
      detail: "éléments publiés sur le site",
      link: "/admin/contenu",
    },
    {
      title: "Fichiers médias",
      icon: ImageIcon,
      value: display(data.mediaFiles),
      detail: "fichiers dans la médiathèque",
      link: "/admin/medias",
    },
    {
      title: "Demandes de contact",
      icon: Inbox,
      value: display(data.messagesTotal),
      detail: unavailable
        ? "statistiques indisponibles"
        : data.messagesUnread > 0
          ? `${data.messagesUnread} non lue${data.messagesUnread > 1 ? "s" : ""}`
          : "aucune demande non lue",
      link: "/admin/messages",
    },
    {
      title: "Abonnés à la lettre",
      icon: Mail,
      value: display(data.subscribers),
      detail: "abonnés actifs",
      link: "/admin/messages?onglet=abonnes",
    },
  ];

  const shortcuts: {
    label: string;
    detail: string;
    to: string;
    icon: ComponentType<{ className?: string }>;
  }[] = [
    {
      label: "Modifier les contenus",
      detail: "Textes, actualités, formations, documents",
      to: "/admin/contenu",
      icon: FileText,
    },
    {
      label: "Gérer la médiathèque",
      detail: "Téléverser et organiser les fichiers",
      to: "/admin/medias",
      icon: ImageIcon,
    },
    {
      label: "Lire les demandes",
      detail: unavailable
        ? "Messages de contact et signalements"
        : `${data.messagesTotal} message${data.messagesTotal > 1 ? "s" : ""} · ${data.messagesUnread} non lu${data.messagesUnread > 1 ? "s" : ""}`,
      to: "/admin/messages",
      icon: Inbox,
    },
    {
      label: "Voir les abonnés",
      detail: "Lettre d'information du site",
      to: "/admin/messages?onglet=abonnes",
      icon: Users,
    },
  ];

  return (
    <div className="space-y-5">
      {error && (
        <Alert variant="warning">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Impossible d'actualiser les statistiques. {error}
            </span>
            <Button
              size="sm"
              variant="secondary"
              icon={<RefreshCw />}
              loading={loading}
              onClick={() => {
                void load();
              }}
              className="self-start sm:self-auto"
            >
              Réessayer
            </Button>
          </div>
        </Alert>
      )}

      <section aria-label="Chiffres clés" className="adm-panel overflow-hidden">
        <div className="grid grid-cols-1 gap-px bg-[#eef0f4] sm:grid-cols-2 xl:grid-cols-4">
          {statCells.map((cell) => {
            const Icon = cell.icon;
            return (
              <Link
                key={cell.title}
                to={cell.link}
                className="group relative flex flex-col bg-white p-4 transition-colors hover:bg-[#fafbfc] sm:p-5"
              >
                <div className="flex items-center gap-2.5 pr-6">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#f1f4fa] text-[#1739aa]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-[13px] font-medium text-ink-600">{cell.title}</span>
                </div>
                <ArrowUpRight
                  className="absolute right-4 top-4 h-4 w-4 text-ink-300 transition-colors group-hover:text-[#1739aa]"
                  aria-hidden="true"
                />
                {loading ? (
                  <>
                    <Skeleton className="mt-4 h-8 w-16" />
                    <Skeleton className="mt-2 h-3 w-36" />
                  </>
                ) : (
                  <>
                    <p className="mt-3 text-[28px] font-semibold leading-none tabular-nums tracking-[-0.02em] text-ink-900">
                      {cell.value}
                    </p>
                    <p className="mt-2 text-[12px] text-ink-500">{cell.detail}</p>
                  </>
                )}
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="adm-panel overflow-hidden" aria-labelledby="dashboard-activity-title">
          <div className="flex items-center justify-between gap-3 border-b border-[#e5e8ee] px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2.5">
              <Activity className="h-4 w-4 text-[#1739aa]" aria-hidden="true" />
              <div>
                <h2 id="dashboard-activity-title" className="text-[16px] font-semibold tracking-[-0.01em] text-ink-900">
                  Activité récente
                </h2>
                <p className="text-[12px] text-ink-500">Les cinq dernières actions enregistrées.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void load();
              }}
              disabled={loading}
              className="adm-icon-btn"
              aria-label="Actualiser le tableau de bord"
              title="Actualiser"
            >
              <RefreshCw className={loading ? "adm-spin" : ""} />
            </button>
          </div>

          {loading && data.activity.length === 0 ? (
            <ul className="divide-y divide-[#eef0f4]">
              {[0, 1, 2, 3].map((index) => (
                <li key={index} className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-36" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                  <Skeleton className="h-3 w-24" />
                </li>
              ))}
            </ul>
          ) : data.activity.length === 0 ? (
            <EmptyState
              compact
              icon={Activity}
              title="Aucune activité récente"
              description={
                error
                  ? "Le journal d'activité n'a pas pu être chargé."
                  : "Les actions réalisées dans l'administration apparaîtront ici."
              }
            />
          ) : (
            <ul className="divide-y divide-[#eef0f4]">
              {data.activity.map((item) => (
                <li key={item.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-5">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-ink-800">{formatActionLabel(item.action)}</p>
                    {item.target && <p className="mt-0.5 break-words text-[12.5px] text-ink-500">{item.target}</p>}
                  </div>
                  <time className="shrink-0 text-[12px] text-ink-400 sm:pt-0.5" dateTime={item.created_at}>
                    {formatDateTime(item.created_at)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="adm-panel overflow-hidden" aria-labelledby="dashboard-shortcuts-title">
          <div className="border-b border-[#e5e8ee] px-4 py-3.5 sm:px-5">
            <h2 id="dashboard-shortcuts-title" className="text-[16px] font-semibold tracking-[-0.01em] text-ink-900">
              Raccourcis
            </h2>
            <p className="text-[12px] text-ink-500">Accès direct aux tâches courantes.</p>
          </div>
          <ul className="divide-y divide-[#eef0f4]">
            {shortcuts.map((shortcut) => {
              const Icon = shortcut.icon;
              return (
                <li key={shortcut.label}>
                  <Link
                    to={shortcut.to}
                    className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[#fafbfc] sm:px-5"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#e5e8ee] bg-[#fafbfc] text-[#525a74] transition-colors group-hover:border-[#cfdefd] group-hover:bg-[#eef4ff] group-hover:text-[#1739aa]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-medium text-ink-800">{shortcut.label}</span>
                      <span className="mt-0.5 block truncate text-[12px] text-ink-500">{shortcut.detail}</span>
                    </span>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-ink-300 transition-colors group-hover:text-ink-600"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
