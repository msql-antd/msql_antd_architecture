import { describe, expect, it } from 'vitest';
import { fieldRules } from './fieldRules';

const METHODS = {
  column_name: 'http_method',
  col_real_name: 'HTTP Method',
  type: 'multiSelect',
  required: 1,
  config: { options: ['GET', 'PUT', 'DELETE'].map((value) => ({ value, label: value })).concat({ value: 'ALL', label: 'ALL (every method)', exclusive: true }) },
};

// Runs every validator rule of a field, as the form would.
async function check(field, value) {
  const messages = [];
  for (const rule of fieldRules(field)) {
    if (!rule.validator) continue;
    await rule.validator({}, value).catch((error) => messages.push(error.message));
  }
  return messages;
}

describe('multi-select rules in the form', () => {
  it('accept one option or several, and an exclusive option alone', async () => {
    expect(await check(METHODS, ['GET', 'PUT', 'DELETE'])).toEqual([]);
    expect(await check(METHODS, ['ALL'])).toEqual([]);
    expect(await check(METHODS, 'GET,PUT')).toEqual([]);
  });

  it('refuse an exclusive option mixed with others, with the server’s message', async () => {
    expect(await check(METHODS, ['GET', 'ALL'])).toEqual(["HTTP Method: ALL can't be combined with other options"]);
  });

  it('mark the field required as a list', () => {
    expect(fieldRules(METHODS)[0]).toMatchObject({ required: true, type: 'array' });
  });
});
