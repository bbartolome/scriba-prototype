import { Component } from '@angular/core';
import { ChatPanel } from './chat-panel';

/**
 * The agent chat page at /projects/:projectId/chat. The chat itself is ChatPanel, which the writing view
 * embeds too; this route adds nothing to it.
 */
@Component({
  selector: 'app-chat-page',
  imports: [ChatPanel],
  template: '<app-chat-panel />',
})
export class ChatPage {}
