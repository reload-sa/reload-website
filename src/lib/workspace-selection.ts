export interface Workspace {
  storeId: string;
  /** The company's name; empty until somebody gives it one. */
  storeName: string;
  role: "owner" | "admin" | "member";
}

/** The database calls every new workspace "My Store" (handle_new_user): that is no company's name. */
export function companyName(stored: string | null | undefined) {
  const name = stored?.trim() ?? "";
  return name === "My Store" ? "" : name;
}

export function workspacePreferenceKey(userId: string) {
  return `reload:workspace:${userId}`;
}

/**
 * The one chosen in this browser, else the newest that has a name: the database
 * gives every new account an empty workspace of its own, which comes before the
 * company they were added to, also when they have named it. Browser preferences
 * never grant access: only current membership rows count.
 */
export function preferredWorkspace(workspaces: Workspace[], preference: string | null) {
  return workspaces.find((workspace) => workspace.storeId === preference) ?? workspaces.findLast((workspace) => workspace.storeName) ?? workspaces[0] ?? null;
}
