/**
 * Craft Documents API Client
 * For Multi-Document API connections (not Daily Notes)
 */

/**
 * Derive MCP URL from Craft Connect API URL
 * connect.craft.do/links/xxx/api/v1 → mcp.craft.do/links/xxx/mcp
 */
export function deriveMcpUrl(connectionUrl: string): string | null {
  // Match pattern: https://connect.craft.do/links/{id}/api/v1
  const match = connectionUrl.match(/^https:\/\/connect\.craft\.do\/links\/([A-Za-z0-9]+)\/api\/v1$/);
  if (!match) return null;
  
  const linkId = match[1];
  return `https://mcp.craft.do/links/${linkId}/mcp`;
}

export interface CraftDocument {
  id: string;
  title: string;
  isDeleted: boolean;
}

export interface ListDocumentsResponse {
  items: CraftDocument[];
}

/**
 * List all documents available in a Craft Connect multi-document connection
 * @param connectionUrl - The Craft Connect API URL (e.g., https://connect.craft.do/links/xxx/api/v1)
 * @returns Array of documents with id, title, and deletion status
 */
export async function listDocuments(connectionUrl: string): Promise<CraftDocument[]> {
  const apiUrl = `${connectionUrl}/documents`;
  console.log("[CraftDocumentsAPI] Fetching documents from:", apiUrl);
  
  const response = await fetch(apiUrl, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  console.log("[CraftDocumentsAPI] Response status:", response.status, response.statusText);

  if (!response.ok) {
    const errorText = await response.text();
    console.error("[CraftDocumentsAPI] Error response:", errorText);
    
    // Provide more helpful error messages
    if (response.status === 404) {
      throw new Error(`Connection URL not found (404). Check the URL is correct and the link hasn't expired.`);
    }
    throw new Error(`Failed to fetch documents (${response.status}): ${errorText || response.statusText}`);
  }

  const data: ListDocumentsResponse = await response.json();
  console.log("[CraftDocumentsAPI] Received", data.items.length, "documents");
  
  // Filter out deleted documents
  const activeDocs = data.items.filter(doc => !doc.isDeleted);
  console.log("[CraftDocumentsAPI] Active documents:", activeDocs.map(d => d.title));
  
  return activeDocs;
}

/**
 * Validate a Craft Connect URL by attempting to fetch documents
 * @param connectionUrl - The Craft Connect API URL to validate
 * @returns Object with isValid boolean and optional error message
 */
export async function validateConnectionUrl(connectionUrl: string): Promise<{
  isValid: boolean;
  documents?: CraftDocument[];
  error?: string;
}> {
  // Basic URL format validation
  const craftUrlPattern = /^https:\/\/connect\.craft\.do\/links\/[A-Za-z0-9]+\/api\/v1$/;
  if (!craftUrlPattern.test(connectionUrl)) {
    return {
      isValid: false,
      error: "Invalid URL format. Expected: https://connect.craft.do/links/{id}/api/v1",
    };
  }

  try {
    const documents = await listDocuments(connectionUrl);
    return {
      isValid: true,
      documents,
    };
  } catch (error) {
    return {
      isValid: false,
      error: error instanceof Error ? error.message : "Failed to connect to Craft API",
    };
  }
}

/**
 * Extract connection ID from a Craft Connect URL
 * @param connectionUrl - The Craft Connect API URL
 * @returns The connection ID or null if invalid
 */
export function extractConnectionId(connectionUrl: string): string | null {
  const match = connectionUrl.match(/connect\.craft\.do\/links\/([A-Za-z0-9]+)\/api\/v1/);
  return match ? match[1] : null;
}
