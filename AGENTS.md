# Pathogen View Components Agent Guide

## Project Summary

Pathogen View Components is a Rails engine and ViewComponent library for accessible, internationalized UI shared by Pathogen and IRIDA Next applications. It provides Pathogen-namespaced components, helpers, Stimulus controllers, design tokens, Lookbook documentation, and a precompiled Tailwind CSS artifact.

Use this file as the repository operating map. Keep personal preferences in `~/.codex/AGENTS.md`.

## Folder Map

- `app/components`: Pathogen ViewComponents and previews.
- `app/assets/javascripts`: bundled JavaScript entrypoints and Stimulus controllers.
- `app/assets/stylesheets`: Tailwind source and generated component CSS.
- `app/helpers`: helper APIs exposed by the engine.
- `config`: locales (`en.yml`, `fr.yml`) and `i18n-tasks.yml`. There is no importmap config; importmap support was removed.
- `docs/lookbook`: design-system and Lookbook documentation.
- `demo`: Lookbook demo Rails app.
- `lib`: gem and engine code.
- `scripts`: CSS and JavaScript build, watch, and packaging-check scripts.
- `test/components`, `test/helpers`, `test/javascript`, `test/lib`: Ruby and JavaScript test suites.
- `test/shipped_files`: checks for files the gem ships to hosts (run by `bin/verify`).
- `test/browser`: Playwright acceptance tests for rendered components.

## Environment

The toolchain (Ruby, Node, pnpm) comes from `devenv` (`devenv.nix`). Agent shells do not load `direnv`, so the default `ruby` is usually the system Ruby and `bin/test` fails inside Bundler.

- Run every command inside devenv: `AI_AGENT=1 devenv shell -- <command>` (for example `AI_AGENT=1 devenv shell -- bin/test`).
- Use `devenv shell -- <command>`, never `devenv shell -c <command>`; `-c` starts a clean environment without the project's gems and tools.
- `AI_AGENT=1` keeps devenv non-interactive and quiet.

## Environment & `devenv.sh` Rules (CRITICAL)

> This is enforced, not just documented: [.github/hooks/enforce-devenv-shell.json](.github/hooks/enforce-devenv-shell.json) registers a `preToolUse` hook ([.github/hooks/scripts/enforce-devenv-shell.sh](.github/hooks/scripts/enforce-devenv-shell.sh)) that denies any agent `bash` tool call invoking `git`, `gh`, `bundle`, `rails`, `rake`, `rspec`, `ruby`, `pnpm`, `node`, `herb`, `i18n-tasks`, a `bin/*` script, or `devenv tasks run` unless the command is wrapped in `devenv shell --`.

1. **Always execute commands inside `devenv`:** Prefix **every** terminal command with `AI_AGENT=1 devenv shell --` (for example, `AI_AGENT=1 devenv shell -- bin/test`).
2. **Dash-dash is mandatory:** Use `devenv shell -- <command>`, never `devenv shell -c <command>`.
3. **Suppress interactive TUIs:** Set `AI_AGENT=1` for `devenv` commands so they run in non-interactive agent mode.

### Git Worktrees

- **Prefer repository helper setup after creating a worktree:** this repository does not yet ship a `bin/worktree` wrapper, so after `git worktree add` you should copy over any needed local environment files (for example `devenv.local.nix`) from your main checkout before running setup.
- If you use demo credentials locally, also copy `demo/config/master.key` into the new worktree (it is gitignored) before running demo-related commands.
- After entering a new worktree, run `direnv allow .` (or use `AI_AGENT=1 devenv shell -- ...`) and then `AI_AGENT=1 devenv shell -- bin/setup --skip-demo`.

## Required Context

Before UI or design-system work, read:

- `docs/lookbook/design_system/00-overview.md.erb`
- `docs/lookbook/design_system/01-design-contract.md.erb`
- `docs/lookbook/design_system/06-host-library-boundary.md.erb` when the change touches host integration, promotion, or host-local UI debt
- Task-specific docs in `docs/lookbook/design_system/` as needed.
- `.github/skills/design-contract/SKILL.md` for UI task execution requirements.

## Development Commands

Prefix these with `AI_AGENT=1 devenv shell --` (see Environment).

- `bin/setup`: install dependencies, prepare the demo app, and install hooks.
- `bin/setup --skip-demo`: install library dependencies and hooks without preparing the demo app.
- `bin/test`: run Ruby component and library tests.
- `bin/verify`: check that the generated CSS is current and run the shipped-file tests.
- `pnpm test`: run JavaScript tests.
- `pnpm test:coverage`: run JavaScript tests with coverage (what CI runs).
- `pnpm test:browser`: run Playwright acceptance tests in Chromium (`pnpm exec playwright install chromium` first if the browser is missing).
- `pnpm run build:css`: rebuild the generated Pathogen CSS artifact.
- `pnpm run build:css:check`: verify the generated CSS artifact is current.
- `pnpm run build:css:watch`: watch and rebuild Pathogen CSS during development.
- `pnpm run lint`: run Prettier, ESLint, and Herb linting.
- `bundle exec rubocop`: lint Ruby.
- `bundle exec i18n-tasks health`: check locale files for missing, unused, or unnormalized keys.

CI parity: `.github/workflows/ci.yml` is the authoritative list of checks. Run the smallest subset relevant to your change rather than every job.

## Dependency And Host Lookups

- Keep file, symbol, and content searches inside this repository. Never search from the filesystem root or the home directory.
- To read a gem's source, resolve its path first: `AI_AGENT=1 devenv shell -- bundle info <gem> --path`. Then read only inside that path.
- To read a Node package's source, use `node_modules/<package>`.
- To check how IRIDA Next uses a component before changing its public API, search the host repository with `gh search code --repo phac-nml/irida-next "<Pathogen::ComponentName>"`, or a local checkout if one is already open in the workspace.

## Style And Tooling

- Ruby support starts at `3.3`.
- Rails support starts at `8.1`.
- Components use ViewComponent `>= 4.0, < 5.0`.
- JavaScript is ESM and Stimulus-based. The gem ships JavaScript source that hosts bundle with esbuild; there is no importmap integration.
- Tailwind CSS v4 generates `pathogen_view_components.css`.
- Prefer roles, ARIA, and stable `data-*` hooks over styling classes in tests.

## Change Rules

Keep changes surgical.

- Touch only files directly related to the task.
- Do not refactor adjacent code unless the task requires it.
- Update tests at the same layer as the change.
- Rebuild or check generated CSS when changing component classes, Tailwind sources, or helper-emitted classes.
- For host-app compatibility, consider IRIDA Next usage before changing public component APIs.
- When correcting a repeated agent mistake, prefer this order: make the mistake impossible by design, then add static/runtime checks, and only then add prose guidance.
- If a new check is added, use error text that explains the preferred remediation, not just the violation.

Instruction structure:

- `AGENTS.md`: repository map and stable defaults.
- `.github/copilot-instructions.md`: compact always-on cross-cutting rules.
- `.github/instructions/*.instructions.md`: path-scoped instructions.
- `.github/skills/*/SKILL.md`: deep task workflows.

## Commit And PR Notes

Use scoped conventional commit subjects, matching recent history.

Examples:

- `fix(button): prevent disabled hover styles`
- `refactor(typography): simplify baseline classes`
- `build(css): refresh generated artifact`

PRs should follow `.github/pull_request_template.md`, explain what changed and why, and include exact validation commands with outcomes. Include screenshots or recordings for visible UI changes.

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for `phac-nml/pathogen-view-components`; external PRs are not a triage request surface. Use the `gh` CLI for issue and PR operations. See `docs/agents/issue-tracker.md`.

### Domain docs

This repo uses a docs-first domain-doc layout with guidance under `docs/lookbook/` and `docs/agents/`. See `docs/agents/domain.md`.
