import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { createMcpExpressApp } from '@modelcontextprotocol/express';
import { McpServer } from '@modelcontextprotocol/server';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import * as z from 'zod/v4';
import { authenticateToken, initializeDefaultAdmin, register, login, googleLogin, me, updateTimezone, updatePortalRefresh } from './auth.js';
import { requireAdmin, listUsers, deleteUser } from './users.js';
import { Folder, Conversation, dbConnected, McpServer as McpServerModel } from './db.js';
import { getFolders, createFolder, updateFolder, deleteFolder } from './folders.js';
import {
  getConversations,
  getConversation,
  createConversation,
  updateConversation,
  deleteConversation,
  chat
} from './conversations.js';
import {
  getMcpServers,
  getMcpServer,
  createMcpServer,
  updateMcpServer,
  deleteMcpServer
} from './mcpServers.js';
import {
  getAiProviders,
  getAiProvider,
  createAiProvider,
  updateAiProvider,
  deleteAiProvider
} from './aiProviders.js';
import {
  getTtsProviders,
  getTtsProvider,
  createTtsProvider,
  updateTtsProvider,
  deleteTtsProvider
} from './ttsProviders.js';
import { speak } from './tts.js';
import { getTodos, createTodo, updateTodo, deleteTodo } from './todos.js';
import { getCalendarEvents, createCalendarEvent, deleteCalendarEvent } from './calendar.js';
import { getKeepNotes } from './keep.js';
import { getLinkedInItems } from './linkedin.js';
import { getEmailRules, saveEmailRule } from './emailRules.js';
import { fetchNews } from './news.js';
import {
  googleConnect,
  googleCallback,
  googleStatus,
  listConnections,
  disconnectGoogle,
  getGmailMessages,
  getCalendarEvents as getGoogleCalendarEvents
} from './google.js';

// 1. Set up __dirname for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 2. Load .env from the repo root (no-op in Docker; env vars come from docker-compose)
const envPath = path.resolve(__dirname, '../../.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const app = express();
const PORT = process.env.API_PORT || 3001;
const API_IP = process.env.API_IP || '0.0.0.0';

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Initialize default admin after DB connection
mongoose.connection.once('open', () => {
  initializeDefaultAdmin();
});

// --- Auth API Endpoints ---
app.post('/api/auth/register', register);
app.post('/api/auth/login', login);
app.post('/api/auth/google', googleLogin);
app.get('/api/auth/me', authenticateToken, me);
app.put('/api/auth/timezone', authenticateToken, updateTimezone);
app.put('/api/auth/portal-refresh', authenticateToken, updatePortalRefresh);

// --- Folder API Endpoints (Protected) ---
app.get('/api/folders', authenticateToken, getFolders);
app.post('/api/folders', authenticateToken, createFolder);
app.put('/api/folders/:id', authenticateToken, updateFolder);
app.delete('/api/folders/:id', authenticateToken, deleteFolder);

// --- Conversation API Endpoints (Protected) ---
app.get('/api/conversations', authenticateToken, getConversations);
app.get('/api/conversations/:id', authenticateToken, getConversation);
app.post('/api/conversations', authenticateToken, createConversation);
app.put('/api/conversations/:id', authenticateToken, updateConversation);
app.delete('/api/conversations/:id', authenticateToken, deleteConversation);

// --- Chat Endpoint (Streaming) (Protected) ---
app.post('/api/chat', authenticateToken, chat);

// --- AI Provider API Endpoints (Protected) ---
app.get('/api/ai-providers', authenticateToken, getAiProviders);
app.get('/api/ai-providers/:id', authenticateToken, getAiProvider);
app.post('/api/ai-providers', authenticateToken, createAiProvider);
app.put('/api/ai-providers/:id', authenticateToken, updateAiProvider);
app.delete('/api/ai-providers/:id', authenticateToken, deleteAiProvider);

// --- MCP Server API Endpoints (Protected) ---
app.get('/api/mcp-servers', authenticateToken, getMcpServers);
app.get('/api/mcp-servers/:id', authenticateToken, getMcpServer);
app.post('/api/mcp-servers', authenticateToken, createMcpServer);
app.put('/api/mcp-servers/:id', authenticateToken, updateMcpServer);
app.delete('/api/mcp-servers/:id', authenticateToken, deleteMcpServer);

// --- TTS Provider API Endpoints (Protected) ---
app.get('/api/tts-providers', authenticateToken, getTtsProviders);
app.get('/api/tts-providers/:id', authenticateToken, getTtsProvider);
app.post('/api/tts-providers', authenticateToken, createTtsProvider);
app.put('/api/tts-providers/:id', authenticateToken, updateTtsProvider);
app.delete('/api/tts-providers/:id', authenticateToken, deleteTtsProvider);

// --- TTS Speak Endpoint (Protected) ---
app.post('/api/tts/speak', authenticateToken, speak);

// --- User Administration (Protected, admin only) ---
app.get('/api/users', authenticateToken, requireAdmin, listUsers);
app.delete('/api/users/:id', authenticateToken, requireAdmin, deleteUser);

// --- Todos (Protected) ---
app.get('/api/todos', authenticateToken, getTodos);
app.post('/api/todos', authenticateToken, createTodo);
app.put('/api/todos/:id', authenticateToken, updateTodo);
app.delete('/api/todos/:id', authenticateToken, deleteTodo);

// --- Calendar (Protected) ---
app.get('/api/calendar-events', authenticateToken, getCalendarEvents);
app.post('/api/calendar-events', authenticateToken, createCalendarEvent);
app.delete('/api/calendar-events/:id', authenticateToken, deleteCalendarEvent);

// --- Google data connection (Protected, callback is state-verified) ---
app.get('/api/google/connect', authenticateToken, googleConnect);
app.get('/api/google/callback', googleCallback);
app.get('/api/google/status', authenticateToken, googleStatus);
app.get('/api/google/gmail', authenticateToken, getGmailMessages);
app.get('/api/google/calendar', authenticateToken, getGoogleCalendarEvents);
app.get('/api/google/keep', authenticateToken, getKeepNotes);
app.get('/api/google/linkedin', authenticateToken, getLinkedInItems);
app.get('/api/email-rules', authenticateToken, getEmailRules);
app.post('/api/email-rules', authenticateToken, saveEmailRule);
app.get('/api/news', authenticateToken, fetchNews);

// --- Connected Services (Protected) ---
app.get('/api/connections', authenticateToken, listConnections);
app.delete('/api/google/connection', authenticateToken, disconnectGoogle);

// ==========================================
// MCP INTEGRATION START (Streamable HTTP - Stateful)
// ==========================================

const mcpServer = new McpServer({
  name: 'qassistant-mcp-server',
  version: '1.0.0'
});

// Example: Register a simple tool
mcpServer.registerTool(
  'get_system_status',
  {
    description: 'Returns the current status of the AI system.',
    inputSchema: z.object()
  },
  async () => {
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            status: 'online',
            agents: ['thinker', 'reflex', 'auto'],
            dbConnected: mongoose.connection.readyState === 1
          })
        }
      ]
    };
  }
);

mcpServer.registerTool(
  "get_infrastructure_health",
  {
    description: "Checks the health status of critical infrastructure components (Backend, Database).",
    inputSchema: z.object({
      component: z.enum(["backend", "database", "all"]).describe("Which component to check. Default is 'all'."),
    }),
  },
  async (params) => {
    const { component } = params;
    const results = {};

    try {
      // 1. Check Backend (Express Server)
      // We can just check if the server is still listening or run a simple internal ping
      results.backend = {
        status: "online",
        message: "Express server is responding."
      };

      // 2. Check Database (MongoDB/Mongoose)
      if (mongoose.connection.readyState !== 1) {
        results.database = {
          status: "disconnected",
          message: "MongoDB connection is not active."
        };
      } else {
        // Optional: Test a simple query to ensure it's not just connected but *working*
        try {
          await mongoose.connection.db.admin().ping();
          results.database = {
            status: "healthy",
            message: "MongoDB is connected and responding to pings."
          };
        } catch (err) {
          results.database = {
            status: "error",
            message: `MongoDB ping failed: ${err.message}`
          };
        }
      }

      // 3. Compile Results
      let finalOutput;
      if (component === "all") {
        finalOutput = results;
      } else {
        finalOutput = { [component]: results[component] };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(finalOutput, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error checking infrastructure: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }
);

// Map to store active sessions
const sessions = new Map();

app.post('/mcp', async (req, res) => {
  // 1. Determine Session ID
  // Prefer header, fallback to query param
  let sessionId = req.headers['mcp-session-id'] || req.query.sessionId;

  if (!sessionId) {
    // If no session exists, generate a new one
    sessionId = crypto.randomUUID();
  }

  // Check if we already have a transport for this session
  let transport = sessions.get(sessionId);

  if (!transport) {
    // Create a new transport for this session
    transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: () => sessionId
    });

    try {
      // Connect the server to the transport. This sets up the message handler.
      await mcpServer.connect(transport);

      // Store in map
      sessions.set(sessionId, transport);
      console.log(`DEBUG: New MCP session created: ${sessionId}`);
    } catch (err) {
      console.error("Failed to connect MCP transport:", err);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error during initialization" },
          id: null
        });
      }
      return;
    }
  }

  try {
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("Error handling MCP request:", error);
    if (!res.headersSent) {
      // Check if it's a specific MCP error we want to expose
      if (error.code === -32099 || (error.message && error.message.includes("not initialized"))) {
        // This error usually means the client didn't send 'initialize' first.
        // The SDK might have already sent a response, or we need to send one.
        // Note: If transport.handleRequest already sent a response, headersSent will be true.
        res.status(400).json({
          jsonrpc: "2.0",
          error: { code: -32000, message: "Server not initialized. Please send 'initialize' method first." },
          id: req.body?.id || null
        });
      } else {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal error" },
          id: req.body?.id || null
        });
      }
    }
  }
});
// ==========================================
// MCP INTEGRATION END
// ==========================================

// Start Server
app.listen(PORT, API_IP, () => {
  console.log(`🚀 Backend API running on http://${API_IP}:${PORT}`);
  console.log(`🤖 MCP Streamable HTTP Endpoint: http://${API_IP}:${PORT}/mcp`);
});
