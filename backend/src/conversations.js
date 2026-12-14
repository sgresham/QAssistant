import fs from 'fs';
import { Conversation, Folder, dbConnected, McpServer, AiProvider } from './db.js';
import { Honcho } from "@honcho-ai/sdk";
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { TOOLS, executeTool } from './tools.js';
import { fetchMcpTools, executeMcpTool } from './mcpClient.js';
import { buildLlmPayload } from './generatePrompt.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, '../../.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const LLAMA_BASE_URL = process.env.LLAMA_ENDPOINT || 'http://10.10.10.30:8888/v1';
const LLM_TIMEOUT = parseInt(process.env.LLM_TIMEOUT, 10) || 600;
const MAX_TOOL_CALLS = parseInt(process.env.MAX_TOOL_CALLS, 10) || 10;
const USER_TIMEZONE = 'Australia/Sydney';

const MODELS = {
  THINKER: process.env.THINKER_MODEL,
  REFLEX: process.env.REFLEX_MODEL
};

const DEFAULT_SYSTEM_PROMPT = 'You are a helpful AI assistant.';

async function resolveProviderConfig(providerId, userId) {
  if (providerId) {
    const provider = await AiProvider.findOne({ _id: providerId, userId, enabled: true });
    if (provider) {
      return {
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey,
        model: provider.models.length > 0 ? provider.models[0] : MODELS.REFLEX,
        providerId: provider._id
      };
    }
  }
  // Never silently fall back to the local llama server when the user has an
  // enabled provider (e.g. DeepSeek). Requests without a providerId, and
  // conversations pointing at a since-deleted provider, resolve here.
  const fallbackProvider = await AiProvider.findOne({ userId, enabled: true }).sort({ createdAt: 1 });
  if (fallbackProvider) {
    return {
      baseUrl: fallbackProvider.baseUrl,
      apiKey: fallbackProvider.apiKey,
      model: fallbackProvider.models.length > 0 ? fallbackProvider.models[0] : MODELS.REFLEX,
      providerId: fallbackProvider._id
    };
  }
  return {
    baseUrl: LLAMA_BASE_URL,
    apiKey: '',
    model: MODELS.REFLEX,
    providerId: null
  };
}

function hashPrompt(prompt) {
  return crypto.createHash('sha256').update(prompt || '').digest('hex');
}

/**
 * Attempts to generate a conversation title via LLM.
 * Falls back to truncated user input on failure.
 * @param {string} currentInput - The user's input message
 * @param {Array} incomingMessages - Raw incoming messages from request (clean, no enrichment)
 * @returns {string} Generated or fallback title
 */
export async function generateTitle(currentInput, incomingMessages, providerConfig = null) {
  const fallbackTitle = currentInput.substring(0, 50) + (currentInput.length > 50 ? '...' : '');

  const nonSystemMessages = incomingMessages.filter(m => m.role !== 'system');
  if (nonSystemMessages.length < 1) {
    return fallbackTitle;
  }

  const cfg = providerConfig || { baseUrl: LLAMA_BASE_URL, apiKey: '', model: MODELS.REFLEX };

  try {
    const contextBlock = nonSystemMessages.slice(0, 3)
      .map(m => `[${m.role}]: ${m.content}`)
      .join('\n');

    const titlePrompt = [
      { role: "system", content: "You are a helpful assistant. Generate a short title (max 50 chars) summarizing the conversation. Return ONLY the title, no quotes, no labels." },
      { role: "user", content: `Generate a title for this conversation:\n\n${contextBlock}` }
    ];

    const headers = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) {
      headers['Authorization'] = `Bearer ${cfg.apiKey}`;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    const titleResponse = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.model,
        messages: titlePrompt,
        temperature: 0.3,
        max_tokens: 50
      }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    const titleData = await titleResponse.json();
    const title = titleData.choices[0].message.content;
    return title ? title.trim() : fallbackTitle;
  } catch (e) {
    console.error('Title generation failed, using fallback:', e.message);
    return fallbackTitle;
  }
}

const honcho = new Honcho({
  apiKey: process.env.HONCHO_API_KEY,
  baseURL: process.env.HONCHO_API_URL,
  workspaceId: "Qtest",
});

// 1. List all conversations (with folder info, filtered by user)
export async function getConversations(req, res) {
  try {
    if (!dbConnected) {
      return res.status(503).json({ error: 'Database not connected' });
    }
    const userId = req.user.id;
    const conversations = await Conversation.find({ userId })
      .populate('folderId', 'name systemPrompt')
      .sort({ createdAt: -1 });
    res.json(conversations);
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({ error: error.message });
  }
}

// 2. Get a specific conversation (filtered by user)
export async function getConversation(req, res) {
  try {
    if (!dbConnected) {
      return res.status(503).json({ error: 'Database not connected' });
    }
    const userId = req.user.id;
    const conversation = await Conversation.findOne({ _id: req.params.id, userId }).populate('folderId', 'name systemPrompt');
    if (!conversation) return res.status(404).json({ error: 'Conversation not found' });
    res.json(conversation);
  } catch (error) {
    console.error('Error fetching conversation:', error);
    res.status(500).json({ error: error.message });
  }
}

// 3. Create a new conversation (assigned to user)
export async function createConversation(req, res) {
  try {
    if (!dbConnected) return res.status(503).json({ error: 'Database not connected' });

    const { title = 'New Conversation', folderId = null } = req?.body || {};
    const userId = req.user.id;
    let systemContent = DEFAULT_SYSTEM_PROMPT;

    if (folderId) {
      const folder = await Folder.findOne({ _id: folderId, userId });
      if (folder && folder.systemPrompt) systemContent = folder.systemPrompt;
    }

    const newConversation = new Conversation({
      title,
      folderId,
      userId,
      systemPrompt: systemContent,
      systemPromptHash: hashPrompt(systemContent),
      messages: [{ role: 'system', content: systemContent }]
    });

    await newConversation.save();
    res.json(newConversation);
  } catch (error) {
    console.error('Error creating conversation:', error);
    res.status(500).json({ error: error.message });
  }
}

// 4. Update conversation (e.g., move to folder or rename, only if owned by user)
export async function updateConversation(req, res) {
  try {
    if (!dbConnected) {
      return res.status(503).json({ error: 'Database not connected' });
    }
    const { folderId, title } = req.body;
    const userId = req.user.id;

    const updateData = {};
    if (folderId !== undefined) updateData.folderId = folderId || null;
    if (title !== undefined) updateData.title = title;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: 'No valid update data provided' });
    }

    const conversation = await Conversation.findOneAndUpdate(
      { _id: req.params.id, userId },
      updateData,
      { new: true }
    ).populate('folderId', 'name systemPrompt');

    if (!conversation) return res.status(404).json({ error: 'Conversation not found' });

    // If folder changed, update system prompt snapshot
    if (folderId !== undefined && conversation.folderId) {
      const folderPrompt = conversation.folderId.systemPrompt || DEFAULT_SYSTEM_PROMPT;
      const folderPromptHash = hashPrompt(folderPrompt);
      if (conversation.systemPromptHash !== folderPromptHash) {
        conversation.systemPrompt = folderPrompt;
        conversation.systemPromptHash = folderPromptHash;
        await conversation.save();
      }
    }
    res.json(conversation);
  } catch (error) {
    console.error('Error updating conversation:', error);
    res.status(500).json({ error: error.message });
  }
}

// 5. Delete a conversation (only if owned by user)
export async function deleteConversation(req, res) {
  try {
    if (!dbConnected) {
      return res.status(503).json({ error: 'Database not connected' });
    }
    const userId = req.user.id;
    const result = await Conversation.findOneAndDelete({ _id: req.params.id, userId });
    if (!result) return res.status(404).json({ error: 'Conversation not found' });
    res.json({ message: 'Conversation deleted successfully' });
  } catch (error) {
    console.error('Error deleting conversation:', error);
    res.status(500).json({ error: error.message });
  }
}

// 6. Chat Endpoint (Streaming with Tool Support)
export async function chat(req, res) {
  const { messages: incomingMessages, modelPreference = 'auto', conversationId, providerId, selectedModel } = req.body;
  const userId = req.user.id;

  if (!incomingMessages || !Array.isArray(incomingMessages)) {
    return res.status(400).json({ error: 'Invalid messages' });
  }

  // SSE Stream Initialization
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  res.write(': keep-alive\n\n');

  const latestUserMessage = incomingMessages.slice().reverse().find(m => m.role === 'user');
  const currentInput = latestUserMessage ? latestUserMessage.content : '';

  let conversationDoc = null;
  let honchoSessionID = null;
  let baseSystemContent = DEFAULT_SYSTEM_PROMPT;

  try {
    // 1. DB Fetching & Hydration
    if (conversationId) {
      honchoSessionID = conversationId;
      conversationDoc = await Conversation.findOne({ _id: conversationId, userId }).populate('folderId', 'name systemPrompt');
      if (!conversationDoc) {
        res.write(`data: ${JSON.stringify({ error: 'Conversation not found' })}\n\n`);
        return res.end();
      }

      // Resolve system prompt from snapshot; update if folder prompt changed
      const folderPrompt = conversationDoc.folderId?.systemPrompt || DEFAULT_SYSTEM_PROMPT;
      const folderPromptHash = hashPrompt(folderPrompt);
      if (conversationDoc.systemPromptHash !== folderPromptHash) {
        conversationDoc.systemPrompt = folderPrompt;
        conversationDoc.systemPromptHash = folderPromptHash;
        await conversationDoc.save();
      }
      baseSystemContent = conversationDoc.systemPrompt;

      conversationDoc.messages.push(latestUserMessage);
      await conversationDoc.save();
    } else {
      const newConv = new Conversation({
        title: currentInput.substring(0, 30) + (currentInput.length > 30 ? '...' : ''),
        userId,
        systemPrompt: DEFAULT_SYSTEM_PROMPT,
        systemPromptHash: hashPrompt(DEFAULT_SYSTEM_PROMPT),
        messages: [{ role: 'user', content: currentInput }]
      });
      await newConv.save();
      conversationDoc = newConv;
      honchoSessionID = newConv._id;
      res.write(`data: ${JSON.stringify({ type: 'new_conversation', id: newConv._id })}\n\n`);
    }

    // 2. Fetch Contextual Memories from Honcho
    const session = await honcho.session(honchoSessionID);
    const assistantPeer = await honcho.peer("q");
    const userPeer = await honcho.peer(userId);
    const context = await session.context({ summary: true, tokens: 1500, peerTarget: userId });
    const openaiMessages = context.toOpenAI(assistantPeer);

    // 3. Fetch Raw Toolsets from I/O layers (Keep asynchronous fetching here)
    let mcpTools = [];
    let mcpServers = [];
    try {
      mcpServers = await McpServer.find({ userId, enabled: true });
      for (const server of mcpServers) {
        const tools = await fetchMcpTools(server);
        mcpTools = [...mcpTools, ...tools];
      }
    } catch (error) {
      console.error('Error fetching MCP tools:', error);
    }

    // 4. Hand everything to generatePrompt to build a clean, sorted, cache-friendly object
    const { messages: preparedMessages, tools: preparedTools } = buildLlmPayload({
      systemContent: baseSystemContent,
      messageHistory: conversationDoc.messages,
      contextMessages: openaiMessages,
      localTools: TOOLS, // From your local imports
      mcpTools: mcpTools, // From your database async loop
      timezone: USER_TIMEZONE
    });

    // 5. Resolve Provider Configuration
    const providerConfig = await resolveProviderConfig(
      providerId || conversationDoc.providerId,
      userId
    );
    const modelToUse = selectedModel || conversationDoc.selectedModel || providerConfig.model;

    if (providerConfig.providerId && !conversationDoc.providerId) {
      conversationDoc.providerId = providerConfig.providerId;
    }
    if (!conversationDoc.selectedModel) {
      conversationDoc.selectedModel = modelToUse;
    }

    // 6. Tool-Execution Execution Loop
    let finalResponse = "";
    let maxToolCalls = MAX_TOOL_CALLS;
    let currentMessagesForLlm = [...preparedMessages];

    while (maxToolCalls > 0) {
      maxToolCalls--;
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (providerConfig.apiKey) {
          headers['Authorization'] = `Bearer ${providerConfig.apiKey}`;
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), LLM_TIMEOUT * 1000);

        const response = await fetch(
          `${providerConfig.baseUrl}/chat/completions`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model: modelToUse,
              messages: currentMessagesForLlm,
              tools: preparedTools,
              stream: true,
              temperature: 0.7
            }),
            signal: controller.signal
          }
        );
        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorBody = await response.text().catch(() => '');
          console.error('LLM API Error Response Body:', errorBody);
          console.error('LLM Request Payload:', JSON.stringify({
            model: modelToUse,
            messages: currentMessagesForLlm,
            tools: preparedTools,
            stream: true,
            temperature: 0.7
          }, null, 2));
          throw new Error(`LLM API responded with status ${response.status}: ${errorBody.slice(0, 500)}`);
        }

        const decoder = new TextDecoder();
        const reader = response.body.getReader();
        let accumulatedContent = "";
        let toolCalls = [];
        let isDone = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (isDone) break;
          const text = decoder.decode(value, { stream: true });
          const lines = text.split('\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const dataStr = line.slice(6).trim();
              if (dataStr === '[DONE]') { isDone = true; break; }
              try {
                const data = JSON.parse(dataStr);
                const delta = data.choices[0].delta;

                if (delta.tool_calls) {
                  delta.tool_calls.forEach(tc => {
                    if (!toolCalls[tc.index]) {
                      toolCalls[tc.index] = { id: tc.id, function: { name: tc.function.name, arguments: '' } };
                    } else {
                      toolCalls[tc.index].function.arguments += tc.function.arguments || '';
                    }
                  });
                } else if (delta.content) {
                  accumulatedContent += delta.content;
                  res.write(`data: ${JSON.stringify({ content: delta.content, model: modelToUse })}\n\n`);
                }
              } catch (e) { }
            }
          }
        }

        if (toolCalls.length > 0) {
          res.write(`data: ${JSON.stringify({ type: 'tool_running', message: 'Processing...' })}\n\n`);
          const formattedToolCalls = toolCalls.map(tc => {
            let rawArgs = (tc.function.arguments || '{}').trim();
            if (rawArgs.startsWith('"') && rawArgs.endsWith('"')) rawArgs = rawArgs.substring(1, rawArgs.length - 1);
            try { JSON.parse(rawArgs); } catch (e) { rawArgs = '{}'; }
            return { id: tc.id || `call_${Date.now()}`, type: "function", function: { name: tc.function.name, arguments: rawArgs } };
          });

          currentMessagesForLlm.push({
            role: "assistant",
            content: accumulatedContent.trim() || " ",
            tool_calls: formattedToolCalls
          });

          for (const tc of formattedToolCalls) {
            let toolResult;
            try {
              const args = JSON.parse(tc.function.arguments);
              const mcpTool = mcpTools.find(t => t.function.name === tc.function.name);

              if (mcpTool) {
                let targetServer = null;
                for (const server of mcpServers) {
                  const serverTools = await fetchMcpTools(server);
                  if (serverTools.some(t => t.function.name === tc.function.name)) {
                    targetServer = server;
                    break;
                  }
                }
                toolResult = targetServer ? await executeMcpTool(targetServer, tc.function.name, args) : `Error: Server not found`;
              } else {
                toolResult = await executeTool(tc.function.name, args, {
                  userId: req.user.id,
                  userEmail: req.user.email
                });
              }
            } catch (err) {
              toolResult = `Error: ${err.message}`;
            }

            currentMessagesForLlm.push({
              role: "tool",
              tool_call_id: tc.id,
              content: typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult)
            });
          }
          continue;
        } else {
          finalResponse = accumulatedContent;
          currentMessagesForLlm.push({ role: "assistant", content: finalResponse || " " });
          break;
        }
      } catch (error) {
        console.error("LLM Call Error:", error);
        throw error;
      }
    }

    // 7. Post-Response State Sync
    if (conversationDoc) {
      conversationDoc.messages = currentMessagesForLlm;

      const isDefaultTitle = !conversationDoc.title ||
        conversationDoc.title === 'New Conversation' ||
        conversationDoc.title === currentInput.substring(0, 30) + (currentInput.length > 30 ? '...' : '');

      if (isDefaultTitle) {
        conversationDoc.title = await generateTitle(currentInput, incomingMessages, providerConfig);
      }
      await conversationDoc.save();
    }

    if (honchoSessionID) {
      await session.addMessages([userPeer.message(currentInput), assistantPeer.message(finalResponse)]);
    }

    res.write('data: [DONE]\n\n');
    res.end();

  } catch (error) {
    console.error('CHAT ERROR:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    } else {
      res.write(`data: ${JSON.stringify({ error: 'Stream interrupted: ' + error.message })}\n\n`);
      res.end();
    }
  }
}