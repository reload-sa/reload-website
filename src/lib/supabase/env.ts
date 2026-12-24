/**
 * Public settings of the sign-in service. The server reads them when it runs.
 * The browser gets them with the page (publicSettingsScript, in the root
 * layout): what Next writes into the browser code comes from the build, and the
 * host sets these only when the app starts, so sign-in would stay switched off.
 */
interface PublicSettings {
  url: string;
  key: string;
  google: boolean;
}

const NAME = "__reloadSettings";

function settings(): PublicSettings {
  if (typeof window !== "undefined") {
    return (window as unknown as Record<string, PublicSettings | undefined>)[NAME] ?? { url: "", key: "", google: false };
  }
  // Read through a variable: Next would otherwise put the build's value here.
  const env = process.env;
  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "",
    key: env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "",
    google: env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true",
  };
}

/** Runs in the page's head, before any other script. Public values only: every visitor can read them. */
export function publicSettingsScript() {
  return `window.${NAME}=${JSON.stringify(settings()).replace(/</g, "\\u003c")}`;
}

export const getSupabaseUrl = () => settings().url;
export const getSupabaseAnonKey = () => settings().key;
export const isGoogleAuthEnabled = () => settings().google;

export const isSupabaseConfigured = Boolean(getSupabaseUrl() && getSupabaseAnonKey());
