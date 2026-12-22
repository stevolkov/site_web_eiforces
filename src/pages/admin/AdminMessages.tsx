import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Circle, Inbox, Mail, RefreshCw, Search, Trash2 } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import {
  Alert,
  Button,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  UnderlineTabs,
  formatDateTime,
} from "./ui";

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
type DeleteTarget = { table: "contact_messages" | "reports" | "newsletter_subscribers"; id: string; label: string };

export default function AdminMessages() {
  const [params, setParams] = useSearchParams();
  const initialTab = params.get("onglet") === "abonnes" ? "subscribers" : params.get("onglet") === "signalements" ? "reports" : "messages";
  const [tab, setTab] = useState<Tab>(initialTab);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!supabase) {
      setError("La connexion aux données n'est pas configurée.");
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

  const changeTab = (next: Tab) => {
    setTab(next);
    setQuery("");
    const nextParams = new URLSearchParams(params);
    if (next === "subscribers") nextParams.set("onglet", "abonnes");
    else if (next === "reports") nextParams.set("onglet", "signalements");
    else nextParams.delete("onglet");
    setParams(nextParams, { replace: true });
  };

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

  const removeRow = async () => {
    if (!pendingDelete || !supabase || deleting) return;
    setDeleting(true);
    setError(null);
    const { error: deleteError } = await supabase.from(pendingDelete.table).delete().eq("id", pendingDelete.id);
    if (deleteError) {
      setError(deleteError.message);
      setDeleting(false);
      return;
    }
    if (pendingDelete.table === "contact_messages") {
      setMessages((prev) => prev.filter((row) => row.id !== pendingDelete.id));
    } else if (pendingDelete.table === "reports") {
      setReports((prev) => prev.filter((row) => row.id !== pendingDelete.id));
    } else {
      setSubscribers((prev) => prev.filter((row) => row.id !== pendingDelete.id));
    }
    setPendingDelete(null);
    setDeleting(false);
  };

  const unreadMessages = messages.filter((item) => item.status === "new").length;
  const unreadReports = reports.filter((item) => item.status === "new").length;
  const search = query.trim().toLowerCase();

  const filteredMessages = useMemo(
    () =>
      messages.filter((item) =>
        `${item.subject} ${item.name} ${item.email} ${item.message}`.toLowerCase().includes(search),
      ),
    [messages, search],
  );
  const filteredReports = useMemo(
    () =>
      reports.filter((item) => `${item.category} ${item.details || ""}`.toLowerCase().includes(search)),
    [reports, search],
  );
  const filteredSubscribers = useMemo(
    () => subscribers.filter((item) => item.email.toLowerCase().includes(search)),
    [search, subscribers],
  );

  const tabs = [
    { id: "messages" as const, label: "Messages", count: messages.length, icon: Mail },
    { id: "reports" as const, label: "Signalements", count: reports.length, icon: AlertTriangle },
    { id: "subscribers" as const, label: "Abonnés", count: subscribers.length, icon: Inbox },
  ];

  return (
    <div className="space-y-5">
      {error && (
        <Alert variant="error" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <section className="adm-panel overflow-hidden" aria-label="Messages et formulaires">
        <div className="flex flex-col gap-3 border-b border-[#e5e8ee] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <p className="text-[13.5px] font-medium text-ink-900">
              {unreadMessages} message{unreadMessages > 1 ? "s" : ""} non lu{unreadMessages > 1 ? "s" : ""}
              {" · "}
              {unreadReports} signalement{unreadReports > 1 ? "s" : ""} non lu{unreadReports > 1 ? "s" : ""}
            </p>
            <p className="mt-0.5 text-[12px] text-ink-500">Dernières demandes reçues, classées par date.</p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={<RefreshCw className={loading ? "adm-spin" : ""} />}
            loading={loading}
            onClick={() => void loadAll()}
          >
            Actualiser
          </Button>
        </div>

        <UnderlineTabs tabs={tabs} value={tab} onChange={changeTab} ariaLabel="Types de demandes" />

        <div className="border-b border-[#e5e8ee] px-4 py-3 sm:px-5">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                tab === "messages"
                  ? "Rechercher un message…"
                  : tab === "reports"
                    ? "Rechercher un signalement…"
                    : "Rechercher une adresse…"
              }
              aria-label="Rechercher"
              className="adm-input pl-9"
            />
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-[#eef0f4]">
            {[0, 1, 2].map((index) => (
              <div key={index} className="px-4 py-4 sm:px-5">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="mt-2 h-3 w-72 max-w-full" />
              </div>
            ))}
          </div>
        ) : tab === "messages" ? (
          filteredMessages.length === 0 ? (
            <EmptyState
              compact
              icon={Mail}
              title={search ? "Aucun message trouvé" : "Aucun message"}
              description={search ? "Modifiez la recherche." : "Les nouvelles demandes apparaîtront ici."}
            />
          ) : (
            <ul className="divide-y divide-[#eef0f4]">
              {filteredMessages.map((item) => (
                <li key={item.id} className="px-4 py-4 sm:px-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {item.status === "new" && <span className="h-2 w-2 shrink-0 rounded-full bg-[#1739aa]" aria-label="Non lu" />}
                        <h2 className="truncate text-[14px] font-semibold text-ink-900">{item.subject}</h2>
                      </div>
                      <p className="mt-1 text-[12.5px] text-ink-500">
                        {item.name} · <a href={`mailto:${item.email}`} className="hover:text-[#1739aa] hover:underline">{item.email}</a> · {formatDateTime(item.created_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={item.status === "new" ? <CheckCircle2 /> : <Circle />}
                        onClick={() => void updateStatus("contact_messages", item.id, item.status === "new" ? "read" : "new")}
                      >
                        {item.status === "new" ? "Marquer lu" : "Marquer non lu"}
                      </Button>
                      <button
                        type="button"
                        className="adm-icon-btn adm-icon-danger"
                        onClick={() => setPendingDelete({ table: "contact_messages", id: item.id, label: item.subject })}
                        aria-label={`Supprimer ${item.subject}`}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-700">{item.message}</p>
                </li>
              ))}
            </ul>
          )
        ) : tab === "reports" ? (
          filteredReports.length === 0 ? (
            <EmptyState
              compact
              icon={AlertTriangle}
              title={search ? "Aucun signalement trouvé" : "Aucun signalement"}
              description={search ? "Modifiez la recherche." : "Les nouveaux signalements apparaîtront ici."}
            />
          ) : (
            <ul className="divide-y divide-[#eef0f4]">
              {filteredReports.map((item) => (
                <li key={item.id} className="px-4 py-4 sm:px-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        {item.status === "new" && <span className="h-2 w-2 shrink-0 rounded-full bg-[#d97706]" aria-label="Non lu" />}
                        <h2 className="text-[14px] font-semibold text-ink-900">{item.category}</h2>
                      </div>
                      <p className="mt-1 text-[12.5px] text-ink-500">{formatDateTime(item.created_at)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={item.status === "new" ? <CheckCircle2 /> : <Circle />}
                        onClick={() => void updateStatus("reports", item.id, item.status === "new" ? "read" : "new")}
                      >
                        {item.status === "new" ? "Marquer lu" : "Marquer non lu"}
                      </Button>
                      <button
                        type="button"
                        className="adm-icon-btn adm-icon-danger"
                        onClick={() => setPendingDelete({ table: "reports", id: item.id, label: item.category })}
                        aria-label={`Supprimer ${item.category}`}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </div>
                  {item.details && <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-700">{item.details}</p>}
                </li>
              ))}
            </ul>
          )
        ) : filteredSubscribers.length === 0 ? (
          <EmptyState
            compact
            icon={Inbox}
            title={search ? "Aucun abonné trouvé" : "Aucun abonné"}
            description={search ? "Modifiez la recherche." : "Les abonnés apparaîtront ici."}
          />
        ) : (
          <ul className="divide-y divide-[#eef0f4]">
            {filteredSubscribers.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-medium text-ink-900">{item.email}</p>
                  <p className="mt-0.5 text-[12px] text-ink-500">
                    {formatDateTime(item.created_at)} · {item.status === "subscribed" ? "Abonné" : "Désabonné"}
                  </p>
                </div>
                <button
                  type="button"
                  className="adm-icon-btn adm-icon-danger"
                  onClick={() => setPendingDelete({ table: "newsletter_subscribers", id: item.id, label: item.email })}
                  aria-label={`Supprimer ${item.email}`}
                >
                  <Trash2 />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Supprimer cet élément ?"
        description={
          pendingDelete
            ? `« ${pendingDelete.label} » sera supprimé définitivement. Cette action ne peut pas être annulée.`
            : undefined
        }
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        loading={deleting}
        onConfirm={() => void removeRow()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
