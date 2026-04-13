'use client';
/* eslint-disable react-hooks/exhaustive-deps */

import { useEffect, useMemo, useRef, useState } from 'react';
import AppShell from '@/components/app/app-shell';
import ChatModule from '@/components/product/ChatModule';
import {
  ErrorState,
  LoadingState,
  upsertById,
} from '@/components/app/shared';
import { chatAPI as api } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { getChatSocket } from '@/services/socket';

const sortConversations = (items = []) =>
  [...items].sort(
    (left, right) =>
      new Date(right.lastMessageAt || 0).getTime() -
      new Date(left.lastMessageAt || 0).getTime()
  );

const upsertMessage = (items = [], nextMessage) => {
  const existingIndex = items.findIndex((item) => item.id === nextMessage.id);
  if (existingIndex >= 0) {
    const nextItems = [...items];
    nextItems[existingIndex] = { ...nextItems[existingIndex], ...nextMessage };
    return nextItems;
  }

  return [...items, nextMessage];
};

const updatePresence = (collection = [], userId, updates) =>
  collection.map((item) => {
    if (item.id === userId) {
      return { ...item, ...updates };
    }

    if (item.counterpart?.id === userId) {
      return {
        ...item,
        counterpart: { ...item.counterpart, ...updates },
        participants: (item.participants || []).map((participant) =>
          participant.id === userId ? { ...participant, ...updates } : participant
        ),
      };
    }

    return item;
  });

const normalizeRole = (value = '') => String(value || '').trim().toLowerCase();

const defaultGroupForm = () => ({
  title: '',
  participantIds: [],
});

const getGroupSummary = (conversation) =>
  (conversation?.participants || [])
    .map((participant) => participant.name)
    .filter(Boolean)
    .join(', ');

export default function ChatPage() {
  const { isAuthenticated, token, user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [error, setError] = useState('');
  const [directory, setDirectory] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState('');
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState('');
  const [composer, setComposer] = useState('');
  const [sending, setSending] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState('');
  const [groupForm, setGroupForm] = useState(defaultGroupForm());
  const [groupSaving, setGroupSaving] = useState(false);

  const socketRef = useRef(null);
  const activeConversationRef = useRef('');

  const isGroupManager = ['admin', 'tenant_admin', 'head_office_admin'].includes(
    normalizeRole(user?.role)
  );

  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeConversationId
  );

  const filteredConversations = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return conversations;
    }

    return conversations.filter((conversation) =>
      [
        conversation.title,
        conversation.lastMessageText,
        conversation.counterpart?.email,
        ...(conversation.participants || []).map((participant) => participant.name),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [conversations, search]);

  const directConversations = useMemo(
    () => filteredConversations.filter((conversation) => !conversation.isGroup),
    [filteredConversations]
  );

  const groupConversations = useMemo(
    () => filteredConversations.filter((conversation) => conversation.isGroup),
    [filteredConversations]
  );

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return directory;
    }

    return directory.filter((person) =>
      [person.name, person.email, person.role]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [directory, search]);

  const resetGroupComposer = () => {
    setEditingGroupId('');
    setGroupForm(defaultGroupForm());
  };

  const markConversationSeen = async (conversationId) => {
    if (!conversationId) {
      return;
    }

    if (socketRef.current?.connected) {
      socketRef.current.emit('mark-seen', { conversationId });
      return;
    }

    await api.markConversationSeen(conversationId);
  };

  const openConversation = async (conversationId) => {
    setActiveConversationId(conversationId);
    activeConversationRef.current = conversationId;
    setMessagesLoading(true);
    setError('');

    try {
      const response = await api.getConversationMessages(conversationId);
      setMessages(response.data?.data?.messages || []);

      if (socketRef.current) {
        socketRef.current.emit('join-chat', { conversationId });
      }

      await markConversationSeen(conversationId);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
        requestError?.message ||
        'Failed to load conversation messages.'
      );
    } finally {
      setMessagesLoading(false);
    }
  };

  const loadWorkspace = async () => {
    if (!isAuthenticated) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [usersResponse, conversationsResponse] = await Promise.all([
        api.getUsers(),
        api.getConversations(),
      ]);

      const nextUsers = usersResponse.data?.data?.users || [];
      const nextConversations = sortConversations(
        conversationsResponse.data?.data?.conversations || []
      );

      setDirectory(nextUsers);
      setConversations(nextConversations);

      const hasActiveConversation = nextConversations.some(
        (conversation) => conversation.id === activeConversationRef.current
      );

      if (!hasActiveConversation && nextConversations[0]?.id) {
        await openConversation(nextConversations[0].id);
      }
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
        requestError?.message ||
        'Failed to load chat workspace.'
      );
    } finally {
      setLoading(false);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    loadWorkspace();
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      return;
    }

    const socket = getChatSocket(token);
    if (!socket) {
      return;
    }

    socketRef.current = socket;

    const handleConversationUpdated = ({ conversation }) => {
      setConversations((current) => sortConversations(upsertById(current, conversation)));
    };

    const handleReceiveMessage = ({ message, conversationId }) => {
      if (activeConversationRef.current === conversationId) {
        setMessages((current) => upsertMessage(current, message));

        if (message.sender?.id !== user?.id) {
          markConversationSeen(conversationId).catch(() => { });
        }
      }
    };

    const handleDelivered = ({ messageIds = [], deliveredAt }) => {
      setMessages((current) =>
        current.map((message) =>
          messageIds.includes(message.id) ? { ...message, deliveredAt } : message
        )
      );
    };

    const handleSeen = ({ messageIds = [], seenAt }) => {
      setMessages((current) =>
        current.map((message) =>
          messageIds.includes(message.id)
            ? { ...message, isSeen: true, seenAt }
            : message
        )
      );
    };

    const handleOnline = ({ userId }) => {
      setDirectory((current) => updatePresence(current, userId, { isOnline: true }));
      setConversations((current) =>
        updatePresence(current, userId, {
          isOnline: true,
          lastSeen: null,
        })
      );
    };

    const handleOffline = ({ userId, lastSeen }) => {
      setDirectory((current) =>
        updatePresence(current, userId, {
          isOnline: false,
          lastSeen,
        })
      );
      setConversations((current) =>
        updatePresence(current, userId, {
          isOnline: false,
          lastSeen,
        })
      );
    };

    socket.on('conversation-updated', handleConversationUpdated);
    socket.on('receive-message', handleReceiveMessage);
    socket.on('message-delivered', handleDelivered);
    socket.on('message-seen', handleSeen);
    socket.on('user-online', handleOnline);
    socket.on('user-offline', handleOffline);

    return () => {
      socket.off('conversation-updated', handleConversationUpdated);
      socket.off('receive-message', handleReceiveMessage);
      socket.off('message-delivered', handleDelivered);
      socket.off('message-seen', handleSeen);
      socket.off('user-online', handleOnline);
      socket.off('user-offline', handleOffline);
    };
  }, [isAuthenticated, token, user?.id]);

  const startConversation = async (participantId) => {
    try {
      const response = await api.startConversation(participantId);
      const conversation = response.data?.data?.conversation;

      if (!conversation?.id) {
        return;
      }

      setConversations((current) => sortConversations(upsertById(current, conversation)));
      await openConversation(conversation.id);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
        requestError?.message ||
        'Failed to start conversation.'
      );
    }
  };

  const openGroupEditor = (conversation = null) => {
    if (!conversation) {
      resetGroupComposer();
      return;
    }

    setEditingGroupId(conversation.id);
    setGroupForm({
      title: conversation.title || '',
      participantIds: (conversation.participants || [])
        .map((participant) => participant.id)
        .filter((participantId) => participantId !== user?.id),
    });
  };

  const toggleGroupParticipant = (participantId) => {
    setGroupForm((current) => ({
      ...current,
      participantIds: current.participantIds.includes(participantId)
        ? current.participantIds.filter((value) => value !== participantId)
        : [...current.participantIds, participantId],
    }));
  };

  const saveGroupConversation = async () => {
    const title = groupForm.title.trim();

    if (!title || groupForm.participantIds.length === 0) {
      setError('Enter a group name and choose at least one teammate.');
      return;
    }

    setGroupSaving(true);
    setError('');

    try {
      const response = editingGroupId
        ? await api.updateGroup(editingGroupId, {
          title,
          participantIds: groupForm.participantIds,
        })
        : await api.createGroup({
          title,
          participantIds: groupForm.participantIds,
        });

      const conversation = response.data?.data?.conversation;
      if (conversation?.id) {
        setConversations((current) => sortConversations(upsertById(current, conversation)));
        await openConversation(conversation.id);
      }

      resetGroupComposer();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to save group conversation.'
      );
    } finally {
      setGroupSaving(false);
    }
  };

  const sendMessage = async () => {
    const text = composer.trim();

    if (!text || !activeConversation) {
      return;
    }

    setSending(true);
    setComposer('');
    setError('');

    try {
      if (socketRef.current?.connected) {
        await new Promise((resolve, reject) => {
          socketRef.current.emit(
            'send-message',
            {
              conversationId: activeConversation.id,
              participantId: activeConversation.counterpart?.id,
              text,
            },
            (response) => {
              if (response?.ok) {
                resolve(response);
                return;
              }

              reject(new Error(response?.message || 'Failed to send message.'));
            }
          );
        });
      } else {
        const response = await api.sendMessage({
          conversationId: activeConversation.id,
          participantId: activeConversation.counterpart?.id,
          text,
        });
        setMessages((current) =>
          upsertMessage(current, response.data?.data?.message)
        );
      }
    } catch (requestError) {
      setComposer(text);
      setError(
        requestError?.response?.data?.message ||
        requestError?.message ||
        'Failed to send message.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <AppShell
      title="Team Chat"
      description="Live chat is connected to the deployed backend via Socket.IO, with online presence, persistent message history, and real-time updates."
      actions={
        <button
          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          onClick={loadWorkspace}
          type="button"
        >
          Refresh chat
        </button>
      }
    >
      {loading ? <LoadingState label="Loading chat workspace..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadWorkspace} /> : null}

      {!loading && !error ? (
        <ChatModule
          search={search}
          onSearchChange={setSearch}
          isGroupManager={isGroupManager}
          groupForm={groupForm}
          editingGroupId={editingGroupId}
          groupSaving={groupSaving}
          directory={directory}
          groupConversations={groupConversations}
          directConversations={directConversations}
          filteredUsers={filteredUsers}
          activeConversationId={activeConversationId}
          activeConversation={activeConversation}
          openConversation={openConversation}
          startConversation={startConversation}
          openGroupEditor={openGroupEditor}
          resetGroupComposer={resetGroupComposer}
          toggleGroupParticipant={toggleGroupParticipant}
          saveGroupConversation={saveGroupConversation}
          onGroupTitleChange={(value) =>
            setGroupForm((current) => ({
              ...current,
              title: value,
            }))
          }
          messagesLoading={messagesLoading}
          messages={messages}
          user={user}
          composer={composer}
          onComposerChange={setComposer}
          sendMessage={sendMessage}
          sending={sending}
          getGroupSummary={getGroupSummary}
        />
      ) : null}
    </AppShell>
  );
}
