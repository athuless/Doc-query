import "dotenv/config";
import process from "node:process";
import { generateEmbeddings } from "./services/embeddingService.js";

const testEmbedding = async () => {
    try {

        console.log("Testing Cloudflare AI...");

        const embeddings = await generateEmbeddings([
            "Employees receive 28 days of annual leave."
        ]);

        console.log("Embedding generated successfully!");

        console.log("Number of embeddings:", embeddings.length);

        console.log("Embedding dimensions:", embeddings[0].length);

        console.log("First five values:", embeddings[0].slice(0, 5));

    } catch (error) {

        console.error("Embedding test failed:", error);

        process.exitCode = 1;
    }
};

testEmbedding();