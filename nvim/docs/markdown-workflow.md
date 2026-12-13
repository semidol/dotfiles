# Wide tables and Mermaid in Neovim

Checked against releases, documentation, and source code on December 9, 2026.
The setup uses Neovim 0.12.2, the Tree-sitter Markdown parsers, and Node.js
22.23.2. WezTerm runs on macOS, while Neovim runs in Lima without a shared
filesystem ([`mounts: []`](../../lima/dev.yaml)). The initial investigation did
not install any plugins or test their rendering in the terminal.

## Tables

**Start with `render-markdown.nvim`'s built-in cell wrapping.** At the time of
research, both the [lockfile](../lazy-lock.json#L23) and the local installation
were at `4663eb3`, which predates cell wrapping.
[v8.14.0](https://github.com/MeanderingProgrammer/render-markdown.nvim/releases/tag/v8.14.0)
added wrapping *within cells*, and
[v8.15.0](https://github.com/MeanderingProgrammer/render-markdown.nvim/releases/tag/v8.15.0),
the latest release at the time, sets
[`pipe_table.wrap = true` by default](https://github.com/MeanderingProgrammer/render-markdown.nvim/wiki/Tables).
You can keep [`cell = 'trimmed'`](../lua/plugins/render-markdown.lua#L26): the
[upstream tests](https://github.com/MeanderingProgrammer/render-markdown.nvim/blob/v8.15.0/tests/table_wrap_spec.lua)
cover both `trimmed` and `padded`, including with `nowrap` set on the window.
Cell wrapping [requires Neovim 0.11+](https://github.com/MeanderingProgrammer/render-markdown.nvim/blob/v8.15.0/doc/limitations.md#concealed-text-keeps-unnecessary-line-breaks).
If the window cannot fit even the minimum column widths, the
[parser](https://github.com/MeanderingProgrammer/render-markdown.nvim/blob/v8.15.0/lua/render-markdown/parser/table.lua)
leaves cell wrapping off.

[`:RenderMarkdown preview`](https://github.com/MeanderingProgrammer/render-markdown.nvim/blob/v8.15.0/lua/render-markdown/core/preview.lua)
opens a live split on the right, with the source on the left and the rendered
view on the right. It keeps the text and cursor in sync without tmux, `mdv`,
or a terminal buffer. The preview is read-only: you still edit cells in the
source, and Mermaid blocks are not rendered as diagrams.

**For editing individual cells, try
[`ice345/markdown-table-wrap.nvim`](https://github.com/ice345/markdown-table-wrap.nvim/tree/v1.0.1#everyday-workflow).**
It requires Neovim 0.10+ and no external programs. It wraps text within cells
and offers a Reader view, inline rendering over the source, and a floating
preview of one table. `:MarkdownTableEditCell` opens a cell in a separate
window with soft wrapping; `Ctrl-S` applies the change to the source buffer.
There are commands for navigating cells and manipulating rows and columns.
Start with `auto_preview = false` to keep the Reader from opening
automatically. If this plugin renders your tables, set `pipe_table.enabled`
to `false` in `render-markdown` without turning off the rest of its rendering.
Tables inside lists are not supported.

**For a more spreadsheet-like workflow,**
[`tirenvi.nvim`](https://github.com/kibi2/tirenvi.nvim#features) switches between
the raw source and an editable table view with `:Tir toggle`. It wraps by
column and also supports CSV. Markdown requires an external Python parser,
`tir-gfm-lite`. Upstream says it preserves the file format, but check the diff
on your own files. [`md-table-wrap.nvim`](https://github.com/walkersumida/md-table-wrap.nvim)
is simpler: it wraps cells for reading but reveals the raw row for editing.

Wrapping on screen adds no lines to the file: a row in a
[GFM table](https://github.github.com/gfm/#tables-extension-) occupies one
physical line. `:set wrap` wraps that whole line, not the individual columns.

## Mermaid

**No new system dependency: [`kais-radwan/ascii-mermaid`](https://github.com/kais-radwan/ascii-mermaid#display-modes).**
With `display_mode = 'inline'`, a text diagram appears below the `mermaid`
block, leaving the source visible and editable. It refreshes
[after a pause in typing](https://github.com/kais-radwan/ascii-mermaid/blob/master/lua/ascii-mermaid/init.lua),
in the same window rather than a separate split. The rendering engine
[ships with the plugin](https://github.com/kais-radwan/ascii-mermaid/blob/master/ts/dist/index.js).
The existing Node.js installation is enough; there is no build step, `mmdc`,
or graphics protocol to set up. The renderer supports a
[subset of Mermaid](https://github.com/kais-radwan/ascii-mermaid#supported-diagram-types),
not everything Mermaid.js can render. Another text-based option is
[`searleser97/mermaid-nvim`](https://github.com/searleser97/mermaid-nvim#usage),
which uses the `termaid` CLI, with `:MermaidToggle` to switch back to the
source and `:MermaidFloat` for a scrollable preview.

**Width is the practical limit of `ascii-mermaid`.** Diagrams that are
not especially large already run past the available area, which is
inconvenient: the renderer has no maximum width, scaling, or wrapping, and
the Lua layer passes only
[`use_ascii`, `padding_x`, and `padding_y`](https://github.com/kais-radwan/ascii-mermaid#configuration)
to the engine. In a test on December 10, 2026, a five-node `graph LR`
flowchart measured 46 columns at the default `padding_x = 2`, 44 at `1`, and
42 at `0` (boxes touching); `graph TD` measured 25 columns but 23 lines
instead of 11. The ASCII and Unicode styles are equally wide, and
`display_mode` does not change the width. What helps is switching the
direction, shortening labels, lowering `padding_x`, or widening the window.

**For graphical diagrams inside Neovim, try
[`Snacks.image`](https://github.com/folke/snacks.nvim/blob/main/docs/image.md).**
It converts [fenced Mermaid blocks](https://github.com/folke/snacks.nvim/blob/main/queries/markdown/images.scm)
using [`mmdc` and ImageMagick](https://github.com/folke/snacks.nvim/blob/main/lua/snacks/image/convert.lua).
In WezTerm, it displays the image in a floating window near the cursor, not
inline. When it detects SSH, it sends the
[image bytes](https://github.com/folke/snacks.nvim/blob/main/lua/snacks/image/image.lua)
instead of a path on the guest filesystem. This is worth testing in a real
WezTerm-to-Lima session, but has not been verified there.

**For a single preview of the entire document, see
[`md-render.nvim`](https://github.com/delphinus/md-render.nvim/tree/v3.15.0#quick-start).**
`:vert MdRender split` opens a live preview with synchronized cursor movement
and scrolling. Pressing `<CR>` on a truncated table expands it and
[wraps the cells](https://github.com/delphinus/md-render.nvim/blob/v3.15.0/lua/md-render/markdown_table.lua).
For Mermaid, it runs `mmdc` with headless Chromium, falling back to `npx` to
download the CLI and browser. However,
[v3.15.0 sends the PNG path to the terminal](https://github.com/delphinus/md-render.nvim/blob/v3.15.0/lua/md-render/image.lua),
which WezTerm on the host cannot access. This is a
[known SSH limitation](https://github.com/delphinus/md-render.nvim/issues/78)
and running without tmux does not fix it. The text preview is unaffected.

**If a separate browser window is acceptable,**
[`mdkite.nvim`](https://github.com/selimacerbas/mdkite.nvim#remote-access-ssh)
previews the entire Markdown file and shows interactive Mermaid SVGs. You
still edit the source in Neovim. It needs `kitehost.nvim` 2.0+, a browser,
and access to a CDN, but not `mmdc`. Keep the server bound to loopback and
open the URL on macOS through [Lima port forwarding](https://lima-vm.io/docs/config/port/)
or an SSH tunnel. Avoid using it for untrusted Markdown because
[raw HTML runs by default](https://github.com/selimacerbas/mdkite.nvim#security).

[`zacharyeller13/mermaid-preview.nvim`](https://github.com/zacharyeller13/mermaid-preview.nvim#todos)
is not a first choice: a working live preview workflow has not been confirmed.
[`nvim-beautiful-mermaid`](https://github.com/ruslan-kurchenko/nvim-beautiful-mermaid#split-preview)
offers a live split, but
[that mode](https://github.com/ruslan-kurchenko/nvim-beautiful-mermaid/blob/main/lua/beautiful_mermaid/targets/split.lua)
requires `image.nvim` and rasterization even though the plugin can show text
output in another mode. All these options let you edit the Mermaid source,
not drag nodes around with the mouse.

## What to try first

1. Update `render-markdown.nvim` if needed (`:Lazy update render-markdown.nvim`).
   Test in both the regular window and `:RenderMarkdown preview` with long
   Cyrillic text, URLs, escaped pipes (`\|`), and different window widths.
   If reading works well but editing is still awkward, try
   `:MarkdownTableEditCell` and check the file diff.
2. Test `ascii-mermaid` with `display_mode = 'inline'` on your own diagrams.
   Move to a graphical preview only if the text version is not enough.

The initial investigation did not change the configuration or lockfile.
