import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, hashPassword, extractBearerToken, verifyPassword, generateAdminToken } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const token = extractBearerToken(request.headers.get('Authorization'));
    if (!token) {
      return NextResponse.json({ error: '未提供认证令牌' }, { status: 401 });
    }

    const payload = verifyAdminToken(token);
    if (!payload) {
      return NextResponse.json({ error: '认证令牌无效或已过期' }, { status: 401 });
    }

    const { oldPassword, newPassword, newUsername } = await request.json();

    // Must provide at least oldPassword for verification
    if (!oldPassword) {
      return NextResponse.json({ error: '旧密码不能为空' }, { status: 400 });
    }

    // Must provide either newPassword or newUsername
    if (!newPassword && !newUsername) {
      return NextResponse.json({ error: '请提供新密码或新用户名' }, { status: 400 });
    }

    // Validate newPassword if provided
    if (newPassword && newPassword.length < 6) {
      return NextResponse.json({ error: '新密码至少6个字符' }, { status: 400 });
    }

    // Validate newUsername if provided
    if (newUsername !== undefined && newUsername !== '') {
      if (newUsername.length < 3) {
        return NextResponse.json({ error: '用户名至少3个字符' }, { status: 400 });
      }
    }

    const admin = await db.admin.findUnique({ where: { id: payload.id } });
    if (!admin) {
      return NextResponse.json({ error: '用户不存在' }, { status: 404 });
    }

    if (!verifyPassword(oldPassword, admin.password)) {
      return NextResponse.json({ error: '旧密码错误' }, { status: 401 });
    }

    // Build update data
    const updateData: { password?: string; username?: string } = {};

    if (newPassword) {
      updateData.password = hashPassword(newPassword);
    }

    if (newUsername && newUsername.trim() !== '') {
      // Check if username is already taken
      if (newUsername !== admin.username) {
        const existing = await db.admin.findUnique({ where: { username: newUsername } });
        if (existing) {
          return NextResponse.json({ error: '用户名已存在' }, { status: 409 });
        }
      }
      updateData.username = newUsername;
    }

    const updatedAdmin = await db.admin.update({
      where: { id: payload.id },
      data: updateData,
    });

    // Generate new token with updated info
    const newToken = generateAdminToken({
      id: updatedAdmin.id,
      username: updatedAdmin.username,
      role: updatedAdmin.role,
    });

    return NextResponse.json({
      message: '更新成功',
      admin: {
        id: updatedAdmin.id,
        username: updatedAdmin.username,
        role: updatedAdmin.role,
        isActive: updatedAdmin.isActive,
      },
      token: newToken,
    });
  } catch (error) {
    console.error('Change password error:', error);
    return NextResponse.json({ error: '更新失败' }, { status: 500 });
  }
}
