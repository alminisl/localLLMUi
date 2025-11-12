import { useState, useRef, useEffect } from 'react'

// Color palette for different models in swarm mode
const MODEL_COLORS = [
  { bg: 'bg-blue-100', border: 'border-blue-500', text: 'text-blue-900', badge: 'bg-blue-500' },
  { bg: 'bg-purple-100', border: 'border-purple-500', text: 'text-purple-900', badge: 'bg-purple-500' },
  { bg: 'bg-green-100', border: 'border-green-500', text: 'text-green-900', badge: 'bg-green-500' },
  { bg: 'bg-orange-100', border: 'border-orange-500', text: 'text-orange-900', badge: 'bg-orange-500' },
  { bg: 'bg-pink-100', border: 'border-pink-500', text: 'text-pink-900', badge: 'bg-pink-500' },
]

function App() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [connectionStatus, setConnectionStatus] = useState(null)
  const [availableModels, setAvailableModels] = useState([])
  const [selectedModel, setSelectedModel] = useState('')
  const [swarmMode, setSwarmMode] = useState(false)
  const [selectedSwarmModels, setSelectedSwarmModels] = useState([])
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
        // Default swarm: select all models
        setSelectedSwarmModels(data.models.map(m => m.id))
      }
    } catch (error) {
      setConnectionStatus({ status: 'error', error: error.message })
    }
  }

  const toggleSwarmModel = (modelId) => {
    setSelectedSwarmModels(prev => {
      if (prev.includes(modelId)) {
        return prev.filter(id => id !== modelId)
      } else {
        return [...prev, modelId]
      }
    })
  }

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!input.trim() || isLoading) return

    if (swarmMode && selectedSwarmModels.length === 0) {
      alert('Please select at least one model for swarm mode')
      return
    }

    if (!swarmMode && !selectedModel) {
      alert('Please select a model')
      return
    }

    const userMessage = input.trim()
    setInput('')
    setMessages(prev => [...prev, { role: 'user', content: userMessage }])
    setIsLoading(true)
    setStatus('')

    // Create placeholder for assistant response(s)
    const assistantMessageIndex = messages.length + 1
    if (swarmMode) {
      // Create one message with multiple model responses
      setMessages(prev => [...prev, {
        role: 'swarm',
        modelResponses: {},  // Will be filled as models respond
        sources: [],
        isStreaming: true
      }])
    } else {
      setMessages(prev => [...prev, { role: 'assistant', content: '', sources: [], isStreaming: true }])
    }

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage,
          conversationId: conversationId.current,
          model: selectedModel,
          models: selectedSwarmModels,
          swarmMode: swarmMode
        })
      })

      const reader = response.body.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value)
        const lines = chunk.split('\\n')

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
              } else if (data.type === 'model_start') {
                // Initialize model response
                setMessages(prev => {
                  const newMessages = [...prev]
                  const msg = newMessages[assistantMessageIndex]
                  if (!msg.modelResponses) msg.modelResponses = {}
                  msg.modelResponses[data.modelId] = ''
                  return newMessages
                })
              } else if (data.type === 'content') {
                if (swarmMode && data.modelId) {
                  // Swarm mode: append to specific model's response
                  setMessages(prev => {
                    const newMessages = [...prev]
                    const msg = newMessages[assistantMessageIndex]
                    if (!msg.modelResponses) msg.modelResponses = {}
                    msg.modelResponses[data.modelId] = (msg.modelResponses[data.modelId] || '') + data.content
                    return newMessages
                  })
                } else {
                  // Single mode: append to content
                  setMessages(prev => {
                    const newMessages = [...prev]
                    newMessages[assistantMessageIndex] = {
                      ...newMessages[assistantMessageIndex],
                      content: newMessages[assistantMessageIndex].content + data.content
                    }
                    return newMessages
                  })
                }
              } else if (data.type === 'warning') {
                setStatus(data.message)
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

  const getModelColor = (modelId) => {
    const index = selectedSwarmModels.indexOf(modelId)
    return MODEL_COLORS[index % MODEL_COLORS.length]
  }

  const getModelShortName = (modelId) => {
    return modelId.split('/').pop() || modelId
  }

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h1 className="text-2xl font-bold text-gray-800">Local LLM Chat</h1>
              <p className="text-sm text-gray-500 mt-1">
                {swarmMode ? '🐝 Swarm Mode Active' : 'Powered by LM Studio with web search'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {/* Swarm Mode Toggle */}
              <button
                onClick={() => setSwarmMode(!swarmMode)}
                disabled={isLoading}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  swarmMode
                    ? 'bg-purple-600 text-white hover:bg-purple-700'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                } disabled:opacity-50`}
              >
                {swarmMode ? '🐝 Swarm ON' : 'Single Model'}
              </button>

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
              <button
                onClick={clearChat}
                className="px-4 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                Clear Chat
              </button>
            </div>
          </div>

          {/* Model Selection */}
          <div className="flex items-center gap-3 flex-wrap">
            {!swarmMode ? (
              // Single Model Selector
              availableModels.length > 0 && (
                <div className="flex items-center gap-2">
                  <label htmlFor="model-select" className="text-xs text-gray-600 font-medium">
                    Model:
                  </label>
                  <select
                    id="model-select"
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    disabled={isLoading}
                    className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 bg-white"
                  >
                    {availableModels.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name}
                      </option>
                    ))}
                  </select>
                </div>
              )
            ) : (
              // Swarm Model Selector
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-gray-600 font-medium">Swarm Models:</span>
                {availableModels.map((model, idx) => {
                  const isSelected = selectedSwarmModels.includes(model.id)
                  const color = MODEL_COLORS[idx % MODEL_COLORS.length]
                  return (
                    <button
                      key={model.id}
                      onClick={() => toggleSwarmModel(model.id)}
                      disabled={isLoading}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border-2 transition-all ${
                        isSelected
                          ? `${color.bg} ${color.border} ${color.text}`
                          : 'bg-gray-50 border-gray-300 text-gray-600 hover:bg-gray-100'
                      } disabled:opacity-50`}
                    >
                      {model.name}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
          {messages.length === 0 && (
            <div className="text-center text-gray-500 mt-20">
              <div className="text-6xl mb-4">{swarmMode ? '🐝' : '💬'}</div>
              <h2 className="text-xl font-semibold mb-2">
                {swarmMode ? 'Swarm Mode Ready' : 'Start a conversation'}
              </h2>
              <p className="text-sm">
                {swarmMode
                  ? 'All selected models will respond together!'
                  : 'Ask anything - I can search the web for current information!'}
              </p>
            </div>
          )}

          {messages.map((message, index) => (
            <div key={index}>
              {message.role === 'user' ? (
                <div className="flex justify-end">
                  <div className="max-w-3xl ml-12">
                    <div className="rounded-2xl px-5 py-3 bg-blue-600 text-white">
                      <div className="whitespace-pre-wrap break-words">{message.content}</div>
                    </div>
                  </div>
                </div>
              ) : message.role === 'swarm' ? (
                // Swarm Mode: Multiple model responses
                <div className="space-y-3">
                  {Object.entries(message.modelResponses || {}).map(([modelId, content]) => {
                    const color = getModelColor(modelId)
                    return (
                      <div key={modelId} className="flex justify-start">
                        <div className="max-w-3xl mr-12">
                          <div className={`rounded-2xl px-5 py-3 border-2 ${color.bg} ${color.border}`}>
                            <div className="flex items-center gap-2 mb-2">
                              <span className={`px-2 py-0.5 text-xs font-bold rounded ${color.badge} text-white`}>
                                {getModelShortName(modelId)}
                              </span>
                            </div>
                            <div className={`whitespace-pre-wrap break-words ${color.text}`}>
                              {content}
                              {message.isStreaming && (
                                <span className="inline-block w-2 h-4 ml-1 bg-gray-400 animate-pulse"></span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}

                  {/* Sources (shown once for all models) */}
                  {message.sources && message.sources.length > 0 && (
                    <div className="ml-4 space-y-2">
                      <p className="text-xs text-gray-500 font-semibold">Sources:</p>
                      {message.sources.map((source, idx) => (
                        <a
                          key={idx}
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block p-3 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors"
                        >
                          <div className="flex items-start gap-2">
                            <span className="text-xs font-bold text-blue-600 mt-0.5">[{idx + 1}]</span>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">{source.title}</p>
                              <p className="text-xs text-gray-600 line-clamp-2 mt-1">{source.description}</p>
                              <p className="text-xs text-blue-600 truncate mt-1">{source.url}</p>
                            </div>
                          </div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                // Single Model Response
                <div className="flex justify-start">
                  <div className="max-w-3xl mr-12">
                    <div className="rounded-2xl px-5 py-3 bg-white text-gray-800 shadow-sm border border-gray-200">
                      <div className="whitespace-pre-wrap break-words">
                        {message.content}
                        {message.isStreaming && (
                          <span className="inline-block w-2 h-4 ml-1 bg-gray-400 animate-pulse"></span>
                        )}
                      </div>
                    </div>

                    {/* Sources */}
                    {message.sources && message.sources.length > 0 && (
                      <div className="mt-3 space-y-2">
                        <p className="text-xs text-gray-500 font-semibold">Sources:</p>
                        {message.sources.map((source, idx) => (
                          <a
                            key={idx}
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block p-3 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors"
                          >
                            <div className="flex items-start gap-2">
                              <span className="text-xs font-bold text-blue-600 mt-0.5">[{idx + 1}]</span>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-800 truncate">{source.title}</p>
                                <p className="text-xs text-gray-600 line-clamp-2 mt-1">{source.description}</p>
                                <p className="text-xs text-blue-600 truncate mt-1">{source.url}</p>
                              </div>
                            </div>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Status Message */}
          {status && (
            <div className="text-center text-sm text-gray-500 italic">
              {status}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input */}
      <div className="bg-white border-t border-gray-200 shadow-lg">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <form onSubmit={sendMessage} className="flex gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={swarmMode ? "Ask the swarm..." : "Ask anything..."}
              disabled={isLoading || (!swarmMode && !selectedModel) || (swarmMode && selectedSwarmModels.length === 0)}
              className="flex-1 px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim() || (!swarmMode && !selectedModel) || (swarmMode && selectedSwarmModels.length === 0)}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Sending...' : 'Send'}
            </button>
          </form>

          {!connectionStatus?.lmStudioConnected && (
            <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-800">
                ⚠️ LM Studio is not connected. Please make sure LM Studio is running on port 1234.
              </p>
            </div>
          )}

          {connectionStatus?.lmStudioConnected && availableModels.length === 0 && (
            <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-sm text-yellow-800">
                ⚠️ No models loaded in LM Studio. Please load a model first.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default App
