# Architecture

## Runtime layers

- `site/workflows.js` — manifest for workflow groups, labels, descriptions,
  needs, and outputs.
- `site/app.js` — workspace shell, tabs, files, dialogs, workflows, and result
  rendering.
- `site/worker.js` — one OpenSSL module per command; owns the virtual `/work`
  filesystem and returns stdout/stderr/files.
- `site/sw.js` — application-shell caching and update behavior.
- `site/build.sh` — assembles the static site with the selected artifacts.

## State boundaries

- Files are ephemeral by default.
- Mapped canonical names are derived from source files; mapping is explicit.
- Saved workspaces are encrypted and opt-in.
- Passwords are never written to terminal history.
- Results are modal and do not persist across reloads.

## Recommended future split

As the UI grows, split `app.js` into:

```text
state.js       workspace state and persistence
files.js       file manager and provenance
workflows.js   manifest loading and workflow execution
dialogs.js     confirm/prompt/setup/result dialogs
render.js      tabs, cards, tables, and status regions
main.js        event wiring
```

Keep the workflow manifest as the single source for labels, needs, outputs,
tests, and documentation. Avoid committing generated review screenshots or
temporary artifacts.
