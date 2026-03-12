import fs from "fs"
import path from "path"

import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"

type MCPServerConfig = {
    command: string
    args?: string[]
    env?: Record<string, string>
    disabled?: boolean
}

type MCPConfig = {
    mcpServers: Record<string, MCPServerConfig>
}

type ToolMeta = {
    server: string
    description?: string
    inputSchema?: any
}

export class MCPClient {

    private clients = new Map<string, Client>()
    private adapters = new Map<string, any>()
    private tools = new Map<string, ToolMeta>()

    async initialize(configPath = "config/mcp.json") {

        const config: MCPConfig = JSON.parse(
            fs.readFileSync(path.resolve(configPath), "utf8")
        )

        for (const [serverName, server] of Object.entries(config.mcpServers)) {

            if (server.disabled) continue

            // Skip any legacy CLI adapter entries (playwright-cli-adapter)
            if (server.command === "playwright-cli-adapter") {
                console.log(`Skipping legacy CLI adapter entry: ${serverName}`)
                continue
            }

            console.log(`Starting MCP server: ${serverName}`)

            const transport = new StdioClientTransport({
                command: server.command,
                args: server.args ?? [],
                env: server.env
            })

            const client = new Client(
                { name: "agent-mcp-runtime", version: "1.0.0" },
                { capabilities: {} }
            )

            await client.connect(transport)

            this.clients.set(serverName, client)

            // Correct API
            const toolResult = await client.listTools()

            for (const tool of toolResult.tools) {
                this.tools.set(tool.name, {
                    server: serverName,
                    description: tool.description,
                    inputSchema: tool.inputSchema
                })
            }

            console.log(`Loaded tools from ${serverName}`)
        }
    }

    listTools(): string[] {
        return Array.from(this.tools.keys())
    }

    getToolMap() {
        return Array.from(this.tools.entries()).map(([name, meta]) => ({
            tool: name,
            server: meta.server
        }))
    }

    getLLMTools() {

        return Array.from(this.tools.entries()).map(([name, meta]) => ({
            type: "function",
            function: {
                name,
                description: meta.description ?? "",
                parameters: meta.inputSchema ?? {
                    type: "object",
                    properties: {}
                }
            }
        }))
    }

    getToolServer(toolName: string) {
        return this.tools.get(toolName)?.server
    }

    async callTool(toolName: string, args: any) {

        const meta = this.tools.get(toolName)

        if (!meta) {
            throw new Error(`Tool not found: ${toolName}`)
        }

        // Adapter route
        if (this.adapters.has(meta.server)) {
            const adapter = this.adapters.get(meta.server)
            return adapter.callTool({ name: toolName, arguments: args })
        }

        const client = this.clients.get(meta.server)

        if (!client) {
            throw new Error(`Server not connected: ${meta.server}`)
        }

        // Correct API
        return client.callTool({
            name: toolName,
            arguments: args
        })
    }
}
