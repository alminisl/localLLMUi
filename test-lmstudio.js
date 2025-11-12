const OpenAI = require("openai");
require("dotenv").config();

const LM_STUDIO_URL = process.env.LM_STUDIO_URL || "http://localhost:1234/v1";

async function testLMStudio() {
  console.log("\n🧪 Testing LM Studio Connection...\n");
  console.log(`📍 Connecting to: ${LM_STUDIO_URL}`);

  const openai = new OpenAI({
    baseURL: LM_STUDIO_URL,
    apiKey: "lmstudio",
  });

  try {
    // Test 1: List models
    console.log("\n1️⃣  Checking available models...");
    const models = await openai.models.list();

    if (models.data && models.data.length > 0) {
      console.log("✅ Models found:");
      models.data.forEach(model => {
        console.log(`   - ${model.id}`);
      });
    } else {
      console.log("⚠️  No models loaded in LM Studio");
      console.log("   Please load a model in LM Studio first!");
      return;
    }

    // Test 2: Simple completion
    console.log("\n2️⃣  Testing chat completion...");
    const completion = await openai.chat.completions.create({
      model: models.data[0].id,
      messages: [
        { role: "system", content: "You are a helpful assistant." },
        { role: "user", content: "Say 'Hello! I am working!' in one sentence." }
      ],
      temperature: 0.7,
      max_tokens: 50,
    });

    const response = completion.choices[0].message.content;
    console.log("✅ Response received:");
    console.log(`   "${response}"`);

    console.log("\n✅ LM Studio is working correctly!");
    console.log("\n📝 Configuration:");
    console.log(`   - URL: ${LM_STUDIO_URL}`);
    console.log(`   - Model: ${models.data[0].id}`);
    console.log("\nYou're all set! Run 'npm run dev' to start the chatbot.\n");

  } catch (error) {
    console.log("\n❌ Connection failed!");

    if (error.code === 'ECONNREFUSED') {
      console.log("\n🔍 Troubleshooting:");
      console.log("   1. Make sure LM Studio is running");
      console.log("   2. Go to LM Studio → Local Server");
      console.log("   3. Click 'Start Server'");
      console.log("   4. Verify it's running on port 1234");
      console.log("   5. Load a model (e.g., Phi-3, Llama, Mistral)");
    } else {
      console.log(`\nError: ${error.message}`);
    }

    console.log("\n");
  }
}

testLMStudio();
