/**
 * www.reload.sa is a marketing website: visitors read about Reload and request
 * a demo. This code also has two areas that are not for visitors:
 *
 *   platform  a copy of a company's workspace (/app, /onboarding) and its
 *             sign-in (/auth). Not the one that companies use: that is in
 *             reload-sa/reload, at an address of its own.
 *   team      Reload's own desk (/admin) and its data (/api/admin)
 *
 * Both are closed until the settings of the host open them, when it starts:
 * RELOAD_OPEN_AREAS="team", or "platform,team". Closed means that nothing of
 * the area answers. Its code, accounts and data are untouched. Opening one is a
 * decision of its own: docs/crm-for-companies-2026-12.md.
 */
export type Area = "platform" | "team";

const PATHS: Record<Area, RegExp> = {
  platform: /^\/(?:app|onboarding|auth)(?:\/|$)/i,
  team: /^\/(?:admin|api\/admin)(?:\/|$)/i,
};

/** Where a sign-in link comes back to: the platform's and the team's. */
const SIGN_IN_RETURN = /^\/auth\/callback(?:\/|$)/i;

/** The area that a path belongs to; null for the pages that everybody may see. */
export function areaOf(path: string): Area | null {
  let plain = path;
  try {
    plain = decodeURIComponent(path);
  } catch {
    // Not an address of ours; it is looked at as it came.
  }
  plain = plain.replace(/\/{2,}/g, "/");
  return PATHS.team.test(plain) ? "team" : PATHS.platform.test(plain) ? "platform" : null;
}

function openAreas(): string[] {
  // Read through a variable: Next would otherwise put the build's value here.
  const env = process.env;
  return (env.RELOAD_OPEN_AREAS ?? "").split(",").map((name) => name.trim().toLowerCase());
}

export function isOpen(area: Area): boolean {
  return openAreas().includes(area);
}

/** Whether this path answers on this host. */
export function answers(path: string): boolean {
  const area = areaOf(path);
  return !area || isOpen(area) || (SIGN_IN_RETURN.test(path) && isOpen("team"));
}
