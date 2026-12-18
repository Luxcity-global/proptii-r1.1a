import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

const saveViewingBooking = vi.fn();
const sendViewingEmails = vi.fn();

vi.mock('../../../services/viewingService', () => ({
  viewingService: {
    saveViewingBooking: (...args: unknown[]) => saveViewingBooking(...args),
  },
}));

vi.mock('../services/viewingEmailService', () => ({
  viewingEmailService: {
    sendViewingEmails: (...args: unknown[]) => sendViewingEmails(...args),
  },
}));

vi.mock('../services/emailTemplates', () => ({
  generateAgentEmailTemplate: () => '<agent/>',
  generateUserEmailTemplate: () => '<user/>',
}));

import RequestViewingModal from '../RequestViewingModal';

const baseProps = {
  userId: 'user-1',
  applicantName: 'Alex Tenant',
  applicantEmail: 'alex@example.com',
  applicantPhone: '07000000000',
  properties: [
    {
      id: 'prop-1',
      street: '12 Test Street',
      agent: { email: 'agent@agency.com', name: 'Agency' },
    },
  ],
};

describe('RequestViewingModal success flow', () => {
  beforeEach(() => {
    saveViewingBooking.mockReset();
    sendViewingEmails.mockReset();
    saveViewingBooking.mockResolvedValue({ success: true, bookingId: 'bk-1' });
  });

  it('shows success as soon as save succeeds; Done closes and notifies parent', async () => {
    let resolveEmail: (value: unknown) => void = () => {};
    sendViewingEmails.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveEmail = resolve;
        }),
    );
    const onClose = vi.fn();
    const onSubmitted = vi.fn();

    render(<RequestViewingModal open onClose={onClose} onSubmitted={onSubmitted} {...baseProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'Submit Viewing Request' }));

    expect(await screen.findByText(/Your viewing request has been scheduled/i)).toBeTruthy();
    expect(onSubmitted).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      resolveEmail({ agent: false, user: false, error: 'smtp down' });
    });

    expect(await screen.findByText(/email to the landlord\/agent did not send/i)).toBeTruthy();
    // Success screen must still be visible after email failure
    expect(screen.getByText(/Your viewing request has been scheduled/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onSubmitted).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the success screen when parent properties refresh after save', async () => {
    sendViewingEmails.mockResolvedValue({ agent: true, user: true });
    const onClose = vi.fn();

    const { rerender } = render(
      <RequestViewingModal open onClose={onClose} {...baseProps} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Submit Viewing Request' }));
    expect(await screen.findByText(/Your viewing request has been scheduled/i)).toBeTruthy();

    // Simulate realtime list / prefill clear updating props while modal is open
    rerender(
      <RequestViewingModal
        open
        onClose={onClose}
        {...baseProps}
        prefilledProperty={null}
        properties={[
          ...baseProps.properties,
          { id: 'prop-2', street: '99 New Road', agent: { email: 'other@agency.com' } },
        ]}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Your viewing request has been scheduled/i)).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'Submit Viewing Request' })).toBeNull();
  });
});
