export interface MCPServerConfig {
    command: string
    args?: string[]
    env?: Record<string, string>
}

export interface MCPConfig {
    mcpServers: Record<string, MCPServerConfig>
}

export interface MCPToolMeta {
    server: string
    schema: any
}