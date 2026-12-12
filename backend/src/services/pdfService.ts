import { PDFParse } from "pdf-parse";

export interface PDFPage {
    page_number: number;
    content: string;
}

export const extractPDFText = async (
    buffer: Buffer
): Promise<PDFPage[]> => {

    const parser = new PDFParse({
        data: buffer
    });

    try {

        const result = await parser.getText({
            pageJoiner: ""
        });

        const pages = result.pages.map((page) => ({
            page_number: page.num,
            content: page.text.trim()
        }));

        return pages;

    } finally {

        await parser.destroy();

    }
};