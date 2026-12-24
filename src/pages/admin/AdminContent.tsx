import {
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  ExternalLink,
  GraduationCap,
  Handshake,
  History,
  Home,
  Image as ImageIcon,
  Landmark,
  Megaphone,
  MessageSquare,
  Microscope,
  Network,
  Newspaper,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Search,
  Share2,
  ShieldCheck,
  Target,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  getStoreStatus,
  resetAllContent,
  useConcoursStore,
  useCooperationStore,
  useFormationsFondamentalStore,
  useFormationsStore,
  useFormationsThematiqueStore,
  useHomeGalleryStore,
  useHomePillarsStore,
  useHomeVideosStore,
  useInfraStore,
  useMissionsStore,
  useNewsStore,
  useNotesStore,
  useOrgBoardStore,
  usePartnersStore,
  usePublicationsStore,
  useStatsStore,
  useTextsStore,
  useTimelineStore,
  useVigieStore,
} from "../../content/store";
import { validateSocialUrls } from "../../content/editorialSchema";
import { Link } from "react-router-dom";
import { loadMediaLibrary, useMediaLibraryState } from "../../content/mediaLibrary";
import { sanitizeMediaUrl } from "../../security/url";
import { DocumentsManager } from "./DocumentsManager";
import { ImageField } from "./MediaPicker";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Modal,
  SelectField,
  TextAreaField,
  TextField,
} from "./ui";
import {
  EditorHeaderContext,
  useAdminDirty,
  useDraft,
  useEditorSave,
  type Draft,
  type SaveFeedback,
  type SaveTask,
} from "./editor";

/* ─── Pages éditoriales ───────────────────────────────────────────────────── */

type MainTab =
  | "accueil"
  | "organisation"
  | "genese"
  | "missions"
  | "organigramme"
  | "infrastructures"
  | "formations"
  | "recherche"
  | "publications"
  | "cooperation"
  | "actualites"
  | "concours"
  | "mediatheque"
  | "contact"
  | "forum"
  | "mentions-legales"
  | "confidentialite"
  | "reseaux-sociaux";

type Item = Record<string, any>;

type PageInfo = {
  label: string;
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
};

const PAGE_INFO: Record<MainTab, PageInfo> = {
  accueil: {
    label: "Accueil",
    title: "Page d'accueil",
    description: "Sections affichées sur la page d'accueil, dans leur ordre d'apparition.",
    icon: Home,
  },
  organisation: {
    label: "Organisation",
    title: "Organisation",
    description: "En-tête, statut juridique, direction et présentation rapide.",
    icon: Landmark,
  },
  genese: {
    label: "Genèse et évolution",
    title: "Genèse et évolution",
    description: "En-tête, grandes étapes chronologiques et texte de conclusion.",
    icon: History,
  },
  missions: {
    label: "Missions et objectifs",
    title: "Missions et objectifs",
    description: "Cinq missions principales, triple objectif et objectifs de formation.",
    icon: Target,
  },
  organigramme: {
    label: "Organigramme",
    title: "Organigramme",
    description: "En-tête et membres du Conseil d'administration.",
    icon: Network,
  },
  infrastructures: {
    label: "Infrastructures",
    title: "Ressources infrastructurelles",
    description: "En-tête, équipements du campus et présentation du site d'Awaé.",
    icon: Building2,
  },
  formations: {
    label: "Formations",
    title: "Formations",
    description: "Enseignement supérieur, fondamental, thématique et fiches de stage PDF.",
    icon: GraduationCap,
  },
  recherche: {
    label: "Recherche & CRD",
    title: "Recherche & CRD",
    description: "Présentation du CRD, axes, thèmes, bulletin VIGIE et notes d'éclairage.",
    icon: Microscope,
  },
  publications: {
    label: "Publications & PDF",
    title: "Publications & Documents PDF",
    description: "En-tête, documents PDF téléchargeables, catalogue éditorial et abonnement.",
    icon: BookOpen,
  },
  cooperation: {
    label: "Coopération",
    title: "Coopération et partenariats",
    description: "Partenariats bilatéraux, multilatéraux et réseaux.",
    icon: Handshake,
  },
  actualites: {
    label: "Actualités",
    title: "Actualités",
    description: "Liste des actualités et section Opérations grand public.",
    icon: Newspaper,
  },
  concours: {
    label: "Concours",
    title: "Concours et recrutements",
    description: "Annonces de concours, déroulement, contacts candidatures et calendrier.",
    icon: Megaphone,
  },
  mediatheque: {
    label: "Médiathèque",
    title: "Médiathèque",
    description: "Textes d'introduction de la page Médiathèque.",
    icon: ImageIcon,
  },
  contact: {
    label: "Contact",
    title: "Contact & Coordonnées",
    description: "En-tête, coordonnées officielles, signalement et carte.",
    icon: Phone,
  },
  forum: {
    label: "Forum",
    title: "Forum",
    description: "Textes de présentation de la page Forum.",
    icon: MessageSquare,
  },
  "mentions-legales": {
    label: "Mentions légales",
    title: "Mentions légales",
    description: "Contenu juridique de la page Mentions légales.",
    icon: Scale,
  },
  confidentialite: {
    label: "Confidentialité",
    title: "Politique de confidentialité",
    description: "Contenu de la page Politique de confidentialité.",
    icon: ShieldCheck,
  },
  "reseaux-sociaux": {
    label: "Réseaux sociaux",
    title: "Réseaux sociaux (Pied de page)",
    description: "Liens officiels Facebook, YouTube et LinkedIn affichés dans le pied de page.",
    icon: Share2,
  },
};

const PAGE_GROUPS: { label: string; items: MainTab[] }[] = [
  { label: "Accueil", items: ["accueil"] },
  { label: "Présentation", items: ["organisation", "genese", "missions", "organigramme", "infrastructures"] },
  { label: "Formations & recherche", items: ["formations", "recherche", "publications"] },
  { label: "Vie de l'école", items: ["cooperation", "actualites", "concours", "mediatheque", "contact"] },
  { label: "Pages annexes", items: ["forum", "mentions-legales", "confidentialite"] },
  { label: "Pied de page", items: ["reseaux-sociaux"] },
];

const PREVIEW_PATHS: Record<MainTab, string> = {
  accueil: "/",
  organisation: "/organisation",
  genese: "/organisation/genese",
  missions: "/organisation/missions",
  organigramme: "/organisation/organigramme",
  infrastructures: "/infrastructures",
  formations: "/formations",
  recherche: "/recherche",
  publications: "/publications",
  cooperation: "/cooperation",
  actualites: "/actualites",
  concours: "/concours",
  mediatheque: "/mediatheque",
  contact: "/contact",
  forum: "/forum",
  "mentions-legales": "/mentions-legales",
  confidentialite: "/politique-de-confidentialite",
  "reseaux-sociaux": "/",
};

const LAST_PAGE_STORAGE_KEY = "eiforces.admin.content.lastPage";

function isMainTab(value: string | null): value is MainTab {
  return Boolean(value && value in PAGE_INFO);
}

function readLastPage(): MainTab {
  try {
    const stored = window.localStorage.getItem(LAST_PAGE_STORAGE_KEY);
    if (isMainTab(stored)) return stored;
  } catch {
    // Stockage indisponible
  }
  return "accueil";
}

function rememberLastPage(tab: MainTab) {
  try {
    window.localStorage.setItem(LAST_PAGE_STORAGE_KEY, tab);
  } catch {
    // Stockage indisponible
  }
}

/* ─── Helpers ─────────────────────────────────────────────────────────────── */

function saveTask<T>(label: string, draft: Draft<T>, save: (value: T) => Promise<boolean>): SaveTask {
  const snapshot = draft.value;
  return {
    label,
    dirty: draft.dirty,
    save: () => save(snapshot),
    commit: () => draft.markSaved(snapshot),
  };
}

function moveItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

/* ─── Composants d'interface ──────────────────────────────────────────────── */

function PageSwitcher({ current, onSelect }: { current: MainTab; onSelect: (next: MainTab) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();
  const info = PAGE_INFO[current];
  const CurrentIcon = info.icon;

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PAGE_GROUPS;
    return PAGE_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((id) => {
        const meta = PAGE_INFO[id];
        return meta.label.toLowerCase().includes(q) || meta.title.toLowerCase().includes(q);
      }),
    })).filter((group) => group.items.length > 0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const timer = window.setTimeout(() => searchRef.current?.focus(), 0);
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const choose = (id: MainTab) => {
    setOpen(false);
    onSelect(id);
  };

  const handleSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      const first = filteredGroups[0]?.items[0];
      if (first) {
        event.preventDefault();
        choose(first);
      }
    }
  };

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((was) => !was)}
        className="inline-flex h-9 max-w-full items-center gap-2 rounded-md border border-[#d8dde6] bg-white px-2.5 text-[13px] font-medium text-ink-900 shadow-sm transition-colors hover:border-ink-400 hover:bg-[#f6f7f9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1739aa]"
      >
        <CurrentIcon className="h-3.5 w-3.5 shrink-0 text-[#1739aa]" />
        <span className="truncate">{info.label}</span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-ink-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Choisir une page à modifier"
          className="absolute left-0 top-[calc(100%+6px)] z-50 w-[min(320px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-[#d8dde6] bg-white shadow-lg"
        >
          <div className="border-b border-[#e5e8ee] p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Rechercher une page…"
                className="h-8 w-full rounded-md border border-[#e5e8ee] bg-[#f8f9fb] pl-8 pr-2.5 text-[12.5px] text-ink-900 placeholder:text-ink-400 focus:border-[#1739aa] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[min(65vh,420px)] overflow-y-auto py-1.5">
            {filteredGroups.length === 0 ? (
              <p className="px-3 py-4 text-center text-[12.5px] text-ink-500">Aucune page trouvée.</p>
            ) : (
              filteredGroups.map((group) => (
                <div key={group.label} className="px-1.5 py-1">
                  <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-ink-400">
                    {group.label}
                  </div>
                  {group.items.map((id) => {
                    const meta = PAGE_INFO[id];
                    const Icon = meta.icon;
                    const active = id === current;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => choose(id)}
                        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
                          active ? "bg-[#eef2fc] font-semibold text-[#1739aa]" : "text-ink-800 hover:bg-[#f4f6fa]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        <span className="min-w-0 flex-1 truncate">{meta.label}</span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PageIntro({ tab }: { tab: MainTab }) {
  const info = PAGE_INFO[tab];
  const headerCtx = useContext(EditorHeaderContext);
  const previewHref = headerCtx?.previewHref ?? PREVIEW_PATHS[tab];

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e5e8ee] bg-white px-4 py-3.5 sm:px-5">
      <div className="min-w-0">
        <h2 className="text-[16px] font-semibold text-ink-900">{info.title}</h2>
        <p className="mt-0.5 text-[12.5px] text-ink-500">{info.description}</p>
      </div>
      <a
        href={previewHref}
        target="_blank"
        rel="noopener noreferrer"
        className="adm-btn adm-btn-secondary adm-btn-sm shrink-0"
      >
        <span>Voir la page publique</span>
        <ExternalLink className="h-3.5 w-3.5" />
      </a>
    </div>
  );
}

function SectionBlock({
  title,
  subtitle,
  defaultOpen = false,
  badge,
  children,
}: {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  badge?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="overflow-hidden rounded-lg border border-[#e5e8ee] bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#f8f9fb] sm:px-5"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-semibold text-ink-900">{title}</span>
            {badge && <Badge tone="neutral">{badge}</Badge>}
          </div>
          {subtitle && <p className="mt-0.5 text-[12px] text-ink-500">{subtitle}</p>}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-ink-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className="border-t border-[#eef1f5] px-4 py-4 sm:px-5">{children}</div>}
    </div>
  );
}

function SaveBar({
  dirty,
  saving,
  feedback,
  validationError,
  onSave,
  onDiscard,
  onDismissFeedback,
}: {
  dirty: boolean;
  saving: boolean;
  feedback: SaveFeedback | null;
  validationError?: string | null;
  onSave: () => void;
  onDiscard: () => void;
  onDismissFeedback: () => void;
}) {
  return (
    <div className="sticky bottom-3 z-20 mt-5 space-y-2">
      {validationError && <Alert variant="error">{validationError}</Alert>}
      {feedback && (
        <Alert variant={feedback.variant} onDismiss={onDismissFeedback}>
          {feedback.message}
        </Alert>
      )}
      {dirty && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#c7d5f7] bg-[#f4f7fe] px-4 py-3 shadow-md">
          <div className="text-[13px] font-medium text-ink-900">
            Modifications non enregistrées
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" icon={<Undo2 />} onClick={onDiscard} disabled={saving}>
              Annuler
            </Button>
            <Button variant="primary" size="sm" icon={<Save />} loading={saving} onClick={onSave}>
              Enregistrer et publier
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function TextInput({
  draft,
  name,
  label,
  multiline = false,
  rows = 3,
  hint,
  type = "text",
}: {
  draft: Draft<Record<string, string>>;
  name: string;
  label: string;
  multiline?: boolean;
  rows?: number;
  hint?: string;
  type?: string;
}) {
  const value = draft.value[name] ?? "";
  const update = (next: string) => draft.setValue((prev) => ({ ...prev, [name]: next }));
  if (multiline) {
    return (
      <TextAreaField
        label={label}
        hint={hint}
        rows={rows}
        value={value}
        onChange={(e) => update(e.target.value)}
      />
    );
  }
  return (
    <TextField
      label={label}
      hint={hint}
      type={type}
      value={value}
      onChange={(e) => update(e.target.value)}
    />
  );
}

function SharedSourceNote({
  message,
  actionLabel,
  onAction,
}: {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#dbe4f8] bg-[#f4f7fe] px-3 py-2 text-[12px] text-[#1e3a8a]">
      <span>{message}</span>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="font-semibold underline hover:text-[#1739aa]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

function ImageGroup({
  draft,
  imageKey,
  label,
  pageKey,
  slotId,
  titleKey,
  titleLabel,
  descKey,
  descLabel,
  altKey,
}: {
  draft: Draft<Record<string, string>>;
  imageKey: string;
  label: string;
  pageKey: string;
  slotId: string;
  titleKey?: string;
  titleLabel?: string;
  descKey?: string;
  descLabel?: string;
  altKey?: string;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-[#e5e8ee] bg-[#fafbfc] p-3.5">
      <ImageField
        label={label}
        value={draft.value[imageKey] ?? ""}
        onChange={(url) => draft.setValue((prev) => ({ ...prev, [imageKey]: url }))}
        pageKey={pageKey}
        slotId={slotId}
        slotLabel={label}
      />
      {(titleKey || descKey || altKey) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {titleKey && (
            <TextInput draft={draft} name={titleKey} label={titleLabel || "Titre de la photo"} />
          )}
          {descKey && (
            <TextInput draft={draft} name={descKey} label={descLabel || "Description / légende"} />
          )}
          {altKey && (
            <TextInput
              draft={draft}
              name={altKey}
              label="Texte alternatif (accessibilité)"
              hint="Décrit l'image pour les lecteurs d'écran."
            />
          )}
        </div>
      )}
    </div>
  );
}

/* ─── Liste compacte réordonnable pour collections ────────────────────────── */

type FieldSpec = {
  key: string;
  label: string;
  type?: "text" | "textarea" | "date" | "url" | "image" | "select" | "lines";
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
};

function CollectionEditor({
  items,
  onChange,
  fields,
  getTitle,
  getSubtitle,
  getImage,
  addLabel = "Ajouter un élément",
  pageKey,
  slotPrefix,
  emptyText = "Aucun élément enregistré.",
}: {
  items: Item[];
  onChange: (next: Item[]) => void;
  fields: FieldSpec[];
  getTitle: (item: Item) => string;
  getSubtitle?: (item: Item) => string;
  getImage?: (item: Item) => string;
  addLabel?: string;
  pageKey: string;
  slotPrefix: string;
  emptyText?: string;
}) {
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [draftItem, setDraftItem] = useState<Item>({});
  const [error, setError] = useState<string | null>(null);
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);

  const openAdd = () => {
    const initial: Item = {};
    for (const f of fields) {
      initial[f.key] = f.type === "lines" ? [] : f.options?.[0]?.value ?? "";
    }
    setDraftItem(initial);
    setEditIndex(null);
    setIsNew(true);
    setError(null);
  };

  const openEdit = (index: number) => {
    setDraftItem({ ...items[index] });
    setEditIndex(index);
    setIsNew(false);
    setError(null);
  };

  const closeModal = () => {
    setIsNew(false);
    setEditIndex(null);
    setError(null);
  };

  const saveModal = () => {
    for (const f of fields) {
      if (f.required && !String(draftItem[f.key] ?? "").trim()) {
        setError(`Le champ « ${f.label} » est obligatoire.`);
        return;
      }
    }
    if (isNew) {
      onChange([...items, draftItem]);
    } else if (editIndex !== null) {
      onChange(items.map((it, idx) => (idx === editIndex ? draftItem : it)));
    }
    closeModal();
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button variant="secondary" size="sm" icon={<Plus />} onClick={openAdd}>
          {addLabel}
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#d8dde6] py-5 text-center text-[13px] text-ink-500">
          {emptyText}
        </p>
      ) : (
        <ul className="divide-y divide-[#eef1f5] rounded-lg border border-[#e5e8ee] bg-white">
          {items.map((item, idx) => {
            const thumb = getImage ? sanitizeMediaUrl(getImage(item)) : "";
            const sub = getSubtitle ? getSubtitle(item) : "";
            return (
              <li
                key={item.id || `${idx}-${getTitle(item)}`}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {thumb && (
                    <img
                      src={thumb}
                      alt={getTitle(item)}
                      className="h-10 w-14 shrink-0 rounded border border-[#e5e8ee] object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-ink-900">
                      {getTitle(item) || "Sans titre"}
                    </div>
                    {sub && <div className="truncate text-[12px] text-ink-500">{sub}</div>}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<ArrowUp />}
                    disabled={idx === 0}
                    aria-label="Monter"
                    onClick={() => onChange(moveItem(items, idx, -1))}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<ArrowDown />}
                    disabled={idx === items.length - 1}
                    aria-label="Descendre"
                    onClick={() => onChange(moveItem(items, idx, 1))}
                  />
                  <Button variant="ghost" size="sm" icon={<Pencil />} onClick={() => openEdit(idx)}>
                    Modifier
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    icon={<Trash2 />}
                    aria-label="Supprimer"
                    onClick={() => setDeleteIndex(idx)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={isNew || editIndex !== null}
        onClose={closeModal}
        title={isNew ? addLabel : "Modifier l'élément"}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeModal}>
              Annuler
            </Button>
            <Button variant="primary" onClick={saveModal}>
              Valider
            </Button>
          </div>
        }
      >
        <div className="space-y-3.5">
          {error && <Alert variant="error">{error}</Alert>}
          {fields.map((f) => {
            if (f.type === "image") {
              return (
                <ImageField
                  key={f.key}
                  label={f.label}
                  value={draftItem[f.key] ?? ""}
                  onChange={(url) => setDraftItem((prev) => ({ ...prev, [f.key]: url }))}
                  pageKey={pageKey}
                  slotId={`${slotPrefix}-${f.key}`}
                  slotLabel={f.label}
                />
              );
            }
            if (f.type === "textarea") {
              return (
                <TextAreaField
                  key={f.key}
                  label={f.label}
                  hint={f.hint}
                  required={f.required}
                  rows={3}
                  value={draftItem[f.key] ?? ""}
                  onChange={(e) => setDraftItem((prev) => ({ ...prev, [f.key]: e.target.value }))}
                />
              );
            }
            if (f.type === "lines") {
              const raw = Array.isArray(draftItem[f.key]) ? draftItem[f.key].join("\n") : "";
              return (
                <TextAreaField
                  key={f.key}
                  label={f.label}
                  hint={f.hint || "Une ligne par élément."}
                  rows={4}
                  value={raw}
                  onChange={(e) =>
                    setDraftItem((prev) => ({
                      ...prev,
                      [f.key]: e.target.value
                        .split(/\r?\n/)
                        .map((s) => s.trim())
                        .filter(Boolean),
                    }))
                  }
                />
              );
            }
            if (f.type === "select" && f.options) {
              return (
                <SelectField
                  key={f.key}
                  label={f.label}
                  value={draftItem[f.key] ?? f.options[0]?.value ?? ""}
                  options={f.options}
                  onChange={(e) => setDraftItem((prev) => ({ ...prev, [f.key]: e.target.value }))}
                />
              );
            }
            return (
              <TextField
                key={f.key}
                label={f.label}
                hint={f.hint}
                required={f.required}
                type={f.type === "date" ? "date" : f.type === "url" ? "url" : "text"}
                value={draftItem[f.key] ?? ""}
                onChange={(e) => setDraftItem((prev) => ({ ...prev, [f.key]: e.target.value }))}
              />
            );
          })}
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteIndex !== null}
        title="Supprimer cet élément ?"
        description="L'élément sera retiré de la liste (n'oubliez pas d'enregistrer la page)."
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        onConfirm={() => {
          if (deleteIndex !== null) {
            onChange(items.filter((_, idx) => idx !== deleteIndex));
          }
          setDeleteIndex(null);
        }}
        onCancel={() => setDeleteIndex(null)}
      />
    </div>
  );
}

/* ─── 1. Page d'accueil ───────────────────────────────────────────────────── */

function TabAccueil({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { texts, saveTexts } = useTextsStore();
  const { stats, saveStats } = useStatsStore();
  const { gallery, saveGallery } = useHomeGalleryStore();
  const { pillars, savePillars } = useHomePillarsStore();
  const { news, saveNews } = useNewsStore();
  const { videos, saveVideos } = useHomeVideosStore();
  const { partners, savePartners } = usePartnersStore();

  const textsD = useDraft(texts);
  const statsD = useDraft(stats);
  const galleryD = useDraft(gallery);
  const pillarsD = useDraft(pillars);
  const newsD = useDraft(news);
  const videosD = useDraft(videos);
  const partnersD = useDraft(partners);

  const dirty =
    textsD.dirty ||
    statsD.dirty ||
    galleryD.dirty ||
    pillarsD.dirty ||
    newsD.dirty ||
    videosD.dirty ||
    partnersD.dirty;

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  const handleSave = () =>
    void run([
      saveTask("Textes et images de l'accueil", textsD, saveTexts),
      saveTask("Chiffres clés", statsD, saveStats),
      saveTask("Galerie photos", galleryD, saveGallery),
      saveTask("Piliers d'action", pillarsD, savePillars),
      saveTask("Actualités", newsD, saveNews),
      saveTask("Vidéos d'accueil", videosD, saveVideos),
      saveTask("Partenaires", partnersD, savePartners),
    ]);

  const handleDiscard = () => {
    textsD.discard();
    statsD.discard();
    galleryD.discard();
    pillarsD.discard();
    newsD.discard();
    videosD.discard();
    partnersD.discard();
    clearFeedback();
  };

  return (
    <div className="space-y-3">
      <PageIntro tab="accueil" />

      {/* 1. Hero + Chiffres clés */}
      <SectionBlock
        title="Bandeau d'ouverture (Hero) & chiffres clés"
        subtitle="Titre principal, texte de présentation, photographie principale et statistiques institutionnelles."
        defaultOpen
      >
        <div className="space-y-4">
          <TextInput draft={textsD} name="hero_title" label="Titre principal" />
          <TextInput draft={textsD} name="hero_subtitle" label="Texte de présentation" multiline rows={3} />

          <ImageGroup
            draft={textsD}
            imageKey="hero_image"
            label="Photographie principale"
            pageKey="accueil"
            slotId="hero_image"
            titleKey="hero_image_kicker"
            titleLabel="Titre de la photographie"
            descKey="hero_image_caption"
            descLabel="Description de la photographie"
            altKey="hero_image_alt"
          />

          <div className="pt-2">
            <div className="mb-2 text-[13px] font-semibold text-ink-900">Chiffres clés de l&apos;EIFORCES</div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {statsD.value.map((s: Item, idx: number) => (
                <TextField
                  key={s.label}
                  label={`${s.label}${s.suffix ? ` (${s.suffix})` : ""}`}
                  type="number"
                  min={0}
                  value={String(s.value ?? 0)}
                  onChange={(e) => {
                    const num = Math.max(0, Math.round(Number(e.target.value) || 0));
                    statsD.setValue((prev) => prev.map((it, i) => (i === idx ? { ...it, value: num } : it)));
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </SectionBlock>

      {/* 2. Portrait du Directeur Général */}
      <SectionBlock
        title="Direction Générale (Portrait d'ouverture)"
        subtitle="Photographie, grade, nom et fonction du Directeur Général."
      >
        <div className="space-y-4">
          <ImageGroup
            draft={textsD}
            imageKey="dg_photo"
            label="Portrait du Directeur Général"
            pageKey="accueil"
            slotId="dg_photo"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <TextInput draft={textsD} name="dg_grade" label="Grade" />
            <TextInput draft={textsD} name="dg_name" label="Nom complet" />
            <TextInput draft={textsD} name="dg_title" label="Fonction" />
          </div>
        </div>
      </SectionBlock>

      {/* 3. Galerie photos */}
      <SectionBlock
        title="Galerie photos d'accueil"
        subtitle="Photographies et légendes du carrousel d'accueil."
        badge={`${galleryD.value.length}`}
      >
        <CollectionEditor
          items={galleryD.value}
          onChange={galleryD.setValue}
          pageKey="accueil"
          slotPrefix="gallery"
          addLabel="Ajouter une photo"
          getTitle={(it) => it.caption || "Photo sans légende"}
          getImage={(it) => it.image}
          fields={[
            { key: "image", label: "Photographie", type: "image", required: true },
            { key: "caption", label: "Légende", type: "text", required: true },
          ]}
        />
      </SectionBlock>

      {/* 4. Piliers d'action */}
      <SectionBlock
        title="Piliers d'action"
        subtitle="Titre, introduction et trois piliers stratégiques."
        badge={`${pillarsD.value.length}`}
      >
        <div className="space-y-4">
          <TextInput draft={textsD} name="home_pillars_title" label="Titre de la section" />
          <TextInput draft={textsD} name="home_pillars_intro" label="Description" multiline rows={2} />
          <CollectionEditor
            items={pillarsD.value}
            onChange={pillarsD.setValue}
            pageKey="accueil"
            slotPrefix="pillars"
            addLabel="Ajouter un pilier"
            getTitle={(it) => it.title}
            getSubtitle={(it) => it.tag}
            fields={[
              { key: "tag", label: "Sous-titre / axe", type: "text", required: true },
              { key: "title", label: "Titre", type: "text", required: true },
              { key: "desc", label: "Description", type: "textarea", required: true },
            ]}
          />
        </div>
      </SectionBlock>

      {/* 5. Présentation institutionnelle */}
      <SectionBlock
        title="Présentation institutionnelle"
        subtitle="Photographie d'illustration, titre et textes de présentation."
      >
        <div className="space-y-4">
          <ImageGroup
            draft={textsD}
            imageKey="home_intro_image"
            label="Photographie de présentation"
            pageKey="accueil"
            slotId="home_intro_image"
            altKey="home_intro_image_alt"
          />
          <TextInput draft={textsD} name="home_intro_title" label="Titre principal" />
          <TextInput draft={textsD} name="site_description" label="Paragraphe de présentation" multiline rows={2} />
          <TextInput draft={textsD} name="home_intro_paragraph" label="Paragraphe complémentaire" multiline rows={3} />
        </div>
      </SectionBlock>

      {/* 6. Formations supérieures (aperçu accueil) */}
      <SectionBlock
        title="Formations supérieures (Introduction)"
        subtitle="Titre et description affichés à côté de la liste des diplômes (gérée dans l'onglet Formations)."
      >
        <div className="space-y-3">
          <TextInput draft={textsD} name="missions_section_title" label="Titre de la section" />
          <TextInput draft={textsD} name="missions_section_desc" label="Description" multiline rows={3} />
        </div>
      </SectionBlock>

      {/* 7. Rayonnement continental */}
      <SectionBlock
        title="Rayonnement continental & CRD"
        subtitle="Titres et citation du Directeur Général."
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextInput draft={textsD} name="home_reach_title" label="Titre principal" />
            <TextInput draft={textsD} name="home_reach_subtitle" label="Sous-titre" />
          </div>
          <TextInput draft={textsD} name="home_reach_dg_quote" label="Citation du Directeur Général" multiline rows={2} />
          <TextInput draft={textsD} name="home_reach_crd_title" label="Titre du bloc CRD" />
        </div>
      </SectionBlock>

      {/* 8. Actualités institutionnelles */}
      <SectionBlock
        title="Actualités institutionnelles"
        subtitle="Titre de section et dépêches (partagées avec la page Actualités)."
        badge={`${newsD.value.length}`}
      >
        <div className="space-y-4">
          <TextInput draft={textsD} name="home_news_title" label="Titre de la section" />
          <CollectionEditor
            items={newsD.value}
            onChange={newsD.setValue}
            pageKey="accueil"
            slotPrefix="news"
            addLabel="Ajouter une actualité"
            getTitle={(it) => it.title}
            getSubtitle={(it) => `${it.category || "Actualité"} · ${it.date || ""}`}
            getImage={(it) => it.image}
            fields={[
              { key: "title", label: "Titre", type: "text", required: true },
              { key: "category", label: "Catégorie", type: "text", required: true },
              { key: "date", label: "Date", type: "date", required: true },
              { key: "excerpt", label: "Description / résumé", type: "textarea", required: true },
              { key: "image", label: "Photographie", type: "image" },
              { key: "url", label: "Lien externe (optionnel)", type: "url" },
            ]}
          />
        </div>
      </SectionBlock>

      {/* 9. Recherche & CRD */}
      <SectionBlock
        title="Recherche & CRD (Introduction)"
        subtitle="Titre et présentation du Centre de Recherche et de Documentation."
      >
        <div className="space-y-3">
          <TextInput draft={textsD} name="crd_section_title" label="Titre de la section" />
          <TextInput draft={textsD} name="crd_section_desc" label="Description" multiline rows={3} />
        </div>
      </SectionBlock>

      {/* 10. Vidéos */}
      <SectionBlock
        title="EIFORCES en vidéos"
        subtitle="Titre et liste des vignettes vidéo."
        badge={`${videosD.value.length}`}
      >
        <div className="space-y-4">
          <TextInput draft={textsD} name="home_videos_title" label="Titre de la section" />
          <CollectionEditor
            items={videosD.value}
            onChange={videosD.setValue}
            pageKey="accueil"
            slotPrefix="videos"
            addLabel="Ajouter une vidéo"
            getTitle={(it) => it.title}
            getImage={(it) => it.image}
            fields={[
              { key: "title", label: "Titre de la vidéo", type: "text", required: true },
              { key: "image", label: "Image miniature", type: "image" },
              { key: "url", label: "Lien vidéo (optionnel)", type: "url" },
            ]}
          />
        </div>
      </SectionBlock>

      {/* 11. Mot du Directeur Général */}
      <SectionBlock
        title="Mot du Directeur Général"
        subtitle="Citation mise en avant, texte complet et distinction."
      >
        <div className="space-y-3">
          <TextInput draft={textsD} name="dg_word" label="Citation principale" multiline rows={2} />
          <TextInput draft={textsD} name="home_testimonial_text" label="Message du Directeur Général" multiline rows={4} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextInput draft={textsD} name="home_testimonial_badge" label="Distinction (titre)" />
            <TextInput draft={textsD} name="home_testimonial_badge_sub" label="Distinction (précision)" />
          </div>
        </div>
      </SectionBlock>

      {/* 12. Partenaires */}
      <SectionBlock
        title="Partenaires internationaux"
        subtitle="Titre, description et liste des drapeaux partenaires."
        badge={`${partnersD.value.length}`}
      >
        <div className="space-y-4">
          <TextInput draft={textsD} name="home_partners_title" label="Titre de la section" />
          <TextInput draft={textsD} name="home_partners_intro" label="Description" multiline rows={2} />
          <CollectionEditor
            items={partnersD.value}
            onChange={partnersD.setValue}
            pageKey="accueil"
            slotPrefix="partners"
            addLabel="Ajouter un partenaire"
            getTitle={(it) => it.label}
            getSubtitle={(it) => it.role}
            fields={[
              { key: "label", label: "Pays / organisation", type: "text", required: true },
              { key: "code", label: "Code drapeau (fr, cm, us, cn, jp, un, eu, au, ceeac)", type: "text", required: true },
              { key: "role", label: "Description du partenariat", type: "text", required: true },
            ]}
          />
        </div>
      </SectionBlock>

      {/* 13. Appel à l'action final */}
      <SectionBlock
        title="Bandeau de fin de page (Concours)"
        subtitle="Titre, sous-titre et texte d'incitation."
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextInput draft={textsD} name="home_cta_title" label="Titre principal" />
            <TextInput draft={textsD} name="home_cta_title_accent" label="Sous-titre accentué" />
          </div>
          <TextInput draft={textsD} name="home_cta_text" label="Description" multiline rows={2} />
        </div>
      </SectionBlock>

      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={handleSave}
        onDiscard={handleDiscard}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 2. Organisation ─────────────────────────────────────────────────────── */

function TabOrganisation({
  onDirtyChange,
  onNavigate,
}: {
  onDirtyChange: (dirty: boolean) => void;
  onNavigate: (next: MainTab) => void;
}) {
  const { texts, saveTexts } = useTextsStore();
  const textsD = useDraft(texts);
  useEffect(() => onDirtyChange(textsD.dirty), [textsD.dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  return (
    <div className="space-y-3">
      <PageIntro tab="organisation" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="org_title" label="Titre principal" />
          <TextInput draft={textsD} name="org_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock title="Statut juridique de l'EIFORCES" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="org_status_title" label="Titre de la section" />
          <TextInput draft={textsD} name="org_intro" label="Texte de présentation" multiline rows={5} />
        </div>
      </SectionBlock>
      <SectionBlock title="Organigramme & Conseil d'administration">
        <SharedSourceNote
          message="La structure graphique du diagramme reste fixe. Les membres du Conseil d'administration sont partagés avec la page Organigramme."
          actionLabel="Gérer les membres du CA →"
          onAction={() => onNavigate("organigramme")}
        />
      </SectionBlock>
      <SectionBlock title="Équipe de direction (DGA & Études)">
        <div className="space-y-3">
          <SharedSourceNote
            message="Le Directeur Général (portrait, grade, nom, fonction) est géré depuis la page d'accueil."
            actionLabel="Modifier sur l'Accueil →"
            onAction={() => onNavigate("accueil")}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextInput draft={textsD} name="dga_name" label="Nom du DGA" />
            <TextInput draft={textsD} name="dga_role" label="Fonction du DGA" />
            <TextInput draft={textsD} name="studies_name" label="Responsable des études" />
            <TextInput draft={textsD} name="studies_role" label="Fonction" />
          </div>
        </div>
      </SectionBlock>
      <SectionBlock title="Coordonnées (encadré latéral)">
        <SharedSourceNote
          message="Les coordonnées affichées dans cet encadré sont partagées avec tout le site."
          actionLabel="Modifier dans Contact →"
          onAction={() => onNavigate("contact")}
        />
      </SectionBlock>
      <SectionBlock title="Présentation rapide (encadré latéral)">
        <div className="space-y-3">
          <TextInput draft={textsD} name="org_quick_title" label="Titre de l'encadré" />
          <TextInput
            draft={textsD}
            name="org_quick_raw"
            label="Points clés (un par ligne)"
            multiline
            rows={4}
          />
        </div>
      </SectionBlock>
      <SectionBlock title="Bandeau Missions">
        <div className="space-y-3">
          <TextInput draft={textsD} name="org_missions_strip_title" label="Titre du bandeau" />
          <SharedSourceNote
            message="La liste des cinq missions affichées dans ce bandeau est partagée avec la page Missions et objectifs."
            actionLabel="Gérer les missions →"
            onAction={() => onNavigate("missions")}
          />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={textsD.dirty}
        saving={saving}
        feedback={feedback}
        onSave={() => void run([saveTask("Page Organisation", textsD, saveTexts)])}
        onDiscard={() => {
          textsD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 3. Genèse et évolution ──────────────────────────────────────────────── */

function TabGenese({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { texts, saveTexts } = useTextsStore();
  const { timeline, saveTimeline } = useTimelineStore();
  const textsD = useDraft(texts);
  const timelineD = useDraft(timeline);
  const dirty = textsD.dirty || timelineD.dirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  return (
    <div className="space-y-3">
      <PageIntro tab="genese" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="genese_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="genese_page_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock title="Chronologie historique" badge={`${timelineD.value.length}`} defaultOpen>
        <div className="space-y-4">
          <TextInput draft={textsD} name="genese_timeline_title" label="Titre de la chronologie" />
          <TextInput draft={textsD} name="genese_timeline_description" label="Description" multiline rows={2} />
          <CollectionEditor
            items={timelineD.value}
            onChange={timelineD.setValue}
            pageKey="genese"
            slotPrefix="timeline"
            addLabel="Ajouter une étape"
            getTitle={(it) => `${it.year || ""} — ${it.title || ""}`}
            getSubtitle={(it) => it.desc}
            fields={[
              { key: "year", label: "Année", type: "text", required: true },
              { key: "title", label: "Titre de l'étape", type: "text", required: true },
              { key: "desc", label: "Description", type: "textarea", required: true },
            ]}
          />
        </div>
      </SectionBlock>
      <SectionBlock title="Bannière de conclusion">
        <div className="space-y-3">
          <TextInput draft={textsD} name="genese_cta_title" label="Titre" />
          <TextInput draft={textsD} name="genese_page_intro" label="Texte" multiline rows={3} />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={() =>
          void run([
            saveTask("Textes Genèse", textsD, saveTexts),
            saveTask("Chronologie", timelineD, saveTimeline),
          ])
        }
        onDiscard={() => {
          textsD.discard();
          timelineD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 4. Missions et objectifs ────────────────────────────────────────────── */

function TabMissions({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { texts, saveTexts } = useTextsStore();
  const { missions, saveMissions } = useMissionsStore();
  const textsD = useDraft(texts);
  const missionsD = useDraft(missions);
  const dirty = textsD.dirty || missionsD.dirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  const tasksItems: Item[] = (missionsD.value?.tasks || []).map((t: string) => ({ text: t }));
  const pillarsItems: Item[] = missionsD.value?.pillars || [];

  return (
    <div className="space-y-3">
      <PageIntro tab="missions" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="missions_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="missions_page_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock title="Cinq missions principales" badge={`${tasksItems.length}`} defaultOpen>
        <div className="space-y-4">
          <TextInput draft={textsD} name="missions_tasks_title" label="Titre de la section" />
          <CollectionEditor
            items={tasksItems}
            onChange={(next) =>
              missionsD.setValue((prev: any) => ({ ...prev, tasks: next.map((it) => it.text) }))
            }
            pageKey="missions"
            slotPrefix="tasks"
            addLabel="Ajouter une mission"
            getTitle={(it) => it.text}
            fields={[{ key: "text", label: "Intitulé de la mission", type: "textarea", required: true }]}
          />
        </div>
      </SectionBlock>
      <SectionBlock title="Triple objectif" badge={`${pillarsItems.length}`}>
        <div className="space-y-4">
          <TextInput draft={textsD} name="missions_pillars_title" label="Titre de la section" />
          <CollectionEditor
            items={pillarsItems}
            onChange={(next) => missionsD.setValue((prev: any) => ({ ...prev, pillars: next }))}
            pageKey="missions"
            slotPrefix="pillars"
            addLabel="Ajouter un objectif"
            getTitle={(it) => it.title}
            getSubtitle={(it) => it.desc}
            fields={[
              { key: "title", label: "Titre", type: "text", required: true },
              { key: "desc", label: "Description", type: "textarea", required: true },
            ]}
          />
        </div>
      </SectionBlock>
      <SectionBlock title="Objectifs concrets de formation">
        <div className="space-y-3">
          <TextInput draft={textsD} name="missions_formations_title" label="Titre de la section" />
          <TextInput
            draft={textsD}
            name="missions_formations_raw"
            label="Objectifs (un par ligne)"
            multiline
            rows={6}
          />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={() =>
          void run([
            saveTask("Textes Missions", textsD, saveTexts),
            saveTask("Missions et objectifs", missionsD, saveMissions),
          ])
        }
        onDiscard={() => {
          textsD.discard();
          missionsD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 5. Organigramme ─────────────────────────────────────────────────────── */

function TabOrganigramme({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { texts, saveTexts } = useTextsStore();
  const { orgBoard, saveOrgBoard } = useOrgBoardStore();
  const textsD = useDraft(texts);
  const boardD = useDraft(orgBoard);
  const dirty = textsD.dirty || boardD.dirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  return (
    <div className="space-y-3">
      <PageIntro tab="organigramme" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="org_chart_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="org_chart_page_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock title="Membres du Conseil d'administration" badge={`${boardD.value.length}`} defaultOpen>
        <CollectionEditor
          items={boardD.value}
          onChange={boardD.setValue}
          pageKey="organigramme"
          slotPrefix="board"
          addLabel="Ajouter un membre"
          getTitle={(it) => it.name}
          getSubtitle={(it) => [it.role, it.sub].filter(Boolean).join(" · ")}
          fields={[
            { key: "name", label: "Nom / Institution", type: "text", required: true },
            { key: "role", label: "Rôle", type: "text", required: true },
            { key: "sub", label: "Qualité / Ministère", type: "text" },
          ]}
        />
      </SectionBlock>
      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={() =>
          void run([
            saveTask("Textes Organigramme", textsD, saveTexts),
            saveTask("Conseil d'administration", boardD, saveOrgBoard),
          ])
        }
        onDiscard={() => {
          textsD.discard();
          boardD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 6. Infrastructures ──────────────────────────────────────────────────── */

function TabInfra({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { texts, saveTexts } = useTextsStore();
  const { infra, saveInfra } = useInfraStore();
  const textsD = useDraft(texts);
  const infraD = useDraft(infra);
  const dirty = textsD.dirty || infraD.dirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  return (
    <div className="space-y-3">
      <PageIntro tab="infrastructures" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="infra_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="infra_page_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock title="Équipements et bâtiments" badge={`${infraD.value.length}`} defaultOpen>
        <CollectionEditor
          items={infraD.value}
          onChange={infraD.setValue}
          pageKey="infrastructures"
          slotPrefix="infra"
          addLabel="Ajouter un équipement"
          getTitle={(it) => it.name}
          getSubtitle={(it) => it.capacity}
          fields={[
            { key: "name", label: "Nom de l'équipement", type: "text", required: true },
            { key: "capacity", label: "Capacité / description", type: "text", required: true },
          ]}
        />
      </SectionBlock>
      <SectionBlock title="Présentation du campus d'Awaé">
        <div className="space-y-4">
          <ImageGroup
            draft={textsD}
            imageKey="infra_image"
            label="Photographie du campus"
            pageKey="infrastructures"
            slotId="infra_image"
            altKey="infra_image_alt"
          />
          <TextInput draft={textsD} name="infra_campus_title" label="Titre de la section" />
          <TextInput draft={textsD} name="infra_campus_text" label="Description du campus" multiline rows={4} />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={() =>
          void run([
            saveTask("Textes Infrastructures", textsD, saveTexts),
            saveTask("Équipements", infraD, saveInfra),
          ])
        }
        onDiscard={() => {
          textsD.discard();
          infraD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 7. Formations ───────────────────────────────────────────────────────── */

function TabFormations({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { texts, saveTexts } = useTextsStore();
  const { formations, saveFormations } = useFormationsStore();
  const { fondamental, saveFondamental } = useFormationsFondamentalStore();
  const { thematique, saveThematique } = useFormationsThematiqueStore();

  const textsD = useDraft(texts);
  const supD = useDraft(formations);
  const fondD = useDraft(fondamental);
  const themD = useDraft(thematique);
  const dirty = textsD.dirty || supD.dirty || fondD.dirty || themD.dirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  const themItems: Item[] = (themD.value || []).map((t: string) => ({ title: t }));

  return (
    <div className="space-y-3">
      <PageIntro tab="formations" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="formations_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="formations_page_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock title="Enseignement supérieur (BESS / DEMFS / SCUS)" badge={`${supD.value.length}`} defaultOpen>
        <div className="space-y-4">
          <TextInput draft={textsD} name="formations_superieur_title" label="Titre de l'onglet" />
          <TextInput draft={textsD} name="formations_superieur_intro" label="Description" multiline rows={2} />
          <CollectionEditor
            items={supD.value}
            onChange={supD.setValue}
            pageKey="formations"
            slotPrefix="superieur"
            addLabel="Ajouter un diplôme"
            getTitle={(it) => `${it.code || ""} — ${it.title || ""}`}
            getSubtitle={(it) => [it.level, it.duration].filter(Boolean).join(" · ")}
            fields={[
              { key: "code", label: "Code (ex. BESS)", type: "text", required: true },
              { key: "title", label: "Intitulé complet", type: "text", required: true },
              { key: "level", label: "Niveau", type: "text" },
              { key: "duration", label: "Durée", type: "text" },
              { key: "tuition", label: "Frais d'inscription", type: "text" },
              { key: "desc", label: "Description", type: "textarea", required: true },
              { key: "outcomes", label: "Compétences clés (une par ligne)", type: "lines" },
            ]}
          />
        </div>
      </SectionBlock>
      <SectionBlock title="Enseignement fondamental">
        <div className="space-y-5">
          <TextInput draft={textsD} name="formations_fondamental_title" label="Titre de l'onglet" />
          <TextInput draft={textsD} name="formations_fondamental_intro" label="Description" multiline rows={2} />
          <div className="space-y-3 rounded-lg border border-[#e5e8ee] bg-[#fafbfc] p-3.5">
            <h4 className="text-[13px] font-semibold text-ink-900">Pôle Ordre Public</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextInput draft={textsD} name="formations_fondamental_pole_ordre_public_title" label="Titre du pôle" />
              <TextInput draft={textsD} name="formations_fondamental_pole_ordre_public_subtitle" label="Sous-titre" />
            </div>
            <TextInput draft={textsD} name="formations_fondamental_pole_ordre_public_desc" label="Description" multiline rows={2} />
            <CollectionEditor
              items={fondD.value?.ordrePublic || []}
              onChange={(next) => fondD.setValue((prev: any) => ({ ...prev, ordrePublic: next }))}
              pageKey="formations"
              slotPrefix="ordre-public"
              addLabel="Ajouter un stage Ordre Public"
              getTitle={(it) => `${it.code || ""} — ${it.title || ""}`}
              fields={[
                { key: "code", label: "Code", type: "text", required: true },
                { key: "title", label: "Intitulé du stage", type: "text", required: true },
              ]}
            />
          </div>
          <div className="space-y-3 rounded-lg border border-[#e5e8ee] bg-[#fafbfc] p-3.5">
            <h4 className="text-[13px] font-semibold text-ink-900">Pôle Police Judiciaire</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextInput draft={textsD} name="formations_fondamental_pole_judiciaire_title" label="Titre du pôle" />
              <TextInput draft={textsD} name="formations_fondamental_pole_judiciaire_subtitle" label="Sous-titre" />
            </div>
            <TextInput draft={textsD} name="formations_fondamental_pole_judiciaire_desc" label="Description" multiline rows={2} />
            <CollectionEditor
              items={fondD.value?.judiciaire || []}
              onChange={(next) => fondD.setValue((prev: any) => ({ ...prev, judiciaire: next }))}
              pageKey="formations"
              slotPrefix="judiciaire"
              addLabel="Ajouter un stage Police Judiciaire"
              getTitle={(it) => `${it.code || ""} — ${it.title || ""}`}
              fields={[
                { key: "code", label: "Code", type: "text", required: true },
                { key: "title", label: "Intitulé du stage", type: "text", required: true },
              ]}
            />
          </div>
        </div>
      </SectionBlock>
      <SectionBlock title="Enseignement thématique" badge={`${themItems.length}`}>
        <div className="space-y-4">
          <TextInput draft={textsD} name="formations_thematique_title" label="Titre de l'onglet" />
          <TextInput draft={textsD} name="formations_thematique_intro" label="Description" multiline rows={2} />
          <CollectionEditor
            items={themItems}
            onChange={(next) => themD.setValue(next.map((it) => it.title))}
            pageKey="formations"
            slotPrefix="thematique"
            addLabel="Ajouter un séminaire"
            getTitle={(it) => it.title}
            fields={[{ key: "title", label: "Intitulé du séminaire", type: "text", required: true }]}
          />
        </div>
      </SectionBlock>
      <SectionBlock
        title="Fiches de stage (Documents PDF)"
        subtitle="Importez et publiez les fiches PDF téléchargeables sur la page Formations."
      >
        <div className="space-y-4">
          <TextInput draft={textsD} name="formations_documents_title" label="Titre de la section" />
          <DocumentsManager
            categoryFilter="formation"
            defaultCategory="formation"
            title="Fiches de formation (PDF)"
            description="Les fiches publiées apparaissent automatiquement dans la section téléchargements de la page Formations."
          />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={() =>
          void run([
            saveTask("Textes Formations", textsD, saveTexts),
            saveTask("Enseignement supérieur", supD, saveFormations),
            saveTask("Enseignement fondamental", fondD, saveFondamental),
            saveTask("Enseignement thématique", themD, saveThematique),
          ])
        }
        onDiscard={() => {
          textsD.discard();
          supD.discard();
          fondD.discard();
          themD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 8. Recherche & CRD ──────────────────────────────────────────────────── */

function TabRecherche({
  onDirtyChange,
  onNavigate,
}: {
  onDirtyChange: (dirty: boolean) => void;
  onNavigate: (next: MainTab) => void;
}) {
  const { texts, saveTexts } = useTextsStore();
  const { vigie, saveVigie } = useVigieStore();
  const { notes, saveNotes } = useNotesStore();
  const textsD = useDraft(texts);
  const vigieD = useDraft(vigie);
  const notesD = useDraft(notes);
  const dirty = textsD.dirty || vigieD.dirty || notesD.dirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  return (
    <div className="space-y-3">
      <PageIntro tab="recherche" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="recherche_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="recherche_page_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock title="Présentation du CRD & axes de recherche" defaultOpen>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <TextInput draft={textsD} name="crd_short" label="Sigle" />
            <div className="sm:col-span-2">
              <TextInput draft={textsD} name="crd_name" label="Nom complet du centre" />
            </div>
          </div>
          <TextInput draft={textsD} name="crd_desc" label="Description" multiline rows={3} />
          <TextInput draft={textsD} name="recherche_crd_axes_title" label="Titre des axes" />
          <TextInput draft={textsD} name="crd_axes_raw" label="Axes de recherche (un par ligne)" multiline rows={4} />
          <TextInput draft={textsD} name="recherche_themes_title" label="Titre des thèmes récents" />
          <TextInput draft={textsD} name="recherche_themes_raw" label="Thèmes récents (un par ligne)" multiline rows={4} />
          <SharedSourceNote
            message="Le catalogue des publications du CRD affiché dans cette section est partagé avec la page Publications & PDF."
            actionLabel="Gérer les publications →"
            onAction={() => onNavigate("publications")}
          />
        </div>
      </SectionBlock>
      <SectionBlock title="Archive VIGIE" badge={`${vigieD.value.length}`}>
        <div className="space-y-4">
          <TextInput draft={textsD} name="recherche_vigie_title" label="Titre de la section" />
          <TextInput draft={textsD} name="recherche_vigie_description" label="Description" multiline rows={2} />
          <CollectionEditor
            items={vigieD.value}
            onChange={vigieD.setValue}
            pageKey="recherche"
            slotPrefix="vigie"
            addLabel="Ajouter un numéro VIGIE"
            getTitle={(it) => `VIGIE n°${it.num || ""} — ${it.theme || ""}`}
            getSubtitle={(it) => it.year}
            fields={[
              { key: "num", label: "Numéro", type: "text", required: true },
              { key: "year", label: "Année", type: "text", required: true },
              { key: "theme", label: "Thème", type: "text", required: true },
              { key: "url", label: "Lien PDF (optionnel)", type: "url" },
            ]}
          />
        </div>
      </SectionBlock>
      <SectionBlock title="Notes d'éclairage" badge={`${notesD.value.length}`}>
        <div className="space-y-4">
          <TextInput draft={textsD} name="recherche_notes_title" label="Titre de la section" />
          <TextInput draft={textsD} name="recherche_notes_heading" label="Sous-titre" />
          <TextInput draft={textsD} name="recherche_notes_description" label="Description" multiline rows={2} />
          <CollectionEditor
            items={notesD.value}
            onChange={notesD.setValue}
            pageKey="recherche"
            slotPrefix="notes"
            addLabel="Ajouter une note"
            getTitle={(it) => it.theme}
            getSubtitle={(it) => it.date}
            fields={[
              { key: "date", label: "Date", type: "text", required: true },
              { key: "theme", label: "Thème", type: "text", required: true },
              { key: "url", label: "Lien PDF (optionnel)", type: "url" },
            ]}
          />
        </div>
      </SectionBlock>
      <SectionBlock title="Bandeau de fin de page">
        <div className="space-y-3">
          <TextInput draft={textsD} name="recherche_cta_title" label="Titre" />
          <TextInput draft={textsD} name="recherche_cta_text" label="Description" multiline rows={2} />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={() =>
          void run([
            saveTask("Textes Recherche", textsD, saveTexts),
            saveTask("Bulletin VIGIE", vigieD, saveVigie),
            saveTask("Notes d'éclairage", notesD, saveNotes),
          ])
        }
        onDiscard={() => {
          textsD.discard();
          vigieD.discard();
          notesD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 9. Publications & Documents PDF ─────────────────────────────────────── */

function TabPublications({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { texts, saveTexts } = useTextsStore();
  const { publications, savePublications } = usePublicationsStore();
  const textsD = useDraft(texts);
  const pubsD = useDraft(publications);
  const dirty = textsD.dirty || pubsD.dirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  return (
    <div className="space-y-3">
      <PageIntro tab="publications" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="publications_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="publications_page_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock
        title="Documents PDF & revues téléchargeables"
        subtitle="Importez, publiez, dépubliez ou remplacez vos fichiers PDF (revues, rapports, bulletins, documents officiels)."
        defaultOpen
      >
        <DocumentsManager
          categoryFilter="all"
          defaultCategory="revue"
          title="Bibliothèque de documents PDF"
          description="Les documents publiés apparaissent immédiatement sur le site public et sont téléchargeables par les visiteurs."
        />
      </SectionBlock>
      <SectionBlock title="Notices du catalogue éditorial" badge={`${pubsD.value.length}`}>
        <CollectionEditor
          items={pubsD.value}
          onChange={pubsD.setValue}
          pageKey="publications"
          slotPrefix="pub"
          addLabel="Ajouter une notice"
          getTitle={(it) => it.title}
          getSubtitle={(it) => it.type}
          fields={[
            { key: "type", label: "Catégorie / type", type: "text", required: true },
            { key: "title", label: "Titre", type: "text", required: true },
            { key: "desc", label: "Description", type: "textarea", required: true },
            { key: "url", label: "Lien externe (optionnel)", type: "url" },
          ]}
        />
      </SectionBlock>
      <SectionBlock title="Encadrés latéraux (Documents officiels & abonnement)">
        <div className="space-y-3">
          <TextInput draft={textsD} name="publications_officiels_title" label="Titre du bloc Documents officiels" />
          <TextInput draft={textsD} name="publications_abonnement_title" label="Titre du bloc Abonnement" />
          <TextInput draft={textsD} name="publications_abonnement_text" label="Texte d'abonnement" multiline rows={2} />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={() =>
          void run([
            saveTask("Textes Publications", textsD, saveTexts),
            saveTask("Catalogue des publications", pubsD, savePublications),
          ])
        }
        onDiscard={() => {
          textsD.discard();
          pubsD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 10. Coopération ─────────────────────────────────────────────────────── */

function TabCooperation({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { texts, saveTexts } = useTextsStore();
  const { cooperation, saveCooperation } = useCooperationStore();
  const textsD = useDraft(texts);
  const coopD = useDraft(cooperation);
  const dirty = textsD.dirty || coopD.dirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  return (
    <div className="space-y-3">
      <PageIntro tab="cooperation" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="cooperation_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="cooperation_page_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock title="Partenariats bilatéraux" badge={`${coopD.value?.bilaterale?.length || 0}`} defaultOpen>
        <div className="space-y-4">
          <TextInput draft={textsD} name="cooperation_bilaterale_title" label="Titre de la section" />
          <CollectionEditor
            items={coopD.value?.bilaterale || []}
            onChange={(next) => coopD.setValue((prev: any) => ({ ...prev, bilaterale: next }))}
            pageKey="cooperation"
            slotPrefix="bilat"
            addLabel="Ajouter un partenaire bilatéral"
            getTitle={(it) => it.country}
            getSubtitle={(it) => it.tag}
            fields={[
              { key: "country", label: "Pays / partenaire", type: "text", required: true },
              { key: "code", label: "Code court (ex. FR)", type: "text" },
              { key: "tag", label: "Type / étiquette", type: "text", required: true },
              { key: "role", label: "Description", type: "textarea", required: true },
            ]}
          />
        </div>
      </SectionBlock>
      <SectionBlock title="Partenariats multilatéraux" badge={`${coopD.value?.multilaterale?.length || 0}`}>
        <div className="space-y-4">
          <TextInput draft={textsD} name="cooperation_multilaterale_title" label="Titre de la section" />
          <CollectionEditor
            items={coopD.value?.multilaterale || []}
            onChange={(next) => coopD.setValue((prev: any) => ({ ...prev, multilaterale: next }))}
            pageKey="cooperation"
            slotPrefix="multi"
            addLabel="Ajouter un partenaire multilatéral"
            getTitle={(it) => it.country}
            getSubtitle={(it) => it.tag}
            fields={[
              { key: "country", label: "Organisation", type: "text", required: true },
              { key: "code", label: "Sigle (ex. ONU)", type: "text" },
              { key: "tag", label: "Type / étiquette", type: "text", required: true },
              { key: "role", label: "Description", type: "textarea", required: true },
            ]}
          />
        </div>
      </SectionBlock>
      <SectionBlock title="Autres partenariats" badge={`${coopD.value?.autres?.length || 0}`}>
        <div className="space-y-4">
          <TextInput draft={textsD} name="cooperation_autres_title" label="Titre de la section" />
          <CollectionEditor
            items={coopD.value?.autres || []}
            onChange={(next) => coopD.setValue((prev: any) => ({ ...prev, autres: next }))}
            pageKey="cooperation"
            slotPrefix="autres"
            addLabel="Ajouter un partenariat"
            getTitle={(it) => it.name}
            getSubtitle={(it) => it.tag}
            fields={[
              { key: "name", label: "Nom du réseau / partenaire", type: "text", required: true },
              { key: "tag", label: "Catégorie", type: "text", required: true },
              { key: "role", label: "Description", type: "textarea", required: true },
            ]}
          />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={() =>
          void run([
            saveTask("Textes Coopération", textsD, saveTexts),
            saveTask("Partenariats", coopD, saveCooperation),
          ])
        }
        onDiscard={() => {
          textsD.discard();
          coopD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 11. Actualités ──────────────────────────────────────────────────────── */

function TabActualites({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { texts, saveTexts } = useTextsStore();
  const { news, saveNews } = useNewsStore();
  const textsD = useDraft(texts);
  const newsD = useDraft(news);
  const dirty = textsD.dirty || newsD.dirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  return (
    <div className="space-y-3">
      <PageIntro tab="actualites" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="actualites_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="actualites_page_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock title="Liste des actualités" badge={`${newsD.value.length}`} defaultOpen>
        <CollectionEditor
          items={newsD.value}
          onChange={newsD.setValue}
          pageKey="actualites"
          slotPrefix="news"
          addLabel="Ajouter une actualité"
          getTitle={(it) => it.title}
          getSubtitle={(it) => `${it.category || "Actualité"} · ${it.date || ""}`}
          getImage={(it) => it.image}
          fields={[
            { key: "title", label: "Titre", type: "text", required: true },
            { key: "category", label: "Catégorie", type: "text", required: true },
            { key: "date", label: "Date", type: "date", required: true },
            { key: "excerpt", label: "Description / résumé", type: "textarea", required: true },
            { key: "image", label: "Photographie", type: "image" },
            { key: "url", label: "Lien externe (optionnel)", type: "url" },
          ]}
        />
      </SectionBlock>
      <SectionBlock title="Opérations grand public">
        <div className="space-y-4">
          <ImageGroup
            draft={textsD}
            imageKey="actualites_ops_image"
            label="Image d'arrière-plan"
            pageKey="actualites"
            slotId="actualites_ops_image"
            altKey="actualites_ops_image_alt"
          />
          <TextInput draft={textsD} name="actualites_ops_title" label="Titre" />
          <TextInput draft={textsD} name="actualites_ops_text" label="Description" multiline rows={3} />
          <TextInput
            draft={textsD}
            name="actualites_ops_tags_raw"
            label="Programmes listés (un par ligne)"
            multiline
            rows={4}
          />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={() =>
          void run([
            saveTask("Textes Actualités", textsD, saveTexts),
            saveTask("Actualités", newsD, saveNews),
          ])
        }
        onDiscard={() => {
          textsD.discard();
          newsD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 12. Concours ────────────────────────────────────────────────────────── */

function TabConcours({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { texts, saveTexts } = useTextsStore();
  const { concours, saveConcours } = useConcoursStore();
  const textsD = useDraft(texts);
  const concoursD = useDraft(concours);
  const dirty = textsD.dirty || concoursD.dirty;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  return (
    <div className="space-y-3">
      <PageIntro tab="concours" />
      <SectionBlock title="En-tête de la page" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="concours_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="concours_page_subtitle" label="Sous-titre" multiline rows={2} />
        </div>
      </SectionBlock>
      <SectionBlock title="Annonces de concours" badge={`${concoursD.value.length}`} defaultOpen>
        <CollectionEditor
          items={concoursD.value}
          onChange={concoursD.setValue}
          pageKey="concours"
          slotPrefix="concours"
          addLabel="Ajouter un concours"
          getTitle={(it) => it.title}
          getSubtitle={(it) => `${it.tag || ""} · ${it.deadline || ""}`}
          fields={[
            { key: "title", label: "Intitulé du concours", type: "text", required: true },
            {
              key: "tag",
              label: "Statut",
              type: "select",
              options: [
                { value: "À venir", label: "À venir" },
                { value: "Continu", label: "Continu" },
                { value: "Clôturé", label: "Clôturé" },
              ],
            },
            { key: "deadline", label: "Échéance / calendrier", type: "text", required: true },
            { key: "url", label: "Lien vers le communiqué (optionnel)", type: "url" },
          ]}
        />
      </SectionBlock>
      <SectionBlock title="Déroulement type d'un concours">
        <div className="space-y-3">
          <TextInput draft={textsD} name="concours_steps_title" label="Titre de la section" />
          <TextInput draft={textsD} name="concours_steps_raw" label="Étapes (une par ligne)" multiline rows={5} />
        </div>
      </SectionBlock>
      <SectionBlock title="Contact candidatures & calendrier">
        <div className="space-y-3">
          <TextInput draft={textsD} name="concours_apply_title" label="Titre du bloc candidatures" />
          <TextInput draft={textsD} name="concours_apply_text" label="Instructions" multiline rows={3} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextInput draft={textsD} name="concours_email_1" label="E-mail principal" />
            <TextInput draft={textsD} name="concours_email_2" label="E-mail secondaire" />
          </div>
          <TextInput draft={textsD} name="concours_calendar_title" label="Titre du calendrier" />
          <TextInput draft={textsD} name="concours_calendar_raw" label="Dates indicatives (une par ligne)" multiline rows={4} />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={dirty}
        saving={saving}
        feedback={feedback}
        onSave={() =>
          void run([
            saveTask("Textes Concours", textsD, saveTexts),
            saveTask("Concours", concoursD, saveConcours),
          ])
        }
        onDiscard={() => {
          textsD.discard();
          concoursD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 13. Médiathèque ─────────────────────────────────────────────────────── */

function TabMediatheque({
  onDirtyChange,
  onNavigate,
}: {
  onDirtyChange: (dirty: boolean) => void;
  onNavigate: (next: MainTab) => void;
}) {
  const { texts, saveTexts } = useTextsStore();
  const textsD = useDraft(texts);
  const library = useMediaLibraryState();
  useEffect(() => {
    void loadMediaLibrary();
  }, []);
  useEffect(() => onDirtyChange(textsD.dirty), [textsD.dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  const activeAssets = library.assets.filter((a) => a.status === "active");
  const photoCount = activeAssets.filter((a) => a.kind === "photo").length;
  const videoCount = activeAssets.filter((a) => a.kind === "video").length;
  const docCount = activeAssets.filter((a) => a.kind === "document" || a.kind === "presse").length;

  return (
    <div className="space-y-3">
      <PageIntro tab="mediatheque" />
      <SectionBlock title="En-tête et titre de la galerie" defaultOpen>
        <div className="space-y-3">
          <TextInput draft={textsD} name="mediatheque_page_title" label="Titre principal" />
          <TextInput draft={textsD} name="mediatheque_page_subtitle" label="Sous-titre" multiline rows={2} />
          <TextInput draft={textsD} name="mediatheque_gallery_title" label="Titre de la galerie" />
        </div>
      </SectionBlock>
      <SectionBlock
        title="Photographies, vidéos et médias publiés"
        subtitle="Les éléments affichés sur la page Médiathèque proviennent de la médiathèque centrale."
        badge={`${activeAssets.length} actif${activeAssets.length > 1 ? "s" : ""}`}
        defaultOpen
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[#e5e8ee] bg-[#fafbfc] p-3">
              <div className="text-[12px] text-ink-500">Photographies</div>
              <div className="mt-0.5 text-[20px] font-semibold text-ink-900">{photoCount}</div>
            </div>
            <div className="rounded-lg border border-[#e5e8ee] bg-[#fafbfc] p-3">
              <div className="text-[12px] text-ink-500">Vidéos</div>
              <div className="mt-0.5 text-[20px] font-semibold text-ink-900">{videoCount}</div>
            </div>
            <div className="rounded-lg border border-[#e5e8ee] bg-[#fafbfc] p-3">
              <div className="text-[12px] text-ink-500">Documents &amp; presse</div>
              <div className="mt-0.5 text-[20px] font-semibold text-ink-900">{docCount}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#dbe4f8] bg-[#f4f7fe] p-3.5">
            <p className="text-[12.5px] text-[#1e3a8a]">
              Ajoutez, remplacez ou archivez les photographies et vidéos depuis la médiathèque centrale (avec historique des versions).
            </p>
            <Link to="/admin/medias" className="adm-btn adm-btn-primary adm-btn-sm shrink-0">
              Ouvrir la médiathèque centrale
            </Link>
          </div>

          <SharedSourceNote
            message="Le carrousel photos et les vidéos mis en avant sur la page d'accueil sont gérés depuis l'Accueil."
            actionLabel="Modifier sur l'Accueil →"
            onAction={() => onNavigate("accueil")}
          />
        </div>
      </SectionBlock>
      <SaveBar
        dirty={textsD.dirty}
        saving={saving}
        feedback={feedback}
        onSave={() => void run([saveTask("Page Médiathèque", textsD, saveTexts)])}
        onDiscard={() => {
          textsD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── 14. Pages textuelles simples & Réseaux sociaux ──────────────────────── */

type TextSectionSpec = {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  fields: { name: string; label: string; multiline?: boolean; rows?: number; hint?: string; type?: string }[];
};

const TEXT_PAGES: Record<
  "contact" | "forum" | "mentions-legales" | "confidentialite" | "reseaux-sociaux",
  TextSectionSpec[]
> = {
  contact: [
    {
      title: "En-tête de la page",
      defaultOpen: true,
      fields: [
        { name: "contact_page_title", label: "Titre principal" },
        { name: "contact_page_subtitle", label: "Sous-titre", multiline: true, rows: 2 },
      ],
    },
    {
      title: "Coordonnées officielles (partagées sur le site)",
      defaultOpen: true,
      fields: [
        { name: "contact_address", label: "Adresse du siège" },
        { name: "contact_campus", label: "Adresse du campus" },
        { name: "contact_phone", label: "Téléphone principal" },
        { name: "contact_phone_alt", label: "Téléphone secondaire" },
        { name: "contact_email", label: "E-mail principal" },
        { name: "contact_email2", label: "E-mail candidatures" },
        { name: "contact_po_box", label: "Boîte postale" },
      ],
    },
    {
      title: "Formulaire, signalement et carte",
      fields: [
        { name: "contact_form_title", label: "Titre du formulaire" },
        { name: "contact_form_intro", label: "Texte d'introduction", multiline: true, rows: 2 },
        { name: "contact_signal_title", label: "Titre du bloc Signalement" },
        { name: "contact_report_description", label: "Description du signalement", multiline: true, rows: 2 },
        { name: "contact_map_title", label: "Titre de la carte" },
        { name: "contact_map_caption", label: "Légende de la carte" },
      ],
    },
  ],
  forum: [
    {
      title: "Contenu de la page Forum",
      defaultOpen: true,
      fields: [
        { name: "forum_page_title", label: "Titre principal" },
        { name: "forum_page_subtitle", label: "Sous-titre", multiline: true, rows: 2 },
        { name: "forum_page_heading", label: "Titre de l'encadré" },
        { name: "forum_page_body", label: "Texte de présentation", multiline: true, rows: 4 },
      ],
    },
  ],
  "mentions-legales": [
    {
      title: "Mentions légales",
      defaultOpen: true,
      fields: [
        { name: "legal_mentions_title", label: "Titre principal" },
        { name: "legal_mentions_subtitle", label: "Sous-titre", multiline: true, rows: 2 },
        { name: "legal_mentions_card_title", label: "Titre du document" },
        { name: "legal_mentions_body", label: "Texte des mentions légales", multiline: true, rows: 10 },
      ],
    },
  ],
  confidentialite: [
    {
      title: "Politique de confidentialité",
      defaultOpen: true,
      fields: [
        { name: "legal_privacy_title", label: "Titre principal" },
        { name: "legal_privacy_subtitle", label: "Sous-titre", multiline: true, rows: 2 },
        { name: "legal_privacy_card_title", label: "Titre du document" },
        { name: "legal_privacy_body", label: "Texte de la politique", multiline: true, rows: 10 },
      ],
    },
  ],
  "reseaux-sociaux": [
    {
      title: "Liens officiels des réseaux sociaux (Pied de page)",
      subtitle: "Seules les URL des comptes officiels sont modifiables. Les icônes, libellés et la structure du pied de page restent fixes.",
      defaultOpen: true,
      fields: [
        { name: "social_facebook", label: "URL Facebook", type: "url", hint: "Ex. https://www.facebook.com/..." },
        { name: "social_youtube", label: "URL YouTube", type: "url", hint: "Ex. https://www.youtube.com/@..." },
        { name: "social_linkedin", label: "URL LinkedIn", type: "url", hint: "Ex. https://www.linkedin.com/company/..." },
      ],
    },
  ],
};

function TabTextPage({
  tab,
  onDirtyChange,
}: {
  tab: keyof typeof TEXT_PAGES;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { texts, saveTexts } = useTextsStore();
  const textsD = useDraft(texts);
  const [validationError, setValidationError] = useState<string | null>(null);
  useEffect(() => onDirtyChange(textsD.dirty), [textsD.dirty, onDirtyChange]);
  const { saving, feedback, run, clearFeedback } = useEditorSave();

  const handleSave = () => {
    if (tab === "reseaux-sociaux") {
      const err = validateSocialUrls(textsD.value);
      if (err) {
        setValidationError(err);
        return;
      }
    }
    setValidationError(null);
    void run([saveTask(PAGE_INFO[tab].label, textsD, saveTexts)]);
  };

  return (
    <div className="space-y-3">
      <PageIntro tab={tab} />
      {TEXT_PAGES[tab].map((section) => (
        <SectionBlock
          key={section.title}
          title={section.title}
          subtitle={section.subtitle}
          defaultOpen={section.defaultOpen}
        >
          <div className="space-y-3">
            {section.fields.map((f) => (
              <TextInput
                key={f.name}
                draft={textsD}
                name={f.name}
                label={f.label}
                multiline={f.multiline}
                rows={f.rows}
                hint={f.hint}
                type={f.type}
              />
            ))}
          </div>
        </SectionBlock>
      ))}
      <SaveBar
        dirty={textsD.dirty}
        saving={saving}
        feedback={feedback}
        validationError={validationError}
        onSave={handleSave}
        onDiscard={() => {
          setValidationError(null);
          textsD.discard();
          clearFeedback();
        }}
        onDismissFeedback={clearFeedback}
      />
    </div>
  );
}

/* ─── Composant principal ─────────────────────────────────────────────────── */

export default function AdminContent() {
  const [tab, setTab] = useState<MainTab>(() => readLastPage());
  const [dirty, setDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState<MainTab | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<SaveFeedback | null>(null);
  const [editorKey, setEditorKey] = useState(0);

  useAdminDirty(dirty);

  useEffect(() => {
    rememberLastPage(tab);
  }, [tab]);

  const requestTab = (next: MainTab) => {
    if (next === tab) return;
    if (dirty) {
      setPendingTab(next);
      return;
    }
    setResetFeedback(null);
    setTab(next);
  };

  const confirmTabChange = () => {
    if (!pendingTab) return;
    const next = pendingTab;
    setPendingTab(null);
    setDirty(false);
    setResetFeedback(null);
    setTab(next);
  };

  const handleReset = async () => {
    if (resetting) return;
    setResetting(true);
    const ok = await resetAllContent();
    setResetting(false);
    setResetOpen(false);
    if (ok) {
      setResetFeedback({ variant: "success", message: "Tous les contenus éditoriaux ont été rétablis aux valeurs par défaut." });
      setDirty(false);
      setEditorKey((key) => key + 1);
    } else {
      const detail = getStoreStatus().lastSaveError;
      setResetFeedback({
        variant: "error",
        message: "La réinitialisation a échoué." + (detail ? ` ${detail}` : ""),
      });
    }
  };

  const renderEditor = () => {
    switch (tab) {
      case "accueil":
        return <TabAccueil onDirtyChange={setDirty} />;
      case "organisation":
        return <TabOrganisation onDirtyChange={setDirty} onNavigate={requestTab} />;
      case "genese":
        return <TabGenese onDirtyChange={setDirty} />;
      case "missions":
        return <TabMissions onDirtyChange={setDirty} />;
      case "organigramme":
        return <TabOrganigramme onDirtyChange={setDirty} />;
      case "infrastructures":
        return <TabInfra onDirtyChange={setDirty} />;
      case "formations":
        return <TabFormations onDirtyChange={setDirty} />;
      case "recherche":
        return <TabRecherche onDirtyChange={setDirty} onNavigate={requestTab} />;
      case "publications":
        return <TabPublications onDirtyChange={setDirty} />;
      case "cooperation":
        return <TabCooperation onDirtyChange={setDirty} />;
      case "actualites":
        return <TabActualites onDirtyChange={setDirty} />;
      case "concours":
        return <TabConcours onDirtyChange={setDirty} />;
      case "mediatheque":
        return <TabMediatheque onDirtyChange={setDirty} onNavigate={requestTab} />;
      case "contact":
      case "forum":
      case "mentions-legales":
      case "confidentialite":
      case "reseaux-sociaux":
        return <TabTextPage tab={tab} onDirtyChange={setDirty} />;
    }
  };

  const headerValue = {
    pageSelector: <PageSwitcher current={tab} onSelect={requestTab} />,
    previewHref: PREVIEW_PATHS[tab],
  };

  return (
    <div className="min-w-0">
      <EditorHeaderContext.Provider value={headerValue}>
        <section className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-[12.5px] font-medium text-ink-500">Page à éditer :</span>
              <PageSwitcher current={tab} onSelect={requestTab} />
            </div>
            <a
              href={PREVIEW_PATHS[tab]}
              target="_blank"
              rel="noopener noreferrer"
              className="adm-btn adm-btn-secondary adm-btn-sm shrink-0"
            >
              <span>Voir la page publique</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          <div key={`${tab}-${editorKey}`}>{renderEditor()}</div>

          <div className="mt-6 rounded-lg border border-[#e5e8ee] bg-white px-4 py-4 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:px-5">
            <div className="min-w-0">
              <h3 className="text-[13.5px] font-semibold text-ink-800">Rétablir les contenus par défaut</h3>
              <p className="mt-0.5 text-[12.5px] text-ink-500">
                Restaure les textes et listes éditoriales d&apos;origine du site.
              </p>
            </div>
            <Button
              variant="danger"
              size="sm"
              icon={<RotateCcw />}
              className="mt-3 shrink-0 sm:mt-0"
              onClick={() => setResetOpen(true)}
            >
              Réinitialiser tout
            </Button>
          </div>

          {resetFeedback && (
            <Alert variant={resetFeedback.variant} className="mt-3" onDismiss={() => setResetFeedback(null)}>
              {resetFeedback.message}
            </Alert>
          )}
        </section>
      </EditorHeaderContext.Provider>

      <ConfirmDialog
        open={pendingTab !== null}
        title="Modifications non enregistrées"
        description={
          pendingTab ? (
            <>
              Les modifications de « {PAGE_INFO[tab].label} » ne sont pas enregistrées. Si vous changez de page,
              elles seront perdues.
            </>
          ) : undefined
        }
        confirmLabel="Changer de page sans enregistrer"
        cancelLabel="Rester sur la page"
        onConfirm={confirmTabChange}
        onCancel={() => setPendingTab(null)}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Réinitialiser tous les contenus ?"
        description="Tous les contenus éditoriaux enregistrés seront remplacés par les valeurs par défaut du site."
        confirmLabel="Réinitialiser"
        cancelLabel="Annuler"
        loading={resetting}
        onConfirm={() => void handleReset()}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
