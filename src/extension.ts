import * as vscode from 'vscode';
import { TierPanel } from './panel';

export function activate(ctx: vscode.ExtensionContext) {
  ctx.subscriptions.push(
    vscode.commands.registerCommand('tierlens.open', async (uri?: vscode.Uri) => {
      const target = uri ?? (await pickTierlist());
      if (target) TierPanel.show(ctx, target);
    }),
    vscode.commands.registerCommand('tierlens.new', newTierlist),
    vscode.commands.registerCommand('tierlens.copyPrompt', copyPrompt),
    vscode.commands.registerCommand('tierlens.compare', () => withPanel(p => p.pickBase())),
    vscode.commands.registerCommand('tierlens.export', () => withPanel(p => p.requestExport()))
  );
}

function withPanel(fn: (p: TierPanel) => unknown) {
  if (!TierPanel.active) return vscode.window.showInformationMessage('Abre una tierlist primero (TierLens: Abrir tierlist).');
  fn(TierPanel.active);
}

async function pickTierlist(): Promise<vscode.Uri | undefined> {
  const active = vscode.window.activeTextEditor?.document.uri;
  if (active?.path.endsWith('.tierlist.json')) return active;

  const files = await vscode.workspace.findFiles('**/*.tierlist.json', '**/node_modules/**', 50);
  if (files.length === 0) {
    vscode.window.showInformationMessage('No hay archivos .tierlist.json en el workspace.');
    return;
  }
  if (files.length === 1) return files[0];
  const pick = await vscode.window.showQuickPick(
    files.map(f => ({ label: vscode.workspace.asRelativePath(f), uri: f })),
    { placeHolder: 'Elige una tierlist' }
  );
  return pick?.uri;
}

async function newTierlist() {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) return vscode.window.showErrorMessage('Abre una carpeta primero.');
  const name = await vscode.window.showInputBox({ prompt: 'Nombre de la app', value: 'mi-app' });
  if (!name) return;

  const uri = vscode.Uri.joinPath(folder.uri, `${name}.tierlist.json`);
  if (await exists(uri)) {
    const open = await vscode.window.showWarningMessage(
      `Ya existe ${vscode.workspace.asRelativePath(uri)}. No se sobrescribió.`, 'Abrir la existente'
    );
    if (open) vscode.commands.executeCommand('tierlens.open', uri);
    return;
  }
  const data = {
    title: `Mejoras ${name}`,
    app: name,
    date: new Date().toISOString().slice(0, 10),
    items: [] as unknown[]
  };
  await vscode.workspace.fs.writeFile(uri, Buffer.from(JSON.stringify(data, null, 2)));
  vscode.commands.executeCommand('tierlens.open', uri);
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try { await vscode.workspace.fs.stat(uri); return true; } catch { return false; }
}

const PROMPT = `Haz una tierlist de mejoras para mi app y entrégala como un archivo <app>.tierlist.json con este formato:

{
  "title": "Mejoras <app> v<versión>",
  "app": "<app>",
  "date": "AAAA-MM-DD",
  "items": [
    {
      "id": "<PREFIJO>-01",
      "title": "Nombre corto de la mejora",
      "tier": "S | A | B | C | D",
      "description": "Qué es, concreto y técnico.",
      "why": "Por qué está en ese tier.",
      "impact": 1-5,
      "effort": 1-5,
      "risk": 1-5,
      "tags": ["área"],
      "dependsOn": ["<PREFIJO>-XX"],
      "status": "todo | doing | done | dropped"
    }
  ]
}

Reglas: S = hazlo ya, A = alto valor, B = vale la pena, C = si sobra tiempo, D = congelado.
Que el tier sea coherente con impacto y esfuerzo; si no lo es, explícalo en "why".
Ids correlativos, sin campos vacíos (omite dependsOn si no hay dependencias).`;

async function copyPrompt() {
  await vscode.env.clipboard.writeText(PROMPT);
  vscode.window.showInformationMessage('Prompt de tierlist copiado al portapapeles.');
}

export function deactivate() {}
