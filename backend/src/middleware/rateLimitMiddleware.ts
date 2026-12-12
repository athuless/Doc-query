import { rateLimit } from "express-rate-limit";

// Time constants

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// Limit chat and semantic search requests per user

export const chatLimiter = rateLimit({
  windowMs: 10 * MINUTE,
  limit: 20,

  standardHeaders: "draft-7",
  legacyHeaders: false,

  keyGenerator: (_req, res) => {
    return res.locals.user.id;
  },

  message: {
    success: false,
    message:
      "Too many questions. Please try again in a few minutes.",
  },
});

// Limit PDF uploads per user

export const uploadLimiter = rateLimit({
  windowMs: HOUR,
  limit: 10,

  standardHeaders: "draft-7",
  legacyHeaders: false,

  keyGenerator: (_req, res) => {
    return res.locals.user.id;
  },

  message: {
    success: false,
    message:
      "Upload limit reached. Please try again later.",
  },
});

// Limit PDF processing and replacement per user

export const processingLimiter = rateLimit({
  windowMs: HOUR,
  limit: 5,

  standardHeaders: "draft-7",
  legacyHeaders: false,

  keyGenerator: (_req, res) => {
    return res.locals.user.id;
  },

  message: {
    success: false,
    message:
      "Document processing limit reached. Please try again later.",
  },
});

// Application-wide chat and search limit

export const globalChatLimiter = rateLimit({
  windowMs: HOUR,
  limit: 100,

  standardHeaders: false,
  legacyHeaders: false,

  keyGenerator: () => "global-chat",

  message: {
    success: false,
    message:
      "DocQuery is experiencing high usage. Please try again later.",
  },
});

// Application-wide document processing limit

export const globalProcessingLimiter = rateLimit({
  windowMs: HOUR,
  limit: 20,

  standardHeaders: false,
  legacyHeaders: false,

  keyGenerator: () => "global-processing",

  message: {
    success: false,
    message:
      "Document processing is temporarily busy. Please try again later.",
  },
});