import "dotenv/config";
import express from "express";
import cors from "cors";
import { authMiddleware } from "./middleware/authmiddleware.js";
import documentRoutes from "./routes/documentRoutes.js";

const app = express();

const PORT = Number(process.env.PORT || 5000);

// CORS configuration
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
  })
);

app.use(express.json());

// Public route
app.get("/", (req, res) => {
  res.send("DocQuery Backend is running");
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Server is working",
  });
});

// Protected profile route
app.get("/api/profile", authMiddleware, (req, res) => {
  const user = res.locals.user;

  res.json({
    success: true,
    message: "Authentication successful",
    user: {
      id: user.id,
      email: user.email,
    },
  });
});

// Document routes
app.use("/api/documents", documentRoutes);

// Start server
app.listen(PORT, "0.0.0.0", () => {
  console.log(`DocQuery backend running on port ${PORT}`);
});