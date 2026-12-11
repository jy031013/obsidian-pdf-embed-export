"""Create disposable PDF export integration fixtures in an explicitly named vault."""
import json
import sys
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from pypdf import PdfWriter

vault = Path(sys.argv[1]).resolve()
if not (vault / ".obsidian").is_dir():
    raise SystemExit("Expected an existing Obsidian test vault")
root = vault / "_PDF Embed Export Test"
test_plugin = vault / ".obsidian/plugins/pdf-embed-export-tests"
if root.exists() or test_plugin.exists():
    raise SystemExit("Test fixture folder or test plugin already exists; refusing to overwrite")
root.mkdir()
test_plugin.mkdir()
Path("/tmp/obsidian-pdf-research/results").mkdir(parents=True, exist_ok=True)
p = root / "附件 测试.pdf"
c = canvas.Canvas(str(p))
for i, size in enumerate([A4, landscape(A4), A4], 1):
    c.setPageSize(size)
    w, h = size
    c.setFillColorRGB(*[(.85,.12,.12),(.1,.55,.2),(.12,.3,.85)][i-1])
    c.rect(20,20,w-40,h-40,fill=1)
    c.setFillColorRGB(1,1,1)
    c.setFont("Helvetica-Bold",36)
    c.drawString(40,h-80,f"PDF PAGE {i} / 3")
    c.setFont("Helvetica",14)
    c.drawString(40,40,f"BOTTOM EDGE {i} - must remain visible")
    c.showPage()
c.save()
w = PdfWriter()
w.append(str(p))
w.encrypt("test-password")
w.write(str(root / "locked.pdf"))
(root / "broken.pdf").write_bytes(b"not a PDF")
c = canvas.Canvas(str(root / "long.pdf"), pagesize=A4)
for i in range(30):
    c.drawString(50,790,f"LONG PDF PAGE {i+1} / 30")
    c.showPage()
c.save()
pdfmetrics.registerFont(UnicodeCIDFont("STSong-Light"))
c = canvas.Canvas(str(root / "中文.pdf"), pagesize=A4)
c.setFont("STSong-Light",24)
c.drawString(50,760,"中文附件渲染测试：第一页")
c.save()
base = "# Native styling verification\n\n中文排版测试。 **Bold** and *italic*.\n\n> [!note] Callout\n> Native rendering should remain identical.\n\n$$E=mc^2$$\n\n| Column A | Column B |\n| --- | --- |\n| One | Two |\n\n```python\nprint(\"hello\")\n```\n"
(root / "baseline.md").write_text(base)
(root / "nested.md").write_text("## Nested attachment\n\n![[附件 测试.pdf#page=2]]\n")
(root / "expanded.md").write_text(base + "\n![[附件 测试.pdf]]\n\nAFTER ALL THREE PAGES\n\n![[nested]]\n\nEND OF DOCUMENT\n")
(test_plugin / "manifest.json").write_text(json.dumps({"id":"pdf-embed-export-tests","name":"PDF Embed Export Tests (temporary)","version":"0.0.1","minAppVersion":"1.15.1","description":"Temporary local integration tests.","author":"Yifei","isDesktopOnly":True}))
(test_plugin / "main.js").write_text("""const { Plugin } = require('obsidian');
module.exports = class extends Plugin {
  onload() {
    this.addCommand({id:'run',name:'Run PDF export integration tests',callback:async()=> {
      const source = await this.app.vault.adapter.read('.obsidian/plugins/pdf-embed-export/tests/integration.js');
      new Function('require', 'app', source)(require, this.app);
    }});
  }
};
""")
print("Fixtures ready. Refresh community plugins, enable the temporary test plugin, and run its command.")
