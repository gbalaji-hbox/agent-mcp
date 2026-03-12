import { MCPClient } from "./mcp_client/MCPClient.js"

async function main() {

    const mcp = new MCPClient()

    await mcp.initialize()

    console.log("\nTool → Server mapping:\n")

    console.table(mcp.getToolMap())

}

main()