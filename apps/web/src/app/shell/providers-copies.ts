import type { ApiPath, ResponseSchema } from './api-client';

// Hand-written copies of the providers values the frame reads: the effective-model route, the code of
// its "no usable provider" error, and the response shape. The Shell ships no runtime zod;
// providers-copies.spec.ts checks them against @bbartolome/scriba-contracts/providers.

/** Platform's effective-model route (`EFFECTIVE_MODEL_ROUTE` in routes.ts). */
export const EFFECTIVE_MODEL_PATH: ApiPath = '/api/providers/effective-model';

/**
 * The code of the error that says no usable provider exists (`PROVIDER_ERROR_CODES.NOT_CONFIGURED`).
 * It is the only answer the frame reads as "not connected".
 */
export const PROVIDER_NOT_CONFIGURED = 'PROVIDER_NOT_CONFIGURED';

/** The three sources of an effective model (`EFFECTIVE_MODEL_SOURCES`). */
const SOURCES = ['project', 'app', 'auto'] as const;

/** The parts of the effective model the frame reads. A success is enough to read "connected". */
export interface EffectiveModelReadout {
  readonly choice: { readonly providerId: string; readonly model: string };
  readonly source: (typeof SOURCES)[number];
  readonly contextSize: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Response of GET /api/providers/effective-model (`effectiveModelSchema`), checked by its shape. */
export const effectiveModelCopy: ResponseSchema<EffectiveModelReadout> = {
  safeParse(data) {
    if (!isRecord(data)) {
      return { success: false, error: 'not an effective model' };
    }
    const { choice, source, contextSize, warning } = data;
    const valid =
      isRecord(choice) &&
      typeof choice['providerId'] === 'string' &&
      choice['providerId'] !== '' &&
      typeof choice['model'] === 'string' &&
      SOURCES.some((name) => name === source) &&
      Number.isSafeInteger(contextSize) &&
      (contextSize as number) >= 1 &&
      (warning === undefined || typeof warning === 'string');
    if (!valid) {
      return {
        success: false,
        error: 'the effective model fields do not match',
      };
    }
    return {
      success: true,
      data: {
        choice: {
          providerId: choice['providerId'] as string,
          model: choice['model'] as string,
        },
        source: source as EffectiveModelReadout['source'],
        contextSize: contextSize as number,
      },
    };
  },
};
