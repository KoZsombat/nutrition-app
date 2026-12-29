# Security review — recipe visibility, view/edit, import warnings

## Threat

- Actor: any signed-in user (untrusted) can supply recipe IDs, create/update their own recipes incl. visibility, browse public recipes, and submit import URLs; unauthenticated visitors must not read recipes.
- Protected assets: other users' private recipe content, owner-only mutation, other users' `userId`/identity, import SSRF boundary, and cached recipe views when visibility is revoked.

## Boundary trace

- Owner CRUD stays mounted at `/api/recipe/:userId` with `requireAuth` + `requireSelf`; create/update use strict Zod schemas accepting a boolean `isPublic`; update/delete constrain by both authenticated `userId` and recipe id. Tests cover another user being unable to update/delete.
- Discovery router is mounted at `/api/recipes` with `requireAuth` only (no self constraint):
  - `GET /public` queries public recipes only, ordered newest first, maps through `toRecipeView`, which strips `userId` and adds `isOwner`.
  - `GET /:recipeId` validates positive integer id (`400` on invalid), returns only owner-or-public rows (`null` -> `404`), and never returns `userId`; unauthenticated requests get `401`.
  - Owner names/emails are not queried or returned; UI screenshots show public browsing without owner identity.
- Import path keeps existing public-URL/SSRF validation, bounded fetch/redirects, yt-dlp argument arrays (no shell), and treats page/transcript data as untrusted JSON data in AI prompts; AI output is schema-validated/cleaned and rendered as text by React. No raw HTML sink added.
- Client view page maps a server `404` to a not-found state instead of rendering a cached public copy. Regression scenario: user B cached a public recipe, owner A changed it to Private, B reloaded and saw `Recipe not found` with no title/steps (`private-stale-cache-denied-1440.png`).

## Findings

- **Fixed — stale public cache after privacy change** (`apps/client/src/pages/RecipeViewPage.tsx`): previously `useCachedQuery` kept cached recipe data when the refresh returned 404, potentially showing stale public content after the owner made it private/deleted it. The view fetcher now converts an `ApiError` 404 to a not-found state that replaces the cache entry. Proven by the browser scenario above.
- No other security findings.

## Checks

- Deterministic scanner: `python3 /Users/zsombor/.omp/agent/skills/security-review/references/security_scan.py .` -> exit 1; output in `security-scan.txt`.
  - `shell-injection` hits in `apps/server/src/lib/recipe-import.ts:417,503,564,572,607,617` and `recipe-ai.ts:180` are false positives from the scanner matching JavaScript `RegExp.exec(` as `exec(`; there is no `shell=True`, `os.system`, child-process shell, or JavaScript `eval(`/`exec(` sink there.
  - Hits in `workbox-*.js` under generated `apps/client/dist`, `android`, `ios` assets and an Android build problems report are generated build artifacts containing workbox code, not hand-written source in this change.
- `ACCEPT`: `cd apps/server && npm run typecheck && npm test && cd ../client && npm run lint && npm test && npm run build` -> exit 0 (144 server tests, 63 client tests).
- Browser verification: `docs/evidence/recipe-visibility-view-steps/browser-verify.md` (public/private visibility, owner-only Edit, B public view without Edit, B private 404, B edit redirect, stale-cache denial, no Share control).

## Unproven / accepted

- Anyone who has viewed a public recipe before it becomes private may retain screenshots or an offline client cache while disconnected; online 404 now hides cached content. This is inherent to public-then-revoked content and is noted for human review.
- No DOM test runner exists in the client; UI behavior is proven by browser-verify rather than unit tests.
