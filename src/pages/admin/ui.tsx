import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ComponentType,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  X,
} from "lucide-react";
import "./admin.css";

/* ─── Boutons ─────────────────────────────────────────────────────────────── */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-solid";

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  loading?: boolean;
  icon?: ReactNode;
  children?: ReactNode;
};

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  icon,
  children,
  className = "",
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`adm-btn adm-btn-${variant} ${size === "sm" ? "adm-btn-sm" : ""} ${className}`.trim()}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Loader2 className="adm-spin" aria-hidden="true" /> : icon}
      {children != null && children !== false && <span>{children}</span>}
    </button>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <Loader2 className={`adm-spin ${className}`} aria-hidden="true" />;
}

/* ─── Champs de formulaire ────────────────────────────────────────────────── */

type FieldExtras = {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
};

export function TextField({
  label,
  hint,
  error,
  required,
  className = "",
  id,
  ...rest
}: FieldExtras & Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "required">) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className={`adm-field ${className}`.trim()}>
      <label className="adm-label" htmlFor={inputId}>
        {label}
        {required && (
          <span className="ml-0.5 text-red-700" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        id={inputId}
        className="adm-input"
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {error ? (
        <p id={`${inputId}-error`} className="adm-error-text">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="adm-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  required,
  className = "",
  id,
  rows = 3,
  ...rest
}: FieldExtras & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className" | "required" | "rows"> & {
    rows?: number;
  }) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className={`adm-field ${className}`.trim()}>
      <label className="adm-label" htmlFor={inputId}>
        {label}
        {required && (
          <span className="ml-0.5 text-red-700" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <textarea
        id={inputId}
        rows={rows}
        className="adm-textarea"
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {error ? (
        <p id={`${inputId}-error`} className="adm-error-text">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="adm-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export type SelectOption = { value: string; label: string };

export function SelectField({
  label,
  hint,
  error,
  required,
  className = "",
  id,
  options,
  ...rest
}: FieldExtras &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, "className" | "required" | "children"> & {
    options: SelectOption[];
  }) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className={`adm-field ${className}`.trim()}>
      <label className="adm-label" htmlFor={inputId}>
        {label}
        {required && (
          <span className="ml-0.5 text-red-700" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <select
        id={inputId}
        className="adm-select"
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={`${inputId}-error`} className="adm-error-text">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="adm-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/* ─── Alertes, badges, états ──────────────────────────────────────────────── */

export type AlertVariant = "error" | "success" | "warning" | "info";

export function Alert({
  variant = "info",
  children,
  onDismiss,
  className = "",
}: {
  variant?: AlertVariant;
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
}) {
  const Icon = variant === "error" ? AlertCircle : variant === "success" ? CheckCircle2 : variant === "warning" ? AlertTriangle : Info;
  return (
    <div
      role={variant === "error" || variant === "warning" ? "alert" : "status"}
      className={`adm-alert adm-alert-${variant} ${className}`.trim()}
    >
      <Icon aria-hidden="true" />
      <div className="min-w-0 flex-1 break-words">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-current opacity-70 transition hover:bg-black/5 hover:opacity-100"
          aria-label="Fermer le message"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export type BadgeTone = "neutral" | "blue" | "green" | "amber" | "red";

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`adm-badge adm-badge-${tone}`}>{children}</span>;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-col items-center justify-center text-center ${compact ? "px-4 py-7" : "px-6 py-12"}`}>
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#f1f3f7] text-[#67728e]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-ink-800">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-ink-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`adm-skeleton ${className}`.trim()} aria-hidden="true" />;
}

/* ─── Onglets ─────────────────────────────────────────────────────────────── */

export type UnderlineTab<T extends string> = {
  id: T;
  label: string;
  count?: number;
  icon?: ComponentType<{ className?: string }>;
};

export function UnderlineTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  className = "",
}: {
  tabs: UnderlineTab<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    // Groupe de boutons à état pressé : plus simple et plus fiable qu'un motif
    // d'onglets ARIA sans panneaux associés, tout en conservant l'aspect souligné.
    <div role="group" aria-label={ariaLabel} className={`adm-tabs ${className}`.trim()}>
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab.id)}
            className="adm-tab"
          >
            {Icon && <Icon aria-hidden="true" />}
            <span>{tab.label}</span>
            {tab.count != null && <span className="adm-tab-count">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ─── Fenêtres modales ────────────────────────────────────────────────────── */

/* Pile des modales ouvertes : seule la plus récente capte Échap, Tab et le focus. */
const modalStack: string[] = [];
let savedBodyOverflow: string | null = null;

function getFocusable(root: HTMLElement): HTMLElement[] {
  const selector =
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
    (element) => element.offsetParent !== null || element === document.activeElement,
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const titleId = useId();
  const descriptionId = `${titleId}-description`;
  const modalId = titleId;
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    if (modalStack.length === 0) savedBodyOverflow = document.body.style.overflow;
    modalStack.push(modalId);
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== modalId) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = getFocusable(panel);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    const focusTimer = window.setTimeout(() => {
      if (modalStack[modalStack.length - 1] !== modalId) return;
      const panel = panelRef.current;
      if (!panel) return;
      const preferred = panel.querySelector<HTMLElement>("[data-autofocus]");
      (preferred ?? getFocusable(panel)[0] ?? panel).focus();
    }, 20);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const stackIndex = modalStack.lastIndexOf(modalId);
      if (stackIndex >= 0) modalStack.splice(stackIndex, 1);
      if (modalStack.length === 0) {
        document.body.style.overflow = savedBodyOverflow ?? "";
        savedBodyOverflow = null;
      }
      window.clearTimeout(focusTimer);
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
    };
  }, [modalId, open]);

  if (!open) return null;

  const sizes: Record<NonNullable<typeof size>, string> = {
    sm: "sm:max-w-md",
    md: "sm:max-w-lg",
    lg: "sm:max-w-2xl",
    xl: "sm:max-w-4xl",
  };

  return createPortal(
    <div className="adm-scope fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto p-0 sm:items-center sm:p-4">
      <div
        className="adm-fade-in fixed inset-0 bg-[#0d0f18]/55"
        onClick={() => onCloseRef.current()}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={`adm-fade-in relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-xl border border-[#e5e8ee] bg-white shadow-xl outline-none sm:rounded-xl ${sizes[size]}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#e5e8ee] px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[16px] font-semibold leading-snug tracking-[-0.01em] text-ink-900">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-[13px] leading-relaxed text-ink-500">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onCloseRef.current()}
            className="adm-icon-btn -mr-1.5 -mt-1"
            aria-label="Fermer"
          >
            <X />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">{children}</div>
        {footer && (
          <div className="flex flex-col-reverse gap-2 border-t border-[#e5e8ee] bg-[#fafbfc] px-4 py-3 sm:flex-row sm:justify-end sm:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirmer",
  cancelLabel = "Annuler",
  tone = "danger",
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!loading) onCancel();
      }}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger-solid" : "primary"}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {description ? <div className="text-[13.5px] leading-relaxed text-ink-600">{description}</div> : null}
    </Modal>
  );
}
