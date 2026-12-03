import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

// GET - Get branding settings without auth (for login page)
export async function GET() {
  try {
    let branding = await db.branding.findFirst();

    // Create default branding if none exists
    if (!branding) {
      branding = await db.branding.create({
        data: {},
      });
    }

    // Return only public-safe fields (no id, timestamps, etc.)
    return NextResponse.json({
      branding: {
        siteName: branding.siteName,
        logoUrl: branding.logoUrl,
        primaryColor: branding.primaryColor,
        description: branding.description,
        customCss: branding.customCss,
      },
    });
  } catch (error) {
    console.error('Get public branding error:', error);
    return NextResponse.json({ error: '获取品牌设置失败' }, { status: 500 });
  }
}
