import { Routes } from '@angular/router';
import { ChatPage } from './chat-page';

// The agent-loop feature's entry file. Other features import only from here (ESLint boundaries).
export const chatRoutes: Routes = [
  { path: '', pathMatch: 'full', component: ChatPage },
];

// The assistant panel, for a view that embeds the chat (the writing view). It is the same chat as the page.
export { ChatPanel, type ChatDraft } from './chat-panel';
