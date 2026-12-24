import { useOutletContext } from "react-router-dom";
import type { AdminProfile } from "./auth";

export function useAdminPermission(): boolean {
  return useOutletContext<AdminProfile | null>()?.role === "admin";
}
