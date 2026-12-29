# Manual live smoke status

- `LLM_API_KEY`/`LLM_MODEL` are not configured in the local `.env` (checked without printing values): automatic AI/video extraction is disabled in this environment.
- `LLM_TRANSCRIBE_BASE_URL`/`LLM_TRANSCRIBE_API_KEY` are also unset locally; transcription falls back to `LLM_BASE_URL`/`LLM_API_KEY` per Task 4.
- `YTDLP_COOKIES_FILE` is not configured locally.
- `yt-dlp` and `ffmpeg` are not installed on the host PATH; the built server image (`docker build --target prod`) installs them successfully (see `docker-build.txt` and `docker-tools.txt`).
- External live smoke against a public recipe page and a public Instagram Reel was therefore not run (no provider key; no platform cookies).
- Runtime proof instead used the real `importRecipeFromUrl` + `fetchPage`/`parseRecipePage` + `extractRecipeWithAi` HTTP client against local fixture servers (local page + local OpenAI-compatible fake provider), with no injected AI function: see `runtime-smoke.json`. The integration test suite covers video metadata/subtitle, spoken-only transcription, login-wall/platform, cap and SSRF paths with injected media deps.
