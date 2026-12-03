import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAdminToken, extractBearerToken } from '@/lib/auth';

async function verifyAdmin(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('Authorization'));
  if (!token) return null;
  return verifyAdminToken(token);
}

// GET - Dashboard statistics
export async function GET(request: NextRequest) {
  const payload = await verifyAdmin(request);
  if (!payload) {
    return NextResponse.json({ error: '未授权' }, { status: 401 });
  }

  try {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);

    const [
      totalApiKeys,
      activeApiKeys,
      totalSdkConfigs,
      todayLogs,
      yesterdayLogs,
      weekLogs,
      totalLogs,
      todayTokensIn,
      todayTokensOut,
    ] = await Promise.all([
      db.apiKey.count(),
      db.apiKey.count({ where: { isActive: true } }),
      db.sdkConfig.count({ where: { isActive: true } }),
      db.usageLog.count({ where: { createdAt: { gte: todayStart } } }),
      db.usageLog.count({ where: { createdAt: { gte: yesterdayStart, lt: todayStart } } }),
      db.usageLog.count({ where: { createdAt: { gte: weekStart } } }),
      db.usageLog.count(),
      db.usageLog.aggregate({
        where: { createdAt: { gte: todayStart } },
        _sum: { tokensIn: true },
      }),
      db.usageLog.aggregate({
        where: { createdAt: { gte: todayStart } },
        _sum: { tokensOut: true },
      }),
    ]);

    // Recent 7 days stats
    const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    const dailyStatsRaw = await db.$queryRaw<Array<{ date: string; count: bigint }>>`
      SELECT substr(createdAt, 1, 10) as date, COUNT(*) as count
      FROM UsageLog
      WHERE createdAt >= ${sevenDaysAgo.toISOString()}
      GROUP BY substr(createdAt, 1, 10)
      ORDER BY date ASC
    `;
    const dailyStats = dailyStatsRaw.map(d => ({ date: d.date, count: Number(d.count) }));

    // Endpoint distribution - convert bigint counts
    const endpointStatsRaw = await db.usageLog.groupBy({
      by: ['endpoint'],
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 10,
    });
    const endpointStats = endpointStatsRaw.map(e => ({
      endpoint: e.endpoint,
      _count: { id: Number(e._count.id) },
    }));

    // Recent logs
    const recentLogs = await db.usageLog.findMany({
      take: 10,
      orderBy: { createdAt: 'desc' },
      include: {
        apiKey: { select: { name: true } },
      },
    });

    return NextResponse.json({
      stats: {
        totalApiKeys,
        activeApiKeys,
        totalSdkConfigs,
        todayRequests: todayLogs,
        yesterdayRequests: yesterdayLogs,
        weekRequests: weekLogs,
        totalRequests: totalLogs,
        todayTokensIn: todayTokensIn._sum.tokensIn || 0,
        todayTokensOut: todayTokensOut._sum.tokensOut || 0,
      },
      dailyStats,
      endpointStats,
      recentLogs,
    });
  } catch (error) {
    console.error('Get dashboard error:', error);
    return NextResponse.json({ error: '获取仪表盘数据失败' }, { status: 500 });
  }
}
