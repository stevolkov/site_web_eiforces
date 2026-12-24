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
  Building2,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  GraduationCap,
  Handshake,
  Home,
  Image as ImageIcon,
  Landmark,
  List,
  Megaphone,
  Microscope,
  Newspaper,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Undo2,
  Video,
} from "lucide-react";
import {
  getStoreStatus,
  resetAllContent,
  useConcoursStore,
  useCooperationStore,
  useDocumentsStore,
  useFormationsFondamentalStore,
  useFormationsStore,
  useFormationsThematiqueStore,
  useHomeGalleryStore,
  useHomePillarsStore,
  useHomeVideosStore,
  useInfraStore,
  useMediaStore,
  useMissionsStore,
  useNavigationStore,
  useNewsStore,
  useNotesStore,
  useOrgBoardStore,
  usePartnersStore,
  usePublicationsStore,
  useQuickLinksStore,
  useStatsStore,
  useTextsStore,
  useTimelineStore,
  useVigieStore,
} from "../../content/store";
import { sanitizeMediaUrl } from "../../security/url";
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

/* ─── Types et configuration des pages ────────────────────────────────────── */

type MainTab =
  | "accueil"
  | "organisation"
  | "infrastructures"
  | "formations"
  | "recherche"
  | "cooperation"
  | "actualites"
  | "concours"
  | "mediatheque"
  | "documents"
  | "contact"
  | "pages";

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
    description:
      "Bandeau d'ouverture, présentation du directeur général, chiffres clés et textes des sections de la page d'accueil.",
    icon: Home,
  },
  organisation: {
    label: "Organisation & missions",
    title: "Organisation & missions",
    description:
      "En-tête de la page Organisation, gouvernance, coordonnées institutionnelles, missions et objectifs.",
    icon: Landmark,
  },
  infrastructures: {
    label: "Infrastructures",
    title: "Infrastructures",
    description: "Bâtiments et équipements du campus présentés sur le site.",
    icon: Building2,
  },
  formations: {
    label: "Formations",
    title: "Formations",
    description: "En-tête de la page Formations et catalogue des programmes diplômants.",
    icon: GraduationCap,
  },
  recherche: {
    label: "Recherche & CRD",
    title: "Recherche & CRD",
    description: "Présentation du centre de recherche, publications, numéros VIGIE et notes d'éclairage.",
    icon: Microscope,
  },
  cooperation: {
    label: "Coopération",
    title: "Coopération",
    description: "En-tête de la page Coopération et liste des partenariats bilatéraux et multilatéraux.",
    icon: Handshake,
  },
  actualites: {
    label: "Actualités",
    title: "Actualités",
    description: "En-tête de la page Actualités et publication des actualités et communiqués.",
    icon: Newspaper,
  },
  concours: {
    label: "Concours",
    title: "Concours",
    description: "En-tête de la page Concours et annonces de recrutement.",
    icon: Megaphone,
  },
  mediatheque: {
    label: "Médiathèque",
    title: "Médiathèque (galerie du site)",
    description: "Fichiers multimédias affichés dans la galerie et la médiathèque du site.",
    icon: ImageIcon,
  },
  documents: {
    label: "Documents & PDF",
    title: "Documents & PDF",
    description: "Documents officiels et fiches pédagogiques proposés au téléchargement.",
    icon: FileText,
  },
  contact: {
    label: "Contact",
    title: "Contact",
    description: "Titres et coordonnées affichés sur la page Contact.",
    icon: Phone,
  },
  pages: {
    label: "Pages complémentaires & pied de page",
    title: "Pages complémentaires & pied de page",
    description:
      "Histoire, organigramme, publications, en-tête et pied de page, forum, mentions légales et page introuvable.",
    icon: FileText,
  },
};

const PAGE_GROUPS: { label: string; items: MainTab[] }[] = [
  { label: "Général", items: ["accueil", "organisation", "infrastructures", "contact"] },
  { label: "Offre et recherche", items: ["formations", "recherche", "cooperation"] },
  { label: "Vie de l'école", items: ["actualites", "concours"] },
  { label: "Ressources", items: ["mediatheque", "documents"] },
  { label: "Pages complémentaires", items: ["pages"] },
];

const PREVIEW_PATHS: Record<MainTab, string> = {
  accueil: "/",
  organisation: "/organisation",
  infrastructures: "/infrastructures",
  formations: "/formations",
  recherche: "/recherche",
  cooperation: "/cooperation",
  actualites: "/actualites",
  concours: "/concours",
  mediatheque: "/mediatheque",
  documents: "/publications",
  contact: "/contact",
  pages: "/mentions-legales",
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
    // Stockage indisponible : on reste sur la page d'accueil.
  }
  return "accueil";
}

function rememberLastPage(tab: MainTab) {
  try {
    window.localStorage.setItem(LAST_PAGE_STORAGE_KEY, tab);
  } catch {
    // Stockage indisponible : la préférence n'est simplement pas conservée.
  }
}

const INFRA_ICON_OPTIONS = [
  { value: "building", label: "Bâtiment principal" },
  { value: "bed", label: "Dortoir" },
  { value: "heart", label: "Infirmerie" },
  { value: "target", label: "Terrain de tir" },
  { value: "mountain", label: "Escalade" },
  { value: "antenna", label: "Transmission" },
];

const MEDIA_TYPE_OPTIONS = [
  { value: "photo", label: "Photo" },
  { value: "video", label: "Vidéo" },
  { value: "document", label: "Document" },
  { value: "presse", label: "Coupure de presse" },
];

const MEDIA_TYPE_LABELS: Record<string, string> = {
  photo: "Photo",
  image: "Photo",
  video: "Vidéo",
  document: "Document",
  presse: "Coupure de presse",
};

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

function hasMeaningfulValue(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.some((entry) => hasMeaningfulValue(entry));
  if (value && typeof value === "object") return Object.values(value).some((entry) => hasMeaningfulValue(entry));
  return false;
}

function slotSlug(value: unknown): string {
  const text = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return text || "element";
}

function getItemSummary(item: Item, index: number): string {
  const candidate =
    item.title || item.name || item.label || item.text || item.theme || item.country || item.email || item.code || item.category;
  const text = typeof candidate === "string" && candidate.trim() ? candidate.trim() : `élément ${index + 1}`;
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}

function useTabDirty(dirty: boolean, onDirtyChange: (dirty: boolean) => void) {
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
}

/* ─── Briques d'interface ─────────────────────────────────────────────────── */

function Section({
  title,
  description,
  action,
  children,
}: {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      data-adm-section={title || undefined}
      className="adm-section-anchor border-b border-[#e5e8ee] px-4 py-5 last:border-b-0 sm:px-6 sm:py-6"
    >
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-ink-900">{title}</h3>}
            {description && (
              <div className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-500">{description}</div>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

function EditorShell({
  title,
  description,
  dirty,
  saving,
  feedback,
  onSave,
  onDiscard,
  children,
}: {
  title: string;
  description: string;
  dirty: boolean;
  saving: boolean;
  feedback: SaveFeedback | null;
  onSave: () => void;
  onDiscard: () => void;
  children: ReactNode;
}) {
  const chrome = useContext(EditorHeaderContext);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [sections, setSections] = useState<{ id: string; label: string }[]>([]);
  const [discardOpen, setDiscardOpen] = useState(false);

  useEffect(() => {
    const root = bodyRef.current;
    if (!root) return;
    const refresh = () => {
      const found: { id: string; label: string }[] = [];
      root.querySelectorAll<HTMLElement>("[data-adm-section]").forEach((element, index) => {
        const label = element.dataset.admSection || `Section ${index + 1}`;
        if (!element.id) element.id = `adm-editor-section-${index}`;
        found.push({ id: element.id, label });
      });
      setSections(found);
    };
    refresh();
    const observer = new MutationObserver(refresh);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const jumpToSection = (id: string) => {
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    target.focus?.({ preventScroll: true });
  };

  const confirmed = !dirty && feedback?.variant === "success";

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-[18px] font-semibold leading-snug tracking-[-0.015em] text-ink-900">{title}</h2>
        <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-500">{description}</p>
      </div>

      <div className="adm-panel">
        <div className="sticky top-16 z-20 rounded-t-[8px] border-b border-[#e5e8ee] bg-white/95 px-3 py-2.5 backdrop-blur sm:px-5">
          <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {chrome?.pageSelector}
              {sections.length > 1 && (
                <div className="relative inline-flex min-w-0 items-center">
                  <List
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400"
                    aria-hidden="true"
                  />
                  <select
                    aria-label="Aller à la section"
                    className="adm-select adm-select-compact adm-section-jump"
                    value=""
                    onChange={(event) => jumpToSection(event.target.value)}
                  >
                    <option value="">Aller à la section…</option>
                    {sections.map((section) => (
                      <option key={section.id} value={section.id}>
                        {section.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {chrome?.previewHref && (
                <a
                  href={chrome.previewHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="adm-btn adm-btn-secondary adm-btn-sm"
                >
                  <ExternalLink aria-hidden="true" />
                  <span>Voir la page publique</span>
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
              <div className="flex items-center gap-2 text-[12.5px]" aria-live="polite">
                {dirty ? (
                  <>
                    <span className="h-1.5 w-1.5 rounded-full bg-[#d97706]" aria-hidden="true" />
                    <span className="font-medium text-[#92400e]">Modifications non enregistrées</span>
                  </>
                ) : confirmed ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#15803d]" aria-hidden="true" />
                    <span className="font-medium text-[#15803d]">Enregistrement confirmé</span>
                  </>
                ) : (
                  <>
                    <span className="h-1.5 w-1.5 rounded-full bg-[#b6bfd0]" aria-hidden="true" />
                    <span className="text-ink-500">Aucune modification en attente</span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Undo2 />}
                  onClick={() => setDiscardOpen(true)}
                  disabled={!dirty || saving}
                  title="Abandonner les modifications non enregistrées"
                >
                  Annuler
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Save />}
                  loading={saving}
                  onClick={onSave}
                  disabled={!dirty}
                >
                  Enregistrer et publier
                </Button>
              </div>
            </div>
          </div>
        </div>

        {feedback && (
          <div className="border-b border-[#e5e8ee] px-4 py-3 sm:px-5">
            <Alert variant={feedback.variant}>{feedback.message}</Alert>
          </div>
        )}

        <div ref={bodyRef}>{children}</div>
      </div>

      <ConfirmDialog
        open={discardOpen}
        title="Abandonner les modifications ?"
        description="Les modifications non enregistrées de cette page seront définitivement perdues."
        confirmLabel="Abandonner les modifications"
        cancelLabel="Continuer la modification"
        tone="danger"
        onConfirm={() => {
          setDiscardOpen(false);
          onDiscard();
        }}
        onCancel={() => setDiscardOpen(false)}
      />
    </div>
  );
}

function ListManager({
  title,
  description,
  items,
  onSave,
  renderRow,
  emptyItem,
  renderForm,
  emptyLabel = "Aucun élément pour le moment.",
  validate,
}: {
  title: string;
  description?: ReactNode;
  items: Item[];
  onSave: (items: Item[]) => void;
  renderRow: (item: Item) => ReactNode;
  emptyItem: Item;
  renderForm: (item: Item, onChange: (item: Item) => void) => ReactNode;
  emptyLabel?: string;
  validate?: (item: Item) => string | null;
}) {
  const [editor, setEditor] = useState<{ index: number | null; item: Item } | null>(null);
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const formId = useId();

  const openCreate = () => {
    setFormError(null);
    setEditor({ index: null, item: { ...emptyItem } });
  };
  const openEdit = (item: Item, index: number) => {
    setFormError(null);
    setEditor({ index, item: { ...item } });
  };
  const closeEditor = () => {
    setEditor(null);
    setFormError(null);
  };
  const handleSubmit = () => {
    if (!editor) return;
    const validationError = validate
      ? validate(editor.item)
      : hasMeaningfulValue(editor.item)
        ? null
        : "Renseignez au moins un champ avant de valider.";
    if (validationError) {
      setFormError(validationError);
      return;
    }
    const next = [...items];
    if (editor.index === null) next.unshift(editor.item);
    else next[editor.index] = editor.item;
    onSave(next);
    closeEditor();
  };
  const confirmDelete = () => {
    if (deleteIndex === null) return;
    onSave(items.filter((_, index) => index !== deleteIndex));
    setDeleteIndex(null);
  };

  return (
    <>
      <Section
        title={title}
        description={description}
        action={
          <Button size="sm" variant="secondary" icon={<Plus />} onClick={openCreate}>
            Ajouter
          </Button>
        }
      >
        {items.length === 0 ? (
          <div className="rounded-md border border-dashed border-[#d5d9e2] bg-[#fafbfc] px-4 py-6 text-center">
            <p className="text-[13px] text-ink-500">{emptyLabel}</p>
          </div>
        ) : (
          <ul className="divide-y divide-[#eef0f4] overflow-hidden rounded-md border border-[#e5e8ee] bg-white">
            {items.map((item, index) => (
              <li
                key={typeof item.id === "string" || typeof item.id === "number" ? item.id : index}
                className="flex items-start gap-3 px-3 py-2.5 transition-colors hover:bg-[#fafbfc] sm:px-4"
              >
                <div className="min-w-0 flex-1 py-0.5">{renderRow(item)}</div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    className="adm-icon-btn"
                    onClick={() => openEdit(item, index)}
                    aria-label={`Modifier : ${getItemSummary(item, index)}`}
                    title="Modifier"
                  >
                    <Pencil />
                  </button>
                  <button
                    type="button"
                    className="adm-icon-btn adm-icon-danger"
                    onClick={() => setDeleteIndex(index)}
                    aria-label={`Supprimer : ${getItemSummary(item, index)}`}
                    title="Supprimer"
                  >
                    <Trash2 />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Modal
        open={editor !== null}
        onClose={closeEditor}
        title={editor?.index === null ? `Ajouter — ${title}` : `Modifier — ${title}`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={closeEditor}>
              Annuler
            </Button>
            <Button type="submit" form={formId} variant="primary" icon={<Save />}>
              Valider
            </Button>
          </>
        }
      >
        {editor && (
          <form
            id={formId}
            onSubmit={(event) => {
              event.preventDefault();
              handleSubmit();
            }}
            className="space-y-4"
          >
            {formError && <Alert variant="error">{formError}</Alert>}
            {renderForm(editor.item, (next) => {
              setFormError(null);
              setEditor({ index: editor.index, item: next });
            })}
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={deleteIndex !== null}
        title="Retirer cet élément ?"
        description={
          deleteIndex !== null ? (
            <>
              L'élément « {getItemSummary(items[deleteIndex] ?? {}, deleteIndex)} » sera retiré de la liste. Enregistrez la
              page pour appliquer la suppression.
            </>
          ) : undefined
        }
        confirmLabel="Retirer de la liste"
        cancelLabel="Annuler"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteIndex(null)}
      />
    </>
  );
}

function LinesField({
  label,
  values,
  onChange,
  rows = 4,
  hint,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  rows?: number;
  hint?: string;
}) {
  const [raw, setRaw] = useState(() => (values || []).join("\n"));
  return (
    <TextAreaField
      label={label}
      hint={hint}
      rows={rows}
      value={raw}
      onChange={(event) => {
        const next = event.target.value;
        setRaw(next);
        onChange(
          next
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean),
        );
      }}
    />
  );
}

function MediaThumb({ item }: { item: Item }) {
  const url = sanitizeMediaUrl(item.src || item.url);
  const isImage = item.type === "photo" || item.type === "image";
  if (isImage && url) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        className="h-11 w-14 shrink-0 rounded border border-[#e5e8ee] bg-[#f6f7f9] object-cover"
      />
    );
  }
  const Icon = item.type === "video" ? Video : FileText;
  return (
    <span className="flex h-11 w-14 shrink-0 items-center justify-center rounded border border-[#e5e8ee] bg-[#f6f7f9] text-ink-400">
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

function concoursTone(tag: string): "blue" | "green" | "neutral" {
  if (tag === "À venir") return "blue";
  if (tag === "Continu") return "green";
  return "neutral";
}

type TabProps = { onDirtyChange: (dirty: boolean) => void };

/* ─── Page : Accueil ──────────────────────────────────────────────────────── */

function TabAccueil({ onDirtyChange }: TabProps) {
  const { texts, saveTexts } = useTextsStore();
  const { stats, saveStats } = useStatsStore();
  const textDraft = useDraft<Record<string, string>>(texts);
  const statsDraft = useDraft<Item[]>(stats);
  const save = useEditorSave();
  const dirty = textDraft.dirty || statsDraft.dirty;
  useTabDirty(dirty, onDirtyChange);

  const set = (key: string, value: string) => textDraft.setValue((previous) => ({ ...previous, [key]: value }));

  const updateStat = (index: number, patch: Partial<Item>) => {
    statsDraft.setValue((previous) =>
      previous.map((stat, statIndex) => (statIndex === index ? { ...stat, ...patch } : stat)),
    );
  };

  const handleSave = () => {
    void save.run([
      saveTask("Textes de la page d'accueil", textDraft, saveTexts),
      saveTask("Chiffres clés", statsDraft, saveStats),
    ]);
  };
  const handleDiscard = () => {
    textDraft.discard();
    statsDraft.discard();
    save.clearFeedback();
  };

  return (
    <EditorShell
      title={PAGE_INFO.accueil.title}
      description={PAGE_INFO.accueil.description}
      dirty={dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={handleSave}
      onDiscard={handleDiscard}
    >
      <Section
        title="Bandeau d'ouverture"
        description="Titre, texte d'accroche et grande image affichés en haut de la page d'accueil."
      >
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre principal"
            value={textDraft.value.hero_title || ""}
            onChange={(event) => set("hero_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre ou accroche"
            rows={3}
            value={textDraft.value.hero_subtitle || ""}
            onChange={(event) => set("hero_subtitle", event.target.value)}
          />
          <ImageField
            label="Grande image du bandeau"
            value={textDraft.value.hero_image || ""}
            onChange={(value) => set("hero_image", value)}
            slotId="accueil.hero_image"
            pageKey="accueil"
            slotLabel="Grande image du bandeau"
            recommendedSize="1600 × 1000 px (paysage)"
          />
          <TextField
            label="Description de l'image du bandeau (accessibilité)"
            value={textDraft.value.hero_image_alt || ""}
            onChange={(event) => set("hero_image_alt", event.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Présentation de l'école"
        description="Texte et image de la section de présentation institutionnelle sur la page d'accueil."
      >
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Sur-titre"
            value={textDraft.value.home_intro_eyebrow || ""}
            onChange={(event) => set("home_intro_eyebrow", event.target.value)}
          />
          <TextField
            label="Titre"
            value={textDraft.value.home_intro_title || ""}
            onChange={(event) => set("home_intro_title", event.target.value)}
          />
          <TextAreaField
            label="Paragraphe"
            rows={3}
            value={textDraft.value.home_intro_paragraph || ""}
            onChange={(event) => set("home_intro_paragraph", event.target.value)}
          />
          <ImageField
            label="Image de la présentation"
            value={textDraft.value.home_intro_image || ""}
            onChange={(value) => set("home_intro_image", value)}
            slotId="accueil.home_intro_image"
            pageKey="accueil"
            slotLabel="Image de la présentation"
            recommendedSize="1200 × 900 px (paysage 4:3)"
            previewAspect="4 / 3"
          />
          <TextField
            label="Description de l'image (accessibilité)"
            value={textDraft.value.home_intro_image_alt || ""}
            onChange={(event) => set("home_intro_image_alt", event.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Présentation du directeur général"
        description="Informations, citation et photo affichées dans la section de présentation du directeur général."
      >
        <div className="max-w-3xl space-y-4">
          <div className="grid gap-4 xl:grid-cols-3">
            <TextField
              label="Grade"
              value={textDraft.value.dg_grade || ""}
              onChange={(event) => set("dg_grade", event.target.value)}
            />
            <TextField
              label="Nom complet"
              value={textDraft.value.dg_name || ""}
              onChange={(event) => set("dg_name", event.target.value)}
            />
            <TextField
              label="Titre ou fonction"
              value={textDraft.value.dg_title || ""}
              onChange={(event) => set("dg_title", event.target.value)}
            />
          </div>
          <ImageField
            label="Photo du directeur général"
            value={textDraft.value.dg_photo || ""}
            onChange={(value) => set("dg_photo", value)}
            slotId="accueil.dg_photo"
            pageKey="accueil"
            slotLabel="Photo du directeur général"
            recommendedSize="600 × 750 px (portrait 4:5)"
            previewAspect="4 / 5"
          />
          <TextAreaField
            label="Mot du directeur général"
            rows={3}
            value={textDraft.value.dg_word || ""}
            onChange={(event) => set("dg_word", event.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Chiffres clés"
        description="Statistiques mises en avant sur la page d'accueil : valeur, suffixe éventuel (ex. « + ») et libellé."
      >
        <div className="max-w-3xl space-y-3">
          {(statsDraft.value as Item[]).map((stat, index) => (
            <div
              key={index}
              className="grid gap-3 rounded-md border border-[#eef0f4] p-3 sm:grid-cols-[120px_110px_minmax(0,1fr)] sm:items-end"
            >
              <TextField
                label="Valeur"
                type="number"
                value={stat.value ?? 0}
                onChange={(event) =>
                  updateStat(index, { value: event.target.value === "" ? 0 : Number(event.target.value) })
                }
              />
              <TextField
                label="Suffixe"
                placeholder="+"
                value={stat.suffix || ""}
                onChange={(event) => updateStat(index, { suffix: event.target.value })}
              />
              <TextField
                label="Libellé"
                value={stat.label || ""}
                onChange={(event) => updateStat(index, { label: event.target.value })}
              />
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Textes des sections"
        description="Titres et descriptions des sections Formations et CRD affichées sur la page d'accueil."
      >
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la section Formations"
            value={textDraft.value.missions_section_title || ""}
            onChange={(event) => set("missions_section_title", event.target.value)}
          />
          <TextAreaField
            label="Description de la section Formations"
            rows={3}
            value={textDraft.value.missions_section_desc || ""}
            onChange={(event) => set("missions_section_desc", event.target.value)}
          />
          <TextField
            label="Titre de la section CRD"
            value={textDraft.value.crd_section_title || ""}
            onChange={(event) => set("crd_section_title", event.target.value)}
          />
          <TextAreaField
            label="Description de la section CRD"
            rows={3}
            value={textDraft.value.crd_section_desc || ""}
            onChange={(event) => set("crd_section_desc", event.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Informations générales du site"
        description="Nom, slogan et description utilisés par le site et les moteurs de recherche."
      >
        <div className="max-w-3xl space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Nom du site"
              value={textDraft.value.site_name || ""}
              onChange={(event) => set("site_name", event.target.value)}
            />
            <TextField
              label="Slogan"
              value={textDraft.value.site_slogan || ""}
              onChange={(event) => set("site_slogan", event.target.value)}
            />
          </div>
          <TextAreaField
            label="Description du site"
            rows={2}
            value={textDraft.value.site_description || ""}
            onChange={(event) => set("site_description", event.target.value)}
          />
        </div>
      </Section>
    </EditorShell>
  );
}

/* ─── Page : Organisation & missions ──────────────────────────────────────── */

function TabOrganisation({ onDirtyChange }: TabProps) {
  const { texts, saveTexts } = useTextsStore();
  const { missions, saveMissions } = useMissionsStore();
  const textDraft = useDraft<Record<string, string>>(texts);
  const missionsDraft = useDraft<Item>(missions);
  const save = useEditorSave();
  const dirty = textDraft.dirty || missionsDraft.dirty;
  useTabDirty(dirty, onDirtyChange);

  const set = (key: string, value: string) => textDraft.setValue((previous) => ({ ...previous, [key]: value }));

  const handleSave = () => {
    void save.run([
      saveTask("Textes de la page Organisation", textDraft, saveTexts),
      saveTask("Missions et objectifs", missionsDraft, saveMissions),
    ]);
  };
  const handleDiscard = () => {
    textDraft.discard();
    missionsDraft.discard();
    save.clearFeedback();
  };

  return (
    <EditorShell
      title={PAGE_INFO.organisation.title}
      description={PAGE_INFO.organisation.description}
      dirty={dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={handleSave}
      onDiscard={handleDiscard}
    >
      <Section title="En-tête de la page Organisation">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page"
            value={textDraft.value.org_title || ""}
            onChange={(event) => set("org_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre"
            rows={2}
            value={textDraft.value.org_subtitle || ""}
            onChange={(event) => set("org_subtitle", event.target.value)}
          />
          <TextAreaField
            label="Texte d'introduction"
            rows={4}
            value={textDraft.value.org_intro || ""}
            onChange={(event) => set("org_intro", event.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Gouvernance"
        description="Noms et fonctions des responsables affichés sur les pages Organisation et Organigramme."
      >
        <div className="max-w-3xl space-y-5">
          <div>
            <h4 className="mb-2 text-[13px] font-semibold text-ink-700">Directeur général</h4>
            <TextField
              label="Nom complet"
              value={textDraft.value.dg_full_name || ""}
              onChange={(event) => set("dg_full_name", event.target.value)}
            />
          </div>
          <div>
            <h4 className="mb-2 text-[13px] font-semibold text-ink-700">Directeur général adjoint</h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Nom"
                value={textDraft.value.dga_name || ""}
                onChange={(event) => set("dga_name", event.target.value)}
              />
              <TextField
                label="Fonction"
                value={textDraft.value.dga_role || ""}
                onChange={(event) => set("dga_role", event.target.value)}
              />
            </div>
          </div>
          <div>
            <h4 className="mb-2 text-[13px] font-semibold text-ink-700">Responsable des études</h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Nom"
                value={textDraft.value.studies_name || ""}
                onChange={(event) => set("studies_name", event.target.value)}
              />
              <TextField
                label="Fonction"
                value={textDraft.value.studies_role || ""}
                onChange={(event) => set("studies_role", event.target.value)}
              />
            </div>
          </div>
        </div>
      </Section>

      <Section title="Coordonnées institutionnelles">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Adresse du siège"
            value={textDraft.value.contact_address || ""}
            onChange={(event) => set("contact_address", event.target.value)}
          />
          <TextField
            label="Campus"
            value={textDraft.value.contact_campus || ""}
            onChange={(event) => set("contact_campus", event.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Téléphone principal"
              value={textDraft.value.contact_phone || ""}
              onChange={(event) => set("contact_phone", event.target.value)}
            />
            <TextField
              label="E-mail principal"
              value={textDraft.value.contact_email || ""}
              onChange={(event) => set("contact_email", event.target.value)}
            />
          </div>
          <TextField
            label="E-mail candidatures"
            value={textDraft.value.contact_email2 || ""}
            onChange={(event) => set("contact_email2", event.target.value)}
          />
        </div>
      </Section>

      <Section title="En-tête de la page Missions">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page Missions"
            value={textDraft.value.missions_page_title || ""}
            onChange={(event) => set("missions_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre de la page Missions"
            rows={2}
            value={textDraft.value.missions_page_subtitle || ""}
            onChange={(event) => set("missions_page_subtitle", event.target.value)}
          />
        </div>
      </Section>

      <ListManager
        title="Missions de l'école"
        description="Texte de chacune des cinq missions présentées sur la page Missions."
        items={((missionsDraft.value.tasks as string[]) || []).map((task) => ({ text: task }))}
        onSave={(items) =>
          missionsDraft.setValue((previous) => ({ ...previous, tasks: items.map((item) => item.text) }))
        }
        renderRow={(item) => <p className="text-[13.5px] leading-relaxed text-ink-700 line-clamp-2">{item.text}</p>}
        emptyItem={{ text: "" }}
        emptyLabel="Aucune mission enregistrée."
        validate={(item) => (String(item.text || "").trim() ? null : "Le texte de la mission est obligatoire.")}
        renderForm={(item, onChange) => (
          <TextAreaField
            label="Texte de la mission"
            rows={4}
            value={item.text || ""}
            onChange={(event) => onChange({ ...item, text: event.target.value })}
          />
        )}
      />

      <ListManager
        title="Triple objectif (piliers)"
        description="Titre et description de chaque pilier de l'école."
        items={(missionsDraft.value.pillars as Item[]) || []}
        onSave={(items) => missionsDraft.setValue((previous) => ({ ...previous, pillars: items }))}
        renderRow={(item) => (
          <div>
            <p className="text-[13.5px] font-medium text-ink-800">{item.title}</p>
            <p className="mt-0.5 text-[12.5px] text-ink-500 line-clamp-2">{item.desc}</p>
          </div>
        )}
        emptyItem={{ title: "", desc: "" }}
        emptyLabel="Aucun pilier enregistré."
        validate={(item) => (String(item.title || "").trim() ? null : "Le titre du pilier est obligatoire.")}
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Titre"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
            <TextAreaField
              label="Description"
              rows={3}
              value={item.desc || ""}
              onChange={(event) => onChange({ ...item, desc: event.target.value })}
            />
          </>
        )}
      />
    </EditorShell>
  );
}

/* ─── Page : Infrastructures ──────────────────────────────────────────────── */

function TabInfra({ onDirtyChange }: TabProps) {
  const { texts, saveTexts } = useTextsStore();
  const { infra, saveInfra } = useInfraStore();
  const textDraft = useDraft<Record<string, string>>(texts);
  const infraDraft = useDraft<Item[]>(infra);
  const save = useEditorSave();
  const dirty = textDraft.dirty || infraDraft.dirty;
  useTabDirty(dirty, onDirtyChange);

  const set = (key: string, value: string) => textDraft.setValue((previous) => ({ ...previous, [key]: value }));
  const iconLabel = (value: string) => INFRA_ICON_OPTIONS.find((option) => option.value === value)?.label || value;

  return (
    <EditorShell
      title={PAGE_INFO.infrastructures.title}
      description={PAGE_INFO.infrastructures.description}
      dirty={dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={() => {
        void save.run([
          saveTask("Textes de la page Infrastructures", textDraft, saveTexts),
          saveTask("Infrastructures", infraDraft, saveInfra),
        ]);
      }}
      onDiscard={() => {
        textDraft.discard();
        infraDraft.discard();
        save.clearFeedback();
      }}
    >
      <Section
        title="Présentation du campus"
        description="Titre, texte et image de présentation du campus d'Awaé."
      >
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page"
            value={textDraft.value.infra_page_title || ""}
            onChange={(event) => set("infra_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre"
            rows={2}
            value={textDraft.value.infra_page_subtitle || ""}
            onChange={(event) => set("infra_page_subtitle", event.target.value)}
          />
          <TextField
            label="Titre de la section campus"
            value={textDraft.value.infra_campus_title || ""}
            onChange={(event) => set("infra_campus_title", event.target.value)}
          />
          <TextAreaField
            label="Texte de la section campus"
            rows={3}
            value={textDraft.value.infra_campus_text || ""}
            onChange={(event) => set("infra_campus_text", event.target.value)}
          />
          <ImageField
            label="Image du campus"
            value={textDraft.value.infra_image || ""}
            onChange={(value) => set("infra_image", value)}
            slotId="infrastructures.infra_image"
            pageKey="infrastructures"
            slotLabel="Image du campus"
            recommendedSize="1400 × 800 px (paysage 16:9)"
          />
          <TextField
            label="Description de l'image (accessibilité)"
            value={textDraft.value.infra_image_alt || ""}
            onChange={(event) => set("infra_image_alt", event.target.value)}
          />
        </div>
      </Section>

      <ListManager
        title="Bâtiments et équipements"
        description="Capacité et équipement de chaque infrastructure du campus. Les coordonnées générales se modifient dans les pages Organisation ou Contact."
        items={infraDraft.value as Item[]}
        onSave={(items) => infraDraft.setValue(items)}
        renderRow={(item) => (
          <div>
            <p className="text-[13.5px] font-medium text-ink-800">{item.name}</p>
            <p className="mt-0.5 text-[12.5px] text-ink-500">
              {item.capacity ? `${item.capacity} · ` : ""}
              {iconLabel(item.icon)}
            </p>
          </div>
        )}
        emptyItem={{ name: "", capacity: "", icon: "building" }}
        emptyLabel="Aucune infrastructure enregistrée."
        validate={(item) =>
          String(item.name || "").trim() ? null : "Le nom de l'infrastructure est obligatoire."
        }
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Nom de l'infrastructure"
              value={item.name || ""}
              onChange={(event) => onChange({ ...item, name: event.target.value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Capacité ou description courte"
                value={item.capacity || ""}
                onChange={(event) => onChange({ ...item, capacity: event.target.value })}
              />
              <SelectField
                label="Équipement représenté"
                value={item.icon || "building"}
                options={INFRA_ICON_OPTIONS}
                onChange={(event) => onChange({ ...item, icon: event.target.value })}
              />
            </div>
          </>
        )}
      />
    </EditorShell>
  );
}

/* ─── Page : Formations ───────────────────────────────────────────────────── */

function TabFormations({ onDirtyChange }: TabProps) {
  const { texts, saveTexts } = useTextsStore();
  const { formations, saveFormations } = useFormationsStore();
  const { fondamental, saveFondamental } = useFormationsFondamentalStore();
  const { thematique, saveThematique } = useFormationsThematiqueStore();
  const textDraft = useDraft<Record<string, string>>(texts);
  const formationsDraft = useDraft<Item[]>(formations);
  const fondamentalDraft = useDraft<Item>(fondamental);
  const thematiqueDraft = useDraft<string[]>(thematique);
  const save = useEditorSave();
  const dirty =
    textDraft.dirty || formationsDraft.dirty || fondamentalDraft.dirty || thematiqueDraft.dirty;
  useTabDirty(dirty, onDirtyChange);

  const handleSave = () => {
    void save.run([
      saveTask("Textes de la page Formations", textDraft, saveTexts),
      saveTask("Programmes de formation", formationsDraft, saveFormations),
      saveTask("Enseignement fondamental", fondamentalDraft, saveFondamental),
      saveTask("Enseignement thématique", thematiqueDraft, saveThematique),
    ]);
  };
  const handleDiscard = () => {
    textDraft.discard();
    formationsDraft.discard();
    fondamentalDraft.discard();
    thematiqueDraft.discard();
    save.clearFeedback();
  };

  return (
    <EditorShell
      title={PAGE_INFO.formations.title}
      description={PAGE_INFO.formations.description}
      dirty={dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={handleSave}
      onDiscard={handleDiscard}
    >
      <Section title="En-tête de la page Formations">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page"
            value={textDraft.value.formations_page_title || ""}
            onChange={(event) => textDraft.setValue((previous) => ({ ...previous, formations_page_title: event.target.value }))}
          />
          <TextAreaField
            label="Sous-titre"
            rows={2}
            value={textDraft.value.formations_page_subtitle || ""}
            onChange={(event) =>
              textDraft.setValue((previous) => ({ ...previous, formations_page_subtitle: event.target.value }))
            }
          />
        </div>
      </Section>

      <ListManager
        title="Programmes diplômants"
        description="Catalogue des formations supérieures : BESS, DEMFS, SCUS et autres programmes."
        items={formationsDraft.value as Item[]}
        onSave={(items) => formationsDraft.setValue(items)}
        renderRow={(item) => (
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="rounded bg-[#f1f4fa] px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#1739aa]">
              {item.code}
            </span>
            <span className="text-[13.5px] font-medium text-ink-800">{item.title}</span>
            <span className="text-[12px] text-ink-500">
              {[item.level, item.duration].filter(Boolean).join(" · ")}
            </span>
          </div>
        )}
        emptyItem={{ code: "", title: "", level: "Stratégique", duration: "6 mois", desc: "", outcomes: [], tuition: "" }}
        emptyLabel="Aucun programme enregistré."
        validate={(item) =>
          String(item.code || "").trim() && String(item.title || "").trim()
            ? null
            : "Le code et l'intitulé du programme sont obligatoires."
        }
        renderForm={(item, onChange) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Code"
                placeholder="BESS"
                value={item.code || ""}
                onChange={(event) => onChange({ ...item, code: event.target.value })}
              />
              <TextField
                label="Niveau"
                placeholder="Stratégique"
                value={item.level || ""}
                onChange={(event) => onChange({ ...item, level: event.target.value })}
              />
            </div>
            <TextField
              label="Intitulé complet"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Durée"
                value={item.duration || ""}
                onChange={(event) => onChange({ ...item, duration: event.target.value })}
              />
              <TextField
                label="Frais d'inscription"
                value={item.tuition || ""}
                onChange={(event) => onChange({ ...item, tuition: event.target.value })}
              />
            </div>
            <TextAreaField
              label="Description"
              rows={3}
              value={item.desc || ""}
              onChange={(event) => onChange({ ...item, desc: event.target.value })}
            />
            <LinesField
              label="Compétences clés"
              hint="Une compétence par ligne."
              rows={4}
              values={(item.outcomes as string[]) || []}
              onChange={(values) => onChange({ ...item, outcomes: values })}
            />
          </>
        )}
      />

      <Section title="En-tête de l'enseignement fondamental">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre"
            value={textDraft.value.formations_fondamental_title || ""}
            onChange={(event) =>
              textDraft.setValue((previous) => ({ ...previous, formations_fondamental_title: event.target.value }))
            }
          />
          <TextAreaField
            label="Introduction"
            rows={2}
            value={textDraft.value.formations_fondamental_intro || ""}
            onChange={(event) =>
              textDraft.setValue((previous) => ({ ...previous, formations_fondamental_intro: event.target.value }))
            }
          />
        </div>
      </Section>

      <ListManager
        title="Enseignement fondamental — ordre public"
        description="Stages spécialisés en ordre public."
        items={((fondamentalDraft.value as Item).ordrePublic as Item[]) || []}
        onSave={(items) => fondamentalDraft.setValue((previous) => ({ ...previous, ordrePublic: items }))}
        renderRow={(item) => (
          <div className="min-w-0">
            <span className="mr-2 rounded bg-[#f1f4fa] px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#1739aa]">
              {item.code}
            </span>
            <span className="text-[13.5px] font-medium text-ink-800">{item.title}</span>
          </div>
        )}
        emptyItem={{ code: "", title: "" }}
        emptyLabel="Aucun stage enregistré."
        validate={(item) =>
          String(item.code || "").trim() && String(item.title || "").trim()
            ? null
            : "Le code et l'intitulé du stage sont obligatoires."
        }
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Code"
              value={item.code || ""}
              onChange={(event) => onChange({ ...item, code: event.target.value })}
            />
            <TextField
              label="Intitulé"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
          </>
        )}
      />

      <ListManager
        title="Enseignement fondamental — police judiciaire"
        description="Stages spécialisés en police judiciaire."
        items={((fondamentalDraft.value as Item).judiciaire as Item[]) || []}
        onSave={(items) => fondamentalDraft.setValue((previous) => ({ ...previous, judiciaire: items }))}
        renderRow={(item) => (
          <div className="min-w-0">
            <span className="mr-2 rounded bg-[#f1f4fa] px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#1739aa]">
              {item.code}
            </span>
            <span className="text-[13.5px] font-medium text-ink-800">{item.title}</span>
          </div>
        )}
        emptyItem={{ code: "", title: "" }}
        emptyLabel="Aucun stage enregistré."
        validate={(item) =>
          String(item.code || "").trim() && String(item.title || "").trim()
            ? null
            : "Le code et l'intitulé du stage sont obligatoires."
        }
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Code"
              value={item.code || ""}
              onChange={(event) => onChange({ ...item, code: event.target.value })}
            />
            <TextField
              label="Intitulé"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
          </>
        )}
      />

      <Section title="Enseignement thématique">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre"
            value={textDraft.value.formations_thematique_title || ""}
            onChange={(event) =>
              textDraft.setValue((previous) => ({ ...previous, formations_thematique_title: event.target.value }))
            }
          />
          <TextAreaField
            label="Introduction"
            rows={2}
            value={textDraft.value.formations_thematique_intro || ""}
            onChange={(event) =>
              textDraft.setValue((previous) => ({ ...previous, formations_thematique_intro: event.target.value }))
            }
          />
          <LinesField
            label="Thématiques proposées"
            hint="Une thématique par ligne."
            rows={6}
            values={thematiqueDraft.value || []}
            onChange={(values) => thematiqueDraft.setValue(values)}
          />
        </div>
      </Section>
    </EditorShell>
  );
}

/* ─── Page : Recherche & CRD ──────────────────────────────────────────────── */

function TabRecherche({ onDirtyChange }: TabProps) {
  const { texts, saveTexts } = useTextsStore();
  const { publications, savePublications } = usePublicationsStore();
  const { vigie, saveVigie } = useVigieStore();
  const { notes, saveNotes } = useNotesStore();
  const textDraft = useDraft<Record<string, string>>(texts);
  const publicationsDraft = useDraft<Item[]>(publications);
  const vigieDraft = useDraft<Item[]>(vigie);
  const notesDraft = useDraft<Item[]>(notes);
  const save = useEditorSave();
  const dirty = textDraft.dirty || publicationsDraft.dirty || vigieDraft.dirty || notesDraft.dirty;
  useTabDirty(dirty, onDirtyChange);

  const set = (key: string, value: string) => textDraft.setValue((previous) => ({ ...previous, [key]: value }));

  const handleSave = () => {
    void save.run([
      saveTask("Textes de la page Recherche", textDraft, saveTexts),
      saveTask("Publications", publicationsDraft, savePublications),
      saveTask("Numéros VIGIE", vigieDraft, saveVigie),
      saveTask("Notes d'éclairage", notesDraft, saveNotes),
    ]);
  };
  const handleDiscard = () => {
    textDraft.discard();
    publicationsDraft.discard();
    vigieDraft.discard();
    notesDraft.discard();
    save.clearFeedback();
  };

  const urlPlaceholder = "https://…/document.pdf";

  return (
    <EditorShell
      title={PAGE_INFO.recherche.title}
      description={PAGE_INFO.recherche.description}
      dirty={dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={handleSave}
      onDiscard={handleDiscard}
    >
      <Section title="En-tête de la page Recherche">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page"
            value={textDraft.value.recherche_page_title || ""}
            onChange={(event) => set("recherche_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre"
            rows={2}
            value={textDraft.value.recherche_page_subtitle || ""}
            onChange={(event) => set("recherche_page_subtitle", event.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Centre de recherche et de documentation (CRD)"
        description="Nom, sigle et présentation du CRD, axes de recherche et thèmes étudiés."
      >
        <div className="max-w-3xl space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Nom du CRD"
              value={textDraft.value.crd_name || ""}
              onChange={(event) => set("crd_name", event.target.value)}
            />
            <TextField
              label="Sigle"
              value={textDraft.value.crd_short || ""}
              onChange={(event) => set("crd_short", event.target.value)}
            />
          </div>
          <TextAreaField
            label="Description du CRD"
            rows={4}
            value={textDraft.value.crd_desc || ""}
            onChange={(event) => set("crd_desc", event.target.value)}
          />
          <TextAreaField
            label="Axes de recherche"
            hint="Un axe par ligne."
            rows={5}
            value={textDraft.value.crd_axes_raw || ""}
            onChange={(event) => set("crd_axes_raw", event.target.value)}
          />
          <TextAreaField
            label="Thèmes de recherche"
            hint="Un thème par ligne."
            rows={5}
            value={textDraft.value.recherche_themes_raw || ""}
            onChange={(event) => set("recherche_themes_raw", event.target.value)}
          />
        </div>
      </Section>

      <ListManager
        title="Publications"
        description="Articles, revues, notes et actes publiés par le centre de recherche."
        items={publicationsDraft.value as Item[]}
        onSave={(items) => publicationsDraft.setValue(items)}
        renderRow={(item) => (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blue">{item.type || "Publication"}</Badge>
              <span className="text-[13.5px] font-medium text-ink-800">{item.title}</span>
            </div>
            {item.desc && <p className="mt-1 text-[12.5px] text-ink-500 line-clamp-1">{item.desc}</p>}
          </div>
        )}
        emptyItem={{ type: "Note", title: "", desc: "", url: "" }}
        emptyLabel="Aucune publication enregistrée."
        validate={(item) => (String(item.title || "").trim() ? null : "Le titre de la publication est obligatoire.")}
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Type"
              hint="Périodique, Revue, Note, Colloque…"
              value={item.type || ""}
              onChange={(event) => onChange({ ...item, type: event.target.value })}
            />
            <TextField
              label="Titre"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
            <TextAreaField
              label="Description"
              rows={3}
              value={item.desc || ""}
              onChange={(event) => onChange({ ...item, desc: event.target.value })}
            />
            <TextField
              label="URL du document (PDF)"
              type="text"
              inputMode="url"
              placeholder={urlPlaceholder}
              hint="Copiez le lien public depuis la médiathèque."
              value={item.url || ""}
              onChange={(event) => onChange({ ...item, url: event.target.value })}
            />
          </>
        )}
      />

      <ListManager
        title="Numéros VIGIE"
        description="Bulletins d'analyse stratégique publiés par le CRD."
        items={vigieDraft.value as Item[]}
        onSave={(items) => vigieDraft.setValue(items)}
        renderRow={(item) => (
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="font-mono text-[12px] font-semibold text-[#1739aa]">VIGIE n°{item.num}</span>
            <span className="text-[12px] text-ink-500">{item.year}</span>
            <p className="w-full text-[13.5px] font-medium text-ink-800">{item.theme}</p>
          </div>
        )}
        emptyItem={{ num: "", year: new Date().getFullYear(), theme: "", url: "" }}
        emptyLabel="Aucun numéro VIGIE enregistré."
        validate={(item) =>
          String(item.num || "").trim() && String(item.theme || "").trim()
            ? null
            : "Le numéro et le thème du bulletin sont obligatoires."
        }
        renderForm={(item, onChange) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Numéro"
                placeholder="013"
                value={item.num || ""}
                onChange={(event) => onChange({ ...item, num: event.target.value })}
              />
              <TextField
                label="Année"
                type="number"
                value={item.year ?? ""}
                onChange={(event) =>
                  onChange({ ...item, year: event.target.value === "" ? "" : Number(event.target.value) })
                }
              />
            </div>
            <TextField
              label="Thème ou titre du numéro"
              value={item.theme || ""}
              onChange={(event) => onChange({ ...item, theme: event.target.value })}
            />
            <TextField
              label="URL du document (PDF)"
              type="text"
              inputMode="url"
              placeholder="https://…/vigie-013.pdf"
              hint="Copiez le lien public depuis la médiathèque."
              value={item.url || ""}
              onChange={(event) => onChange({ ...item, url: event.target.value })}
            />
          </>
        )}
      />

      <ListManager
        title="Notes d'éclairage"
        description="Notes courtes publiées par le CRD sur les enjeux de sécurité."
        items={notesDraft.value as Item[]}
        onSave={(items) => notesDraft.setValue(items)}
        renderRow={(item) => (
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="font-mono text-[12px] font-semibold text-[#1739aa]">{item.date}</span>
            <span className="text-[13.5px] text-ink-800">{item.theme}</span>
          </div>
        )}
        emptyItem={{ date: "", theme: "", url: "" }}
        emptyLabel="Aucune note d'éclairage enregistrée."
        validate={(item) =>
          String(item.date || "").trim() && String(item.theme || "").trim()
            ? null
            : "La date et le thème de la note sont obligatoires."
        }
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Date de publication"
              placeholder="Mars 2025"
              value={item.date || ""}
              onChange={(event) => onChange({ ...item, date: event.target.value })}
            />
            <TextField
              label="Thème ou titre de la note"
              value={item.theme || ""}
              onChange={(event) => onChange({ ...item, theme: event.target.value })}
            />
            <TextField
              label="URL du document (PDF)"
              type="text"
              inputMode="url"
              placeholder="https://…/note.pdf"
              hint="Copiez le lien public depuis la médiathèque."
              value={item.url || ""}
              onChange={(event) => onChange({ ...item, url: event.target.value })}
            />
          </>
        )}
      />
    </EditorShell>
  );
}

/* ─── Page : Coopération ──────────────────────────────────────────────────── */

function TabCooperation({ onDirtyChange }: TabProps) {
  const { texts, saveTexts } = useTextsStore();
  const { cooperation, saveCooperation } = useCooperationStore();
  const { partners, savePartners } = usePartnersStore();
  const textDraft = useDraft<Record<string, string>>(texts);
  const cooperationDraft = useDraft<Item>(cooperation);
  const partnersDraft = useDraft<Item[]>(partners);
  const save = useEditorSave();
  const dirty = textDraft.dirty || cooperationDraft.dirty || partnersDraft.dirty;
  useTabDirty(dirty, onDirtyChange);

  const set = (key: string, value: string) => textDraft.setValue((previous) => ({ ...previous, [key]: value }));

  const handleSave = () => {
    void save.run([
      saveTask("Textes de la page Coopération", textDraft, saveTexts),
      saveTask("Partenariats", cooperationDraft, saveCooperation),
      saveTask("Partenaires de la page d'accueil", partnersDraft, savePartners),
    ]);
  };
  const handleDiscard = () => {
    textDraft.discard();
    cooperationDraft.discard();
    partnersDraft.discard();
    save.clearFeedback();
  };

  const updateList = (key: "bilaterale" | "multilaterale" | "autres", items: Item[]) => {
    cooperationDraft.setValue((previous) => ({ ...previous, [key]: items }));
  };

  const renderPartnerForm = (item: Item, onChange: (item: Item) => void) => (
    <>
      <TextField
        label="Pays ou organisation"
        value={item.country || item.name || ""}
        onChange={(event) => onChange({ ...item, country: event.target.value, name: event.target.value })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Code"
          placeholder="FR, ONU…"
          value={item.code || ""}
          onChange={(event) => onChange({ ...item, code: event.target.value })}
        />
        <TextField
          label="Catégorie"
          hint="Bilateral, Multilateral…"
          value={item.tag || ""}
          onChange={(event) => onChange({ ...item, tag: event.target.value })}
        />
      </div>
      <TextAreaField
        label="Rôle ou description"
        rows={3}
        value={item.role || ""}
        onChange={(event) => onChange({ ...item, role: event.target.value })}
      />
    </>
  );

  const renderPartnerRow = (item: Item) => (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-mono text-[12px] font-semibold text-[#1739aa]">{item.code}</span>
        <span className="text-[13.5px] font-medium text-ink-800">{item.country || item.name}</span>
      </div>
      {item.role && <p className="mt-0.5 text-[12.5px] text-ink-500 line-clamp-1">{item.role}</p>}
    </div>
  );

  return (
    <EditorShell
      title={PAGE_INFO.cooperation.title}
      description={PAGE_INFO.cooperation.description}
      dirty={dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={handleSave}
      onDiscard={handleDiscard}
    >
      <Section title="En-tête de la page Coopération">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page"
            value={textDraft.value.cooperation_page_title || ""}
            onChange={(event) => set("cooperation_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre"
            rows={2}
            value={textDraft.value.cooperation_page_subtitle || ""}
            onChange={(event) => set("cooperation_page_subtitle", event.target.value)}
          />
        </div>
      </Section>

      <ListManager
        title="Partenariats bilatéraux"
        description="Accords et coopérations avec les partenaires bilatéraux."
        items={(cooperationDraft.value.bilaterale as Item[]) || []}
        onSave={(items) => updateList("bilaterale", items)}
        renderRow={renderPartnerRow}
        emptyItem={{ country: "", code: "", role: "", tag: "Bilateral" }}
        emptyLabel="Aucun partenariat bilatéral enregistré."
        validate={(item) =>
          String(item.country || item.name || "").trim() ? null : "Le pays ou l'organisation est obligatoire."
        }
        renderForm={renderPartnerForm}
      />

      <ListManager
        title="Partenariats multilatéraux"
        description="Coopérations avec les organisations et institutions multilatérales."
        items={(cooperationDraft.value.multilaterale as Item[]) || []}
        onSave={(items) => updateList("multilaterale", items)}
        renderRow={renderPartnerRow}
        emptyItem={{ country: "", code: "", role: "", tag: "Multilateral" }}
        emptyLabel="Aucun partenariat multilatéral enregistré."
        validate={(item) =>
          String(item.country || item.name || "").trim() ? null : "Le pays ou l'organisation est obligatoire."
        }
        renderForm={renderPartnerForm}
      />

      <ListManager
        title="Autres partenariats et réseaux"
        description="Réseaux, partenaires académiques et autres collaborations."
        items={(cooperationDraft.value.autres as Item[]) || []}
        onSave={(items) => updateList("autres", items)}
        renderRow={(item) => (
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13.5px] font-medium text-ink-800">{item.name}</span>
              {item.tag && <Badge tone="neutral">{item.tag}</Badge>}
            </div>
            {item.role && <p className="mt-0.5 text-[12.5px] text-ink-500 line-clamp-1">{item.role}</p>}
          </div>
        )}
        emptyItem={{ name: "", role: "", tag: "Partner" }}
        emptyLabel="Aucun autre partenariat enregistré."
        validate={(item) =>
          String(item.name || "").trim() ? null : "Le nom de l'organisation est obligatoire."
        }
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Nom de l'organisation"
              value={item.name || ""}
              onChange={(event) => onChange({ ...item, name: event.target.value })}
            />
            <TextAreaField
              label="Rôle ou description"
              rows={3}
              value={item.role || ""}
              onChange={(event) => onChange({ ...item, role: event.target.value })}
            />
            <TextField
              label="Catégorie"
              hint="Partner, Network…"
              value={item.tag || ""}
              onChange={(event) => onChange({ ...item, tag: event.target.value })}
            />
          </>
        )}
      />

      <ListManager
        title="Partenaires affichés sur la page d'accueil"
        description="Drapeaux et noms des pays et organisations présentés dans la section Coopération internationale."
        items={partnersDraft.value as Item[]}
        onSave={(items) => partnersDraft.setValue(items)}
        renderRow={(item) => (
          <div className="min-w-0">
            <p className="text-[13.5px] font-medium text-ink-800">
              {item.label} <span className="font-mono text-[11.5px] text-ink-400">({item.code})</span>
            </p>
            <p className="mt-0.5 text-[12.5px] text-ink-500 line-clamp-1">{item.role}</p>
          </div>
        )}
        emptyItem={{ code: "", label: "", role: "", since: "" }}
        emptyLabel="Aucun partenaire affiché sur la page d'accueil."
        validate={(item) =>
          String(item.code || "").trim() && String(item.label || "").trim()
            ? null
            : "Le code et le nom du partenaire sont obligatoires."
        }
        renderForm={(item, onChange) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Code"
                hint="Ex. : fr, un, eu, au, ceeac, cm, cn, us, jp"
                value={item.code || ""}
                onChange={(event) => onChange({ ...item, code: event.target.value })}
              />
              <TextField
                label="Nom affiché"
                value={item.label || ""}
                onChange={(event) => onChange({ ...item, label: event.target.value })}
              />
            </div>
            <TextField
              label="Rôle ou nature de la coopération"
              value={item.role || ""}
              onChange={(event) => onChange({ ...item, role: event.target.value })}
            />
          </>
        )}
      />
    </EditorShell>
  );
}

/* ─── Page : Actualités ───────────────────────────────────────────────────── */

function TabActualites({ onDirtyChange }: TabProps) {
  const { texts, saveTexts } = useTextsStore();
  const { news, saveNews } = useNewsStore();
  const textDraft = useDraft<Record<string, string>>(texts);
  const newsDraft = useDraft<Item[]>(news);
  const save = useEditorSave();
  const dirty = textDraft.dirty || newsDraft.dirty;
  useTabDirty(dirty, onDirtyChange);

  const set = (key: string, value: string) => textDraft.setValue((previous) => ({ ...previous, [key]: value }));

  const handleSave = () => {
    void save.run([
      saveTask("Textes de la page Actualités", textDraft, saveTexts),
      saveTask("Actualités et communiqués", newsDraft, saveNews),
    ]);
  };
  const handleDiscard = () => {
    textDraft.discard();
    newsDraft.discard();
    save.clearFeedback();
  };

  return (
    <EditorShell
      title={PAGE_INFO.actualites.title}
      description={PAGE_INFO.actualites.description}
      dirty={dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={handleSave}
      onDiscard={handleDiscard}
    >
      <Section title="En-tête de la page Actualités">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page"
            value={textDraft.value.actualites_page_title || ""}
            onChange={(event) => set("actualites_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre"
            rows={2}
            value={textDraft.value.actualites_page_subtitle || ""}
            onChange={(event) => set("actualites_page_subtitle", event.target.value)}
          />
        </div>
      </Section>

      <Section title="Opérations grand public">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la section"
            value={textDraft.value.actualites_ops_title || ""}
            onChange={(event) => set("actualites_ops_title", event.target.value)}
          />
          <TextAreaField
            label="Texte de la section"
            rows={3}
            value={textDraft.value.actualites_ops_text || ""}
            onChange={(event) => set("actualites_ops_text", event.target.value)}
          />
          <ImageField
            label="Image de la section"
            value={textDraft.value.actualites_ops_image || ""}
            onChange={(value) => set("actualites_ops_image", value)}
            slotId="actualites.ops_image"
            pageKey="actualites"
            slotLabel="Image des opérations grand public"
            recommendedSize="1200 × 800 px (paysage 3:2)"
            previewAspect="3 / 2"
          />
          <TextField
            label="Description de l'image (accessibilité)"
            value={textDraft.value.actualites_ops_image_alt || ""}
            onChange={(event) => set("actualites_ops_image_alt", event.target.value)}
          />
        </div>
      </Section>

      <ListManager
        title="Actualités et communiqués"
        description="Articles publiés dans la rubrique Actualités, y compris la VIGIE affichée en haut de page."
        items={newsDraft.value as Item[]}
        onSave={(items) => newsDraft.setValue(items)}
        renderRow={(item) => (
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-[12px] font-medium text-[#1739aa]">{item.category}</span>
              <span className="text-[12px] text-ink-400">{item.date}</span>
            </div>
            <p className="mt-0.5 text-[13.5px] font-medium text-ink-800 line-clamp-1">{item.title}</p>
            {item.excerpt && <p className="mt-0.5 text-[12.5px] text-ink-500 line-clamp-1">{item.excerpt}</p>}
          </div>
        )}
        emptyItem={{
          category: "Actualité",
          title: "",
          date: new Date().toISOString().slice(0, 10),
          excerpt: "",
          url: "",
          image: "",
        }}
        emptyLabel="Aucune actualité enregistrée."
        validate={(item) => (String(item.title || "").trim() ? null : "Le titre de l'actualité est obligatoire.")}
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Titre"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Catégorie"
                value={item.category || ""}
                onChange={(event) => onChange({ ...item, category: event.target.value })}
              />
              <TextField
                label="Date"
                type="date"
                value={item.date || ""}
                onChange={(event) => onChange({ ...item, date: event.target.value })}
              />
            </div>
            <TextAreaField
              label="Résumé ou extrait"
              rows={4}
              value={item.excerpt || ""}
              onChange={(event) => onChange({ ...item, excerpt: event.target.value })}
            />
            <TextField
              label="Lien de l'article ou du communiqué"
              type="text"
              inputMode="url"
              placeholder="https://…"
              hint="Facultatif."
              value={item.url || ""}
              onChange={(event) => onChange({ ...item, url: event.target.value })}
            />
            <ImageField
              label="Image de l'article"
              value={item.image || ""}
              onChange={(value) => onChange({ ...item, image: value })}
              slotId={`actualites.article.${slotSlug(item.id || item.title)}`}
              pageKey="actualites"
              slotLabel="Image d'article"
              recommendedSize="1200 × 675 px (paysage 16:9)"
              hint="Facultatif. Cette image illustre l'article dans la liste des actualités et sur la page d'accueil."
            />
          </>
        )}
      />
    </EditorShell>
  );
}

/* ─── Page : Concours ─────────────────────────────────────────────────────── */

function TabConcours({ onDirtyChange }: TabProps) {
  const { texts, saveTexts } = useTextsStore();
  const { concours, saveConcours } = useConcoursStore();
  const textDraft = useDraft<Record<string, string>>(texts);
  const concoursDraft = useDraft<Item[]>(concours);
  const save = useEditorSave();
  const dirty = textDraft.dirty || concoursDraft.dirty;
  useTabDirty(dirty, onDirtyChange);

  const set = (key: string, value: string) => textDraft.setValue((previous) => ({ ...previous, [key]: value }));

  const handleSave = () => {
    void save.run([
      saveTask("Textes de la page Concours", textDraft, saveTexts),
      saveTask("Concours et annonces", concoursDraft, saveConcours),
    ]);
  };
  const handleDiscard = () => {
    textDraft.discard();
    concoursDraft.discard();
    save.clearFeedback();
  };

  return (
    <EditorShell
      title={PAGE_INFO.concours.title}
      description={PAGE_INFO.concours.description}
      dirty={dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={handleSave}
      onDiscard={handleDiscard}
    >
      <Section title="En-tête de la page Concours">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page"
            value={textDraft.value.concours_page_title || ""}
            onChange={(event) => set("concours_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre"
            rows={2}
            value={textDraft.value.concours_page_subtitle || ""}
            onChange={(event) => set("concours_page_subtitle", event.target.value)}
          />
        </div>
      </Section>

      <ListManager
        title="Concours et annonces de recrutement"
        description="Avis et appels à candidature publiés sur la page Concours."
        items={concoursDraft.value as Item[]}
        onSave={(items) => concoursDraft.setValue(items)}
        renderRow={(item) => (
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <Badge tone={concoursTone(item.tag || "")}>{item.tag || "Statut"}</Badge>
            <span className="min-w-0 flex-1 text-[13.5px] font-medium text-ink-800">{item.title}</span>
            {item.deadline && <span className="text-[12px] text-ink-500">{item.deadline}</span>}
          </div>
        )}
        emptyItem={{ title: "", deadline: "", tag: "À venir", url: "" }}
        emptyLabel="Aucune annonce de concours enregistrée."
        validate={(item) => (String(item.title || "").trim() ? null : "Le titre de l'annonce est obligatoire.")}
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Titre du concours ou de l'annonce"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Date limite ou statut"
                placeholder="Voir communiqué"
                value={item.deadline || ""}
                onChange={(event) => onChange({ ...item, deadline: event.target.value })}
              />
              <TextField
                label="Catégorie"
                hint="À venir, Continu, Archivé…"
                value={item.tag || ""}
                onChange={(event) => onChange({ ...item, tag: event.target.value })}
              />
            </div>
            <TextField
              label="URL du communiqué"
              type="text"
              inputMode="url"
              placeholder="https://…"
              hint="Facultatif."
              value={item.url || ""}
              onChange={(event) => onChange({ ...item, url: event.target.value })}
            />
          </>
        )}
      />
    </EditorShell>
  );
}

/* ─── Page : Médiathèque (galerie) ────────────────────────────────────────── */

function TabMediatheque({ onDirtyChange }: TabProps) {
  const { media, saveMedia } = useMediaStore();
  const mediaDraft = useDraft<Item[]>(media);
  const save = useEditorSave();
  useTabDirty(mediaDraft.dirty, onDirtyChange);

  return (
    <EditorShell
      title={PAGE_INFO.mediatheque.title}
      description={PAGE_INFO.mediatheque.description}
      dirty={mediaDraft.dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={() => {
        void save.run([saveTask("Médiathèque", mediaDraft, saveMedia)]);
      }}
      onDiscard={() => {
        mediaDraft.discard();
        save.clearFeedback();
      }}
    >
      <ListManager
        title="Fichiers de la galerie"
        description="Pour ajouter ou téléverser des fichiers, ouvrez la page Médiathèque depuis le menu de gauche."
        items={mediaDraft.value as Item[]}
        onSave={(items) => mediaDraft.setValue(items)}
        renderRow={(item) => (
          <div className="flex min-w-0 items-center gap-3">
            <MediaThumb item={item} />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-medium text-ink-800">{item.title || item.name}</p>
              <p className="mt-0.5 truncate text-[12.5px] text-ink-500">
                {MEDIA_TYPE_LABELS[item.type] || item.type}
                {item.date ? ` · ${item.date}` : ""}
              </p>
            </div>
          </div>
        )}
        emptyItem={{ type: "photo", title: "", date: "", src: "" }}
        emptyLabel="Aucun fichier dans la galerie."
        validate={(item) =>
          String(item.title || "").trim() && String(item.src || "").trim()
            ? null
            : "Le titre et l'image ou l'URL du fichier sont obligatoires."
        }
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Titre ou légende"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Date ou mois"
                value={item.date || ""}
                onChange={(event) => onChange({ ...item, date: event.target.value })}
              />
              <SelectField
                label="Type de média"
                value={item.type || "photo"}
                options={MEDIA_TYPE_OPTIONS}
                onChange={(event) => onChange({ ...item, type: event.target.value })}
              />
            </div>
            {item.type === "photo" || item.type === "image" || !item.type ? (
              <ImageField
                label="Image"
                value={item.src || ""}
                onChange={(value) => onChange({ ...item, src: value })}
                slotId={`mediatheque.galerie.${slotSlug(item.id || item.title)}`}
                pageKey="mediatheque"
                slotLabel="Image de la galerie"
                recommendedSize="1200 × 900 px (paysage 4:3)"
                previewAspect="4 / 3"
                hint="Cette image apparaît dans la galerie du site."
              />
            ) : (
              <TextField
                label="URL du fichier"
                type="text"
                inputMode="url"
                placeholder="https://…"
                hint="Lien public vers la vidéo ou le document."
                value={item.src || ""}
                onChange={(event) => onChange({ ...item, src: event.target.value })}
              />
            )}
          </>
        )}
      />
    </EditorShell>
  );
}

/* ─── Page : Documents & PDF ──────────────────────────────────────────────── */

function TabDocuments({ onDirtyChange }: TabProps) {
  const { documents, saveDocuments } = useDocumentsStore();
  const documentsDraft = useDraft<Item[]>(documents);
  const save = useEditorSave();
  useTabDirty(documentsDraft.dirty, onDirtyChange);

  return (
    <EditorShell
      title={PAGE_INFO.documents.title}
      description={PAGE_INFO.documents.description}
      dirty={documentsDraft.dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={() => {
        void save.run([saveTask("Documents et PDF", documentsDraft, saveDocuments)]);
      }}
      onDiscard={() => {
        documentsDraft.discard();
        save.clearFeedback();
      }}
    >
      <ListManager
        title="Documents téléchargeables"
        description="Téléversez les PDF depuis la page Médiathèque, copiez leur lien public, puis collez-le dans le champ « URL du document »."
        items={documentsDraft.value as Item[]}
        onSave={(items) => documentsDraft.setValue(items)}
        renderRow={(item) => (
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={item.category === "formation" ? "green" : "blue"}>
                {item.category === "formation" ? "Fiche pédagogique" : "Document officiel"}
              </Badge>
              <span className="text-[13.5px] font-medium text-ink-800">{item.label}</span>
            </div>
            <p className={`mt-1 truncate text-[12.5px] ${item.url ? "text-ink-500" : "text-[#b45309]"}`}>
              {item.url || "Aucune URL renseignée : le document n'est pas téléchargeable."}
            </p>
          </div>
        )}
        emptyItem={{
          id: `doc-${Date.now()}`,
          category: "officiel",
          type: "PDF",
          label: "",
          description: "",
          url: "",
        }}
        emptyLabel="Aucun document enregistré."
        validate={(item) => (String(item.label || "").trim() ? null : "Le libellé du document est obligatoire.")}
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Libellé du document"
              value={item.label || ""}
              onChange={(event) => onChange({ ...item, label: event.target.value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Catégorie"
                value={item.category || "officiel"}
                options={[
                  { value: "officiel", label: "Documents officiels (Publications)" },
                  { value: "formation", label: "Fiches pédagogiques (Formations)" },
                ]}
                onChange={(event) => onChange({ ...item, category: event.target.value })}
              />
              <TextField
                label="Type ou taille"
                placeholder="PDF (1.4 Mo)"
                value={item.type || ""}
                onChange={(event) => onChange({ ...item, type: event.target.value })}
              />
            </div>
            <TextAreaField
              label="Description"
              hint="Facultatif."
              rows={2}
              value={item.description || ""}
              onChange={(event) => onChange({ ...item, description: event.target.value })}
            />
            <TextField
              label="URL du document (PDF)"
              type="text"
              inputMode="url"
              placeholder="https://…/document.pdf"
              value={item.url || ""}
              onChange={(event) => onChange({ ...item, url: event.target.value })}
            />
          </>
        )}
      />
    </EditorShell>
  );
}

/* ─── Page : Contact ──────────────────────────────────────────────────────── */

function TabContact({ onDirtyChange }: TabProps) {
  const { texts, saveTexts } = useTextsStore();
  const textDraft = useDraft<Record<string, string>>(texts);
  const save = useEditorSave();
  useTabDirty(textDraft.dirty, onDirtyChange);

  const set = (key: string, value: string) => textDraft.setValue((previous) => ({ ...previous, [key]: value }));

  return (
    <EditorShell
      title={PAGE_INFO.contact.title}
      description={PAGE_INFO.contact.description}
      dirty={textDraft.dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={() => {
        void save.run([saveTask("Textes de la page Contact", textDraft, saveTexts)]);
      }}
      onDiscard={() => {
        textDraft.discard();
        save.clearFeedback();
      }}
    >
      <Section title="En-tête de la page Contact">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page"
            value={textDraft.value.contact_page_title || ""}
            onChange={(event) => set("contact_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre"
            rows={2}
            value={textDraft.value.contact_page_subtitle || ""}
            onChange={(event) => set("contact_page_subtitle", event.target.value)}
          />
        </div>
      </Section>

      <Section
        title="Coordonnées"
        description="Ces coordonnées sont également utilisées sur la page Organisation."
      >
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Adresse du siège"
            value={textDraft.value.contact_address || ""}
            onChange={(event) => set("contact_address", event.target.value)}
          />
          <TextField
            label="Campus d'instruction (Awaé)"
            value={textDraft.value.contact_campus || ""}
            onChange={(event) => set("contact_campus", event.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Téléphone"
              value={textDraft.value.contact_phone || ""}
              onChange={(event) => set("contact_phone", event.target.value)}
            />
            <TextField
              label="E-mail principal"
              value={textDraft.value.contact_email || ""}
              onChange={(event) => set("contact_email", event.target.value)}
            />
          </div>
          <TextField
            label="E-mail candidatures"
            value={textDraft.value.contact_email2 || ""}
            onChange={(event) => set("contact_email2", event.target.value)}
          />
        </div>
      </Section>
    </EditorShell>
  );
}

/* ─── Page : Pages complémentaires & pied de page ─────────────────────────── */

const TIMELINE_COLORS = [
  { value: "primary", label: "Bleu institutionnel" },
  { value: "accent", label: "Accent" },
];

function parsePairs(raw: string): { label: string; value: string }[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split("|");
      return { label: (parts[0] || "").trim(), value: (parts[1] || "").trim() };
    })
    .filter((pair) => pair.label.length > 0);
}

function pairsToRaw(pairs: { label?: string; value?: string; href?: string; path?: string }[] | undefined): string {
  return (pairs || [])
    .map((pair) => `${pair.label || ""} | ${pair.value ?? pair.href ?? pair.path ?? ""}`)
    .join("\n");
}

function TabPages({ onDirtyChange }: TabProps) {
  const { texts, saveTexts } = useTextsStore();
  const { timeline, saveTimeline } = useTimelineStore();
  const { gallery, saveGallery } = useHomeGalleryStore();
  const { videos, saveVideos } = useHomeVideosStore();
  const { pillars, savePillars } = useHomePillarsStore();
  const { quickLinks, saveQuickLinks } = useQuickLinksStore();
  const { orgBoard, saveOrgBoard } = useOrgBoardStore();
  const { navigation, saveNavigation } = useNavigationStore();
  const textDraft = useDraft<Record<string, string>>(texts);
  const timelineDraft = useDraft<Item[]>(timeline);
  const galleryDraft = useDraft<Item[]>(gallery);
  const videosDraft = useDraft<Item[]>(videos);
  const pillarsDraft = useDraft<Item[]>(pillars);
  const quickLinksDraft = useDraft<Item[]>(quickLinks);
  const orgBoardDraft = useDraft<Item[]>(orgBoard);
  const navigationDraft = useDraft<Item[]>(navigation);
  const save = useEditorSave();

  const dirty =
    textDraft.dirty ||
    timelineDraft.dirty ||
    galleryDraft.dirty ||
    videosDraft.dirty ||
    pillarsDraft.dirty ||
    quickLinksDraft.dirty ||
    orgBoardDraft.dirty ||
    navigationDraft.dirty;
  useTabDirty(dirty, onDirtyChange);

  const set = (key: string, value: string) => textDraft.setValue((previous) => ({ ...previous, [key]: value }));

  const handleSave = () => {
    void save.run([
      saveTask("Identité, en-tête et pied de page", textDraft, saveTexts),
      saveTask("Chronologie (genèse)", timelineDraft, saveTimeline),
      saveTask("Galerie d'accueil", galleryDraft, saveGallery),
      saveTask("Vidéos d'accueil", videosDraft, saveVideos),
      saveTask("Piliers d'action", pillarsDraft, savePillars),
      saveTask("Liens rapides de l'accueil", quickLinksDraft, saveQuickLinks),
      saveTask("Conseil d'administration", orgBoardDraft, saveOrgBoard),
      saveTask("Navigation principale", navigationDraft, saveNavigation),
    ]);
  };
  const handleDiscard = () => {
    textDraft.discard();
    timelineDraft.discard();
    galleryDraft.discard();
    videosDraft.discard();
    pillarsDraft.discard();
    quickLinksDraft.discard();
    orgBoardDraft.discard();
    navigationDraft.discard();
    save.clearFeedback();
  };

  return (
    <EditorShell
      title={PAGE_INFO.pages.title}
      description={PAGE_INFO.pages.description}
      dirty={dirty}
      saving={save.saving}
      feedback={save.feedback}
      onSave={handleSave}
      onDiscard={handleDiscard}
    >
      <Section
        title="Identité de l'école"
        description="Nom complet, texte fondateur et réseaux sociaux utilisés dans l'en-tête et le pied de page."
      >
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Nom complet de l'école"
            value={textDraft.value.site_full_name || ""}
            onChange={(event) => set("site_full_name", event.target.value)}
          />
          <TextField
            label="Texte fondateur (décret)"
            value={textDraft.value.site_decree || ""}
            onChange={(event) => set("site_decree", event.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Page Facebook"
              value={textDraft.value.social_facebook || ""}
              onChange={(event) => set("social_facebook", event.target.value)}
            />
            <TextField
              label="Chaîne YouTube"
              value={textDraft.value.social_youtube || ""}
              onChange={(event) => set("social_youtube", event.target.value)}
            />
            <TextField
              label="Page LinkedIn"
              value={textDraft.value.social_linkedin || ""}
              onChange={(event) => set("social_linkedin", event.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Titre de la colonne Présentation"
              value={textDraft.value.footer_links_presentation_title || ""}
              onChange={(event) => set("footer_links_presentation_title", event.target.value)}
            />
            <TextField
              label="Titre de la colonne Formation & Recherche"
              value={textDraft.value.footer_links_activities_title || ""}
              onChange={(event) => set("footer_links_activities_title", event.target.value)}
            />
            <TextField
              label="Titre de la colonne Accès Rapide"
              value={textDraft.value.footer_links_quick_title || ""}
              onChange={(event) => set("footer_links_quick_title", event.target.value)}
            />
            <TextField
              label="Titre de la colonne Coordonnées"
              value={textDraft.value.footer_contact_title || ""}
              onChange={(event) => set("footer_contact_title", event.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Téléphone secondaire"
              value={textDraft.value.contact_phone_alt || ""}
              onChange={(event) => set("contact_phone_alt", event.target.value)}
            />
            <TextField
              label="Boîte postale"
              value={textDraft.value.contact_po_box || ""}
              onChange={(event) => set("contact_po_box", event.target.value)}
            />
          </div>
        </div>
      </Section>

      <Section title="En-tête du site">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Ligne d'adresse affichée dans l'en-tête"
            value={textDraft.value.header_address_line || ""}
            onChange={(event) => set("header_address_line", event.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Libellé du bouton de contact"
              value={textDraft.value.header_contact_cta || ""}
              onChange={(event) => set("header_contact_cta", event.target.value)}
            />
            <TextField
              label="Texte d'aide de la recherche"
              value={textDraft.value.header_search_placeholder || ""}
              onChange={(event) => set("header_search_placeholder", event.target.value)}
            />
          </div>
        </div>
      </Section>

      <Section title="Pied de page">
        <div className="max-w-3xl space-y-4">
          <TextAreaField
            label="Présentation de l'école"
            rows={3}
            value={textDraft.value.footer_description || ""}
            onChange={(event) => set("footer_description", event.target.value)}
          />
          <TextField
            label="Statut juridique affiché"
            value={textDraft.value.footer_legal_status || ""}
            onChange={(event) => set("footer_legal_status", event.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Titre de la lettre d'information"
              value={textDraft.value.footer_newsletter_title || ""}
              onChange={(event) => set("footer_newsletter_title", event.target.value)}
            />
            <TextField
              label="Texte d'aide du champ e-mail"
              value={textDraft.value.footer_newsletter_placeholder || ""}
              onChange={(event) => set("footer_newsletter_placeholder", event.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Accréditation 1"
              value={textDraft.value.footer_accreditation_1 || ""}
              onChange={(event) => set("footer_accreditation_1", event.target.value)}
            />
            <TextField
              label="Accréditation 2"
              value={textDraft.value.footer_accreditation_2 || ""}
              onChange={(event) => set("footer_accreditation_2", event.target.value)}
            />
            <TextField
              label="Accréditation 3"
              value={textDraft.value.footer_accreditation_3 || ""}
              onChange={(event) => set("footer_accreditation_3", event.target.value)}
            />
          </div>
          <TextAreaField
            label="Colonne « Présentation » (un lien par ligne : Libellé | adresse)"
            rows={5}
            value={textDraft.value.footer_links_presentation_raw || ""}
            onChange={(event) => set("footer_links_presentation_raw", event.target.value)}
          />
          <TextAreaField
            label="Colonne « Formation & Recherche » (un lien par ligne : Libellé | adresse)"
            rows={5}
            value={textDraft.value.footer_links_activities_raw || ""}
            onChange={(event) => set("footer_links_activities_raw", event.target.value)}
          />
          <TextAreaField
            label="Colonne « Accès Rapide » (un lien par ligne : Libellé | adresse)"
            rows={5}
            value={textDraft.value.footer_links_quick_raw || ""}
            onChange={(event) => set("footer_links_quick_raw", event.target.value)}
          />
        </div>
      </Section>

      <Section title="Page Genèse et évolution">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page"
            value={textDraft.value.genese_page_title || ""}
            onChange={(event) => set("genese_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre"
            rows={2}
            value={textDraft.value.genese_page_subtitle || ""}
            onChange={(event) => set("genese_page_subtitle", event.target.value)}
          />
          <TextAreaField
            label="Introduction"
            rows={2}
            value={textDraft.value.genese_page_intro || ""}
            onChange={(event) => set("genese_page_intro", event.target.value)}
          />
          <TextField
            label="Titre de la chronologie"
            value={textDraft.value.genese_timeline_title || ""}
            onChange={(event) => set("genese_timeline_title", event.target.value)}
          />
          <TextField
            label="Titre de la page Organigramme"
            value={textDraft.value.org_chart_page_title || ""}
            onChange={(event) => set("org_chart_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre de la page Organigramme"
            rows={2}
            value={textDraft.value.org_chart_page_subtitle || ""}
            onChange={(event) => set("org_chart_page_subtitle", event.target.value)}
          />
          <TextField
            label="Titre affiché au-dessus de l'organigramme"
            value={textDraft.value.org_chart_title || ""}
            onChange={(event) => set("org_chart_title", event.target.value)}
          />
        </div>
      </Section>

      <ListManager
        title="Chronologie — grandes étapes"
        items={timelineDraft.value as Item[]}
        onSave={(items) => timelineDraft.setValue(items)}
        renderRow={(item) => (
          <div className="min-w-0">
            <p className="text-[13.5px] font-medium text-ink-800">
              {item.year} · {item.title}
            </p>
            <p className="mt-0.5 text-[12.5px] text-ink-500 line-clamp-1">{item.desc}</p>
          </div>
        )}
        emptyItem={{ year: "", title: "", desc: "", color: "primary" }}
        emptyLabel="Aucune étape enregistrée."
        validate={(item) =>
          String(item.year || "").trim() && String(item.title || "").trim()
            ? null
            : "L'année et le titre de l'étape sont obligatoires."
        }
        renderForm={(item, onChange) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Année ou période"
                value={item.year || ""}
                onChange={(event) => onChange({ ...item, year: event.target.value })}
              />
              <SelectField
                label="Couleur"
                value={item.color || "primary"}
                options={TIMELINE_COLORS}
                onChange={(event) => onChange({ ...item, color: event.target.value })}
              />
            </div>
            <TextField
              label="Titre de l'étape"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
            <TextAreaField
              label="Description"
              rows={3}
              value={item.desc || ""}
              onChange={(event) => onChange({ ...item, desc: event.target.value })}
            />
          </>
        )}
      />

      <ListManager
        title="Galerie de la page d'accueil"
        items={galleryDraft.value as Item[]}
        onSave={(items) => galleryDraft.setValue(items)}
        renderRow={(item) => (
          <div className="flex min-w-0 items-center gap-3">
            <MediaThumb item={{ ...item, type: "photo", src: item.image }} />
            <p className="min-w-0 truncate text-[13px] text-ink-700">{item.caption}</p>
          </div>
        )}
        emptyItem={{ id: `gallery-${Date.now()}`, image: "", caption: "" }}
        emptyLabel="Aucune image dans la galerie d'accueil."
        validate={(item) =>
          String(item.image || "").trim() ? null : "Choisissez une image pour cette diapositive."
        }
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Légende affichée"
              value={item.caption || ""}
              onChange={(event) => onChange({ ...item, caption: event.target.value })}
            />
            <ImageField
              label="Image de la diapositive"
              value={item.image || ""}
              onChange={(value) => onChange({ ...item, image: value })}
              slotId={`accueil.galerie.${slotSlug(item.id || item.caption)}`}
              pageKey="accueil"
              slotLabel="Galerie d'accueil"
              recommendedSize="1600 × 900 px (paysage 16:9)"
            />
          </>
        )}
      />

      <ListManager
        title="Vidéos de la page d'accueil"
        items={videosDraft.value as Item[]}
        onSave={(items) => videosDraft.setValue(items)}
        renderRow={(item) => (
          <div className="flex min-w-0 items-center gap-3">
            <MediaThumb item={{ ...item, type: "photo", src: item.image }} />
            <p className="min-w-0 truncate text-[13px] text-ink-700">{item.title}</p>
          </div>
        )}
        emptyItem={{ id: `video-${Date.now()}`, title: "", image: "", url: "" }}
        emptyLabel="Aucune vidéo enregistrée."
        validate={(item) => (String(item.title || "").trim() ? null : "Le titre de la vidéo est obligatoire.")}
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Titre de la vidéo"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
            <ImageField
              label="Vignette de la vidéo"
              value={item.image || ""}
              onChange={(value) => onChange({ ...item, image: value })}
              slotId={`accueil.videos.${slotSlug(item.id || item.title)}`}
              pageKey="accueil"
              slotLabel="Vignette vidéo"
            />
            <TextField
              label="Lien de la vidéo"
              type="text"
              inputMode="url"
              placeholder="https://…"
              hint="Facultatif. Lien vers la vidéo en ligne."
              value={item.url || ""}
              onChange={(event) => onChange({ ...item, url: event.target.value })}
            />
          </>
        )}
      />

      <ListManager
        title="Piliers d'action de la page d'accueil"
        items={pillarsDraft.value as Item[]}
        onSave={(items) => pillarsDraft.setValue(items)}
        renderRow={(item) => (
          <div className="min-w-0">
            <p className="text-[13.5px] font-medium text-ink-800">
              {item.num} · {item.title}
            </p>
            <p className="mt-0.5 text-[12.5px] text-ink-500 line-clamp-1">{item.desc}</p>
          </div>
        )}
        emptyItem={{ id: `pillar-${Date.now()}`, icon: "shield", num: "", tag: "", title: "", desc: "" }}
        emptyLabel="Aucun pilier enregistré."
        validate={(item) => (String(item.title || "").trim() ? null : "Le titre du pilier est obligatoire.")}
        renderForm={(item, onChange) => (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <TextField
                label="Numéro"
                value={item.num || ""}
                onChange={(event) => onChange({ ...item, num: event.target.value })}
              />
              <TextField
                label="Étiquette"
                value={item.tag || ""}
                onChange={(event) => onChange({ ...item, tag: event.target.value })}
              />
              <TextField
                label="Icône"
                hint="shield, scale ou users"
                value={item.icon || ""}
                onChange={(event) => onChange({ ...item, icon: event.target.value })}
              />
            </div>
            <TextField
              label="Titre"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
            <TextAreaField
              label="Description"
              rows={3}
              value={item.desc || ""}
              onChange={(event) => onChange({ ...item, desc: event.target.value })}
            />
          </>
        )}
      />

      <ListManager
        title="Liens rapides de la page d'accueil"
        description="Colonnes de liens affichées sous la galerie photo de l'accueil."
        items={quickLinksDraft.value as Item[]}
        onSave={(items) => quickLinksDraft.setValue(items)}
        renderRow={(item) => (
          <div className="min-w-0">
            <p className="text-[13.5px] font-medium text-ink-800">{item.title}</p>
            <p className="mt-0.5 text-[12.5px] text-ink-500">
              {(item.links || []).length} lien{(item.links || []).length > 1 ? "s" : ""}
            </p>
          </div>
        )}
        emptyItem={{ id: `links-${Date.now()}`, title: "", links: [] }}
        emptyLabel="Aucune colonne de liens."
        validate={(item) =>
          String(item.title || "").trim() ? null : "Le titre de la colonne est obligatoire."
        }
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Titre de la colonne"
              value={item.title || ""}
              onChange={(event) => onChange({ ...item, title: event.target.value })}
            />
            <TextAreaField
              label="Liens (un par ligne : Libellé | adresse)"
              rows={5}
              hint="Exemple : Formations | /formations"
              value={pairsToRaw((item.links || []) as { label?: string; value?: string }[])}
              onChange={(event) =>
                onChange({
                  ...item,
                  links: parsePairs(event.target.value).map((pair) => ({ label: pair.label, href: pair.value })),
                })
              }
            />
          </>
        )}
      />

      <ListManager
        title="Membres du Conseil d'administration"
        description="Liste des membres affichée dans l'organigramme."
        items={orgBoardDraft.value as Item[]}
        onSave={(items) => orgBoardDraft.setValue(items)}
        renderRow={(item) => (
          <div className="min-w-0">
            <p className="text-[13.5px] font-medium text-ink-800">{item.name}</p>
            <p className="mt-0.5 text-[12.5px] text-ink-500">
              {item.role}
              {item.sub ? ` · ${item.sub}` : ""}
            </p>
          </div>
        )}
        emptyItem={{ name: "", role: "", sub: "" }}
        emptyLabel="Aucun membre enregistré."
        validate={(item) => (String(item.name || "").trim() ? null : "Le nom du membre est obligatoire.")}
        renderForm={(item, onChange) => (
          <>
            <TextField
              label="Nom"
              value={item.name || ""}
              onChange={(event) => onChange({ ...item, name: event.target.value })}
            />
            <TextField
              label="Fonction"
              value={item.role || ""}
              onChange={(event) => onChange({ ...item, role: event.target.value })}
            />
            <TextField
              label="Institution ou précision"
              value={item.sub || ""}
              onChange={(event) => onChange({ ...item, sub: event.target.value })}
            />
          </>
        )}
      />

      <ListManager
        title="Navigation principale du site"
        description="Entrées du menu de l'en-tête. Les sous-entrées s'écrivent une par ligne : Libellé | adresse."
        items={navigationDraft.value as Item[]}
        onSave={(items) => navigationDraft.setValue(items)}
        renderRow={(item) => (
          <div className="min-w-0">
            <p className="text-[13.5px] font-medium text-ink-800">{item.label}</p>
            <p className="mt-0.5 text-[12.5px] text-ink-500">
              {item.path} · {(item.children || []).length} sous-entrée{(item.children || []).length > 1 ? "s" : ""}
            </p>
          </div>
        )}
        emptyItem={{ label: "", path: "/", children: [] }}
        emptyLabel="Aucune entrée de navigation."
        validate={(item) =>
          String(item.label || "").trim() && String(item.path || "").trim()
            ? null
            : "Le libellé et l'adresse du menu sont obligatoires."
        }
        renderForm={(item, onChange) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Libellé du menu"
                value={item.label || ""}
                onChange={(event) => onChange({ ...item, label: event.target.value })}
              />
              <TextField
                label="Adresse"
                hint="Exemple : /formations"
                value={item.path || ""}
                onChange={(event) => onChange({ ...item, path: event.target.value })}
              />
            </div>
            <TextAreaField
              label="Sous-entrées (une par ligne : Libellé | adresse)"
              rows={4}
              value={pairsToRaw((item.children || []) as { label?: string; value?: string }[])}
              onChange={(event) =>
                onChange({
                  ...item,
                  children: parsePairs(event.target.value).map((pair) => ({ label: pair.label, path: pair.value })),
                })
              }
            />
          </>
        )}
      />

      <Section title="Page Publications & Médiathèque">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre de la page Publications"
            value={textDraft.value.publications_page_title || ""}
            onChange={(event) => set("publications_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre de la page Publications"
            rows={2}
            value={textDraft.value.publications_page_subtitle || ""}
            onChange={(event) => set("publications_page_subtitle", event.target.value)}
          />
          <TextField
            label="Titre de la page Médiathèque"
            value={textDraft.value.mediatheque_page_title || ""}
            onChange={(event) => set("mediatheque_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre de la page Médiathèque"
            rows={2}
            value={textDraft.value.mediatheque_page_subtitle || ""}
            onChange={(event) => set("mediatheque_page_subtitle", event.target.value)}
          />
          <TextField
            label="Titre de la galerie photos"
            value={textDraft.value.mediatheque_gallery_title || ""}
            onChange={(event) => set("mediatheque_gallery_title", event.target.value)}
          />
          <TextField
            label="Message lorsque la galerie est vide"
            value={textDraft.value.mediatheque_gallery_empty || ""}
            onChange={(event) => set("mediatheque_gallery_empty", event.target.value)}
          />
        </div>
      </Section>

      <Section title="Forum, mentions légales et page introuvable">
        <div className="max-w-3xl space-y-4">
          <TextField
            label="Titre du forum"
            value={textDraft.value.forum_page_title || ""}
            onChange={(event) => set("forum_page_title", event.target.value)}
          />
          <TextAreaField
            label="Sous-titre du forum"
            rows={2}
            value={textDraft.value.forum_page_subtitle || ""}
            onChange={(event) => set("forum_page_subtitle", event.target.value)}
          />
          <TextAreaField
            label="Texte du forum"
            rows={4}
            value={textDraft.value.forum_page_body || ""}
            onChange={(event) => set("forum_page_body", event.target.value)}
          />
          <TextField
            label="Titre des mentions légales"
            value={textDraft.value.legal_mentions_title || ""}
            onChange={(event) => set("legal_mentions_title", event.target.value)}
          />
          <TextAreaField
            label="Texte des mentions légales"
            rows={8}
            value={textDraft.value.legal_mentions_body || ""}
            onChange={(event) => set("legal_mentions_body", event.target.value)}
          />
          <TextField
            label="Titre de la politique de confidentialité"
            value={textDraft.value.legal_privacy_title || ""}
            onChange={(event) => set("legal_privacy_title", event.target.value)}
          />
          <TextAreaField
            label="Texte de la politique de confidentialité"
            rows={8}
            value={textDraft.value.legal_privacy_body || ""}
            onChange={(event) => set("legal_privacy_body", event.target.value)}
          />
          <TextField
            label="Titre de la page introuvable"
            value={textDraft.value.notfound_title || ""}
            onChange={(event) => set("notfound_title", event.target.value)}
          />
          <TextAreaField
            label="Texte de la page introuvable"
            rows={2}
            value={textDraft.value.notfound_text || ""}
            onChange={(event) => set("notfound_text", event.target.value)}
          />
          <TextField
            label="Libellé du bouton de retour"
            value={textDraft.value.notfound_cta || ""}
            onChange={(event) => set("notfound_cta", event.target.value)}
          />
        </div>
      </Section>
    </EditorShell>
  );
}

/* ─── Sélecteur compact de pages (en-tête de l'éditeur) ───────────────────── */

function PageSwitcher({ current, onSelect }: { current: MainTab; onSelect: (tab: MainTab) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const panelId = useId();

  const search = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      PAGE_GROUPS.map((group) => ({
        label: group.label,
        items: group.items.filter(
          (id) =>
            !search ||
            PAGE_INFO[id].label.toLowerCase().includes(search) ||
            group.label.toLowerCase().includes(search),
        ),
      })).filter((group) => group.items.length > 0),
    [search],
  );
  const visible = useMemo(() => groups.flatMap((group) => group.items), [groups]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const currentIndex = PAGE_GROUPS.flatMap((group) => group.items).indexOf(current);
    setActiveIndex(currentIndex >= 0 ? currentIndex : 0);
    const frame = window.requestAnimationFrame(() => searchRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open, current]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const id = visible[activeIndex];
    if (!id) return;
    const element = document.getElementById(`adm-page-option-${id}`);
    element?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open, visible]);

  const closeAndFocus = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const choose = (next: MainTab) => {
    setOpen(false);
    if (next !== current) onSelect(next);
  };

  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeAndFocus();
      return;
    }
    if (visible.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % visible.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + visible.length) % visible.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(visible.length - 1);
    } else if (event.key === "Enter") {
      const target = visible[activeIndex];
      if (target) {
        event.preventDefault();
        choose(target);
      }
    }
  };

  const CurrentIcon = PAGE_INFO[current].icon;

  return (
    <div className="adm-pageswitcher" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="adm-pageswitcher-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <CurrentIcon aria-hidden="true" />
        <span className="truncate">{PAGE_INFO[current].label}</span>
        <ChevronDown aria-hidden="true" />
      </button>

      {open && (
        <div id={panelId} className="adm-pageswitcher-panel" onKeyDown={onPanelKeyDown}>
          <div className="adm-pageswitcher-search">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Rechercher une page…"
                aria-label="Rechercher une page à modifier"
                aria-controls={panelId}
                aria-activedescendant={visible[activeIndex] ? `adm-page-option-${visible[activeIndex]}` : undefined}
                role="combobox"
                aria-expanded="true"
                className="adm-input adm-input-search adm-input-compact"
              />
            </div>
          </div>
          <div className="adm-pageswitcher-list" role="listbox" aria-label="Pages du site">
            {visible.length === 0 ? (
              <p className="px-3 py-5 text-center text-[12.5px] text-ink-500">Aucune page ne correspond.</p>
            ) : (
              groups.map((group) => (
                <div key={group.label} className="pb-1 last:pb-0">
                  <p className="px-2.5 pb-1 pt-2 text-[11.5px] font-semibold uppercase tracking-wide text-ink-400">
                    {group.label}
                  </p>
                  {group.items.map((id) => {
                    const info = PAGE_INFO[id];
                    const Icon = info.icon;
                    const index = visible.indexOf(id);
                    return (
                      <button
                        key={id}
                        id={`adm-page-option-${id}`}
                        type="button"
                        role="option"
                        aria-selected={index === activeIndex}
                        data-active={id === current ? "true" : undefined}
                        tabIndex={-1}
                        onClick={() => choose(id)}
                        onMouseEnter={() => setActiveIndex(index)}
                        className="adm-pageswitcher-option"
                      >
                        <Icon aria-hidden="true" />
                        <span className="truncate">{info.label}</span>
                        {id === current && (
                          <Check className="ml-auto h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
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

/* ─── Administration des contenus ─────────────────────────────────────────── */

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
      setResetFeedback({ variant: "success", message: "Tous les contenus du site ont été rétablis aux valeurs par défaut." });
      setDirty(false);
      setEditorKey((key) => key + 1);
    } else {
      const detail = getStoreStatus().lastSaveError;
      setResetFeedback({
        variant: "error",
        message: "La réinitialisation du contenu a échoué." + (detail ? ` ${detail}` : " Vérifiez votre connexion puis réessayez."),
      });
    }
  };

  const renderEditor = () => {
    switch (tab) {
      case "accueil":
        return <TabAccueil onDirtyChange={setDirty} />;
      case "organisation":
        return <TabOrganisation onDirtyChange={setDirty} />;
      case "infrastructures":
        return <TabInfra onDirtyChange={setDirty} />;
      case "formations":
        return <TabFormations onDirtyChange={setDirty} />;
      case "recherche":
        return <TabRecherche onDirtyChange={setDirty} />;
      case "cooperation":
        return <TabCooperation onDirtyChange={setDirty} />;
      case "actualites":
        return <TabActualites onDirtyChange={setDirty} />;
      case "concours":
        return <TabConcours onDirtyChange={setDirty} />;
      case "mediatheque":
        return <TabMediatheque onDirtyChange={setDirty} />;
      case "documents":
        return <TabDocuments onDirtyChange={setDirty} />;
      case "contact":
        return <TabContact onDirtyChange={setDirty} />;
      case "pages":
        return <TabPages onDirtyChange={setDirty} />;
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
          <div key={`${tab}-${editorKey}`}>{renderEditor()}</div>

          <div className="mt-6 rounded-lg border border-[#e5e8ee] bg-white px-4 py-4 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:px-5">
            <div className="min-w-0">
              <h3 className="text-[13.5px] font-semibold text-ink-800">Réinitialiser tout le contenu</h3>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-500">
                Restaure les contenus par défaut du site (textes, actualités, formations, médias, documents…). À utiliser
                avec précaution.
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
              Les modifications de la page « {PAGE_INFO[tab].label} » n'ont pas été enregistrées. Si vous ouvrez «{" "}
              {PAGE_INFO[pendingTab].label} », elles seront définitivement perdues.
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
        title="Réinitialiser tout le contenu ?"
        description={
          <div className="space-y-2">
            <p>
              Tous les contenus enregistrés (textes, actualités, formations, concours, partenariats,
              médiathèque, documents) seront remplacés par les valeurs par défaut du site.
            </p>
            <p className="font-medium text-ink-800">
              Cette action s'applique immédiatement à tous les visiteurs et ne peut pas être annulée.
            </p>
          </div>
        }
        confirmLabel="Réinitialiser le contenu"
        cancelLabel="Annuler"
        loading={resetting}
        onConfirm={() => {
          void handleReset();
        }}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
