import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { clearConfigCache } from '@/lib/zai-proxy';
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

    // 兼容模式：全部字段可选（使用部署环境内置的 Z.AI SDK 配置，无需手动填写）
    // 手动模式：baseUrl/apiKey/token/userId/chatId 必填
    if (!compatibilityMode && (!baseUrl || !apiKey || !token || !userId || !chatId)) {
      return NextResponse.json({ error: '手动模式需要填写 baseUrl/apiKey/token/userId/chatId（或开启兼容模式）' }, { status: 400 });
    }

    // active 互斥：新配置设为活跃时，撤销其他配置的活跃状态
    // （否则 findFirst 可能摸到旧的占位配置，导致请求打到错误上游 —— 405/530 的根源之一）
    if (isActive !== false) {
      await db.sdkConfig.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });
    }

    const config = await db.sdkConfig.create({
      data: {
        name: name || 'default',
        baseUrl: baseUrl || '',
        apiKey: apiKey || '',
        token: token || '',
        userId: userId || '',
        chatId: chatId || '',
        platform: platform || 'zai',
        isActive: isActive !== undefined ? isActive : true,
        compatibilityMode: compatibilityMode !== undefined ? compatibilityMode : false,
      },
    });

    // 清除配置缓存，让新配置立即生效
    clearConfigCache();

    return NextResponse.json({ config });
  } catch (error) {
    console.error('Create SDK config error:', error);
    return NextResponse.json({ error: '创建配置失败' }, { status: 500 });
  }
}
