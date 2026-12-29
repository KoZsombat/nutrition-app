# Browser verification — recipe visibility, view/edit, import warning

- Branch/build: `spec/recipe-visibility-view-steps`, client Vite dev server from this branch at `http://localhost:5173`, API at `http://localhost:3000`.
- Runtime setup: isolated Postgres 16 container on `127.0.0.1:5433` with migrations applied, Mailpit at `http://localhost:8025`, local throwaway accounts `verify-a@example.com` and `verify-b@example.com` (emails verified through Mailpit). Local AI chat provider stub on `127.0.0.1:4011` returned extraction ingredients only on the first call and inferred steps on the second, so the real import route + client UI could show the inferred-steps notice.
- Browser: omp headless Chromium, 1440×900 and 390×844 CSS viewports (device scale 1.25).

## Scenarios verified

1. User A opens Recipes: **My recipes** and **Public recipes** tabs render, My recipes is default, no recipes initially. `recipes-my-empty-1440.png`.
2. User A creates a recipe: editor shows Private/Public radios with **Private selected by default**, helper copy, no Share button anywhere. `editor-private-default-1440.png`.
3. Saving Private Chili returns to `/recipes/1` read-only view with title, description, servings, ingredient, numbered steps, `Private` badge, owner `Edit`, and no `Share` or `Delete`. `view-private-owner-1440.png`.
4. Recipes list My cards show `Public` / `Private` badges and open `/recipes/:id` view (not the editor; no `Save changes`). `recipes-my-cards-1440.png`.
5. User A creates Public Pasta with `Public` selected; view shows `Public` badge, owner Edit, no Share/Delete. `view-public-owner-1440.png`.
6. Owner edit flow: Public Pasta card → view → Edit (`/recipes/2/edit`) → description changed → Save changes → returns to `/recipes/2` with updated text. `view-public-owner-edited-1440.png`.
7. Visibility cache invalidation: owner changes Public Pasta to Private and saves → Public recipes tab shows empty state; changes back to Public and saves → Public Pasta appears again. `recipes-public-empty-1440.png`.
8. Public tab at 1440 and 390: lists Public Pasta (caller's own public recipe), excludes Private Chili, no owner names. `recipes-public-tab-1440.png`, `recipes-public-tab-390.png`.
9. Inferred import warning: URL `https://example.com/` imported through the real API with the scripted provider; editor notice shows `Some steps were inferred from the available details. Review them before saving.`, filled title/ingredient/step. `import-inferred-warning-1440.png`.
9b. Generic fallback warning: `https://www.youtube.com/watch?v=dQw4w9WgXcQ` imported through the real API with a scripted provider that returned ingredients only on extraction and empty steps on inference; the editor notice shows `Steps were guessed as a fallback. Review them before saving.` and the generic fallback step at both 390 and 1440. `import-generic-warning-390.png`, `import-generic-warning-1440.png`.
10. User B (signed out A, signed in B): My recipes empty; Public recipes lists Public Pasta; opening it at `/recipes/2` shows content and `Public` badge with **no Edit, Share or Delete**. `view-public-other-user-1440.png`.
11. User B direct `/recipes/1` (A's private recipe): `Recipe not found` / 404 message, no private title or form leaked. `private-denied-other-user-1440.png`.
12. User B direct `/recipes/2/edit`: redirected to `/recipes/2` view, no editor form. Verified via URL and page text.
13. Stale-cache privacy revocation: after B had viewed Public Pasta, owner A changed it to Private; B (whose browser still held the cached public view) reloaded `/recipes/2` and saw `Recipe not found` with no cached title or steps. `private-stale-cache-denied-1440.png`.
14. Offline legacy cache: after seeding the pre-upgrade own-recipe cache key (`recipe:<userId>:1`) and removing the new view key, owner A went offline and clicked Private Chili from My recipes; `/recipes/1` rendered the cached recipe with the offline stale-data notice. `offline-legacy-recipe-view-1440.png`.
15. Mobile 390: My recipes cards, Public tab, editor, owner view after edit/save, other-user public view (no Edit/Share/Delete), private denial, and generic import warning all captured at 390; overflow checks on My/Public cards, private view, editor, owner view, public view and private denial report `scrollWidth === innerWidth === 390`. `recipes-my-cards-390.png`, `view-private-owner-390.png`, `recipes-public-tab-390.png`, `editor-visibility-390.png`, `view-public-owner-edited-390.png`, `view-public-other-user-390.png`, `private-denied-other-user-390.png`, `import-generic-warning-390.png`.

## Logs and accessibility artifacts

- `console-network.json` — clean reload/Public tab/public view requests and console entries (0 errors, 0 failed requests).
- `aria-public-view.txt` — accessibility snapshot of the public recipe view while signed in as B.
- `vitals.json` — LCP 124ms, CLS 0, FCP 124ms, INP 8ms, 0 long tasks on the public view.
- `security-scan.txt` — deterministic scanner output; findings are `.exec(` false positives plus generated workbox files (mapping in `security-review.md`).

## Limitation

- Chromium `recordStart` video capture refused because host `ffmpeg` is not installed (`Audio and video need ffmpeg`). Screenshots of before/after states plus network logs and accessibility tree are the visual proof for this run; no video artifact is claimed.
- Browser was a shared Chromium profile; stale service-worker assets from an earlier build were cleared (service worker unregistered, caches/local/session storage cleared) before recording this verification.
- Local throwaway server/browser processes and database container were cleaned up after capture; no credentials or session cookies are stored in the evidence.
- The offline legacy scenario seeded the IndexedDB cache directly to simulate a pre-upgrade install; the recipe UI was then driven offline through normal navigation.
