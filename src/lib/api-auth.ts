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
  tokenLimitDaily: number;
  group: {
    id: string;
    name: string;
    isActive: boolean;
    tokenLimitDaily: number;
    tokenLimitTotal: number;
  } | null;
}

// 统计当日（UTC 自然日）token 用量。scope: 单密钥 / 用户组（组内全部密钥合计）
async function tokensUsedToday(scope: { apiKeyId?: string; groupId?: string }): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const where: Record<string, unknown> = {
    createdAt: { gte: start },
    status: 'success',
  };
  if (scope.apiKeyId) where.apiKeyId = scope.apiKeyId;
  if (scope.groupId) where.apiKey = { groupId: scope.groupId };
  try {
    const agg = await db.usageLog.aggregate({
      where,
      _sum: { tokensIn: true, tokensOut: true },
    });
    return (agg._sum.tokensIn ?? 0) + (agg._sum.tokensOut ?? 0);
  } catch (err) {
    console.error('统计当日 token 用量失败:', err);
    return 0;
  }
}

// 统计用户组历史总用量（全部密钥合计，全部时间）
async function tokensUsedTotal(groupId: string): Promise<number> {
  try {
    const agg = await db.usageLog.aggregate({
      where: { apiKey: { groupId } },
      _sum: { tokensIn: true, tokensOut: true },
    });
    return (agg._sum.tokensIn ?? 0) + (agg._sum.tokensOut ?? 0);
  } catch (err) {
    console.error('统计用户组总用量失败:', err);
    return 0;
  }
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

  const apiKey = await db.apiKey.findUnique({
    where: { key: token },
    include: {
      group: {
        select: {
          id: true,
          name: true,
          isActive: true,
          tokenLimitDaily: true,
          tokenLimitTotal: true,
        },
      },
    },
  });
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

  // ---- token 限额（0 = 不限）----
  // 1) 单密钥 token 日限额
  if (opts.checkQuota && apiKey.tokenLimitDaily > 0) {
    const used = await tokensUsedToday({ apiKeyId: apiKey.id });
    if (used >= apiKey.tokenLimitDaily) {
      return {
        error: NextResponse.json(
          {
            error: {
              message: `该 API 密钥今日 token 限额已用尽（${used}/${apiKey.tokenLimitDaily}），明日重置`,
              type: 'insufficient_quota',
            },
          },
          { status: 429 }
        ),
        apiKey: null,
      };
    }
  }

  // 2) 用户组 token 日限额（组内全部密钥合计；组未激活不限制）
  if (opts.checkQuota && apiKey.group?.isActive && apiKey.group.tokenLimitDaily > 0) {
    const used = await tokensUsedToday({ groupId: apiKey.group.id });
    if (used >= apiKey.group.tokenLimitDaily) {
      return {
        error: NextResponse.json(
          {
            error: {
              message: `用户组「${apiKey.group.name}」今日 token 限额已用尽（${used}/${apiKey.group.tokenLimitDaily}），明日重置`,
              type: 'insufficient_quota',
            },
          },
          { status: 429 }
        ),
        apiKey: null,
      };
    }
  }

  // 3) 用户组 token 总量限额
  if (opts.checkQuota && apiKey.group?.isActive && apiKey.group.tokenLimitTotal > 0) {
    const used = await tokensUsedTotal(apiKey.group.id);
    if (used >= apiKey.group.tokenLimitTotal) {
      return {
        error: NextResponse.json(
          {
            error: {
              message: `用户组「${apiKey.group.name}」token 总量限额已用尽（${used}/${apiKey.group.tokenLimitTotal}）`,
              type: 'insufficient_quota',
            },
          },
          { status: 429 }
        ),
        apiKey: null,
      };
    }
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
      tokenLimitDaily: apiKey.tokenLimitDaily,
      group: apiKey.group
        ? {
            id: apiKey.group.id,
            name: apiKey.group.name,
            isActive: apiKey.group.isActive,
            tokenLimitDaily: apiKey.group.tokenLimitDaily,
            tokenLimitTotal: apiKey.group.tokenLimitTotal,
          }
        : null,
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
