"use client";

import { useSyncExternalStore } from "react";

const SESSION_KEY = "peopledesk-candidate-session";
const listeners = new Set<() => void>();

function read() {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(SESSION_KEY) ?? "";
  } catch {
    return "";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SESSION_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Email of the candidate signed in on Public Careers in this browser, or "" for none. */
export function useCandidateSession() {
  return useSyncExternalStore(subscribe, read, () => "");
}

export function setCandidateSession(email: string) {
  try {
    if (email) window.localStorage.setItem(SESSION_KEY, email);
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Session only lasts for this page view when storage is unavailable.
  }
  listeners.forEach((listener) => listener());
}

export async function hashPassword(password: string) {
  const bytes = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
