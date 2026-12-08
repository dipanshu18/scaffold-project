---
name: figma-mcp
description: Implement or update UI from Figma using the Figma MCP server. Use when the user pastes a Figma URL, asks to match a Figma frame, extract design tokens/variables, or generate code from Figma.
---

# Figma MCP skill

## Prerequisites

- The remote Figma MCP server (`https://mcp.figma.com/mcp`) is configured in `.mcp.json`
  (Claude Code, project scope). Add it once per other client:
  - Cursor: `.cursor/mcp.json` with the same `mcpServers.figma` entry, then Settings →
    Tools & MCP → **Connect**.
  - Codex: `codex mcp add figma --url https://mcp.figma.com/mcp`, then
    `codex mcp login figma`.
- The user must authenticate (OAuth). Claude Code: `/mcp` → select `figma` →
  **Authenticate`.
- Prefer a **frame or layer link** (Copy link to selection) over a whole-file link when
  implementing a screen: a file link gives the agent the page, not the component.

## Workflow

1. Extract `fileKey` and `node-id` from the Figma URL.
2. Call **`get_design_context`** for that node — this is the primary read.
3. If the result is truncated, call **`get_metadata`** and fetch the smaller child nodes.
4. Call **`get_screenshot`** and look at it before writing code.
5. Call **`get_variable_defs`** when colours, spacing or type tokens matter.
6. Implement in-repo:
   - Web → `@__SCOPE__/ui` components and the Tailwind v4 tokens in
     `packages/ui/src/styles` (see `packages/ui/AGENTS.md`).
   - Mobile → the app's own component library, if the project has one.
7. Reuse the existing components first. Map MCP's Tailwind output onto the project's
   tokens rather than pasting raw values; `DESIGN.md` (if present) is the source.
8. Use the MCP-provided asset URLs as they are. Never invent placeholder icons or
   images, and never fetch Figma assets through a signed URL into a committed file.

## Boundaries

- **Figma is design intent, not code.** Reproduce behaviour with the project's
  primitives (a Base UI dialog, not a positioned div), even when the frame is a static
  picture.
- **Do not copy Figma's layer names** into component names; name by role
  (`CustomerCard`, not `Frame 42`).
- **One component per frame section.** A whole page pasted from MCP output is a
  rewrite; implement the sections the change actually needs.

## Troubleshooting

- Authentication expired → re-run `/mcp` (Claude Code) or `codex mcp login figma`.
- A huge frame times out → ask for a smaller node, or use `get_metadata` first.
- Desktop Dev Mode (`figma-desktop` / `127.0.0.1:3845`) is an optional fallback only;
  the remote MCP is preferred.
