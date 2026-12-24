const HERE = "https://here.invalid";

/**
 * Where to go after sign-in, when that is a page of this site, else null. The
 * value comes from the address bar, and a browser reads "//host" and "/\host"
 * as another site: so it is parsed as a browser does it, and looked at again
 * after ("/.//host" becomes "//host").
 */
export function ownPath(value: string | null | undefined): string | null {
  if (!value?.startsWith("/")) return null;
  try {
    const url = new URL(value, HERE);
    const path = url.pathname + url.search + url.hash;
    return url.origin === HERE && !path.startsWith("//") ? path : null;
  } catch {
    return null;
  }
}
