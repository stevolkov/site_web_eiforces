import { useAdminPermission } from "../../security/useAdminPermission";
import { useRef, useState } from "react";
import {
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import {
  createPublishedDocument,
  deletePublishedDocument,
  DOCUMENT_CATEGORIES,
  DOCUMENT_CATEGORY_LABELS,
  formatPdfSize,
  toggleDocumentPublished,
  updatePublishedDocument,
  usePublishedDocuments,
  validateCoverImageFile,
  validatePdfFile,
  type DocumentCategory,
  type PublishedDocument,
} from "../../content/documentsStore";
import { sanitizeExternalUrl, sanitizeMediaUrl } from "../../security/url";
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

type DocumentsManagerProps = {
  categoryFilter?: DocumentCategory | "all";
  defaultCategory?: DocumentCategory;
  title?: string;
  description?: string;
};

type FormState = {
  title: string;
  description: string;
  category: DocumentCategory;
  published_at: string;
  is_published: boolean;
  coverImageUrl: string;
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function DocumentsManager({
  categoryFilter = "all",
  defaultCategory = "revue",
  title = "Documents PDF & publications téléchargeables",
  description = "Importez des documents PDF (revues, rapports, bulletins, fiches) et gérez leur mise en ligne.",
}: DocumentsManagerProps) {
  const { documents, loading, error } = usePublishedDocuments({ publicOnly: false });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PublishedDocument | null>(null);
  const [form, setForm] = useState<FormState>({
    title: "",
    description: "",
    category: defaultCategory,
    published_at: todayIso(),
    is_published: true,
    coverImageUrl: "",
  });
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ variant: "success" | "error"; message: string } | null>(null);
  const canDelete = useAdminPermission();
  const [deleteTarget, setDeleteTarget] = useState<PublishedDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const visibleDocuments =
    categoryFilter === "all" ? documents : documents.filter((doc) => doc.category === categoryFilter);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: "",
      description: "",
      category: categoryFilter === "all" ? defaultCategory : categoryFilter,
      published_at: todayIso(),
      is_published: true,
      coverImageUrl: "",
    });
    setPdfFile(null);
    setCoverFile(null);
    setRemoveCover(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (doc: PublishedDocument) => {
    setEditing(doc);
    setForm({
      title: doc.title,
      description: doc.description,
      category: doc.category,
      published_at: doc.published_at || todayIso(),
      is_published: doc.is_published,
      coverImageUrl: doc.cover_image_url || "",
    });
    setPdfFile(null);
    setCoverFile(null);
    setRemoveCover(false);
    setFormError(null);
    setModalOpen(true);
  };

  const handlePdfChange = (file: File | null) => {
    setFormError(null);
    if (!file) {
      setPdfFile(null);
      return;
    }
    const err = validatePdfFile(file);
    if (err) {
      setFormError(err);
      setPdfFile(null);
      return;
    }
    setPdfFile(file);
  };

  const handleCoverFileChange = (file: File | null) => {
    setFormError(null);
    if (!file) {
      setCoverFile(null);
      return;
    }
    const err = validateCoverImageFile(file);
    if (err) {
      setFormError(err);
      setCoverFile(null);
      return;
    }
    setCoverFile(file);
    setRemoveCover(false);
  };

  const handleSubmit = async () => {
    setFormError(null);
    if (!form.title.trim()) {
      setFormError("Le titre du document est obligatoire.");
      return;
    }
    if (!editing && !pdfFile) {
      setFormError("Veuillez sélectionner un fichier PDF à importer.");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updatePublishedDocument({
          id: editing.id,
          title: form.title,
          description: form.description,
          category: form.category,
          published_at: form.published_at,
          is_published: form.is_published,
          newPdfFile: pdfFile,
          newCoverFile: coverFile,
          coverImageUrl: coverFile ? undefined : form.coverImageUrl || null,
          removeCover,
        });
        setActionFeedback({ variant: "success", message: `Document « ${form.title.trim()} » mis à jour.` });
      } else {
        await createPublishedDocument({
          title: form.title,
          description: form.description,
          category: form.category,
          published_at: form.published_at,
          pdfFile: pdfFile!,
          coverFile,
          coverImageUrl: coverFile ? undefined : form.coverImageUrl || null,
          is_published: form.is_published,
        });
        setActionFeedback({
          variant: "success",
          message: form.is_published
            ? `Document « ${form.title.trim()} » importé et publié sur le site.`
            : `Document « ${form.title.trim()} » enregistré en brouillon.`,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement du document.");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (doc: PublishedDocument) => {
    setActionFeedback(null);
    try {
      const next = await toggleDocumentPublished(doc.id, !doc.is_published);
      setActionFeedback({
        variant: "success",
        message: next.is_published
          ? `« ${next.title} » est maintenant publié et téléchargeable sur le site.`
          : `« ${next.title} » a été dépublié et n'est plus visible publiquement.`,
      });
    } catch (err) {
      setActionFeedback({
        variant: "error",
        message: err instanceof Error ? err.message : "Impossible de modifier le statut de publication.",
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionFeedback(null);
    try {
      await deletePublishedDocument(deleteTarget.id);
      setActionFeedback({ variant: "success", message: `Document « ${deleteTarget.title} » supprimé.` });
      setDeleteTarget(null);
    } catch (err) {
      setActionFeedback({
        variant: "error",
        message: err instanceof Error ? err.message : "Impossible de supprimer ce document.",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-[13.5px] font-semibold text-ink-900">{title}</h4>
          <p className="text-[12.5px] text-ink-500">{description}</p>
        </div>
        <Button variant="primary" size="sm" icon={<Plus />} onClick={openCreate}>
          Ajouter un PDF
        </Button>
      </div>

      {error && (
        <Alert variant="error">
          {error}
        </Alert>
      )}

      {actionFeedback && (
        <Alert variant={actionFeedback.variant} onDismiss={() => setActionFeedback(null)}>
          {actionFeedback.message}
        </Alert>
      )}

      {loading && visibleDocuments.length === 0 ? (
        <p className="py-4 text-[13px] text-ink-500">Chargement des documents…</p>
      ) : visibleDocuments.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#d8dde6] bg-[#fafbfc] px-4 py-6 text-center">
          <FileText className="mx-auto h-6 w-6 text-ink-400" />
          <p className="mt-2 text-[13px] font-medium text-ink-700">Aucun document PDF enregistré</p>
          <p className="mt-0.5 text-[12px] text-ink-500">
            Importez un fichier PDF pour le publier directement sur le site public.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#eef1f5] rounded-lg border border-[#e5e8ee] bg-white">
          {visibleDocuments.map((doc) => {
            const safePdf = sanitizeExternalUrl(doc.pdf_url, "");
            const safeCover = doc.cover_image_url ? sanitizeMediaUrl(doc.cover_image_url) : "";
            const sizeLabel = formatPdfSize(doc.file_size_bytes);
            return (
              <li
                key={doc.id}
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  {safeCover ? (
                    <img
                      src={safeCover}
                      alt={doc.title}
                      className="h-12 w-10 shrink-0 rounded border border-[#e5e8ee] object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-10 shrink-0 items-center justify-center rounded border border-[#e5e8ee] bg-[#f4f6fa] text-[#1739aa]">
                      <FileText className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-ink-900">{doc.title}</span>
                      <Badge tone={doc.is_published ? "green" : "neutral"}>
                        {doc.is_published ? "Publié" : "Brouillon"}
                      </Badge>
                      <Badge tone="blue">{DOCUMENT_CATEGORY_LABELS[doc.category] || doc.category}</Badge>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-ink-500">
                      <span>{doc.published_at}</span>
                      {sizeLabel && <span>· {sizeLabel}</span>}
                      {doc.description && <span className="truncate">· {doc.description}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {safePdf && (
                    <a
                      href={safePdf}
                      target="_blank"
                      rel="noopener noreferrer"
                      download
                      className="adm-btn adm-btn-ghost adm-btn-sm"
                      title="Consulter ou télécharger le PDF"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>PDF</span>
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={doc.is_published ? <EyeOff /> : <Eye />}
                    onClick={() => void handleTogglePublish(doc)}
                  >
                    {doc.is_published ? "Dépublier" : "Publier"}
                  </Button>
                  <Button variant="ghost" size="sm" icon={<Pencil />} onClick={() => openEdit(doc)}>
                    Modifier
                  </Button>
                  {canDelete && <Button
                    variant="danger"
                    size="sm"
                    icon={<Trash2 />}
                    aria-label={`Supprimer ${doc.title}`}
                    onClick={() => setDeleteTarget(doc)}
                  />}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editing ? "Modifier le document PDF" : "Importer et publier un document PDF"}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Annuler
            </Button>
            <Button variant="primary" loading={saving} onClick={() => void handleSubmit()}>
              {editing ? "Enregistrer les modifications" : "Importer et enregistrer"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}

          <TextField
            label="Titre du document"
            required
            value={form.title}
            onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            placeholder="Ex. Revue VIGIE n° 15 — Sécurité maritime"
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Catégorie"
              value={form.category}
              onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value as DocumentCategory }))}
              options={DOCUMENT_CATEGORIES}
            />
            <TextField
              label="Date de publication"
              type="date"
              value={form.published_at}
              onChange={(e) => setForm((prev) => ({ ...prev, published_at: e.target.value }))}
            />
          </div>

          <TextAreaField
            label="Description"
            rows={3}
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Résumé court du contenu du document…"
          />

          <div className="rounded-lg border border-[#e5e8ee] bg-[#fafbfc] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-semibold text-ink-900">
                  {editing ? "Remplacer le fichier PDF (optionnel)" : "Fichier PDF *"}
                </div>
                <div className="text-[12px] text-ink-500">
                  {pdfFile
                    ? `Nouveau fichier : ${pdfFile.name} (${formatPdfSize(pdfFile.size)})`
                    : editing
                      ? "Laissez vide pour conserver le fichier PDF actuel."
                      : "Format PDF uniquement, 50 Mo maximum."}
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                icon={<Upload />}
                onClick={() => pdfInputRef.current?.click()}
              >
                {pdfFile ? "Changer" : editing ? "Remplacer le PDF" : "Choisir un PDF"}
              </Button>
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => handlePdfChange(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-[#e5e8ee] bg-[#fafbfc] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-semibold text-ink-900">Image de couverture (optionnelle)</div>
                <div className="text-[12px] text-ink-500">
                  {coverFile
                    ? `Image sélectionnée : ${coverFile.name}`
                    : "Importez une image depuis votre ordinateur ou choisissez dans la médiathèque."}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Upload />}
                  onClick={() => coverInputRef.current?.click()}
                >
                  Importer
                </Button>
                {(form.coverImageUrl || coverFile) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCoverFile(null);
                      setForm((prev) => ({ ...prev, coverImageUrl: "" }));
                      setRemoveCover(true);
                    }}
                  >
                    Retirer
                  </Button>
                )}
              </div>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleCoverFileChange(e.target.files?.[0] ?? null)}
              />
            </div>

            {!coverFile && !removeCover && (
              <ImageField
                label="Ou sélectionner depuis la médiathèque"
                value={form.coverImageUrl}
                onChange={(url) => {
                  setRemoveCover(false);
                  setForm((prev) => ({ ...prev, coverImageUrl: url }));
                }}
                pageKey="publications"
                slotId="document-cover"
                slotLabel="Couverture de document"
              />
            )}
          </div>

          <label className="flex items-center gap-2.5 text-[13px] font-medium text-ink-800">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => setForm((prev) => ({ ...prev, is_published: e.target.checked }))}
              className="h-4 w-4 rounded border-ink-300 text-[#1739aa]"
            />
            <span>Publier immédiatement sur le site public</span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={canDelete && deleteTarget !== null}
        title="Supprimer ce document PDF ?"
        description={
          deleteTarget
            ? `Le document « ${deleteTarget.title} » et son fichier PDF seront définitivement supprimés.`
            : undefined
        }
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
