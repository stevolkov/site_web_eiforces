import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Circle, Inbox, Mail, RefreshCw, Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabase";

type MessageRow = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
};

type ReportRow = {
  id: string;
  category: string;
  details: string | null;
  status: string;
  created_at: string;
};

type SubscriberRow = {
  id: string;
  email: string;
  status: string;
  created_at: string;
};

type Tab = "messages" | "reports" | "subscribers";

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminMessages() {
  const [tab, setTab] = useState<Tab>("messages");
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!supabase) {
      setError("Supabase n'est pas configuré.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [m, r, s] = await Promise.all([
        supabase.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("reports").select("*").order("created_at", { ascending: false }).limit(500),
        supabase.from("newsletter_subscribers").select("*").order("created_at", { ascending: false }).limit(1000),
      ]);
      const firstError = m.error || r.error || s.error;
      if (firstError) throw new Error(firstError.message);
      setMessages((m.data ?? []) as MessageRow[]);
      setReports((r.data ?? []) as ReportRow[]);
      setSubscribers((s.data ?? []) as SubscriberRow[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const updateStatus = async (table: "contact_messages" | "reports", id: string, status: string) => {
    if (!supabase) return;
    setError(null);
    const { error: updateError } = await supabase.from(table).update({ status }).eq("id", id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    if (table === "contact_messages") {
      setMessages((prev) => prev.map((row) => (row.id === id ? { ...row, status } : row)));
    } else {
      setReports((prev) => prev.map((row) => (row.id === id ? { ...row, status } : row)));
    }
  };

  const removeRow = async (table: "contact_messages" | "reports" | "newsletter_subscribers", id: string) => {
    if (!supabase) return;
    if (!confirm("Supprimer définitivement cet élément ?")) return;
    setError(null);
    const { error: deleteError } = await supabase.from(table).delete().eq("id", id);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    if (table === "contact_messages") setMessages((prev) => prev.filter((row) => row.id !== id));
    else if (table === "reports") setReports((prev) => prev.filter((row) => row.id !== id));
    else setSubscribers((prev) => prev.filter((row) => row.id !== id));
  };

  const unreadMessages = messages.filter((m) => m.status === "new").length;
  const unreadReports = reports.filter((r) => r.status === "new").length;

  const tabs: { id: Tab; label: string; count: number; icon: any }[] = [
    { id: "messages", label: "Messages de contact", count: messages.length, icon: Mail },
    { id: "reports", label: "Signalements", count: reports.length, icon: AlertTriangle },
    { id: "subscribers", label: "Abonnés newsletter", count: subscribers.length, icon: Inbox },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-gray-800">Messages & formulaires</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {unreadMessages} message(s) non lu(s) · {unreadReports} signalement(s) non lu(s)
          </p>
        </div>
        <button
          onClick={() => { void loadAll(); }}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Actualiser
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-semibold transition ${
                tab === t.id ? "bg-blue-600 text-white shadow-sm" : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${tab === t.id ? "bg-blue-500 text-white" : "bg-gray-100 text-gray-500"}`}>
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white rounded-lg border border-gray-200 p-10 text-center text-sm text-gray-500">
          Chargement…
        </div>
      ) : tab === "messages" ? (
        <div className="space-y-3">
          {messages.length === 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-10 text-center text-sm text-gray-500">
              Aucun message de contact pour le moment.
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={`bg-white rounded-lg border p-5 shadow-sm ${m.status === "new" ? "border-blue-200" : "border-gray-200"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-gray-900">{m.subject}</h3>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                      m.status === "new" ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-500"
                    }`}>
                      {m.status === "new" ? "Nouveau" : m.status === "read" ? "Lu" : "Archivé"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {m.name} · <a href={`mailto:${m.email}`} className="text-blue-600 hover:underline">{m.email}</a> · {formatDate(m.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { void updateStatus("contact_messages", m.id, m.status === "new" ? "read" : "new"); }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                  >
                    {m.status === "new" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                    {m.status === "new" ? "Marquer lu" : "Marquer non lu"}
                  </button>
                  <button
                    onClick={() => { void removeRow("contact_messages", m.id); }}
                    className="p-2 rounded border border-red-200 text-red-600 hover:bg-red-50"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-sm text-gray-700 mt-3 whitespace-pre-wrap">{m.message}</p>
            </div>
          ))}
        </div>
      ) : tab === "reports" ? (
        <div className="space-y-3">
          {reports.length === 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-10 text-center text-sm text-gray-500">
              Aucun signalement pour le moment.
            </div>
          )}
          {reports.map((r) => (
            <div key={r.id} className={`bg-white rounded-lg border p-5 shadow-sm ${r.status === "new" ? "border-amber-200" : "border-gray-200"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    <h3 className="font-bold text-gray-900">{r.category}</h3>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                      r.status === "new" ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-500"
                    }`}>
                      {r.status === "new" ? "Nouveau" : r.status === "read" ? "Lu" : "Archivé"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">{formatDate(r.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { void updateStatus("reports", r.id, r.status === "new" ? "read" : "new"); }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                  >
                    {r.status === "new" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                    {r.status === "new" ? "Marquer lu" : "Marquer non lu"}
                  </button>
                  <button
                    onClick={() => { void removeRow("reports", r.id); }}
                    className="p-2 rounded border border-red-200 text-red-600 hover:bg-red-50"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {r.details && <p className="text-sm text-gray-700 mt-3 whitespace-pre-wrap">{r.details}</p>}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
          {subscribers.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-500">Aucun abonné pour le moment.</div>
          ) : (
            <div className="divide-y divide-gray-100">
              {subscribers.map((s) => (
                <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-gray-800">{s.email}</div>
                    <div className="text-xs text-gray-500">{formatDate(s.created_at)} · {s.status === "subscribed" ? "Abonné" : "Désabonné"}</div>
                  </div>
                  <button
                    onClick={() => { void removeRow("newsletter_subscribers", s.id); }}
                    className="p-2 rounded border border-red-200 text-red-600 hover:bg-red-50"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
