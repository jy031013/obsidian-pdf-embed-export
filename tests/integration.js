(async () => {
  const fs = require('fs');
  const out = '/tmp/obsidian-pdf-research/results';
  const { MarkdownRenderer, MarkdownView, Modal, Component } = require('obsidian');
  const id = 'pdf-embed-export';
  const source = '_PDF Embed Export Test/expanded.md';
  const results = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); results.push(name); };
  const report = () => fs.writeFileSync(out + '/tests.json', JSON.stringify(results, null, 2));
  function modalFor(path) {
    let modal;
    const open = Modal.prototype.open;
    try {
      Modal.prototype.open = function () { modal = this; };
      MarkdownView.prototype.printToPdf.call({ app, file: app.vault.getFileByPath(path) });
    } finally { Modal.prototype.open = open; }
    return modal;
  }
  async function render(markdown, printing = true) {
    const component = new Component(); component.load();
    const root = document.createElement('div');
    if (printing) root.className = 'print';
    document.body.appendChild(root);
    const child = root.createDiv();
    try {
      await MarkdownRenderer.render(app, markdown, child, source, component);
      return { root, component, cleanup() { component.unload(); root.remove(); } };
    } catch (error) { component.unload(); root.remove(); throw error; }
  }
  try {
    document.querySelectorAll('body > .print').forEach(node => node.remove());
    await app.plugins.unloadPlugin(id);
    await app.plugins.loadManifest('.obsidian/plugins/' + id);
    await app.plugins.loadPlugin(id);
    const plugin = app.plugins.getPlugin(id);
    assert(!!plugin, 'Plugin loaded in Obsidian 1.15.1');
    const expanded = await render('![[附件 测试.pdf]]');
    const images = [...expanded.root.querySelectorAll('img[data-pdf-page]')];
    assert(images.length === 3, 'All 3 PDF pages rendered');
    assert(images.every(image => image.complete && image.naturalWidth > 0), 'Images decoded before native renderer resolves');
    assert(!expanded.root.querySelector('.pdf-embed'), 'Native PDF viewer is not created during export');
    assert(images[1].naturalWidth > images[1].naturalHeight, 'Landscape page preserved');
    expanded.cleanup();
    assert(images.every(image => !image.hasAttribute('src')), 'Image data released on component unload');
    assert(plugin.resources.size === 0, 'Resource registry emptied after export');

    const nested = await render('![[nested]]\n\n![[附件 测试.pdf#page=1]]');
    assert([...nested.root.querySelectorAll('[data-pdf-page]')].map(x => x.dataset.pdfPage).join(',') === '2,1', 'Nested note and explicit page references preserved in order');
    nested.cleanup();

    const normal = await render('![[附件 测试.pdf]]', false);
    assert(!normal.root.querySelector('.pdf-embed-export') && !!normal.root.querySelector('.pdf-embed'), 'Normal reading keeps native PDF viewer');
    normal.cleanup();

    for (const [link, pattern] of [['missing.pdf', /找不到/], ['附件 测试.pdf#page=99', /页码无效/], ['broken.pdf', /PDF/], ['locked.pdf', /需要密码/]]) {
      let error;
      try { const item = await render('![[' + link + ']]'); item.cleanup(); } catch (e) { error = e; }
      assert(error && pattern.test(error.message), 'Export rejects invalid input: ' + link);
      assert(plugin.resources.size === 0, 'Resources cleaned after: ' + link);
    }

    const repeated = await render('![[附件 测试.pdf]]\n\n![pdf](%E9%99%84%E4%BB%B6%20%E6%B5%8B%E8%AF%95.pdf#page=2)');
    const repeatedCount = repeated.root.querySelectorAll('[data-pdf-page]').length;
    repeated.cleanup();
    assert(repeatedCount === 4, 'Repeated PDF references and encoded Markdown embed');
    const started = performance.now();
    const long = await render('![[long.pdf]]');
    assert(long.root.querySelectorAll('[data-pdf-page]').length === 30, 'All 30 pages of a long attachment rendered');
    results.push({ longPdfSeconds: (performance.now() - started) / 1000 });
    long.cleanup();
    const cjk = await render('![[中文.pdf]]');
    const png = cjk.root.querySelector('img').src.split(',')[1];
    fs.writeFileSync(out + '/cjk.png', Buffer.from(png, 'base64'));
    cjk.cleanup();
    const cancelledComponent = new Component(); cancelledComponent.load();
    const cancelledRoot = document.body.createDiv('print');
    const pending = MarkdownRenderer.render(app, '![[long.pdf]]', cancelledRoot.createDiv(), source, cancelledComponent);
    cancelledComponent.unload();
    let cancelled = false;
    try { await pending; } catch { cancelled = true; }
    cancelledRoot.remove();
    assert(cancelled && plugin.resources.size === 0, 'Cancellation rejects rendering and releases all resources');

    const options = { includeName: true, pageSize: 'A4', landscape: false, marginsType: 0, scale: 1, open: false };
    await modalFor(source).printToPdfDesktop({ ...options, filepath: out + '/expanded.pdf' });
    assert(fs.existsSync(out + '/expanded.pdf'), 'Actual native exporter saved expanded PDF');
    assert(plugin.resources.size === 0, 'Native export cleaned all plugin resources');
    const baseline = '_PDF Embed Export Test/baseline.md';
    await modalFor(baseline).printToPdfDesktop({ ...options, filepath: out + '/baseline-enabled.pdf' });
    await app.plugins.unloadPlugin(id);
    await modalFor(baseline).printToPdfDesktop({ ...options, filepath: out + '/baseline-native.pdf' });
    await app.plugins.loadPlugin(id);
    assert(fs.existsSync(out + '/baseline-enabled.pdf') && fs.existsSync(out + '/baseline-native.pdf'), 'Native baseline pair exported for pixel comparison');
    assert(plugin.resources.size === 0, 'Final resource registry is empty');
    report();
    console.log('PDF EMBED EXPORT TESTS PASSED', results.length);
  } catch (error) {
    results.push({ error: error.stack }); report(); console.error('PDF EMBED EXPORT TESTS FAILED', error);
  }
})();
