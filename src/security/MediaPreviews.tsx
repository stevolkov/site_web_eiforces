import type { ComponentProps } from "react";
import { usePrivatePreview } from "./mediaAccess";

export function PreviewLink({ href, ...props }: ComponentProps<"a">) {
  const url = usePrivatePreview(href || "");
  return <a {...props} href={url || undefined} aria-disabled={!url} />;
}

export function PreviewImage({ src, ...props }: ComponentProps<"img">) {
  const url = usePrivatePreview(typeof src === "string" ? src : "");
  return <img {...props} src={url || undefined} />;
}
