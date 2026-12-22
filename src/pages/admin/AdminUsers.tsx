import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, Users } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { getCurrentAdmin, type AdminProfile } from "../../security/auth";
import { Alert, Badge, Button, EmptyState, Skeleton, formatDate } from "./ui";

type ProfileRow = {
  id: string;
  email: string | null;
  username: string | null;
  role: "admin" | "editor" | "viewer";
  created_at: string;
};

const ROLES: { value: ProfileRow["role"]; label: string }[] = [
  { value: "admin", label: "Administrateur" },
  { value: "editor", label: "Éditeur" },
  { value: "viewer", label: "Lecture seule" },
];

function roleLabel(role: ProfileRow["role"]): string {
  return ROLES.find((item) => item.value === role)?.label ?? role;
}

export default function AdminUsers() {
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [current, setCurrent] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | ProfileRow["role"]>("all");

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

  const updateRole = async (id: string, role: ProfileRow["role"]) => {
    if (!supabase) return;
    setError(null);
    setNotice(null);
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ role, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setProfiles((prev) => prev.map((row) => (row.id === id ? { ...row, role } : row)));
    setNotice(`Rôle mis à jour : ${roleLabel(role)}.`);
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
          <div>
            <h2 id="users-title" className="text-[15px] font-semibold text-ink-900">
              Comptes autorisés
            </h2>
            <p className="mt-0.5 max-w-2xl text-[12.5px] leading-relaxed text-ink-500">
              Les comptes sont créés par un administrateur technique. Cette page permet d'attribuer leurs rôles.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={<RefreshCw className={loading ? "adm-spin" : ""} />}
            loading={loading}
            onClick={() => void loadProfiles()}
          >
            Actualiser
          </Button>
        </div>

        <div className="grid gap-3 border-b border-[#e5e8ee] px-4 py-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:px-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher un compte…"
              aria-label="Rechercher un compte"
              className="adm-input pl-9"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value as "all" | ProfileRow["role"])}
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
          <div className="divide-y divide-[#eef0f4]">
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
                <div className="flex-1">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="mt-2 h-3 w-56" />
                </div>
                <Skeleton className="h-9 w-40" />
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
            title="Aucun compte trouvé"
            description="Modifiez la recherche ou le filtre de rôle."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e5e8ee] bg-[#fafbfc] text-[11.5px] font-medium uppercase tracking-[0.04em] text-ink-500">
                  <th scope="col" className="px-4 py-2.5 sm:px-5">Compte</th>
                  <th scope="col" className="px-4 py-2.5">Ajouté le</th>
                  <th scope="col" className="px-4 py-2.5">Rôle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef0f4]">
                {filtered.map((profile) => {
                  const isSelf = current?.id === profile.id;
                  return (
                    <tr key={profile.id} className="hover:bg-[#fafbfc]">
                      <td className="px-4 py-3.5 sm:px-5">
                        <div className="flex items-center gap-2">
                          <p className="text-[13.5px] font-medium text-ink-900">
                            {profile.username || profile.email || profile.id}
                          </p>
                          {isSelf && <Badge tone="blue">Vous</Badge>}
                        </div>
                        <p className="mt-0.5 text-[12px] text-ink-500">{profile.email || "Adresse indisponible"}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[12.5px] text-ink-600">{formatDate(profile.created_at)}</td>
                      <td className="px-4 py-3.5">
                        <select
                          value={profile.role}
                          disabled={isSelf}
                          onChange={(event) => void updateRole(profile.id, event.target.value as ProfileRow["role"])}
                          aria-label={`Rôle de ${profile.username || profile.email || "ce compte"}`}
                          title={isSelf ? "Vous ne pouvez pas modifier votre propre rôle." : "Modifier le rôle"}
                          className="adm-select max-w-[210px]"
                        >
                          {ROLES.map((role) => (
                            <option key={role.value} value={role.value}>
                              {role.label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
