// Bundled by tests/group-editor-ui.test.mjs (esbuild) and run inside jsdom: mounts the
// real group editor with props supplied by the test.
import { act } from 'react';
import type { ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import GroupEditor from '../../src/GroupEditor';

let root: Root | null = null;

export async function mount(container: HTMLElement, props: ComponentProps<typeof GroupEditor>) {
  await act(async () => {
    root = createRoot(container);
    root.render(<GroupEditor {...props} />);
  });
}
export { act };
export { setLanguage } from '../../src/i18n';
