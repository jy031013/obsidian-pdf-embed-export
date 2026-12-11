# PDF Embed Export

Expand embedded PDF pages into images when exporting a note with Obsidian's native PDF exporter. Reading remains in Obsidian's native PDF viewer, and your Markdown notes and source PDFs are left unchanged.

在使用 Obsidian 原生「导出为 PDF」时，将笔记中嵌入的 PDF 展开为逐页图片。平时阅读仍使用原生 PDF 查看器；笔记和 PDF 源文件保持不变。

## Usage / 使用

Use the regular **Export to PDF** command or note menu. Paper size, margins, orientation, scale, and filename options remain in Obsidian's native dialog. No extra command or configuration is needed.

照常使用笔记菜单或命令面板中的原生「导出为 PDF」。纸张、边距、方向、缩放和文件名选项仍由原生对话框设置。

```md
![[Lecture.pdf]]
```

All pages are exported in order. To export one page:

导出全部页面并保持原顺序。只导出指定页：

```md
![[Lecture.pdf#page=3]]
```

The plugin supports local PDFs in the vault, including Chinese paths, spaces, relative Markdown image links, and PDFs embedded in nested notes. Links must resolve in Obsidian and use the `.pdf` extension. `#height=` only affects the reading viewer and is ignored during export.

支持 Vault 内的本地 PDF，包括中文路径、空格、相对 Markdown 图片链接和嵌套笔记中的 PDF。链接须能被 Obsidian 正常解析并带有 `.pdf` 扩展名。`#height=` 只影响阅读视图，导出时忽略。

Disable **PDF Embed Export** under **Settings → Community plugins** to restore the native behavior.

在「设置 → 第三方插件」中关闭 **PDF Embed Export** 即可恢复原生行为。

## Behavior and limitations / 行为与限制

- The plugin uses Obsidian's native export dialog, Markdown rendering, and print engine; it only replaces embedded PDF regions in the print container. Expanded pages can change pagination of later content.
- Each PDF page is rendered to PNG at about 144 dpi, with a 16-megapixel limit. Aspect ratio is preserved and images are scaled to printable width and height.
- Embedded PDF pages become images, so their selectable text, vector content, and clickable links are not preserved. Note text remains rendered natively.
- Images stay in memory and are released when export ends; no temporary images are written to the vault. Pages render sequentially, so very long scanned PDFs can use substantial memory.
- Missing, damaged, encrypted PDFs or invalid page numbers stop export with an error instead of silently omitting pages. Provide a decrypted copy for password-protected PDFs.
- Desktop only. Remote PDFs, PDF++-specific crop/selection parameters, and compatibility with other plugins that take over PDF export are not supported.
- Custom `@page` CSS may affect pagination differently from the native export settings.

## Compatibility / 兼容性

Verified on macOS with Obsidian **1.15.1**. The plugin uses the public Markdown postprocessor and Vault APIs, along with Obsidian's bundled PDF.js. It also depends on the native print container (`.print`), asynchronous postprocessor handling, and internal `pdfExportSettings` sizing information. It does not replace Obsidian's export function.

在 macOS 与 Obsidian **1.15.1** 上完成验证。插件使用公开的 Markdown 后处理器和 Vault API，以及 Obsidian 内置 PDF.js；同时依赖原生打印容器（`.print`）、异步处理器等待行为和内部 `pdfExportSettings` 尺寸信息。插件不会替换 Obsidian 的导出函数。

Recheck exports after upgrading Obsidian. If an issue occurs, disable the plugin to restore native export.

升级 Obsidian 后请重新检查导出效果。如遇异常，关闭本插件即可恢复原生导出。

## Development

- `main.js` is directly loadable CommonJS; no build step or npm dependencies are required.
- `tests/integration.js` and `tests/setup.py` contain the integration test harness. See [VALIDATION.md](VALIDATION.md) for the test environment, results, and reproduction instructions.
- Install by placing `main.js` and `manifest.json` in `.obsidian/plugins/pdf-embed-export/`, then refresh and enable the plugin.

## License

MIT. See [LICENSE](LICENSE).
