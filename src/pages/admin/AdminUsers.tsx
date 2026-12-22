import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Users } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { getCurrentAdmin, type AdminProfile } from "../../security/auth";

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

export default function AdminUsers() {
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [current, setCurrent] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadProfiles = useCallback(async () => {
    if (!supabase) {
      setError("Supabase n'est pas configuré.");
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
    setNotice("Rôle mis à jour.");
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" /> Utilisateurs & rôles
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Créez les comptes dans Supabase (Authentication → Users), puis attribuez ici le rôle
            <strong> Administrateur</strong> ou <strong>Éditeur</strong>. Les comptes « Lecture seule » n'ont pas accès au back-office.
          </p>
        </div>
        <button
          onClick={() => { void loadProfiles(); }}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60 shrink-0"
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
      {notice && (
        <div className="rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm px-4 py-3">
          {notice}
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">Chargement…</div>
        ) : profiles.length === 0 ? (
          <div className="p-10 text-center text-sm text-gray-500">
            Aucun profil visible. Créez un utilisateur dans Supabase puis rechargez cette page.
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {profiles.map((profile) => {
              const isSelf = current?.id === profile.id;
              return (
                <div key={profile.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-gray-900">
                      {profile.username || profile.email || profile.id}
                      {isSelf && <span className="ml-2 text-[10px] uppercase tracking-wider bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">Vous</span>}
                    </div>
                    <div className="text-xs text-gray-500">{profile.email || "—"}</div>
                  </div>
                  <select
                    value={profile.role}
                    disabled={isSelf}
                    onChange={(e) => { void updateRole(profile.id, e.target.value as ProfileRow["role"]); }}
                    title={isSelf ? "Vous ne pouvez pas modifier votre propre rôle ici." : "Modifier le rôle"}
                    className="rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
