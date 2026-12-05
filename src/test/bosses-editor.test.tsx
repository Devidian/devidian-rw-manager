import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BossesTab } from '@/components/BossesTab';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'en' } }) }));

describe('bosses editor', () => {
  afterEach(() => vi.restoreAllMocks());
  it('duplicates a boss without saving and keeps loot references', async () => {
    const requests: Record<string, unknown>[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).includes('/definitions/')) return new Response(JSON.stringify({ definitions: [] }));
      const body = JSON.parse(String(init?.body)); requests.push(body);
      if (body.action === 'list') return new Response(JSON.stringify({ revision: 'r1', groups: body.kind === 'boss' ? [{ id: 'wolf', name: 'Wolves' }] : [] }));
      if (body.action === 'get') return new Response(JSON.stringify({ revision: 'r1', value: { key: 'wolf', name: 'Wolves', npc: 'wolf', bossLootTable: 'rare', extra: 7 } }));
      return new Response(JSON.stringify({ revision: 'r2', value: body.value }));
    });
    render(<BossesTab baseUrl="https://manager.example" serverId="server" onDirtyChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Wolves' }));
    fireEvent.click(await screen.findByRole('button', { name: 'bossEditor.duplicate' }));
    expect(requests.filter(request => request.action === 'create')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.save' }));
    await waitFor(() => expect(requests.some(request => request.action === 'create')).toBe(true));
    const created = requests.find(request => request.action === 'create');
    expect(created?.value).toMatchObject({ key: 'wolf_copy', bossLootTable: 'rare', extra: 7 });
    expect(created?.revision).toBe('r1');
  });
  it('requires an authoritative reload after an uncertain save', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).includes('/definitions/')) return new Response(JSON.stringify({ definitions: [] }));
      const body = JSON.parse(String(init?.body));
      if (body.action === 'list') return new Response(JSON.stringify({ revision: 'r1', groups: body.kind === 'boss' ? [{ id: 'wolf', name: 'Wolves' }] : [] }));
      if (body.action === 'get') return new Response(JSON.stringify({ revision: 'r1', value: { key: 'wolf', name: 'Wolves', npc: 'wolf' } }));
      return new Response(JSON.stringify({ error: 'outcome_uncertain' }), { status: 504 });
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<BossesTab baseUrl="https://manager.example" serverId="server" onDirtyChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Wolves' }));
    const name = await screen.findByDisplayValue('Wolves');
    fireEvent.change(name, { target: { value: 'New name' } });
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('bossEditor.errors.outcome_uncertain');
    expect(screen.getByRole('button', { name: 'bossEditor.save' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.reload' }));
    expect(await screen.findByDisplayValue('Wolves')).toBeInTheDocument();
  });

  it('retains the draft and blocks retry after a malformed successful response', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).includes('/definitions/')) return new Response(JSON.stringify({ definitions: [] }));
      const body = JSON.parse(String(init?.body));
      if (body.action === 'list') return new Response(JSON.stringify({ revision: 'r1', groups: body.kind === 'boss' ? [{ id: 'wolf', name: 'Wolves' }] : [] }));
      if (body.action === 'get') return new Response(JSON.stringify({ revision: 'r1', value: { key: 'wolf', name: 'Wolves', npc: 'wolf' } }));
      return new Response('{}');
    });
    render(<BossesTab baseUrl="https://manager.example" serverId="server" onDirtyChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Wolves' }));
    fireEvent.change(await screen.findByDisplayValue('Wolves'), { target: { value: 'New name' } });
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('bossEditor.errors.outcome_uncertain');
    expect(screen.getByDisplayValue('New name')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'bossEditor.save' })).toBeDisabled();
  });

  it('preserves the draft and disables mutation when capability is withdrawn', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).includes('/definitions/')) return new Response(JSON.stringify({ definitions: [] }));
      const body = JSON.parse(String(init?.body));
      if (body.action === 'list') return new Response(JSON.stringify({ revision: 'r1', groups: body.kind === 'boss' ? [{ id: 'wolf', name: 'Wolves' }] : [] }));
      return new Response(JSON.stringify({ revision: 'r1', value: { key: 'wolf', name: 'Wolves', npc: 'wolf' } }));
    });
    const onDirtyChange = () => {};
    const view = render(<BossesTab baseUrl="https://manager.example" serverId="server" available onDirtyChange={onDirtyChange} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Wolves' }));
    fireEvent.change(await screen.findByDisplayValue('Wolves'), { target: { value: 'New name' } });
    view.rerender(<BossesTab baseUrl="https://manager.example" serverId="server" available={false} onDirtyChange={onDirtyChange} />);
    expect(screen.getByDisplayValue('New name')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'bossEditor.save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'bossEditor.delete' })).toBeDisabled();
  });

  it('keeps the selection after a malformed delete acknowledgement', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).includes('/definitions/')) return new Response(JSON.stringify({ definitions: [] }));
      const body = JSON.parse(String(init?.body));
      if (body.action === 'list') return new Response(JSON.stringify({ revision: 'r1', groups: body.kind === 'boss' ? [{ id: 'wolf', name: 'Wolves' }] : [] }));
      if (body.action === 'get') return new Response(JSON.stringify({ revision: 'r1', value: { key: 'wolf', name: 'Wolves', npc: 'wolf' } }));
      return new Response('{}');
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<BossesTab baseUrl="https://manager.example" serverId="server" onDirtyChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Wolves' }));
    await screen.findByDisplayValue('Wolves');
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('bossEditor.errors.outcome_uncertain');
    expect(screen.getByDisplayValue('Wolves')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'bossEditor.delete' })).toBeDisabled();
  });

});

describe('boss equipment and name groups', () => {
  afterEach(() => vi.restoreAllMocks());

  function mockServer(missingClothing = false) {
    const requests: Record<string, unknown>[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/definitions/')) {
        if (url.endsWith('/clothing') && missingClothing) return new Response('', { status: 503 });
        const definitions = url.endsWith('/items') ? [{ id: 'sword', name: 'Sword' }] : url.endsWith('/clothing') ? [{ id: 'hat', name: 'Hat' }, { id: 'coat', name: 'Coat' }] : [{ id: 'wolf', name: 'Wolf' }];
        return new Response(JSON.stringify({ definitions }));
      }
      const body = JSON.parse(String(init?.body)); requests.push(body);
      if (body.action === 'list') return new Response(JSON.stringify({ revision: 'r1', groups: body.kind === 'boss' ? [{ id: 'wolf', name: 'Wolves' }] : body.kind === 'names' ? [{ id: 'animal', name: 'animal' }] : [] }));
      if (body.action === 'get') return new Response(JSON.stringify({ revision: 'r1', value: body.kind === 'names' ? { any: { boss: { names: ['Alpha'], prefixes: ['Leader'] } } } : { key: 'wolf', name: 'Wolves', npc: 'wolf', weapons: ['unknown'], outfits: [['hat'], []] }, usage: body.kind === 'names' ? [{ bossId: 'wolf', bossName: 'Wolves', field: 'nameType' }] : [] }));
      return new Response(JSON.stringify({ revision: 'r2', value: body.value }));
    });
    return requests;
  }

  it('keeps drafts when sections collapse and warns before selection changes', async () => {
    mockServer();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<BossesTab baseUrl="" serverId="server" nameGroupsAvailable onDirtyChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Wolves' }));
    fireEvent.change(await screen.findByDisplayValue('Wolves'), { target: { value: 'Draft name' } });
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.bossGroups' }));
    expect(screen.getByDisplayValue('Draft name')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.namesGroups' }));
    fireEvent.click(screen.getByRole('button', { name: 'animal' }));
    expect(confirm).toHaveBeenCalled();
    expect(screen.getByDisplayValue('Draft name')).toBeInTheDocument();
  });

  it('adds only selected suggestions, preserves unknown IDs and keeps empty outfit rows', async () => {
    const requests = mockServer();
    render(<BossesTab baseUrl="" serverId="server" nameGroupsAvailable onDirtyChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Wolves' }));
    const weapons = await screen.findByRole('combobox', { name: 'bossEditor.fields.weapons' });
    fireEvent.change(weapons, { target: { value: 'swo' } });
    fireEvent.keyDown(weapons, { key: 'Enter' });
    expect(screen.getByText('Sword')).toBeInTheDocument();
    expect(screen.getByText('unknown')).toBeInTheDocument();
    fireEvent.change(weapons, { target: { value: 'free text' } });
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.addOutfit' }));
    const third = screen.getByRole('combobox', { name: 'bossEditor.outfit 3' });
    fireEvent.change(third, { target: { value: 'coat' } });
    fireEvent.keyDown(third, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.save' }));
    await waitFor(() => expect(requests.some(item => item.action === 'update')).toBe(true));
    expect(requests.find(item => item.action === 'update')?.value).toMatchObject({ weapons: ['unknown', 'sword'], outfits: [['hat'], [], ['coat']] });
  });

  it('refreshes a conflicting creation revision without losing its draft', async () => {
    const requests: Record<string, unknown>[] = [];
    let revision = 'r1';
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).includes('/definitions/')) return new Response(JSON.stringify({ definitions: [{ id: 'wolf', name: 'Wolf' }] }));
      const body = JSON.parse(String(init?.body)); requests.push(body);
      if (body.action === 'list') return new Response(JSON.stringify({ revision, groups: [] }));
      if (body.action === 'get') return new Response(JSON.stringify({ error: 'not_found' }));
      if (body.action === 'create' && body.revision === 'r1') { revision = 'r2'; return new Response(JSON.stringify({ error: 'conflict' })); }
      return new Response(JSON.stringify({ revision: 'r3', value: body.value }));
    });
    render(<BossesTab baseUrl="" serverId="server" onDirtyChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'bossEditor.create' }));
    fireEvent.change(screen.getByLabelText('bossEditor.fields.name'), { target: { value: 'New boss' } });
    fireEvent.change(screen.getByLabelText('bossEditor.fields.npc'), { target: { value: 'wolf' } });
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('bossEditor.errors.conflict');
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.reload' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByDisplayValue('New boss')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'bossEditor.save' }));
    await waitFor(() => expect(requests.filter(item => item.action === 'create')).toHaveLength(2));
    expect(requests.filter(item => item.action === 'create')[1].revision).toBe('r2');
  });

  it('retains existing clothes and disables their selector when the catalogue is unavailable', async () => {
    mockServer(true);
    render(<BossesTab baseUrl="" serverId="server" onDirtyChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Wolves' }));
    expect(await screen.findByRole('combobox', { name: 'bossEditor.outfit 1' })).toBeDisabled();
    expect(screen.getByText('hat')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'bossEditor.addOutfit' })).toBeDisabled();
    expect(screen.getAllByRole('button', { name: 'bossEditor.removeOutfit' })[0]).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'bossEditor.fields.weapons' })).toBeEnabled();
  });

  it('edits name lists and retains a draft when name capability is withdrawn', async () => {
    const requests = mockServer();
    const onDirtyChange = () => {};
    const view = render(<BossesTab baseUrl="" serverId="server" nameGroupsAvailable onDirtyChange={onDirtyChange} />);
    fireEvent.click(await screen.findByRole('button', { name: 'bossEditor.namesGroups' }));
    fireEvent.click(await screen.findByRole('button', { name: 'animal' }));
    const names = await screen.findByDisplayValue('Alpha');
    const missingNames = screen.getByRole('textbox', { name: 'bossEditor.gender.male bossEditor.boss bossEditor.nameLists.names' });
    fireEvent.focus(missingNames);
    fireEvent.blur(missingNames);
    expect(screen.getByRole('button', { name: 'bossEditor.save' })).toBeDisabled();
    fireEvent.change(names, { target: { value: 'Alpha\nBeta' } });
    fireEvent.blur(names);
    expect(screen.getByText('Wolves (nameType)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'bossEditor.delete' })).toBeDisabled();
    view.rerender(<BossesTab baseUrl="" serverId="server" nameGroupsAvailable={false} onDirtyChange={onDirtyChange} />);
    expect(names).toHaveValue('Alpha\nBeta');
    expect(screen.getByRole('button', { name: 'bossEditor.save' })).toBeDisabled();
    expect(requests.some(item => item.action === 'update')).toBe(false);
  });
});
