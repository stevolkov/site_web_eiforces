import { useEffect, useState } from "react";
import { SUPABASE_URL, supabase } from "../lib/supabase";
import { sanitizeMediaUrl } from "./url";

const prefix = SUPABASE_URL ? SUPABASE_URL + "/storage/v1/object/public/media/" : "";
function storagePath(stored: string): string | null {
  if (!prefix || !stored.startsWith(prefix)) return null;
  try {
    return decodeURIComponent(stored.slice(prefix.length).split(/[?#]/)[0]);
  } catch { return ""; }
}

// Les identifiants canoniques conservés en base ne contiennent jamais de jeton.
export function publicMediaUrl(stored: string) {
  const path = storagePath(stored);
  return path === null ? stored : path ? "/api/eiforces/media?path=" + encodeURIComponent(path) : "";
}

export function forPublicDisplay<T>(value: T): T {
  if (typeof value === "string") return publicMediaUrl(value) as T;
  if (Array.isArray(value)) return value.map(forPublicDisplay) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key,item]) => [key,forPublicDisplay(item)])) as T;
  }
  return value;
}

export function usePrivatePreview(stored: string) {
  const path = storagePath(stored);
  const [preview, setPreview] = useState({ path: "", url: "" });
  useEffect(() => {
    if (!path || !supabase) return;
    const bucket = supabase.storage.from("media");
    let active = true;
    const load = async () => {
      try {
        const { data } = await bucket.createSignedUrl(path, 300);
        if (active) setPreview({ path, url: data?.signedUrl || "" });
      } catch {
        if (active) setPreview({ path, url: "" });
      }
    };
    void load();
    const timer = window.setInterval(load, 240000);
    return () => { active = false; window.clearInterval(timer); };
  }, [path]);
  return path === null ? sanitizeMediaUrl(stored) : preview.path === path ? preview.url : "";
}

