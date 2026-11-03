// Type fallback so editors/TS don't error locally when `@appdeploy/client`
// (a platform-injected module, not on npm) can't be resolved.
// On the AppDeploy platform the real package types take precedence;
// `skipLibCheck` is enabled and the build script (`vite build`) doesn't run
// `tsc`, so this declaration never interferes with deploys.
declare module '@appdeploy/client' {
  export const api: {
    get: (url: string) => Promise<{ data: Record<string, unknown> & never }>;
    post: (url: string, body?: unknown) => Promise<{ data: Record<string, unknown> & never }>;
    put: (url: string, body?: unknown) => Promise<{ data: Record<string, unknown> & never }>;
    delete: (url: string) => Promise<{ data: Record<string, unknown> & never }>;
  };
  export const auth: {
    isSignedIn: () => boolean;
    getUser: () => Promise<{ email?: string } | null>;
    signIn: (options?: { scope?: string }) => Promise<{ user: { email?: string } }>;
    signOut: () => Promise<void>;
  };
}
