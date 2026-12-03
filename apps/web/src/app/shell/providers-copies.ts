import type { ApiPath, ResponseSchema } from './api-client';

// Hand-written copies of the providers values the frame reads: the effective-model route, the code of
// its "no usable provider" error, and the response shape. The Shell ships no runtime zod;
// providers-copies.spec.ts checks them against @bbartolome/scriba-contracts/providers.

/** Platform's effective-model route (`EFFECTIVE_MODEL_ROUTE` in routes.ts). */
export const EFFECTIVE_MODEL_PATH: ApiPath = '/api/providers/effective-model';

/** No usable provider exists (`PROVIDER_ERROR_CODES.NOT_CONFIGURED`, HTTP 409). */
export const PROVIDER_NOT_CONFIGURED = 'PROVIDER_NOT_CONFIGURED';

/** The provider of the app default could not be reached (`PROVIDER_ERROR_CODES.UNREACHABLE`, HTTP 502). */
export const PROVIDER_UNREACHABLE = 'PROVIDER_UNREACHABLE';

/** The provider rejected its API key (`PROVIDER_ERROR_CODES.UNAUTHORIZED`, HTTP 502). */
export const PROVIDER_UNAUTHORIZED = 'PROVIDER_UNAUTHORIZED';

/** The provider does not know the model (`PROVIDER_ERROR_CODES.MODEL_NOT_FOUND`, HTTP 502). */
export const PROVIDER_MODEL_NOT_FOUND = 'PROVIDER_MODEL_NOT_FOUND';

/**
 * The error codes that mean the assistant is not connected: the frame shows the dot for these, and for
 * no other error. A network failure (no HTTP answer) and every other code, such as a timeout or a rate
 * limit, leave the state unknown, so the frame claims nothing it has not read.
 */
export const NOT_CONNECTED_CODES: readonly string[] = [
  PROVIDER_NOT_CONFIGURED,
  PROVIDER_UNREACHABLE,
  PROVIDER_UNAUTHORIZED,
  PROVIDER_MODEL_NOT_FOUND,
];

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
