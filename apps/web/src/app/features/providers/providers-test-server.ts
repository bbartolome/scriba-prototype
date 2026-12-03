import type {
  ModelChoice,
  Preset,
  ProviderConfig,
  ProviderRead,
} from '@bbartolome/scriba-contracts/providers';
import { ApiError } from '../../shell/api-error';
import type { FakeApiClient } from '../../shell/testing/test-doubles';
import { isOllamaProvider, OLLAMA_PULL_NOTE } from './providers-copies';

// Helpers for the providers specs. Types only from the contract, and no vitest import: the app
// compiles this file, and its tsconfig has no test types. Every body these helpers register is
// returned, so a test can keep the bodies it served and check the panel against them.

/**
 * The read view of a provider. Without a key, `keySet` is false. A key of four characters or fewer
 * is set with no hint; a longer key gets its last four characters as the hint (MPR-06's rule).
 */
export function readView(config: ProviderConfig, key?: string): ProviderRead {
  if (key === undefined || key === '') {
    return { ...config, keySet: false };
  }
  if (key.length <= 4) {
    return { ...config, keySet: true };
  }
  return { ...config, keySet: true, keyHint: key.slice(-4) };
}

/** Registers the model list of one provider, and returns the body it registered. */
export function serveModels(
  api: FakeApiClient,
  id: string,
  models: string[],
): { models: string[] } {
  const body = { models };
  api.respond('GET', `/api/providers/${encodeURIComponent(id)}/models`, body);
  return body;
}

/** What the server holds: the reads' bodies, and each provider's model list (empty when not given). */
export interface ProvidersServerState {
  providers: ProviderRead[];
  presets: Preset[];
  appDefault: ModelChoice | null;
  models?: Record<string, string[]>;
}

/** Registers the three reads and the model list of every provider, and returns the bodies it registered. */
export function installProvidersServer(
  api: FakeApiClient,
  state: ProvidersServerState,
): unknown[] {
  const list = { providers: state.providers };
  const presets = { presets: state.presets };
  const appDefault = { appDefault: state.appDefault };
  api.respond('GET', '/api/providers', list);
  api.respond('GET', '/api/providers/presets', presets);
  api.respond('GET', '/api/providers/app-default', appDefault);
  const served: unknown[] = [list, presets, appDefault];
  for (const provider of state.providers) {
    served.push(
      serveModels(api, provider.id, state.models?.[provider.id] ?? []),
    );
  }
  installEffectiveModel(api, state);
  return served;
}

/**
 * The reply of `GET /api/providers/effective-model` for the state, as the API's resolution gives it
 * (no project): the app default's model, else the provider's model, else the first listed model
 * (source auto). A missing default, or one that names no provider, is NOT_CONFIGURED.
 */
function installEffectiveModel(
  api: FakeApiClient,
  state: ProvidersServerState,
): void {
  const path = '/api/providers/effective-model';
  const choice = state.appDefault;
  const provider =
    choice === null
      ? undefined
      : state.providers.find((entry) => entry.id === choice.providerId);
  if (choice === null) {
    api.fail(
      'GET',
      path,
      new ApiError(409, 'PROVIDER_NOT_CONFIGURED', 'No app default is set.'),
    );
    return;
  }
  if (provider === undefined) {
    api.fail(
      'GET',
      path,
      new ApiError(
        409,
        'PROVIDER_NOT_CONFIGURED',
        'The app default names a provider that does not exist.',
      ),
    );
    return;
  }
  if (choice.model !== '') {
    api.respond('GET', path, effectiveReply(provider, choice.model, 'app'));
    return;
  }
  if (provider.model !== '') {
    api.respond('GET', path, effectiveReply(provider, provider.model, 'app'));
    return;
  }
  const listed = state.models?.[provider.id] ?? [];
  if (listed.length === 0) {
    // The API adds the pull line as details.hint for an Ollama provider, and for no other.
    api.fail(
      'GET',
      path,
      new ApiError(
        409,
        'PROVIDER_NOT_CONFIGURED',
        'The provider lists no models.',
        isOllamaProvider(provider) ? { hint: OLLAMA_PULL_NOTE } : undefined,
      ),
    );
    return;
  }
  api.respond('GET', path, effectiveReply(provider, listed[0] ?? '', 'auto'));
}

function effectiveReply(
  provider: ProviderRead,
  model: string,
  source: 'app' | 'auto',
): object {
  return {
    choice: { providerId: provider.id, model },
    source,
    contextSize: provider.contextSize,
  };
}
