(function (root) {
  'use strict';

  // Editor de código estilo VS Code (Monaco) con ayudas para la API SPIKE.
  // Si Monaco no carga (sin internet), usa un <textarea> simple como respaldo.
  const MONACO_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min';

  const PY_KEYWORDS = ['False', 'None', 'True', 'and', 'as', 'async', 'await', 'break', 'continue', 'def', 'elif',
    'else', 'for', 'from', 'if', 'import', 'in', 'is', 'lambda', 'not', 'or', 'pass', 'return', 'while'];
  const PY_BUILTINS = {
    print: 'print(*valores) — muestra valores en la Terminal.',
    range: 'range(inicio, fin, paso) — secuencia de números para ciclos for.',
    len: 'len(x) — cantidad de elementos.',
    abs: 'abs(x) — valor absoluto.',
    int: 'int(x) — convierte a entero.',
    round: 'round(x, decimales) — redondea.',
    min: 'min(a, b, …) — el menor.',
    max: 'max(a, b, …) — el mayor.',
    str: 'str(x) — convierte a texto.'
  };

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
      document.head.appendChild(s);
    });
  }

  // ------------------------------------------------------------------ análisis estático
  // Avisos antes de ejecutar: llamadas no admitidas y movimientos sin await.
  function lintSpike(code, API) {
    const problems = [];
    const lines = code.split('\n');
    const modRe = /\b(motor_pair|motor|force_sensor|distance_sensor|color_sensor|color|runloop|port|light_matrix|motion_sensor|sound)\.([A-Za-z_]\w*)/g;
    lines.forEach((raw, i) => {
      const line = raw.replace(/#.*$/, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""');
      let m;
      modRe.lastIndex = 0;
      while ((m = modRe.exec(line)) !== null) {
        const [full, mod, member] = m;
        const spec = API[mod];
        if (!spec) continue;
        const startCol = m.index + 1;
        if (!spec.members[member]) {
          problems.push({
            line: i + 1, startCol, endCol: startCol + full.length, severity: 'warning',
            message: `${mod}.${member} no está en la API admitida por el simulador. Al ejecutar se rechazará.`
          });
        } else if (spec.members[member].awaitable) {
          const before = line.slice(0, m.index);
          if (!/\bawait\s+$/.test(before) && !/\blambda\b/.test(before)) {
            problems.push({
              line: i + 1, startCol, endCol: startCol + full.length, severity: 'info',
              message: `Falta "await": ${mod}.${member}() es asíncrona. Sin await, en un SPIKE real el programa no esperaría a que termine.`
            });
          }
        }
      }
    });
    if (/async\s+def\s+main\s*\(/.test(code) && !/runloop\.run\s*\(/.test(code)) {
      problems.push({
        line: lines.length, startCol: 1, endCol: 2, severity: 'warning',
        message: 'Definiste async def main() pero no lo ejecutas: agrega runloop.run(main()) al final.'
      });
    }
    return problems;
  }

  function userSymbols(code) {
    const vars = new Set();
    const funcs = new Set();
    let m;
    const varRe = /^\s*([A-Za-z_]\w*)\s*(?:,\s*[A-Za-z_]\w*\s*)*=(?!=)/gm;
    while ((m = varRe.exec(code)) !== null) vars.add(m[1]);
    const forRe = /\bfor\s+([A-Za-z_]\w*)\s+in\b/g;
    while ((m = forRe.exec(code)) !== null) vars.add(m[1]);
    const defRe = /\bdef\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/g;
    while ((m = defRe.exec(code)) !== null) {
      funcs.add(m[1]);
      m[2].split(',').map((p) => p.split('=')[0].trim()).filter(Boolean).forEach((p) => vars.add(p));
    }
    return { vars: [...vars], funcs: [...funcs] };
  }

  class CodeEditor {
    constructor(container, opts = {}) {
      this.container = container;
      this.opts = opts;
      this.kind = null;
      this.monaco = null;
      this.editor = null;
      this.models = new Map();
      this.viewStates = new Map();
      this.currentId = null;
      this.decorations = [];
      this.API = (root.SimApp.SpikeApi || {}).SPIKE_API || {};
      this.SNIPPETS = (root.SimApp.SpikeApi || {}).SNIPPETS || [];
    }

    async init() {
      try {
        await this._initMonaco();
        this.kind = 'monaco';
      } catch (err) {
        console.warn('Monaco no disponible, usando editor simple:', err);
        this._initFallback();
        this.kind = 'fallback';
      }
      return this.kind;
    }

    async _initMonaco() {
      root.MonacoEnvironment = {
        getWorkerUrl() {
          const src = `self.MonacoEnvironment={baseUrl:'${MONACO_BASE}/'};importScripts('${MONACO_BASE}/vs/base/worker/workerMain.js');`;
          return `data:text/javascript;charset=utf-8,${encodeURIComponent(src)}`;
        }
      };
      await loadScript(`${MONACO_BASE}/vs/loader.min.js`);
      await new Promise((resolve, reject) => {
        root.require.config({ paths: { vs: `${MONACO_BASE}/vs` } });
        root.require(['vs/editor/editor.main'], resolve, reject);
      });
      const monaco = root.monaco;
      this.monaco = monaco;

      monaco.editor.defineTheme('spike-dark', {
        base: 'vs-dark',
        inherit: true,
        rules: [
          { token: 'comment', foreground: '6A9955', fontStyle: 'italic' },
          { token: 'keyword', foreground: 'C586C0' },
          { token: 'string', foreground: 'CE9178' },
          { token: 'number', foreground: 'B5CEA8' }
        ],
        colors: {
          'editor.background': '#1f1f1f',
          'editor.lineHighlightBackground': '#2a2d2e',
          'editorLineNumber.activeForeground': '#cccccc',
          'editorGutter.background': '#1f1f1f',
          'minimap.background': '#1f1f1f'
        }
      });

      this.editor = monaco.editor.create(this.container, {
        theme: 'spike-dark',
        language: 'python',
        fontFamily: '"JetBrains Mono", Consolas, "Courier New", monospace',
        fontSize: 14,
        lineHeight: 21,
        fontLigatures: false,
        tabSize: 4,
        insertSpaces: true,
        automaticLayout: true,
        glyphMargin: true,
        minimap: { enabled: true, renderCharacters: false, maxColumn: 80 },
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        renderLineHighlight: 'all',
        bracketPairColorization: { enabled: true },
        guides: { indentation: true, bracketPairs: true },
        suggest: { preview: true, showStatusBar: true, snippetsPreventQuickSuggestions: false },
        quickSuggestions: { other: true, comments: false, strings: false },
        wordBasedSuggestions: 'off',
        fixedOverflowWidgets: true,
        padding: { top: 8 }
      });

      this._registerProviders();

      this.editor.onDidChangeModelContent(() => {
        this._clearRunDecorations();
        this._lintSoon();
        if (this.opts.onChange) this.opts.onChange(this.currentId, this.getValue());
      });
      this.editor.onDidChangeCursorPosition((e) => {
        if (this.opts.onCursor) this.opts.onCursor(e.position.lineNumber, e.position.column);
      });
      this.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
        if (this.opts.onRun) this.opts.onRun();
      });
      monaco.editor.onDidChangeMarkers(() => this._emitProblems());
    }

    _initFallback() {
      const ta = document.createElement('textarea');
      ta.className = 'fallback-editor';
      ta.spellcheck = false;
      ta.setAttribute('aria-label', 'Editor de código Python');
      this.container.appendChild(ta);
      this.textarea = ta;
      this.fallbackDocs = new Map();
      ta.addEventListener('input', () => {
        this.fallbackDocs.set(this.currentId, ta.value);
        this._lintSoon();
        if (this.opts.onChange) this.opts.onChange(this.currentId, ta.value);
      });
      ta.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          if (this.opts.onRun) this.opts.onRun();
        } else if (e.key === 'Tab') {
          e.preventDefault();
          const s = ta.selectionStart;
          ta.value = ta.value.slice(0, s) + '    ' + ta.value.slice(ta.selectionEnd);
          ta.selectionStart = ta.selectionEnd = s + 4;
          ta.dispatchEvent(new Event('input'));
        }
      });
      const updateCursor = () => {
        const before = ta.value.slice(0, ta.selectionStart).split('\n');
        if (this.opts.onCursor) this.opts.onCursor(before.length, before[before.length - 1].length + 1);
      };
      ta.addEventListener('keyup', updateCursor);
      ta.addEventListener('click', updateCursor);
    }

    // ---------------------------------------------------------------- archivos (pestañas)
    openFile(id, code) {
      if (this.kind === 'monaco') {
        if (this.currentId && this.models.has(this.currentId)) {
          this.viewStates.set(this.currentId, this.editor.saveViewState());
        }
        let model = this.models.get(id);
        if (!model) {
          model = this.monaco.editor.createModel(code, 'python', this.monaco.Uri.parse(`inmemory://spike/${id}`));
          this.models.set(id, model);
        }
        this.currentId = id;
        this.editor.setModel(model);
        const vs = this.viewStates.get(id);
        if (vs) this.editor.restoreViewState(vs);
        this.decorations = [];
        this._lint();
        this._emitProblems();
      } else {
        if (this.currentId) this.fallbackDocs.set(this.currentId, this.textarea.value);
        this.currentId = id;
        this.textarea.value = this.fallbackDocs.has(id) ? this.fallbackDocs.get(id) : code;
        this._lint();
      }
    }

    closeFile(id) {
      if (this.kind === 'monaco') {
        const model = this.models.get(id);
        if (model) model.dispose();
        this.models.delete(id);
        this.viewStates.delete(id);
      } else {
        this.fallbackDocs.delete(id);
      }
    }

    getValue() {
      if (this.kind === 'monaco') return this.editor.getValue();
      return this.textarea ? this.textarea.value : '';
    }

    setValue(code) {
      if (this.kind === 'monaco') this.editor.setValue(code);
      else if (this.textarea) {
        this.textarea.value = code;
        this.fallbackDocs.set(this.currentId, code);
      }
    }

    focus() {
      if (this.kind === 'monaco') this.editor.focus();
      else if (this.textarea) this.textarea.focus();
    }

    layout() {
      if (this.kind === 'monaco') this.editor.layout();
    }

    revealLine(line) {
      if (this.kind === 'monaco') {
        this.editor.revealLineInCenterIfOutsideViewport(line);
        this.editor.setPosition({ lineNumber: line, column: 1 });
        this.editor.focus();
      }
    }

    // Inserta un fragmento en la posición del cursor (con marcadores si es Monaco)
    insertSnippet(body) {
      if (this.kind === 'monaco') {
        this.editor.focus();
        const ctrl = this.editor.getContribution('snippetController2');
        if (ctrl) ctrl.insert(body);
        else this.editor.trigger('spike', 'type', { text: body.replace(/\$\{\d+:?([^}]*)\}/g, '$1') });
      } else if (this.textarea) {
        const plain = body.replace(/\$\{\d+:?([^}]*)\}/g, '$1').replace(/\$0/g, '');
        const s = this.textarea.selectionStart;
        this.textarea.value = this.textarea.value.slice(0, s) + plain + this.textarea.value.slice(this.textarea.selectionEnd);
        this.textarea.dispatchEvent(new Event('input'));
      }
    }

    // ---------------------------------------------------------------- resaltado de ejecución
    // opts.trail: líneas ejecutadas justo antes (estela); opts.inline: valores a mostrar al final de la línea
    setActiveLine(line, opts = {}) {
      if (this.kind !== 'monaco') return;
      if (!line) {
        this.decorations = this.editor.deltaDecorations(this.decorations, []);
        return;
      }
      const model = this.editor.getModel();
      const max = model ? model.getLineCount() : line;
      const deco = [];
      (opts.trail || []).forEach((ln, i) => {
        if (ln && ln !== line && ln <= max) {
          deco.push({
            range: new this.monaco.Range(ln, 1, ln, 1),
            options: { isWholeLine: true, className: i === 0 ? 'line-trail-1' : 'line-trail-2' }
          });
        }
      });
      (opts.callers || []).forEach((ln) => {
        if (ln && ln !== line && ln <= max) {
          deco.push({
            range: new this.monaco.Range(ln, 1, ln, 1),
            options: { isWholeLine: true, className: 'line-caller', glyphMarginClassName: 'glyph-caller', glyphMarginHoverMessage: { value: 'Esta línea llamó a la función que se está ejecutando' } }
          });
        }
      });
      const active = { isWholeLine: true, className: 'line-active', glyphMarginClassName: 'glyph-active' };
      if (opts.inline) {
        active.after = { content: `   ${opts.inline}`, inlineClassName: 'inline-values' };
      }
      deco.push({ range: new this.monaco.Range(line, 1, line, model ? model.getLineMaxColumn(Math.min(line, max)) : 1), options: active });
      this.decorations = this.editor.deltaDecorations(this.decorations, deco);
      this.editor.revealLineInCenterIfOutsideViewport(line, 1);
    }

    setReadOnly(on) {
      if (this.kind === 'monaco') this.editor.updateOptions({ readOnly: on, readOnlyMessage: { value: 'Detén la ejecución para editar el código.' } });
      else if (this.textarea) this.textarea.readOnly = on;
    }

    setErrorLine(line, message) {
      this._setRunDecoration(line, 'line-error', 'glyph-error');
      if (this.kind === 'monaco' && line) {
        const model = this.editor.getModel();
        const maxCol = model.getLineMaxColumn(Math.min(line, model.getLineCount()));
        this.monaco.editor.setModelMarkers(model, 'python', [{
          startLineNumber: line, endLineNumber: line, startColumn: 1, endColumn: maxCol,
          message, severity: this.monaco.MarkerSeverity.Error, source: 'Python'
        }]);
        this.editor.revealLineInCenterIfOutsideViewport(line);
      } else if (!line) {
        this.clearRuntimeErrors();
      }
      if (this.kind !== 'monaco') this._emitProblems(line ? [{ line, message, severity: 'error', source: 'Python' }] : []);
    }

    clearRuntimeErrors() {
      if (this.kind === 'monaco') {
        const model = this.editor.getModel();
        if (model) this.monaco.editor.setModelMarkers(model, 'python', []);
      }
    }

    _setRunDecoration(line, cls, glyph) {
      if (this.kind !== 'monaco') return;
      const deco = line ? [{
        range: new this.monaco.Range(line, 1, line, 1),
        options: { isWholeLine: true, className: cls, glyphMarginClassName: glyph }
      }] : [];
      this.decorations = this.editor.deltaDecorations(this.decorations, deco);
      if (line) this.editor.revealLineInCenterIfOutsideViewport(line);
    }

    _clearRunDecorations() {
      if (this.kind === 'monaco' && this.decorations.length) {
        this.decorations = this.editor.deltaDecorations(this.decorations, []);
      }
      this.clearRuntimeErrors();
    }

    // ---------------------------------------------------------------- problemas
    _lintSoon() {
      clearTimeout(this._lintTimer);
      this._lintTimer = setTimeout(() => this._lint(), 350);
    }

    _lint() {
      const problems = lintSpike(this.getValue(), this.API);
      if (this.kind === 'monaco') {
        const sev = { warning: this.monaco.MarkerSeverity.Warning, info: this.monaco.MarkerSeverity.Info };
        const model = this.editor.getModel();
        if (!model) return;
        this.monaco.editor.setModelMarkers(model, 'spike', problems.map((p) => ({
          startLineNumber: p.line, endLineNumber: p.line, startColumn: p.startCol, endColumn: p.endCol,
          message: p.message, severity: sev[p.severity], source: 'SPIKE'
        })));
      } else {
        this._staticProblems = problems.map((p) => ({ ...p, source: 'SPIKE' }));
        this._emitProblems();
      }
    }

    _emitProblems(extra) {
      if (!this.opts.onProblems) return;
      if (this.kind === 'monaco') {
        const model = this.editor.getModel();
        if (!model) return;
        const names = { 8: 'error', 4: 'warning', 2: 'info', 1: 'info' };
        const list = this.monaco.editor.getModelMarkers({ resource: model.uri }).map((mk) => ({
          line: mk.startLineNumber, col: mk.startColumn, message: mk.message,
          severity: names[mk.severity] || 'info', source: mk.source || mk.owner
        }));
        this.opts.onProblems(list);
      } else {
        this.opts.onProblems([...(extra || []), ...(this._staticProblems || [])]);
      }
    }

    // ---------------------------------------------------------------- IntelliSense SPIKE
    _registerProviders() {
      const monaco = this.monaco;
      const API = this.API;
      const K = monaco.languages.CompletionItemKind;
      const md = (s) => ({ value: s, isTrusted: false });

      const memberDoc = (mod, name, spec) => {
        const head = spec.sig ? `\`\`\`python\n${mod}.${spec.sig}\n\`\`\`\n` : `\`${mod}.${name}\`\n\n`;
        return md(`${head}${spec.doc}${spec.awaitable ? '\n\n*Asíncrona: escríbela con `await` dentro de `async def`.*' : ''}`);
      };

      monaco.languages.registerCompletionItemProvider('python', {
        triggerCharacters: ['.'],
        provideCompletionItems: (model, position) => {
          const text = model.getValueInRange({
            startLineNumber: position.lineNumber, startColumn: 1, endLineNumber: position.lineNumber, endColumn: position.column
          });
          if (/^\s*#/.test(text)) return { suggestions: [] };
          const word = model.getWordUntilPosition(position);
          const range = {
            startLineNumber: position.lineNumber, endLineNumber: position.lineNumber,
            startColumn: word.startColumn, endColumn: word.endColumn
          };

          const dot = text.match(/([A-Za-z_]\w*)\.(\w*)$/);
          if (dot) {
            const spec = API[dot[1]];
            if (!spec) return { suggestions: [] };
            return {
              suggestions: Object.entries(spec.members).map(([name, m], i) => ({
                label: name,
                kind: m.kind === 'const' ? K.Constant : K.Function,
                detail: m.sig ? `${dot[1]}.${m.sig}` : m.doc,
                documentation: memberDoc(dot[1], name, m),
                insertText: m.snippet || name,
                insertTextRules: m.snippet ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
                sortText: String(i).padStart(3, '0'),
                range
              }))
            };
          }

          const suggestions = [];
          Object.entries(API).forEach(([name, spec]) => {
            suggestions.push({ label: name, kind: K.Module, detail: 'Módulo SPIKE', documentation: md(spec.doc), insertText: name, range, sortText: `1${name}` });
          });
          const { vars, funcs } = userSymbols(model.getValue());
          vars.forEach((v) => suggestions.push({ label: v, kind: K.Variable, detail: 'variable de tu programa', insertText: v, range, sortText: `0${v}` }));
          funcs.forEach((f) => suggestions.push({ label: f, kind: K.Function, detail: 'función de tu programa', insertText: `${f}()`, range, sortText: `0${f}` }));
          PY_KEYWORDS.forEach((k) => suggestions.push({ label: k, kind: K.Keyword, insertText: k, range, sortText: `3${k}` }));
          Object.entries(PY_BUILTINS).forEach(([b, doc]) => suggestions.push({ label: b, kind: K.Function, detail: 'Python', documentation: md(doc), insertText: b, range, sortText: `2${b}` }));
          this.SNIPPETS.forEach((s) => suggestions.push({
            label: s.label, kind: K.Snippet, detail: 'Fragmento SPIKE', documentation: md(`${s.doc}\n\n\`\`\`python\n${s.body.replace(/\$\{\d+:?([^}]*)\}/g, '$1').replace(/\$0/g, '')}\n\`\`\``),
            insertText: s.body, insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, range, sortText: `4${s.label}`
          }));
          return { suggestions };
        }
      });

      monaco.languages.registerHoverProvider('python', {
        provideHover: (model, position) => {
          const w = model.getWordAtPosition(position);
          if (!w) return null;
          const line = model.getLineContent(position.lineNumber);
          const before = line.slice(0, w.startColumn - 1);
          const owner = before.match(/([A-Za-z_]\w*)\.$/);
          const range = new monaco.Range(position.lineNumber, w.startColumn, position.lineNumber, w.endColumn);
          if (owner && API[owner[1]] && API[owner[1]].members[w.word]) {
            return { range, contents: [memberDoc(owner[1], w.word, API[owner[1]].members[w.word])] };
          }
          if (API[w.word] && !owner) {
            return { range, contents: [md(`**${w.word}** — módulo SPIKE\n\n${API[w.word].doc}`)] };
          }
          if (PY_BUILTINS[w.word] && !owner) return { range, contents: [md(PY_BUILTINS[w.word])] };
          return null;
        }
      });

      monaco.languages.registerSignatureHelpProvider('python', {
        signatureHelpTriggerCharacters: ['(', ','],
        signatureHelpRetriggerCharacters: [','],
        provideSignatureHelp: (model, position) => {
          const text = model.getValueInRange({
            startLineNumber: Math.max(1, position.lineNumber - 3), startColumn: 1,
            endLineNumber: position.lineNumber, endColumn: position.column
          });
          let depth = 0;
          let commas = 0;
          for (let i = text.length - 1; i >= 0; i -= 1) {
            const ch = text[i];
            if (ch === ')') depth += 1;
            else if (ch === '(') {
              if (depth === 0) {
                const call = text.slice(0, i).match(/([A-Za-z_]\w*)\.([A-Za-z_]\w*)\s*$/);
                const spec = call && API[call[1]] && API[call[1]].members[call[2]];
                if (!spec || !spec.sig) return null;
                const inner = spec.sig.replace(/^await\s+/, '').match(/\(([^)]*)\)/);
                const params = inner ? inner[1].split(',').map((p) => p.trim()).filter(Boolean) : [];
                return {
                  value: {
                    signatures: [{
                      label: `${call[1]}.${spec.sig.replace(/^await\s+/, '')}`,
                      documentation: spec.doc,
                      parameters: params.map((p) => ({ label: p }))
                    }],
                    activeSignature: 0,
                    activeParameter: Math.min(commas, Math.max(0, params.length - 1))
                  },
                  dispose() {}
                };
              }
              depth -= 1;
            } else if (ch === ',' && depth === 0) commas += 1;
          }
          return null;
        }
      });
    }
  }

  const api = { CodeEditor, lintSpike, userSymbols };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SimApp = root.SimApp || {};
    root.SimApp.Editor = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
