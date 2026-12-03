import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken } from '@/lib/auth';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// PUT - Update API key
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();

    const existing = await db.apiKey.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: '密钥不存在' }, { status: 404 });
    }

    const apiKey = await db.apiKey.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.quotaLimit !== undefined && { quotaLimit: body.quotaLimit }),
        ...(body.tokenLimitDaily !== undefined && { tokenLimitDaily: Math.max(0, Number(body.tokenLimitDaily) || 0) }),
        ...(body.quotaUsed !== undefined && { quotaUsed: body.quotaUsed }),
        ...(body.rateLimit !== undefined && { rateLimit: body.rateLimit }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
        ...(body.expiresAt !== undefined && { expiresAt: body.expiresAt ? new Date(body.expiresAt) : null }),
        ...(body.groupId !== undefined && { groupId: body.groupId || null }),
        ...(body.compatibilityMode !== undefined && { compatibilityMode: body.compatibilityMode }),
      },
    });

    return NextResponse.json({ apiKey });
  } catch (error) {
    console.error('Update API key error:', error);
    return NextResponse.json({ error: '更新密钥失败' }, { status: 500 });
  }
}

// DELETE - Delete API key
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const { id } = await params;

    const existing = await db.apiKey.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: '密钥不存在' }, { status: 404 });
    }

    // Delete usage logs first
    await db.usageLog.deleteMany({ where: { apiKeyId: id } });
    await db.apiKey.delete({ where: { id } });
    return NextResponse.json({ message: '删除成功' });
  } catch (error) {
    console.error('Delete API key error:', error);
    return NextResponse.json({ error: '删除密钥失败' }, { status: 500 });
  }
}
