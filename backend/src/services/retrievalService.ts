import type { createUserClient } from "../config/supabase.js";
import { generateEmbeddings } from "./embeddingService.js";

export interface RetrievedChunk {
    chunk_id: string;
    document_id: string;
    file_name: string;
    page_number: number;
    content: string;
    similarity: number;
}

export const retrieveRelevantChunks = async (
    userClient: ReturnType<typeof createUserClient>,
    question: string
): Promise<RetrievedChunk[]> => {

    // Generate an embedding for the user's question
    const embeddings = await generateEmbeddings(
        [question],
        "query"
    );

    const queryEmbedding = embeddings[0];

    // Search the vector database
    const { data, error } = await userClient.rpc(
        "match_document_chunks",
        {
            p_query_embedding: JSON.stringify(queryEmbedding),
            p_match_count: 5
        }
    );

    if (error) {

        console.error(
            "Similarity search failed:",
            error.code
        );

        throw new Error("Unable to search documents");
    }

    return (data || []) as RetrievedChunk[];
};