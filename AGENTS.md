<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Implementation workflow

For every implementation task (including requests described as “planet stuff”), use this mandatory three-stage workflow:

1. **Plan with Fable (`claude-fable-5-1`).** Fable inspects the request and repository, then produces a concrete implementation plan. During this stage, do not modify project files.
2. **Implement with Sonnet 5 (`claude-sonnet-5`).** Hand Sonnet the user’s request, Fable’s plan, and all relevant constraints. Sonnet performs the implementation and proportional verification.
3. **Review with Opus 5 (`claude-opus-5`).** Hand Opus the request, Fable’s plan, and Sonnet’s resulting diff and verification evidence. Opus independently reviews correctness, regressions, tests, and compliance with repository instructions.

Do not report implementation work as complete until Opus has reviewed it. If Opus finds actionable issues, return them to Sonnet for fixes and have Opus review the revised result. Keep planning, implementation, and review as distinct handoffs; do not silently substitute another model for any stage. If a required model is unavailable, stop and report the blocker.

This workflow applies to changes to code, data, tests, configuration, documentation, or other repository files. Purely read-only questions, explanations, and repository reviews do not require it unless the user explicitly asks to use the workflow.
