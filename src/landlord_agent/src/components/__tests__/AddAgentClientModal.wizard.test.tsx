import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const addLandlord = vi.fn();
const updateLandlord = vi.fn();

vi.mock('../../services/agentPortalService', () => ({
  agentPortalService: {
    addLandlord: (...args: unknown[]) => addLandlord(...args),
    updateLandlord: (...args: unknown[]) => updateLandlord(...args),
  },
}));

import { AddAgentClientModal } from '../AddAgentClientModal';

function fillOwnerStep1(name = 'James Whitaker', email = 'james@example.com') {
  fireEvent.change(screen.getByPlaceholderText(/Hannah Whitaker/i), {
    target: { value: name },
  });
  fireEvent.change(document.querySelector('input[type="email"]') as HTMLInputElement, {
    target: { value: email },
  });
}

async function goToFinalOwnerStep() {
  fillOwnerStep1();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByRole('heading', { name: 'Instruction and property' });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByRole('heading', { name: 'Checks and agreement' });
}

describe('AddAgentClientModal landlord wizard', () => {
  beforeEach(() => {
    addLandlord.mockReset();
    updateLandlord.mockReset();
    addLandlord.mockResolvedValue({ id: 'll-new' });
    updateLandlord.mockResolvedValue({ success: true });
  });

  it('does not create when Continue is clicked on step 2 (instruction)', async () => {
    render(
      <AddAgentClientModal
        open
        asPage
        initialRole="landlord"
        properties={[]}
        onClose={vi.fn()}
      />,
    );

    fillOwnerStep1();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: 'Instruction and property' });

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: 'Checks and agreement' })).toBeTruthy();
    expect(addLandlord).not.toHaveBeenCalled();
  });

  it('does not create on form submit / Enter — only on Add owner click', async () => {
    render(
      <AddAgentClientModal
        open
        asPage
        initialRole="landlord"
        properties={[]}
        onClose={vi.fn()}
      />,
    );

    await goToFinalOwnerStep();
    fireEvent.submit(document.querySelector('form')!);
    expect(addLandlord).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Add owner' }));
    await waitFor(() => {
      expect(addLandlord).toHaveBeenCalledTimes(1);
    });
  });

  it('does not register buyer until Register buyer is clicked', async () => {
    const onBuyerSaved = vi.fn();
    render(
      <AddAgentClientModal
        open
        asPage
        initialRole="buyer"
        properties={[]}
        onClose={vi.fn()}
        onBuyerSaved={onBuyerSaved}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText(/Marcus Reid/i), {
      target: { value: 'Amira Hassan' },
    });
    fireEvent.change(document.querySelector('input[type="email"]') as HTMLInputElement, {
      target: { value: 'amira@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: 'Budget and funds' });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: 'Lawyer and viewing' });

    fireEvent.submit(document.querySelector('form')!);
    expect(onBuyerSaved).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Register buyer' }));
    expect(onBuyerSaved).toHaveBeenCalledTimes(1);
  });

  it('does not update landlord until Save changes is clicked', async () => {
    render(
      <AddAgentClientModal
        open
        asPage
        initialRole="landlord"
        properties={[]}
        onClose={vi.fn()}
        editingLandlord={{
          id: 'll-1',
          name: 'James Whitaker',
          email: 'james@example.com',
          phone: '07000000000',
          entityType: 'individual',
          purpose: 'rent',
          taxResidency: 'uk_resident',
          serviceTier: 'Full Management 10%',
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: 'Instruction and property' });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: 'Checks and agreement' });

    fireEvent.submit(document.querySelector('form')!);
    expect(updateLandlord).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(updateLandlord).toHaveBeenCalledTimes(1);
    });
  });
});
