// Type fallback so editors/TS don't error locally when `@appdeploy/client`
// (a platform-injected module, not on npm) can't be resolved.
// On the AppDeploy platform the real package types take precedence;
// `skipLibCheck` is enabled and the build script (`vite build`) doesn't run
// `tsc`, so this declaration never interferes with deploys.
declare module '@appdeploy/client' {
  export const api: {
    get: (url: string) => Promise<{ data: any }>;
    post: (url: string, body?: unknown) => Promise<{ data: any }>;
    put: (url: string, body?: unknown) => Promise<{ data: any }>;
    delete: (url: string, options?: { data?: unknown }) => Promise<{ data: any }>;
  };
  export const auth: {
    isSignedIn: () => boolean;
    getUser: () => Promise<{ email?: string } | null>;
    signIn: (options?: { scope?: string }) => Promise<{ user: { email?: string } }>;
    signOut: () => Promise<void>;
  };
}
