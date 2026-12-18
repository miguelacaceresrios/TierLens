import * as vscode from 'vscode';

const STATUSES = ['todo', 'doing', 'done', 'dropped'];
type TierItem = { id: string; tier: string; status?: string; dependsOn?: string[]; [k: string]: unknown };
type TierData = { app?: string; items: TierItem[] };
/** Campos que el formulario del tablero puede enviar. */
type ItemPatch = {
  title?: unknown; description?: unknown; why?: unknown; tier?: unknown; status?: unknown;
  impact?: unknown; effort?: unknown; risk?: unknown; tags?: unknown; dependsOn?: unknown;
};

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const score = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : undefined;
};
const list = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.map(text).filter(Boolean))] : [];

/** Un panel por archivo; se reutiliza si ya está abierto. */
export class TierPanel {
  private static panels = new Map<string, TierPanel>();
  /** Último panel con foco: destino de los comandos Comparar / Exportar. */
  static active: TierPanel | undefined;
  private disposables: vscode.Disposable[] = [];
  private selfWrite = false;

  static show(ctx: vscode.ExtensionContext, uri: vscode.Uri) {
    const key = uri.toString();
    const existing = TierPanel.panels.get(key);
    if (existing) return existing.panel.reveal();
    const p = new TierPanel(ctx, uri);
    TierPanel.panels.set(key, p);
    TierPanel.active = p;
  }

  private readonly panel: vscode.WebviewPanel;

  private constructor(private ctx: vscode.ExtensionContext, private uri: vscode.Uri) {
    const media = vscode.Uri.joinPath(ctx.extensionUri, 'media');
    this.panel = vscode.window.createWebviewPanel(
      'tierlens',
      `Tier · ${uri.path.split('/').pop()?.replace('.tierlist.json', '')}`,
      vscode.ViewColumn.Beside,
      { enableScripts: true, localResourceRoots: [media], retainContextWhenHidden: true }
    );
    this.panel.iconPath = vscode.Uri.joinPath(media, 'icon.png');
    this.panel.webview.html = this.html(media);

    // Recarga en vivo: cambios en disco o en el editor sin guardar.
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(vscode.Uri.joinPath(uri, '..'), uri.path.split('/').pop()!)
    );
    watcher.onDidChange(() => this.push());
    this.disposables.push(
      watcher,
      vscode.workspace.onDidChangeTextDocument(e => {
        if (e.document.uri.toString() === uri.toString() && !this.selfWrite) this.push(e.document.getText());
      }),
      this.panel.webview.onDidReceiveMessage(m => this.onMessage(m)),
      this.panel.onDidDispose(() => this.dispose()),
      this.panel.onDidChangeViewState(e => { if (e.webviewPanel.active) TierPanel.active = this; }),
      vscode.workspace.onDidChangeConfiguration(e => {
        if (e.affectsConfiguration('tierlens.texture') || e.affectsConfiguration('tierlens.theme')) {
          this.panel.webview.postMessage({ type: 'look', theme: TierPanel.theme(), texture: TierPanel.texture() });
        }
      })
    );
  }

  private base: vscode.Uri | undefined;

  /** TL-04: elige otra .tierlist.json como versión base para comparar. */
  async pickBase() {
    const files = (await vscode.workspace.findFiles('**/*.tierlist.json', '**/node_modules/**', 200))
      .filter(f => f.toString() !== this.uri.toString());
    const browse = { label: '$(folder-opened) Buscar archivo…', uri: undefined as vscode.Uri | undefined };
    const pick = await vscode.window.showQuickPick(
      [...files.map(f => ({ label: vscode.workspace.asRelativePath(f), uri: f as vscode.Uri | undefined })), browse],
      { placeHolder: 'Versión anterior para comparar' }
    );
    if (!pick) return;
    let uri = pick.uri;
    if (!uri) {
      const chosen = await vscode.window.showOpenDialog({ filters: { Tierlist: ['json'] }, canSelectMany: false });
      uri = chosen?.[0];
    }
    if (uri) await this.loadBase(uri);
  }

  private async loadBase(uri: vscode.Uri) {
    try {
      const data = JSON.parse(Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('utf8'));
      this.base = uri;
      this.panel.webview.postMessage({ type: 'base', data, name: uri.path.split('/').pop() });
    } catch (err) {
      vscode.window.showErrorMessage(`No se pudo leer la versión base: ${(err as Error).message}`);
    }
  }

  /** TL-05: pide al webview la captura del tablero. */
  requestExport() {
    this.panel.webview.postMessage({ type: 'export' });
  }

  private async saveImage(dataUrl: string) {
    const m = /^data:image\/png;base64,(.+)$/.exec(dataUrl);
    if (!m) return vscode.window.showErrorMessage('La captura no llegó en formato PNG.');
    const suggested = vscode.Uri.joinPath(this.uri, '..', this.uri.path.split('/').pop()!.replace('.tierlist.json', '.tierlist.png'));
    const target = await vscode.window.showSaveDialog({ defaultUri: suggested, filters: { PNG: ['png'] } });
    if (!target) return;
    await vscode.workspace.fs.writeFile(target, Buffer.from(m[1], 'base64'));
    const open = await vscode.window.showInformationMessage(`Tablero exportado: ${vscode.workspace.asRelativePath(target)}`, 'Abrir');
    if (open) vscode.commands.executeCommand('vscode.open', target);
  }

  private static texture(): string {
    const allowed = ['brillo', 'puntos', 'foco', 'cuadricula', 'franjas'];
    const v = vscode.workspace.getConfiguration('tierlens').get<string>('texture', 'brillo');
    return allowed.includes(v) ? v : 'brillo';
  }

  private static theme(): string {
    const v = vscode.workspace.getConfiguration('tierlens').get<string>('theme', 'arcade');
    return v === 'botin' ? 'botin' : 'arcade';
  }

  private async read(): Promise<string> {
    const open = vscode.workspace.textDocuments.find(d => d.uri.toString() === this.uri.toString());
    if (open) return open.getText();
    return Buffer.from(await vscode.workspace.fs.readFile(this.uri)).toString('utf8');
  }

  private async push(text?: string) {
    const raw = text ?? (await this.read());
    try {
      this.panel.webview.postMessage({ type: 'data', data: JSON.parse(raw) });
    } catch (err) {
      this.panel.webview.postMessage({ type: 'error', message: (err as Error).message });
    }
  }

  private async onMessage(m: { type: string; id?: string | null; tier?: string; index?: number; status?: string; dataUrl?: string; message?: string; patch?: ItemPatch }) {
    if (m.type === 'saveItem' && m.patch) return this.saveItem(m.id ?? null, m.patch);
    if (m.type === 'deleteItem' && m.id) return this.deleteItem(m.id);
    if (m.type === 'ready') { await this.push(); if (this.base) await this.loadBase(this.base); return; }
    if (m.type === 'pickBase') return this.pickBase();
    if (m.type === 'clearBase') { this.base = undefined; return this.panel.webview.postMessage({ type: 'base', data: null }); }
    if (m.type === 'exported' && m.dataUrl) return this.saveImage(m.dataUrl);
    if (m.type === 'exportFailed') return vscode.window.showErrorMessage(`No se pudo exportar: ${m.message ?? 'error desconocido'}`);
    if (m.type === 'move' && m.id && m.tier) return this.move(m.id, m.tier, m.index ?? -1);
    if (m.type === 'status' && m.id && m.status && STATUSES.includes(m.status)) return this.setStatus(m.id, m.status);
    if (m.type === 'reveal') {
      const doc = await vscode.workspace.openTextDocument(this.uri);
      const editor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
      const off = doc.getText().indexOf(`"id": "${m.id}"`);
      if (off >= 0) {
        const pos = doc.positionAt(off);
        editor.selection = new vscode.Selection(pos, pos);
        editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
      }
    }
  }

  /** Lee el JSON actual, aplica `mutate` y lo escribe vía WorkspaceEdit (respeta deshacer). */
  private async update(mutate: (data: TierData) => boolean): Promise<boolean> {
    const doc = await vscode.workspace.openTextDocument(this.uri);
    let data: TierData;
    try { data = JSON.parse(doc.getText()); } catch {
      vscode.window.showErrorMessage('El JSON tiene errores; corrígelo antes de editar desde el tablero.');
      return false;
    }
    if (!Array.isArray(data.items) || !mutate(data)) return false;

    const edit = new vscode.WorkspaceEdit();
    edit.replace(this.uri, new vscode.Range(0, 0, doc.lineCount, 0), JSON.stringify(data, null, 2) + '\n');
    this.selfWrite = true;
    try {
      await vscode.workspace.applyEdit(edit);
      await doc.save();
    } finally {
      this.selfWrite = false;
    }
    this.push(doc.getText());
    return true;
  }

  /** Crea (id null) o actualiza una mejora con los campos del formulario. */
  private async saveItem(id: string | null, patch: ItemPatch) {
    const title = text(patch.title);
    if (!title) return;
    let newId = '';
    const ok = await this.update(data => {
      let item: TierItem | undefined;
      if (id === null) {
        newId = TierPanel.nextId(data);
        item = { id: newId, title, tier: text(patch.tier) || 'S' };
        data.items.push(item);
      } else {
        item = data.items.find(i => i.id === id);
        if (!item) return false;
      }
      const prevTier = item.tier;
      item.title = title;
      for (const k of ['description', 'why'] as const) {
        const v = text(patch[k]);
        if (v) item[k] = v; else delete item[k];
      }
      for (const k of ['impact', 'effort', 'risk'] as const) {
        const v = score(patch[k]);
        if (v) item[k] = v; else delete item[k];
      }
      const status = text(patch.status);
      if (status && status !== 'todo' && STATUSES.includes(status)) item.status = status; else delete item.status;
      const tags = list(patch.tags);
      if (tags.length) item.tags = tags; else delete item.tags;
      const deps = list(patch.dependsOn).filter(d => d !== item!.id);
      if (deps.length) item.dependsOn = deps; else delete item.dependsOn;

      const tier = text(patch.tier) || prevTier;
      if (id === null || tier !== prevTier) this.reorder(data, item.id, tier, -1);
      return true;
    });
    if (ok && newId) this.panel.webview.postMessage({ type: 'select', id: newId });
  }

  private async deleteItem(id: string) {
    const ok = await vscode.window.showWarningMessage(
      `¿Eliminar ${id}? Puedes deshacerlo con Ctrl+Z en el JSON.`, { modal: true }, 'Eliminar'
    );
    if (!ok) return;
    await this.update(data => {
      const before = data.items.length;
      data.items = data.items.filter(i => i.id !== id);
      for (const i of data.items) {
        if (!i.dependsOn?.includes(id)) continue;
        i.dependsOn = i.dependsOn.filter(d => d !== id);
        if (!i.dependsOn.length) delete i.dependsOn;
      }
      return data.items.length < before;
    });
  }

  /** Siguiente id con el prefijo más usado de la lista (ATT-07 → ATT-08), o uno derivado de la app. */
  private static nextId(data: TierData): string {
    const taken = new Set(data.items.map(i => i.id));
    const byPrefix = new Map<string, { max: number; width: number; n: number }>();
    for (const { id } of data.items) {
      const m = /^(.*?)(\d+)$/.exec(String(id));
      if (!m) continue;
      const p = byPrefix.get(m[1]) ?? { max: 0, width: 2, n: 0 };
      byPrefix.set(m[1], { max: Math.max(p.max, Number(m[2])), width: Math.max(p.width, m[2].length), n: p.n + 1 });
    }
    let prefix: string, next: number, width: number;
    const best = [...byPrefix.entries()].sort((a, b) => b[1].n - a[1].n)[0];
    if (best) {
      prefix = best[0]; next = best[1].max + 1; width = best[1].width;
    } else {
      const letters = (data.app ?? '').normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
      prefix = `${letters || 'M'}-`; next = 1; width = 2;
    }
    while (taken.has(prefix + String(next).padStart(width, '0'))) next++;
    return prefix + String(next).padStart(width, '0');
  }

  private setStatus(id: string, status: string) {
    return this.update(data => {
      const item = data.items.find(i => i.id === id);
      if (!item) return false;
      if (status === 'todo') delete item.status; else item.status = status;
      return true;
    });
  }

  private move(id: string, tier: string, index: number) {
    return this.update(data => this.reorder(data, id, tier, index));
  }

  private reorder(data: TierData, id: string, tier: string, index: number): boolean {

    const from = data.items.findIndex(i => i.id === id);
    if (from < 0) return false;
    const [item] = data.items.splice(from, 1);
    item.tier = tier;

    const sameTier = data.items.filter(i => i.tier === tier);
    if (index < 0 || index >= sameTier.length) {
      const last = sameTier.at(-1);
      data.items.splice(last ? data.items.indexOf(last) + 1 : data.items.length, 0, item);
    } else {
      data.items.splice(data.items.indexOf(sameTier[index]), 0, item);
    }
    return true;
  }

  private html(media: vscode.Uri): string {
    const w = this.panel.webview;
    const css = w.asWebviewUri(vscode.Uri.joinPath(media, 'style.css'));
    const js = w.asWebviewUri(vscode.Uri.joinPath(media, 'main.js'));
    const vendor = w.asWebviewUri(vscode.Uri.joinPath(media, 'vendor', 'html-to-image.js'));
    const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
    return `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${w.cspSource}; font-src ${w.cspSource}; img-src ${w.cspSource} data: blob:; connect-src ${w.cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="${css}"></head>
<body class="theme-${TierPanel.theme()} tex-${TierPanel.texture()}">
  <svg class="fx" aria-hidden="true" focusable="false"><defs>
    <filter id="ink" x="-4%" y="-4%" width="108%" height="108%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="4" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
  </defs></svg>
  <svg class="grain" aria-hidden="true" focusable="false"><rect width="100%" height="100%" filter="url(#grain)"/></svg>
  <header id="head"></header>
  <nav id="filters"></nav>
  <section id="compare" hidden></section>
  <div id="layout"><main id="board"></main><aside id="matrix"></aside></div>
  <div id="scrim"></div>
  <aside id="drawer" aria-label="Detalle de la mejora"></aside>
  <div id="err" hidden></div>
  <script nonce="${nonce}" src="${vendor}"></script>
  <script nonce="${nonce}" src="${js}"></script>
</body></html>`;
  }

  private dispose() {
    TierPanel.panels.delete(this.uri.toString());
    if (TierPanel.active === this) TierPanel.active = undefined;
    this.disposables.forEach(d => d.dispose());
  }
}
