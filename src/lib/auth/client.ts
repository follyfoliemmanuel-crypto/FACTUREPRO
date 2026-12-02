"use client";
import { createAuthClient } from "@neon/auth/next";

/** Client Neon Auth (navigateur) : utilisé pour « Continuer avec Google ». */
export const authClient = createAuthClient();
