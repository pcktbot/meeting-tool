import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { openDb } from "./db.ts";
import { createServer } from "./server.ts";

const server = createServer(openDb());
await server.connect(new StdioServerTransport());
