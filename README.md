# pdfsmith-mcp

An [MCP](https://modelcontextprotocol.io) server that lets AI agents generate polished **PDF documents** (invoices today; quotes and reports coming) from structured JSON — via [PDFSmith](https://pdfsmith-rryxbfcsxq-an.a.run.app).

Zero dependencies. One tool: `generate_document`.

## Setup

Get a free PDFSmith API key (100 documents/month, no card) at **https://pdfsmith-rryxbfcsxq-an.a.run.app** — click "Get free key".

Add to your MCP client config (Claude Desktop, etc.):

```json
{
  "mcpServers": {
    "pdfsmith": {
      "command": "npx",
      "args": ["github:junju523/pdfsmith-mcp"],
      "env": { "PDFSMITH_KEY": "df_live_..." }
    }
  }
}
```

(Once published to npm, `"args": ["pdfsmith-mcp"]` will also work.)

## The tool

`generate_document(template, data, output_path?)`

- `template`: `"invoice"`
- `data`: invoice fields — `number`, `date`, `due_date`, `currency` (USD/EUR/GBP/JPY), `from {name, address?, email?}`, `to {name, address?, email?}`, `items [{description, quantity, unit_price}]`, `tax_rate` (e.g. `0.1`), `notes`
- `output_path` (optional): where to save the PDF (default `./document.pdf`)

Returns the path to the saved PDF. Subtotal, tax, and total are computed for you.

## Privacy

The server sends only the JSON you pass to the PDFSmith API and writes the returned PDF locally. PDFSmith stores only your key and its usage count — not document contents.

## License

MIT
