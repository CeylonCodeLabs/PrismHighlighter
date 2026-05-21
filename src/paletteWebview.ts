import * as vscode from 'vscode';
import { HighlighterEngine, PREMIUM_COLORS, SerializedHighlight } from './highlighterEngine';

export class PaletteWebviewPanel {
  public static currentPanel: PaletteWebviewPanel | undefined;
  private static readonly viewType = 'textHighlighterPalette';
  private readonly _panel: vscode.WebviewPanel;
  private readonly _engine: HighlighterEngine;
  private _selectedText: string;
  private _disposables: vscode.Disposable[] = [];

  public static createOrShow(context: vscode.ExtensionContext, engine: HighlighterEngine, selectedText: string) {
    const column = vscode.window.activeTextEditor
      ? vscode.window.activeTextEditor.viewColumn
      : undefined;

    // If we already have a panel, show it and update the selected text
    if (PaletteWebviewPanel.currentPanel) {
      PaletteWebviewPanel.currentPanel.updateSelection(selectedText);
      PaletteWebviewPanel.currentPanel._panel.reveal(column);
      return;
    }

    // Otherwise, create a new panel
    const panel = vscode.window.createWebviewPanel(
      PaletteWebviewPanel.viewType,
      'Highlight Palette',
      column ? vscode.ViewColumn.Beside : vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: []
      }
    );

    PaletteWebviewPanel.currentPanel = new PaletteWebviewPanel(panel, engine, selectedText);
  }

  private constructor(panel: vscode.WebviewPanel, engine: HighlighterEngine, selectedText: string) {
    this._panel = panel;
    this._engine = engine;
    this._selectedText = selectedText;

    // Set the webview's initial html content
    this._updateHtml();

    // Listen for when the panel is disposed
    // This happens when the user closes the panel or when the panel is closed programmatically
    this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

    // Handle messages from the webview
    this._panel.webview.onDidReceiveMessage(
      message => {
        switch (message.command) {
          case 'selectColor':
            this._engine.addHighlight(this._selectedText, message.colorId);
            // Refresh Webview active list after adding
            this._updateHtml();
            break;
          case 'removeHighlight':
            this._engine.removeHighlight(message.text);
            this._updateHtml();
            break;
          case 'clearAll':
            this._engine.clearAll();
            this._updateHtml();
            break;
          case 'togglePersistence':
            this._engine.setPersistence(message.enabled);
            this._updateHtml();
            break;
          case 'done':
            // Scan everything in the active file and apply decorations (just to ensure final sync)
            const activeEditor = vscode.window.activeTextEditor;
            if (activeEditor) {
              this._engine.triggerUpdate(activeEditor);
            }
            this.dispose();
            break;
        }
      },
      null,
      this._disposables
    );
  }

  public updateSelection(selectedText: string) {
    this._selectedText = selectedText;
    this._panel.webview.postMessage({
      command: 'updateSelection',
      selectedText: selectedText
    });
  }

  private _updateHtml() {
    this._panel.webview.html = this._getHtmlForWebview(this._panel.webview);
  }

  public dispose() {
    PaletteWebviewPanel.currentPanel = undefined;

    // Clean up our resources
    this._panel.dispose();

    while (this._disposables.length) {
      const x = this._disposables.pop();
      if (x) {
        x.dispose();
      }
    }
  }

  private _getHtmlForWebview(webview: vscode.Webview): string {
    const activeHighlights = this._engine.getHighlights();
    const isPersistEnabled = this._engine.getPersistenceEnabled();
    const hasSelection = this._selectedText.trim().length > 0;
    
    // Format selection safely to avoid HTML injection
    const escapedSelection = this._escapeHtml(this._selectedText);
    const shortSelection = escapedSelection.length > 30 
      ? escapedSelection.substring(0, 30) + '...' 
      : escapedSelection;

    // Build the grid of swatches
    const swatchesHtml = PREMIUM_COLORS.map(color => {
      return `<button 
        class="swatch-btn ${hasSelection ? '' : 'disabled'}" 
        style="background: ${color.background}; border: 1.5px solid ${color.border};" 
        title="${hasSelection ? color.name : 'Select text to activate colors'}" 
        data-name="${color.name}"
        onclick="selectColor('${color.id}')"
        ${hasSelection ? '' : 'disabled'}>
        <span class="swatch-inner" style="background: ${color.border};"></span>
      </button>`;
    }).join('\n');

    // Build the list of active highlights
    const listHtml = activeHighlights.length === 0
      ? `<div class="empty-state">No active highlights in this file.</div>`
      : activeHighlights.map(highlight => {
          const colorObj = PREMIUM_COLORS.find(c => c.id === highlight.colorId) || PREMIUM_COLORS[0];
          const escapedText = this._escapeHtml(highlight.text);
          return `<div class="highlight-item">
            <div class="highlight-item-left">
              <span class="color-indicator" style="background: ${colorObj.border}; box-shadow: 0 0 6px ${colorObj.border};"></span>
              <span class="highlight-text" title="${escapedText}">${escapedText}</span>
            </div>
            <button class="delete-btn" onclick="removeHighlight('${escapedText}')" title="Delete highlight">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                <line x1="10" y1="11" x2="10" y2="17"></line>
                <line x1="14" y1="11" x2="14" y2="17"></line>
              </svg>
            </button>
          </div>`;
        }).join('\n');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Prism Highlighter</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-glass: rgba(30, 41, 59, 0.45);
      --bg-glass-card: rgba(15, 23, 42, 0.6);
      --border-glass: rgba(255, 255, 255, 0.08);
      --text-primary: #f8fafc;
      --text-secondary: #94a3b8;
      --accent: #6366f1;
      --accent-hover: #4f46e5;
      --danger: #ef4444;
      --danger-hover: #dc2626;
      --shadow-color: rgba(0, 0, 0, 0.3);
      --input-bg: rgba(0, 0, 0, 0.2);
    }

    body.vscode-light {
      --bg-glass: rgba(241, 245, 249, 0.7);
      --bg-glass-card: rgba(255, 255, 255, 0.85);
      --border-glass: rgba(0, 0, 0, 0.08);
      --text-primary: #0f172a;
      --text-secondary: #475569;
      --accent: #4f46e5;
      --accent-hover: #4338ca;
      --danger: #e11d48;
      --danger-hover: #be123c;
      --shadow-color: rgba(0, 0, 0, 0.08);
      --input-bg: rgba(0, 0, 0, 0.05);
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: 'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: transparent;
      color: var(--text-primary);
      padding: 16px;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      min-height: 100vh;
      overflow-x: hidden;
    }

    .container {
      width: 100%;
      max-width: 380px;
      padding: 20px;
      border-radius: 16px;
      background: var(--bg-glass-card);
      border: 1px solid var(--border-glass);
      box-shadow: 0 12px 40px var(--shadow-color);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      display: flex;
      flex-direction: column;
      gap: 18px;
      animation: fadeInUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }

    @keyframes fadeInUp {
      from {
        opacity: 0;
        transform: translateY(12px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    .header {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .title {
      font-size: 1.15rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      background: linear-gradient(135deg, var(--text-primary), var(--accent));
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }

    .subtitle {
      font-size: 0.8rem;
      color: var(--text-secondary);
      font-weight: 400;
    }

    .selection-badge {
      display: flex;
      align-items: center;
      padding: 10px 12px;
      border-radius: 8px;
      font-family: 'SF Mono', Monaco, Consolas, 'Courier New', monospace;
      font-size: 0.8rem;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 4px;
      box-shadow: inset 0 2px 8px rgba(0,0,0,0.05);
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    }

    .selection-badge.inactive {
      color: var(--text-secondary);
      border: 1px dashed var(--border-glass);
      font-style: italic;
      justify-content: center;
      opacity: 0.65;
      background: transparent;
      box-shadow: none;
    }

    .selection-badge.active {
      color: var(--accent);
      border: 1px solid var(--border-glass);
      font-style: normal;
      background: var(--input-bg);
    }

    .section-title {
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 8px;
    }

    .swatches-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      padding: 4px 0;
    }

    .swatch-btn {
      aspect-ratio: 1;
      border-radius: 12px;
      cursor: pointer;
      position: relative;
      overflow: hidden;
      display: flex;
      justify-content: center;
      align-items: center;
      transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.25s ease, opacity 0.25s ease;
      box-shadow: 0 4px 10px rgba(0, 0, 0, 0.1);
    }

    .swatch-btn:hover {
      transform: scale(1.15) translateY(-2px);
      box-shadow: 0 8px 18px rgba(0, 0, 0, 0.2);
    }

    .swatch-btn:active {
      transform: scale(0.95);
    }

    .swatch-btn.disabled {
      opacity: 0.25;
      cursor: not-allowed;
      pointer-events: none;
      transform: none !important;
      box-shadow: none !important;
    }

    .swatch-inner {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      opacity: 0.8;
      transition: transform 0.2s ease;
    }

    .swatch-btn:hover .swatch-inner {
      transform: scale(1.3);
    }

    .list-wrapper {
      max-height: 160px;
      overflow-y: auto;
      padding-right: 4px;
    }

    .list-wrapper::-webkit-scrollbar {
      width: 4px;
    }

    .list-wrapper::-webkit-scrollbar-track {
      background: transparent;
    }

    .list-wrapper::-webkit-scrollbar-thumb {
      background: var(--border-glass);
      border-radius: 10px;
    }

    .highlight-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      background: var(--bg-glass);
      border: 1px solid var(--border-glass);
      border-radius: 10px;
      margin-bottom: 8px;
      transition: transform 0.2s ease, opacity 0.2s ease;
    }

    .highlight-item:hover {
      background: rgba(255,255,255,0.05);
      body.vscode-light & {
        background: rgba(0,0,0,0.02);
      }
    }

    .highlight-item-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex: 1;
    }

    .color-indicator {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .highlight-text {
      font-size: 0.85rem;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-weight: 500;
      color: var(--text-primary);
    }

    .delete-btn {
      background: transparent;
      border: none;
      color: var(--text-secondary);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 4px;
      border-radius: 6px;
      transition: all 0.2s ease;
    }

    .delete-btn:hover {
      color: var(--danger);
      background: rgba(239, 68, 68, 0.1);
    }

    .empty-state {
      text-align: center;
      padding: 24px 10px;
      color: var(--text-secondary);
      font-size: 0.8rem;
      border: 1px dashed var(--border-glass);
      border-radius: 10px;
      font-style: italic;
    }

    .empty-selection-tip {
      font-size: 0.76rem;
      line-height: 1.4;
      color: var(--text-secondary);
      background: rgba(99, 102, 241, 0.05);
      border: 1px dashed rgba(99, 102, 241, 0.25);
      body.vscode-light & {
        background: rgba(79, 70, 229, 0.04);
        border: 1px dashed rgba(79, 70, 229, 0.2);
      }
      padding: 10px 12px;
      border-radius: 8px;
      margin-top: 4px;
      display: flex;
      align-items: center;
      gap: 6px;
      animation: pulseGlow 3s infinite ease-in-out;
    }

    @keyframes pulseGlow {
      0%, 100% {
        opacity: 0.85;
        border-color: rgba(99, 102, 241, 0.2);
      }
      50% {
        opacity: 1;
        border-color: rgba(99, 102, 241, 0.55);
      }
    }

    .toggle-container {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 14px;
      background: var(--bg-glass);
      border: 1px solid var(--border-glass);
      border-radius: 12px;
      margin-top: 4px;
    }

    .toggle-label {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .toggle-title {
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--text-primary);
    }

    .toggle-desc {
      font-size: 0.72rem;
      color: var(--text-secondary);
    }

    .switch {
      position: relative;
      display: inline-block;
      width: 38px;
      height: 20px;
      flex-shrink: 0;
    }

    .switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }

    .slider {
      position: absolute;
      cursor: pointer;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: var(--border-glass);
      transition: .25s ease;
      border-radius: 34px;
    }

    .slider:before {
      position: absolute;
      content: "";
      height: 14px;
      width: 14px;
      left: 3px;
      bottom: 3px;
      background-color: #ffffff;
      transition: .25s ease;
      border-radius: 50%;
      box-shadow: 0 1px 3px rgba(0,0,0,0.2);
    }

    input:checked + .slider {
      background-color: var(--accent);
    }

    input:checked + .slider:before {
      transform: translateX(18px);
    }

    .actions-grid {
      display: grid;
      grid-template-columns: 2fr 3fr;
      gap: 10px;
      margin-top: 8px;
    }

    .btn {
      border: none;
      padding: 11px 16px;
      border-radius: 10px;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
    }

    .btn-secondary {
      background: var(--bg-glass);
      border: 1px solid var(--border-glass);
      color: var(--text-secondary);
    }

    .btn-secondary:hover {
      color: var(--text-primary);
      background: rgba(255, 255, 255, 0.05);
      body.vscode-light & {
        background: rgba(0,0,0,0.02);
      }
    }

    .btn-primary {
      background: var(--accent);
      color: #ffffff;
      box-shadow: 0 4px 14px rgba(99, 102, 241, 0.3);
    }

    .btn-primary:hover {
      background: var(--accent-hover);
      box-shadow: 0 6px 20px rgba(99, 102, 241, 0.4);
      transform: translateY(-1px);
    }

    .btn-primary:active {
      transform: translateY(0);
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1 class="title">Prism Highlighter</h1>
      <p class="subtitle">Assign a vibrant style to your selected phrase</p>
      <div id="selection-badge" class="selection-badge ${hasSelection ? 'active' : 'inactive'}" title="${escapedSelection}">
        ${hasSelection ? `&ldquo;${shortSelection}&rdquo;` : `(No active selection or cursor word)`}
      </div>
    </div>

    <div>
      <div class="section-title">Select Color</div>
      <div class="swatches-grid">
        ${swatchesHtml}
      </div>
      <div id="empty-selection-tip" class="empty-selection-tip" style="display: ${hasSelection ? 'none' : 'flex'};">
        <span>💡 Select text or place cursor on a word to enable colors.</span>
      </div>
    </div>

    <div>
      <div class="section-title">Active Highlights</div>
      <div class="list-wrapper">
        ${listHtml}
      </div>
    </div>

    <div class="toggle-container">
      <div class="toggle-label">
        <span class="toggle-title">Save to Workspace</span>
        <span class="toggle-desc">Restore highlights on file load</span>
      </div>
      <label class="switch">
        <input type="checkbox" id="persist-toggle" onchange="togglePersistence(this.checked)" ${isPersistEnabled ? 'checked' : ''}>
        <span class="slider"></span>
      </label>
    </div>

    <div class="actions-grid">
      <button class="btn btn-secondary" onclick="clearAll()">Clear All</button>
      <button class="btn btn-primary" onclick="done()">
        <span>Done</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      </button>
    </div>
  </div>

  <script>
    const vscode = acquireVsCodeApi();

    let currentSelection = "${escapedSelection}";

    window.addEventListener('message', event => {
      const message = event.data;
      switch (message.command) {
        case 'updateSelection':
          const text = message.selectedText;
          currentSelection = text;
          const hasSel = text.trim().length > 0;
          
          // Update Selection Badge
          const badge = document.getElementById('selection-badge');
          if (badge) {
            badge.title = text;
            if (hasSel) {
              const shortText = text.length > 30 ? text.substring(0, 30) + '...' : text;
              badge.innerHTML = '&ldquo;' + escapeHtml(shortText) + '&rdquo;';
              badge.classList.remove('inactive');
              badge.classList.add('active');
            } else {
              badge.innerHTML = '(No active selection or cursor word)';
              badge.classList.remove('active');
              badge.classList.add('inactive');
            }
          }

          // Update Tip
          const tip = document.getElementById('empty-selection-tip');
          if (tip) {
            tip.style.display = hasSel ? 'none' : 'flex';
          }

          // Update Swatches
          const swatches = document.querySelectorAll('.swatch-btn');
          swatches.forEach(swatch => {
            if (hasSel) {
              swatch.classList.remove('disabled');
              swatch.removeAttribute('disabled');
              swatch.title = swatch.getAttribute('data-name') || '';
            } else {
              swatch.classList.add('disabled');
              swatch.setAttribute('disabled', 'true');
              swatch.title = 'Select text to activate colors';
            }
          });
          break;
      }
    });

    function escapeHtml(html) {
      return html
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }

    function selectColor(colorId) {
      if (!currentSelection || currentSelection.trim().length === 0) return;
      vscode.postMessage({
        command: 'selectColor',
        colorId: colorId
      });
    }

    function removeHighlight(text) {
      vscode.postMessage({
        command: 'removeHighlight',
        text: text
      });
    }

    function clearAll() {
      vscode.postMessage({
        command: 'clearAll'
      });
    }

    function togglePersistence(enabled) {
      vscode.postMessage({
        command: 'togglePersistence',
        enabled: enabled
      });
    }

    function done() {
      vscode.postMessage({
        command: 'done'
      });
    }
  </script>
</body>
</html>`;
  }

  private _escapeHtml(html: string): string {
    return html
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
