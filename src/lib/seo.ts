import "server-only";

/** Search indexing is off until launch. Set ALLOW_INDEXING=true in production to turn it on. */
export function indexingAllowed() {
  return process.env.ALLOW_INDEXING === "true";
}

export const NOINDEX = { index: false, follow: false } as const;
