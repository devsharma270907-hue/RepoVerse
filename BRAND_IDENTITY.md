# RepoVerse Official Brand Identity — THE MODULAR OPEN CUBE

## 1. Concept & Design Rationale
RepoVerse's official symbol is **The Modular Open Cube** — an original isometric mark built on a `64 × 64` geometric grid with **zero gradients, zero glows, and zero drop shadows**.

- **Top face (`#F5F5F5` / `#111111`):** Represents the architectural layer above a repository.
- **Left face (`#777777` / `#555555`):** Represents structured files and modules, separated from the core by clean negative-space channels.
- **Right open frame (`#F5F5F5` / `#111111`):** Intentionally interrupted lower-right cavity suggesting static exploration and discovery.
- **Inner Signal Red block (`#E53935`):** Represents the discovered core dependency / intelligence node inside the codebase.

## 2. Official Colour Specifications
| Role | Name | Hex |
| --- | --- | --- |
| Background | Obsidian | `#111111` |
| Primary Mark / Text | White | `#F5F5F5` |
| Secondary Face | Steel Grey | `#777777` |
| Core Intelligence Accent | Signal Red | `#E53935` |

## 3. Typography Specifications
- **Wordmark:** `RepoVerse`
- **Font Family:** `Inter`, `Geist`, system-ui geometric sans-serif
- **Weight:** `600` (SemiBold)
- **Tracking:** `-0.03em` (tight, balanced developer-tool aesthetic)
- **Minimum clear space:** `0.5×` cube height on all sides

## 4. Production Vector Assets (`frontend/public/brand/`)
- `repoverse-symbol-dark.svg` — Primary dark-bg symbol
- `repoverse-symbol-light.svg` — Primary light-bg symbol
- `repoverse-symbol-mono-white.svg` — Pure white monochrome
- `repoverse-symbol-mono-black.svg` — Pure black monochrome
- `repoverse-logo-horizontal-dark.svg` — Primary horizontal lockup (dark)
- `repoverse-logo-horizontal-light.svg` — Primary horizontal lockup (light)
- `repoverse-app-icon.svg` — 512×512 square app icon (scales cleanly 16px–512px)
- `frontend/public/favicon.svg` — Browser favicon

## 5. React Component
Import from `@/components/RepoVerseLogo`:
- `<RepoVerseCube variant="dark" size={24} />`
- `<RepoVerseLogo variant="dark" layout="horizontal" size={24} />`
