import { useCallback, useEffect, useState } from "react";
import { FileText, Image as ImageIcon, Inbox, Mail, Activity, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";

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

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function AdminDashboard() {
  const [data, setData] = useState<DashboardData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      setError("Supabase n'est pas configuré : les statistiques réelles sont indisponibles.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [contentRes, messagesRes, subscribersRes, activityRes] = await Promise.all([
        supabase.from("site_content").select("key,data"),
        supabase.from("contact_messages").select("id,status"),
        supabase.from("newsletter_subscribers").select("id,status"),
        supabase.from("activity_log").select("id,action,target,created_at").order("created_at", { ascending: false }).limit(5),
      ]);

      const firstError = contentRes.error || messagesRes.error || subscribersRes.error || activityRes.error;
      if (firstError) throw new Error(firstError.message);

      const contentRows = (contentRes.data ?? []) as { key: string; data: unknown }[];
      const contentItems = contentRows.reduce((total, row) => {
        if (Array.isArray(row.data)) return total + row.data.length;
        if (row.data && typeof row.data === "object") return total + 1;
        return total;
      }, 0);
      const mediaRow = contentRows.find((row) => row.key === "media");
      const mediaFiles = Array.isArray(mediaRow?.data) ? mediaRow.data.length : 0;
      const messages = (messagesRes.data ?? []) as { id: string; status: string }[];
      const subscribers = (subscribersRes.data ?? []) as { id: string; status: string }[];

      setData({
        contentItems,
        mediaFiles,
        messagesTotal: messages.length,
        messagesUnread: messages.filter((m) => m.status === "new").length,
        subscribers: subscribers.filter((s) => s.status === "subscribed").length,
        activity: (activityRes.data ?? []) as ActivityRow[],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement du tableau de bord.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-sm px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span>{error}</span>
          <button
            onClick={() => { void load(); }}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-amber-300 text-xs font-semibold hover:bg-amber-100"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Réessayer
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Contenus & Textes" icon={FileText} value={String(data.contentItems)} change="Éléments publiés dans Supabase" link="/admin/contenu" />
        <StatCard title="Fichiers Médias" icon={ImageIcon} value={String(data.mediaFiles)} change="Métadonnées de la médiathèque" link="/admin/medias" />
        <StatCard title="Demandes contact" icon={Inbox} value={String(data.messagesTotal)} change={`${data.messagesUnread} non lue(s)`} link="/admin/messages" />
        <StatCard title="Abonnés newsletter" icon={Mail} value={String(data.subscribers)} change="Abonnés actifs" link="/admin/messages" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mt-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5">
          <h2 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600" /> Activité récente
          </h2>
          {loading ? (
            <p className="text-sm text-gray-500">Chargement…</p>
          ) : data.activity.length === 0 ? (
            <p className="text-sm text-gray-500">Aucune activité enregistrée pour le moment.</p>
          ) : (
            <div className="space-y-4">
              {data.activity.map((item) => (
                <ActivityItem key={item.id} action={item.action} target={item.target} time={formatWhen(item.created_at)} />
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5">
          <h2 className="font-bold text-gray-800 mb-4">Actions rapides</h2>
          <div className="grid grid-cols-2 gap-3">
            <Link to="/admin/contenu" className="p-4 rounded-lg border border-gray-100 bg-gray-50 hover:bg-blue-50 hover:border-blue-200 transition text-center group">
              <FileText className="w-6 h-6 mx-auto mb-2 text-gray-400 group-hover:text-blue-600 transition-colors" />
              <span className="text-sm font-medium text-gray-700">Modifier un contenu</span>
            </Link>
            <Link to="/admin/medias" className="p-4 rounded-lg border border-gray-100 bg-gray-50 hover:bg-blue-50 hover:border-blue-200 transition text-center group">
              <ImageIcon className="w-6 h-6 mx-auto mb-2 text-gray-400 group-hover:text-blue-600 transition-colors" />
              <span className="text-sm font-medium text-gray-700">Téléverser un média</span>
            </Link>
            <Link to="/admin/messages" className="p-4 rounded-lg border border-gray-100 bg-gray-50 hover:bg-blue-50 hover:border-blue-200 transition text-center group">
              <Inbox className="w-6 h-6 mx-auto mb-2 text-gray-400 group-hover:text-blue-600 transition-colors" />
              <span className="text-sm font-medium text-gray-700">Lire les demandes</span>
            </Link>
            <Link to="/admin/messages" className="p-4 rounded-lg border border-gray-100 bg-gray-50 hover:bg-blue-50 hover:border-blue-200 transition text-center group">
              <Mail className="w-6 h-6 mx-auto mb-2 text-gray-400 group-hover:text-blue-600 transition-colors" />
              <span className="text-sm font-medium text-gray-700">Voir les abonnés</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, icon: Icon, value, change, link }: { title: string; icon: any; value: string; change: string; link: string }) {
  return (
    <Link to={link} className="bg-white rounded-lg p-5 shadow-sm border border-gray-200 hover:border-blue-300 transition block">
      <div className="flex justify-between items-start">
        <div>
          <p className="text-sm font-medium text-gray-500 mb-1">{title}</p>
          <h3 className="text-2xl font-bold text-gray-900">{value}</h3>
        </div>
        <div className="p-2 rounded-md bg-blue-50 text-blue-600">
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <p className="text-xs text-gray-500 mt-4">{change}</p>
    </Link>
  );
}

function ActivityItem({ action, target, time }: { action: string; target: string; time: string }) {
  return (
    <div className="flex justify-between items-center pb-4 border-b border-gray-100 last:border-0 last:pb-0 gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-800">{action}</p>
        <p className="text-xs text-gray-500 truncate">{target}</p>
      </div>
      <span className="text-xs text-gray-400 shrink-0">{time}</span>
    </div>
  );
}
