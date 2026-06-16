#!/usr/bin/env node
"use strict";

// docforge-mcp — a tiny, zero-dependency MCP (Model Context Protocol) stdio server
// that exposes DocForge's document generation as an agent tool.
// Protocol: newline-delimited JSON-RPC 2.0 over stdin/stdout (MCP stdio transport).
// Logs go to stderr only — stdout is the protocol channel.

const fs = require("fs");
const path = require("path");
const readline = require("readline");

const DOCFORGE_URL =
  process.env.DOCFORGE_URL || "https://docforge-rryxbfcsxq-an.a.run.app";
const NAME = "docforge";
const VERSION = "0.1.0";

const TOOL = {
  name: "generate_document",
  title: "Generate a PDF document",
  description:
    "Generate a polished PDF document from structured JSON data and save it to disk. " +
    "Currently supports the 'invoice' template (quotes and reports coming). " +
    "Use this when a task needs a professional invoice/bill produced as a PDF file. " +
    "Returns the path to the saved PDF.",
  inputSchema: {
    type: "object",
    properties: {
      template: {
        type: "string",
        enum: ["invoice"],
        description: "Document type to generate.",
      },
      data: {
        type: "object",
        description:
          "Document data. For 'invoice': number, date, due_date, currency (USD/EUR/GBP/JPY), " +
          "from {name, address?, email?}, to {name, address?, email?}, " +
          "items [{description, quantity, unit_price}], tax_rate (e.g. 0.1), notes.",
      },
      output_path: {
        type: "string",
        description: "Where to write the PDF. Defaults to ./document.pdf",
      },
    },
    required: ["template", "data"],
  },
};

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}
function result(id, res) {
  send({ jsonrpc: "2.0", id, result: res });
}
function error(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

async function callGenerate(args) {
  const key = process.env.DOCFORGE_KEY;
  if (!key) {
    return {
      content: [
        {
          type: "text",
          text: "DOCFORGE_KEY is not set. Get a free key at " + DOCFORGE_URL,
        },
      ],
      isError: true,
    };
  }
  let r;
  try {
    r = await fetch(DOCFORGE_URL + "/v1/documents", {
      method: "POST",
      headers: { "x-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ template: args.template, data: args.data }),
    });
  } catch (e) {
    return {
      content: [
        {
          type: "text",
          text: "Network error calling DocForge: " + String(e.message || e),
        },
      ],
      isError: true,
    };
  }
  if (!r.ok) {
    let detail;
    try {
      detail = (await r.json()).error;
    } catch (e) {
      detail = r.statusText;
    }
    return {
      content: [
        { type: "text", text: `DocForge error (${r.status}): ${detail}` },
      ],
      isError: true,
    };
  }
  const buf = Buffer.from(await r.arrayBuffer());
  // Sandbox the output path to the current working directory — never let an
  // agent-supplied path overwrite arbitrary files on the host.
  const cwd = process.cwd();
  const out = path.resolve(cwd, args.output_path || "document.pdf");
  if (out !== cwd && !out.startsWith(cwd + path.sep)) {
    return {
      content: [{ type: "text", text: "output_path must be inside the current working directory (no absolute paths or ..)." }],
      isError: true,
    };
  }
  try {
    fs.writeFileSync(out, buf);
  } catch (e) {
    return {
      content: [
        {
          type: "text",
          text: "Could not write file: " + String(e.message || e),
        },
      ],
      isError: true,
    };
  }
  return {
    content: [
      {
        type: "text",
        text: `Saved ${args.template} PDF to ${out} (${buf.length} bytes).`,
      },
    ],
  };
}

async function handle(msg) {
  const { id, method, params } = msg;
  // Notifications (no id) — never reply.
  if (id === undefined || id === null) return;

  switch (method) {
    case "initialize":
      return result(id, {
        protocolVersion: (params && params.protocolVersion) || "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: NAME, version: VERSION },
      });
    case "ping":
      return result(id, {});
    case "tools/list":
      return result(id, { tools: [TOOL] });
    case "tools/call": {
      const name = params && params.name;
      if (name !== TOOL.name) return error(id, -32602, `Unknown tool: ${name}`);
      const res = await callGenerate((params && params.arguments) || {});
      return result(id, res);
    }
    default:
      return error(id, -32601, `Method not found: ${method}`);
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const s = line.trim();
  if (!s) return;
  let msg;
  try {
    msg = JSON.parse(s);
  } catch (e) {
    return;
  } // ignore non-JSON lines
  Promise.resolve(handle(msg)).catch((e) => {
    if (msg && msg.id != null)
      error(msg.id, -32603, "Internal error: " + String(e.message || e));
  });
});
process.stdin.on("end", () => process.exit(0));
