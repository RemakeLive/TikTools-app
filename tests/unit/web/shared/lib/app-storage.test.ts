import { expect, test } from 'vitest';
import { memoryStorage } from '@/shared/lib/app-storage.ts';

test('memory storage converts keys to strings for writes, reads and removal', () => {
  const storage = memoryStorage();
  const numericKey = 42 as unknown as string;
  storage.setItem(numericKey, 'first');
  expect(storage.key(0)).toBe('42');
  expect(storage.getItem('42')).toBe('first');
  storage.setItem('42', 'second');
  expect(storage.length).toBe(1);
  expect(storage.getItem(numericKey)).toBe('second');
  storage.removeItem(numericKey);
  expect(storage.getItem('42')).toBeNull();
});
