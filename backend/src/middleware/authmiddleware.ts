
import type { Request, Response, NextFunction } from "express";
import { supabase } from "../config/supabase.js";

export const authMiddleware = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {

    try {

        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {

            res.status(401).json({
                success: false,
                message: "Authentication token required"
            });

            return;
        }

        const token = authHeader.split(" ")[1];

        const { data, error } = await supabase.auth.getUser(token);

        if (error || !data.user) {

            res.status(401).json({
                success: false,
                message: "Invalid or expired token"
            });

            return;
        }

        res.locals.user = data.user;
        res.locals.accessToken = token;

        next();

    } catch (error) {

        console.error("Authentication service error");

        res.status(500).json({
            success: false,
            message: "Authentication failed"
        });
    }
};
