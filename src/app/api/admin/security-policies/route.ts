import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken } from '@/lib/auth';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// GET - List security policies (optionally filtered by group)
export async function GET(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const groupId = searchParams.get('groupId');

    const policies = await db.securityPolicy.findMany({
      where: groupId ? { groupId } : undefined,
      orderBy: { priority: 'desc' },
      include: {
        group: {
          select: { id: true, name: true },
        },
      },
    });

    return NextResponse.json({ policies });
  } catch (error) {
    console.error('Get security policies error:', error);
    return NextResponse.json({ error: '获取安全策略失败' }, { status: 500 });
  }
}

// POST - Create a new security policy
export async function POST(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name, groupId, type, content, priority, isActive } = body;

    if (!name) {
      return NextResponse.json({ error: '策略名称不能为空' }, { status: 400 });
    }
    if (!groupId) {
      return NextResponse.json({ error: '必须指定用户组' }, { status: 400 });
    }
    if (!content) {
      return NextResponse.json({ error: '策略内容不能为空' }, { status: 400 });
    }

    // Verify group exists
    const group = await db.userGroup.findUnique({ where: { id: groupId } });
    if (!group) {
      return NextResponse.json({ error: '用户组不存在' }, { status: 400 });
    }

    const policy = await db.securityPolicy.create({
      data: {
        name,
        groupId,
        type: type || 'system', // system, prepend, append, constraint
        content,
        priority: priority || 0,
        isActive: isActive !== false,
      },
      include: {
        group: {
          select: { id: true, name: true },
        },
      },
    });

    return NextResponse.json({ policy });
  } catch (error) {
    console.error('Create security policy error:', error);
    return NextResponse.json({ error: '创建安全策略失败' }, { status: 500 });
  }
}
