import { useCallback, useEffect, useMemo, useState } from 'react';
import { EditorView } from './components/EditorView';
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

/**
 * Root application coordinating script editing, localStorage persistence, and the prompter view.
 */
export function App({ speechProvider }: AppProps) {
  const [scriptText, setScriptText] = useState<string>(() => loadScript());
  const [settings, setSettings] = useState<PrompterSettings>(() => loadSettings());
  const [mode, setMode] = useState<AppMode>('editor');

  useEffect(() => {
    document.title =
      mode === 'editor'
        ? 'Editor | Voice Teleprompter'
        : 'Prompter | Voice Teleprompter';
  }, [mode]);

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

  return (
    <main className="app-shell">
      {mode === 'editor' ? (
        <EditorView
          script={scriptText}
          onChange={handleScriptChange}
          onStart={handleStartPrompter}
        />
      ) : (
        <PrompterView
          script={parsedScript}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onExit={handleExitPrompter}
          speechProvider={speechProvider}
        />
      )}
    </main>
  );
}
