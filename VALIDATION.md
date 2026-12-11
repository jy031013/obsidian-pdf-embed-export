# 验证记录

日期：2026-12-10（Asia/Singapore）。环境：macOS、Obsidian 1.15.1。

## 验证结果

在运行中的 Obsidian 内执行了 24 项集成断言，全部通过：

- 三页 PDF 全部展开，图片解码完成后渲染任务才结束。
- 横向页面保持方向与比例；中文路径、编码后的 Markdown 链接、重复引用正常。
- 嵌套笔记和 `#page=N` 指定页按文档顺序导出。
- 普通阅读仍创建原生 PDF 查看器。
- 缺失、损坏、加密附件及非法页码使渲染任务拒绝，不静默跳过。
- 正常结束、失败和组件取消后，图片数据及资源登记均清理。
- 30 页纯文本测试 PDF 完整渲染；本次约 0.76 秒，此数字不代表复杂扫描件或其他设备的性能。
- 实际调用当前版本的原生导出对话框所用 `printToPdfDesktop`，生成含正文、三页附件和嵌套单页附件的五页 PDF。逐页检查了页面顺序、横向页和底部标记，未发现裁切。

另外进行了：

- 普通笔记分别在插件启用、卸载时通过原生引擎导出；两份 PDF 以 2 倍分辨率栅格化后逐像素一致。样本包含标题、公式、Callout、代码块及表格；此结果不是对所有主题和插件组合的保证。
- 独立的中文 PDF 附件渲染并目视确认，文字为「中文附件渲染测试：第一页」。
- 比较测试前后全部测试源文件的 SHA-256，完全相同。
- `node --check main.js` 通过。

## 接入点验证

检查本机 1.15.1 的实现确认：原生导出先创建 `.print` 容器，再运行 Markdown 后处理器，并等待处理器返回的 Promise。处理器在原生附件查看器实例化前同步替换 PDF 嵌入节点，异步完成逐页图片后才交还原生导出。原生 `finally` 卸载组件时，插件释放图片及任务。

## 未覆盖

Windows/Linux、移动端、所有 Obsidian 版本、任意主题的自定义 `@page` CSS、超大型扫描 PDF、远程 PDF，以及其他 PDF 导出插件的组合。附件图片化后不保留文本层或链接。

## 复现

`tests/setup.py` 需要 Python 的 reportlab、pypdf。传入测试 Vault 的绝对路径；脚本只创建专用 `_PDF Embed Export Test` 文件夹和临时测试插件，若目标已存在则停止。

```sh
python3 tests/setup.py '/absolute/path/to/test-vault'
```

先将本插件装入测试 Vault，然后在 Obsidian 第三方插件界面刷新并启用临时 **PDF Embed Export Tests (temporary)**，运行命令 **Run PDF export integration tests**。

结果写入 `/tmp/obsidian-pdf-research/results/`。该集成脚本会临时加载/卸载被测插件，并直接调用当前版本的内部原生打印方法。仅在没有其他导出进行时运行。完成后关闭临时测试插件并移除测试文件夹；保留生产插件。
