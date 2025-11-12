# 🤖 Local LLM Chatbot with Swarm Mode

<div align="center">

**A powerful, privacy-focused chatbot that runs entirely on your machine**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/node-%3E%3D16.0.0-brightgreen)](https://nodejs.org/)
[![LM Studio](https://img.shields.io/badge/LM%20Studio-Compatible-orange)](https://lmstudio.ai/)

[Features](#-features) • [Demo](#-demo) • [Installation](#-installation) • [Usage](#-usage) • [Swarm Mode](#-swarm-mode)

</div>

---

## ✨ Features

### 🎯 Core Features
- **100% Local** - All processing happens on your machine. No data sent to external servers (except optional web search)
- **Multi-Model Support** - Load and switch between any models from LM Studio
- **Real-time Streaming** - See responses generate word-by-word
- **Smart Web Search** - Auto-detects when to search the web for current information
- **Source Citations** - Every web search result includes clickable source links
- **Conversation Memory** - Maintains context throughout your chat session

### 🐝 Swarm Mode (UNIQUE!)
- **Multi-Model Responses** - Query multiple AI models simultaneously
- **Color-Coded Chat** - Each model gets a unique color for easy identification
- **Group Chat Interface** - Models respond together like a conversation
- **Flexible Selection** - Choose which models participate in the swarm
- **Consensus Building** - Compare different perspectives on the same question

### 🎨 User Interface
- **Modern React UI** - Clean, responsive design with Tailwind CSS
- **Dark/Light Themes** - (Customizable via Tailwind)
- **Model Selector** - Easy dropdown to switch between loaded models
- **Connection Status** - Real-time indicator for LM Studio connection
- **Mobile Responsive** - Works great on any device

---

## 🎬 Demo

### Single Model Mode
Ask questions and get intelligent responses powered by your local LLM:

```
You: What is quantum computing?
Bot: Quantum computing is a type of computing that uses quantum-mechanical
     phenomena...
```

### Swarm Mode
Get multiple perspectives at once:

```
You: What's the best programming language for beginners?

🔵 Qwen-3: I'd recommend Python because of its readability...

🟣 Qwen-2.5: JavaScript is great for beginners since you can see results immediately...

🟢 Llama-3: Consider starting with Python for its extensive libraries...
```

### Web Search
Automatic web search for current information:

```
You: What's the weather in Tokyo today?
🔍 Searching the web...

Bot: According to current weather data [1], Tokyo is experiencing...

Sources:
[1] Weather.com - Tokyo Weather Forecast
[2] Japan Meteorological Agency - Current Conditions
```

---

## 🚀 Installation

### Prerequisites

1. **Node.js** (v16 or higher)
   ```bash
   node --version  # Should be 16.0.0 or higher
   ```

2. **LM Studio** - [Download here](https://lmstudio.ai/)
   - Install LM Studio
   - Download at least one model (recommended: Phi-3, Qwen, or Llama)

3. **Brave Search API Key** (Optional, for web search)
   - Free tier: [brave.com/search/api](https://brave.com/search/api/)
   - 2,000 queries/month for free

### Setup Steps

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/local-llm-chatbot.git
   cd local-llm-chatbot
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment**
   ```bash
   cp .env.example .env
   ```

   Edit `.env` and add your Brave API key (optional):
   ```env
   BRAVE_API_KEY=your_brave_api_key_here
   ```

4. **Set up LM Studio**
   - Open LM Studio
   - Go to "Discover" and download a model
   - Load the model in the "Chat" tab
   - Go to "Local Server" → Click "Start Server"
   - Verify it's running on port 1234

5. **Test the connection**
   ```bash
   npm run test:lm
   ```

   You should see:
   ```
   ✅ LM Studio is working correctly!
   ```

6. **Start the application**
   ```bash
   npm run dev
   ```

7. **Open in browser**
   ```
   http://localhost:5173
   ```

---

## 📖 Usage

### Basic Chat

1. Select a model from the dropdown
2. Type your question
3. Press Send or hit Enter
4. Watch the response stream in real-time

### Enabling Web Search

The chatbot automatically searches the web when you ask about:
- Current events, news, weather
- Latest versions, prices, stock data
- Real-time information
- Recent facts

Example queries:
- "What's the latest iPhone model?"
- "Current price of Bitcoin"
- "Weather in Paris today"

### 🐝 Swarm Mode

**Activate Swarm Mode:**
1. Click the "🐝 Swarm ON" button in the header
2. Select which models you want to participate
3. Ask your question
4. All selected models will respond with unique colors

**Use Cases for Swarm Mode:**
- **Compare perspectives** - See how different models approach the same problem
- **Fact-checking** - Cross-reference information across models
- **Creative brainstorming** - Get diverse ideas from multiple AI personalities
- **Code review** - Multiple models can spot different issues
- **Learning** - See how different models explain concepts

---

## 🛠️ Configuration

### Adding Custom Fonts

1. Add font files to `public/fonts/`
2. Update `src/index.css`:
   ```css
   @font-face {
     font-family: 'YourFont';
     src: url('/fonts/YourFont.woff2') format('woff2');
   }
   body {
     font-family: 'YourFont', sans-serif;
   }
   ```

### Changing Models

Simply load different models in LM Studio and they'll appear in the dropdown automatically!

### Adjusting Temperature

Edit `server.js` line 109:
```javascript
temperature: 0.3, // Lower = more focused, Higher = more creative
```

---

## 📁 Project Structure

```
localLLM/
├── src/
│   ├── App.jsx              # Main React component with Swarm Mode
│   ├── main.jsx             # React entry point
│   └── index.css            # Tailwind styles
├── public/                  # Static assets
├── server.js                # Express backend with multi-model support
├── test-lmstudio.js         # LM Studio connection tester
├── .env.example             # Environment variables template
├── vite.config.js           # Vite configuration
├── tailwind.config.js       # Tailwind CSS configuration
└── package.json             # Dependencies and scripts
```

---

## 🎯 API Endpoints

### `POST /api/chat`
Send a message and receive streaming response

**Request:**
```json
{
  "message": "Your question",
  "conversationId": "unique-id",
  "model": "qwen/qwen3-vl-4b",
  "swarmMode": false,
  "models": ["model1", "model2"]
}
```

**Response:** Server-Sent Events (SSE)
```
data: {"type":"status","status":"Analyzing query..."}
data: {"type":"content","content":"Response text...","modelId":"model-name"}
data: {"type":"sources","sources":[...]}
data: {"type":"done"}
```

### `GET /api/models`
Get list of available models from LM Studio

**Response:**
```json
{
  "models": [
    {"id": "qwen/qwen3-vl-4b", "name": "qwen3-vl-4b"},
    {"id": "qwen2.5-3b-instruct", "name": "qwen2.5-3b-instruct"}
  ]
}
```

### `GET /api/health`
Check server and LM Studio connection status

### `POST /api/clear`
Clear conversation history

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 🐛 Troubleshooting

### LM Studio won't connect
- Ensure LM Studio is running
- Check that Local Server is started (port 1234)
- Load a model in LM Studio
- Run `npm run test:lm` to diagnose

### Models not appearing
- Make sure models are loaded in LM Studio (not just downloaded)
- Restart the dev server
- Check browser console for errors

### Web search not working
- Verify `BRAVE_API_KEY` in `.env`
- Check free tier limits (2000 queries/month)
- Web search is optional - chatbot works without it

### Slow responses
- Try smaller models (Phi-3, Qwen-2.5-3B)
- Close other applications
- Check CPU/GPU usage
- Reduce context length in LM Studio settings

---

## 📝 Scripts

```bash
npm run dev          # Start both backend and frontend
npm run dev:server   # Start backend only
npm run dev:client   # Start frontend only
npm run test:lm      # Test LM Studio connection
npm run build        # Build for production
```

---

## 🔒 Privacy & Security

- **100% Local Processing** - Your conversations never leave your machine
- **No External APIs** - Except optional Brave Search (can be disabled)
- **No Data Collection** - We don't collect, store, or transmit your data
- **Open Source** - Full transparency, inspect the code yourself

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- [LM Studio](https://lmstudio.ai/) - For making local LLMs accessible
- [Brave Search](https://brave.com/search/api/) - For the free search API
- [React](https://react.dev/) - UI framework
- [Tailwind CSS](https://tailwindcss.com/) - Styling
- [Vite](https://vitejs.dev/) - Build tool
- [Express](https://expressjs.com/) - Backend framework

---

## 🌟 Star History

If you find this project useful, please consider giving it a star!

---

<div align="center">

**Built with ❤️ for the local AI community**

[Report Bug](https://github.com/yourusername/local-llm-chatbot/issues) • [Request Feature](https://github.com/yourusername/local-llm-chatbot/issues)

</div>
