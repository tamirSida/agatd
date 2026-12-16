"use client";
import { useEffect, useSyncExternalStore } from "react";

/** Tells screen readers about a change that is otherwise only visible. The element is in the shell. */
export function announce(message: string) {
  const region = document.getElementById("announcer");
  if (region) region.textContent = message;
}

/** Moves to the first field with an error, once it has rendered. */
export const focusFirstError = () => requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());

export function usePageTitle(title: string) {
  useEffect(() => { document.title = `${title} · AGAT&D`; }, [title]);
}

const subscribe = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => { window.removeEventListener("online", notify); window.removeEventListener("offline", notify); };
};
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
