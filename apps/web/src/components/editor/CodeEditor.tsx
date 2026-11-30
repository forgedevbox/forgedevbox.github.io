import React, { useEffect, useRef, useState } from 'react';
import { EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  lineNumbers,
  placeholder as cmPlaceholder,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { foldGutter, foldKeymap, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { oneDark } from '@codemirror/theme-one-dark';

export type EditorLanguage = 'json' | 'markdown' | 'javascript' | 'html' | 'plain';

export interface HighlightRange {
  from: number;
  to: number;
}

interface CodeEditorProps {
  value: string;
  onChange?: (value: string) => void;
  language?: EditorLanguage;
  readOnly?: boolean;
  placeholder?: string;
  minHeight?: string;
  maxHeight?: string;
  highlightRanges?: HighlightRange[];
  errorLine?: number | null;
  ariaLabel?: string;
}

const setHighlightsEffect = StateEffect.define<HighlightRange[]>();
const setErrorLineEffect = StateEffect.define<number | null>();

const matchMark = Decoration.mark({ class: 'cm-regex-match' });
const errorLineMark = Decoration.line({
  attributes: { style: 'background-color: rgba(244, 63, 94, 0.16);' },
});

const highlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    decorations = decorations.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setHighlightsEffect)) {
        const builder = new RangeSetBuilder<Decoration>();
        const docLen = tr.state.doc.length;
        const sorted = [...effect.value]
          .filter((r) => r.from >= 0 && r.to > r.from && r.to <= docLen)
          .sort((a, b) => a.from - b.from || a.to - b.to);
        for (const r of sorted) {
          builder.add(r.from, r.to, matchMark);
        }
        return builder.finish();
      }
    }
    return decorations;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const errorLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    decorations = decorations.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setErrorLineEffect)) {
        if (!effect.value || effect.value < 1 || effect.value > tr.state.doc.lines) {
          return Decoration.none;
        }
        const line = tr.state.doc.line(effect.value);
        return Decoration.set([errorLineMark.range(line.from)]);
      }
    }
    return decorations;
  },
  provide: (f) => EditorView.decorations.from(f),
});

function getLanguageExtension(lang: EditorLanguage) {
  switch (lang) {
    case 'json':
      return json();
    case 'markdown':
      return markdown();
    case 'javascript':
      return javascript();
    case 'html':
      return html();
    default:
      return [];
  }
}

export default function CodeEditor({
  value,
  onChange,
  language = 'plain',
  readOnly = false,
  placeholder = '',
  minHeight = '340px',
  maxHeight = '540px',
  highlightRanges = [],
  errorLine = null,
  ariaLabel = 'Code editor',
}: CodeEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const extensions = [
      lineNumbers(),
      foldGutter(),
      history(),
      highlightSelectionMatches(),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, ...searchKeymap]),
      getLanguageExtension(language),
      highlightField,
      errorLineField,
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
      EditorState.readOnly.of(readOnly),
      EditorView.editable.of(!readOnly),
      EditorView.theme({
        '&': {
          minHeight,
          maxHeight,
          backgroundColor: isDark ? '#09090b' : '#ffffff',
          color: isDark ? '#f4f4f5' : '#0f172a',
        },
        '.cm-scroller': {
          overflow: 'auto',
          minHeight,
          maxHeight,
        },
        '.cm-gutters': {
          backgroundColor: isDark ? '#111114' : '#f8fafc',
          borderRight: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
          color: isDark ? '#71717a' : '#64748b',
        },
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !readOnly) {
          onChangeRef.current?.(update.state.doc.toString());
        }
      }),
    ];

    if (placeholder) {
      extensions.push(cmPlaceholder(placeholder));
    }
    if (isDark) {
      extensions.push(oneDark);
    }

    const state = EditorState.create({
      doc: value,
      extensions,
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;

    if (highlightRanges.length > 0) {
      view.dispatch({ effects: setHighlightsEffect.of(highlightRanges) });
    }
    if (errorLine) {
      view.dispatch({ effects: setErrorLineEffect.of(errorLine) });
    }

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [language, readOnly, isDark, minHeight, maxHeight, placeholder, ariaLabel]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: setHighlightsEffect.of(highlightRanges) });
  }, [highlightRanges]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: setErrorLineEffect.of(errorLine) });
  }, [errorLine]);

  return (
    <div
      ref={containerRef}
      style={{ minHeight }}
      className="w-full overflow-hidden rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
    />
  );
}
