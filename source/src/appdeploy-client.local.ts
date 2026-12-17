// Local-only fallback for `@appdeploy/client`.
//
// The real `@appdeploy/client` package is injected by the AppDeploy platform
// at build/deploy time and is NOT available on npm, so `vite build` / `vite dev`
// fail locally with:
//   "Rollup failed to resolve import @appdeploy/client".
//
// vite.config.ts aliases `@appdeploy/client` to this file ONLY when building
// locally (when APPDEPLOY_VITE_OUT_DIR is not set). On the platform the real
// module is used and this file is ignored.
//
// Behaviour locally:
// - `api.*` uses fetch against same-origin `/api/*`. There is no local backend,
//   so requests 404 and the app's existing try/catch fallbacks kick in
//   (fallback gallery, "catalogue could not load" notice). When pointed at a
//   deployed backend it will just work.
// - `auth.*` is a localStorage mock so the #admin UI can be previewed. It is
//   NOT real authentication.

type ApiData = Record<string, unknown>;

async function request(method: string, url: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Local API request failed: ${method} ${url} (${res.status})`);
  }
  const data = (await res.json().catch(() => ({}))) as ApiData;
  return { data };
}

export const api = {
  get: (url: string) => request('GET', url),
  post: (url: string, body?: unknown) => request('POST', url, body),
  put: (url: string, body?: unknown) => request('PUT', url, body),
  delete: (url: string, options?: { data?: unknown }) => request('DELETE', url, options?.data),
};

const LOCAL_AUTH_KEY = 'trapify-local-auth-email';

export const auth = {
  isSignedIn(): boolean {
    try {
      return Boolean(localStorage.getItem(LOCAL_AUTH_KEY));
    } catch {
      return false;
    }
  },
  async getUser(): Promise<{ email?: string } | null> {
    try {
      const email = localStorage.getItem(LOCAL_AUTH_KEY);
      return email ? { email } : null;
    } catch {
      return null;
    }
  },
  async signIn(_options?: { scope?: string }): Promise<{ user: { email?: string } }> {
    // Local preview only — no real auth. Let the developer pick an email so
    // both the "authorized" and "access denied" admin states can be previewed.
    const fallback = 'trapifyapparel@gmail.com';
    let email = fallback;
    try {
      const input = window.prompt(
        'Local preview only (no real auth).\nEnter an email to simulate sign-in:',
        localStorage.getItem(LOCAL_AUTH_KEY) || fallback,
      );
      if (input === null) throw new Error('Sign-in was cancelled.');
      email = input.trim() || fallback;
      localStorage.setItem(LOCAL_AUTH_KEY, email);
    } catch (e) {
      if (e instanceof Error) throw e;
      throw new Error('Sign-in was cancelled.');
    }
    return { user: { email } };
  },
  async signOut(): Promise<void> {
    try {
      localStorage.removeItem(LOCAL_AUTH_KEY);
    } catch {
      // ignore
    }
  },
};
