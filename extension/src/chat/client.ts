import type { ChatPage, Move } from './snapshot';

export interface Message {
  role: 'user' | 'bot';
  text: string;
}
/** A change already made for the current request. */
export interface Done {
  id: string;
  text: string;
}
export interface Reply {
  say: string;
  move?: Move | null;
  section?: string | null;
}
export interface Health {
  state: 'loading' | 'ready' | 'error' | 'offline';
  reason?: string;
}

/** The background script makes the request, because the page's own rules can block it here. */
async function ask<T>(path: string, body: unknown): Promise<T> {
  const answer = await chrome.runtime.sendMessage({ web2chat: path, body });
  if (!answer?.ok) throw new Error(answer?.error ?? 'No answer from the extension.');
  return answer.data as T;
}

export const health = (): Promise<Health> => ask<Health>('/health', {}).catch(() => ({ state: 'offline' }));

export const next = (page: ChatPage, messages: Message[], done: Done[]) => ask<Reply>('/chat', { page, messages, done });
