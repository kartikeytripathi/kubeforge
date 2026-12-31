"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef } from "react";
import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";

// Use the locally bundled Monaco instead of CDN
loader.config({ monaco });

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false });

interface Props {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
}

export function YamlEditor({ value, onChange, readOnly = false }: Props) {
  // The editor owns its text while the learner types. Passing `value` straight to
  // @monaco-editor/react made it overwrite the whole document whenever a render carried
  // an older value than the editor held, which under load dropped keystrokes (typing
  // `"list` could leave `"l`). Here a new `value` is applied only when it is a real
  // outside change (Reset, Reveal solution, a different exam task), never when it is a
  // late echo of something typed.
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const latestValue = useRef(value);
  const typed = useRef(new Set<string>()); // values emitted by typing, not yet caught up
  const applyingOutside = useRef(false);

  const syncFromProps = useCallback(() => {
    const editor = editorRef.current;
    const next = latestValue.current;
    if (!editor) return;
    if (next === editor.getValue()) {
      typed.current.clear(); // parent has caught up with the editor
      return;
    }
    if (typed.current.has(next)) return; // a stale render of earlier typing
    const model = editor.getModel();
    if (!model) return;
    applyingOutside.current = true;
    if (editor.getOption(monaco.editor.EditorOption.readOnly)) {
      editor.setValue(next); // executeEdits is refused on a read-only editor
    } else {
      // An edit rather than setValue, so Undo can take the learner back.
      editor.executeEdits("props", [{ range: model.getFullModelRange(), text: next, forceMoveMarkers: true }]);
      editor.pushUndoStop();
    }
    applyingOutside.current = false;
    typed.current.clear();
  }, []);

  useEffect(() => {
    latestValue.current = value;
    syncFromProps();
  }, [value, syncFromProps]);

  const handleMount = useCallback(
    (editor: monaco.editor.IStandaloneCodeEditor) => {
      editorRef.current = editor;
      syncFromProps(); // the value may have changed while the editor was loading
    },
    [syncFromProps]
  );

  const handleChange = useCallback(
    (val: string | undefined) => {
      if (val === undefined || applyingOutside.current) return;
      if (typed.current.size > 500) typed.current.clear();
      typed.current.add(val);
      onChange(val);
    },
    [onChange]
  );

  return (
    <div className="h-full w-full overflow-hidden rounded-lg border border-surface-600 bg-surface-800">
      <div className="h-full">
        <MonacoEditor
          height="100%"
          defaultLanguage="yaml"
          defaultValue={value}
          onMount={handleMount}
          onChange={handleChange}
          theme="vs-dark"
          options={{
            fontSize: 13,
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            lineNumbers: "on",
            readOnly,
            tabSize: 2,
            insertSpaces: true,
            wordWrap: "on",
            renderWhitespace: "boundary",
            padding: { top: 8, bottom: 8 },
            automaticLayout: true,
          }}
          loading={
            <div className="flex h-full items-center justify-center text-sm text-gray-500">
              Loading editor…
            </div>
          }
        />
      </div>
    </div>
  );
}
