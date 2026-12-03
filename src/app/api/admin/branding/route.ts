import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken } from '@/lib/auth';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// GET - Get current branding settings (create default if not exists)
export async function GET(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    let branding = await db.branding.findFirst();

    // Create default branding if none exists
    if (!branding) {
      branding = await db.branding.create({
        data: {},
      });
    }

    return NextResponse.json({ branding });
  } catch (error) {
    console.error('Get branding error:', error);
    return NextResponse.json({ error: '获取品牌设置失败' }, { status: 500 });
  }
}

// PUT - Update branding settings
export async function PUT(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const body = await request.json();

    // Get or create branding record
    let branding = await db.branding.findFirst();

    if (!branding) {
      branding = await db.branding.create({ data: {} });
    }

    // Build update data
    const updateData: {
      siteName?: string;
      logoUrl?: string;
      primaryColor?: string;
      description?: string;
      customCss?: string;
    } = {};

    if (body.siteName !== undefined) updateData.siteName = body.siteName;
    if (body.logoUrl !== undefined) updateData.logoUrl = body.logoUrl;
    if (body.primaryColor !== undefined) updateData.primaryColor = body.primaryColor;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.customCss !== undefined) updateData.customCss = body.customCss;

    const updated = await db.branding.update({
      where: { id: branding.id },
      data: updateData,
    });

    return NextResponse.json({ branding: updated });
  } catch (error) {
    console.error('Update branding error:', error);
    return NextResponse.json({ error: '更新品牌设置失败' }, { status: 500 });
  }
}
