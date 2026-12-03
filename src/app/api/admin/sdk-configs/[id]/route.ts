import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken } from '@/lib/auth';
import { clearConfigCache } from '@/lib/zai-proxy';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// PUT - Update SDK config
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();

    const existing = await db.sdkConfig.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: '配置不存在' }, { status: 404 });
    }

    // If setting this config as active, deactivate all others
    if (body.isActive === true) {
      await db.sdkConfig.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });
    }

    const config = await db.sdkConfig.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.baseUrl !== undefined && { baseUrl: body.baseUrl }),
        ...(body.apiKey !== undefined && { apiKey: body.apiKey }),
        ...(body.token !== undefined && { token: body.token }),
        ...(body.userId !== undefined && { userId: body.userId }),
        ...(body.chatId !== undefined && { chatId: body.chatId }),
        ...(body.platform !== undefined && { platform: body.platform }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
        ...(body.compatibilityMode !== undefined && { compatibilityMode: body.compatibilityMode }),
      },
    });

    clearConfigCache();
    return NextResponse.json({ config });
  } catch (error) {
    console.error('Update SDK config error:', error);
    return NextResponse.json({ error: '更新配置失败' }, { status: 500 });
  }
}

// DELETE - Delete SDK config
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const { id } = await params;

    const existing = await db.sdkConfig.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: '配置不存在' }, { status: 404 });
    }

    await db.sdkConfig.delete({ where: { id } });
    clearConfigCache();
    return NextResponse.json({ message: '删除成功' });
  } catch (error) {
    console.error('Delete SDK config error:', error);
    return NextResponse.json({ error: '删除配置失败' }, { status: 500 });
  }
}
