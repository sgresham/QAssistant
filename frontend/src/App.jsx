import { useState, useEffect, useRef } from 'react';
import { setOnUnauthorized, apiGet, apiPost, apiPut, apiDelete } from './api';
import Sidebar from './components/Sidebar';
import MainChat from './components/MainChat';
import Login from './components/Login';
import Settings from './components/Settings';
import Portal from './components/Portal';
import './App.css';

const API_URL = `/api`;

function App() {
  const [loading, setLoading] = useState(false);
  const [modelMode, setModelMode] = useState('auto');
  const [lastModel, setLastModel] = useState('');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => window.innerWidth < 720);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');
  const [sidebarPosition, setSidebarPosition] = useState(() => localStorage.getItem('sidebarPosition') || 'left');

  // Auth State
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token'));

  // Conversation State
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [chatHistory, setChatHistory] = useState([
    { role: 'system', content: 'You are a helpful AI assistant.' }
  ]);

  // Folder State
  const [folders, setFolders] = useState([]);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderPrompt, setNewFolderPrompt] = useState('');
  const [isAddingFolder, setIsAddingFolder] = useState(false);
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [editingPromptText, setEditingPromptText] = useState('');

  // AI Provider State
  const [aiProviders, setAiProviders] = useState([]);
  const [activeProviderId, setActiveProviderId] = useState(null);
  const [activeModel, setActiveModel] = useState('');

  // TTS State
  const [ttsProviders, setTtsProviders] = useState([]);
  const [activeTtsProviderId, setActiveTtsProviderId] = useState(null);
  const [autoPlayTts, setAutoPlayTts] = useState(() => localStorage.getItem('autoPlayTts') === 'true');

  // View State
  const [activeView, setActiveView] = useState('portal'); // 'portal', 'chat' or 'settings'

  // Ref for streaming index
  const streamingRef = useRef(null);

  // Initialize Auth State
  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser && token) {
      setUser(JSON.parse(storedUser));
    }
  }, [token]);

  // Refresh the signed-in user so flags added later (isAdmin) reach existing sessions.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiGet('/api/auth/me')
      .then((fresh) => {
        if (cancelled) return;
        setUser(fresh);
        localStorage.setItem('user', JSON.stringify(fresh));
      })
      .catch(() => { /* 401 already logs out through the api helper */ });
    return () => { cancelled = true; };
  }, [token]);

  // Register logout handler for 401 responses from api helper
  useEffect(() => {
    setOnUnauthorized(handleLogout);
  }, []);

  // Fetch Data when Authenticated
  useEffect(() => {
    if (user) {
      fetchConversations();
      fetchFolders();
      fetchAiProviders();
      fetchTtsProviders();
    }
  }, [user]);

  const fetchConversations = async () => {
    try {
      const data = await apiGet(`${API_URL}/conversations`);
      setConversations(data);
    } catch (error) {
      console.error("Failed to fetch conversations", error);
    }
  };

  const fetchFolders = async () => {
    try {
      const data = await apiGet(`${API_URL}/folders`);
      setFolders(data);
    } catch (error) {
      console.error("Failed to fetch folders", error);
    }
  };

  const fetchAiProviders = async () => {
    try {
      const data = await apiGet(`${API_URL}/ai-providers`);
      setAiProviders(data);
      const enabled = data.filter(p => p.enabled !== false);
      if (enabled.length > 0 && !activeProviderId) {
        setActiveProviderId(enabled[0]._id);
        setActiveModel(enabled[0].models?.[0] || '');
      }
    } catch (error) {
      console.error("Failed to fetch AI providers", error);
    }
  };

  const fetchTtsProviders = async () => {
    try {
      const data = await apiGet(`${API_URL}/tts-providers`);
      setTtsProviders(data);
      const enabled = data.filter(p => p.enabled !== false);
      if (enabled.length > 0 && !activeTtsProviderId) {
        setActiveTtsProviderId(enabled[0]._id);
      }
    } catch (error) {
      console.error("Failed to fetch TTS providers", error);
    }
  };

  const handleLogin = (userData, authToken) => {
    setUser(userData);
    setToken(authToken);
    setActiveView('portal');
  };

  const handleLogout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setActiveConversationId(null);
    setChatHistory([{ role: 'system', content: 'You are a helpful AI assistant.' }]);
    setConversations([]);
    setFolders([]);
    setAiProviders([]);
    setActiveProviderId(null);
    setActiveModel('');
    setTtsProviders([]);
    setActiveTtsProviderId(null);
    setAutoPlayTts(false);
    setActiveView('portal');
  };

  const startNewChat = async (folderId = null) => {
    try {
      const data = await apiPost(`${API_URL}/conversations`, { folderId });
      setActiveConversationId(data._id);
      const systemMsg = data.messages?.find(m => m.role === 'system');
      setChatHistory(systemMsg ? [{ role: 'system', content: systemMsg.content }] : [{ role: 'system', content: 'You are a helpful AI assistant.' }]);
      setLastModel('');
      setActiveView('chat');
      await fetchConversations();
    } catch (error) {
      console.error("Failed to start new chat", error);
    }
  };

  const loadConversation = async (id) => {
    try {
      const data = await apiGet(`${API_URL}/conversations/${id}`);
      setActiveConversationId(id);
      setChatHistory(data.messages);
      setLastModel('');
      setActiveView('chat');
    } catch (error) {
      console.error("Failed to load conversation", error);
    }
  };

  const deleteConversation = async (id) => {
    if (!window.confirm("Are you sure you want to delete this conversation?")) {
      return;
    }

    try {
      await apiDelete(`${API_URL}/conversations/${id}`);
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setChatHistory([{ role: 'system', content: 'You are a helpful AI assistant.' }]);
      }
      await fetchConversations();
    } catch (error) {
      console.error("Failed to delete conversation", error);
    }
  };

  const renameConversation = async (id, newTitle) => {
    try {
      await apiPut(`${API_URL}/conversations/${id}`, { title: newTitle });
      await fetchConversations();
    } catch (error) {
      console.error("Failed to rename conversation", error);
    }
  };

  const createFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      await apiPost(`${API_URL}/folders`, { name: newFolderName, systemPrompt: newFolderPrompt });
      setNewFolderName('');
      setNewFolderPrompt('');
      setIsAddingFolder(false);
      await fetchFolders();
    } catch (error) {
      console.error("Failed to create folder", error);
    }
  };

  const deleteFolder = async (id) => {
    if (!window.confirm("Are you sure you want to delete this folder? Conversations inside will be ungrouped.")) {
      return;
    }
    try {
      await apiDelete(`${API_URL}/folders/${id}`);
      await fetchFolders();
    } catch (error) {
      console.error("Failed to delete folder", error);
    }
  };

  const startEditingFolderPrompt = (folder) => {
    setEditingFolderId(folder._id);
    setEditingPromptText(folder.systemPrompt || '');
  };

  const cancelEditingFolderPrompt = () => {
    setEditingFolderId(null);
    setEditingPromptText('');
  };

  const saveFolderSystemPrompt = async (folderId) => {
    try {
      await apiPut(`${API_URL}/folders/${folderId}`, { systemPrompt: editingPromptText });
      setEditingFolderId(null);
      setEditingPromptText('');
      await fetchFolders();
    } catch (error) {
      console.error("Failed to update folder system prompt", error);
    }
  };

  const moveConversation = async (convId, targetFolderId) => {
    try {
      await apiPut(`${API_URL}/conversations/${convId}`, { folderId: targetFolderId });
      await fetchConversations();
    } catch (error) {
      console.error("Failed to move conversation", error);
    }
  };

  const handleSendMessage = async (message) => {
    if (!message.trim()) return;

    // A fresh login has no active conversation. Create one on the first send
    // instead of silently dropping the message.
    let conversationId = activeConversationId;
    let history = chatHistory;
    if (!conversationId) {
      try {
        const data = await apiPost(`${API_URL}/conversations`, {});
        conversationId = data._id;
        setActiveConversationId(conversationId);
        const systemMsg = data.messages?.find(m => m.role === 'system');
        history = systemMsg
          ? [{ role: 'system', content: systemMsg.content }]
          : [{ role: 'system', content: 'You are a helpful AI assistant.' }];
        setChatHistory(history);
        await fetchConversations();
      } catch (error) {
        console.error("Failed to start new chat", error);
        return;
      }
    }

    const userMessage = { role: 'user', content: message };
    setChatHistory((prev) => [...prev, userMessage]);
    setLoading(true);

    const messagesToSend = [...history, userMessage];

    try {
      const response = await fetch(`${API_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          conversationId: conversationId,
          messages: messagesToSend,
          modelMode: modelMode,
          lastModel: lastModel,
          providerId: activeProviderId,
          selectedModel: activeModel
        })
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          handleLogout();
          return;
        }
        throw new Error(`Server error: ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullResponse = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ') && line !== 'data: [DONE]') {
            try {
              const json = JSON.parse(line.slice(6));
              if (json.content) {
                fullResponse += json.content;
                setChatHistory((prev) => {
                  const newHistory = [...prev];
                  if (newHistory[newHistory.length - 1].role === 'assistant') {
                    newHistory[newHistory.length - 1].content = fullResponse;
                  } else {
                    newHistory.push({ role: 'assistant', content: fullResponse });
                  }
                  return newHistory;
                });
                if (json.model) {
                  setLastModel(json.model);
                }
              }
            } catch (e) {
              console.error("Error parsing stream chunk", e);
            }
          }
        }
      }

      // Refresh conversations to pick up LLM-generated title from backend
      await fetchConversations();

    } catch (error) {
      console.error("Error sending message", error);
      setChatHistory((prev) => [...prev, { role: 'assistant', content: "Error: Could not connect to the AI service." }]);
    } finally {
      setLoading(false);
    }
  };

  const handleAutoPlayTtsChange = (value) => {
    setAutoPlayTts(value);
    localStorage.setItem('autoPlayTts', value);
  };

  const handleOpenSettings = () => {
    setActiveView('settings');
  };

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className={`app-container theme-${theme} ${sidebarPosition === 'right' ? 'sidebar-right' : ''}`}>
      <Sidebar
        conversations={conversations}
        folders={folders}
        activeConversationId={activeConversationId}
        onNewChat={startNewChat}
        onLoadConversation={loadConversation}
        onDeleteConversation={deleteConversation}
        onRenameConversation={renameConversation}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        onMoveConversation={moveConversation}
        onAddFolder={() => setIsAddingFolder(true)}
        isAddingFolder={isAddingFolder}
        newFolderName={newFolderName}
        onNewFolderNameChange={setNewFolderName}
        newFolderPrompt={newFolderPrompt}
        onNewFolderPromptChange={setNewFolderPrompt}
        onCreateFolder={createFolder}
        onCancelFolder={() => setIsAddingFolder(false)}
        onDeleteFolder={deleteFolder}
        editingFolderId={editingFolderId}
        editingPromptText={editingPromptText}
        onEditingPromptTextChange={setEditingPromptText}
        onStartEditingFolderPrompt={startEditingFolderPrompt}
        onCancelEditingFolderPrompt={cancelEditingFolderPrompt}
        onSaveFolderSystemPrompt={saveFolderSystemPrompt}
        user={user}
        onLogout={handleLogout}
        onOpenSettings={handleOpenSettings}
        onOpenPortal={() => setActiveView('portal')}
        activeView={activeView}
      />
      {activeView === 'settings' ? (
        <Settings
          theme={theme}
          setTheme={setTheme}
          sidebarPosition={sidebarPosition}
          setSidebarPosition={setSidebarPosition}
          aiProviders={aiProviders}
          onAiProvidersChange={fetchAiProviders}
          ttsProviders={ttsProviders}
          onTtsProvidersChange={fetchTtsProviders}
          user={user}
          onUserChange={(next) => {
            setUser(next);
            localStorage.setItem('user', JSON.stringify(next));
          }}
        />
      ) : activeView === 'portal' ? (
        <Portal
          user={user}
          onOpenChat={() => setActiveView('chat')}
          onUserChange={(next) => {
            setUser(next);
            localStorage.setItem('user', JSON.stringify(next));
          }}
        />
      ) : (
        <MainChat
          chatHistory={chatHistory}
          setChatHistory={setChatHistory}
          modelMode={modelMode}
          setModelMode={setModelMode}
          activeConversationId={activeConversationId}
          onSendMessage={handleSendMessage}
          loading={loading}
          lastModel={lastModel}
          onLogout={handleLogout}
          user={user}
          aiProviders={aiProviders}
          activeProviderId={activeProviderId}
          setActiveProviderId={setActiveProviderId}
          activeModel={activeModel}
          setActiveModel={setActiveModel}
          ttsProviders={ttsProviders}
          activeTtsProviderId={activeTtsProviderId}
          autoPlayTts={autoPlayTts}
          onAutoPlayTtsChange={handleAutoPlayTtsChange}
        />
      )}
    </div>
  );
}

export default App;
