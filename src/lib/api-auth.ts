import { NextRequest, NextResponse } from 'next/server';
import { db } from './db';
import { extractBearerToken } from './auth';
import { checkRateLimit } from './rate-limit';
import { extractClientIp } from './zai-proxy';

interface ApiKeyRecord {
  id: string;
  key: string;
  name: string;
  quotaLimit: number;
  quotaUsed: number;
  rateLimit: number;
  isActive: boolean;
  expiresAt: Date | null;
  groupId: string | null;
  compatibilityMode: boolean;
}

interface AuthResult {
  error: NextResponse | null;
  apiKey: ApiKeyRecord | null;
}

// Shared API key authentication middleware
export async function authenticateApiKey(
  request: NextRequest,
  options?: { checkQuota?: boolean; checkRateLimit?: boolean }
): Promise<AuthResult> {
  const opts = { checkQuota: true, checkRateLimit: true, ...options };

  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) {
    return {
      error: NextResponse.json(
        { error: { message: '缺少 API 密钥', type: 'authentication_error' } },
        { status: 401 }
      ),
      apiKey: null,
    };
  }

  const apiKey = await db.apiKey.findUnique({ where: { key: token } });
  if (!apiKey) {
    return {
      error: NextResponse.json(
        { error: { message: '无效的 API 密钥', type: 'authentication_error' } },
        { status: 401 }
      ),
      apiKey: null,
    };
  }

  if (!apiKey.isActive) {
    return {
      error: NextResponse.json(
        { error: { message: 'API 密钥已被禁用', type: 'authentication_error' } },
        { status: 403 }
      ),
      apiKey: null,
    };
  }

  if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
    return {
      error: NextResponse.json(
        { error: { message: 'API 密钥已过期', type: 'authentication_error' } },
        { status: 403 }
      ),
      apiKey: null,
    };
  }

  if (opts.checkQuota && apiKey.quotaLimit > 0 && apiKey.quotaUsed >= apiKey.quotaLimit) {
    return {
      error: NextResponse.json(
        { error: { message: '额度已用尽', type: 'insufficient_quota' } },
        { status: 429 }
      ),
      apiKey: null,
    };
  }

  if (opts.checkRateLimit) {
    const rateResult = checkRateLimit(apiKey.id, apiKey.rateLimit);
    if (!rateResult.allowed) {
      return {
        error: NextResponse.json(
          { error: { message: '请求频率超限，请稍后再试', type: 'rate_limit_error' } },
          { status: 429 },
        ),
        apiKey: null,
      };
    }
  }

  return {
    error: null,
    apiKey: {
      id: apiKey.id,
      key: apiKey.key,
      name: apiKey.name,
      quotaLimit: apiKey.quotaLimit,
      quotaUsed: apiKey.quotaUsed,
      rateLimit: apiKey.rateLimit,
      isActive: apiKey.isActive,
      expiresAt: apiKey.expiresAt,
      groupId: apiKey.groupId,
      compatibilityMode: apiKey.compatibilityMode,
    },
  };
}

// Helper to log usage with client IP
export async function logUsage(data: {
  apiKeyId: string;
  endpoint: string;
  tokensIn?: number;
  tokensOut?: number;
  model?: string;
  duration: number;
  status: 'success' | 'error';
  error?: string;
  clientIp?: string;
  taskId?: string;
  metadata?: string;
}) {
  try {
    await db.usageLog.create({ data });
  } catch (err) {
    console.error('Failed to log usage:', err);
  }
}

// Helper to increment quota usage
export async function incrementQuota(apiKeyId: string, amount: number) {
  try {
    await db.apiKey.update({
      where: { id: apiKeyId },
      data: { quotaUsed: { increment: amount } },
    });
  } catch (err) {
    console.error('Failed to increment quota:', err);
  }
}

// Re-export extractClientIp for convenience
export { extractClientIp };
