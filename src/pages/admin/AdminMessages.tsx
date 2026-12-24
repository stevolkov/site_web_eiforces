import { useAdminPermission } from "../../security/useAdminPermission";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Inbox,
  Mail,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  UnderlineTabs,
} from "./ui";
import { formatDateTime } from "./editor";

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
type DeleteTarget = {
  table: "contact_messages" | "reports" | "newsletter_subscribers";
  id: string;
  label: string;
  kind: string;
};

function tabFromParams(params: URLSearchParams): Tab {
  const value = params.get("onglet");
  if (value === "abonnes") return "subscribers";
  if (value === "signalements") return "reports";
  return "messages";
}

export default function AdminMessages() {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => tabFromParams(params));
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [busyStatus, setBusyStatus] = useState<string | null>(null);
  const canDelete = useAdminPermission();
  const [pendingDelete, setPendingDelete] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    setTab(tabFromParams(params));
  }, [params]);

  const showNotice = (message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 3500);
  };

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
      setError(err instanceof Error ? err.message : "Erreur de chargement des demandes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const changeTab = (next: Tab) => {
    if (next === tab) return;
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
    const key = `${table}:${id}`;
    if (busyStatus) return;
    setError(null);
    setBusyStatus(key);
    const { error: updateError } = await supabase.from(table).update({ status }).eq("id", id);
    setBusyStatus(null);
    if (updateError) {
      setError(`Mise à jour impossible : ${updateError.message}`);
      return;
    }
    if (table === "contact_messages") {
      setMessages((prev) => prev.map((row) => (row.id === id ? { ...row, status } : row)));
      showNotice(status === "read" ? "Le message est marqué comme lu." : "Le message est marqué comme non lu.");
    } else {
      setReports((prev) => prev.map((row) => (row.id === id ? { ...row, status } : row)));
      showNotice(
        status === "read" ? "Le signalement est marqué comme lu." : "Le signalement est marqué comme non lu.",
      );
    }
  };

  const removeRow = async () => {
    if (!canDelete || !pendingDelete || !supabase || deleting) return;
    setDeleting(true);
    setError(null);
    const { error: deleteError } = await supabase.from(pendingDelete.table).delete().eq("id", pendingDelete.id).select("id").single();
    if (deleteError) {
      setError(`Suppression impossible : ${deleteError.message}`);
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
    showNotice(`${pendingDelete.kind} supprimé.`);
    setPendingDelete(null);
    setDeleting(false);
  };

  const unreadMessages = messages.filter((item) => item.status === "new").length;
  const unreadReports = reports.filter((item) => item.status === "new").length;
  const activeSubscribers = subscribers.filter((item) => item.status === "subscribed").length;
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

  const searchPlaceholder =
    tab === "messages"
      ? "Rechercher un message, un nom, une adresse…"
      : tab === "reports"
        ? "Rechercher un signalement…"
        : "Rechercher une adresse e-mail…";

  const emptyTitle = search
    ? "Aucun résultat"
    : tab === "messages"
      ? "Aucun message reçu"
      : tab === "reports"
        ? "Aucun signalement"
        : "Aucun abonné";

  const emptyDescription = search
    ? "Modifiez votre recherche ou effacez-la pour afficher toute la liste."
    : tab === "messages"
      ? "Les demandes envoyées depuis le formulaire de contact apparaîtront ici."
      : tab === "reports"
        ? "Les signalements transmis depuis le site apparaîtront ici."
        : "Les inscriptions à la lettre d'information apparaîtront ici.";

  const emptyIcon = tab === "messages" ? Mail : tab === "reports" ? AlertTriangle : Inbox;

  return (
    <div className="space-y-5">
      {error && (
        <Alert variant="error" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}
      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      <section className="adm-panel overflow-hidden" aria-label="Messages et formulaires">
        <div className="flex flex-col gap-3 border-b border-[#e5e8ee] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-ink-900">
              {unreadMessages} message{unreadMessages > 1 ? "s" : ""} non lu{unreadMessages > 1 ? "s" : ""}
              <span className="mx-1.5 text-ink-300" aria-hidden="true">
                ·
              </span>
              {unreadReports} signalement{unreadReports > 1 ? "s" : ""} non lu{unreadReports > 1 ? "s" : ""}
              <span className="mx-1.5 text-ink-300" aria-hidden="true">
                ·
              </span>
              {activeSubscribers} abonné{activeSubscribers > 1 ? "s" : ""} actif{activeSubscribers > 1 ? "s" : ""}
            </p>
            <p className="mt-0.5 text-[12.5px] text-ink-500">
              Demandes reçues via les formulaires du site, classées de la plus récente à la plus ancienne.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={<RefreshCw className={loading ? "adm-spin" : ""} />}
            loading={loading}
            onClick={() => {
              void loadAll();
            }}
            className="self-start sm:self-auto"
          >
            Actualiser
          </Button>
        </div>

        <UnderlineTabs tabs={tabs} value={tab} onChange={changeTab} ariaLabel="Types de demandes" />

        <div className="border-b border-[#e5e8ee] px-4 py-3 sm:px-5">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="adm-input adm-input-search"
            />
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-[#eef0f4]" role="status" aria-label="Chargement des demandes">
            {[0, 1, 2].map((index) => (
              <div key={index} className="px-4 py-4 sm:px-5">
                <Skeleton className="h-4 w-52 max-w-full" />
                <Skeleton className="mt-2 h-3 w-72 max-w-full" />
                <Skeleton className="mt-3 h-3 w-full max-w-xl" />
              </div>
            ))}
          </div>
        ) : tab === "messages" ? (
          filteredMessages.length === 0 ? (
            <EmptyState
              compact
              icon={emptyIcon}
              title={emptyTitle}
              description={emptyDescription}
              action={
                search ? (
                  <Button size="sm" variant="secondary" onClick={() => setQuery("")}>
                    Effacer la recherche
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="divide-y divide-[#eef0f4]">
              {filteredMessages.map((item) => {
                const unread = item.status === "new";
                const busy = busyStatus === `contact_messages:${item.id}`;
                return (
                  <li key={item.id} className={`px-4 py-4 sm:px-5 ${unread ? "bg-[#fcfdff]" : "bg-white"}`}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {unread && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[#1739aa]" aria-hidden="true" />
                          )}
                          <h2 className="min-w-0 break-words text-[14px] font-semibold text-ink-900">
                            {item.subject || "Sans objet"}
                          </h2>
                          {unread ? <Badge tone="blue">Non lu</Badge> : <Badge tone="neutral">Lu</Badge>}
                        </div>
                        <p className="mt-1 break-words text-[12.5px] leading-relaxed text-ink-500">
                          {item.name}
                          <span className="mx-1.5 text-ink-300" aria-hidden="true">
                            ·
                          </span>
                          <a
                            href={`mailto:${item.email}`}
                            className="text-ink-600 underline-offset-2 hover:text-[#1739aa] hover:underline"
                          >
                            {item.email}
                          </a>
                          <span className="mx-1.5 text-ink-300" aria-hidden="true">
                            ·
                          </span>
                          <time dateTime={item.created_at}>{formatDateTime(item.created_at)}</time>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={unread ? <CheckCircle2 /> : <Circle />}
                          loading={busy}
                          disabled={busyStatus !== null && !busy}
                          onClick={() => void updateStatus("contact_messages", item.id, unread ? "read" : "new")}
                        >
                          {unread ? "Marquer lu" : "Marquer non lu"}
                        </Button>
                        {canDelete && <button
                          type="button"
                          className="adm-icon-btn adm-icon-danger"
                          onClick={() =>
                            setPendingDelete({
                              table: "contact_messages",
                              id: item.id,
                              label: item.subject || "ce message",
                              kind: "Message",
                            })
                          }
                          aria-label={`Supprimer le message ${item.subject || "sans objet"}`}
                          title="Supprimer"
                        >
                          <Trash2 />
                        </button>}
                      </div>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-ink-700">
                      {item.message}
                    </p>
                  </li>
                );
              })}
            </ul>
          )
        ) : tab === "reports" ? (
          filteredReports.length === 0 ? (
            <EmptyState
              compact
              icon={emptyIcon}
              title={emptyTitle}
              description={emptyDescription}
              action={
                search ? (
                  <Button size="sm" variant="secondary" onClick={() => setQuery("")}>
                    Effacer la recherche
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="divide-y divide-[#eef0f4]">
              {filteredReports.map((item) => {
                const unread = item.status === "new";
                const busy = busyStatus === `reports:${item.id}`;
                return (
                  <li key={item.id} className={`px-4 py-4 sm:px-5 ${unread ? "bg-[#fcfdff]" : "bg-white"}`}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {unread && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[#d97706]" aria-hidden="true" />
                          )}
                          <h2 className="min-w-0 break-words text-[14px] font-semibold text-ink-900">
                            {item.category}
                          </h2>
                          {unread ? <Badge tone="amber">Non lu</Badge> : <Badge tone="neutral">Lu</Badge>}
                        </div>
                        <p className="mt-1 text-[12.5px] text-ink-500">
                          <time dateTime={item.created_at}>{formatDateTime(item.created_at)}</time>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={unread ? <CheckCircle2 /> : <Circle />}
                          loading={busy}
                          disabled={busyStatus !== null && !busy}
                          onClick={() => void updateStatus("reports", item.id, unread ? "read" : "new")}
                        >
                          {unread ? "Marquer lu" : "Marquer non lu"}
                        </Button>
                        {canDelete && <button
                          type="button"
                          className="adm-icon-btn adm-icon-danger"
                          onClick={() =>
                            setPendingDelete({
                              table: "reports",
                              id: item.id,
                              label: item.category,
                              kind: "Signalement",
                            })
                          }
                          aria-label={`Supprimer le signalement ${item.category}`}
                          title="Supprimer"
                        >
                          <Trash2 />
                        </button>}
                      </div>
                    </div>
                    {item.details && (
                      <p className="mt-3 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-ink-700">
                        {item.details}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )
        ) : filteredSubscribers.length === 0 ? (
          <EmptyState
            compact
            icon={emptyIcon}
            title={emptyTitle}
            description={emptyDescription}
            action={
              search ? (
                <Button size="sm" variant="secondary" onClick={() => setQuery("")}>
                  Effacer la recherche
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="divide-y divide-[#eef0f4]">
            {filteredSubscribers.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-[#fafbfc] sm:px-5"
              >
                <div className="min-w-0">
                  <p className="break-all text-[13.5px] font-medium text-ink-900">{item.email}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-ink-500">
                    <span>
                      Inscrit le <time dateTime={item.created_at}>{formatDateTime(item.created_at)}</time>
                    </span>
                    <Badge tone={item.status === "subscribed" ? "green" : "neutral"}>
                      {item.status === "subscribed" ? "Abonné" : "Désabonné"}
                    </Badge>
                  </p>
                </div>
                {canDelete && <button
                  type="button"
                  className="adm-icon-btn adm-icon-danger"
                  onClick={() =>
                    setPendingDelete({
                      table: "newsletter_subscribers",
                      id: item.id,
                      label: item.email,
                      kind: "Abonné",
                    })
                  }
                  aria-label={`Supprimer l'abonné ${item.email}`}
                  title="Supprimer"
                >
                  <Trash2 />
                </button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={canDelete && pendingDelete !== null}
        title={pendingDelete ? `Supprimer ${pendingDelete.kind === "Abonné" ? "cet abonné" : "cet élément"} ?` : "Supprimer ?"}
        description={
          pendingDelete ? (
            pendingDelete.table === "newsletter_subscribers" ? (
              <>
                L'adresse « {pendingDelete.label} » sera retirée de la liste des abonnés. Cette action ne peut pas être
                annulée.
              </>
            ) : (
              <>
                « {pendingDelete.label} » sera supprimé définitivement. Cette action ne peut pas être annulée.
              </>
            )
          ) : undefined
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
