# Minecraft-Item-Tool

**packjei** (Pack Item Viewer) is a Minecraft modpack JEI/NEI desktop item and recipe viewer. It is an Electron + TypeScript app that indexes items, fluids, and recipes from CurseForge and Prism Launcher instances so you can search and inspect them outside the game.

## Layout

- `src/main` — Electron main process: instance discovery, indexing, SQLite (sql.js), icons, and recipe dumps
- `src/preload` — context-isolated IPC bridge (`window.packjei`)
- `src/renderer` — React UI for instance picking, item search, and recipe lookup
- `exporters/` — in-game dump mods for Forge 1.7.10, Forge 1.20.1, NeoForge 1.21.1, and NeoForge 26.1.2
- `scripts/` — dump import, index inspection, and Windows launch helpers
- `resources/` — application icons

## Run

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

The desktop app targets Windows (CurseForge / Prism paths under the user profile). Indexing a pack may require running the matching exporter mod in-game to produce a recipe dump.

Drag the dividers between Bookmarks, recipes, and Items to resize the panels. Open Settings from the gear button to change icon size, items per page, and instance folders. Layout, window size, and settings are stored in `%APPDATA%\packjei\settings.json`.
