import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken, hashPassword } from '@/lib/auth';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// GET - List all admin accounts (mask passwords)
export async function GET(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const admins = await db.admin.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
        createdBy: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ admins, total: admins.length });
  } catch (error) {
    console.error('Get admins error:', error);
    return NextResponse.json({ error: '获取管理员列表失败' }, { status: 500 });
  }
}

// POST - Create a sub-admin account (only main admin can do this)
export async function POST(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  // Only main admin (role='admin' or 'superadmin') can create sub-admins
  if (payload.role !== 'admin' && payload.role !== 'superadmin') {
    return NextResponse.json({ error: '只有主管理员才能创建子管理员' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { username, password, role } = body;

    if (!username || !password) {
      return NextResponse.json({ error: '用户名和密码不能为空' }, { status: 400 });
    }

    if (username.length < 3) {
      return NextResponse.json({ error: '用户名至少3个字符' }, { status: 400 });
    }

    if (password.length < 6) {
      return NextResponse.json({ error: '密码至少6个字符' }, { status: 400 });
    }

    // Validate role
    const validRoles = ['sub_admin', 'viewer'];
    if (!role || !validRoles.includes(role)) {
      return NextResponse.json({ error: '角色必须是 sub_admin 或 viewer' }, { status: 400 });
    }

    // Check if username already exists
    const existing = await db.admin.findUnique({ where: { username } });
    if (existing) {
      return NextResponse.json({ error: '用户名已存在' }, { status: 409 });
    }

    const admin = await db.admin.create({
      data: {
        username,
        password: hashPassword(password),
        role,
        isActive: true,
        createdBy: payload.id,
      },
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
        createdBy: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ admin }, { status: 201 });
  } catch (error) {
    console.error('Create admin error:', error);
    return NextResponse.json({ error: '创建管理员失败' }, { status: 500 });
  }
}
