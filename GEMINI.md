# Workspace Rules

## Browser Automation Policy
- **Do not invoke the `browser` subagent automatically** after code edits, builds, or backend changes.
- Only run browser automation when the user **explicitly asks** to open, test, or verify a page in the browser (or invokes `/browser`).
- For routine verification on localhost, rely on fast terminal checks instead:
  - Frontend typecheck/build: `npm --prefix "d:\SBU System\frontend" run build`
  - Backend build/check: `cargo build --manifest-path "d:\SBU System\sbu-backend\Cargo.toml"`
  - API & validation checks: `curl.exe` / REST requests against `http://127.0.0.1:8080`
