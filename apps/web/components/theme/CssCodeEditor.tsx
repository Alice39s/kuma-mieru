'use client';

import {
  autocompletion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { css } from '@codemirror/lang-css';
import { HighlightStyle, bracketMatching, syntaxHighlighting } from '@codemirror/language';
import { type Diagnostic, linter } from '@codemirror/lint';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, placeholder } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { useEffect, useMemo, useRef } from 'react';

import { CUSTOM_CSS_COMPLETION_TOKENS, KM_CSS_CLASS_COMPLETIONS } from '@/constants/theme';
import type { ResolvedColorMode } from '@/types/theme';
import { compileCustomCss } from '@/utils/theme/custom-css';

interface CssCodeEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  mode: ResolvedColorMode;
  placeholderText?: string;
  blockExternalUrls?: boolean;
}

function kmTokenCompletions(context: CompletionContext): CompletionResult | null {
  const varWord = context.matchBefore(/--[\w-]*/);
  if (varWord) {
    return {
      from: varWord.from,
      options: CUSTOM_CSS_COMPLETION_TOKENS.map(token => ({
        label: token,
        type: 'variable',
        detail: 'Theme token',
      })),
    };
  }

  const classWord = context.matchBefore(/\.km-[\w-]*/);
  if (classWord) {
    return {
      from: classWord.from,
      options: KM_CSS_CLASS_COMPLETIONS.map(item => ({
        label: item.label,
        type: 'class',
        detail: item.detail,
      })),
    };
  }

  return null;
}

function buildEditorTheme(mode: ResolvedColorMode) {
  const isDark = mode === 'dark';

  const highlight = HighlightStyle.define([
    { tag: tags.keyword, color: isDark ? '#c084fc' : '#7c3aed' },
    { tag: tags.propertyName, color: isDark ? '#7dd3fc' : '#0369a1' },
    { tag: tags.variableName, color: isDark ? '#fdba74' : '#c2410c' },
    { tag: [tags.string, tags.special(tags.string)], color: isDark ? '#86efac' : '#15803d' },
    { tag: [tags.number, tags.unit], color: isDark ? '#fcd34d' : '#b45309' },
    { tag: tags.comment, color: isDark ? '#71717a' : '#94a3b8', fontStyle: 'italic' },
    { tag: [tags.className, tags.tagName], color: isDark ? '#f472b6' : '#be185d' },
  ]);

  const chrome = EditorView.theme(
    {
      '&': {
        backgroundColor: isDark ? '#141418' : '#fafafa',
        color: isDark ? '#e4e4e7' : '#18181b',
        fontSize: '12.5px',
        fontFamily: 'var(--font-mono), ui-monospace, SFMono-Regular, Menlo, monospace',
        height: '260px',
      },
      '.cm-scroller': {
        overflow: 'auto',
      },
      '.cm-content': {
        padding: '8px 0',
        caretColor: isDark ? '#60a5fa' : '#2563eb',
      },
      '.cm-gutters': {
        backgroundColor: isDark ? '#111115' : '#f4f4f5',
        color: isDark ? '#71717a' : '#a1a1aa',
        borderRight: isDark ? '1px solid #27272a' : '1px solid #e4e4e7',
      },
      '.cm-activeLine': {
        backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.035)',
      },
      '.cm-activeLineGutter': {
        backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)',
      },
      '&.cm-focused': {
        outline: 'none',
      },
    },
    { dark: isDark }
  );

  return [chrome, syntaxHighlighting(highlight)];
}

export function CssCodeEditor({
  value,
  onChange,
  mode,
  placeholderText = '/* Write custom CSS using --km-* or --heroui-* tokens */',
  blockExternalUrls = false,
}: CssCodeEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const initialValueRef = useRef(value);
  const themeCompartmentRef = useRef(new Compartment());
  const placeholderCompartmentRef = useRef(new Compartment());
  const linterCompartmentRef = useRef(new Compartment());

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const postcssLinter = useMemo(
    () =>
      linter(
        view => {
          const text = view.state.doc.toString();
          if (!text.trim()) return [];

          const result = compileCustomCss(text, {
            layer: 'km-user-css',
            protectPlayground: true,
            blockExternalUrls,
          });

          const diagnostics: Diagnostic[] = [];
          for (const item of result.diagnostics) {
            const safeLine = Math.max(1, Math.min(item.line, view.state.doc.lines));
            const lineInfo = view.state.doc.line(safeLine);
            const from = Math.min(lineInfo.to, lineInfo.from + Math.max(0, item.column - 1));
            const to = item.endLine
              ? Math.min(
                  view.state.doc.length,
                  view.state.doc.line(Math.max(1, Math.min(item.endLine, view.state.doc.lines)))
                    .from + Math.max(0, (item.endColumn ?? item.column) - 1)
                )
              : Math.min(lineInfo.to, from + 1);

            diagnostics.push({
              from,
              to: Math.max(from, to),
              severity: item.severity,
              message: item.message,
            });
          }
          return diagnostics;
        },
        { delay: 250 }
      ),
    [blockExternalUrls]
  );

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [
        lineNumbers(),
        history(),
        bracketMatching(),
        css(),
        autocompletion({
          override: [kmTokenCompletions],
        }),
        linterCompartmentRef.current.of(postcssLinter),
        placeholderCompartmentRef.current.of(placeholder(placeholderText)),
        EditorView.lineWrapping,
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.updateListener.of(update => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        themeCompartmentRef.current.of(buildEditorTheme(mode)),
      ],
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Create the CodeMirror view once; dynamic mode/placeholder/linter updates reconfigure via Compartments below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: themeCompartmentRef.current.reconfigure(buildEditorTheme(mode)),
    });
  }, [mode]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: placeholderCompartmentRef.current.reconfigure(placeholder(placeholderText)),
    });
  }, [placeholderText]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: linterCompartmentRef.current.reconfigure(postcssLinter),
    });
  }, [postcssLinter]);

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

  return (
    <div
      ref={containerRef}
      className="overflow-hidden rounded-medium border border-divider focus-within:border-primary"
    />
  );
}
