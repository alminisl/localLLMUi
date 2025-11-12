const express = require("express");
const OpenAI = require("openai");
const fetch = require("node-fetch");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// Initialize OpenAI client for LM Studio
const openai = new OpenAI({
  baseURL: process.env.LM_STUDIO_URL || "http://localhost:1234/v1",
  apiKey: "lmstudio", // LM Studio doesn't need a real API key
});

// Store conversation history (in-memory, resets on server restart)
const conversations = new Map();

// Brave Search API function
async function searchBrave(query) {
  const apiKey = process.env.BRAVE_API_KEY;

  if (!apiKey) {
    console.warn("Brave API key not set. Skipping search.");
    return { results: [], error: "API key not configured" };
  }

  try {
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`;
    const response = await fetch(url, {
      headers: {
        "Accept": "application/json",
        "X-Subscription-Token": apiKey,
      },
    });

    if (!response.ok) {
      throw new Error(`Brave API error: ${response.status}`);
    }

    const data = await response.json();
    const results = (data.web?.results || []).slice(0, 5).map(result => ({
      title: result.title,
      description: result.description,
      url: result.url,
    }));

    return { results, error: null };
  } catch (error) {
    console.error("Search error:", error.message);
    return { results: [], error: error.message };
  }
}

// Check if query needs web search using LLM
async function needsSearch(query, conversationHistory, model) {
  try {
    const messages = [
      {
        role: "system",
        content: `You are a classifier. Determine if the user's question requires current/real-time information from the internet.
Reply ONLY with "YES" or "NO".

YES if the query asks about:
- Current events, news, weather
- Latest versions, prices, stock data
- Real-time information
- Specific facts that may have changed recently
- "Search for..." or "look up..." requests

NO if the query asks about:
- General knowledge, concepts, explanations
- Math, coding, creative writing
- Personal opinions or advice
- Historical facts (before 2024)
- Conversational responses`
      },
      { role: "user", content: query }
    ];

    const completion = await openai.chat.completions.create({
      model: model,
      messages: messages,
      temperature: 0.1,
      max_tokens: 10,
    });

    const answer = completion.choices[0].message.content.trim().toUpperCase();
    return answer.includes("YES");
  } catch (error) {
    console.error("Error in search detection:", error.message);
    // Default to no search if detection fails
    return false;
  }
}

// Generate response with streaming
async function generateResponse(messages, res, model) {
  try {
    const stream = await openai.chat.completions.create({
      model: model,
      messages: messages,
      stream: true,
      temperature: 0.7,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || "";
      if (content) {
        res.write(`data: ${JSON.stringify({ type: "content", content, modelId: model })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ type: "done", modelId: model })}\n\n`);
  } catch (error) {
    console.error("Error generating response:", error.message);
    res.write(`data: ${JSON.stringify({ type: "error", error: error.message, modelId: model })}\n\n`);
  }

  // Don't end response here in swarm mode - let the calling function handle it
  if (!res.headersSent || !res.writableEnded) {
    // Only end if we're in single model mode
  }
}

// Main chat endpoint
app.post("/api/chat", async (req, res) => {
  const { message, conversationId, model, webSearchEnabled = true } = req.body;

  if (!message) {
    return res.status(400).json({ error: "Message is required" });
  }

  if (!model) {
    return res.status(400).json({ error: "Model is required" });
  }

  // Set up SSE (Server-Sent Events) for streaming
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  // Get or create conversation history
  const convId = conversationId || Date.now().toString();
  if (!conversations.has(convId)) {
    conversations.set(convId, []);
  }
  const history = conversations.get(convId);

  // Add user message to history
  history.push({ role: "user", content: message });

  try {
    let searchContext = "";
    let sources = [];

    // Only check for search if web search is enabled
    if (webSearchEnabled) {
      // Step 1: Check if search is needed
      res.write(`data: ${JSON.stringify({ type: "status", status: "Analyzing query..." })}\n\n`);
      const shouldSearch = await needsSearch(message, history, model);

      if (shouldSearch) {
        // Step 2: Perform search
        res.write(`data: ${JSON.stringify({ type: "status", status: "Searching the web..." })}\n\n`);
        const { results, error } = await searchBrave(message);

        if (error) {
          res.write(`data: ${JSON.stringify({ type: "warning", message: `Search failed: ${error}` })}\n\n`);
        } else if (results.length > 0) {
          sources = results;
          searchContext = "\n\nHere are search results from the web (retrieved " + new Date().toISOString().split('T')[0] + "):\n\n" +
            results.map((r, i) => `[${i + 1}] ${r.title}\n${r.description}\nSource: ${r.url}`).join("\n\n");

          res.write(`data: ${JSON.stringify({ type: "sources", sources })}\n\n`);
          // Clear the "Searching" status
          res.write(`data: ${JSON.stringify({ type: "status", status: "" })}\n\n`);
        } else {
          res.write(`data: ${JSON.stringify({ type: "warning", message: "No search results found" })}\n\n`);
        }
      }
    }

    // Step 3: Generate response
    res.write(`data: ${JSON.stringify({ type: "status", status: "Generating response..." })}\n\n`);

    const systemMessage = {
      role: "system",
      content: "You are a helpful AI assistant."
    };

    const messages = [
      systemMessage,
      ...history.slice(-10),
    ];

    if (searchContext) {
      messages[messages.length - 1] = {
        role: "user",
        content: message + searchContext + "\n\nPlease use the search results above when answering and cite sources with [1], [2], etc."
      };
    }

    await generateResponse(messages, res, model);
    res.end();

    // Note: We don't add assistant response to history here since it's streamed
    // In a production app, you'd collect the streamed response and add it to history

  } catch (error) {
    console.error("Chat error:", error);
    res.write(`data: ${JSON.stringify({ type: "error", error: error.message })}\n\n`);
    res.end();
  }
});

// Clear conversation history
app.post("/api/clear", (req, res) => {
  const { conversationId } = req.body;
  if (conversationId && conversations.has(conversationId)) {
    conversations.delete(conversationId);
  }
  res.json({ success: true });
});

// Get available models
app.get("/api/models", async (req, res) => {
  try {
    const modelsList = await openai.models.list();
    const models = modelsList.data
      // Filter out embedding models
      .filter(model => !model.id.toLowerCase().includes('embed'))
      .map(model => ({
        id: model.id,
        name: model.id.split('/').pop() || model.id, // Extract friendly name
      }));
    res.json({ models });
  } catch (error) {
    res.status(500).json({ error: error.message, models: [] });
  }
});

// Health check
app.get("/api/health", async (req, res) => {
  try {
    // Try to connect to LM Studio
    const modelsList = await openai.models.list();
    const models = modelsList.data
      // Filter out embedding models
      .filter(model => !model.id.toLowerCase().includes('embed'))
      .map(model => ({
        id: model.id,
        name: model.id.split('/').pop() || model.id,
      }));
    res.json({
      status: "ok",
      lmStudioConnected: true,
      braveApiConfigured: !!process.env.BRAVE_API_KEY,
      models: models
    });
  } catch (error) {
    res.json({
      status: "error",
      lmStudioConnected: false,
      braveApiConfigured: !!process.env.BRAVE_API_KEY,
      error: error.message,
      models: []
    });
  }
});

app.listen(PORT, () => {
  console.log(`\n🚀 Server running on http://localhost:${PORT}`);
  console.log(`📝 LM Studio URL: ${process.env.LM_STUDIO_URL || "http://localhost:1234/v1"}`);
  console.log(`🔍 Brave Search: ${process.env.BRAVE_API_KEY ? "Configured ✅" : "Not configured ⚠️"}`);
  console.log(`\n💡 Open http://localhost:${PORT} in your browser to start chatting!\n`);
});
