import "dotenv/config"
import readline from "readline"
import OpenAI from "openai"

import { MCPClient } from "./mcp_client/MCPClient.js"

const openai = new OpenAI({
    apiKey: process.env.OPENROUTER_API_KEY,
    baseURL: "https://openrouter.ai/api/v1"
})

async function runAgent() {
    const mcp = new MCPClient()
    await mcp.initialize()

    console.log("\nMCP tools loaded:\n")
    console.table(mcp.getToolMap())

    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    })

    while (true) {

        const userInput: string = await new Promise(resolve =>
            rl.question("\nYou: ", resolve)
        )

        const tools = mcp.getLLMTools()

        const messages: any[] = [
            {
                role: "system",
                content:
                    `
                    You are an intelligent agent.

                    Rules:
                    1. If a user request can be solved using available tools, ALWAYS use tools.
                    2. Do not guess answers if a tool can provide better information.
                    3. Use conversation history to understand the user's intent.
                    4. If no tool is needed, answer directly.

                    Think carefully before responding.
                    `
            },
            {
                role: "user",
                content: userInput
            }
        ]

        while (true) {

            const completion = await openai.chat.completions.create({
                model: "arcee-ai/trinity-large-preview:free",
                messages,
                tools: tools as any
            })

            const message = completion.choices[0].message

            messages.push(message)

            // No tool call → final answer
            if (!message.tool_calls) {

                console.log("\nAssistant:\n", message.content)
                break
            }

            // Execute tools (message.tool_calls may have varying typings at runtime)
            for (const toolCall of (message.tool_calls as any[] || [])) {
                const fn = (toolCall as any).function ?? (toolCall as any).tool ?? null
                const toolName = fn?.name ?? (toolCall as any).name
                let args: any = {}
                try {
                    const argStr = fn?.arguments ?? (toolCall as any).arguments ?? "{}"
                    args = typeof argStr === "string" ? JSON.parse(argStr) : argStr
                } catch (e) {
                    args = {}
                }

                console.log(`\n🔧 Tool Call → ${toolName}`)
                console.log("Arguments:", args)

                const result = await mcp.callTool(toolName, args)

                console.log("\n📦 Tool Result:\n")
                console.dir(result, { depth: 5 })

                // Feed result back to LLM
                messages.push({
                    role: "tool",
                    tool_call_id: (toolCall as any).id,
                    content: JSON.stringify(result)
                })
            }
        }
    }
}

runAgent()