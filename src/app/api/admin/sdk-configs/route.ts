import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken } from '@/lib/auth';

// Helper to verify admin
async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// GET - List all SDK configs
export async function GET(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const configs = await db.sdkConfig.findMany({
      orderBy: { createdAt: 'desc' },
    });

    // Mask sensitive fields in list view
    const maskedConfigs = configs.map(c => ({
      ...c,
      apiKey: c.apiKey.slice(0, 20) + '...',
      token: c.token.slice(0, 20) + '...',
    }));

    return NextResponse.json({ configs: maskedConfigs, total: configs.length });
  } catch (error) {
    console.error('Get SDK configs error:', error);
    return NextResponse.json({ error: '获取配置失败' }, { status: 500 });
  }
}

// POST - Create new SDK config
export async function POST(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name, baseUrl, apiKey, token, userId, chatId, platform, isActive, compatibilityMode } = body;

    if (!baseUrl || !apiKey || !token || !userId || !chatId) {
      return NextResponse.json({ error: '缺少必要字段' }, { status: 400 });
    }

    const config = await db.sdkConfig.create({
      data: {
        name: name || 'default',
        baseUrl,
        apiKey,
        token,
        userId,
        chatId,
        platform: platform || 'zai',
        isActive: isActive !== undefined ? isActive : true,
        compatibilityMode: compatibilityMode !== undefined ? compatibilityMode : false,
      },
    });

    return NextResponse.json({ config });
  } catch (error) {
    console.error('Create SDK config error:', error);
    return NextResponse.json({ error: '创建配置失败' }, { status: 500 });
  }
}
