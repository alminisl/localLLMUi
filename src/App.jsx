import { useState, useRef, useEffect } from 'react'

function App() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [connectionStatus, setConnectionStatus] = useState(null)
  const [availableModels, setAvailableModels] = useState([])
  const [selectedModel, setSelectedModel] = useState(() => {
    // Load from localStorage on mount
    return localStorage.getItem('selectedModel') || ''
  })
  const [webSearchEnabled, setWebSearchEnabled] = useState(() => {
    // Load from localStorage on mount, default to true
    const saved = localStorage.getItem('webSearchEnabled')
    return saved !== null ? saved === 'true' : true
  })
  const messagesEndRef = useRef(null)
  const conversationId = useRef(Date.now().toString())

  // Auto-scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  // Check connection on mount
  useEffect(() => {
    checkConnection()
  }, [])

  // Save selected model to localStorage
  useEffect(() => {
    if (selectedModel) {
      localStorage.setItem('selectedModel', selectedModel)
    }
  }, [selectedModel])

  // Save web search setting to localStorage
  useEffect(() => {
    localStorage.setItem('webSearchEnabled', webSearchEnabled.toString())
  }, [webSearchEnabled])

  const checkConnection = async () => {
    try {
      const response = await fetch('/api/health')
      const data = await response.json()
      setConnectionStatus(data)

      // Set available models and select the first one by default
      if (data.models && data.models.length > 0) {
        setAvailableModels(data.models)
        if (!selectedModel) {
          setSelectedModel(data.models[0].id)
        }
      }
    } catch (error) {
      console.error('Connection check failed:', error)
    }
  }

  const sendMessage = async () => {
    if (!input.trim() || isLoading || !selectedModel) return

    const userMessage = input.trim()
    setInput('')
    setIsLoading(true)
    setStatus('Thinking...')

    // Add user message
    setMessages(prev => [...prev, { role: 'user', content: userMessage }])

    // Add placeholder for assistant response
    const assistantMessageIndex = messages.length + 1
    setMessages(prev => [...prev, { role: 'assistant', content: '', sources: [], isStreaming: true }])

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage,
          conversationId: conversationId.current,
          model: selectedModel,
          webSearchEnabled: webSearchEnabled
        })
      })

      const reader = response.body.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value)
        const lines = chunk.split('\n')

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6))

              if (data.type === 'status') {
                setStatus(data.status)
              } else if (data.type === 'sources') {
                setMessages(prev => {
                  const newMessages = [...prev]
                  newMessages[assistantMessageIndex] = {
                    ...newMessages[assistantMessageIndex],
                    sources: data.sources
                  }
                  return newMessages
                })
              } else if (data.type === 'content') {
                setMessages(prev => {
                  const newMessages = [...prev]
                  newMessages[assistantMessageIndex] = {
                    ...newMessages[assistantMessageIndex],
                    content: newMessages[assistantMessageIndex].content + data.content
                  }
                  return newMessages
                })
              } else if (data.type === 'done') {
                setMessages(prev => {
                  const newMessages = [...prev]
                  newMessages[assistantMessageIndex] = {
                    ...newMessages[assistantMessageIndex],
                    isStreaming: false
                  }
                  return newMessages
                })
                setIsLoading(false)
                setStatus('')
              } else if (data.type === 'error') {
                setStatus(`Error: ${data.error}`)
                setIsLoading(false)
              }
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }
      }
    } catch (error) {
      setStatus(`Error: ${error.message}`)
      setIsLoading(false)
      setMessages(prev => prev.slice(0, -1)) // Remove placeholder
    }
  }

  const clearChat = async () => {
    if (confirm('Clear chat history?')) {
      await fetch('/api/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: conversationId.current })
      })
      setMessages([])
      conversationId.current = Date.now().toString()
    }
  }

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h1 className="text-2xl font-bold text-gray-800">Local LLM Chat</h1>
              <p className="text-sm text-gray-500 mt-1">Powered by LM Studio with web search</p>
            </div>
            <div className="flex items-center gap-3">
              {/* Connection Status */}
              {connectionStatus && (
                <div className="flex items-center gap-2 text-xs">
                  <div className={`w-2 h-2 rounded-full ${
                    connectionStatus.lmStudioConnected ? 'bg-green-500' : 'bg-red-500'
                  }`}></div>
                  <span className="text-gray-600">
                    {connectionStatus.lmStudioConnected ? 'Connected' : 'Offline'}
                  </span>
                </div>
              )}
              {/* Web Search Toggle */}
              <button
                onClick={() => setWebSearchEnabled(!webSearchEnabled)}
                className={`px-4 py-2 text-sm rounded-lg transition-colors ${
                  webSearchEnabled
                    ? 'bg-green-600 text-white hover:bg-green-700'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
                disabled={isLoading}
              >
                {webSearchEnabled ? '🔍 Search: ON' : 'Search: OFF'}
              </button>
              <button
                onClick={clearChat}
                className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                Clear Chat
              </button>
            </div>
          </div>

          {/* Model Selection */}
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700">Model:</label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={isLoading}
            >
              {availableModels.map(model => (
                <option key={model.id} value={model.id}>{model.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {messages.length === 0 && (
            <div className="text-center text-gray-500 mt-12">
              <p className="text-lg">Welcome! Ask me anything.</p>
              <p className="text-sm mt-2">I can search the web for current information.</p>
            </div>
          )}

          {messages.map((msg, index) => (
            <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-3xl px-4 py-3 rounded-lg ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white'
                  : 'bg-white shadow-sm border border-gray-200'
              }`}>
                <div className="whitespace-pre-wrap break-words">
                  {msg.content}
                  {msg.isStreaming && <span className="inline-block w-2 h-4 ml-1 bg-gray-400 animate-pulse"></span>}
                </div>

                {/* Sources */}
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <p className="text-xs font-semibold text-gray-500 mb-2">Sources:</p>
                    <div className="space-y-1">
                      {msg.sources.map((source, i) => (
                        <a
                          key={i}
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-xs text-blue-600 hover:underline"
                        >
                          [{i + 1}] {source.title}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Status */}
      {status && (
        <div className="px-4 py-2 text-center text-sm text-gray-600 bg-gray-50">
          {status}
        </div>
      )}

      {/* Input */}
      <div className="bg-white border-t border-gray-200 px-4 py-4">
        <div className="max-w-4xl mx-auto flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
            placeholder="Type your message..."
            className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={isLoading || !selectedModel}
          />
          <button
            onClick={sendMessage}
            disabled={isLoading || !input.trim() || !selectedModel}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  )
}

export default App
