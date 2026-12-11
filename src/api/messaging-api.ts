/**
 * Real messaging calls to the Fastify contract (`/api/v1/conversations*`).
 *
 * Contract shapes:
 *   GET    /conversations              -> { data: { conversations: Conversation[] } }
 *   POST   /conversations              -> { data: { conversation } }  body { recipient_id }
 *   GET    /conversations/:id/messages -> { data: { messages: Message[], meta } }
 *       query: page, per_page
 *   POST   /conversations/:id/messages -> { data: { message } }
 *       body { body?, type ('text'|'file'|'voice'), file_id?, voice_url? }
 *   POST   /conversations/:id/read     -> { status, message }
 *
 * Mapping (contract -> frontend UI):
 *   Conversation -> Channel   (name falls back to last-message sender; kind direct->dm)
 *   Message      -> Message   (mine flag from sender_id vs session user)
 * File/voice message sending is contract-ready but not wired to a picker in this phase
 * (file URLs depend on F13, out of scope for Phase 1).
 */
import { request } from './client';
import { ContractUser, initials, toneFor } from './departments-api';
import type { Channel, Message } from './types';
import { getStoredUserId } from '../lib/session';

interface ContractConversation {
  id: string;
  type: 'direct' | 'department_group';
  name: string | null;
  department_id: string | null;
  members: ContractUser[];
  last_message: ContractMessage | null;
  unread_count: number;
  created_at: string;
}

interface ContractMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender: ContractUser;
  body: string | null;
  type: 'text' | 'file' | 'voice';
  file_id: string | null;
  voice_url: string | null;
  read_by: string[];
  created_at: string;
}

interface ConversationsResponse {
  conversations: ContractConversation[];
}

interface MessagesResponse {
  messages: ContractMessage[];
  meta: { current_page: number; per_page: number; total: number; last_page: number };
}

function conversationToChannel(c: ContractConversation, myId: string): Channel {
  const lastMsg = c.last_message;
  const preview = lastMsg?.body ?? (lastMsg ? '[file message]' : 'No messages yet');
  const time = lastMsg ? lastMsg.created_at : c.created_at;
  const other = c.members.find((m) => m.id !== myId);
  const name = c.name ?? other?.name ?? 'Conversation';
  return {
    id: c.id,
    name,
    kind: c.type === 'direct' ? 'dm' : 'channel',
    unread: c.unread_count,
    preview,
    time,
    tone: toneFor(c.id),
    initials: name.split(' ').map((p) => p.charAt(0)).filter(Boolean).join('').toUpperCase().slice(0, 2) || '?',
  };
}

function messageToMessage(m: ContractMessage, myId: string): Message {
  return {
    id: m.id,
    channelId: m.conversation_id,
    authorName: m.sender.name,
    initials: initials(m.sender.name),
    tone: toneFor(m.sender_id),
    text: m.body ?? '',
    time: m.created_at,
    mine: m.sender_id === myId,
  };
}

function currentUserId(): string {
  const id = getStoredUserId();
  if (!id) throw new Error('No signed-in user. Cannot call messaging API.');
  return id;
}

export async function listConversations(): Promise<Channel[]> {
  const myId = currentUserId();
  const body = await request<{ data?: ConversationsResponse }>('GET', '/conversations');
  const conversations = body.data?.conversations ?? [];
  return conversations.map((c) => conversationToChannel(c, myId));
}

export async function createConversation(recipientId: string): Promise<Channel> {
  const body = await request<{ data?: { conversation?: ContractConversation } }>(
    'POST',
    '/conversations',
    { recipient_id: recipientId }
  );
  const c = body.data?.conversation;
  if (!c) throw new Error('Conversation creation response missing conversation.');
  return conversationToChannel(c, currentUserId());
}

export async function listMessages(conversationId: string): Promise<Message[]> {
  const body = await request<{ data?: MessagesResponse }>(
    'GET',
    `/conversations/${conversationId}/messages`,
    undefined,
    { page: 1, per_page: 50 }
  );
  const myId = currentUserId();
  return (body.data?.messages ?? []).map((m) => messageToMessage(m, myId));
}

export async function sendMessage(conversationId: string, text: string): Promise<Message> {
  const body = await request<{ data?: { message?: ContractMessage } }>(
    'POST',
    `/conversations/${conversationId}/messages`,
    { body: text, type: 'text' }
  );
  const m = body.data?.message;
  if (!m) throw new Error('Message send response missing message.');
  return messageToMessage(m, currentUserId());
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await request<{ data?: unknown }>('POST', `/conversations/${conversationId}/read`);
}

/** Alias matching the OfficeApi method name. */
export const listChannels = listConversations;
