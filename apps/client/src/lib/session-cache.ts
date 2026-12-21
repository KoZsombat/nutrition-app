export type AppUser = {
  id: string;
  name?: string;
  email?: string;
  image?: string | null;
  nationality?: string | null;
};

export type AppSession = { user: AppUser };

const SESSION_KEY = "pip:session";

function readUser(value: unknown): AppUser | null {
  if (typeof value !== "object" || value === null || !("id" in value)) return null;
  if (typeof value.id !== "string") return null;
  const user: AppUser = { id: value.id };
  if ("name" in value && typeof value.name === "string") user.name = value.name;
  if ("email" in value && typeof value.email === "string") user.email = value.email;
  if ("image" in value && (typeof value.image === "string" || value.image === null)) {
    user.image = value.image;
  }
  if ("nationality" in value && typeof value.nationality === "string") {
    user.nationality = value.nationality;
  }
  return user;
}

export function readCachedSession(): AppSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || !("user" in parsed)) return null;
    const user = readUser(parsed.user);
    return user ? { user } : null;
  } catch {
    return null;
  }
}

export function writeCachedSession(session: unknown): void {
  try {
    if (typeof session !== "object" || session === null || !("user" in session)) return;
    const user = readUser(session.user);
    if (!user) return;
    localStorage.setItem(SESSION_KEY, JSON.stringify({ user }));
  } catch {
    // Storage unavailable; session still works online
  }
}

export function clearCachedSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage unavailable
  }
}
