import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EditorView } from '../src/components/EditorView';

describe('EditorView', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders textarea with aria-label "Guion", live block/word counts, and enabled start button', () => {
    const onChange = vi.fn();
    const onStart = vi.fn();
    render(
      <EditorView
        script={'Primera frase gancho\n\nSegunda frase con cuatro palabras'}
        onChange={onChange}
        onStart={onStart}
      />
    );

    const textarea = screen.getByLabelText('Guion') as HTMLTextAreaElement;
    expect(textarea.value).toBe('Primera frase gancho\n\nSegunda frase con cuatro palabras');

    expect(screen.getByText(/2 bloques/i)).toBeTruthy();
    expect(screen.getByText(/8 palabras/i)).toBeTruthy();

    const startButton = screen.getByRole('button', { name: /Iniciar Prompter/i }) as HTMLButtonElement;
    expect(startButton.disabled).toBe(false);

    fireEvent.click(startButton);
    expect(onStart).toHaveBeenCalledTimes(1);

    fireEvent.change(textarea, { target: { value: 'Nuevo guion' } });
    expect(onChange).toHaveBeenCalledWith('Nuevo guion');
  });

  it('disables Iniciar Prompter and ignores Cmd/Ctrl+Enter when script has zero tokens', () => {
    const onStart = vi.fn();
    render(<EditorView script="   ---   " onChange={vi.fn()} onStart={onStart} />);

    expect(screen.getByText(/0 bloques/i)).toBeTruthy();
    expect(screen.getByText(/0 palabras/i)).toBeTruthy();

    const startButton = screen.getByRole('button', { name: /Iniciar Prompter/i }) as HTMLButtonElement;
    expect(startButton.disabled).toBe(true);

    const textarea = screen.getByLabelText('Guion');
    fireEvent.keyDown(textarea, { key: 'Enter', metaKey: true });
    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });
    expect(onStart).not.toHaveBeenCalled();
  });

  it('starts prompter on Cmd+Enter or Ctrl+Enter when script has tokens', () => {
    const onStart = vi.fn();
    render(<EditorView script="Hola mundo" onChange={vi.fn()} onStart={onStart} />);

    const textarea = screen.getByLabelText('Guion');
    fireEvent.keyDown(textarea, { key: 'Enter', metaKey: true });
    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });
    expect(onStart).toHaveBeenCalledTimes(2);
  });
});
