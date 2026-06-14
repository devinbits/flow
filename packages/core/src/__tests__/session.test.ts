import { describe, it, expect, beforeEach } from 'vitest';
import { FlowSessionImpl } from '../session';

describe('FlowSessionImpl', () => {
  let session: FlowSessionImpl;

  beforeEach(() => {
    session = new FlowSessionImpl();
  });

  it('get/set/delete/clear operations work', () => {
    session.set('name', 'Alice');
    expect(session.get('name')).toBe('Alice');

    expect(session.delete('name')).toBe(true);
    expect(session.get('name')).toBeUndefined();
    expect(session.delete('missing')).toBe(false);

    session.set('a', 1);
    session.set('b', 2);
    session.clear();
    expect(session.get('a')).toBeUndefined();
    expect(session.get('b')).toBeUndefined();
  });

  it('toJSON returns plain object', () => {
    session.set('orderId', 'ord_123');
    session.set('count', 3);
    expect(session.toJSON()).toEqual({ orderId: 'ord_123', count: 3 });
  });

  it('clear regenerates session ID', () => {
    const originalId = session.id;
    session.clear();
    expect(session.id).not.toBe(originalId);
  });

  it('hydrate replaces all data', () => {
    session.set('old', 'value');
    session.hydrate({ orderId: 'ord_456', status: 'active' });
    expect(session.get('old')).toBeUndefined();
    expect(session.get('orderId')).toBe('ord_456');
    expect(session.get('status')).toBe('active');
  });

  it('session ID format starts with sess_', () => {
    expect(session.id).toMatch(/^sess_/);
  });
});
