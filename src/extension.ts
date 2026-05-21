import * as vscode from 'vscode';
import { HighlighterEngine } from './highlighterEngine';
import { PaletteWebviewPanel } from './paletteWebview';

let engine: HighlighterEngine | undefined;

export function activate(context: vscode.ExtensionContext) {
  engine = new HighlighterEngine(context);

  // Trigger initial decoration scan if active editor already exists (e.g. workspace restored)
  if (vscode.window.activeTextEditor) {
    engine.triggerUpdate(vscode.window.activeTextEditor);
  }

  // Register show palette command
  const showPaletteCommand = vscode.commands.registerCommand('texthighlighter.showPalette', () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showInformationMessage('Open a text file first to apply highlights.');
      return;
    }

    let selectedText = '';
    const selection = editor.selection;
    if (!selection.isEmpty) {
      selectedText = editor.document.getText(selection).trim();
    } else {
      const range = editor.document.getWordRangeAtPosition(selection.active);
      if (range) {
        selectedText = editor.document.getText(range).trim();
      }
    }

    PaletteWebviewPanel.createOrShow(context, engine!, selectedText);
  });

  // Register clear all command
  const clearAllCommand = vscode.commands.registerCommand('texthighlighter.clearAll', () => {
    if (engine) {
      engine.clearAll();
      vscode.window.showInformationMessage('All highlights cleared successfully.');
    }
  });

  // Monitor active editor changes to re-scan and apply highlights immediately
  const activeEditorListener = vscode.window.onDidChangeActiveTextEditor(editor => {
    if (editor && engine) {
      engine.triggerUpdate(editor);
    }
  });

  // Monitor document edits to re-scan highlights (debounced inside the engine)
  const documentEditListener = vscode.workspace.onDidChangeTextDocument(event => {
    const editor = vscode.window.activeTextEditor;
    if (editor && engine && event.document === editor.document) {
      engine.triggerUpdate(editor);
    }
  });

  // Monitor selection and cursor changes to dynamically update the color palette Webview in real-time
  const selectionListener = vscode.window.onDidChangeTextEditorSelection(event => {
    if (engine && PaletteWebviewPanel.currentPanel && event.textEditor === vscode.window.activeTextEditor) {
      const selection = event.textEditor.selection;
      let selectedText = '';
      if (!selection.isEmpty) {
        selectedText = event.textEditor.document.getText(selection).trim();
      } else {
        const range = event.textEditor.document.getWordRangeAtPosition(selection.active);
        if (range) {
          selectedText = event.textEditor.document.getText(range).trim();
        }
      }
      PaletteWebviewPanel.currentPanel.updateSelection(selectedText);
    }
  });

  context.subscriptions.push(
    showPaletteCommand,
    clearAllCommand,
    activeEditorListener,
    documentEditListener,
    selectionListener
  );
}

export function deactivate() {
  if (engine) {
    engine.clearAll();
  }
}
