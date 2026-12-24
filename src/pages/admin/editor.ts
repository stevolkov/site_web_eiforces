import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

/* ─── Brouillons et enregistrement ────────────────────────────────────────── */

export type Draft<T> = {
  value: T;
  setValue: (updater: T | ((previous: T) => T)) => void;
  dirty: boolean;
  markSaved: (snapshot: T) => void;
  discard: () => void;
};

/**
 * Conserve une copie de travail d'une donnée du store.
 * Les modifications du store ne remplacent le brouillon que s'il est vierge,
 * afin de ne jamais perdre une saisie en cours lors d'un échec d'enregistrement.
 */
export function useDraft<T>(source: T): Draft<T> {
  const [value, setValue] = useState<T>(source);
  const [baseline, setBaseline] = useState<T>(source);
  const dirty = JSON.stringify(value) !== JSON.stringify(baseline);

  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const lastSource = useRef(JSON.stringify(source));

  useEffect(() => {
    const serialised = JSON.stringify(source);
    if (serialised === lastSource.current) return;
    lastSource.current = serialised;
    if (!dirtyRef.current) {
      setValue(source);
      setBaseline(source);
    }
  }, [source]);

  const markSaved = useCallback((snapshot: T) => {
    setBaseline(snapshot);
  }, []);

  const discard = useCallback(() => {
    lastSource.current = JSON.stringify(source);
    setValue(source);
    setBaseline(source);
  }, [source]);

  return { value, setValue, dirty, markSaved, discard };
}

export type SaveTask = {
  label: string;
  dirty: boolean;
  save: () => Promise<boolean>;
  commit: () => void;
};

export type SaveFeedback = { variant: "success" | "error"; message: string };

export function useEditorSave() {
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<SaveFeedback | null>(null);
  const savingRef = useRef(false);
  const lastSuccessAt = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const clearFeedback = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setFeedback(null);
  }, []);

  const run = useCallback(async (tasks: SaveTask[]) => {
    if (savingRef.current || Date.now() - lastSuccessAt.current < 500) return;
    const pending = tasks.filter((task) => task.dirty);
    if (pending.length === 0) return;

    savingRef.current = true;
    setSaving(true);
    clearFeedback();

    const failures: string[] = [];
    for (const task of pending) {
      try {
        const ok = await task.save();
        if (ok) task.commit();
        else failures.push(task.label);
      } catch {
        failures.push(task.label);
      }
    }

    savingRef.current = false;
    setSaving(false);

    if (failures.length > 0) {
      setFeedback({
        variant: "error",
        message:
          failures.length === 1
            ? `L'enregistrement de « ${failures[0]} » a échoué. Les modifications restent à l'écran : vérifiez votre connexion puis réessayez.`
            : `Enregistrement incomplet : ${failures.join(", ")} n'ont pas pu être enregistrés. Les modifications concernées restent à l'écran : réessayez.`,
      });
    } else {
      lastSuccessAt.current = Date.now();
      setFeedback({ variant: "success", message: "Modifications enregistrées et publiées. Le serveur a confirmé la mise à jour." });
      timerRef.current = setTimeout(() => {
        setFeedback(null);
        timerRef.current = null;
      }, 4500);
    }
  }, [clearFeedback]);

  return { saving, feedback, run, clearFeedback };
}

/* ─── Garde des modifications non enregistrées ────────────────────────────── */

export const AdminChromeContext = createContext<{
  setDirty: (dirty: boolean) => void;
  setPreview: (href: string | null) => void;
} | null>(null);

export function usePagePreview(href: string) {
  const setPreview = useContext(AdminChromeContext)?.setPreview;
  useEffect(() => {
    setPreview?.(href);
    return () => setPreview?.(null);
  }, [href, setPreview]);
}

export function useAdminDirty(dirty: boolean) {
  const chrome = useContext(AdminChromeContext);
  const setDirty = chrome?.setDirty;

  useEffect(() => {
    if (!setDirty) return;
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
}

/* ─── Formatage ───────────────────────────────────────────────────────────── */

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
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

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}
