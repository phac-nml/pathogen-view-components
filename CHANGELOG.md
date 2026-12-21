# Changelog

## Unreleased

### Additions

- `Pathogen::Dialog` provides native modal behavior, a required title and close control, a scrollable body, optional trigger/footer slots, and four widths. It supports initial/fallback focus, stacked dialogs, dismissal events, and Turbo cleanup. Header/footer yield to a scrolling panel when height is limited. See the [Dialog guide](docs/lookbook/dialog.md.erb) for usage and accessibility acceptance requirements.

### Upgrade notes

- Host applications require Ruby 3.3 or newer and Rails 8.1 or newer. Rails dependency metadata now enforces this baseline.
- Tabs and toolbar buttons now default to 44px activation areas. Use `size: :small` explicitly for compact workflows.
- Radio buttons and switches accept the same size option. Their visible glyphs stay small while their labels provide the larger default target.
- Radio inputs now sit inside their associated label. Check host styles or scripts that rely on the previous input/label structure.
- Bound radio buttons use the model value unless `checked:` is supplied. Remove workarounds that were only needed for the old unchecked default.
- `error_text:` now renders and describes the input. It also sets `aria-invalid`. Caller-provided nested ARIA attributes are retained.
- Avatars own their role, accessible name, and visibility. Use `label:`, `url:`, and `decorative:` instead of overriding `role`, `aria-label`, `aria-labelledby`, or `aria-hidden`. Reserved attributes are checked for string keys and mixed case too.

### Fixes

- Mixed regular and lazy tab panels follow their declared tab associations, including initial selection and URL restoration.
- Tooltips remain visible while focused or hovered. Escape dismisses them without moving keyboard focus.
- Switch tracks and thumbs use contrasting semantic colours in both themes. Checked thumbs use the correct foreground in forced-colours mode.
- Form help and error descriptions render with externally named controls. `aria-controls` no longer invents a description ID.
- Decorative avatars are inert so caller-supplied focus attributes cannot create hidden keyboard stops.
- Avatars recover from failed images with initials or a decorative silhouette when Pathogen controllers are registered, including cached failures and fragment replacements.
- Avatar and badge `accent` tone fills use the same 8% mix as `warning` instead of 16%, so `*-strong` text holds >= 4.5:1 against host apps' own `--color-primary`, including darker-lightness hues such as green that pathogen's default blue did not surface.

### Development

- `pnpm test:browser` runs Chromium acceptance checks against Ruby-rendered components and the shipped stylesheet. CI retains accessibility evidence and failure traces.
- CI includes the minimum Ruby runtime, and dependency maintenance includes the Lookbook demo.
- Ruby LSP is managed by the project lockfile instead of an unpinned install on every shell entry.

### Earlier integration changes

The current distribution ships precompiled CSS and JavaScript source for host esbuild bundles. Hosts upgrading from importmap integration should follow the [JavaScript installation instructions](README.md#javascript-integration). This changelog starts with the changes above; it does not assign earlier migrations to unverified release versions.
