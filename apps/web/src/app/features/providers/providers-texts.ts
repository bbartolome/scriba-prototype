// Every visible string of the AI models screen. The specs assert the literal strings, so no spec
// imports this file.

const MASK = '••••';
const MIDDLE_DOT = '·';

/** The masked key: four bullets and the hint. Used only when a hint exists. */
export function maskedKey(hint: string): string {
  return `${MASK}${hint}`;
}

export const TEXTS = {
  pageHeading: 'AI models',
  pageLine: 'Connect the AI that helps you write.',
  heading: 'Your AI services',
  listLabel: 'Providers',
  loading: 'Loading providers...',
  loadProvidersFailed: 'The providers could not be loaded.',
  loadPresetsFailed: 'The presets could not be loaded.',
  loadDefaultFailed: 'The app default could not be loaded.',
  tryAgain: 'Try again',
  noProviders: 'No AI is added yet. Add one below.',
  addHeading: 'Add an AI',
  addButton: 'Add an AI',
  customUrl: 'Another server',
  addCustom: 'Add another server',
  addPresetHeading: (label: string): string => `Add ${label}`,
  editHeading: (id: string): string => `Edit ${id}`,
  appDefaultLabel: 'Default AI (app default)',
  noDefault: 'No default',
  defaultBadge: 'Default',
  providerOption: (id: string, model: string): string =>
    `${id} ${MIDDLE_DOT} ${model}`,
  edit: 'Edit',
  deleteButton: 'Delete',
  confirmDelete: 'Confirm delete',
  cancel: 'Cancel',
  deletePrompt: (id: string): string => `Delete ${id}? Its key is deleted too.`,
  deleteInUse: 'Pick another default first.',
  deleteNotFound: 'That provider no longer exists. The list was reloaded.',
  genericFailure: 'The request failed. Try again.',
  keySet: 'Key set',
  noKey: 'No key set',
  replace: 'Replace',
  removeKey: 'Remove',
  keyLabel: 'API key',
  keyHint:
    'From your account at the AI service. Scriba keeps it in a private file on the server and shows only its last four characters.',
  keyHintOptional:
    'Only if this server asks for one. Scriba keeps it in a private file on the server and shows only its last four characters.',
  keyRequired: 'This provider needs an API key.',
  keyNotSecure:
    'This page is not a secure connection, so a key typed here would travel unencrypted. Open Scriba over HTTPS before you type a key.',
  keySaveFailed:
    'The provider was saved, but its key was not saved. Paste the key again and press Save.',
  saved: 'Saved.',
  save: 'Save',
  close: 'Close',
  automatic: 'Automatic (the model the provider lists first)',
  autoNote:
    'The list is sorted by name. Automatic uses the first model the provider lists, which may not be the first one here.',
  notListed: (model: string): string => `${model} (not listed)`,
  loadingModels: 'Loading models...',
  modelLabel: 'Model',
  modelUnsaved:
    'Save the provider to load its model list. Until then, type the model name.',
  modelEmpty: 'The provider listed no models. Type the model name instead.',
  modelFailed:
    'The model list could not be loaded. Type the model name instead.',
  nameLabel: 'Name',
  nameHint: 'Shown in your list. Use letters or digits.',
  nameInvalid: 'Enter a name with a letter or digit.',
  baseUrlLabel: 'Server address',
  // The server-address hint depends on the server: a local one may show a localhost example, an online
  // one never does (SHL-27 decisions: the server-address hint).
  baseUrlHintLocal:
    'Where Scriba sends requests, for example http://localhost:11434/v1 for Ollama.',
  baseUrlHintOnline:
    'Where Scriba sends requests. It is filled in for this service. Change it only if the service tells you to.',
  baseUrlHintOther:
    'Where Scriba sends requests. Use the full address, including the path such as /v1, that the server gives you.',
  urlInvalid: 'Enter a full URL, for example http://localhost:9000/v1.',
  advancedHeading: 'Advanced settings (the defaults are fine)',
  temperatureLabel: 'Creativity (temperature)',
  temperatureHint:
    'Sent with each chat request. Lower gives more predictable answers; higher gives more varied ones.',
  numberInvalid: 'Enter a number.',
  contextLabel: 'Memory budget (context length)',
  contextHint:
    'How much chat Scriba keeps for the AI, in tokens (an estimate). Scriba trims older chat to fit. The number is not sent to the AI.',
  maxTokensLabel: 'Longest reply (max tokens)',
  maxTokensHint:
    'The most tokens one reply may use, sent with each chat request. A token is roughly part of a word.',
  timeoutLabel: 'Patience (timeout, milliseconds)',
  timeoutHint:
    'Milliseconds Scriba waits for the provider to answer, and between parts of an answer. 0 means 300000 (5 minutes), not no limit. Any other number is used as it is.',
  retriesLabel: 'Retries',
  retriesHint:
    'How many times Scriba tries again after a timeout, a rate limit, a server error or a lost connection. 0 means one try. A retry happens only before any text arrives.',
  wholeAtLeastOne: 'Enter a whole number of at least 1.',
  wholeAtLeastZero: 'Enter a whole number of at least 0.',
  testConnection: 'Test connection',
  testDraftHint:
    'Tries these settings without saving them. It sends one tiny message, “Hello”, which an online service may bill.',
  testing: 'Testing the connection...',
  testSavedNote:
    'The test uses the saved settings. Save your changes first to test them.',
  testHeading: 'Connection test',
  testPassed: 'The connection test passed.',
  stageReach: 'Reach the server',
  stageList: 'List the models',
  stageChat: 'Send a test message',
  statePassed: 'passed',
  stateFailed: 'failed',
  stateNotRun: 'not run',
  latency: (ms: number): string => `Latency ${ms} ms`,
  modelCount: (count: number): string =>
    count === 1 ? '1 model listed.' : `${count} models listed.`,
  projectHeading: 'This project',
  projectLoadFailed: 'The project model could not be loaded.',
  projectProviderLabel: 'Provider for this project',
  projectModelLabel: 'Model for this project',
  projectModelHint: "Leave empty to use the provider's own model.",
  useAppDefault: 'Use app default',
  saveProject: 'Save for this project',
  modelInUse: (model: string, providerId: string): string =>
    `Model in use: ${model} from ${providerId}.`,
  sourceProject: 'Set for this project',
  sourceApp: 'From the app default',
  sourceAuto: "The provider's first listed model",
  // The status banner (SHL-27 decisions: the status banner).
  statusChecking: 'Checking the AI...',
  statusConnected: 'The assistant is connected',
  statusConnectedDetail: (providerId: string, model: string): string =>
    `Scriba reached ${providerId}, and its list includes ${model}.`,
  // A keyed AI: the listing reached it, but a model list can be public, so the key is not proven.
  statusReached: 'Scriba reached the AI',
  statusReachedDetail: (providerId: string, model: string): string =>
    `Scriba reached ${providerId}, and its list includes ${model}. The key was not tested, because a model list can be public. Open the AI in the list and press Test connection to send one test message.`,
  // A model the explicit choice names is not in the list. Some services leave models out of their list.
  statusUnconfirmed: 'Scriba could not confirm the model',
  statusUnconfirmedDetail: (providerId: string, model: string): string =>
    `Scriba reached ${providerId}, but its list does not include ${model}. Check the spelling. Ollama names may need a tag such as :latest. Some services leave models out of their list, so a chat may still work. Press Check again after you change it.`,
  statusNotConnected: 'The assistant is not connected yet',
  statusNoDefault:
    'No AI is set as the app default yet. Add one, or choose one in the list.',
  // The provider's own message and hint come first; this is what the author does next.
  statusNotConfiguredNext:
    'Open the AI in the list, fix what it needs, then press Check again.',
  statusUnreachable:
    'Scriba cannot reach the AI. Check that it is running and that its server address is right. Then press Check again.',
  statusUnauthorized:
    'The AI refused its key. Replace the key in its entry in the list. Then press Check again.',
  statusModelNotFound:
    'The AI does not know its model. Choose another model for it in the list. Then press Check again.',
  statusBadResponse:
    'Scriba reached the address, but it did not answer like an AI service. Check the server address; it often ends in /v1. Then press Check again.',
  statusUnknown: 'Scriba could not check the assistant just now.',
  statusUnknownDetail: 'Nothing was changed. Press Check again.',
  statusUnknownSlow: 'The check took too long. Press Check again.',
  checkAgain: 'Check again',
  // The guided add flow.
  stepWhere: '1. Where does your AI run?',
  stepWhereHint:
    'Not sure? If you installed Ollama or LM Studio, pick that. Otherwise pick an online service you have an account with.',
  stepConnect: (label: string): string => `2. Connect to ${label}`,
  stepConnectAnother: '2. Connect to another server',
  stepModel: (label: string): string => `3. Choose a model for ${label}`,
  stepModelAnother: '3. Choose a model',
  modelNameLabel: 'Model name',
  automaticHint:
    'Leave empty for Automatic. Scriba then uses the first model the AI lists, in the order the AI gives them.',
  choiceOllama:
    'Runs on your own computer, with no account or key. The Ollama app must be running.',
  choiceLmStudio:
    "Runs on your own computer. Start LM Studio's local server and load a model.",
  choiceOpenAi:
    'An online service. Needs an account and an API key. It may bill for use.',
  choiceOpenRouter:
    'An online service with many models. Needs an account and an API key. It may bill for use.',
  choiceAnother:
    'Any other server that speaks the OpenAI-compatible API, at an address you give.',
  // The flow's own buttons say "step", so they are not taken for the setup wizard's Next and Back.
  next: 'Next step',
  back: 'Previous step',
  presetsRetry: 'The presets could not be loaded. Try again.',
  saveAndUse: 'Save and use this',
  saveKeepDefault: 'Save, keep the current default',
  saving: 'Saving...',
  // Each partial-failure message says what was saved, what is not, the next press, and the server's words.
  guidedNothingSaved: 'Nothing was saved.',
  guidedNotUpdated: (detail: string): string =>
    `The AI is saved, but its settings were not updated. Press Save again to retry. ${detail}`,
  guidedKeyFailed: (detail: string): string =>
    `The AI is saved, but its key was not saved. Press Save again to try the key once more. ${detail}`,
  guidedDefaultFailed: (keyed: boolean, detail: string): string =>
    `${keyed ? 'The AI is saved and its key is set' : 'The AI is saved'}, but it is not the default yet. Press Save again to make it the default. ${detail}`,
  guidedSavedDefault: (id: string): string => `Saved. ${id} is the default AI.`,
  guidedSavedKept: (id: string): string =>
    `Saved ${id}. The default AI did not change.`,
  guidedTestNext: 'The connection works. Go on to choose a model and save.',
  guidedTestNextFailed:
    'Fix the server address or the key, then test again. You can still go on, but the AI may not work until the test passes.',
} as const;
