import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken } from '@/lib/auth';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// GET - List all user groups with policy counts and key counts
export async function GET(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const groups = await db.userGroup.findMany({
      orderBy: { priority: 'desc' },
      include: {
        _count: {
          select: { policies: true, apiKeys: true },
        },
      },
    });

    return NextResponse.json({ groups });
  } catch (error) {
    console.error('Get user groups error:', error);
    return NextResponse.json({ error: '获取用户组失败' }, { status: 500 });
  }
}

// POST - Create a new user group
export async function POST(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name, description, systemPrompt, isActive, priority, tokenLimitDaily, tokenLimitTotal } = body;

    if (!name) {
      return NextResponse.json({ error: '用户组名称不能为空' }, { status: 400 });
    }

    // Check if name already exists
    const existing = await db.userGroup.findUnique({ where: { name } });
    if (existing) {
      return NextResponse.json({ error: '用户组名称已存在' }, { status: 400 });
    }

    const group = await db.userGroup.create({
      data: {
        name,
        description: description || '',
        systemPrompt: systemPrompt || '',
        isActive: isActive !== false,
        priority: priority || 0,
        tokenLimitDaily: Math.max(0, Number(tokenLimitDaily) || 0),
        tokenLimitTotal: Math.max(0, Number(tokenLimitTotal) || 0),
      },
    });

    return NextResponse.json({ group });
  } catch (error) {
    console.error('Create user group error:', error);
    return NextResponse.json({ error: '创建用户组失败' }, { status: 500 });
  }
}
