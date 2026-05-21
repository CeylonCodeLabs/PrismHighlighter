import * as vscode from 'vscode';

export interface ColorSwatch {
  id: string;
  name: string;
  background: string;
  border: string;
}

export const PREMIUM_COLORS: ColorSwatch[] = [
  { id: 'red', name: 'Coral Red', background: 'hsla(350, 85%, 65%, 0.35)', border: 'hsla(350, 85%, 60%, 0.8)' },
  { id: 'orange', name: 'Sunset Orange', background: 'hsla(25, 95%, 60%, 0.35)', border: 'hsla(25, 95%, 55%, 0.8)' },
  { id: 'yellow', name: 'Amber Gold', background: 'hsla(45, 95%, 50%, 0.35)', border: 'hsla(45, 95%, 45%, 0.8)' },
  { id: 'green', name: 'Mint Emerald', background: 'hsla(150, 70%, 48%, 0.35)', border: 'hsla(150, 70%, 42%, 0.8)' },
  { id: 'cyan', name: 'Ocean Cyan', background: 'hsla(190, 85%, 48%, 0.35)', border: 'hsla(190, 85%, 42%, 0.8)' },
  { id: 'blue', name: 'Sky Indigo', background: 'hsla(220, 85%, 60%, 0.35)', border: 'hsla(220, 85%, 55%, 0.8)' },
  { id: 'purple', name: 'Royal Violet', background: 'hsla(270, 75%, 65%, 0.35)', border: 'hsla(270, 75%, 60%, 0.8)' },
  { id: 'pink', name: 'Blossom Pink', background: 'hsla(325, 80%, 65%, 0.35)', border: 'hsla(325, 80%, 60%, 0.8)' }
];

export interface SerializedHighlight {
  text: string;
  colorId: string;
}

export class HighlighterEngine {
  private activeHighlights: Map<string, { colorId: string; decorationType: vscode.TextEditorDecorationType }> = new Map();
  private context: vscode.ExtensionContext;
  private scanTimeout: NodeJS.Timeout | undefined;
  private isPersistenceEnabled: boolean = false;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    
    // Load persistence settings and highlights if enabled
    this.isPersistenceEnabled = this.context.workspaceState.get<boolean>('persistHighlights', false);
    if (this.isPersistenceEnabled) {
      this.loadPersistedHighlights();
    }
  }

  public setPersistence(enabled: boolean) {
    this.isPersistenceEnabled = enabled;
    this.context.workspaceState.update('persistHighlights', enabled);
    if (enabled) {
      this.saveHighlightsToWorkspace();
    } else {
      // Clear persistence store but keep active highlights in memory for current session
      this.context.workspaceState.update('activeHighlights', undefined);
    }
  }

  public getPersistenceEnabled(): boolean {
    return this.isPersistenceEnabled;
  }

  private loadPersistedHighlights() {
    const saved = this.context.workspaceState.get<SerializedHighlight[]>('activeHighlights', []);
    for (const item of saved) {
      this.addHighlightInternal(item.text, item.colorId);
    }
  }

  private saveHighlightsToWorkspace() {
    if (!this.isPersistenceEnabled) { return; }
    const list: SerializedHighlight[] = [];
    this.activeHighlights.forEach((value, text) => {
      list.push({ text, colorId: value.colorId });
    });
    this.context.workspaceState.update('activeHighlights', list);
  }

  public getHighlights(): SerializedHighlight[] {
    const list: SerializedHighlight[] = [];
    this.activeHighlights.forEach((value, text) => {
      list.push({ text, colorId: value.colorId });
    });
    return list;
  }

  public addHighlight(text: string, colorId: string) {
    if (!text || !colorId) { return; }
    
    // If this specific text already has a highlight, clean up its previous decoration to prevent resource leakage
    if (this.activeHighlights.has(text)) {
      const prev = this.activeHighlights.get(text);
      prev?.decorationType.dispose();
    }

    this.addHighlightInternal(text, colorId);
    this.saveHighlightsToWorkspace();
    this.triggerUpdate();
  }

  private addHighlightInternal(text: string, colorId: string) {
    const swatch = PREMIUM_COLORS.find(c => c.id === colorId) || PREMIUM_COLORS[0];
    
    const decorationType = vscode.window.createTextEditorDecorationType({
      backgroundColor: swatch.background,
      border: `1px solid ${swatch.border}`,
      borderRadius: '3px',
      overviewRulerColor: swatch.border,
      overviewRulerLane: vscode.OverviewRulerLane.Center,
      rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed
    });

    this.activeHighlights.set(text, { colorId, decorationType });
  }

  public removeHighlight(text: string) {
    const prev = this.activeHighlights.get(text);
    if (prev) {
      prev.decorationType.dispose();
      this.activeHighlights.delete(text);
      this.saveHighlightsToWorkspace();
      
      // Clear decorations by setting empty ranges for the disposed decoration type
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        editor.setDecorations(prev.decorationType, []);
      }
      this.triggerUpdate();
    }
  }

  public clearAll() {
    const editor = vscode.window.activeTextEditor;
    this.activeHighlights.forEach(h => {
      if (editor) {
        editor.setDecorations(h.decorationType, []);
      }
      h.decorationType.dispose();
    });
    this.activeHighlights.clear();
    this.saveHighlightsToWorkspace();
  }

  public triggerUpdate(editor: vscode.TextEditor | undefined = vscode.window.activeTextEditor) {
    if (!editor) { return; }
    if (this.scanTimeout) {
      clearTimeout(this.scanTimeout);
    }
    this.scanTimeout = setTimeout(() => {
      this.scanAndDecorate(editor);
    }, 150);
  }

  private scanAndDecorate(editor: vscode.TextEditor) {
    const textContent = editor.document.getText();
    
    this.activeHighlights.forEach((highlight, text) => {
      const ranges: vscode.Range[] = [];
      const escapedText = this.escapeRegExp(text);
      const regex = new RegExp(escapedText, 'g');
      
      let match;
      while ((match = regex.exec(textContent)) !== null) {
        const startPos = editor.document.positionAt(match.index);
        const endPos = editor.document.positionAt(match.index + match[0].length);
        ranges.push(new vscode.Range(startPos, endPos));
      }
      
      editor.setDecorations(highlight.decorationType, ranges);
    });
  }

  private escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
