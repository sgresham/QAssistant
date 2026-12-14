import { describe, it, expect } from 'vitest';
import { classifyEmail } from '../emailPriority.js';

const message = (overrides = {}) => ({
  labelIds: [],
  headers: {},
  ...overrides
});

describe('Email priority', () => {
  it('assigns a priority group', () => {
    const result = classifyEmail(message());
    expect(result.group).toBeDefined();
    expect(['needsYou', 'updates', 'reading', 'noise']).toContain(result.group);
  });

  it('puts important messages in Needs you', () => {
    expect(classifyEmail(message({ labelIds: ['IMPORTANT'] })).group).toBe('needsYou');
    expect(classifyEmail(message({ labelIds: ['STARRED'] })).group).toBe('needsYou');
    expect(classifyEmail(message({ headers: { subject: 'Your verification code' } })).group).toBe('needsYou');
  });

  it('puts promotions and social in Noise', () => {
    expect(classifyEmail(message({ labelIds: ['CATEGORY_PROMOTIONS'] })).group).toBe('noise');
    expect(classifyEmail(message({ labelIds: ['CATEGORY_SOCIAL'] })).group).toBe('noise');
    expect(classifyEmail(message({ labelIds: ['CATEGORY_FORUMS'] })).group).toBe('noise');
  });

  it('puts newsletters in Reading', () => {
    expect(classifyEmail(message({
      headers: { subject: 'Weekly digest', 'list-unsubscribe': '<https://example.com/u>' }
    })).group).toBe('reading');
  });

  it('puts receipts and updates in Updates', () => {
    expect(classifyEmail(message({ labelIds: ['CATEGORY_UPDATES'], headers: { subject: 'Your receipt' } })).group).toBe('updates');
  });

  it('puts self-sent daily reports in Reading', () => {
    const report = message({
      headers: { from: 'steve@test.com', subject: 'Greyhound picks 2026-12-14 (121 races)' }
    });
    expect(classifyEmail(report, [], { userEmail: 'steve@test.com' }).group).toBe('reading');
    expect(classifyEmail(report, [], {}).group).toBe('needsYou');

    const dmarc = message({
      labelIds: ['CATEGORY_UPDATES'],
      headers: { from: 'dmarcreport@microsoft.com', subject: 'Report Domain: test.com' }
    });
    expect(classifyEmail(dmarc, [], { userEmail: 'steve@test.com' }).group).toBe('updates');

    const security = message({ headers: { from: 'steve@test.com', subject: 'Security alert' } });
    expect(classifyEmail(security, [], { userEmail: 'steve@test.com' }).group).toBe('needsYou');
  });

  it('applies a sender rule', () => {
    const ignore = [{ match: 'linkedin.com', action: 'ignore' }];
    expect(classifyEmail(
      message({ labelIds: ['IMPORTANT'], headers: { from: 'notifications@linkedin.com' } }),
      ignore
    ).group).toBe('noise');

    const important = [{ match: 'boss@work.com', action: 'important' }];
    expect(classifyEmail(
      message({ labelIds: ['CATEGORY_PROMOTIONS'], headers: { from: 'Boss <boss@work.com>' } }),
      important
    ).group).toBe('needsYou');
  });
});
