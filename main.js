const { Plugin, Component, Notice, loadPdfJs, parseLinktext } = require("obsidian");

const PAPER_MM = {
  A3: [297, 420], A4: [210, 297], A5: [148, 210],
  Letter: [215.9, 279.4], Legal: [215.9, 355.6], Tabloid: [279.4, 431.8],
};

// Obsidian's native print container and pdfExportSettings are internal contracts.
// Verified against 1.15.1; the actual renderer, dialog and printer stay untouched.
function pageHeight(app) {
  const settings = app.vault.getConfig?.("pdfExportSettings") || {};
  const size = PAPER_MM[settings.pageSize] || PAPER_MM.Letter;
  const height = size[settings.landscape ? 0 : 1];
  const margins = String(settings.margin ?? "0") === "0" ? 20 : 0;
  const scale = Math.min(1, Math.max(0.1, (settings.downscalePercent || 100) / 100));
  return (height - margins - 2) / scale;
}

class ExportResources extends Component {
  constructor() {
    super();
    this.cancelled = false;
    this.images = new Set();
    this.documents = new Set();
    this.renders = new Set();
  }

  check() {
    if (this.cancelled) throw new Error("PDF 导出已取消。");
  }

  onunload() {
    this.cancelled = true;
    for (const render of this.renders) render.cancel();
    for (const task of this.documents) task.destroy().catch(() => {});
    for (const image of this.images) image.removeAttribute("src");
    this.renders.clear();
    this.documents.clear();
    this.images.clear();
  }
}

module.exports = class PdfEmbedExport extends Plugin {
  onload() {
    this.queues = new WeakMap();
    this.resources = new Set();
    this.registerMarkdownPostProcessor((el, ctx) => this.process(el, ctx), -100);
  }

  onunload() {
    for (const resources of this.resources) resources.unload();
    this.resources.clear();
  }

  process(el, ctx) {
    const root = el.closest(".print");
    if (!root) return;

    const jobs = [];
    // Reserve every embed synchronously, before Obsidian creates PDF viewers.
    // Awaiting first would let the native embed loader race with our images.
    for (const embed of el.querySelectorAll(".internal-embed[src]")) {
      const link = parseLinktext(embed.getAttribute("src"));
      if (!/\.pdf$/i.test(link.path)) continue;
      const container = el.ownerDocument.createElement("div");
      container.className = "pdf-embed-export";
      container.style.cssText = "display:block;width:100%;height:auto;overflow:visible";
      embed.replaceWith(container);
      jobs.push({ link, container });
    }
    if (!jobs.length) return;

    const resources = new ExportResources();
    this.resources.add(resources);
    resources.register(() => this.resources.delete(resources));
    ctx.addChild(resources);
    const previous = this.queues.get(root) || Promise.resolve();
    const pending = previous.then(async () => {
      const pdfjs = await loadPdfJs();
      for (const job of jobs) {
        resources.check();
        await this.expand(job, ctx.sourcePath, pdfjs, resources);
      }
    }).catch(error => {
      new Notice(`PDF 附件展开失败：${error.message}`, 10000);
      throw error; // Native export must stop instead of saving incomplete pages.
    });
    this.queues.set(root, pending);
    return pending;
  }

  async expand({ link, container }, sourcePath, pdfjs, resources) {
    const file = this.app.metadataCache.getFirstLinkpathDest(link.path, sourcePath);
    if (!file || file.extension.toLowerCase() !== "pdf") {
      throw new Error(`找不到附件：${link.path}`);
    }
    const bytes = await this.app.vault.readBinary(file);
    resources.check();
    const task = pdfjs.getDocument({
      data: new Uint8Array(bytes),
      cMapUrl: "app://obsidian.md/lib/pdfjs/cmaps/", cMapPacked: true,
      standardFontDataUrl: "app://obsidian.md/lib/pdfjs/standard_fonts/",
      wasmUrl: "app://obsidian.md/lib/pdfjs/wasm/",
      isEvalSupported: false,
    });
    resources.documents.add(task);
    let passwordRequired = false;
    task.onPassword = () => {
      passwordRequired = true;
      task.destroy().catch(() => {});
    };
    try {
      const pdf = await task.promise;
      const pageParam = new URLSearchParams(link.subpath.replace(/^#/, "")).get("page");
      const requestedPage = pageParam === null ? null : Number(pageParam);
      if (requestedPage !== null && (!Number.isInteger(requestedPage) || requestedPage < 1 || requestedPage > pdf.numPages)) {
        throw new Error(`${file.name} 的页码无效：${pageParam}`);
      }
      const first = requestedPage ?? 1;
      const last = requestedPage ?? pdf.numPages;
      const maxHeight = pageHeight(this.app);
      for (let number = first; number <= last; number++) {
        resources.check();
        const page = await pdf.getPage(number);
        const base = page.getViewport({ scale: 1 });
        // 144 dpi, capped for oversized pages; never render all canvases at once.
        const scale = Math.min(2, Math.sqrt(16_000_000 / (base.width * base.height)));
        const viewport = page.getViewport({ scale });
        const canvas = container.ownerDocument.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        let render;
        try {
          render = page.render({ canvasContext: canvas.getContext("2d"), viewport, background: "rgb(255,255,255)", intent: "print" });
          resources.renders.add(render);
          await render.promise;
          resources.check();
          const image = container.ownerDocument.createElement("img");
          image.alt = `${file.name} — ${number}/${pdf.numPages}`;
          image.dataset.pdfPage = String(number);
          const height = Math.min(base.height * 25.4 / 72, maxHeight);
          image.style.cssText = `display:block;width:${height * base.width / base.height}mm;max-width:100%;height:auto;max-height:${maxHeight}mm;object-fit:contain;margin:0 auto;`;
          resources.images.add(image);
          image.src = canvas.toDataURL("image/png");
          await image.decode();
          resources.check();
          const wrapper = container.ownerDocument.createElement("div");
          wrapper.style.cssText = "display:block;break-inside:avoid;page-break-inside:avoid;line-height:0;margin:0;padding:0";
          wrapper.appendChild(image);
          container.appendChild(wrapper);
        } finally {
          resources.renders.delete(render);
          canvas.width = canvas.height = 0;
          page.cleanup();
        }
      }
    } catch (error) {
      throw new Error(passwordRequired ? `${file.name} 需要密码，请先解密副本。` : `${file.name}：${error.message}`);
    } finally {
      if (resources.documents.delete(task)) await task.destroy();
    }
  }
};
