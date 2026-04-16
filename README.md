# BidCraft MCP Server

Analyze RFPs and generate winning proposals directly from Claude, Cursor, or any MCP-compatible AI tool.

## Setup

### Claude Desktop

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "bidcraft": {
      "command": "npx",
      "args": ["bidcraft-mcp"],
      "env": {
        "BIDCRAFT_API_KEY": "your_api_key_here"
      }
    }
  }
}
```

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `BIDCRAFT_API_KEY` | No (free tier available) | API key from [bidcraft.site](https://bidcraft.site) for unlimited proposals |
| `BIDCRAFT_API_URL` | No | Custom API URL (default: `https://bidcraft.site`) |

## Tools

### `analyze_rfp`
Parse RFP text and extract structured requirements (mandatory, desirable, informational) with deadlines.

**Parameters:**
- `text` (required): Full RFP text or key sections

### `generate_proposal`
Generate a proposal from RFP text. Two modes:
- **Quick** (no API key): Pass `rfpText` for instant executive summary + key points
- **Full** (API key): Pass `rfpId` from analysis for complete multi-section proposal

**Parameters:**
- `rfpText` (optional): RFP text for quick proposal
- `rfpId` (optional): RFP ID from `analyze_rfp` for full proposal
- `companyName` (optional): Your company name
- `sections` (optional): Specific sections to generate

### `score_compliance`
Score how well your proposal covers each RFP requirement. Returns coverage percentage, gaps, and suggestions.

**Parameters:**
- `proposalId` (required): Proposal ID from `generate_proposal`

### `calculate_win_score`
Calculate win probability (0-100) with risk factors, strengths, and strategic recommendations.

**Parameters:**
- `proposalId` (required): Proposal ID from `generate_proposal`

### `extract_pdf_text`
Extract text from a base64-encoded PDF for use with `analyze_rfp`.

**Parameters:**
- `pdfBase64` (required): Base64-encoded PDF content
- `filename` (optional): Original filename

## Example Workflow

1. Extract PDF: `extract_pdf_text` with your RFP document
2. Analyze: `analyze_rfp` with the extracted text
3. Generate: `generate_proposal` with the RFP ID
4. Score: `score_compliance` to find gaps
5. Win: `calculate_win_score` for win probability

## Links

- Website: [bidcraft.site](https://bidcraft.site)
- Pricing: [bidcraft.site/pricing](https://bidcraft.site/pricing)
