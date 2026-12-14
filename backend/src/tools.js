import mongoose from 'mongoose';
import { fetchClassifiedEmails, fetchUpcomingCalendarEvents } from './google.js';
import { fetchKeepNotes } from './keep.js';
import { fetchLinkedInItems } from './linkedin.js';

// --- Tool Definitions ---
export const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_infrastructure_health",
      description: "Checks the health status of critical infrastructure components (Backend, Database).",
      parameters: {
        type: "object",
        properties: {
          component: {
            type: "string",
            enum: ["backend", "database", "all"],
            description: "Which component to check. Default is 'all'."
          }
        },
        required: ["component"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_recent_emails",
      description: "Returns the user's latest inbox emails with subject, sender, date and priority group.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Gmail search query. Default is 'in:inbox'."
          },
          limit: {
            type: "integer",
            description: "How many emails to return, between 1 and 20. Default is 5."
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_calendar_events",
      description: "Returns the user's upcoming Google Calendar events.",
      parameters: {
        type: "object",
        properties: {
          days: {
            type: "integer",
            description: "How many days ahead to include, between 1 and 90. Default is 30."
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_keep_notes",
      description: "Returns the user's Google Keep notes when Keep is configured.",
      parameters: {
        type: "object",
        properties: {}
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_linkedin_updates",
      description: "Returns recent LinkedIn notification items from the user's Gmail.",
      parameters: {
        type: "object",
        properties: {}
      }
    }
  }
];

// --- Helper: Execute Tool Logic ---
export async function executeTool(toolName, toolArgs = {}, context = {}) {
  if (toolName === "get_infrastructure_health") {
    const component = toolArgs.component || "all";
    const results = {};

    try {
      results.backend = {
        status: "online",
        message: "Express server is responding."
      };

      if (mongoose.connection.readyState !== 1) {
        results.database = {
          status: "disconnected",
          message: "MongoDB connection is not active."
        };
      } else {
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

      let finalOutput = (component === "all") ? results : { [component]: results[component] };
      return JSON.stringify(finalOutput, null, 2);
    } catch (error) {
      return `Error checking infrastructure: ${error.message}`;
    }
  }

  try {
    if (toolName === "get_recent_emails") {
      if (!context.userId) return "Error: user context is required";
      const limit = Math.min(Math.max(Number(toolArgs.limit) || 5, 1), 20);
      const query = typeof toolArgs.query === "string" && toolArgs.query.trim()
        ? toolArgs.query.trim()
        : "in:inbox";
      const messages = await fetchClassifiedEmails(context.userId, { query, limit });
      return JSON.stringify(messages, null, 2);
    }

    if (toolName === "get_calendar_events") {
      if (!context.userId) return "Error: user context is required";
      const days = Math.min(Math.max(Number(toolArgs.days) || 30, 1), 90);
      const events = await fetchUpcomingCalendarEvents(context.userId, days);
      return JSON.stringify(events, null, 2);
    }

    if (toolName === "get_keep_notes") {
      if (!context.userEmail) return "Error: user context is required";
      const notes = await fetchKeepNotes(context.userEmail);
      return JSON.stringify(notes, null, 2);
    }

    if (toolName === "get_linkedin_updates") {
      if (!context.userId) return "Error: user context is required";
      const items = await fetchLinkedInItems(context.userId);
      return JSON.stringify(items, null, 2);
    }
  } catch (error) {
    return `Error: ${error.message}`;
  }

  return `Error: Unknown tool '${toolName}'`;
}
