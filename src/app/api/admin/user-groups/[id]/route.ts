import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken } from '@/lib/auth';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// PUT - Update a user group
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const { name, description, systemPrompt, isActive, priority, tokenLimitDaily, tokenLimitTotal } = body;

    const group = await db.userGroup.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(systemPrompt !== undefined ? { systemPrompt } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
        ...(priority !== undefined ? { priority } : {}),
        ...(tokenLimitDaily !== undefined ? { tokenLimitDaily: Math.max(0, Number(tokenLimitDaily) || 0) } : {}),
        ...(tokenLimitTotal !== undefined ? { tokenLimitTotal: Math.max(0, Number(tokenLimitTotal) || 0) } : {}),
      },
    });

    return NextResponse.json({ group });
  } catch (error) {
    console.error('Update user group error:', error);
    return NextResponse.json({ error: '更新用户组失败' }, { status: 500 });
  }
}

// DELETE - Delete a user group
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const { id } = await params;

    // Unlink all API keys from this group first
    await db.apiKey.updateMany({
      where: { groupId: id },
      data: { groupId: null },
    });

    // Delete all policies in this group
    await db.securityPolicy.deleteMany({
      where: { groupId: id },
    });

    // Delete the group
    await db.userGroup.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete user group error:', error);
    return NextResponse.json({ error: '删除用户组失败' }, { status: 500 });
  }
}
