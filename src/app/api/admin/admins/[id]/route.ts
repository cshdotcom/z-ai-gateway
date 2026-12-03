import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken, hashPassword } from '@/lib/auth';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// PUT - Update sub-admin (change password, role, isActive status)
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  // Only main admin (role='admin' or 'superadmin') can update sub-admins
  if (payload.role !== 'admin' && payload.role !== 'superadmin') {
    return NextResponse.json({ error: '只有主管理员才能修改子管理员' }, { status: 403 });
  }

  try {
    const { id } = await params;

    const existing = await db.admin.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: '管理员不存在' }, { status: 404 });
    }

    // Cannot modify the main admin
    if (existing.role === 'admin' || existing.role === 'superadmin') {
      return NextResponse.json({ error: '不能修改主管理员账户' }, { status: 403 });
    }

    const body = await request.json();

    // Validate role if provided
    if (body.role !== undefined) {
      const validRoles = ['sub_admin', 'viewer'];
      if (!validRoles.includes(body.role)) {
        return NextResponse.json({ error: '角色必须是 sub_admin 或 viewer' }, { status: 400 });
      }
    }

    // Validate password if provided
    if (body.password !== undefined && body.password.length < 6) {
      return NextResponse.json({ error: '密码至少6个字符' }, { status: 400 });
    }

    // Validate username if provided
    if (body.username !== undefined) {
      if (body.username.length < 3) {
        return NextResponse.json({ error: '用户名至少3个字符' }, { status: 400 });
      }
      // Check uniqueness if username is being changed
      if (body.username !== existing.username) {
        const duplicate = await db.admin.findUnique({ where: { username: body.username } });
        if (duplicate) {
          return NextResponse.json({ error: '用户名已存在' }, { status: 409 });
        }
      }
    }

    // Build update data
    const updateData: {
      username?: string;
      password?: string;
      role?: string;
      isActive?: boolean;
    } = {};

    if (body.username !== undefined) updateData.username = body.username;
    if (body.password) updateData.password = hashPassword(body.password);
    if (body.role !== undefined) updateData.role = body.role;
    if (body.isActive !== undefined) updateData.isActive = body.isActive;

    const updated = await db.admin.update({
      where: { id },
      data: updateData,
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

    return NextResponse.json({ admin: updated });
  } catch (error) {
    console.error('Update admin error:', error);
    return NextResponse.json({ error: '更新管理员失败' }, { status: 500 });
  }
}

// DELETE - Delete a sub-admin (cannot delete the main admin)
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  // Only main admin (role='admin' or 'superadmin') can delete sub-admins
  if (payload.role !== 'admin' && payload.role !== 'superadmin') {
    return NextResponse.json({ error: '只有主管理员才能删除子管理员' }, { status: 403 });
  }

  try {
    const { id } = await params;

    const existing = await db.admin.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: '管理员不存在' }, { status: 404 });
    }

    // Cannot delete the main admin
    if (existing.role === 'admin' || existing.role === 'superadmin') {
      return NextResponse.json({ error: '不能删除主管理员账户' }, { status: 403 });
    }

    // Cannot delete yourself
    if (existing.id === payload.id) {
      return NextResponse.json({ error: '不能删除自己的账户' }, { status: 403 });
    }

    await db.admin.delete({ where: { id } });

    return NextResponse.json({ message: '删除成功' });
  } catch (error) {
    console.error('Delete admin error:', error);
    return NextResponse.json({ error: '删除管理员失败' }, { status: 500 });
  }
}
