import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTPayload } from "jose";

declare global {
  namespace Express {
    interface Request {
      identity?: {
        userId: string;
        keycloakSubject: string;
        issuer: string;
        claims: JWTPayload;
      };
    }
  }
}

export function extractBearer(value: string | undefined): string | null {
  const match = value?.match(/^Bearer\s+([^\s]+)$/i);
  return match?.[1] ?? null;
}

export function stableIdentityId(claims: JWTPayload): string | null {
  const value = claims.suncoast_identity_id;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function createAuthenticate(options: { issuers: string[]; audiences: string[] }) {
  const jwksByIssuer = new Map(
    options.issuers.map((issuer) => [issuer, createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`))])
  );

  return async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const token = extractBearer(req.header("authorization"));
      if (!token) {
        res.status(401).json({ error: "missing_bearer_token" });
        return;
      }
      const unverified = decodeJwt(token);
      const issuer = typeof unverified.iss === "string" ? unverified.iss.replace(/\/$/, "") : "";
      const jwks = jwksByIssuer.get(issuer);
      if (!jwks) {
        res.status(401).json({ error: "unsupported_token_issuer" });
        return;
      }
      const verifyOptions = options.audiences.length > 0
        ? { issuer, audience: options.audiences }
        : { issuer };
      const verified = await jwtVerify(token, jwks, verifyOptions);
      if (!verified.payload.sub) {
        res.status(401).json({ error: "token_subject_missing" });
        return;
      }
      const userId = stableIdentityId(verified.payload);
      if (!userId) {
        res.status(401).json({ error: "stable_identity_missing" });
        return;
      }
      req.identity = {
        userId,
        keycloakSubject: verified.payload.sub,
        issuer,
        claims: verified.payload
      };
      next();
    } catch (error) {
      console.warn("[user-preferences-service] token validation failed", error instanceof Error ? error.message : error);
      res.status(401).json({ error: "invalid_bearer_token" });
    }
  };
}
