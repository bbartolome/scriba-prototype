import {
  EFFECTIVE_MODEL_ROUTE,
  effectiveModelSchema,
  PROVIDER_ERROR_CODES,
} from '@bbartolome/scriba-contracts/providers';
import { describe, expect, it } from 'vitest';
import {
  EFFECTIVE_MODEL_PATH,
  effectiveModelCopy,
  PROVIDER_NOT_CONFIGURED,
} from './providers-copies';

const choice = { providerId: 'mock', model: 'gemma3' };

const accepted: unknown[] = [
  { choice, source: 'app', contextSize: 8192 },
  { choice, source: 'project', contextSize: 1 },
  {
    choice: { providerId: 'mock', model: '' },
    source: 'auto',
    contextSize: 4096,
    warning: 'Using the first model.',
  },
];

const refused: unknown[] = [
  {},
  { choice, source: 'app' },
  { choice, source: 'global', contextSize: 8192 },
  { choice, source: 'app', contextSize: 0 },
  { choice, source: 'app', contextSize: 1.5 },
  { choice: { providerId: '', model: 'x' }, source: 'app', contextSize: 8192 },
  { choice: { providerId: 'mock' }, source: 'app', contextSize: 8192 },
  { choice, source: 'app', contextSize: 8192, warning: 3 },
  null,
];

describe('providers copies', () => {
  it('the route and the error code agree with the contract', () => {
    expect(EFFECTIVE_MODEL_PATH).toBe(EFFECTIVE_MODEL_ROUTE);
    expect(PROVIDER_NOT_CONFIGURED).toBe(PROVIDER_ERROR_CODES.NOT_CONFIGURED);
  });

  it('the effective-model copy accepts and refuses what the contract does', () => {
    for (const sample of accepted) {
      expect(effectiveModelSchema.safeParse(sample).success).toBe(true);
      expect(effectiveModelCopy.safeParse(sample).success).toBe(true);
    }
    for (const sample of refused) {
      expect(effectiveModelSchema.safeParse(sample).success).toBe(false);
      expect(effectiveModelCopy.safeParse(sample).success).toBe(false);
    }
  });
});
