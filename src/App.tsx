/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { LoginScreen } from './components/LoginScreen';
import { Dashboard } from './components/Dashboard';
import type {
  AssistantSettings,
  ChatMessage,
  UserSession,
} from './types/jarvis';
import {
  STORAGE_KEYS,
  deserializeMessages,
  deserializeSettings,
} from './utils/jarvisLogic';

function loadInitialSettings(): AssistantSettings {
  try {
    return deserializeSettings(
      window.localStorage.getItem(STORAGE_KEYS.SETTINGS),
    );
  } catch {
    return deserializeSettings(null);
  }
}

function loadInitialMessages(): ChatMessage[] {
  try {
    return deserializeMessages(
      window.localStorage.getItem(STORAGE_KEYS.MESSAGES),
    );
  } catch {
    return [];
  }
}

export default function App() {
  // Keep server-verified Bearer token strictly in React memory (never localStorage)
  const [session, setSession] = useState<UserSession | null>(null);
  const [settings, setSettings] = useState<AssistantSettings>(loadInitialSettings);
  const [messages, setMessages] = useState<ChatMessage[]>(loadInitialMessages);

  // Clean up any legacy prototype session entry from localStorage
  useEffect(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.SESSION);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.SETTINGS,
        JSON.stringify(settings),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.MESSAGES,
        JSON.stringify(messages),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  const handleLoginSuccess = useCallback((nextSession: UserSession) => {
    setSession(nextSession);
  }, []);

  const handleLogout = useCallback(() => {
    setSession(null);
  }, []);

  if (!session) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <Dashboard
      session={session}
      settings={settings}
      messages={messages}
      onUpdateSettings={setSettings}
      onUpdateMessages={setMessages}
      onLogout={handleLogout}
    />
  );
}
