import { useCallback, useEffect, useMemo, useState } from 'react';
import { EditorView } from './components/EditorView';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { PrompterView } from './components/PrompterView';
import { parseScript } from './core/scriptParser';
import type { PrompterSettings, SpeechProvider } from './core/types';
import {
  loadScript,
  loadSettings,
  saveScript,
  saveSettings,
} from './storage/persistence';

export interface AppProps {
  speechProvider?: SpeechProvider;
}

type AppMode = 'editor' | 'prompter';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName;
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    target.isContentEditable
  );
}

/**
 * Root application coordinating script editing, localStorage persistence, and the prompter view.
 */
export function App({ speechProvider }: AppProps) {
  const [scriptText, setScriptText] = useState<string>(() => loadScript());
  const [settings, setSettings] = useState<PrompterSettings>(() => loadSettings());
  const [mode, setMode] = useState<AppMode>('editor');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    document.title =
      mode === 'editor'
        ? 'Editor | Voice Teleprompter'
        : 'Prompter | Voice Teleprompter';
  }, [mode]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }
      if (event.key === '?' && !shortcutsOpen) {
        event.preventDefault();
        setShortcutsOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutsOpen]);

  const parsedScript = useMemo(() => parseScript(scriptText), [scriptText]);

  const handleScriptChange = useCallback((nextText: string) => {
    setScriptText(nextText);
    saveScript(nextText);
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<PrompterSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleStartPrompter = useCallback(() => {
    if (parsedScript.tokens.length > 0) {
      setMode('prompter');
    }
  }, [parsedScript.tokens.length]);

  const handleExitPrompter = useCallback(() => {
    setMode('editor');
  }, []);

  const handleOpenShortcuts = useCallback(() => {
    setShortcutsOpen(true);
  }, []);

  const handleCloseShortcuts = useCallback(() => {
    setShortcutsOpen(false);
  }, []);

  return (
    <main className="app-shell">
      {mode === 'editor' ? (
        <EditorView
          script={scriptText}
          onChange={handleScriptChange}
          onStart={handleStartPrompter}
          onOpenShortcuts={handleOpenShortcuts}
        />
      ) : (
        <PrompterView
          script={parsedScript}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onExit={handleExitPrompter}
          speechProvider={speechProvider}
          shortcutsOpen={shortcutsOpen}
          onOpenShortcuts={handleOpenShortcuts}
        />
      )}

      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={handleCloseShortcuts}
        activeScope={mode}
      />
    </main>
  );
}
