/**
 * Normalize backend / browser-translated errors into stable English copy.
 * Keep product names (Cursor, Kiro) and paths untranslated.
 */
export function friendlyError(err) {
  const raw = String(err?.message || err || "").trim();
  const text = raw
    .replace(/无效的用户\s*API\s*密钥/gi, "Invalid User API Key")
    .replace(/用户\s*API\s*密钥无效/gi, "Invalid User API Key");

  if (/invalid user api key|invalid api key|api key.*(invalid|expired)|401/i.test(text)) {
    return {
      code: "invalid-api-key",
      message: "Cursor API key is invalid. Tap the orb to sign in again.",
      auth: "logged-out",
    };
  }
  if (/not logged|unauthenticated|please log ?in|no credentials/i.test(text)) {
    return {
      code: "logged-out",
      message: "Sign in required. Tap the orb to continue.",
      auth: "logged-out",
    };
  }
  if (/kiro-cli is missing|kiro-cli not found/i.test(text)) {
    return {
      code: "no-cli",
      message: text,
      auth: "logged-out",
    };
  }
  return { code: "error", message: text || "Something went wrong", auth: null };
}
