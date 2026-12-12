import type { PDFPage } from "./pdfService.js";

export interface DocumentChunk {
    page_number: number;
    chunk_index: number;
    content: string;
}

export const createChunks = (
    pages: PDFPage[]
): DocumentChunk[] => {

    const chunks: DocumentChunk[] = [];

    const chunkSize = 800;
    const overlap = 120;

    let chunkIndex = 0;

    for (const page of pages) {

        const text = page.content.trim();

        if (!text) {
            continue;
        }

        let start = 0;

        while (start < text.length) {

            const end = Math.min(
                start + chunkSize,
                text.length
            );

            const content = text.slice(start, end).trim();

            if (content.length > 0) {

                chunks.push({
                    page_number: page.page_number,
                    chunk_index: chunkIndex,
                    content
                });

                chunkIndex++;
            }

            if (end === text.length) {
                break;
            }

            start = end - overlap;
        }
    }

    return chunks;
};