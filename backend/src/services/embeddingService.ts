export const generateEmbeddings = async (
    texts: string[],
    type: "document" | "query" = "document"
): Promise<number[][]> => {

    if (texts.length === 0) {
        return [];
    }

    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;

    const model =
        process.env.EMBEDDING_MODEL ||
        "@cf/baai/bge-base-en-v1.5";

    if (!accountId || !apiToken) {
        throw new Error("Cloudflare credentials are missing");
    }

    const apiUrl =
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;

    const embeddings: number[][] = [];

    const batchSize = 16;

    const prefix =
        type === "query"
            ? "Represent this sentence for searching relevant passages: "
            : "";

    for (let i = 0; i < texts.length; i += batchSize) {

        const batch = texts
            .slice(i, i + batchSize)
            .map((text) => prefix + text);

        const response = await fetch(apiUrl, {

            method: "POST",

            headers: {
                Authorization: `Bearer ${apiToken}`,
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                text: batch,
                pooling: "cls"
            }),

            signal: AbortSignal.timeout(60000)
        });

        if (response.status === 429) {
            throw new Error(
                "Cloudflare AI rate or usage limit reached"
            );
        }

        if (!response.ok) {
            throw new Error(
                `Cloudflare embedding request failed: ${response.status}`
            );
        }

        const data = await response.json() as {
            success: boolean;
            result?: {
                shape: number[];
                data: number[][];
            };
        };

        const vectors = data.result?.data;

        if (
            !data.success ||
            !Array.isArray(vectors) ||
            vectors.length !== batch.length
        ) {
            throw new Error("Invalid embedding response");
        }

        for (const embedding of vectors) {

            if (
                !Array.isArray(embedding) ||
                embedding.length !== 768 ||
                !embedding.every(Number.isFinite) ||
                !embedding.some((value) => value !== 0)
            ) {
                throw new Error("Invalid embedding vector");
            }

            embeddings.push(embedding);
        }
    }

    return embeddings;
};