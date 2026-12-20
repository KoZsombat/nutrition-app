// Shared error copy for request failures (no raw "Something went wrong")
export function errorText(e: unknown) {
  return e instanceof Error
    ? e.message
    : "The request didn't complete. Check your connection and try again.";
}
