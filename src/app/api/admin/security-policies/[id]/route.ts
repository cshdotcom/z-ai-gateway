import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken } from '@/lib/auth';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// PUT - Update a security policy
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const { name, type, content, priority, isActive } = body;

    const policy = await db.securityPolicy.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(type !== undefined ? { type } : {}),
        ...(content !== undefined ? { content } : {}),
        ...(priority !== undefined ? { priority } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
      include: {
        group: {
          select: { id: true, name: true },
        },
      },
    });

    return NextResponse.json({ policy });
  } catch (error) {
    console.error('Update security policy error:', error);
    return NextResponse.json({ error: '更新安全策略失败' }, { status: 500 });
  }
}

// DELETE - Delete a security policy
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const { id } = await params;
    await db.securityPolicy.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete security policy error:', error);
    return NextResponse.json({ error: '删除安全策略失败' }, { status: 500 });
  }
}
