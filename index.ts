#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API_BASE = process.env.BIDCRAFT_API_URL || "https://bidcraft.site";
const API_KEY = process.env.BIDCRAFT_API_KEY || "";

function authHeaders(): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (API_KEY) h["Authorization"] = `Bearer ${API_KEY}`;
  return h;
}

const server = new McpServer({
  name: "bidcraft",
  version: "0.1.0",
});

// ── Tool 1: Analyze RFP ─────────────────────────────────────────────
// @ts-expect-error - MCP SDK deep type instantiation
server.tool(
  "analyze_rfp",
  "Analyze RFP (Request for Proposal) text and extract structured requirements — mandatory, desirable, and informational items with deadlines. Paste the full RFP text or key sections.",
  {
    text: z.string().describe("The full RFP text or relevant sections to analyze. Include requirements, deadlines, and evaluation criteria."),
  },
  async ({ text }) => {
    const res = await fetch(`${API_BASE}/api/analyze`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ text }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      return {
        content: [{ type: "text", text: `Error analyzing RFP: ${err.error || res.statusText}` }],
        isError: true,
      };
    }

    const data = await res.json();
    const reqList = (data.requirements || [])
      .map((r: { section: string; description: string; type: string; deadline?: string }, i: number) =>
        `${i + 1}. [${r.type.toUpperCase()}] ${r.section}: ${r.description}${r.deadline ? ` (Due: ${r.deadline})` : ""}`
      )
      .join("\n");

    return {
      content: [
        {
          type: "text",
          text: `# RFP Analysis: ${data.title || "Untitled"}\n\n**RFP ID:** ${data.id}\n**Requirements Found:** ${(data.requirements || []).length}\n\n${reqList}\n\n---\nUse the RFP ID with \`generate_proposal\` to create a full proposal.`,
        },
      ],
    };
  }
);

// ── Tool 2: Generate Proposal ────────────────────────────────────────
// @ts-expect-error - MCP SDK deep type instantiation
server.tool(
  "generate_proposal",
  "Generate an AI-powered proposal from RFP text. Returns executive summary, key points, and compliance preview. For a full multi-section proposal, provide an RFP ID from a previous analysis.",
  {
    rfpText: z
      .string()
      .optional()
      .describe("RFP text to generate a quick proposal from. Use this for instant results without an account."),
    rfpId: z
      .string()
      .optional()
      .describe("RFP ID from a previous analyze_rfp call. Generates a full multi-section proposal (requires API key)."),
    companyName: z.string().optional().describe("Your company name to personalize the proposal."),
    sections: z
      .array(z.string())
      .optional()
      .describe("Specific sections to generate. Default: Executive Summary, Technical Approach, Team Qualifications, Past Performance, Project Timeline, Compliance Matrix."),
  },
  async ({ rfpText, rfpId, companyName, sections }) => {
    if (!rfpText && !rfpId) {
      return {
        content: [{ type: "text", text: "Provide either rfpText (for quick mode) or rfpId (for full proposal)." }],
        isError: true,
      };
    }

    const body: Record<string, unknown> = {};
    if (rfpId) {
      body.rfpId = rfpId;
      if (companyName) body.companyName = companyName;
      if (sections) body.sections = sections;
    } else {
      body.quickMode = true;
      body.rfpText = rfpText;
    }

    const res = await fetch(`${API_BASE}/api/generate`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      if (res.status === 402) {
        return {
          content: [{
            type: "text",
            text: `Free proposal limit reached. Get a BidCraft Pro subscription for unlimited proposals, compliance scoring, and win analysis: https://bidcraft.site/pricing\n\nSetup: Add BIDCRAFT_API_KEY to your MCP config env vars.`,
          }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: `Error generating proposal: ${err.error || res.statusText}` }],
        isError: true,
      };
    }

    const data = await res.json();

    // Quick mode response
    if (data.executiveSummary) {
      const keyPoints = (data.keyPoints || []).map((p: string) => `- ${p}`).join("\n");
      return {
        content: [{
          type: "text",
          text: `# Proposal: ${data.title}\n\n## Executive Summary\n${data.executiveSummary}\n\n## Key Points\n${keyPoints}\n\n## Compliance Preview\n${data.compliancePreview || "N/A"}\n\n---\nFor full multi-section proposals with compliance scoring and win analysis, get a BidCraft Pro API key at https://bidcraft.site/pricing`,
        }],
      };
    }

    // Full mode response
    const sectionText = (data.sections || [])
      .map((s: { title: string; content: string }) => `## ${s.title}\n\n${s.content}`)
      .join("\n\n---\n\n");

    return {
      content: [{
        type: "text",
        text: `# Proposal (ID: ${data.id})\n\n${sectionText}\n\n---\nUse the Proposal ID with \`score_compliance\` or \`calculate_win_score\` for deeper analysis.`,
      }],
    };
  }
);

// ── Tool 3: Score Compliance ─────────────────────────────────────────
server.tool(
  "score_compliance",
  "Score how well a proposal covers each RFP requirement. Returns overall compliance percentage, mandatory coverage, and specific gaps with suggestions. Requires a Proposal ID from generate_proposal.",
  {
    proposalId: z.string().describe("Proposal ID from a previous generate_proposal call."),
  },
  async ({ proposalId }) => {
    const res = await fetch(`${API_BASE}/api/proposals/${proposalId}/compliance`, {
      method: "POST",
      headers: authHeaders(),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      if (res.status === 402) {
        return {
          content: [{ type: "text", text: "Compliance scoring requires BidCraft Pro. Get started: https://bidcraft.site/pricing" }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: `Error: ${err.error || res.statusText}` }],
        isError: true,
      };
    }

    const data = await res.json();
    const items = (data.items || [])
      .map((it: { requirement: string; status: string; suggestion?: string }) =>
        `- **${it.status.toUpperCase()}**: ${it.requirement}${it.suggestion ? `\n  Suggestion: ${it.suggestion}` : ""}`
      )
      .join("\n");

    return {
      content: [{
        type: "text",
        text: `# Compliance Score\n\n**Overall:** ${data.overall}%\n**Mandatory Coverage:** ${data.mandatoryScore}%\n\n## Summary\n${data.summary}\n\n## Items\n${items}`,
      }],
    };
  }
);

// ── Tool 4: Win Score ────────────────────────────────────────────────
server.tool(
  "calculate_win_score",
  "Calculate the win probability (0-100) for a proposal. Returns score, risk factors, strengths, and strategic recommendations. Requires a Proposal ID.",
  {
    proposalId: z.string().describe("Proposal ID from a previous generate_proposal call."),
  },
  async ({ proposalId }) => {
    const res = await fetch(`${API_BASE}/api/proposals/${proposalId}/win-score`, {
      method: "POST",
      headers: authHeaders(),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      if (res.status === 402) {
        return {
          content: [{ type: "text", text: "Win scoring requires BidCraft Pro. Get started: https://bidcraft.site/pricing" }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: `Error: ${err.error || res.statusText}` }],
        isError: true,
      };
    }

    const data = await res.json();
    const risks = (data.topRisks || []).map((r: string) => `- ${r}`).join("\n");
    const strengths = (data.topStrengths || []).map((s: string) => `- ${s}`).join("\n");

    return {
      content: [{
        type: "text",
        text: `# Win Score: ${data.score}/100 (${data.tier})\n\n## Strengths\n${strengths}\n\n## Risks\n${risks}\n\n## Recommendation\n${data.recommendation}`,
      }],
    };
  }
);

// ── Tool 5: Extract PDF Text ─────────────────────────────────────────
server.tool(
  "extract_pdf_text",
  "Extract text content from a PDF file (base64 encoded). Useful for extracting RFP documents before analysis.",
  {
    pdfBase64: z.string().describe("Base64-encoded PDF file content."),
    filename: z.string().optional().describe("Original filename (for reference)."),
  },
  async ({ pdfBase64, filename }) => {
    // Build multipart form data manually
    const boundary = "----MCPBoundary" + Date.now();
    const buf = Buffer.from(pdfBase64, "base64");
    const bodyParts = [
      `--${boundary}\r\n`,
      `Content-Disposition: form-data; name="file"; filename="${filename || "document.pdf"}"\r\n`,
      `Content-Type: application/pdf\r\n\r\n`,
    ];
    const prefix = Buffer.from(bodyParts.join(""));
    const suffix = Buffer.from(`\r\n--${boundary}--\r\n`);
    const fullBody = Buffer.concat([prefix, buf, suffix]);

    const res = await fetch(`${API_BASE}/api/pdf-extract`, {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        ...(API_KEY ? { Authorization: `Bearer ${API_KEY}` } : {}),
      },
      body: fullBody,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      return {
        content: [{ type: "text", text: `Error extracting PDF: ${err.error || res.statusText}` }],
        isError: true,
      };
    }

    const data = await res.json();
    return {
      content: [{
        type: "text",
        text: `# Extracted Text${filename ? ` (${filename})` : ""}\n\n${data.text}\n\n---\nUse this text with \`analyze_rfp\` to extract structured requirements.`,
      }],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
