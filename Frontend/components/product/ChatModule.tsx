'use client';

import { MessageSquare, PencilLine, Plus, Search, Send, Users } from 'lucide-react';
import {
  EmptyState,
  LoadingState,
  StatusPill,
  formatDateTime,
  getInitials,
} from '@/components/app/shared';

type ChatModuleProps = {
  search: string;
  onSearchChange: (value: string) => void;
  isGroupManager: boolean;
  groupForm: any;
  editingGroupId: string;
  groupSaving: boolean;
  directory: any[];
  groupConversations: any[];
  directConversations: any[];
  filteredUsers: any[];
  activeConversationId: string;
  activeConversation: any;
  openConversation: (conversationId: string) => void | Promise<void>;
  startConversation: (participantId: string) => void | Promise<void>;
  openGroupEditor: (conversation?: any | null) => void;
  resetGroupComposer: () => void;
  toggleGroupParticipant: (participantId: string) => void;
  saveGroupConversation: () => void | Promise<void>;
  onGroupTitleChange: (value: string) => void;
  messagesLoading: boolean;
  messages: any[];
  user: any;
  composer: string;
  onComposerChange: (value: string) => void;
  sendMessage: () => void | Promise<void>;
  sending: boolean;
  getGroupSummary: (conversation: any) => string;
};

export default function ChatModule({
  search,
  onSearchChange,
  isGroupManager,
  groupForm,
  editingGroupId,
  groupSaving,
  directory,
  groupConversations,
  directConversations,
  filteredUsers,
  activeConversationId,
  activeConversation,
  openConversation,
  startConversation,
  openGroupEditor,
  resetGroupComposer,
  toggleGroupParticipant,
  saveGroupConversation,
  onGroupTitleChange,
  messagesLoading,
  messages,
  user,
  composer,
  onComposerChange,
  sendMessage,
  sending,
  getGroupSummary,
}: ChatModuleProps) {
  return (
    <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
      <aside className="space-y-6">
        <section className="rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
          <div className="flex items-center gap-3 rounded-[1.25rem] border border-slate-200 bg-slate-50 px-4 py-3">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search people, groups, or conversations"
            />
          </div>
        </section>

        {isGroupManager ? (
          <section className="rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-sky-700">
                  Group Management
                </p>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">
                  Tenant chat groups
                </h3>
              </div>
              <button
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                onClick={() => openGroupEditor()}
                type="button"
              >
                <Plus className="h-4 w-4" />
                New group
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <label className="block space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Group title
                </span>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-400 focus:bg-white"
                  value={groupForm.title}
                  onChange={(event) => onGroupTitleChange(event.target.value)}
                  placeholder="Admissions operations"
                />
              </label>

              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Members
                </p>
                <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                  {directory.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No active teammates available for this workspace.
                    </p>
                  ) : (
                    directory.map((person) => {
                      const selected = Array.isArray(groupForm.participantIds)
                        ? groupForm.participantIds.includes(person.id)
                        : false;
                      return (
                        <label
                          className={`flex cursor-pointer items-center justify-between rounded-2xl border px-4 py-3 text-sm transition ${
                            selected
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300'
                          }`}
                          key={person.id}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-10 w-10 items-center justify-center rounded-2xl text-xs font-semibold ${
                                selected
                                  ? 'bg-white/15 text-white'
                                  : 'bg-slate-900 text-white'
                              }`}
                            >
                              {getInitials(person.name)}
                            </div>
                            <div>
                              <p className="font-semibold">{person.name}</p>
                              <p
                                className={`text-xs ${
                                  selected ? 'text-slate-200' : 'text-slate-500'
                                }`}
                              >
                                {person.role}
                              </p>
                            </div>
                          </div>
                          <input
                            checked={selected}
                            className="h-4 w-4 rounded border-slate-300"
                            onChange={() => toggleGroupParticipant(person.id)}
                            type="checkbox"
                          />
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={groupSaving}
                  onClick={saveGroupConversation}
                  type="button"
                >
                  {editingGroupId ? (
                    <PencilLine className="h-4 w-4" />
                  ) : (
                    <Users className="h-4 w-4" />
                  )}
                  {groupSaving
                    ? 'Saving...'
                    : editingGroupId
                      ? 'Update group'
                      : 'Create group'}
                </button>
                {editingGroupId ? (
                  <button
                    className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    onClick={resetGroupComposer}
                    type="button"
                  >
                    Cancel edit
                  </button>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {groupConversations.length ? (
          <section className="rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
              Team groups
            </p>
            <div className="mt-5 space-y-3">
              {groupConversations.map((conversation) => (
                <button
                  className={`w-full rounded-[1.5rem] border p-4 text-left transition ${
                    activeConversationId === conversation.id
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300'
                  }`}
                  key={conversation.id}
                  onClick={() => openConversation(conversation.id)}
                  type="button"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-semibold">{conversation.title}</p>
                        <StatusPill tone="draft">Group</StatusPill>
                      </div>
                      <p
                        className={`mt-1 truncate text-sm ${
                          activeConversationId === conversation.id
                            ? 'text-slate-300'
                            : 'text-slate-500'
                        }`}
                      >
                        {conversation.lastMessageText || 'No messages yet'}
                      </p>
                      <p
                        className={`mt-2 truncate text-xs ${
                          activeConversationId === conversation.id
                            ? 'text-slate-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {getGroupSummary(conversation)}
                      </p>
                    </div>
                    {conversation.unreadCount ? (
                      <span className="inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-full bg-[#113a63] px-2 text-xs font-semibold text-white">
                        {conversation.unreadCount}
                      </span>
                    ) : null}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        <section className="rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
            Direct threads
          </p>
          <div className="mt-5 space-y-3">
            {directConversations.length === 0 ? (
              <p className="text-sm text-slate-500">No direct conversations found yet.</p>
            ) : (
              directConversations.map((conversation) => (
                <button
                  className={`w-full rounded-[1.5rem] border p-4 text-left transition ${
                    activeConversationId === conversation.id
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300'
                  }`}
                  key={conversation.id}
                  onClick={() => openConversation(conversation.id)}
                  type="button"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{conversation.title}</p>
                      <p
                        className={`mt-1 truncate text-sm ${
                          activeConversationId === conversation.id
                            ? 'text-slate-300'
                            : 'text-slate-500'
                        }`}
                      >
                        {conversation.lastMessageText || 'No messages yet'}
                      </p>
                    </div>
                    {conversation.unreadCount ? (
                      <span className="inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-full bg-[#113a63] px-2 text-xs font-semibold text-white">
                        {conversation.unreadCount}
                      </span>
                    ) : null}
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="rounded-[1.9rem] border border-slate-200/90 bg-white/95 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)]">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
            Start a direct chat
          </p>
          <div className="mt-5 space-y-3">
            {filteredUsers.map((person) => (
              <button
                className="flex w-full items-center justify-between rounded-[1.5rem] border border-slate-200 bg-slate-50 px-4 py-3 text-left transition hover:border-slate-300"
                key={person.id}
                onClick={() => startConversation(person.id)}
                type="button"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-sm font-semibold text-white">
                    {getInitials(person.name)}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">{person.name}</p>
                    <p className="text-sm text-slate-500">{person.email}</p>
                  </div>
                </div>
                <StatusPill tone={person.isOnline ? 'completed' : 'draft'}>
                  {person.isOnline ? 'Online' : 'Offline'}
                </StatusPill>
              </button>
            ))}
          </div>
        </section>
      </aside>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
        {!activeConversation ? (
          <EmptyState
            description="Select a direct chat, open a group conversation, or create a new tenant group from the sidebar."
            icon={MessageSquare}
            title="No conversation selected"
          />
        ) : (
          <div className="flex h-full min-h-[720px] flex-col">
            <header className="border-b border-slate-200 pb-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
                    {activeConversation.isGroup ? 'Active group' : 'Active conversation'}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <h3 className="text-2xl font-semibold text-slate-900">
                      {activeConversation.title}
                    </h3>
                    <StatusPill
                      tone={
                        activeConversation.isGroup
                          ? 'draft'
                          : activeConversation.counterpart?.isOnline
                            ? 'completed'
                            : 'draft'
                      }
                    >
                      {activeConversation.isGroup
                        ? `${activeConversation.participantCount || activeConversation.participants?.length || 0} members`
                        : activeConversation.counterpart?.isOnline
                          ? 'Online'
                          : 'Offline'}
                    </StatusPill>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {activeConversation.isGroup
                      ? getGroupSummary(activeConversation)
                      : activeConversation.counterpart?.isOnline
                        ? 'Online now'
                        : activeConversation.counterpart?.lastSeen
                          ? `Last seen ${formatDateTime(activeConversation.counterpart.lastSeen)}`
                          : 'Offline'}
                  </p>
                </div>
                {isGroupManager && activeConversation.isGroup ? (
                  <button
                    className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    onClick={() => openGroupEditor(activeConversation)}
                    type="button"
                  >
                    <PencilLine className="h-4 w-4" />
                    Edit group
                  </button>
                ) : null}
              </div>
            </header>

            <div className="mt-6 flex-1 overflow-y-auto">
              {messagesLoading ? (
                <LoadingState label="Loading message history..." />
              ) : messages.length === 0 ? (
                <EmptyState
                  description="Send the first message to create the conversation history in the database."
                  icon={MessageSquare}
                  title="No messages yet"
                />
              ) : (
                <div className="space-y-4">
                  {messages.map((message) => {
                    const isMine = message.sender?.id === user?.id;

                    return (
                      <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`} key={message.id}>
                        <div
                          className={`max-w-[78%] rounded-[1.75rem] px-4 py-3 shadow-sm ${
                            isMine ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-900'
                          }`}
                        >
                          {activeConversation.isGroup && !isMine ? (
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                              {message.sender?.name || 'Teammate'}
                            </p>
                          ) : null}
                          <p className={`text-sm leading-6 ${activeConversation.isGroup && !isMine ? 'mt-2' : ''}`}>
                            {message.text}
                          </p>
                          <div className={`mt-2 text-xs ${isMine ? 'text-slate-300' : 'text-slate-500'}`}>
                            {formatDateTime(message.createdAt)}
                            {isMine && message.isSeen
                              ? ' / Seen'
                              : isMine && message.deliveredAt
                                ? ' / Delivered'
                                : ''}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <footer className="mt-6 border-t border-slate-200 pt-5">
              <div className="flex gap-3">
                <textarea
                  className="min-h-[92px] flex-1 rounded-[1.7rem] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-[#113a63] focus:bg-white"
                  onChange={(event) => onComposerChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={
                    activeConversation.isGroup
                      ? 'Message the group and press Enter to send'
                      : 'Type a message and press Enter to send'
                  }
                  value={composer}
                />
                <button
                  className="inline-flex items-center justify-center rounded-[1.7rem] bg-slate-900 px-5 py-4 text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={sending || !composer.trim()}
                  onClick={sendMessage}
                  type="button"
                >
                  <Send className="h-5 w-5" />
                </button>
              </div>
            </footer>
          </div>
        )}
      </section>
    </div>
  );
}
