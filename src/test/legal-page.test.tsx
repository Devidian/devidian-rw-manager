import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import LegalPage from '@/pages/LegalPage';

function renderLegal(pageKey: 'imprint' | 'privacy', enabled = 'true') {
  vi.stubEnv('VITE_PROJECT_SUPPORT_ENABLED', enabled);
  render(<MemoryRouter><LegalPage pageKey={pageKey} /></MemoryRouter>);
}

afterEach(() => vi.unstubAllEnvs());

describe('Project support', () => {
  it('renders the PayPal link only after both disclosures', () => {
    renderLegal('imprint');
    const support = within(screen.getByRole('region', { name: 'Project support' }));
    const first = support.getByRole('button');
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(support.queryByRole('link')).toBeNull();

    fireEvent.click(first);
    const second = support.getByRole('button', { name: /click this sentence as well/ });
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(support.queryByRole('link')).toBeNull();

    fireEvent.click(second);
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(second).toHaveAttribute('aria-expanded', 'true');
    const paypal = support.getByRole('link', { name: 'Support via PayPal' });
    expect(paypal).toHaveAttribute('href', 'https://www.paypal.com/paypalme/devidian');
    expect(paypal).toHaveAttribute('target', '_blank');
    expect(paypal).toHaveAttribute('rel', 'noopener noreferrer');
    expect(paypal).toHaveAttribute('referrerpolicy', 'no-referrer');
  });

  it.each([['privacy', 'true'], ['imprint', 'false']] as const)(
    'omits project support on %s with configuration %s',
    (pageKey, enabled) => {
      renderLegal(pageKey, enabled);
      expect(screen.queryByRole('region', { name: 'Project support' })).toBeNull();
      expect(screen.getByRole('heading', { level: 1 })).toBeVisible();
    },
  );
});
