import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken, generateApiKey } from '@/lib/auth';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// GET - List all API keys
export async function GET(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const keys = await db.apiKey.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { usageLogs: true } },
        group: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({ keys, total: keys.length });
  } catch (error) {
    console.error('Get API keys error:', error);
    return NextResponse.json({ error: '获取密钥失败' }, { status: 500 });
  }
}

// POST - Create new API key
export async function POST(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name, quotaLimit, rateLimit, expiresAt, groupId, compatibilityMode, tokenLimitDaily } = body;

    if (!name) {
      return NextResponse.json({ error: '密钥名称不能为空' }, { status: 400 });
    }

    // Verify group exists if specified
    if (groupId) {
      const group = await db.userGroup.findUnique({ where: { id: groupId } });
      if (!group) {
        return NextResponse.json({ error: '指定的用户组不存在' }, { status: 400 });
      }
    }

    const key = generateApiKey();
    const apiKey = await db.apiKey.create({
      data: {
        key,
        name,
        quotaLimit: quotaLimit || 0,
        tokenLimitDaily: Math.max(0, Number(tokenLimitDaily) || 0),
        rateLimit: rateLimit || 60,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        groupId: groupId || null,
        compatibilityMode: compatibilityMode || false,
      },
    });

    return NextResponse.json({ apiKey, key }); // Return plain key only on creation
  } catch (error) {
    console.error('Create API key error:', error);
    return NextResponse.json({ error: '创建密钥失败' }, { status: 500 });
  }
}
