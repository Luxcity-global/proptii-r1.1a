import { describe, it, expect, beforeEach } from 'vitest';
import { EventsService } from './events.service';

describe('EventsService SSE isolation', () => {
  let service: EventsService;

  beforeEach(() => {
    service = new EventsService();
  });

  it('drops untargeted events unless broadcast: true and isolates targeted events per user', async () => {
    const receivedByVictim: any[] = [];
    const receivedByOwner: any[] = [];

    const subVictim = service.subscribe('victim-1', 'victim@example.com', 'tenant').subscribe((ev) => {
      receivedByVictim.push(ev.data);
    });
    const subOwner = service.subscribe('owner-1', 'owner@example.com', 'landlord').subscribe((ev) => {
      receivedByOwner.push(ev.data);
    });

    // Untargeted event with no broadcast flag must be dropped by both listeners
    service.emit({ type: 'viewing_updated', data: { id: 'secret-vr' } });

    // Targeted event for owner must reach only owner
    service.emit({ type: 'viewing_updated', userId: 'owner-1', data: { id: 'owner-vr' } });

    // Explicit global broadcast reaches both
    service.emit({ type: 'system_notice', broadcast: true, data: { msg: 'ok' } });

    // Allow initial presence_update timeout (100ms) to flush as well
    await new Promise((r) => setTimeout(r, 150));

    subVictim.unsubscribe();
    subOwner.unsubscribe();

    expect(receivedByVictim.some((e) => e.data?.id === 'secret-vr')).toBe(false);
    expect(receivedByVictim.some((e) => e.data?.id === 'owner-vr')).toBe(false);
    expect(receivedByVictim.some((e) => e.type === 'presence_update' && e.data?.userId === 'owner-1')).toBe(false);
    expect(receivedByVictim.some((e) => e.type === 'system_notice')).toBe(true);

    expect(receivedByOwner.some((e) => e.data?.id === 'owner-vr')).toBe(true);
    expect(receivedByOwner.some((e) => e.type === 'presence_update' && e.data?.userId === 'owner-1')).toBe(true);
    expect(receivedByOwner.some((e) => e.type === 'system_notice')).toBe(true);
  });
});
