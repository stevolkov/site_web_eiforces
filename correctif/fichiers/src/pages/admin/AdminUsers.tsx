import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Search, ShieldCheck, Users } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { getCurrentAdmin, type AdminProfile } from "../../security/auth";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Skeleton,
} from "./ui";
import { formatDate } from "./editor";

type Role = "admin" | "editor" | "viewer";

type ProfileRow = {
  id: string;
  email: string | null;
  username: string | null;
  role: Role;
  created_at: string;
};

type PendingRole = { profile: ProfileRow; nextRole: Role };

const ROLES: { value: Role; label: string; description: string }[] = [
  { value: "admin", label: "Administrateur", description: "Gère les contenus, la médiathèque, les messages et les rôles." },
  { value: "editor", label: "Éditeur", description: "Modifie les contenus et la médiathèque, et consulte les messages." },
  { value: "viewer", label: "Aucun accès", description: "Compte standard, sans accès à l'administration du site." },
];

function roleLabel(role: Role): string {
  return ROLES.find((item) => item.value === role)?.label ?? role;
}

function roleTone(role: Role): "blue" | "green" | "neutral" {
  if (role === "admin") return "blue";
  if (role === "editor") return "green";
  return "neutral";
}

function displayName(profile: ProfileRow): string {
  return profile.username || profile.email || profile.id;
}

function getInitials(profile: ProfileRow): string {
  const base = (profile.username || profile.email || "?").replace(/[^A-Za-zÀ-ÿ0-9]+/g, " ").trim();
  if (!base) return "?";
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function AdminUsers() {
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [current, setCurrent] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | Role>("all");
  const [pendingRole, setPendingRole] = useState<PendingRole | null>(null);
  const [saving, setSaving] = useState(false);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    },
    [],
  );

  const showNotice = (message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 4000);
  };

  const loadProfiles = useCallback(async () => {
    if (!supabase) {
      setError("La connexion aux données n'est pas configurée.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error: queryError } = await supabase
        .from("profiles")
        .select("id,email,username,role,created_at")
        .order("created_at", { ascending: true });
      if (queryError) throw new Error(queryError.message);
      setProfiles((data ?? []) as ProfileRow[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement des profils.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void getCurrentAdmin().then(setCurrent);
    void loadProfiles();
  }, [loadProfiles]);

  const requestRoleChange = (profile: ProfileRow, nextRole: Role) => {
    if (nextRole === profile.role || saving) return;
    setError(null);
    setPendingRole({ profile, nextRole });
  };

  const confirmRoleChange = async () => {
    if (!pendingRole || !supabase || saving) return;
    const { profile, nextRole } = pendingRole;
    setSaving(true);
    setError(null);
    setNotice(null);
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ role: nextRole, updated_at: new Date().toISOString() })
      .eq("id", profile.id).select("id").single();
    setSaving(false);
    if (updateError) {
      setPendingRole(null);
      setError(`Le rôle n'a pas pu être modifié : ${updateError.message}`);
      return;
    }
    setProfiles((prev) => prev.map((row) => (row.id === profile.id ? { ...row, role: nextRole } : row)));
    setPendingRole(null);
    showNotice(`Le rôle de ${displayName(profile)} est désormais « ${roleLabel(nextRole)} ».`);
  };

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return profiles.filter((profile) => {
      if (roleFilter !== "all" && profile.role !== roleFilter) return false;
      if (!search) return true;
      return `${profile.username || ""} ${profile.email || ""}`.toLowerCase().includes(search);
    });
  }, [profiles, query, roleFilter]);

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

      <section className="adm-panel overflow-hidden" aria-labelledby="users-title">
        <div className="flex flex-col gap-3 border-b border-[#e5e8ee] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0">
            <h2 id="users-title" className="text-[16px] font-semibold text-ink-900">
              Comptes autorisés
            </h2>
            <p className="mt-0.5 max-w-2xl text-[13px] leading-relaxed text-ink-500">
              Les comptes sont créés par un administrateur technique. Vous pouvez attribuer ou modifier leur rôle
              d'accès à l'administration.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={<RefreshCw className={loading ? "adm-spin" : ""} />}
            loading={loading}
            onClick={() => void loadProfiles()}
            className="self-start sm:self-auto"
          >
            Actualiser
          </Button>
        </div>

        <div className="grid gap-3 border-b border-[#e5e8ee] px-4 py-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:px-5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher par nom ou e-mail…"
              aria-label="Rechercher un compte"
              className="adm-input adm-input-search"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value as "all" | Role)}
            aria-label="Filtrer par rôle"
            className="adm-select"
          >
            <option value="all">Tous les rôles</option>
            {ROLES.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="divide-y divide-[#eef0f4]" role="status" aria-label="Chargement des comptes">
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
                <div className="flex-1">
                  <Skeleton className="h-4 w-40 max-w-full" />
                  <Skeleton className="mt-2 h-3 w-56 max-w-full" />
                </div>
                <Skeleton className="h-9 w-36 shrink-0" />
              </div>
            ))}
          </div>
        ) : profiles.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Aucun compte visible"
            description="Les comptes autorisés apparaîtront ici après leur création."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={Search}
            title="Aucun compte ne correspond"
            description="Modifiez votre recherche ou sélectionnez un autre rôle."
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setRoleFilter("all");
                }}
              >
                Réinitialiser les filtres
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-[#eef0f4]">
            {filtered.map((profile) => {
              const isSelf = current?.id === profile.id;
              const name = displayName(profile);
              return (
                <li
                  key={profile.id}
                  className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-[#fafbfc] lg:flex-row lg:items-center lg:justify-between lg:gap-6 sm:px-5"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f1f3f7] text-[12px] font-semibold text-[#525a74]"
                      aria-hidden="true"
                    >
                      {getInitials(profile)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-words text-[13.5px] font-medium text-ink-900">{name}</p>
                        {isSelf && (
                          <Badge tone="blue">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            Vous
                          </Badge>
                        )}
                        <Badge tone={roleTone(profile.role)}>{roleLabel(profile.role)}</Badge>
                      </div>
                      <p className="mt-0.5 break-all text-[12.5px] text-ink-500">
                        {profile.email || "Adresse e-mail indisponible"}
                      </p>
                      <p className="mt-0.5 text-[12px] text-ink-400">Compte ajouté le {formatDate(profile.created_at)}</p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col gap-1 pl-12 lg:items-end lg:pl-0">
                    <label className="sr-only" htmlFor={`role-${profile.id}`}>
                      Rôle de {name}
                    </label>
                    <select
                      id={`role-${profile.id}`}
                      value={profile.role}
                      disabled={isSelf || saving}
                      onChange={(event) => requestRoleChange(profile, event.target.value as Role)}
                      title={
                        isSelf
                          ? "Vous ne pouvez pas modifier votre propre rôle."
                          : "Choisir un nouveau rôle pour ce compte"
                      }
                      className="adm-select adm-select-compact"
                    >
                      {ROLES.map((role) => (
                        <option key={role.value} value={role.value}>
                          {role.label}
                        </option>
                      ))}
                    </select>
                    {isSelf && (
                      <span className="text-[12px] text-ink-400">Votre propre rôle ne peut pas être modifié.</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={pendingRole !== null}
        title="Modifier le rôle de ce compte ?"
        description={
          pendingRole ? (
            <div className="space-y-3">
              <p>
                Le compte <span className="font-medium text-ink-900">{displayName(pendingRole.profile)}</span>
                {pendingRole.profile.email ? ` (${pendingRole.profile.email})` : ""} passera du rôle «{" "}
                <span className="font-medium text-ink-900">{roleLabel(pendingRole.profile.role)}</span> » au rôle «{" "}
                <span className="font-medium text-ink-900">{roleLabel(pendingRole.nextRole)}</span> ».
              </p>
              <p className="rounded-md border border-[#e5e8ee] bg-[#f6f7f9] px-3 py-2 text-[12.5px] leading-relaxed text-ink-600">
                {ROLES.find((role) => role.value === pendingRole.nextRole)?.description}
              </p>
              <p>Les droits du compte sont mis à jour immédiatement.</p>
            </div>
          ) : undefined
        }
        confirmLabel="Attribuer ce rôle"
        cancelLabel="Annuler"
        tone="primary"
        loading={saving}
        onConfirm={() => void confirmRoleChange()}
        onCancel={() => setPendingRole(null)}
      />
    </div>
  );
}
