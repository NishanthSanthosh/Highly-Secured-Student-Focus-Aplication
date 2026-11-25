import { useEffect, useMemo } from "react";
import CodeMirror, { EditorView, Prec, keymap } from "@uiw/react-codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { indentWithTab } from "@codemirror/commands";
import { dark } from "./ui";

const editorLook = EditorView.theme(
  {
    "&": { fontSize: "14px", background: dark.bg },
    ".cm-scroller": {
      fontFamily: "Consolas, 'Courier New', monospace",
      lineHeight: "1.6",
      padding: "0.4rem 0",
    },
    ".cm-gutters": {
      background: dark.bg,
      color: dark.muted,
      border: "none",
    },
    ".cm-activeLine, .cm-activeLineGutter": {
      background: "rgba(255, 255, 255, 0.05)",
    },
    "&.cm-focused": { outline: "none" },
  },
  { dark: true },
);

// The key bindings are created once and call whatever the latest handlers are.
// Only one editor is on screen at a time.
const latest = { run: () => {}, submit: () => {} };

// Ctrl/Cmd + Enter runs the samples, Ctrl/Cmd + Shift + Enter checks everything.
export default function CodeEditor({
  value,
  onChange,
  onRun,
  onSubmit,
  height,
}) {
  useEffect(() => {
    latest.run = onRun;
    latest.submit = onSubmit;
  });

  const extensions = useMemo(
    () => [
      javascript(),
      Prec.highest(editorLook),
      Prec.highest(
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              latest.run();
              return true;
            },
          },
          {
            key: "Mod-Shift-Enter",
            run: () => {
              latest.submit();
              return true;
            },
          },
        ]),
      ),
      keymap.of([indentWithTab]),
    ],
    [],
  );

  return (
    <CodeMirror
      value={value}
      height={height}
      theme="dark"
      extensions={extensions}
      onChange={onChange}
      basicSetup={{ tabSize: 2, foldGutter: false }}
    />
  );
}
