// The Shell's entry for features: route data types, client placeholders, notices and the theme toggle.
export type { DeviceClass, ShellNav, ShellRouteData } from './route-data';
export { API_CLIENT, SSE_CLIENT } from './tokens';
export type { ApiClient, ApiPath, ResponseSchema } from './api-client';
export { ApiError, ApiSchemaError } from './api-error';
export type { ConnectionState, ReconcileReason, SseClient } from './sse-client';
export { NoticesService } from './notices';
export type { BannerNotice } from './notices';
export { ThemeToggle } from './theme-toggle';
export { DeviceClassService, deviceClassGuard } from './device-class';
export { ActiveProjectSignal } from './project-scope';
// The palette's extension point: a feature provides its extra places as a signal, from the composition root.
export { EXTRA_PLACES } from './places';
export type { Place } from './places';
export { MarkdownPreview } from './markdown-preview';
export { DiffView } from './diff-view';
export { MarkdownEditor } from './markdown-editor';
export { ToolCallCard } from './tool-call-card';
export type {
  ToolCallOutput,
  ToolCallStatus,
  ToolCallView,
} from './tool-call-view';
export { unsavedTextGuard } from './unsaved-text';
export { EditorLayout } from './editor-layout';
