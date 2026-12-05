# Archive

Planning notes, progress logs and mock-ups from the app's first builds (July 2026).
They are kept for history and are **not** current. In particular:

- `HOSTING_GUIDE.md` describes an S3 release host. Releases are published to
  GitHub Releases by `.github/workflows/build.yml`.
- `PLAN.md` and `HANDOFF.md` describe a `dev-anubhav` branch flow and a main
  process that handled login. Login now happens in the renderer, and the main
  process only stores the session token (see the top-level README).

For how the app works today, read the [README](../../README.md).
